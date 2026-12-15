import math, ezdxf, sys
from shapely.geometry import box, Polygon
from shapely.ops import unary_union
import matplotlib; matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.patches import Polygon as MPoly, Arc

OUT = sys.argv[1]
from donnees import *
def R(x0,y0,x1,y1): return box(S+x0,y0,S+x1,y1)
walls=[R(*m) for m in murs]
doors=portes
windows=[w[:4] for w in fenetres]
passages=[p[:4] for p in passages]
labels=[(f"{n}\n{d}" if d else n,x,y) for n,x,y,d in pieces]
terr=[R(*t) for t in terrasses]
cut = [box(S+a,b,S+c,d) for a,b,c,d,*_ in doors] + [box(S+a,b,S+c,d) for a,b,c,d in passages+windows]
W = unary_union(walls).difference(unary_union(cut))
polys = list(W.geoms) if hasattr(W,'geoms') else [W]

doc = ezdxf.new("R2010", setup=True); doc.units = ezdxf.units.M
for n,c in [("MURS",7),("PORTES",30),("FENETRES",4),("TEXTES",3),("TERRASSES",8),("COTES",1)]:
    doc.layers.add(n, color=c)
msp = doc.modelspace()
for p in polys:
    pts = list(p.exterior.coords)
    msp.add_lwpolyline(pts, close=True, dxfattribs={"layer":"MURS"})
    h = msp.add_hatch(color=7, dxfattribs={"layer":"MURS"}); h.paths.add_polyline_path(pts[:-1], is_closed=True)

fig, ax = plt.subplots(figsize=(11,13))
for p in polys: ax.add_patch(MPoly(list(p.exterior.coords), fc="#555", ec="k", lw=.6))
for t in terr:
    pts=list(t.exterior.coords)
    msp.add_lwpolyline(pts, close=True, dxfattribs={"layer":"TERRASSES","linetype":"DASHED"})
    ax.add_patch(MPoly(pts, fill=False, ec="#999", ls="--"))

for x0,y0,x1,y1,z0,z1,m in facade:
    g=R(x0,y0,x1,y1); pts=list(g.exterior.coords)
    if m=='pierre' and z0==0:
        msp.add_lwpolyline(pts,close=True,dxfattribs={"layer":"MURS"}); ax.add_patch(MPoly(pts,fc="#2c2f33",ec="k"))
    elif m=='enduit' and z0>2.9 and (y1-y0)>1.5:
        msp.add_lwpolyline(pts,close=True,dxfattribs={"layer":"TERRASSES","linetype":"DASHED"}); ax.add_patch(MPoly(pts,fill=False,ec="#777",ls=":"))
    elif z0==0 and z1>3:
        msp.add_lwpolyline(pts,close=True,dxfattribs={"layer":"MURS"}); ax.add_patch(MPoly(pts,fc="#555",ec="k"))
    elif m=='bois':
        msp.add_lwpolyline(pts,close=True,dxfattribs={"layer":"TERRASSES"}); ax.add_patch(MPoly(pts,fc="#e8d3b9",ec="#a0522d",zorder=0))
cx,cz,rr=oculus; ax.plot([S+cx-rr,S+cx+rr],[-0.1,-0.1],c="#2e86c1",lw=3)
msp.add_line((S+cx-rr,-0.1),(S+cx+rr,-0.1),dxfattribs={"layer":"FENETRES"})
for a,b,c,d,o,s,hinge,_ in doors:
    a,c = S+a,S+c
    if o=='h':
        w=c-a; y = d if s>0 else b; hx = a if hinge=='L' else c
        ang0 = 90 if s>0 else 270
        tip=(hx, y+s*w)
        if hinge=='L': st,en = (0,90) if s>0 else (270,360)
        else: st,en = (90,180) if s>0 else (180,270)
        ctr=(hx,y)
    else:
        w=d-b; x = c if s>0 else a; hy = b if hinge=='L' else d
        tip=(x+s*w, hy)
        if hinge=='L': st,en = (0,90) if s>0 else (90,180)
        else: st,en = (270,360) if s>0 else (180,270)
        ctr=(x,hy)
    msp.add_line(ctr, tip, dxfattribs={"layer":"PORTES"})
    msp.add_arc(ctr, w, st, en, dxfattribs={"layer":"PORTES"})
    ax.plot([ctr[0],tip[0]],[ctr[1],tip[1]],c="#d35400",lw=1)
    ax.add_patch(Arc(ctr,2*w,2*w,theta1=st,theta2=en,ec="#d35400",lw=.8))
for a,b,c,d in windows:
    a,c=S+a,S+c
    for k in (0,.5,1):
        if c-a>d-b: y=b+k*(d-b); seg=[(a,y),(c,y)]
        else: x=a+k*(c-a); seg=[(x,b),(x,d)]
        msp.add_line(*seg, dxfattribs={"layer":"FENETRES"})
        ax.plot(*zip(*seg), c="#2e86c1", lw=.8)
    msp.add_lwpolyline([(a,b),(c,b),(c,d),(a,d)], close=True, dxfattribs={"layer":"FENETRES"})
for t,x,y in labels:
    msp.add_mtext(t.replace("\n","\\P"), dxfattribs={"layer":"TEXTES","char_height":0.25,
        "insert":(S+x,y),"attachment_point":5})
    ax.text(S+x,y,t.replace(' x ',' × '),ha="center",va="center",fontsize=9 if "\n" in t else 10, weight="bold" if "\n" not in t else None)
# cotes générales
def dim(p1,p2,off,angle):
    d=msp.add_linear_dim(base=off,p1=p1,p2=p2,angle=angle,dxfattribs={"layer":"COTES"},
        override={"dimtxt":0.25,"dimasz":0.15,"dimdec":2}); d.render()
dim((0,14.3),(S+7.2,14.3),(0,17.2),0)
dim((S-7.3,-0.2),(S+7.2,-0.2),(0,-3.6),0)
dim((S+7.2,-0.2),(S+7.2,14.3),(S+8.3,0),90)
ax.annotate("",(0,17.0),(S+7.2,17.0),arrowprops=dict(arrowstyle="<->"))
ax.text((S+7.2)/2,17.2,f"{S+7.2:.2f} m",ha="center")
ax.annotate("",(S+8.2,-0.2),(S+8.2,14.3),arrowprops=dict(arrowstyle="<->"))
ax.text(S+8.4,7,"14.50 m",rotation=90,va="center")
ax.set_aspect("equal"); ax.set_xlim(-0.8,S+9); ax.set_ylim(-4.2,18); ax.axis("off")
ax.set_title("VUE EN PLAN DU RDC  –  murs 20 cm (cloisons douche Ch3 : 10 cm)",fontsize=11)
fig.savefig(OUT+"/plan_RDC.png",dpi=160,bbox_inches="tight"); fig.savefig(OUT+"/plan_RDC.pdf",bbox_inches="tight")
doc.saveas(OUT+"/plan_RDC.dxf")
print(W.area, len(polys))
