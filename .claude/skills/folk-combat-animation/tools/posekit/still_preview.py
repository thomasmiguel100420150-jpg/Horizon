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
white=mat('w',(.62,.64,.7)); SZ={'Torso':(2,2,1),'Right Arm':(1,2,1),'Left Arm':(1,2,1),'Right Leg':(1,2,1),'Left Leg':(1,2,1)}
P=["HumanoidRootPart","Torso","Head","Right Arm","Left Arm","Right Leg","Left Leg","Handle","Handle2"]
O={n:ob(n,'Block',s,white,.09) for n,s in SZ.items()}
hd=ob('Head','Cylinder',(1.2,1.2,1.2),white,.26); H0=Matrix.Rotation(math.pi/2,4,'Z')
W=[]; ms={}
for q in next(iter(d['weapons'].values())):
    k=(tuple(q['c']),q['mat'])
    if k not in ms: ms[k]=mat('h',q['c'],.45,.55 if q['mat']=='Metal' else 0,1.2 if q['mat']=='Neon' else 0)
    W.append(('Handle2' if q['name'][:2] in('L_','S_') or q['name']=='Handle2' else 'Handle',ob(q['name'],q['shape'],q['size'],ms[k],.07 if q['name'][:4] in('Plat','Core') else .025),M(q['cf'])))
# floor: checker
me=bpy.data.meshes.new('f'); me.from_pydata([(-400,-400,-3),(400,-400,-3),(400,400,-3),(-400,400,-3)],[],[(0,1,2,3)]); fl=bpy.data.objects.new('f',me); C.objects.link(fl); m=mat('floor',(.4,.4,.42),.9); n=m.node_tree; ck=n.nodes.new('ShaderNodeTexChecker'); g=n.nodes.new('ShaderNodeNewGeometry'); ck.inputs['Scale'].default_value=.25; ck.inputs['Color1'].default_value=(.16,.16,.175,1); ck.inputs['Color2'].default_value=(.07,.07,.08,1)
n.links.new(g.outputs['Position'],ck.inputs['Vector']); n.links.new(ck.outputs['Color'],n.nodes['Principled BSDF'].inputs['Base Color']); me.materials.append(m)
w=bpy.data.worlds.new('w'); S.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=(.55,.6,.68,1); w.node_tree.nodes['Background'].inputs[1].default_value=.55
def sun(r,e,ang=.15): l=bpy.data.lights.new('s','SUN'); l.energy=e; l.angle=ang; o=bpy.data.objects.new('s',l); o.rotation_euler=[math.radians(x) for x in r]; C.objects.link(o)
sun((42,12,150),2.6); sun((60,0,-60),.6)
cam=bpy.data.cameras.new('c'); cam.lens=43; co=bpy.data.objects.new('c',cam); C.objects.link(co); S.camera=co
eye=Vector((15,-12.5,4.6)); co.location=eye; co.rotation_euler=(Vector((.8,0,.3))-eye).to_track_quat('-Z','Y').to_euler()
if 'eye' in d: eye=Vector(d['eye']); co.location=eye; co.rotation_euler=(Vector(d['look'])-eye).to_track_quat('-Z','Y').to_euler()
fr=d['preview']
for f,v in enumerate(fr):
    if len(v)>=120: v=v[:96]+v[108:120] # katana: 8 = empty Handle2, 9 = saya -> drawn in the Handle2 slot (S_ parts)
    X={p:M(v[i*12:i*12+12]) for i,p in enumerate(P) if i*12<len(v)}
    def key(o,m):
        o.matrix_world=m; l,r,s=m.decompose(); o.rotation_mode='QUATERNION'
        if f and o.rotation_quaternion.dot(o['q'])<0: r=-r if r.dot(o['q'])<0 else r
        if f and r.dot(o['q'])<0: r=-r
        o['q']=r; o.location=l; o.rotation_quaternion=r; o.keyframe_insert('location',frame=f); o.keyframe_insert('rotation_quaternion',frame=f)
    for p,o in O.items(): key(o,Q@X[p])
    key(hd,Q@X['Head']@H0)
    for h,o,m in W: key(o,Q@X[h]@m)
E0=co.location.copy()
for f,(z,y) in enumerate(d.get('track',[])): co.location=E0+Vector((0,-z,y*.88)); co.keyframe_insert('location',frame=f)
# VFX: soft dust balls and limb wind lines
import random; random.seed(3)
def soft(n,c,attr):
    m=bpy.data.materials.new(n); m.use_nodes=True; m.surface_render_method='BLENDED'; t=m.node_tree; t.nodes.clear(); N=t.nodes.new; L=t.links.new
    o_=N('ShaderNodeOutputMaterial'); mx=N('ShaderNodeMixShader'); tr=N('ShaderNodeBsdfTransparent'); e=N('ShaderNodeEmission'); e.inputs[0].default_value=(*c,1); L(tr.outputs[0],mx.inputs[1]); L(e.outputs[0],mx.inputs[2]); L(mx.outputs[0],o_.inputs[0])
    if attr: v=N('ShaderNodeVertexColor'); v.layer_name='a'; L(v.outputs['Color'],mx.inputs[0])
    else:
        lw=N('ShaderNodeLayerWeight'); lw.inputs[0].default_value=.5; p=N('ShaderNodeMath'); p.operation='SUBTRACT'; p.inputs[0].default_value=1; L(lw.outputs['Facing'],p.inputs[1]); oi=N('ShaderNodeObjectInfo'); u=N('ShaderNodeMath'); u.operation='MULTIPLY'; pw=N('ShaderNodeMath'); pw.operation='POWER'; pw.inputs[1].default_value=2.6; L(p.outputs[0],pw.inputs[0]); L(pw.outputs[0],u.inputs[0]); L(oi.outputs['Alpha'],u.inputs[1]); L(u.outputs[0],mx.inputs[0])
    return m
def show(o,a,b):
    for f,h in((0,True),(a,False),(b,True)): o.hide_render=h; o.keyframe_insert('hide_render',frame=f)
dm={1:soft('dust',(.3,.3,.33),False),0:soft('air',(.8,.85,.9),False)}; bm_=__import__('bmesh').new(); __import__('bmesh').ops.create_uvsphere(bm_,u_segments=20,v_segments=12,radius=.5); balls={}
for k,m_ in dm.items(): me=bpy.data.meshes.new('ball'); bm_.to_mesh(me); me.materials.append(m_); [setattr(p,'use_smooth',True) for p in me.polygons]; balls[k]=me
for f,x,y,z,n_,size,see,tint in d.get('fx',[]):
    for _ in range(n_):
        o=bpy.data.objects.new('p',balls[tint]); C.objects.link(o); o.visible_shadow=False; an=random.uniform(0,6.283); sp=random.uniform(2,5)*(1+size*.35); up=random.uniform(.1,.5); life=int(random.uniform(15,24)); show(o,f+1,f+1+life)
        for i in range(0,life+1,3):
            t=i/60; q=(1-math.exp(-4*t))/4*sp; u=i/life; o.location=(x+math.cos(an)*(q+size*.22),-(z+math.sin(an)*(q+size*.22)),y+up*q); o.scale=[size*(.4+.6*u)*g_ for g_ in(1,1,.8)]; o.color=(1,1,1,(1-see)*(1-u)*.55); o.keyframe_insert('location',frame=f+1+i); o.keyframe_insert('scale',frame=f+1+i); o.keyframe_insert('color',frame=f+1+i)
wm=soft('wind',(.78,.86,.96),True); on=set(d.get('wind',[])); cams=[E0+Vector((0,-z,y*.88)) for z,y in d['track']]
tip=lambda f,p: (Q@M(fr[f][p*12:p*12+12])@Matrix.Translation((0,-.875,0))).to_translation()
for f in range(len(fr)):
    hs=[g_ for g_ in range(f,max(0,f-10),-1) if g_ in on]
    if len(hs)<2: continue
    V=[];Fa=[];A=[]
    for p in(3,4,5,6):
        pts=[tip(g_,p) for g_ in hs]; b0=len(V)
        for i,q in enumerate(pts):
            u=(f-hs[i])/10; tg=pts[max(0,i-1)]-pts[min(len(pts)-1,i+1)]; s_=tg.cross(cams[f]-q); s_=s_.normalized()*.125*(1-u) if s_.length>1e-6 else Vector(); V+=[q+s_,q-s_]; A+=[.28*(1-u)]*2
            if i: k=b0+2*i; Fa.append((k-2,k-1,k+1,k))
    me=bpy.data.meshes.new('t'); me.from_pydata(V,[],Fa); ca=me.color_attributes.new('a','FLOAT_COLOR','POINT')
    for i,x in enumerate(A): ca.data[i].color=(x,x,x,1)
    me.materials.append(wm); o=bpy.data.objects.new('t',me); C.objects.link(o); o.visible_shadow=False; show(o,f,f+1)
gm=mat('grit',(.2,.18,.17),.95); gme=bpy.data.meshes.new('g'); b2=__import__('bmesh').new(); __import__('bmesh').ops.create_icosphere(b2,subdivisions=1,radius=.5); b2.to_mesh(gme); gme.materials.append(gm)
km=bpy.data.materials.new('scuff'); km.use_nodes=True; km.surface_render_method='BLENDED'; t_=km.node_tree; t_.nodes.clear(); N=t_.nodes.new; L=t_.links.new
o_=N('ShaderNodeOutputMaterial'); mx=N('ShaderNodeMixShader'); tr=N('ShaderNodeBsdfTransparent'); e=N('ShaderNodeEmission'); e.inputs[0].default_value=(.016,.014,.012,1); tc=N('ShaderNodeTexCoord'); ln=N('ShaderNodeVectorMath'); ln.operation='LENGTH'; mr=N('ShaderNodeMapRange'); mr.interpolation_type='SMOOTHSTEP'; mr.inputs[1].default_value=.5; mr.inputs[2].default_value=.08; mr.inputs[3].default_value=0; mr.inputs[4].default_value=1; oi=N('ShaderNodeObjectInfo'); u_=N('ShaderNodeMath'); u_.operation='MULTIPLY'
L(tc.outputs['Object'],ln.inputs[0]); L(ln.outputs['Value'],mr.inputs[0]); L(mr.outputs[0],u_.inputs[0]); L(oi.outputs['Alpha'],u_.inputs[1]); L(u_.outputs[0],mx.inputs[0]); L(tr.outputs[0],mx.inputs[1]); L(e.outputs[0],mx.inputs[2]); L(mx.outputs[0],o_.inputs[0])
kme=bpy.data.meshes.new('k'); kme.from_pydata([(-.5,-.5,0),(.5,-.5,0),(.5,.5,0),(-.5,.5,0)],[],[(0,1,2,3)]); kme.materials.append(km)
for f,x,z,g_,size,see,v in d.get('dirt',[]):
    o=bpy.data.objects.new('k',kme); C.objects.link(o); o.visible_shadow=False; life=75; show(o,f+1,f+1+life); o.location=(x,-z,-2.97)
    for u,sc,al in((0,.8,1),(.15,1,1),(.4,1.03,1),(1,1.1,0)): o.scale=[size*sc]*3; o.color=(1,1,1,(1-see)*al); o.keyframe_insert('scale',frame=f+1+life*u); o.keyframe_insert('color',frame=f+1+life*u)
    ku=Vector((0,-v/34,1)).normalized() # thrown back: the runner goes towards +y in Blender
    for _ in range(g_):
        o=bpy.data.objects.new('g',gme); C.objects.link(o); dr=(ku+Vector([random.gauss(0,.3) for _ in range(3)])).normalized(); vel=dr*random.uniform(7,14); life=int(random.uniform(17,30)); sz=random.uniform(.11,.23); show(o,f+1,f+1+life)
        for i in range(0,life+1,2): t=i/60; o.location=(x+vel.x*t,-z+vel.y*t,max(-2.95,-2.9+vel.z*t-31*t*t)); o.scale=[sz*(1-.35*i/life)]*3; o.keyframe_insert('location',frame=f+1+i); o.keyframe_insert('scale',frame=f+1+i)
r0=co.rotation_euler.copy() # the game's camera kick: CombatCamera's noise shake (trauma squared, 1.9 lost a second)
from mathutils import noise
for f in range(len(fr)):
    k=max([max(0,min(.12+z*.55,.75)-(f-m)/60*1.9)**2 for m,z in d.get('kick',[]) if f>=m] or [0]); t=f/60*19
    co.rotation_euler=[r0[i]+math.radians(noise.noise((t,o,0))*a_*k) for i,(o,a_) in enumerate(((1.7,1.3),(23.1,1.1),(9.3,1.7)))]; co.keyframe_insert('rotation_euler',frame=f)
for id_ in ('BLENDER_EEVEE','BLENDER_EEVEE_NEXT'):
    try: S.render.engine=id_; break
    except TypeError: pass
S.eevee.taa_render_samples=12; S.render.resolution_x,S.render.resolution_y,S.render.fps=960,600,60; S.view_settings.view_transform='Standard'; S.frame_start,S.frame_end=0,len(fr)-1
S.render.use_motion_blur=bool(d.get("blur",1)); S.render.motion_blur_shutter=.35
out=os.path.abspath(out); os.makedirs(out,exist_ok=True); S.render.filepath=out+'/'
if st:
    S.render.resolution_percentage=d.get('pct',40)
    for f in st: S.frame_set(f); S.render.filepath=f'{out}/s{f:03}.png'; bpy.ops.render.render(write_still=True)
else: S.frame_start,S.frame_end=int(os.environ.get('FS',0)),min(int(os.environ.get('FE',9999)),len(fr)-1); bpy.ops.render.render(animation=True)
