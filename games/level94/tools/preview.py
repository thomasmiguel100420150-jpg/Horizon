"""blender -b -P tools/preview.py -- <saida.png|dir> <modo>
Previa aproximada do mapa (cores e formas exatas; materiais, ceu e grama do Roblox NAO aparecem aqui)."""
import bpy, json, sys, math, os
from mathutils import Matrix, Vector
a = sys.argv[sys.argv.index("--")+1:]
out, views = a[0], json.loads(open(a[1]).read())
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
d = json.load(open("build/map.json"))
B = Matrix(((1,0,0,0),(0,0,-1,0),(0,1,0,0),(0,0,0,1)))  # Y-up -> Z-up
mats = {}
NOISE = {"Brick":.25,"Grass":.3,"LeafyGrass":.45,"Slate":.3,"Asphalt":.3,"Cobblestone":.35,"RoofShingles":.35,"WoodPlanks":.12,"Wood":.12,"CorrodedMetal":.4,"Fabric":.12,"Limestone":.12,"Concrete":.15}
def mat(m, c, t):
    k = (m, tuple(round(v,2) for v in c), round(t,1))
    if k in mats: return mats[k]
    x = bpy.data.materials.new(m); x.use_nodes = True
    n = x.node_tree.nodes; b = n["Principled BSDF"]; L = x.node_tree.links
    lin = [v**2.2 for v in c]
    b.inputs["Roughness"].default_value = .25 if m in("Glass","Metal","Marble") else .9
    b.inputs["Metallic"].default_value = .5 if m=="Metal" else 0
    b.inputs["Base Color"].default_value = (*lin,1)
    if m in NOISE:
        tc=n.new("ShaderNodeNewGeometry"); no=n.new("ShaderNodeTexNoise"); no.inputs["Scale"].default_value=1.2
        r=n.new("ShaderNodeValToRGB"); q=NOISE[m]
        r.color_ramp.elements[0].position=.3; r.color_ramp.elements[1].position=.7
        r.color_ramp.elements[0].color=(*[v*(1-q) for v in lin],1); r.color_ramp.elements[1].color=(*[min(1,v*(1+q)) for v in lin],1)
        L.new(tc.outputs["Position"],no.inputs["Vector"]); L.new(no.outputs["Fac"],r.inputs["Fac"]); L.new(r.outputs["Color"],b.inputs["Base Color"])
    if m=="Neon": b.inputs["Emission Color"].default_value=(*lin,1); b.inputs["Emission Strength"].default_value=2
    if t>0: b.inputs["Alpha"].default_value=1-t
    mats[k]=x; return x
def prim(kind):
    if kind=="Cylinder":
        bpy.ops.mesh.primitive_cylinder_add(vertices=24,radius=.5,depth=1); o=bpy.context.object; o.data.transform(Matrix.Rotation(math.pi/2,4,'Y'))
        for p in o.data.polygons: p.use_smooth = len(p.vertices)==4
    elif kind=="Ball":
        bpy.ops.mesh.primitive_uv_sphere_add(segments=20,ring_count=12,radius=.5); o=bpy.context.object
        for p in o.data.polygons: p.use_smooth=True
    else:
        if kind=="Wedge": v=[(-.5,-.5,-.5),(.5,-.5,-.5),(-.5,-.5,.5),(.5,-.5,.5),(-.5,.5,.5),(.5,.5,.5)]; f=[(0,1,3,2),(2,3,5,4),(0,4,5,1),(0,2,4),(1,5,3)]
        else:
            v=[(x,y,z) for x in(-.5,.5) for y in(-.5,.5) for z in(-.5,.5)]; f=[(0,1,3,2),(4,6,7,5),(0,4,5,1),(2,3,7,6),(0,2,6,4),(1,5,7,3)]
        me=bpy.data.meshes.new(kind); me.from_pydata(v,[],f); o=bpy.data.objects.new(kind,me)
        import bmesh; bm=bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm,faces=bm.faces); bm.to_mesh(me); bm.free()
        return me
    me=o.data; bpy.data.objects.remove(o); return me
base={k:prim(k) for k in("Block","Wedge","Cylinder","Ball")}
cache={}; lights=[]
for p in d["parts"]:
    m=mat(p["m"],p["c"],p["t"]); k=(p["sh"],m.name)
    if k not in cache: me=base[p["sh"]].copy(); me.materials.append(m); cache[k]=me
    o=bpy.data.objects.new(p["n"],cache[k]); c=p["cf"]
    M=Matrix(((c[3],c[4],c[5],c[0]),(c[6],c[7],c[8],c[1]),(c[9],c[10],c[11],c[2]),(0,0,0,1)))
    o.matrix_world=B@M@Matrix.Diagonal((*p["s"],1)); sc.collection.objects.link(o)
    if p.get("l"):
        l=p["l"]; q=bpy.data.lights.new("l","POINT"); q.energy=l[0]*l[1]**2*1.3; q.color=l[2:5]; q.shadow_soft_size=.6
        lo=bpy.data.objects.new("l",q); lo.location=o.matrix_world.translation+Vector((0,0,-1.3)); sc.collection.objects.link(lo); lights.append((lo,p["n"]))
h=d["height"]; n=int(h["half"]*2/h["step"])+1
v=[(-h["half"]+i*h["step"],h["half"]-j*h["step"],h["y"][j*n+i]) for j in range(n) for i in range(n)]
f=[(j*n+i,(j+1)*n+i,(j+1)*n+i+1,j*n+i+1) for j in range(n-1) for i in range(n-1)]
me=bpy.data.meshes.new("t"); me.from_pydata(v,[],f); me.materials.append(mat("Grass",(.36,.47,.22),0)); me.materials.append(mat("Slate",(.45,.36,.26),0))
for p in me.polygons:
    p.use_smooth=True; x,y=p.center.x,-p.center.y
    if 130<y<350 and abs(x-14*math.sin((y-130)/60)*min(1,(y-130)/70))<4: p.material_index=1
sc.collection.objects.link(bpy.data.objects.new("t",me))
sun=bpy.data.lights.new("s","SUN"); so=bpy.data.objects.new("s",sun); sc.collection.objects.link(so); sun.angle=.02
w=bpy.data.worlds.new("w"); sc.world=w; w.use_nodes=True
cam=bpy.data.cameras.new("c"); co=bpy.data.objects.new("c",cam); sc.collection.objects.link(co); sc.camera=co; cam.clip_end=3000; cam.sensor_fit='VERTICAL'
eng=[e.identifier for e in bpy.types.RenderSettings.bl_rna.properties["engine"].enum_items]
sc.render.engine="CYCLES"; sc.cycles.samples=int(a[2]) if len(a)>2 else 12; sc.cycles.use_denoising=True; sc.cycles.max_bounces=3; sc.cycles.transparent_max_bounces=6
sc.render.resolution_x,sc.render.resolution_y=(int(a[3]),int(a[3])*9//16) if len(a)>3 else (640,360); sc.view_settings.view_transform="AgX"; sc.render.use_persistent_data=True
for vw in views:
    night=vw.get("night",False)
    bg=w.node_tree.nodes["Background"]; bg.inputs[0].default_value=(.012,.018,.04,1) if night else (.45,.6,.8,1); bg.inputs[1].default_value=.8 if night else 1
    sun.energy=.12 if night else 3.2; sun.color=(.6,.7,1) if night else (1,.93,.82); so.rotation_euler=(.85,.2,.7)
    for lo,nm in lights: lo.hide_render = (nm in("Poste","P")) and not night
    if "cf" in vw: c=vw["cf"]; M=Matrix(((c[3],c[4],c[5],c[0]),(c[6],c[7],c[8],c[1]),(c[9],c[10],c[11],c[2]),(0,0,0,1))); co.matrix_world=B@M
    else:
        e=B@Vector(vw["eye"]); t=B@Vector(vw["at"]); co.location=e; co.rotation_euler=(t-e).to_track_quat('-Z','Y').to_euler()
    cam.angle_y=math.radians(vw.get("fov",72)); sc.render.filepath=os.path.join(os.path.abspath(out),vw["name"]); bpy.ops.render.render(write_still=True)
