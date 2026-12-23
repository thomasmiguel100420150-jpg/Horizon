# the spear set: moves 92-100. py spear.py [x] -> spear.json (x = skip walk / run / jumps). Engine: polearm.py. Directions: (az, el), az + = left, 0 = at the enemy.
# side on, so: leaning at the enemy = roll minus; yaw rising = the right side comes forward
# No two share a direction, a height and a hit pose:
# 1 lunge thrust, level, long and low | 2 butt end up from below, right side coming through | 3 backhand, left to right at the neck, leaning off it | 4 jabs high, low, middle | 5 squat, a full turn at the ankles
# 6 turns away, comes round, one hand at full length | H1 propeller across the front, then a stamped thrust | H2 leap, roll, dives in behind the point | H3 wheels it over his head, then one long cut high right to low left into a split
W='spearmodel'; RD="RD_=dict(x=0,y=-.12,z=.05,lean=2,yaw=-74,roll=0,hp=-1,hy=0,rp=2,ro=16,rw=0,lp=40,lo=2,lw=0,rf=1,rx=.42,rz=.95,ry=.0,rt=58,lf=1,lx=-.2,lz=-.85,ly=0,lt=12)"
exec(open('polearm.py',encoding='utf8').read())
BK=dict(rx=.45,rz=1.15,rt=60,lx=-.2,lz=-.75,lt=14); LG=dict(rx=.5,rz=1.2,rt=58,lx=-.15,lz=-2.0,lt=6); RF=dict(rx=.55,rz=-1.35,rt=8,lx=-.6,lz=.8,lt=46); SQ=dict(rx=.95,rz=.35,rt=40,lx=-.9,lz=-.35,lt=40)
RS=dict(rx=.6,rz=-.65,rt=10,lx=-.6,lz=.7,lt=40); AIR_=dict(rf=0,lf=0); GND=dict(rf=1,lf=1)
def wheel(P,ks): # the shaft going round in a plane: keys (frame, degrees)
    F=np.arange(ks[0][0],ks[-1][0]+.1,2.); return [{'f':float(f),'B':at(P,x)} for f,x in zip(F,interp(ks,F)[:,0])]
def moves():
    mk('Spear1',[k(7,(-150,-58),(3,2),yaw=-74,roll=6,y=-.35,z=.3,g=-1.7,gs=2.5,**BK),k(15,(-162,-40),(2,1),yaw=-82,roll=10,y=-.5,z=.48,g=-1.5,gs=2.7,**BK),k(18,(-130,-64),(0,0),yaw=-76,roll=-4,z=-.1,g=-1.9,**LG),k(20,(30,-56),(0,0),yaw=-70,roll=-16,y=-.72,z=-.75,g=-2.4,gs=1.7,**LG),k(23,(24,-40),(0,0),yaw=-67,roll=-20,y=-.8,z=-.95,g=-2.6,gs=1.5,ry=.25,**LG),k(31,(24,-40),(0,0),yaw=-68,roll=-19,y=-.8,z=-.92,g=-2.6,gs=1.5,ry=.25,**LG),k(44,(-100,-62),(2,4),yaw=-62,roll=-4,y=-.4,z=-.1,g=-2.1,ry=0)],58,[20],31,lunge=26,edge=False,aim=(20,27))
    mk('Spear2',[k(6,(-140,-56),(-12,30),yaw=-72,roll=2,y=-.5,z=-.1,g=-1.1,gs=1.9,ry=0,**LG),k(12,(-150,-50),(-24,58),yaw=-80,roll=4,y=-.8,z=.1,g=-1.0,gs=1.6,hl=1,**LG),k(16.5,(-96,-60),(-100,80),yaw=-40,roll=0,y=-.6,z=-.3,hl=.4,L=(30,0)),k(20,(-14,-20),(-172,34),(70,6),yaw=24,lean=-4,roll=4,y=-.2,z=-.6,g=-1.1,hl=0,**RF),k(22.5,(-4,12),(-178,4),(96,-4),yaw=40,lean=-9),k(25,(0,28),(182,-22),(112,-10),yaw=46,lean=-13,roll=4,y=-.04,z=-.55,ry=.25,**RF),k(32,(0,30),(182,-27),(116,-12),yaw=47,lean=-14,y=-.04,z=-.5,ry=.25,g=-1.1,hl=0,**RF),k(38,(-20,10),(-150,6),(90,-20)),k(44,(-60,-30),(-100,20),(40,-20),yaw=-10,lean=0,roll=0,y=-.2,z=-.1,ry=0,hl=.3),k(51,(-90,-60),(30,30),yaw=-50,hl=1,g=-1.8)],64,[20],32,'Spear1',lunge=14,edge=False)
    mk('Spear3',[k(4,(8,34),(172,10)),k(8,(30,6),(134,12),(90,-58),yaw=54,lean=6,roll=-4,y=-.35,z=-.2,ry=0,g=-1.4,hl=0,hy=10,**SQ),k(14,(37,-8),(140,4),(96,-62),yaw=68,lean=8,y=-.5,z=.1,hy=18,**SQ),k(19,(38,-6),(146,6),(96,-62),yaw=72,lean=8,y=-.52,z=.15,g=-2.0,**SQ),k(22,(26,0),(76,5),(110,-14),yaw=40,lean=0,y=-.4,z=-.1),k(24,(-8,3),(4,3),(96,-10),yaw=2,lean=-6,roll=2,y=-.3,z=-.35,g=-2.85,hy=4,**RF),k(25.5,(-40,4),(-46,3)),k(28,(-70,2),(-88,8),(60,-30),yaw=-44,lean=-12,roll=7,y=-.35,z=-.2,hy=0,**RF),k(35,(-74,0),(-96,10),(54,-34),yaw=-50,lean=-13,roll=8,y=-.35,z=-.16,g=-2.9,**RF),k(48,(-100,-50),(-30,14),(10,-30),yaw=-60,lean=0,roll=0,hl=.3,g=-2.0),k(55,(-96,-62),(0,6),hl=1)],68,[24],35,'Spear2',lunge=12)
    J=lambda h,e,A0,A1,**b:[k(h-5,A0,(1,e),g=-1.6,yaw=-74,roll=4,z=.1,gs=2.4),k(h-2,None,(0,e)),k(h,A1,(0,e),g=-2.35,gs=1.7,**b),k(h+2,None,(0,e),g=-2.45)]
    mk('Spear4',[k(8,(-140,-50),(4,10),yaw=-70,lean=2,roll=4,y=-.3,z=.1,g=-1.6,gs=2.3,**BK),k(12,hl=1)]+J(19,12,(-150,-36),(24,-34),yaw=-68,roll=-8,y=-.2,z=-.5,lx=-.15,lz=-1.5,rx=.45,rz=.9)+J(30,-20,(-150,-30),(24,-56),yaw=-68,roll=-18,y=-.7,z=-.6,lx=-.15,lz=-1.7,rx=.5,rz=.75)+J(41,-2,(-155,-44),(24,-44),yaw=-66,roll=-20,y=-.6,z=-.95,lx=-.15,lz=-2.1,rx=.5,rz=.85,ry=.2)+[k(50,(24,-44),(0,-2),yaw=-67,roll=-19,y=-.6,z=-.9,g=-2.45,gs=1.7,ry=.2),k(64,(-90,-62),(2,6),yaw=-60,roll=-2,y=-.3,z=-.05,g=-2.1,ry=0)],78,[19,30,41],50,'Spear3',lunge=16,edge=False,aim=(19,30,41),on=6,off=6)
    mk('Spear5',[k(8,(-104,-40),(-48,-2),(40,-30),yaw=-70,lean=10,roll=4,y=-.9,z=0,g=-1.9,hl=.5,spin=-14,ry=0,px=0,pz=0,hy=-4,**SQ),k(15,(-128,-46),(-112,-5),(60,-20),yaw=-74,lean=20,y=-1.3,g=-2.3,hl=0,spin=-30,**SQ),k(20,(-124,-46),(-118,-5),(70,-10),yaw=-70,lean=22,y=-1.35,spin=-20,**SQ),k(27.7143,(-104,-46),(-122,-5),(90,-6),yaw=-40,lean=20,spin=110,g=-2.5,hy=10,rx=.9,rz=.2,lx=-.9,lz=-.2),k(34.1429,(-70,-44),(-96,-5),(100,-4),yaw=-14,lean=18,spin=252),k(38,(-30,-42),(0,-5),(104,-4),yaw=6,lean=16,y=-1.3,spin=340,hy=0,**SQ),k(39.5,(-6,-42),(44,-4)),k(43,(26,-42),(82,-3),(110,-8),yaw=24,lean=16,y=-1.3,spin=366,**SQ),k(50,(30,-42),(92,-2),(110,-10),yaw=28,lean=16,y=-1.28,spin=368,g=-2.5,hl=0,**SQ),k(64,(-30,-50),(40,6),(40,-30),yaw=-30,lean=6,y=-.5,spin=360,hl=.3,g=-2.1),k(71,(-80,-60),(10,6),hl=1)],86,[38],50,'Spear4',lunge=10,lungeon=26)
    mk('Spear6',[k(8,(-60,-40),(20,-20),(60,-30),yaw=-20,lean=8,roll=0,y=-.5,z=.1,spin=70,hl=0,g=-1.6,px=-.1,pz=.2,ry=0,rx=.6,rz=-.5,lx=-.6,lz=.6,rt=10,lt=20),k(18,(-30,-40),(30,-26),(70,-34),yaw=-10,lean=16,y=-.4,z=-.5,spin=172,hy=40,rx=.5,rz=-1.2,lx=-.5,lz=.7),k(28,(-104,-44),(14,-14),(40,-10),yaw=-44,lean=14,y=-.85,z=-.5,spin=178,hy=62,g=-1.9,rx=.6,rz=-1.2,lx=-.6,lz=.9),k(34,(-120,-44),(10,-12),(34,-6),yaw=-52,lean=16,y=-.95,z=-.45,spin=182,hy=66,rx=.6,rz=-1.2,lx=-.6,lz=.9),
      k(40,(-70,-48),(0,0),(60,-4),yaw=0,lean=8,y=-.7,z=-.2,spin=306,hy=14,**RF),k(43,(-12,-40),(8,5),(100,-8),yaw=48,lean=4,roll=14,y=-.75,z=-.8,spin=358,hy=0,g=-2.7,rx=.2,rz=-2.0,rt=8,lx=-.4,lz=1.2,lt=58),k(46,(0,-32),(8,6),(150,-10),yaw=60,lean=4,roll=20,y=-.8,z=-1.05,spin=360,g=-2.95,rx=.15,rz=-2.1,rt=8,lx=-.4,lz=1.2,lt=58,ly=.25),k(56,(0,-32),(8,6),(178,-9),yaw=60,lean=4,roll=20,y=-.8,z=-1.0,g=-2.95,hl=0,rx=.15,rz=-2.1,rt=8,lx=-.4,lz=1.2,lt=58,ly=.25),k(72,(-60,-50),(6,10),(60,-40),yaw=-20,lean=2,roll=2,y=-.4,z=-.1,spin=360,g=-2.4,hl=.2,ly=0),k(80,(-90,-62),(3,6),hl=1)],94,[43],56,'Spear5',lunge=30,lungeon=34,edge=False,aim=(43,50))
def heavies():
    P=(np.array([-1.,.1,0]),unit(np.array([0,1.,-.05]))) # propeller plane: seen from behind it turns clockwise over the top
    ks=[(8,20),(14,-10),(20,-30),(26,60),(33,240),(40,420),(47,600),(54,780),(60,880)]
    mk('SpearH1',[k(8,(-60,-30),None,(-10,-30),yaw=-30,lean=0,y=-.3,z=.1,g=-.8,hl=0,**BK),k(14,(-30,6),None,(80,-15),yaw=-10,lean=-6,y=-.35,z=.15,g=0,**BK),k(20,(-8,20),None,(140,-8),yaw=0,lean=-8,y=-.4,z=.1,g=.5,**SQ),k(33,(4,30),None,(130,-12),yaw=14,lean=-2,y=-.3,z=-.1,g=.7,**RS),k(44,(-4,24),None,(120,-12),yaw=-6,lean=-2,y=-.3,z=-.1,rx=.6,rz=.7,lx=-.5,lz=-.6,rt=30,lt=6),k(55,(4,30),None,(110,-14),yaw=14,y=-.3,z=-.1,g=.7,**RS)]+wheel(P,ks)+
      [k(66,(-70,-20),(70,44),(30,20),hl=0,yaw=-30,lean=0,y=-.2,z=.1,g=-.9,rx=.5,rz=.2,lx=-.4,lz=-.4),k(74,(-158,-34),(4,-2),(20,0),yaw=-78,roll=10,y=-.45,z=.45,g=-1.5,hl=1,gs=2.5,**BK),k(82,(-164,-30),(2,-3),yaw=-84,roll=13,y=-.55,z=.55,g=-1.4,gs=2.7,ly=.5,**BK),k(86,(20,-56),(0,-4),yaw=-72,roll=-18,y=-.85,z=-.9,g=-2.4,gs=1.7,ly=0,**{**LG,'lz':-2.2}),k(89,(24,-44),(0,-4),yaw=-67,roll=-24,y=-.95,z=-1.1,g=-2.65,gs=1.5,ry=.3,**{**LG,'lz':-2.2}),k(100,(24,-44),(0,-4),yaw=-68,roll=-23,y=-.95,z=-1.06,g=-2.65,gs=1.5,ry=.3,**{**LG,'lz':-2.2}),k(114,(-100,-62),(2,4),yaw=-60,roll=-4,y=-.4,z=-.1,g=-2.1,ry=0)],128,[26,33,40,47,54,86],104,lunge=12,lungeon=20,aim=(86,94),on=6)
    a,b=26,58
    mk('SpearH2',[dict(f=f,side=v) for f,v in turn(a,b-12,-360,12,14,1.2,26)]+[k(9,(-140,-40),(10,20),yaw=-70,lean=6,roll=8,y=-.6,z=.3,g=-1.6,**BK),k(17,(-156,-26),(8,14),yaw=-78,lean=10,roll=14,y=-1.15,z=.4,g=-1.4,gs=2.4,**BK),k(22,(-156,-26),(8,16),yaw=-78,lean=10,roll=14,y=-1.2,z=.42,**BK),k(25,(-120,-30),(6,30),yaw=-66,lean=4,roll=-6,y=-.1,z=-.3,ry=.35,ly=.35,**GND),
      k(32,(-150,10),(4,10),yaw=-70,lean=2,roll=-10,y=0,z=0,ry=0,ly=0,rl=30,rk=.45,ll=34,lk=.45,hk=.7,g=-1.6,**AIR_),k(44,(-160,24),(2,-20),yaw=-74,lean=0,roll=-20,rl=-6,rk=.3,ll=20,lk=.35,hk=.5,g=-1.4,gs=2.5,**AIR_),k(51,(-164,34),(0,-40),yaw=-78,roll=-38,rs=10,rl=0,rk=0,ls=-6,ll=0,lk=.05,hk=.2,g=-1.4),
      k(56,(0,-46),(0,-40),yaw=-70,roll=-36,g=-1.0,gs=1.8,hk=0,**AIR_),k(58,(16,-52),(0,-37),yaw=-66,roll=-30,y=-.5,z=-.3,g=-.5,gs=1.6,hp=-10,**{**LG,**GND}),k(62,(16,-52),(0,-37),yaw=-66,roll=-30,y=-.85,z=-.6,g=-.35,gs=1.6,ry=.35,**LG),k(74,(16,-52),(0,-37),yaw=-66,roll=-29,y=-.84,z=-.58,g=-.35,gs=1.6,hp=-10,ry=.35,**LG),k(90,(-100,-62),(2,0),yaw=-60,roll=-4,y=-.45,z=-.1,g=-2.1,hp=-2,ry=0)],106,[57],78,air=(a,b),lunge=24,lungeon=26,edge=False,aim=(57,64),deep=(50,86),off=4)
    OV=(unit(np.array([0,.1,-1.])),unit(np.array([-1.,.5,0]))) # overhead plane, dipping behind
    ks=[(10,-140),(18,-190),(24,-200),(32,-90),(40,180),(48,450),(55,690),(62,900),(68,985)]
    mk('SpearH3',[k(10,(-80,10),None,(-20,-30),yaw=-50,lean=0,y=-.3,z=.1,g=-1.9,hl=0,**BK),k(18,(-90,48),None,(80,-20),yaw=-40,lean=-4,y=-.4,g=-.3,**SQ),k(30,(-78,54),None,(110,-16),yaw=-16,lean=-2,y=-.35,z=-.05,roll=-12,hp=8,hr=6,**SQ),k(46,(-70,55),None,(120,-12),yaw=6,lean=-4,y=-.2,roll=-13,hr=6,**SQ),k(58,(-92,50),None,(100,-14),yaw=-10,lean=-4,y=-.25,roll=-11,hr=4,g=-.3,**SQ)]+[k(66,(-96,50),None,yaw=-32,roll=-6,hl=0,g=-1.3)]+wheel(OV,ks)+
      [k(76,(-104,38),(-120,42),(-20,70),yaw=-70,lean=-8,roll=2,hr=6,y=-.1,z=.35,g=-2.95,hl=.9,gs=1.4,hp=0,ry=.2,**BK),k(84,(-114,46),(-134,36),(-20,72),yaw=-78,lean=-10,roll=10,y=-.08,z=.45,g=-2.75,hl=1,gs=1.4,ry=.3,**BK),k(88,(-80,34),(-80,56),g=-2.9,yaw=-50,lean=4,roll=-4,y=-.4,z=-.1),k(91,(-8,-4),(0,6),(40,-10),yaw=-8,lean=14,roll=-10,y=-.9,z=-.6,g=-2.5,hl=1,gs=1.3,ry=.1,rx=.6,rz=1.4,rt=40,lx=-.5,lz=-1.9,lt=8),k(93,(14,-30),(30,-18),yaw=12,lean=14,roll=-11),k(97,(34,-46),(64,-26),(60,-30),yaw=24,lean=14,roll=-10,y=-1.1,z=-.7,g=-2.5,hl=.2,ry=.4,rx=.6,rz=1.7,rt=40,lx=-.5,lz=-2.0,lt=8),k(108,(36,-46),(68,-26),(64,-30),yaw=26,lean=14,roll=-10,y=-1.1,z=-.68,hl=0,g=-2.5,ry=.4,rx=.6,rz=1.7,rt=40,lx=-.5,lz=-2.0,lt=8),
       k(122,(-40,-56),(30,0),(30,-40),yaw=-34,lean=8,roll=-4,y=-.5,z=-.1,g=-2.1,hl=.4,ry=0),k(129,(-90,-62),(8,4),hl=1)],142,[40,52,91],110,lunge=12,lungeon=34,off=8)
def pose_clip(name,ks,n,**at_): mk(name,ks,n,[n//2],n-10,edge=False); ST_.pop(name); CL2[name].update(attrs=at_,pri='Action')
def rest():
    s=lambda i,a,p:a*math.sin(2*math.pi*i/240*2-p); Q=[pose({x:v for x,v in rdch(i).items() if x in B0}) for i in range(241)]; gg=[RDC['g']+.05*math.sin(2*math.pi*i/240) for i in range(241)]
    rel=lambda d,i:unit(d+np.array([s(i,.03,1.),s(i,.035,.6),0])-np.array([s(0,.03,1.),s(0,.035,.6),0])); follow_=follow(Q,[rel(Z0['A'],i) for i in range(241)],[rel(Z0['B'],i) for i in range(241)],gg,True,hl=1.,gs=RDC['gs']); onto(Q,RQ)
    CL2['SpearReady']=dict(frames=[flat2(q) for q in Q],attrs={},bspin=[0],pri='Idle',loop=1,hl=[1.]*241)
    P=(np.array([-1.,.1,0]),unit(np.array([0,1.,-.05])))
    pose_clip('Draw_Spear',[k(9,(-125,10),(-95,56),(30,-30),yaw=-40,lean=2,y=-.3,g=-.6,hl=0,hy=0),k(15,(-110,40),(-100,60),(40,-30),yaw=-36,lean=0,y=-.35,g=0),k(22,(-40,12),None,(70,-30),yaw=-16,lean=-2,y=-.2,g=.4,**SQ),k(36,(-30,14),None,(60,-24),yaw=-20,g=.2,**SQ)]+wheel(P,[(20,112),(26,190),(38,390)])+[k(45,(-80,-40),(40,24),(20,-10),yaw=-54,y=-.3,hl=.5,g=-1.2),k(50,(-92,-62),(6,6),hl=1,g=-1.9)],60,SwapTime=14/60)
    pose_clip('SpearTwirl',[k(14,(-70,-20),None,(50,-40),yaw=-36,lean=0,y=-.1,g=.2,hl=0,hy=10,hp=-4,**SQ),k(26,(-64,6),None,(50,-44),yaw=-30,g=.4,hp=-6),k(66,(-62,6),None,(46,-46),yaw=-32,g=.4,hl=0),k(78,(-76,-30),(24,40),(30,-40),yaw=-46,hl=.2,g=-.6,hy=0)]+wheel(P,[(14,40),(28,200),(50,640),(66,800)])+[k(86,(-90,-60),(6,10),hl=1,g=-1.8)],98)
    pose_clip('SpearRest',[k(18,(-64,-34),(-40,84),(60,-60),yaw=-30,lean=-1,y=-.06,g=-1.0,hl=0,hy=14,**SQ),k(30,(-60,-32),(-40,87),(70,-64),yaw=-24,lean=-2,y=-.05,g=-.86,hy=24,hp=-4,**SQ),k(70,(-58,-32),(-30,87),(66,-64),yaw=-26,lean=-2,y=-.05,g=-.86,hy=-26,hp=2,**SQ),k(96,(-60,-32),(-30,86),(60,-60),yaw=-28,lean=-1,y=-.06,g=-.9,hy=4,hl=0,**SQ),k(112,(-86,-56),(10,40),hl=.6,yaw=-54,g=-1.6,hy=0),k(119,(-92,-62),(4,12),hl=1,g=-1.9)],132)
def travel():
    global PN
    jumps(); lands(); flips(); gaits(); lq=lambda f:{p:(np.array(f[i*12+3:i*12+12]).reshape(3,3),np.array(f[i*12:i*12+3])) for i,p in enumerate(PN[:8])}
    for n,c in list(CL.items()):
        if n[:4]!='Free': continue
        lp=bool(c.get('loop')); Q=[lq(f) for f in c['frames']]; N=len(Q)-1; gait=n in('FreeWalk','FreeRun')
        if gait: # the spear hangs level in the hand and barely swings: walk = upright like a staff, run = low along the right side, point behind him
            A0=np.array([-q['Right Arm'][0][:,1] for q in Q]); m=unit(A0.mean(0)); run=n=='FreeRun'; a=vec((-128,-52) if run else (-62,-38)); A=[unit(a+(d-m)*(.22 if run else .12)) for d in A0]; s=[2*math.pi*i/N for i in range(N+1)]
            B=[unit(vec((-164,9) if run else (-60,84))+np.array([.03*math.sin(x),.05*math.sin(2*x if run else x),0])) for x in s]; follow(Q,A,B,-.2 if run else -.85,True,fl=-3.)
        elif n=='FreeLand': # the body comes round into the stance first, the spear after it
            lo=lambda i:sm(np.clip((i-N+22)/22,0,1)); A=[]; B=[]; a0=[-q['Right Arm'][0][:,1] for q in Q]
            E={x:(*rotv(RQ[x][0]@Q[N][x][0].T),RQ[x][1]-Q[N][x][1]) for x in PN[1:]}
            for i in range(N+1):
                w=float(lo(i))
                for x,(ax,an,d) in E.items(): R,p=Q[i][x]; Q[i][x]=(axang(ax,an*w)@R,p+d*w)
                v=Q[i]['Torso'][0]@vec((-150,14)); out=np.array([1.2,.3,0])*math.sin(math.pi*w); B.append(unit(v*(1-w)+Z0['B']*w+out)); A.append(unit(a0[i]*(1-w)+Z0['A']*w+out*.4))
            follow(Q,A,B,np.array([RDC['g']*float(lo(i)) for i in range(N+1)]),lp)
            E={x:(*rotv(RQ[x][0]@Q[N][x][0].T),RQ[x][1]-Q[N][x][1]) for x in PN[1:]}
            for i in range(14):
                w=1-float(sm(i/14))
                for x,(ax,an,d) in E.items(): R,p=Q[N-i][x]; Q[N-i][x]=(axang(ax,an*w)@R,p+d*w)
        else: # in the air: across the body's own right side, carried by the arm
            A=[-q['Right Arm'][0][:,1] for q in Q]; B=[]
            for q in Q: T=q['Torso'][0]; v=T@vec((-150,14)); B.append(v)
            follow(Q,A,B,0.,lp,fl=-99. if 'Land' not in n else -3.)
        CL2['Spear'+n[4:]]={**{x:c[x] for x in('attrs','pri') if x in c},'bspin':[0],'frames':[flat2(q) for q in Q],**({'loop':1} if lp else {})}
    q=pose({**B0,'lp':4,'lo':12}); follow([q,q],[vec((-110,-60))]*2,[vec((-166,10))]*2,-.2,False); f=flat2(q)
    for n,p in(('SpearCarry','Idle'),('SpearRunCarry','Action')): CL2[n]=dict(frames=[f,f],attrs={},bspin=[0],pri=p,loop=1,step=60,only='Right Arm,Handle')
if __name__=='__main__':
    stance((-70,-66),(6,6),(0,-40),-2.0,2.3); moves(); heavies(); rest()
    if not ARGS: travel()
    json.dump({'clips':CL2,'weapons':{'Spear':WM.parts}},open('spear.json','w')); print(len(CL2),'clips')
