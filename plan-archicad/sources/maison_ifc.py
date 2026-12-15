"""Génère maison_RDC.ifc (murs, dalles, acrotères, portes, fenêtres, façade) pour ArchiCAD."""
import sys, ifcopenshell, ifcopenshell.api as api, ifcopenshell.guid as G
from shapely.geometry import box, Point, Polygon
from shapely.ops import unary_union
from donnees import *

OUT = sys.argv[1]
f = api.run("project.create_file", version="IFC4")
proj = api.run("root.create_entity", f, ifc_class="IfcProject", name="Maison RDC")
api.run("unit.assign_unit", f, length={"is_metric": True, "raw": "METERS"})
ctx = api.run("context.add_context", f, context_type="Model")
body = api.run("context.add_context", f, context_type="Model", context_identifier="Body",
               target_view="MODEL_VIEW", parent=ctx)
site = api.run("root.create_entity", f, ifc_class="IfcSite", name="Terrain")
bat = api.run("root.create_entity", f, ifc_class="IfcBuilding", name="Maison")
rdc = api.run("root.create_entity", f, ifc_class="IfcBuildingStorey", name="RDC")
rdc.Elevation = 0.0
api.run("aggregate.assign_object", f, relating_object=proj, products=[site])
api.run("aggregate.assign_object", f, relating_object=site, products=[bat])
api.run("aggregate.assign_object", f, relating_object=bat, products=[rdc])
for e in (site, bat, rdc):
    e.ObjectPlacement = f.createIfcLocalPlacement(None, f.createIfcAxis2Placement3D(f.createIfcCartesianPoint((0.,0.,0.))))

P3 = lambda *c: f.createIfcCartesianPoint(tuple(float(v) for v in c))
D = lambda *c: f.createIfcDirection(tuple(float(v) for v in c))
def ax3(x,y,z,axis=None,ref=None): return f.createIfcAxis2Placement3D(P3(x,y,z), axis and D(*axis), ref and D(*ref))
def poly2d(coords):
    pts=[P3(x,y) for x,y in coords]
    if coords[0]!=coords[-1]: pts.append(pts[0])
    return f.createIfcPolyline(pts)
def profile(poly):
    out = poly2d(list(poly.exterior.coords))
    if poly.interiors:
        return f.createIfcArbitraryProfileDefWithVoids("AREA",None,out,[poly2d(list(i.coords)) for i in poly.interiors])
    return f.createIfcArbitraryClosedProfileDef("AREA",None,out)
def extr(poly, z0, h): return f.createIfcExtrudedAreaSolid(profile(poly), ax3(0,0,z0), D(0,0,1), float(h))

STY = {}
def style(nom, rgb, tr=0.0):
    STY[nom] = f.createIfcSurfaceStyle(nom,"BOTH",[f.createIfcSurfaceStyleRendering(
        f.createIfcColourRgb(None,*rgb), tr, None,None,None,None,None,None,"NOTDEFINED")])
style("enduit",(0.93,0.92,0.89)); style("pierre",(0.22,0.23,0.25)); style("bois",(0.55,0.33,0.18))
style("menuiserie",(0.15,0.16,0.18)); style("verre",(0.55,0.70,0.80),0.6); style("dalle",(0.80,0.80,0.80))
style("porte",(0.20,0.22,0.26))

def produit(cls, nom, items, predefined=None):
    e = api.run("root.create_entity", f, ifc_class=cls, name=nom)
    if predefined: e.PredefinedType = predefined
    e.ObjectPlacement = f.createIfcLocalPlacement(rdc.ObjectPlacement, ax3(0,0,0))
    for it,st in items: f.createIfcStyledItem(it,[STY[st]],None)
    e.Representation = f.createIfcProductDefinitionShape(None,None,[
        f.createIfcShapeRepresentation(body,"Body","SweptSolid",[i for i,_ in items])])
    elems.append(e); return e
elems = []
R = lambda x0,y0,x1,y1: box(S+x0,y0,S+x1,y1)

# ---- murs ----
ifc_murs = []
for i,(x0,y0,x1,y1) in enumerate(murs):
    g = R(x0,y0,x1,y1)
    w = produit("IfcWall", f"Mur {i+1}", [(extr(g,0,H_MUR),"enduit")])
    ifc_murs.append((g,w))

# ---- dalles, acrotère ----
emprise = Polygon(unary_union([g for g,_ in ifc_murs]).exterior)
produit("IfcSlab","Dallage", [(extr(emprise,-0.15,0.15),"dalle")], "FLOOR")
produit("IfcSlab","Dalle toiture", [(extr(emprise,H_MUR,EP_DALLE),"dalle")], "ROOF")
acro = emprise.difference(emprise.buffer(-0.2, join_style=2))
produit("IfcWall","Acrotère", [(extr(acro,H_MUR+EP_DALLE,H_ACRO),"enduit")], "PARAPET")

# ---- solides verticaux dans le plan d'un mur ----
def plan_mur(o):   # renvoie (axis, ref) : local X = le long du mur, local Y = z
    return ((0,-1,0),(1,0,0)) if o=='h' else ((1,0,0),(0,1,0))
def frontal(o, u_pos, w_pos, prof2d, depth):
    """prof2d en (u,z) ; extrudé sur 'depth' depuis la coordonnée w_pos (y pour 'h', x pour 'v')."""
    axis,ref = plan_mur(o)
    pos = (0,w_pos,0) if o=='h' else (w_pos,0,0)
    return f.createIfcExtrudedAreaSolid(prof2d, ax3(*pos,axis,ref), D(0,0,1), float(depth))
def rect2d(u0,v0,u1,v1): return f.createIfcArbitraryClosedProfileDef("AREA",None,poly2d([(u0,v0),(u1,v0),(u1,v1),(u0,v1)]))
def cadre2d(u0,v0,u1,v1,e):
    return f.createIfcArbitraryProfileDefWithVoids("AREA",None,
        poly2d([(u0,v0),(u1,v0),(u1,v1),(u0,v1)]), [poly2d([(u0+e,v0+e),(u1-e,v0+e),(u1-e,v1-e),(u0+e,v1-e)])])

def ouverture(x0,y0,x1,y1,z0,h,cls,nom,remplir=True):
    g = R(x0,y0,x1,y1); o = 'h' if (x1-x0)>(y1-y0) else 'v'
    if o=='h': u0,u1,w0,w1 = S+x0,S+x1,y0,y1
    else:      u0,u1,w0,w1 = y0,y1,S+x0,S+x1
    # face arrière du mur pour l'extrusion : 'h' extrude vers -y depuis w1 ; 'v' vers +x depuis w0
    start = w1+0.05 if o=='h' else w0-0.05
    sol = frontal(o,0,start,rect2d(u0,z0,u1,z0+h),(w1-w0)+0.10)
    op = api.run("root.create_entity", f, ifc_class="IfcOpeningElement", name="Ouverture "+nom)
    op.ObjectPlacement = f.createIfcLocalPlacement(rdc.ObjectPlacement, ax3(0,0,0))
    op.Representation = f.createIfcProductDefinitionShape(None,None,[f.createIfcShapeRepresentation(body,"Body","SweptSolid",[sol])])
    hote = [w for gw,w in ifc_murs if gw.intersection(g).area>1e-6]
    for w in hote[:1]:
        f.createIfcRelVoidsElement(G.new(),None,None,None,w,op)
    if not remplir: return
    mid = (w0+w1)/2
    if cls=="IfcWindow":
        items=[(frontal(o,0,mid+0.04 if o=='h' else mid-0.04,cadre2d(u0,z0,u1,z0+h,0.06),0.08),"menuiserie"),
               (frontal(o,0,mid+0.01 if o=='h' else mid-0.01,rect2d(u0+0.06,z0+0.06,u1-0.06,z0+h-0.06),0.02),"verre")]
        if u1-u0>1.0:
            um=(u0+u1)/2; items.append((frontal(o,0,mid+0.04 if o=='h' else mid-0.04,rect2d(um-0.03,z0,um+0.03,z0+h),0.08),"menuiserie"))
    else:
        items=[(frontal(o,0,mid+0.025 if o=='h' else mid-0.025,rect2d(u0,z0,u1,z0+h),0.05),"porte")]
    e = produit(cls,nom,items)
    e.OverallWidth, e.OverallHeight = float(u1-u0), float(h)
    f.createIfcRelFillsElement(G.new(),None,None,None,op,e)

for i,(x0,y0,x1,y1,o,s,ch,h) in enumerate(portes): ouverture(x0,y0,x1,y1,0,h,"IfcDoor",f"Porte {i+1}")
for i,(x0,y0,x1,y1,h) in enumerate(passages): ouverture(x0,y0,x1,y1,0,h,None,f"Passage {i+1}",remplir=False)
for i,(x0,y0,x1,y1,a,h) in enumerate(fenetres): ouverture(x0,y0,x1,y1,a,h,"IfcWindow",f"Fenêtre {i+1}")

# fenêtre ronde
cx,cz,r = oculus
circ = lambda rr: f.createIfcCircleProfileDef("AREA",None,f.createIfcAxis2Placement2D(P3(S+cx,cz)),float(rr))
op = api.run("root.create_entity", f, ifc_class="IfcOpeningElement", name="Ouverture oculus")
op.ObjectPlacement = f.createIfcLocalPlacement(rdc.ObjectPlacement, ax3(0,0,0))
op.Representation = f.createIfcProductDefinitionShape(None,None,[f.createIfcShapeRepresentation(body,"Body","SweptSolid",[frontal('h',0,0.05,circ(r),0.30)])])
f.createIfcRelVoidsElement(G.new(),None,None,None,ifc_murs[0][1],op)
ring = f.createIfcCircleHollowProfileDef("AREA",None,f.createIfcAxis2Placement2D(P3(S+cx,cz)),float(r),0.05)
win = produit("IfcWindow","Oculus",[(frontal('h',0,-0.06,ring,0.08),"menuiserie"),(frontal('h',0,-0.09,circ(r-0.05),0.02),"verre")])
f.createIfcRelFillsElement(G.new(),None,None,None,op,win)

# ---- façade ----
cls_mat = {}
for i,(x0,y0,x1,y1,z0,z1,mat) in enumerate(facade):
    g = R(x0,y0,x1,y1)
    if mat=="pierre": cls,nom,pt = "IfcWall","Bloc pierre",None
    elif mat=="bois" or (z1-z0)<0.4 and z0<0.5: cls,nom,pt = "IfcSlab","Terrasse bois" if mat=="bois" else "Marche","FLOOR"
    elif z0>2.9 and (x1-x0)>3 and (y1-y0)>1.5: cls,nom,pt = "IfcSlab","Auvent entrée","ROOF"
    elif z0>2.9: cls,nom,pt = "IfcBeam","Bandeau cadre",None
    elif (x1-x0)<0.3: cls,nom,pt = "IfcColumn","Lame verticale" if y0<-2 else "Poteau cadre",None
    else: cls,nom,pt = "IfcBuildingElementProxy","Élément",None
    produit(cls,nom,[(extr(g,z0,z1-z0),mat)],pt)

# ---- pièces (zones ArchiCAD) ----
vides = emprise.difference(unary_union([g for g,_ in ifc_murs]))
for cell in getattr(vides,"geoms",[vides]):
    noms = [n for n,x,y,_ in pieces if cell.contains(Point(S+x,y))]
    if not noms: continue
    nom = " / ".join(dict.fromkeys(noms))
    sp = api.run("root.create_entity", f, ifc_class="IfcSpace", name=nom)
    sp.LongName = f"{nom} – {cell.area:.2f} m²"
    sp.ObjectPlacement = f.createIfcLocalPlacement(rdc.ObjectPlacement, ax3(0,0,0))
    sp.Representation = f.createIfcProductDefinitionShape(None,None,[f.createIfcShapeRepresentation(body,"Body","SweptSolid",[extr(cell,0,H_MUR)])])
    api.run("aggregate.assign_object", f, relating_object=rdc, products=[sp])

api.run("spatial.assign_container", f, relating_structure=rdc, products=elems)
f.write(OUT)
print("éléments:", len(elems), "->", OUT)
