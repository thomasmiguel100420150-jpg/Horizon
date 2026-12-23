# blender -b -P hammer_render.py -- hammer.json outdir [still frames]
import bpy,json,sys,math,os
from mathutils import Matrix,Vector
a=sys.argv[sys.argv.index('--')+1:]; d=json.load(open(a[0])); out=a[1]; st=[int(x) for x in a[2:]]
bpy.ops.wm.read_factory_settings(use_empty=True); S=bpy.context.scene; C=S.collection
Q=Matrix(((1,0,0,0),(0,0,-1,0),(0,1,0,0),(0,0,0,1))) # roblox -> blender
def mat(n,c,rough=.6,metal=0,em=0):
    m=bpy.data.materials.new(n); m.use_nodes=True; b=m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value=(*[x**2.2 for x in c],1); b.inputs['Roughness'].default_value=rough; b.inputs['Metallic'].default_value=metal
    if em: b.inputs['Emission Color'].default_value=(*[x**2.2 for x in c],1); b.inputs['Emission Strength'].default_value=em
    return m
def ob(n,shape,size,m,bev):
    import bmesh; bm=bmesh.new()
    if shape=='Ball': bmesh.ops.create_uvsphere(bm,u_segments=24,v_segments=14,radius=.5)
    elif shape=='Cylinder': bmesh.ops.create_cone(bm,cap_ends=True,segments=28,radius1=.5,radius2=.5,depth=1,matrix=Matrix.Rotation(math.pi/2,4,'Y'))
    elif shape=='Wedge': # Roblox wedge: tall at +Z, down to nothing at -Z
        v=[bm.verts.new(p) for p in((-.5,-.5,-.5),(.5,-.5,-.5),(-.5,-.5,.5),(.5,-.5,.5),(-.5,.5,.5),(.5,.5,.5))]
        for q in((0,1,3,2),(2,3,5,4),(0,4,5,1),(0,2,4),(1,5,3)): bm.faces.new([v[i] for i in q])
        bmesh.ops.recalc_face_normals(bm,faces=bm.faces); bev=.003
    else: bmesh.ops.create_cube(bm,size=1)
    bmesh.ops.scale(bm,vec=size,verts=bm.verts); me=bpy.data.meshes.new(n); bm.to_mesh(me); bm.free(); o=bpy.data.objects.new(n,me); C.objects.link(o); me.materials.append(m)
    for p in me.polygons: p.use_smooth=True
    v=o.modifiers.new('b','BEVEL'); v.width=bev; v.segments=3; v.limit_method='ANGLE'; o.modifiers.new('n','WEIGHTED_NORMAL')
    return o
def M(v): return Matrix(((v[3],v[4],v[5],v[0]),(v[6],v[7],v[8],v[1]),(v[9],v[10],v[11],v[2]),(0,0,0,1)))
white=mat('w',(.17,.17,.19)); SZ={'Torso':(2,2,1),'Right Arm':(1,2,1),'Left Arm':(1,2,1),'Right Leg':(1,2,1),'Left Leg':(1,2,1)}
P=["HumanoidRootPart","Torso","Head","Right Arm","Left Arm","Right Leg","Left Leg","Handle"]
O={n:ob(n,'Block',s,white,.09) for n,s in SZ.items()}
hd=ob('Head','Cylinder',(1.2,1.2,1.2),white,.26); H0=Matrix.Rotation(math.pi/2,4,'Z')
W=[]; ms={}
for q in next(iter(d['weapons'].values())):
    k=(tuple(q['c']),q['mat'])
    if k not in ms: ms[k]=mat('h',q['c'],.45,.55 if q['mat']=='Metal' else 0,1.2 if q['mat']=='Neon' else 0)
    W.append((ob(q['name'],q['shape'],q['size'],ms[k],.07 if q['name'][:4] in('Plat','Core') else .025),M(q['cf'])))
# floor: checker
me=bpy.data.meshes.new('f'); me.from_pydata([(-80,-80,-3),(80,-80,-3),(80,80,-3),(-80,80,-3)],[],[(0,1,2,3)]); fl=bpy.data.objects.new('f',me); C.objects.link(fl); m=mat('floor',(.4,.4,.42),.9); n=m.node_tree; ck=n.nodes.new('ShaderNodeTexChecker'); g=n.nodes.new('ShaderNodeNewGeometry'); ck.inputs['Scale'].default_value=.25; ck.inputs['Color1'].default_value=(.16,.16,.175,1); ck.inputs['Color2'].default_value=(.07,.07,.08,1)
n.links.new(g.outputs['Position'],ck.inputs['Vector']); n.links.new(ck.outputs['Color'],n.nodes['Principled BSDF'].inputs['Base Color']); me.materials.append(m)
w=bpy.data.worlds.new('w'); S.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=(.55,.6,.68,1); w.node_tree.nodes['Background'].inputs[1].default_value=.55
def sun(r,e,ang=.15): l=bpy.data.lights.new('s','SUN'); l.energy=e; l.angle=ang; o=bpy.data.objects.new('s',l); o.rotation_euler=[math.radians(x) for x in r]; C.objects.link(o)
sun((42,12,150),2.6); sun((60,0,-60),.6)
cam=bpy.data.cameras.new('c'); cam.lens=43; co=bpy.data.objects.new('c',cam); C.objects.link(co); S.camera=co
eye=Vector((12.5,-18,6.6)); co.location=eye; co.rotation_euler=(Vector((.8,0,.3))-eye).to_track_quat('-Z','Y').to_euler()
if 'eye' in d: eye=Vector(d['eye']); co.location=eye; co.rotation_euler=(Vector(d['look'])-eye).to_track_quat('-Z','Y').to_euler()
fr=d['preview']
for f,v in enumerate(fr):
    X={p:M(v[i*12:i*12+12]) for i,p in enumerate(P)}
    def key(o,m):
        o.matrix_world=m; l,r,s=m.decompose(); o.rotation_mode='QUATERNION'
        if f and o.rotation_quaternion.dot(o['q'])<0: r=-r if r.dot(o['q'])<0 else r
        if f and r.dot(o['q'])<0: r=-r
        o['q']=r; o.location=l; o.rotation_quaternion=r; o.keyframe_insert('location',frame=f); o.keyframe_insert('rotation_quaternion',frame=f)
    for p,o in O.items(): key(o,Q@X[p])
    key(hd,Q@X['Head']@H0)
    for o,m in W: key(o,Q@X['Handle']@m)
r0=co.rotation_euler.copy() # the game's camera kick: CombatCamera's noise shake (trauma squared, 1.9 lost a second)
from mathutils import noise
for f in range(len(fr)):
    k=max([max(0,min(.12+z*.55,.75)-(f-m)/60*1.9)**2 for m,z in d.get('kick',[]) if f>=m] or [0]); t=f/60*19
    co.rotation_euler=[r0[i]+math.radians(noise.noise((t,o,0))*a_*k) for i,(o,a_) in enumerate(((1.7,1.3),(23.1,1.1),(9.3,1.7)))]; co.keyframe_insert('rotation_euler',frame=f)
for id_ in ('BLENDER_EEVEE','BLENDER_EEVEE_NEXT'):
    try: S.render.engine=id_; break
    except TypeError: pass
S.eevee.taa_render_samples=12; S.render.resolution_x,S.render.resolution_y,S.render.fps=960,600,60; S.view_settings.view_transform='Standard'; S.frame_start,S.frame_end=0,len(fr)-1
S.render.use_motion_blur=True; S.render.motion_blur_shutter=.35
out=os.path.abspath(out); os.makedirs(out,exist_ok=True); S.render.filepath=out+'/'
if st:
    S.render.resolution_percentage=d.get('pct',40)
    for f in st: S.frame_set(f); S.render.filepath=f'{out}/s{f:03}.png'; bpy.ops.render.render(write_still=True)
else: bpy.ops.render.render(animation=True)
