"""Compact tiled geometry, instanced foliage and a separate walking collision mesh."""
import json, math, struct, pathlib, collections
import numpy as np

ROOT=pathlib.Path(__file__).resolve().parents[1]
SRC=ROOT/'.work'
DST=ROOT/'game/world'
obs,mats=json.loads((SRC/'scene.json').read_text(encoding='utf8'))
src=np.load(SRC/'scene.npz')
colors=np.array([col[:3] for _,col in mats],np.float32)
types=np.zeros(len(mats),np.float32)
for i,(name,col) in enumerate(mats):
    for kind,words in enumerate(['玻璃','water','grass','花岗砖 水磨石','红砖 面砖','叶片','沥青','柚木 木条','灯罩'],1):
        if any(w in name for w in words.split()):
            types[i]=kind;break
basis=np.array([[1,0,0],[0,0,1],[0,-1,0]],np.float32)
def to_godot(p):
    return p @ basis.T
def write_u(n):
    target.write(struct.pack('<I',int(n)))
def buf(a):
    target.write(a.astype('<f4',copy=False).tobytes())
def vertical_walls(a,b,z1,z2):
    x=np.column_stack([a,np.full(len(a),z1)])
    y=np.column_stack([b,np.full(len(a),z1)])
    dz=np.array([0.,0.,z2-z1])
    return np.stack([x,y,y+dz,x,y+dz,x+dz],axis=1).reshape(-1,3,3)
def normals_and_size(t):
    n=np.cross(t[:,1]-t[:,0],t[:,2]-t[:,0])
    size=np.linalg.norm(n,axis=1)
    return n/np.maximum(1e-12,size[:,None]),size
def render_data(t,ids):
    norm,size=normals_and_size(t)
    valid=size>1e-7
    t,norm,ids=t[valid],norm[valid],ids[valid]
    # Blender triangles are counterclockwise, Godot uses clockwise.
    pos=to_godot(t[:,[0,2,1]]).reshape(-1,3)
    write_u(len(pos))
    buf(pos)
    buf(np.repeat(to_godot(norm),3,axis=0))
    buf(np.repeat(colors[ids,:2],3,axis=0))
    buf(np.repeat(np.stack([colors[ids,2],types[ids]],axis=1),3,axis=0))

def river_banks(poly,decks):
    # Split river edges into short sections. Keep every crossing free.
    starts=[];end=[]
    for a,b in zip(poly,np.roll(poly,-1,axis=0)):
        steps=math.ceil(float(np.linalg.norm(b-a))/.22)
        line=np.linspace(a,b,steps+1)
        starts.extend(line[:-1]);end.extend(line[1:])
    starts,end=np.array(starts),np.array(end)
    mid=(starts+end)/2
    keep=np.ones(len(mid),dtype=bool)
    for tri in decks:
        a,b,c=tri[:,:2]
        mat=np.stack([b-a,c-a])
        if abs(np.linalg.det(mat))<.0001:continue
        uv=(mid-a) @ np.linalg.inv(mat)
        keep &= ~((uv.min(axis=1)>-.02)&(uv.sum(axis=1)<1.02))
    return vertical_walls(starts[keep],end[keep],-.25,2.6)

def tile_groups(pos,side):
    cell=np.floor(pos[:,:2]/side).astype(np.int32)
    key=cell[:,0]*10000+cell[:,1]
    ordered=key.argsort()
    return np.split(ordered,np.flatnonzero(np.diff(key[ordered]))+1)

tris=[];indices=[];solid=[];decks=[];trees=collections.defaultdict(list);prototypes={}
for key,name,tree,transform in obs:
    mat=np.array(transform,dtype=np.float32)
    if tree:
        # Nearby canopies use medium details. Reserve the simplest meshes for distant groups.
        model=name
        if name.startswith('tree'): model=name[:-1]+'2'
        if name.startswith('palm'): model='palm01'
        if name.startswith('bush'): model='bush01'
        if name.startswith('flower'): model='flower01'
        prototypes[name]=key
        trees[model].append(mat[:3])
        continue
    vertices=src['v'+key]@mat[:3,:3].T+mat[:3,3]
    faces=src['f'+key]
    tr=vertices[faces]
    color=src['c'+key]
    n,area=normals_and_size(tr)
    center=tr.mean(axis=1)
    keep=(area>1e-7)&((np.abs(center[:,0]+210)<1080)&(np.abs(center[:,1]-460)<980)|(area>1e5))
    tris.append(tr[keep])
    indices.append(color[keep])
    if name=='water':
        water=vertices[:,:2];continue
    if name.endswith('.002') or name.endswith('.001'):
        bridge=tr[(abs(tr[:,:,2]-.169)<.0006).all(axis=1)&(area>.2)]
        if len(bridge):decks.append(bridge)
    if name.startswith(('线漆','叶片','花瓣','车架','铜字','窗缝','grass · 临水','铝','学院 · 屋面','轮胎','黄线','南门 · 银字','灯罩','暗格')):continue
    high=tr[:,:,2].max(axis=1)
    low=tr[:,:,2].min(axis=1)
    # Drop ornaments and coplanar pavements. Keep building walls, stairs, rails, bridges.
    good=keep & (high>.129)&(low<60)&(area>.035)&((area>.25)|(low<2.1))
    if name.startswith(('深色金属','拉丝不锈钢')): good&=(area>.095)|((low<1.6)&(high-low>.48))
    solid.append(tr[good])
solid.append(river_banks(water,np.concatenate(decks)))
# Prevent leaving the rendered campus on foot. The actual fence is intentionally approximate.
boundary=np.array([[-875,-66],[417,-66],[417,1020],[-875,1020]])
solid.append(vertical_walls(boundary,np.roll(boundary,-1,axis=0),-1,6))
# Low-cost, six-sided trunks on campus. Bushes and peripheral foliage are decorative.
for name,ls in trees.items():
    if not name.startswith(('tree','flower','palm')):continue
    t=np.array(ls)
    loc=t[:,:2,3]
    radius=np.clip(t[:,2,2]*.15,.11,.28)
    angle=np.arange(6)*math.pi/3
    xy=loc[:,None,:]+radius[:,None,None]*np.stack([np.cos(angle),np.sin(angle)],axis=1)
    walls=vertical_walls(xy.reshape(-1,2),np.roll(xy,-1,axis=1).reshape(-1,2),0,2.7)
    walls[:,:,2]+=np.repeat(t[:,2,3],12)[:,None]
    solid.append(walls)
T=np.concatenate(tris); I=np.concatenate(indices)
blocks=tile_groups(T.mean(axis=1),94)
with (DST/'gzic.bin').open('wb') as target:
    write_u(0x475A4943)
    write_u(len(blocks))
    for sel in blocks: render_data(T[sel],I[sel])
    write_u(len(trees))
    for name,ls in sorted(trees.items()):
        key=prototypes[name]
        render_data(src['v'+key][src['f'+key]],src['c'+key])
        tr=np.array(ls)
        mat=np.empty_like(tr)
        mat[:,:,:3]=basis @ tr[:,:,:3] @ basis.T
        mat[:,:,3]=to_godot(tr[:,:,3])
        groups=tile_groups(tr[:,:,3],125 if not name.startswith('grove') else 208)
        write_u(len(groups))
        for g in groups:
            write_u(len(g));buf(mat[g])
    walls=np.concatenate(solid).astype(np.float32)
    walls=walls[normals_and_size(walls)[1]>.00001]
    write_u(len(walls)*3)
    buf(to_godot(walls[:,[0,2,1]]))
print('tiles',len(blocks),'triangles',len(T),'collision',len(walls),'foliage',sum(map(len,trees.values())))
