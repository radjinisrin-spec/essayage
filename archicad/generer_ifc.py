import math, numpy as np, ifcopenshell, ifcopenshell.api as api, ifcopenshell.util.placement
S=0.025; OX=50; OY=872.5
def X(p): return round((p-OX)*S/0.05)*0.05
def Y(p): return round((OY-p)*S/0.05)*0.05
T=0.20; H=3.0
# walls: (x1,y1,x2,y2) in px, openings: list of (type, a, b) in px along wall axis
W=[
 # top cuisine+ch3
 (290.5,281.5,593.5,281.5,[('D',379,415)]),
 (290.5,281.5,290.5,872.5,[]),
 (421.5,281.5,421.5,459.5,[]),
 (593.5,281.5,593.5,459.5,[('W',289,322),('W',356,425)]),
 (484,281.5,484,329,[('D',285,318)]),
 (484,329,593.5,329,[]),
 (290.5,459.5,593.5,459.5,[('S',321,381),('D',463,497)]),
 (118.5,308.5,290.5,308.5,[('W',174,244)]),
 (118.5,308.5,118.5,459.5,[('D',377,411)]),
 (27.5,364.5,118.5,364.5,[]),
 (27.5,412,118.5,412,[]),
 (27.5,364.5,27.5,459.5,[('W',373,404),('W',418,450)]),
 (27.5,459.5,290.5,459.5,[('D',82,115),('D',250,287)]),
 (70.5,459.5,70.5,631.5,[('W',514,584)]),
 (242.5,459.5,242.5,631.5,[]),
 (50,631.5,242.5,631.5,[('D',199,234)]),
 (180.5,631.5,180.5,700.5,[]),
 (50,700.5,290.5,700.5,[('D',145,180),('D',250,287)]),
 (50,631.5,50,872.5,[('W',649,679),('W',749,819)]),
 (50,872.5,290.5,872.5,[('W',152,220)]),
 (290.5,534.5,593.5,534.5,[('S',297,357)]),
 (593.5,534.5,593.5,872.5,[('W',588,657),('W',757,826)]),
 (290.5,872.5,395,872.5,[('W',308,376)]),
 (502,872.5,593.5,872.5,[('W',516,585)]),
 (395,872.5,395,917,[]),
 (395,917,502,917,[('S',420,480)]),
 (502,917,502,872.5,[]),
]
ROOMS=[
 ('Chambre 2',[(118.5,308.5),(290.5,308.5),(290.5,459.5),(118.5,459.5)]),
 ('Toilettes 1',[(27.5,364.5),(118.5,364.5),(118.5,412),(27.5,412)]),
 ('Toilettes 2',[(27.5,412),(118.5,412),(118.5,459.5),(27.5,459.5)]),
 ('Cuisine',[(290.5,281.5),(421.5,281.5),(421.5,459.5),(290.5,459.5)]),
 ('Chambre 3',[(421.5,281.5),(484,281.5),(484,329),(593.5,329),(593.5,459.5),(421.5,459.5)]),
 ('Toilettes Ch3',[(484,281.5),(593.5,281.5),(593.5,329),(484,329)]),
 ('Chambre 1',[(70.5,459.5),(242.5,459.5),(242.5,631.5),(70.5,631.5)]),
 ('Toilettes ChP',[(50,631.5),(180.5,631.5),(180.5,700.5),(50,700.5)]),
 ('Chambre P',[(50,700.5),(290.5,700.5),(290.5,872.5),(50,872.5)]),
 ('Degagement',[(242.5,459.5),(593.5,459.5),(593.5,534.5),(290.5,534.5),(290.5,700.5),(242.5,700.5)]),
 ('SAM / Sejour',[(290.5,534.5),(593.5,534.5),(593.5,872.5),(502,872.5),(502,917),(395,917),(395,872.5),(290.5,872.5)]),
]
TERR=[('Terrasse arriere',[(290.5,238),(597,238),(597,281.5),(290.5,281.5)]),
      ('Terrasse avant',[(293,872.5),(597,872.5),(597,1000),(293,1000)])]

f=api.run('project.create_file',version='IFC4')
proj=api.run('root.create_entity',f,ifc_class='IfcProject',name='Villa RDC')
lu=api.run('unit.add_si_unit',f,unit_type='LENGTHUNIT'); au=api.run('unit.add_si_unit',f,unit_type='AREAUNIT'); vu=api.run('unit.add_si_unit',f,unit_type='VOLUMEUNIT'); pa=api.run('unit.add_si_unit',f,unit_type='PLANEANGLEUNIT'); api.run('unit.assign_unit',f,units=[lu,au,vu,pa])
ctx=api.run('context.add_context',f,context_type='Model')
body=api.run('context.add_context',f,context_type='Model',context_identifier='Body',target_view='MODEL_VIEW',parent=ctx)
site=api.run('root.create_entity',f,ifc_class='IfcSite',name='Terrain')
bld=api.run('root.create_entity',f,ifc_class='IfcBuilding',name='Villa')
st=api.run('root.create_entity',f,ifc_class='IfcBuildingStorey',name='RDC')
api.run('aggregate.assign_object',f,relating_object=proj,products=[site])
api.run('aggregate.assign_object',f,relating_object=site,products=[bld])
api.run('aggregate.assign_object',f,relating_object=bld,products=[st])
for e in (site,bld,st): api.run('geometry.edit_object_placement',f,product=e)

def M(x,y,z,ang):
    m=np.eye(4); c,s=math.cos(ang),math.sin(ang)
    m[:3,:3]=[[c,-s,0],[s,c,0],[0,0,1]]; m[:3,3]=[x,y,z]; return m

nW=nD=nF=0
for i,(x1,y1,x2,y2,ops) in enumerate(W):
    ax,ay,bx,by=X(x1),Y(y1),X(x2),Y(y2)
    L=math.hypot(bx-ax,by-ay); ang=math.atan2(by-ay,bx-ax)
    # extend by half thickness at both ends for clean corners
    e=T/2; sx,sy=ax-e*math.cos(ang),ay-e*math.sin(ang)
    w=api.run('root.create_entity',f,ifc_class='IfcWall',name=f'Mur {i+1}',predefined_type='SOLIDWALL')
    rep=api.run('geometry.add_wall_representation',f,context=body,length=L+T,height=H,thickness=T)
    api.run('geometry.assign_representation',f,product=w,representation=rep)
    # wall rep: x along length 0..L, y 0..thickness -> offset by -T/2 in local y
    api.run('geometry.edit_object_placement',f,product=w,matrix=M(sx+e*math.sin(ang),sy-e*math.cos(ang),0,ang))
    api.run('spatial.assign_container',f,relating_structure=st,products=[w]); nW+=1
    hz = abs(y1-y2)<1
    for typ,a,b in ops:
        pa,pb=(X(a),X(b)) if hz else (Y(a),Y(b))
        # distance along wall from start point
        if hz: da,db=sorted([abs(pa-ax),abs(pb-ax)])
        else:  da,db=sorted([abs(pa-ay),abs(pb-ay)])
        wd=round((db-da)/0.05)*0.05; mid=(da+db)/2; d0=mid-wd/2+e
        if typ=='W': z,h=1.0,1.2
        elif typ=='S': z,h=0.0,2.2
        else: z,h=0.0,2.1
        op=api.run('root.create_entity',f,ifc_class='IfcOpeningElement',name='Ouverture')
        orp=api.run('geometry.add_wall_representation',f,context=body,length=wd,height=h,thickness=T+0.1)
        api.run('geometry.assign_representation',f,product=op,representation=orp)
        wm=ifcopenshell.util.placement.get_local_placement(w.ObjectPlacement)
        lm=np.eye(4); lm[:3,3]=[d0,-0.05,z]
        api.run('geometry.edit_object_placement',f,product=op,matrix=wm@lm)
        api.run('feature.add_feature',f,feature=op,element=w)
        if typ=='W':
            el=api.run('root.create_entity',f,ifc_class='IfcWindow',name=f'Fenetre {wd:.2f}x{h:.2f}')
            r=api.run('geometry.add_window_representation',f,context=body,overall_height=h,overall_width=wd)
            nF+=1
        else:
            el=api.run('root.create_entity',f,ifc_class='IfcDoor',name=('Porte coulissante' if typ=='S' else 'Porte')+f' {wd:.2f}x{h:.2f}')
            r=api.run('geometry.add_door_representation',f,context=body,overall_height=h,overall_width=wd,
                      operation_type='SLIDING_TO_LEFT' if typ=='S' else 'SINGLE_SWING_LEFT')
            nD+=1
        el.OverallWidth=wd; el.OverallHeight=h
        api.run('geometry.assign_representation',f,product=el,representation=r)
        lm2=np.eye(4); lm2[:3,3]=[d0,0,z]
        api.run('geometry.edit_object_placement',f,product=el,matrix=wm@lm2)
        api.run('feature.add_filling',f,opening=op,element=el)
        api.run('spatial.assign_container',f,relating_structure=st,products=[el])

def poly(pts): return [(X(a),Y(b)) for a,b in pts]
area=0
for name,pts in ROOMS:
    sp=api.run('root.create_entity',f,ifc_class='IfcSpace',name=name,predefined_type='INTERNAL')
    sp.LongName=name
    p=poly(pts)
    prof=f.createIfcArbitraryClosedProfileDef('AREA',None,f.createIfcPolyline([f.createIfcCartesianPoint(q) for q in p+[p[0]]]))
    sol=f.createIfcExtrudedAreaSolid(prof,f.createIfcAxis2Placement3D(f.createIfcCartesianPoint((0.,0.,0.))),f.createIfcDirection((0.,0.,1.)),H)
    rep=f.createIfcShapeRepresentation(body,'Body','SweptSolid',[sol])
    api.run('geometry.assign_representation',f,product=sp,representation=rep)
    api.run('geometry.edit_object_placement',f,product=sp)
    api.run('aggregate.assign_object',f,relating_object=st,products=[sp])
for name,pts in TERR:
    sl=api.run('root.create_entity',f,ifc_class='IfcSlab',name=name,predefined_type='FLOOR')
    p=poly(pts)
    prof=f.createIfcArbitraryClosedProfileDef('AREA',None,f.createIfcPolyline([f.createIfcCartesianPoint(q) for q in p+[p[0]]]))
    sol=f.createIfcExtrudedAreaSolid(prof,f.createIfcAxis2Placement3D(f.createIfcCartesianPoint((0.,0.,-0.15))),f.createIfcDirection((0.,0.,1.)),0.15)
    api.run('geometry.assign_representation',f,product=sl,representation=f.createIfcShapeRepresentation(body,'Body','SweptSolid',[sol]))
    api.run('geometry.edit_object_placement',f,product=sl)
    api.run('spatial.assign_container',f,relating_structure=st,products=[sl])
f.write('/home/user/essayage/archicad/plan_RDC.ifc')
print(nW,'murs',nD,'portes',nF,'fenetres')
for name,pts in ROOMS:
    p=poly(pts); a=0.5*abs(sum(p[i][0]*p[i-1][1]-p[i-1][0]*p[i][1] for i in range(len(p))))
    print(f'{name}: {a:.1f} m2 (axes)')
xs=[X(w[0]) for w in W]+[X(w[2]) for w in W]; ys=[Y(w[1]) for w in W]+[Y(w[3]) for w in W]
print('emprise',min(xs),max(xs),min(ys),max(ys))
