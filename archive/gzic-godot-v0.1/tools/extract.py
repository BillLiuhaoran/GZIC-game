"""Read only the verified .blend. Extract each shared mesh once into a temporary bundle."""
import bpy, json, pathlib, numpy as np
root = pathlib.Path(__file__).resolve().parents[1]
data, arrays, lookup = [], {}, {}
def get(src, n, key, dtype):
    a=np.empty(len(src)*n,dtype=dtype)
    src.foreach_get(key,a)
    return a.reshape(-1,n)
mats=list(bpy.data.materials)
groups={ob.name:co.name for co in bpy.data.collections for ob in co.objects}
for ob in bpy.context.scene.objects:
    if ob.type != 'MESH': continue
    mesh=ob.data
    name=mesh.name
    tree=groups.get(ob.name)=='岭南草木'
    if name not in lookup:
        k=str(len(lookup))
        lookup[name]=k
        v=get(mesh.vertices,3,'co','f')
        f=get(mesh.loop_triangles,3,'vertices','i')
        slot=get(mesh.loop_triangles,1,'material_index','i').ravel()
        mi=np.array([mats.index(m) for m in mesh.materials],dtype='B')[slot]
        arrays['v'+k]=v
        arrays['f'+k]=f
        arrays['c'+k]=mi
    data.append([lookup[name],name,tree,[list(row) for row in ob.matrix_world]])
np.savez(root/'.work/scene.npz',**arrays)
(root/'.work/scene.json').write_text(json.dumps([data,[[m.name,list(m.diffuse_color)] for m in mats]],ensure_ascii=False),encoding='utf8')
print('extracted',len(data),len(lookup),sum(a.size//3 for key,a in arrays.items() if key[0]=='f'))
