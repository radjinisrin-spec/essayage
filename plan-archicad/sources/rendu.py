import sys, numpy as np, ifcopenshell, ifcopenshell.geom
import matplotlib; matplotlib.use("Agg"); import matplotlib.pyplot as plt
from mpl_toolkits.mplot3d.art3d import Poly3DCollection
f = ifcopenshell.open(sys.argv[1]); out = sys.argv[2]
st = ifcopenshell.geom.settings(); st.set("use-world-coords", True)
it = ifcopenshell.geom.iterator(st, f, include=[e for e in f.by_type("IfcElement") if not e.is_a("IfcOpeningElement")])
tris=[]; cols=[]
assert it.initialize()
while True:
    s = it.get(); g=s.geometry
    v=np.array(g.verts).reshape(-1,3); fa=np.array(g.faces).reshape(-1,3)
    mats=g.materials; mid=np.array(g.material_ids)
    for k,t in enumerate(fa):
        m = mats[mid[k]] if len(mats) and mid[k]>=0 else None
        c = (*m.diffuse.components, 1-m.transparency) if m is not None else (.8,.8,.8,1)
        n=np.cross(v[t[1]]-v[t[0]],v[t[2]]-v[t[0]]); n/= (np.linalg.norm(n)+1e-9)
        sh=0.65+0.35*max(0,np.dot(n,[-0.4,-0.8,0.5]))
        tris.append(v[t]); cols.append((c[0]*sh,c[1]*sh,c[2]*sh,c[3]))
    if not it.next(): break
def vue(nom, elev, azim, ortho):
    fig=plt.figure(figsize=(14,9)); ax=fig.add_subplot(projection='3d', proj_type='ortho' if ortho else 'persp')
    if not ortho: ax.set_proj_type('persp', focal_length=0.5)
    pc=Poly3DCollection(tris,facecolors=cols,edgecolors='none'); ax.add_collection3d(pc)
    if ortho: ax.set_xlim(0,15); ax.set_ylim(-4,17); ax.set_zlim(-0.3,5); ax.set_box_aspect((15,21,5.3)); ax.dist=6
    else: ax.set_xlim(-1,16); ax.set_ylim(-4,17); ax.set_zlim(-0.5,8); ax.set_box_aspect((17,21,8.5))
    ax.view_init(elev,azim); ax.axis('off'); fig.patch.set_facecolor("#cfe3f5")
    fig.savefig(f"{out}/{nom}.png",dpi=130,bbox_inches="tight",facecolor=fig.get_facecolor()); plt.close(fig)
vue("facade_avant",0,-90,True); vue("vue_3D",22,-62,False)
