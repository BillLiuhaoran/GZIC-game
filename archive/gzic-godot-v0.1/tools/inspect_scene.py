import bpy, pathlib, json, collections, math
from mathutils import Vector
root=pathlib.Path(__file__).resolve().parent.parent
data=[]
scene=bpy.context.scene
print("TEMP",bpy.app.tempdir)
for ob in scene.objects:
    if ob.type=="CAMERA":
        print(ob.name,list(round(v,2) for v in ob.location),list(round(math.degrees(v),1) for v in ob.rotation_euler))
    if ob.type!="MESH": continue
    locs=[ob.matrix_world @ Vector(v) for v in ob.bound_box]
    bounds=[round(func(p[axis] for p in locs),3) for func in (min,max) for axis in range(3)]
    mat=[m.name if m else '' for m in ob.data.materials]
    data.append(dict(name=ob.name,mesh=ob.data.name,group=ob.users_collection[0].name,v=len(ob.data.vertices),f=len(ob.data.polygons),bounds=bounds,mat=mat))
for g in sorted(set(o['group'] for o in data)):
    obs=[o for o in data if o["group"]==g]
    print(g,len(obs),len(set(o['mesh'] for o in obs)),sum(o['v'] for o in obs),sum(o['f'] for o in obs))
mats={}
for m in bpy.data.materials:
    b=m.node_tree.nodes.get('Principled BSDF') if m.node_tree else None
    mats[m.name]=[list(m.diffuse_color),list(b.inputs['Base Color'].default_value) if b else None,b.inputs['Roughness'].default_value if b else None]
(root/'.work/info.json').write_text(json.dumps([data,mats],ensure_ascii=False),encoding="utf8")
print("MATS:",len(mats))
