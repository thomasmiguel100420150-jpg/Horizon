# the moves of the akimbo set (exec'd by akimbo.py). No two share a direction, a height and a hit pose:
# 1 scissor: both in from the sides, level | 2 wings: both out and up from crossed wrists, on the toes | 3 paddle wheel: right, left, right, straight down, walking in | 4 turns his back: both points out behind him
# 5 unwinds: both blades side by side, low right to high left | 6 leaps, both points straight down | H1 lies out flat in the air and drills through | H2 five crossing slashes and a big X | H3 saws over in a roll, lands with the arms swept back
WD=dict(rx=1.05,rz=.7,rt=34,lx=-.95,lz=-.5,lt=8); SR=dict(rx=.85,rz=-1.15,rt=6,lx=-.85,lz=.75,lt=30); SL=dict(lx=-.85,lz=-1.2,lt=4,rx=.95,rz=.7,rt=34); SQ=dict(rx=1.0,rz=.1,rt=24,lx=-1.0,lz=-.1,lt=24)
AIR_=dict(rf=0,lf=0); GND=dict(rf=1,lf=1)
mi=lambda v:np.array([-v[0],v[1],v[2]])
def moves():
    # 1 scissor
    P=plane(0,0,(1,-.04,0)); Q_=plane(0,-10,(1,.1,0)); R=lambda t:at(P,-t); L=lambda t:mi(at(Q_,-t))
    mk('Akimbo1',[k(6,(-70,-30),(64,-24),R(-165),L(-165),yaw=-6,lean=0,y=-.2,z=.06,hp=2,**WD),k(11,(-112,8),(112,0),R(-190),L(-190),yaw=0,lean=-9,y=-.32,z=.2,hp=8,**WD),k(16,(-124,14),(124,6),R(-196),L(-196),lean=-12,y=-.36,z=.26,hp=10,**WD),
      k(19,R(-64),L(-64),R(-120),L(-120),yaw=0,lean=4,y=-.4,z=-.1),k(21,R(-12),L(-12),R(-40),L(-40),lean=15,y=-.42,z=-.42,hp=-4,**SR),k(22.5,R(20),L(20),R(12),L(12)),k(25,R(40),L(40),R(48),L(48),lean=20,y=-.46,z=-.5,hp=-6,**SR),k(32,R(44),L(44),R(54),L(54),lean=20,y=-.46,z=-.48,**SR),
      k(39,(0,-18),(0,-22),(-64,-16),(64,-20)),k(46,(-30,-50),(30,-30),yaw=-12,lean=8,y=-.3,z=-.2)],60,[21],31,lunge=20)
    # 2 wings
    U=plane(0,2,(1,.62,0)); R=lambda t:at(U,t); L=lambda t:mi(at(U,t))
    mk('Akimbo2',[k(7,(30,-44),(-30,-36),(70,-40),(-70,-34),yaw=0,lean=30,y=-.75,z=-.3,hp=-10,**SR),k(13,(34,-56),(-34,-48),(76,-44),(-76,-38),lean=36,y=-.95,z=-.2,hp=-12,**SR),
      k(16,(24,-30),(-24,-22),(20,-30),(-20,-24),lean=20,y=-.6,z=-.4),k(18,R(0),L(-4),R(52),L(48),lean=2,y=-.2,z=-.5,hp=0),k(19.5,R(34),L(32),R(86),L(84)),k(23,R(70),L(70),R(130),L(130),lean=-16,y=-.02,z=-.36,hp=14,ry=.35,ly=.25,**SR),k(30,R(76),L(76),R(140),L(140),lean=-17,y=-.02,z=-.3,hp=14,ry=.3,ly=.2,**SR),
      k(42,(-60,-20),(54,-20),yaw=-14,lean=0,y=-.2,z=-.1,ry=0,ly=0)],58,[18],30,'Akimbo1',lunge=12)
    # 3 paddle wheel
    A_=plane(12,-4,(-.04,-1,0)); B_=plane(-7,-4,(.02,-1,0)); ld=[(-180,60),(-90,64),(-20,50),(15,24),(50,10),(95,40),(180,60)]; W1={**SL,'lz':-1.35}; W2={**SR,'rz':-1.6,'lz':.1}
    mk('Akimbo3',[dict(f=6,yaw=-16,lean=-4,y=-.2,z=-.2,hp=6,hy=10,ry=0,ly=0,**SR),dict(f=11,yaw=-30,lean=-2,y=-.3,z=-.05,hy=22,**SR),dict(f=17,yaw=20,lean=20,y=-.45,z=-.4,hy=-12,hp=-4,**SR),dict(f=26,yaw=-22,lean=22,y=-.5,z=-.55,hy=14,hp=-6,**W1),dict(f=35,yaw=30,lean=30,y=-.6,z=-.8,hy=-18,hp=-10,**W2),dict(f=44,yaw=34,lean=31,y=-.62,z=-.8,hy=-18,hp=-10,**W2)]
      +wheel(1,A_,[(5,-110),(11,-136),(17,0),(26,212),(35,360),(40,404),(46,408)],ld)+wheel(-1,B_,[(5,-140),(13,-176),(20,-110),(26,0),(34,96),(44,140)],ld)+[k(58,(-40,-40),(40,-40),yaw=-6,lean=12,y=-.4,z=-.4)],74,[17,26,35],45,'Akimbo2',lunge=26,lungeon=8,hh=([17,35],[26]))
    # 4 turns his back (body space: +z is where the enemy is once he has spun)
    TR=dict(px=-.3,pz=-.2); F1=dict(rx=.85,rz=-.4,rt=10,lx=-.85,lz=.2,lt=12); F2=dict(rx=.85,rz=-.5,rt=10,lx=-.9,lz=1.08,lt=14)
    mk('Akimbo4',[k(6,(-10,-10),(30,-10),(-70,-30),(100,-20),yaw=26,lean=20,y=-.5,z=-.4,spin=12,hy=-10,**TR),k(12,(-20,14),(20,14),(-110,0),(110,0),yaw=0,lean=4,y=-.3,z=0,spin=104,hp=0,hy=10,rx=.7,rz=.1,rt=10,lx=-.5,lz=-.1,lt=10),k(17,(-14,24),(14,24),(-150,6),(150,6),yaw=0,lean=-4,y=-.4,z=-.16,spin=172,hy=44,hp=4,**F1),k(21,(-12,28),(12,28),(-162,6),(162,6),lean=-6,y=-.42,z=-.2,spin=180,hy=58,hp=2,**F1),
      k(24,(-40,-56),(40,-56),(-172,4),(172,4),lean=14,y=-.55,z=.3,spin=180),k(26,(-160,-46),(160,-46),(-176,2),(176,2),lean=34,y=-.75,z=.62,hy=62,hp=-10,**F2),k(29,(-168,-30),(168,-30),(-177,4),(177,4),lean=38,y=-.82,z=.72,hy=62,hp=-12,**F2),k(38,(-168,-32),(168,-32),(-177,4),(177,4),lean=36,y=-.8,z=.68,hy=60,spin=180,**F2),
      k(52,(-60,-50),(50,-40),yaw=0,lean=10,y=-.4,z=.1,spin=290,hy=20,rx=.8,rz=.2,lx=-.8,lz=.1),k(60,(-40,-60),(30,-44),yaw=-16,lean=5,y=-.2,z=0,spin=352,hy=4)],76,[26],38,'Akimbo3',lunge=16,edge=False,lungeon=6)
    # 5 unwinds
    X=plane(0,4,(-1,.72,0)); x=lambda t:at(X,t); F3=dict(rx=.95,rz=.1,rt=10,lx=-.95,lz=.4,lt=20)
    mk('Akimbo5',[k(3.5,(-130,-44),(96,-50),(-170,-6),(110,-14)),k(7,(-86,-38),(-4,-40),(-156,-14),(-40,-30),yaw=-10,lean=26,y=-.8,z=.3,spin=186,hy=40,px=-.2,pz=.2),k(11.5,(-100,-34),(-40,-32),(-176,-12),(-96,-14),yaw=-34,lean=20,y=-.85,z=.1,spin=196,hy=50,hp=0,**F3),k(15.5,(-104,-34),(-44,-32),(-180,-12),(-102,-12),yaw=-40,lean=18,y=-.9,z=.1,spin=206,hy=60,**F3),
      k(19,x(-74),x(-60),x(-130),x(-20),yaw=-30,lean=10,y=-.7,z=0,spin=296,hy=20,rx=.9,rz=.2,lx=-.9,lz=.1),k(21.5,x(-10),x(8),x(-44),x(56),yaw=-4,lean=4,y=-.4,z=-.2,spin=346,hy=0,hp=4,**SR),k(23,x(24),x(40),x(14),x(86)),k(26,x(52),x(78),x(58),x(116),yaw=26,lean=-8,y=-.06,z=-.3,spin=360,hy=-14,hp=12,roll=-8,ry=.3,**SR),k(34,x(58),x(84),x(66),x(122),yaw=34,lean=-9,y=-.06,z=-.26,hy=-20,hp=12,roll=-9,ry=.25,**SR),
      k(46,(-14,-30),(60,-24),(-74,-24),(130,-14)),k(50,(-24,-44),(52,-32),yaw=-8,lean=4,y=-.24,z=-.1,roll=0,ry=0,spin=360)],64,[21],34,'Akimbo4',lunge=14,lungeon=12)
    # 6 leaps
    a,b=17,45; DN_={**SR,'rz':-.9,'lz':.7}
    mk('Akimbo6',[k(4,(-30,-14),(84,6),(-74,-4),(140,8)),k(8,(-112,-40),(120,-40),(-166,10),(170,10),yaw=8,lean=26,y=-.8,z=-.1,roll=0,hy=-4,hp=6,ry=0,**SQ),k(12,(-140,-44),(140,-44),(-178,14),(178,14),yaw=0,lean=34,y=-1.05,z=-.05,hy=0,hp=10,**SQ),k(16,(-60,20),(60,20),(-160,0),(160,0),lean=8,y=-.1,z=-.1,ry=.35,ly=.35,**GND),
      k(22,(-12,72),(12,72),(-176,20),(176,20),lean=-8,y=0,rl=10,rk=.3,ll=-10,lk=.35,ry=0,ly=0,hp=10,**AIR_),k(31,(-14,96),(14,96),(178,-18),(-178,-18),lean=-20,rl=-20,rk=.5,rs=8,ll=-26,lk=.5,ls=8,hp=14),k(37,(-14,98),(14,98),(176,-22),(-176,-22),lean=-18,rl=8,rk=.45,ll=-4,lk=.45,hp=6),
      k(41.5,(-8,44),(8,44),(-14,-10),(14,-10),lean=18,rl=40,rk=.3,ll=20,lk=.25,hp=-8,**AIR_),k(44,(-4,-6),(4,-6),(-8,-66),(8,-66),lean=34,y=-.5,z=-.1,hp=-14,**DN_),k(46,(-4,-22),(4,-22),(-6,-78),(6,-78),lean=38,y=-.8,z=-.3,hp=-18,**GND),k(49,(-4,-28),(4,-28),(-6,-82),(6,-82),lean=40,y=-.8,z=-.34,hp=-18,**DN_),k(62,(-4,-28),(4,-28),(-6,-82),(6,-82),lean=39,y=-.78,z=-.32,hp=-16,**DN_),
      k(74,(-30,-50),(30,-40),yaw=-10,lean=16,y=-.5,z=-.1,hp=-4)],92,[45],64,'Akimbo5',air=(a,b),lunge=22,lungeon=17,skip=(41,70),off=4,edge=False)
    # H1 the drill
    a,b=32,62
    mk('AkimboH1',[dict(f=f,side=v) for f,v in turn(a,b-2,720,26,30,1.5,24)]+[k(8,(-60,-40),(50,-40),yaw=-20,lean=16,y=-.5,z=.05,hy=14,**WD),k(16,(-130,-30),(120,-34),yaw=-12,lean=34,y=-1.05,z=.2,hy=8,hp=14,**WD),k(26,(-136,-34),(126,-38),yaw=-8,lean=40,y=-1.2,z=.28,hy=6,hp=18,**WD),k(31,(-40,-10),(40,-10),(-110,-10),(110,-10),yaw=0,lean=50,y=-.2,z=-.5,hp=20,ry=.3,rl=-20,ll=-10,**GND),
      k(37,(-34,4),(34,4),(-84,10),(84,-10),lean=80,y=0,z=0,hp=40,hk=.8,rl=-8,ll=-2,rk=0,lk=0,rs=4,ls=4,ry=0,**AIR_),k(52,(-34,4),(34,4),(-84,10),(84,-10),lean=80,hp=36,hk=.8,rl=-6,ll=0,rk=0,lk=0,rs=4,ls=4),k(58,(-60,-10),(60,-10),(-110,-10),(110,-10),lean=48,hk=.3,hp=10,rl=30,ll=10,rk=.25,lk=.3,**AIR_),
      k(63,(-90,-20),(90,-20),(-150,0),(150,0),lean=32,y=-.6,z=0,hp=0,hk=0,rl=20,ll=0,rk=.1,lk=.1,**SR),k(66,(-110,-24),(110,-24),(-170,4),(170,4),lean=36,y=-1.1,z=-.1,hp=2,**GND),k(69,(-112,-26),(112,-26),(-172,6),(172,6),lean=38,y=-1.15,z=-.1,**SR),k(82,(-50,-40),(50,-30),yaw=-12,lean=10,y=-.5,z=0)],100,[40,47,54],74,air=(a,b),lunge=44,lungeon=30,on=6,off=6,ga=42.,l2=4)
    # H2 the flurry: each hand keeps slashing down and in, loops back over its own shoulder, half a beat apart; then both wide, and the X
    A_=plane(-4,4,(-.8,-.62,0)); B_=plane(4,4,(.8,-.62,0)); RB=lambda t:at(A_,t); LB=lambda t:at(B_,t); rows=[]; H=[24,32,40,48,56]; XS={**SR,'rz':-1.4}
    for j,h in enumerate(H):
        r=j%2==0; s=1 if r else -1; g=RB if r else LB; n_,m_=('A','B') if r else('L','K')
        for f,p,q in(*(((13,vec((-s*70,40)),vec((-s*150,20))),) if j<2 else ()),(h-5,vec((-s*64,52)),vec((-s*150,30))),(h-2,g(-40),g(-92)),(h,g(-2),g(-34)),(h+1.5,g(26),g(20)),(h+3,g(44),g(54)),(h+5.5,vec((s*4,-48)),vec((-s*30,-60))),*(((h+8.5,vec((-s*52,-20)),vec((-s*110,-14))),) if j<4 else ())): rows.append({'f':f,n_:p,m_:q})
        rows.append(dict(f=h,yaw=s*24,lean=14+j*2,y=-.4-.04*j,z=-.3-.08*j,hy=-s*14,roll=-s*4,**(SR if r else SL)))
    mk('AkimboH2',rows+[k(8,(-50,10),(50,10),(-140,10),(140,10),yaw=-8,lean=-4,y=-.2,**WD),dict(f=16,yaw=-28,lean=-6,y=-.35,z=.15,hy=18,hp=6,**WD),
      k(66,(-96,50),(96,50),(-170,14),(170,14),yaw=0,lean=-12,y=-.2,z=-.1,hy=0,roll=0,hp=12,ry=.2,**SR),k(73,(-104,60),(104,60),(-176,4),(176,4),lean=-16,y=-.2,z=-.02,hp=14,ry=.25,**SR),k(76,RB(-50),LB(-50),RB(-104),LB(-104),lean=6,y=-.4,z=-.3),k(78,RB(-4),LB(-4),RB(-34),LB(-34),lean=26,y=-.7,z=-.6,hp=-4,ry=0,**XS),k(79.5,RB(26),LB(26),RB(20),LB(20)),k(82,RB(52),LB(52),RB(62),LB(62),lean=40,y=-.98,z=-.7,hp=-12,**XS),k(95,RB(54),LB(54),RB(66),LB(66),lean=39,y=-.95,z=-.66,hp=-12,**XS),
      k(101,(0,-18),(0,-22),(-64,-16),(64,-20)),k(108,(-30,-50),(30,-40),yaw=-12,lean=12,y=-.4,z=-.2,hp=-2)],123,H+[78],97,lunge=14,lungeon=20,on=6,hh=(H[0::2]+[78],H[1::2]+[78]),l2=2.5)
    # H3 the saw
    a,b=24,54; KN={**SR,'rz':-1.2,'lz':1.0,'ly':.1}
    mk('AkimboH3',[dict(f=f,flip=v) for f,v in turn(a,b,360,22,30,1.7,18)]+[k(8,(-30,40),(30,40),(-160,10),(160,10),yaw=-4,lean=-6,y=-.1,z=0,hp=8,ry=.2,ly=.2,**SL),k(15,(-130,-30),(130,-30),(-176,20),(176,20),lean=34,y=-1.05,z=0,hp=8,ry=0,ly=0,**SL),k(19,(-134,-34),(134,-34),(-178,18),(178,18),lean=38,y=-1.12,z=-.04,hp=10,**SL),k(23,(-16,40),(16,40),(-150,40),(150,40),lean=18,y=-.05,z=-.3,ry=.35,rl=40,ll=-20,**GND),
      k(28,(-10,62),(10,62),(-8,4),(8,4),lean=20,y=0,z=0,ry=0,rl=70,ll=40,rk=.45,lk=.45,hk=1,hp=-20,**AIR_),k(38,(-10,30),(10,30),(-8,-24),(8,-24),lean=24,rl=104,ll=100,rk=.6,lk=.6,hk=1,hp=-24,**AIR_),k(47,(-12,40),(12,40),(-10,-10),(10,-10),lean=20,rl=60,ll=40,rk=.4,lk=.4,hk=.5,hp=-10,**AIR_),
      k(52,(-10,14),(10,14),(-12,-40),(12,-40),lean=24,rl=30,ll=0,rk=.15,lk=.2,hk=0,hp=-4),k(55,(-30,-40),(30,-40),(-60,-60),(60,-60),lean=34,y=-.7,z=-.2,hp=0,**GND,**SR),k(58,(-130,-42),(130,-42),(-168,-4),(168,-4),lean=44,y=-1.3,z=-.4,hp=6,**KN),k(62,(-146,-20),(146,-20),(-172,24),(172,24),lean=46,y=-1.4,z=-.44,hp=10,**KN),k(76,(-146,-20),(146,-20),(-172,24),(172,24),lean=44,y=-1.36,z=-.42,hp=10,**KN),
      k(90,(-60,-50),(50,-40),yaw=-12,lean=14,y=-.5,z=-.1,hp=0,ly=0)],106,[36,53],78,air=(a,b),lunge=34,lungeon=22,on=8,off=8)
def pose_clip(name,ks,n,spins=(),attrs={}): # a clip without a cut. spins (from, to, whole turns, hand): the blade turned about the ring finger
    mk(name,ks,n,[n//2],n-10,edge=False); ST_.pop(name); c=CL2[name]; c.update(attrs=attrs,pri='Action'); F=np.array(c['frames']).reshape(-1,9,12)
    for a,b,turns,hand in spins:
        j=7 if hand>0 else 8
        for i in range(len(F)): u=float(np.clip((i-a)/(b-a),0,1)); F[i,j,3:]=(F[i,j,3:].reshape(3,3)@rx(rad(360*turns*(u*.35+float(sm(u))*.65)))).ravel()
    c['frames']=F.reshape(len(F),-1).round(5).tolist()
def rest():
    CL2['AkimboReady']=dict(frames=[flat2(q) for q in clearb([blades(pose(rdch(i))) for i in range(241)],loop=True)],attrs={},bspin=[0],pri='Idle',loop=1)
    # draw: both hands cross at the hips, rip the pair out to the sides, one turn each into the grip
    pose_clip('Draw_Akimbo',[k(9,(20,-44),(-20,-40),(-50,-30),(50,-26),yaw=0,lean=16,y=-.35,hp=-10),k(15,(22,-44),(-22,-40),(-50,-30),(50,-26),yaw=0,lean=18,y=-.42,hp=-10),k(22,(-84,10),(84,10),(-150,0),(150,0),yaw=-4,lean=-6,y=-.1,hp=6),k(31,(-66,0),(68,0),yaw=-12,lean=2,y=-.26,hp=0)],50,[(19,32,1,1),(19,32,1,-1)],{'SwapTime':14/60})
    # idles: the blades spun round the fingers, right then left; the edges drawn along each other
    pose_clip('AkimboSpin',[k(14,(-50,-22),(56,-40),yaw=-14,lean=1,y=-.14,hy=12,hp=-6),k(40,(-52,-20),(56,-38),yaw=-12,lean=0,y=-.12,hy=14,hp=-6),k(54,(-40,-50),(40,-18),yaw=-30,lean=1,y=-.14,hy=-12,hp=-4),k(80,(-38,-52),(40,-16),yaw=-32,lean=0,y=-.12,hy=-12,hp=-4)],104,[(12,44,3,1),(52,84,3,-1)])
    pose_clip('AkimboWhet',[k(18,(22,-14),(-10,-22),(-64,16),(60,26),yaw=-10,lean=6,y=-.18,hp=-14,hy=4),k(26,(22,-14),(-12,-20),(-64,16),(58,28),yaw=-10,lean=6,y=-.2,hp=-14,hy=4),k(38,(-16,-8),(14,-14),(-70,14),(66,24),yaw=-14,lean=2,y=-.14,hp=-8,hy=2),k(52,(-34,-12),(34,-16),(-84,20),(82,26),yaw=-16,lean=-2,y=-.1,hp=2,hy=0)],78)
def travel(): # the unarmed jumps, flips, landings and the studied walk and run, with a blade lying back along each forearm
    global PN; PN=PN[:8]; jumps(); lands(); flips(); gaits(); PN=PN+['Handle2']; g={1:grip_(1,10,20),-1:grip_(-1,10,20)}
    lq=lambda f:{p:(np.array(f[i*12+3:i*12+12]).reshape(3,3),np.array(f[i*12:i*12+3])) for i,p in enumerate(PN[:8])}
    for n,c in list(CL.items()):
        if n[:4]!='Free': continue
        lp=bool(c.get('loop')); fr=clearb([blades(lq(f),g) for f in c['frames']],loop=lp,fl=-3. if lp or 'Land' in n else -99)
        if n=='FreeLand': # back to the stance, blades too
            N=len(fr)-1
            for i,q in enumerate(fr):
                w=float(sm((i-N+16)/16))
                if w>0:
                    for s,a,h in SIDES: ax,an=rotv(g[s].T@GR_[s]); R,p=q[a]; q[h]=(R@g[s]@axang(ax,an*w),p-R[:,1]*.9)
        CL2['Akimbo'+n[4:]]={**{x:c[x] for x in('attrs','pri') if x in c},'bspin':[0],'frames':[flat2(q) for q in fr],**({'loop':1} if lp else {})}
    f=flat2(blades(pose({**B0,'rp':4,'ro':14,'lp':4,'lo':14}),g))
    for n,p in(('AkimboCarry','Idle'),('AkimboRunCarry','Action')): CL2[n]=dict(frames=[f,f],attrs={},bspin=[0],pri=p,loop=1,step=60,only='Handle,Handle2')
