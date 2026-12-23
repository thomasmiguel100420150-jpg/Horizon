# the colossal axe: an axe too heavy for the man swinging it. greataxe.py's passes, its own stance (the head never leaves the floor unless it has to), moves and numbers.
# every move = a heave that fails or almost fails, a top where the weight nearly takes him with it, and a blow that drags him after it. OUT=titan.json py titanaxe.py [views]
import sys,os,json
s=open('greataxe.py').read().split('def spin_():')[0]
def sub(a,b,n=1):
    global s; assert s.count(a)==n,(s.count(a),a); s=s.replace(a,b)
sub("BL['Hammer']=4.9;","BL['Hammer']=6.0;"); sub("import axe; parts=axe.parts","import h2eng,titan; parts=h2eng.parts=titan.parts")
i=s.index("RDY={"); j=s.index("\n",i); s=s[:i]+"RDY={'yaw':-20,'pitch':1,'roll':3,'arm':(-134,-60),'blade':(-150,float(os.environ.get('EL','-13'))),'two':0,'left':L_(40,-58),'gr':0,'hy':14,'hp':0,'y':-.2,**FT}"+s[j:]
i=s.index("FT={"); j=s.index("\n",i); s=s[:i]+"FT={'rx':1.15,'rz':.35,'rt':-38,'lx':-1.1,'lz':-.45,'lt':14}"+s[j:]
i=s.index("R_,t_=GH['frame']['Handle']; R_=R_@ry(rad(SR))"); j=s.index("\n",i); s=s[:i]+"R_,t_=GH['frame']['Handle']; y_=R_[:,1]; x_=unit(np.array([0,1,0])-y_*y_[1]); R_=np.stack([x_,y_,np.cross(x_,y_)],1); GH['frame']['Handle']=(R_,t_); GH['H']=R_"+s[j:] # the head lies flat on the floor
s=s.replace("fr[i]['Handle'][0][:,1]*4.1","fr[i]['Handle'][0][:,1]*4.6").replace("q['Handle'][0][:,1]*4.1","q['Handle'][0][:,1]*4.6")
i=s.index("DONE=set(); HG="); j=s.index("def whip("); s=s[:i]+"DONE=set(); HG={}; WH={'Titan1':(34,60,2.3,1.9),'Titan2':(36,62,2.7,2.2),'TitanH1':(57,82,1.8,1.6),'TitanH2':(86,110,2.2,1.9)}\n"+s[j:]
sub("    if edge: fr=reroll(fr,GH['H']);","    if edge and name not in NOEDGE: fr=reroll(fr,GH['H']);"); sub("'keys':K(*rows),'jolt':jolt}","'keys':K(*rows),'jolt':jolt,'edge':name not in NOEDGE}")
exec(compile(s,'ga','exec')); G=GH; exec(open('air.py').read().split('def bang')[0].replace('\nG=80.','\nG_AIR=80.').replace('G*','G_AIR*').replace('/G','/G_AIR')); exec('def reach'+open('air.py').read().split('def reach')[1].split('def offfloor')[0])
def k_(yaw,pitch,arm,blade,L,**k): return {'yaw':yaw,'pitch':pitch,'arm':arm,'blade':blade,'left':L_(*L),'two':0,'gr':0,**k}
AB=lambda a,b:{'arm':a,'blade':b}
shake=lambda a,b,d,st=5:[(f,d) for f in range(a,b,st)] # arms and back trembling under the load
BR_={'rx':1.2,'rz':-.35,'rt':-30,'lx':-1.1,'lz':.5,'lt':24} # right foot ahead, hauling from behind
BK={'rx':1.15,'rz':.75,'rt':-44,'lx':-1.0,'lz':-.5,'lt':6}; FW={'rx':1.15,'rz':.85,'rt':-30,'lx':-1.0,'lz':-1.25,'lt':4}; SQ={'rx':1.3,'rz':.1,'rt':-38,'lx':-1.25,'lz':-.2,'lt':34}
def st(h,*k): return [(h+o,AB(*x)) for o,x in zip((-4,-2,2),k)]
KN=(8,-74) # the free hand braced on the left knee
NOEDGE={'Titan3','Titan4'} # the ram goes along the haft, the vault hits with the boots
def lights():
    # every attack goes its own way: up / low left to right on a knee / straight ahead / boots. No direction, height or hit pose comes back
    # 1 the scoop: shoulder under it, a pull that does nothing, then it scrapes forward along the floor and rips upward, taking him up on his toes
    mk('Titan1',[(9,k_(-34,-16,(-142,-42),(-152,-15),KN,y=-.8,z=-.02,hy=20,hp=4,**BR_)),(17,k_(-24,-22,(-146,-30),(-152,-15),(20,-50),y=-.62,z=-.46,hy=14,hp=8,**BR_)),(27,k_(-44,-18,(-136,-46),(-150,-15),(44,-40),y=-1.12,z=.06,hy=26,hp=8,**BR_)),
      (35,k_(-40,-24,(-122,-44),(-136,-16),(60,-34),y=-1.05,z=-.2,hy=26,hp=10,**BR_)),(41,AB((-66,-46),(-78,-17))),(44,AB((-26,-30),(-34,-9))),(46,k_(0,-12,(-6,2),(-6,16),(110,-40),sf=.3,y=-.56,z=-.62,hy=0,hp=2,**FW)),(48,AB((-2,32),(0,48))),
      (51,k_(16,10,(4,72),(6,88),(130,-48),y=.02,z=-.62,hy=-6,hp=14)),(58,k_(30,16,(24,98),(36,118),(116,-40),y=.08,z=-.4,hy=-12,hp=16,**FW)),(68,k_(48,4,(62,44),(92,62),(104,-34),y=-.2,z=-.3,hy=-30,hp=4)),
      (84,k_(44,-10,(64,-38),(84,-13),(60,-44),y=-.6,z=-.3,hy=-20)),(104,k_(4,-10,(-30,-52),(-36,-17),(34,-54),y=-.5,z=-.16,hy=2))],134,46,38,56,66,None,3,jolt=shake(12,30,.7)+[(47,2)])
    # 2 the scythe: the axe topples down his left side, he goes with it into a coil, then drops on one knee and mows left to right at shin height
    Q=plane(0,-12,(.98,0,0)); q=lambda t:pl(Q,-t) # t > 0 = still on the left
    mk('Titan2',[(11,k_(66,-4,(88,-6),(132,16),(96,-30),y=-.4,z=.06,hy=-40,roll=-4)),(22,k_(74,-16,(90,-40),(142,-14),(110,-34),y=-.86,z=.2,hy=-56,hp=2,roll=-4,rx=.9,rz=-.3,rt=10,lx=-.95,lz=.5,lt=40)),(34,k_(80,-18,(92,-42),(148,-14),(116,-30),y=-.96,z=.26,hy=-62,hp=2,roll=-5)),
      (42,k_(56,-18,(78,-38),(116,-14),(100,-20),y=-1.1,z=-.1,hy=-44,rx=.95,rz=-1.2,rt=-10,ry=.1)),(46,AB(q(38),q(58))),(48,k_(4,-18,q(2),q(4),(84,-6),sf=.3,y=-1.36,z=-.5,hy=0,hp=6,ry=0,rx=1.0,rz=-1.75,rt=-12,lx=-.8,lz=1.35,lt=24)),(50,AB(q(-32),q(-46))),
      (54,k_(-52,-14,(-84,-26),(-112,-11),(74,10),y=-1.36,z=-.56,hy=20,hp=4,roll=4)),(62,k_(-66,-12,(-110,-36),(-146,-13),(66,4),y=-1.3,z=-.5,hy=30,hp=4,roll=5)),(72,k_(-58,-12,(-112,-42),(-144,-14),(58,-16),y=-1.2,z=-.42,hy=26,hp=6,rx=1.0,rz=-1.75,rt=-12,lx=-.8,lz=1.35,lt=24)),
      (92,k_(-32,-8,(-124,-52),(-146,-15),(44,-46),y=-.6,z=-.2,hy=20))],122,48,40,58,70,'Titan1',2,jolt=[(49,2.2)])
    # 3 the ram: hugs it to the hip like a battering ram, swings it twice to get it going, then runs the whole head through the target
    R1={'rx':.95,'rz':.95,'rt':-50,'lx':-.8,'lz':-.65,'lt':4}
    mk('Titan3',[(10,k_(-30,-10,(-78,-46),(-86,-14),(30,-30),y=-.7,z=-.1,hy=14)),(18,k_(-44,-12,(-76,-52),(-34,-12),(6,-34),y=-.75,z=.1,hy=36,two=.6,gy=1.0,**R1)),(26,k_(-52,-6,(-110,-56),(-6,-3),(4,-34),y=-.62,z=.36,hy=46,two=1,gy=1.1,**R1)),(34,k_(-40,-12,(-70,-54),(-3,0),(4,-30),y=-.6,z=-.2,hy=34,two=1,gy=1.1)),
      (46,k_(-64,2,(-126,-54),(-4,3),(0,-34),y=-.82,z=.72,hy=58,hp=2,two=1,gy=1.1,**R1)),(55,k_(-66,3,(-128,-53),(-3,4),(0,-34),y=-.9,z=.82,hy=60,hp=2,two=1,gy=1.1,**R1)),(61,k_(-30,-8,(-76,-46),(-2,3),(40,-30),y=-.84,z=.1,hy=24,hp=2,two=.5,gy=1.1,rx=.85,rz=.8,rt=-44,lx=-.75,lz=-2.2,lt=4)),
      (64,k_(16,-16,(-18,-12),(0,2),(96,-24),sf=.2,y=-.74,z=-.95,hy=-12,hp=4,two=0,rx=.8,rz=.55,rt=-36,lx=-.7,lz=-2.5,lt=2)),(67,k_(34,-20,(-3,-2),(0,2),(120,-20),sf=.4,y=-.72,z=-1.4,hy=-26,hp=4,two=0,rx=.8,rz=.55,rt=-36,lx=-.7,lz=-2.5,lt=2)),(72,k_(40,-22,(-2,-6),(0,0),(134,-26),sf=.4,y=-.8,z=-1.42,hy=-32,hp=4)),(80,k_(30,-20,(2,-26),(0,-12),(110,-44),sf=.3,y=-.86,z=-1.2,hy=-22,hp=6,rx=.8,rz=.55,rt=-36,lx=-.7,lz=-2.5,lt=2)),
      (100,k_(10,-14,(-40,-48),(-44,-16),(50,-54),y=-.7,z=-.5,hy=-4))],142,64,56,72,82,'Titan2',9,jolt=shake(44,56,.7)+[(65,3.5)])
    # 4 the pole vault: the head is stuck in the floor, so he uses it: grabs the top of the haft, jumps, hangs off it and puts both boots through the target
    mk('Titan4',[(10,k_(16,-22,(6,-20),(0,-14),(6,-30),y=-1.0,z=-.9,hy=-10,hp=8,two=1,gy=.9,rx=.9,rz=.2,rt=-30,lx=-.8,lz=-.9,lt=4)),(24,k_(0,4,(-4,14),(-4,-32),(4,0),y=-.5,z=.1,hy=0,hp=2,two=.6,gy=.9,rx=.85,rz=.75,rt=-30,lx=-.8,lz=-.2,lt=6)),(38,k_(-6,2,(-6,30),(-4,-40),(60,-30),y=-.62,z=.1,hy=2,hp=4,two=0,rx=.85,rz=.75,rt=-30,lx=-.8,lz=-.2,lt=6)),
      (46,k_(-4,8,(-6,50),(-4,-40),(80,-10),y=.0,z=-.2,ry=0,ly=0,rz=.6,lz=-.3)),(53,k_(-2,42,(-10,70),(-4,-46),(110,-16),y=1.3,z=-.9,x=-.3,hp=20,rx=.3,ry=1.2,rz=-2.2,rt=0,lx=-.55,ly=1.3,lz=-2.1,lt=0)),(58,k_(0,58,(-10,84),(-4,-52),(120,-20),y=1.8,z=-1.0,x=-.3,hp=24,rx=.4,ry=2.2,rz=-2.95,lx=-.6,ly=2.3,lz=-2.85)),
      (63,k_(2,70,(-12,96),(-4,-56),(130,-24),y=1.75,z=-1.5,x=-.3,hp=26,rx=.35,ry=4.5,rz=-4.2,rt=0,lx=-.65,ly=4.5,lz=-4.2,lt=0)),(68,k_(2,64,(-12,90),(-4,-56),(130,-20),y=1.7,z=-1.4,x=-.3,hp=24,ry=4.1,rz=-4.1,ly=4.1,lz=-4.1)),
      (78,k_(0,20,(-12,50),(-4,-48),(100,10),y=.5,z=-.7,hp=10,rx=.7,ry=.9,rz=-1.6,lx=-.8,ly=.5,lz=-1.2)),(84,k_(0,-10,(-12,20),(-6,-36),(90,0),y=-.5,z=-.6,hp=2,rx=.85,ry=0,rz=-1.0,rt=-20,lx=-.9,ly=0,lz=-.2,lt=20)),(94,k_(4,-18,(-14,-2),(-8,-20),(84,-24),y=-.72,z=-.7,hp=8)),
      (112,k_(-10,-14,(-60,-48),(-66,-16),(40,-50),y=-.7,z=-.4,hy=8,hp=2))],156,63,50,70,100,'Titan3',2,jolt=[(64,3),(86,4)])
    vault('Titan4',20,82,10,24,np.array([.55,-1.75,-5.9]),[(20,27),(38,31),(50,42),(63,60),(70,60),(86,22)])
def vault(n,a,b,e0,e1,foot,keys,L=6.6):
    '''the head stays planted at `foot`; the top of the haft swings round it (keys: frame, degrees above the floor) and the right hand hangs on to it'''
    fr=[dict(zip(PN,[(np.array(p[3:]).reshape(3,3),np.array(p[:3])) for p in np.array(f).reshape(8,12)])) for f in CL[n]['frames']]; N=len(fr)-1; el=gauss(interp(keys,np.arange(N+1)),1.5)[:,0]; w=lambda i:float(sm((i-a)/e0)*(1-sm((i-b)/e1))); top={}
    for i,q in enumerate(fr):
        x=w(i)
        if x<=0: continue
        A,c=q['Right Arm']; hand=c-A[:,1]*.9; H,h=q['Handle']; g=(hand-h)@H[:,1]; e=rad(el[i]); t=foot+L*np.array([.02,math.sin(e),math.cos(e)]); hd=hand*(1-x)+t*x; y=unit(H[:,1]*(1-x)+unit(foot-hd)*x); H2=arc(H[:,1],y)@H; q['Handle']=(H2,hd-y*g); top[i]=hd
    d=np.zeros((N+1,3)) # what the arm cannot reach in the air, the whole body makes up: he hangs from the haft
    for i,q in enumerate(fr):
        if i in top: R,c=q['Right Arm']; v=top[i]-c-R[:,1]*.5; l=np.linalg.norm(v); d[i]=v/l*max(0,l-1.45)*sm((i-44)/6)*(1-sm((i-74)/8))
    d=gauss(d,2)
    for i,q in enumerate(fr):
        for k,(R,c) in list(q.items()):
            if k not in('HumanoidRootPart','Handle'): q[k]=(R,c+d[i])
    reach(fr,'Right',lambda i:top[i],lambda i:1. if i in top else 0.)
    for i in top: R,c=fr[i]['Right Arm']; H,h=fr[i]['Handle']; fr[i]['Handle']=(H,h+(c-R[:,1]*.9-top[i])) # the last bit the other way: the haft stays in the fist
    gap=max((np.linalg.norm(q['Right Arm'][1]-q['Right Arm'][0][:,1]*.9-top[i]),i) for i,q in enumerate(fr) if i in top); print(n,'hand off the haft by up to %.2f @%d'%gap); CL[n]['frames']=[flat(q) for q in fr]
def heavies():
    P=plane(0,10,(.95,.3,0)); c=lambda t:pl(P,-t); TK={'rx':.8,'rz':.3,'rt':-30,'ry':.15,'lx':-.8,'lz':-.3,'lt':16,'ly':0}
    # the tornado: walks round the axe until it trails on his left, then winds up the other way, each turn higher and leaning further off it, and lets the last one go upward through the target
    mk('TitanH1',[(12,k_(-30,-18,(-140,-44),(-151,-15),(20,-40),y=-.85,z=0,hy=-20,hp=6,spin=0,**BR_)),(21,k_(0,-18,(-50,-44),(-56,-15),(60,-40),y=-.8,z=0,hy=-20,spin=-95,**TK)),(30,k_(30,-14,(30,-40),(38,-15),(90,-30),y=-.8,z=.05,hy=-30,spin=-190,**TK)),(41,k_(46,-6,(54,-32),(74,-12),(110,-16),y=-.72,z=.1,hy=10,roll=-8,spin=-318,**TK)),
      (50,k_(54,4,(64,-16),(92,-2),(120,-4),y=-.56,z=.12,hy=40,roll=-13,spin=-478,**TK)),(57,k_(56,10,(68,-4),(98,5),(124,6),y=-.4,z=.1,hy=20,roll=-14,spin=-610,**TK)),(61,k_(44,6,c(44),c(66),(120,0),y=-.4,z=-.1,hy=-30,roll=-10,spin=-680)),
      (65,k_(0,-6,c(0),c(2),(104,-20),sf=.4,y=-.5,z=-.6,hy=0,roll=0,spin=-716,ry=0,**{k:v for k,v in FW.items()})),(67,AB(c(-34),c(-46))),(71,k_(-52,8,(-78,28),(-104,42),(90,-30),y=-.16,z=-.66,hy=22,roll=5,spin=-724)),(80,k_(-66,14,(-104,50),(-140,72),(80,-34),y=-.06,z=-.4,hy=34,hp=8,roll=6,spin=-720)),
      (92,k_(-56,6,(-112,10),(-146,28),(70,-30),y=-.2,z=-.1,hy=30,hp=4,roll=3,spin=-720)),(101,k_(-40,-14,(-122,-44),(-148,-15),(66,-20),y=-.86,z=-.02,hy=24,hp=8,roll=0,spin=-720,**BR_)),(112,k_(-32,-12,(-128,-52),(-149,-15),(54,-40),y=-.74,z=0,hy=20,hp=10,spin=-720))],142,65,52,76,92,None,2,jolt=[(66,4),(102,3)])
    # the turncoat: shoulders it, turns his back on the target, sinks under the load, then leaps round and cleaves from high left down to low right
    Z=plane(-10,-14,(.74,-.67,0)); z=lambda t:pl(Z,-t); CO={'rx':.85,'rz':.5,'rt':-34,'lx':-.85,'lz':-.35,'lt':14}
    mk('TitanH2',[(11,k_(-34,-20,(-140,-44),(-151,-15),KN,y=-1.0,z=.04,hy=22,hp=8,spin=0,**BR_)),(20,k_(-28,-6,(-124,-26),(-144,4),(40,-30),y=-.6,z=0,hy=16,spin=0)),(26,k_(-36,-20,(-138,-44),(-150,-15),KN,y=-1.05,z=.04,hy=24,hp=10,spin=0)),(38,k_(-22,4,(-84,30),(-112,62),(60,-30),y=-.3,z=.05,hy=10,hp=8,spin=10,**CO)),
      (50,k_(20,8,(10,80),(30,104),(84,-30),y=-.2,z=.08,hy=-10,hp=6,spin=60,**CO)),(62,k_(58,-2,(64,44),(112,42),(106,-24),y=-.62,z=.08,hy=-30,hp=2,roll=-6,spin=132,**CO)),(76,k_(66,-8,(70,38),(122,34),(112,-20),y=-.86,z=.1,hy=-44,hp=2,roll=-8,spin=150,**CO)),
      (88,k_(58,6,(62,60),(100,66),(120,0),y=-.1,z=-.3,hy=-40,hp=2,roll=-6,spin=104,ry=.7,rz=.5,ly=.6,lz=.1)),(97,k_(44,8,z(52),z(74),(124,10),y=0,z=-.7,hy=-30,roll=-4,spin=30,ry=.6,ly=.4)),(100,AB(z(24),z(34))),(102,k_(-14,-26,z(-2),z(0),(96,-10),sf=.35,y=-.7,z=-1.0,hy=6,hp=6,roll=2,spin=-4,rx=1.0,rz=-1.5,rt=-20,ry=0,lx=-.95,lz=.9,lt=20,ly=0)),
      (109,k_(-34,-30,z(-26),z(-20),(84,10),sf=.3,y=-1.1,z=-1.1,hy=20,hp=12,roll=4,spin=0)),(130,k_(-34,-26,z(-30),z(-20),KN,sf=.25,y=-1.05,z=-1.0,hy=22,hp=16,spin=0,rx=1.0,rz=-1.5,rt=-20,lx=-.95,lz=.9,lt=20)),(154,k_(-28,-14,(-90,-50),(-92,-16),(40,-50),y=-.7,z=-.4,hy=16,hp=6,spin=0))],184,102,90,108,128,None,7,jolt=shake(14,24,.9)+[(27,3)]+shake(60,80,.8,6)+[(103,7)],air=True); hop('TitanH2',76,99)
def hop(n,a,b): # a real jump: bends, drives up, one parabola, gives on landing
    fr=[dict(zip(PN,[(np.array(p[3:]).reshape(3,3),np.array(p[:3])) for p in np.array(f).reshape(8,12)])) for f in CL[n]['frames']]; CL[n]['frames']=[flat(q) for q in leap(fr,a,b,down=.45,sink=.2,lean=4,drift=False)]
def ride(i,N=180,k=1.,n=2):
    '''standing breath. The axe's head stays where it lies: only the haft follows the hand'''
    g=GH['frame']; a=2*math.pi*i/N; T,t=g['Torso']; piv=t+T@np.array([0,-1,0]); X=ry(rad(2*math.sin(a)))@rx(rad(k*(1.9*math.sin(n*a-.3)-1.9*math.sin(-.3)))); dy=np.array([.04*math.sin(a),.05*k*math.sin(n*a),0]); o={'HumanoidRootPart':(I3,np.zeros(3))}
    for p in('Torso','Head','Right Arm','Left Arm'): R,c=g[p]; o[p]=(X@R,piv+X@(c-piv)+dy)
    R,c=o['Head']; nk=c-R[:,1]*.5; H=ry(rad(8*math.sin(2*a)*(.6+.4*math.sin(a+1))))@R; o['Head']=(H,nk+H[:,1]*.5)
    for p,s_ in(('Right Leg',1),('Left Leg',-1)):
        R,c=g[p]; so=c-R[:,1]; off=T.T@(c+R[:,1]-T@np.array([s_*.5,-1,0])-t); T2,t2=o['Torso']; hip=t2+T2@(np.array([s_*.5,-1,0])+off); y=unit(hip-so); x=unit(R[:,0]-y*(R[:,0]@y)); o[p]=(np.stack([x,y,np.cross(x,y)],1),hip-y)
    H0,h0=g['Handle']; lie=h0+H0[:,1]*4.6; A,c=o['Right Arm']; hand=c-A[:,1]*.9; y=unit(lie-hand); H=arc(H0[:,1],y)@H0; o['Handle']=(H,hand-H[:,1]*GRIP_); return o
GRIP_=float(os.environ.get('GRIP','-.65'))
def rest():
    floor=lambda f,yaw,p,L,**k:(f,k_(yaw,p,(-134,-58),(-150,-16),L,**k))
    # hands on knees, a few hard breaths, shoulder rolled
    mk('TitanRest',[floor(16,-4,-20,KN,y=-.62,hp=14,hy=4),floor(34,-6,-12,KN,y=-.5,hp=4,hy=4),floor(52,-4,-22,KN,y=-.66,hp=16,hy=2),floor(70,-6,-13,KN,y=-.5,hp=4,hy=-4),floor(88,-4,-21,KN,y=-.64,hp=12,hy=2),floor(112,-22,7,(84,-26),y=-.1,hp=-6,hy=18),floor(126,-24,5,(70,-40),y=-.14,hp=0,hy=8)],152,60,20,30,100,edge=False); CL['TitanRest']['attrs']={}
    # tries its weight: both hands, it lifts a foot, he shakes, down it goes; glares at it
    mk('TitanHeft',[(16,k_(-40,-14,(-112,-52),(-126,-17),(-10,-40),y=-.7,hy=-30,hp=8)),(30,k_(-34,-2,(-104,-36),(-122,-4),(10,-44),y=-.45,hy=-26,hp=0)),(46,k_(-34,0,(-104,-34),(-122,-1),(14,-40),y=-.42,hy=-24,hp=0)),(53,k_(-40,-16,(-114,-54),(-128,-17),(6,-50),y=-.76,hy=-34,hp=10)),(72,k_(-36,-8,(-118,-56),(-134,-17),(40,-40),y=-.5,hy=-44,hp=8)),(92,k_(-24,0,(-130,-60),(-148,-16),(46,-52),y=-.26,hy=10,hp=-4))],114,60,20,30,100,edge=False,jolt=shake(24,50,.9)+[(53,2)]); CL['TitanHeft']['attrs']={}
    # off the back and straight to the floor, taking the arm with it
    mk('Draw_Titan',[(12,k_(-12,7,(-20,114),(-24,92),(64,-34),hp=4)),(20,k_(-16,10,(-30,112),(-50,110),(64,-30),hp=4)),(32,k_(-26,-14,(-116,-40),(-140,-15),(60,-40),y=-.86,hp=8)),(36,k_(-28,-18,(-124,-56),(-146,-17),(64,-44),y=-.98,hp=10)),(50,k_(-22,-5,(-132,-58),(-149,-16),(46,-54),y=-.4))],66,20,12,30,44,edge=False,jolt=[(33,3.5)]); CL['Draw_Titan']['attrs']={'SwapTime':14/60}
    T,t=GH['frame']['Torso']; o={k:(I3,np.zeros(3)) for k in PN}; o['Head']=(I3,np.array([0,1.5,0])); o['Left Arm']=(I3,np.array([-1.5,0,0])); o['Right Leg']=(I3,np.array([.5,-2,0])); o['Left Leg']=(I3,np.array([-.5,-2,0]))
    for k in('Right Arm','Handle'): R,c=GH['frame'][k]; o[k]=(T.T@R,T.T@(c-t))
    for k in('TitanCarry','TitanRunCarry'): CL[k]={'frames':[flat(o)]*2,'step':60,'attrs':{},'loop':1,'pri':'Action','only':'Right Arm,Handle'} # his own walk and run carry it: these only bridge the rest
    for k in('Draw_Titan','TitanRest','TitanHeft'): CL[k]['pri']='Action'
    CL['TitanReady']={'frames':[flat(ride(i)) for i in range(181)],'attrs':{},'step':2,'loop':1,'pri':'Idle'}
def floorfix():
    '''the head never goes under the floor: the haft is lifted by the least angle that clears it (slams may bury BITE studs, until the axe is pulled out again), eased in and out, the same at every combo link'''
    hb=titan.CLOUD; BITE=1.05; last={}; bury={'TitanH2'}; fr_={'Titan2':'Titan1','Titan3':'Titan2','Titan4':'Titan3'}
    for n,c in CL.items():
        F=np.array(c['frames']).reshape(-1,8,12); N=len(F)-1; a=c['attrs']; h=round(a.get('HitTime',0)*60); cc=round(a.get('CancelTime',0)*60); i=np.arange(N+1.); al=np.zeros(N+1)
        if n in bury: al=BITE*sm((i-h+2)/2)*(1-sm((i-cc)/16))
        if fr_.get(n) in bury: al=np.maximum(al,BITE*(1-sm((i-24)/8)))
        def low(f,t):
            R=f[7,3:].reshape(3,3); A=f[3,3:].reshape(3,3); hand=f[3,:3]-A[:,1]*.9; y=R[:,1]; g=(hand-f[7,:3])@y; p=unit(np.array([-y[2],0,y[0]])+1e-9); M=axang(p,rad(t)); M=M if (M@y)[1]>=y[1] else M.T; R2=M@R; o=hand-R2[:,1]*g; return (o+hb@R2.T)[:,1].min(),R2,o
        need=np.zeros(N+1)
        for k in range(N+1):
            lo,hi=0.,60.
            if low(F[k],0)[0]>=-3.06-al[k]: continue
            for _ in range(14):
                m=(lo+hi)/2; lo,hi=(lo,m) if low(F[k],m)[0]>=-3.06-al[k] else (m,hi)
            need[k]=hi
        if need.max()<.05: last[n]=need; c['fix']=0; continue
        u=np.array([need[max(0,k-3):k+4].max() for k in range(N+1)]); u=np.maximum(need,gauss(u[:,None],2)[:,0])
        if not c.get('loop'): u=u*(1-sm((i-N+6)/6))
        u0=last[fr_[n]][round(CL[fr_[n]]['attrs']['CancelTime']*60)] if n in fr_ else 0; u=u+(u0-u[0])*(1-sm(i/8)); last[n]=u
        for k in range(N+1): _,R,o=low(F[k],u[k]); F[k,7,3:]=R.ravel(); F[k,7,:3]=o
        c['frames']=F.reshape(N+1,96).tolist(); print(n,'lifted up to %.0f deg@%d, most %.1f a frame'%(u.max(),u.argmax(),abs(np.diff(u)).max()))
if __name__=='__main__':
    import edgefix
    lights(); heavies(); rest()
    for n,c in CL.items():
        if 'HitTime' in c['attrs'] and n not in NOEDGE: edgefix.fix(c,4.6)
    floorfix()
    for c in CL.values(): c.update(weapon='Hammer'); c.setdefault('bspin',[0]); c.setdefault('fly',[0])
    json.dump({'clips':CL,'weapons':{'Hammer':parts}},open(os.environ.get('OUT','titan.json'),'w'))
    S=190; names=sys.argv[2].split(',') if len(sys.argv)>2 else [n for n in CL if 'HitTime' in CL[n]['attrs']]
    for v in sys.argv[1:2]:
        W=Image.new('RGB',(12*S,len(names)*S))
        for r,n in enumerate(names):
            c=CL[n]; N_=len(c['frames'])-1; a=c['attrs']; h=round(a.get('HitTime',0)*60); cc=round(a.get('CancelTime',0)*60)
            fs=[int(x) for x in [*np.linspace(0,h-8,6),h-4,h-2,h,h+6,cc,(cc+N_)//2]] if h else np.linspace(0,N_,12).round().astype(int)
            for k,i in enumerate(fs): im=shot(c['frames'][i],v,S,13,v!='front'); ImageDraw.Draw(im).text((3,2),f'{n} f{i}'+(' HIT' if h and i==h else ''),fill=(220,0,0)); W.paste(im,(k*S,r*S))
        W.save(f'ti_{v}.png')
