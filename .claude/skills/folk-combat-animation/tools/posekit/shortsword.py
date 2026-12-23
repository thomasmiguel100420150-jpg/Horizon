# the shortsword set: one sword, two hands and the feet (hand-offs, a boot, a side wheel, a kicked sword). mk2.py = the passes and the free flight.
# (one hand, light): greataxe.py's helpers, its own stance, moves and numbers. OUT=h4.json py shortsword.py [views]
import sys,os,json
s=open('greataxe.py').read().split('def spin_():')[0]
def sub(a,b):
    global s; assert s.count(a)==1,(s.count(a),a); s=s.replace(a,b)
sub("exec(compile(src,'eng_h5','exec'),globals()); BL['Hammer']=4.9; HILT['Hammer']=(-1.1,.3,.16)","patch(\"'flip':0,\",\"'flip':0,'wheel':0,\"); patch(\"('spin','flip','bspin')\",\"('spin','flip','bspin','wheel')\"); patch(\"if o['spin'] or o['flip']:\",\"if o['spin'] or o['flip'] or o['wheel']:\"); src=src.replace(\"M=ry(rad(o['spin']))@rx(rad(o['flip']))\",\"M=ry(rad(o['spin']))@rz(rad(o['wheel']))@rx(rad(o['flip']))\"); patch(\"c=q['Torso'][1] if o['flip'] else\",\"c=q['Torso'][1] if o['flip'] or o['wheel'] else\"); patch(\"            if o['flip']: M=\",\"            if o['flip'] or o['wheel']: M=\"); patch(\"    # blade: clear of the body\",\"    if clip.get('ovr') is not None: hand=clip['ovr'](hand,res,V['blade'])\\n    # blade: clear of the body\"); patch(\"    fr=[]\\n\",\"    clip['gl']=np.array([pivL[i]-Ln[i][:,1]*1.4 for i in F])\\n    fr=[]\\n\"); patch(\"if weapon=='Hammer' else []\",'if 0 else []')\nexec(compile(src,'eng_h5','exec'),globals()); BL['Hammer']=3.5; HILT['Hammer']=(-.75,.57,.6)\ndef run(rows,n,hits,cancel,G,**k): return solve({'len':n,'hits':hits,'cancel':cancel,'keys':K(*rows),**k},G,None,'Hammer')")
sub("import axe; parts=axe.parts","import h2eng,gladius; parts=h2eng.parts=gladius.parts")
i=s.index("RDY={"); j=s.index("\n",i); s=s[:i]+"RDY={'yaw':-16,'pitch':-5,'arm':(-62,-36),'blade':(-30,54),'two':0,'left':L_(52,-50),'gr':0,'hy':0,'hp':-2,'y':-.24,**FT}"+s[j:]
i=s.index("FT={"); j=s.index("\n",i); s=s[:i]+"FT={'rx':1.18,'rz':.4,'rt':-34,'lx':-1.1,'lz':-.42,'lt':12}"+s[j:]
s=s.replace("GH['gr']=.9","GH['gr']=0").replace("os.environ.get('SR','90')","os.environ.get('SR','0')").replace("fr[i]['Handle'][0][:,1]*4.1","fr[i]['Handle'][0][:,1]*3")
sub("w=2*np.clip(sp/sp.max()*2.2-1,0,1)**2;","w=(0 if STAB else 2)*np.clip(sp/sp.max()*2.2-1,0,1)**2;") # a thrust has no leading edge: least roll only
i=s.index("DONE=set(); HG="); j=s.index("def whip("); s=s[:i]+"DONE=set(); STAB=False; HG={}; WH={}\n"+s[j:]
sub('ga,gb=g(p,Sa),g(pb,Sb)','ga=g(p,Sa); gb=g(pb,Sb) if pb else t'); exec(compile(s,'ga','exec')); exec(compile(open('mk2.py').read(),'mk2','exec')); ST={}
# name: (last key of the load, frames of hang); from, to, lateness of the blade, of the body
AB=lambda a,b:{'arm':a,'blade':b}
def k_(yaw,pitch,arm,blade,L,**k): return {'yaw':yaw,'pitch':pitch,'arm':arm,'blade':blade,'left':L_(*L),'two':0,'gr':0,**k}
def st(h,*k): return [(h+o,AB(*x)) for o,x in zip((-3,-1.5,1.5),k)]
BK={'rx':1.12,'rz':.75,'rt':-44,'lx':-.9,'lz':-.5,'lt':4}; FW={'rx':1.12,'rz':.62,'rt':-34,'lx':-.9,'lz':-1.2,'lt':2} # weight back / step in
def W_(P,t): # the left hand on a swing plane
    A,E=pl(P,t); return L_(A+360 if A<-100 else A,E)
def lights():
    home=lambda f,**k:(f,k_(-14,-5,(-56,-34),(-28,30),(50,-44),y=-.3,**k))
    # 1 behind the back into the left hand, which rips it up across
    P=plane(-4,-4,(.86,.5,0)); a=lambda t:pl(P,t)
    mk2('Short1',[(4,k_(-30,-8,(-118,-42),(-104,6),(80,-40),y=-.32,z=.06,**BK)),(7.5,k_(-6,-13,(-166,-44),(-172,-6),(150,-42),y=-.46,z=.1,hy=4,**FW)),(10.5,k_(24,-13,(176,-46),(112,-8),(166,-40),y=-.5,z=.04,hy=-10)),
      (14.5,k_(50,-12,(-140,-46),(126,-18),(134,-38),y=-.54,z=0,hy=-22,**FW)),(16.5,{'arm':(-60,-40),'left':W_(P,-66),'blade':a(-128)}),(18,{'left':W_(P,-34),'blade':a(-66)}),
      (19.5,k_(2,-4,(-88,-38),a(0),W_(P,2),y=-.36,z=-.44,lsf=.3,hy=0,**FW)),(21.5,{'left':W_(P,26),'blade':a(50)}),(24.5,k_(-44,7,(-128,-30),a(88),W_(P,44),y=-.18,z=-.46,lsf=.2)),(32,k_(-48,8,(-132,-28),a(100),W_(P,48),y=-.2,z=-.4,lsf=.1,**FW)),
      (41,k_(-20,-2,(-40,-30),(-70,60),(20,-24),y=-.3)),home(51)],61,20,15,24,32,None,2,passes=[(7.5,12.5,1,(0,-.05,.35)),(37,44,0,(0,.35,-.35))],jolt=[(21,1.8)],wh=(13,28,2.2,1.9))
    # 2 over the head, back into the right hand, chopped down on the outside
    Q=plane(2,-8,(.5,-.86,0)); b=lambda t:pl(Q,t)
    mk2('Short2',[(4,k_(-34,8,(-70,30),(-120,66),L_(-22,52),y=-.14,z=-.2,**FW)),(8,k_(-6,10,(-8,70),(176,40),L_(8,70),y=-.02,z=.06,hp=6)),(11.5,k_(22,9,(16,74),(150,34),L_(34,56),y=-.02,z=.12,hp=4,**BK)),(15.5,k_(34,9,(28,66),(146,30),(76,0),y=-.06,z=.14,hy=-10,**BK)),
      (17.5,AB(b(-82),b(-126))),(19,AB(b(-40),b(-66))),(20.5,k_(2,-12,b(0),b(-2),(112,-18),sf=.3,y=-.4,z=-.44,hy=0,hp=0,rx=1.12,rz=-1.0,rt=-20,lx=-1.0,lz=.7,lt=14)),(22,AB(b(36),b(46))),(25,k_(-38,-18,b(58),b(78),(128,-8),y=-.56,z=-.5,hy=10,rx=1.12,rz=-1.0,rt=-20,lx=-1.0,lz=.7,lt=14)),
      (32,k_(-40,-16,b(62),b(84),(122,-14),y=-.52,z=-.44,hy=10,rx=1.12,rz=-1.0,rt=-20,lx=-1.0,lz=.7,lt=14)),home(52)],60,21,16,25,32,'Short1',1.5,passes=[(5,10.5,0,(0,.75,.1))],jolt=[(22,1.8)],wh=(14,31,2.5,2.1))
    # 3 the boot: chamber the back leg, blade cocked behind the head, put the foot through them
    S_={'lx':-.42,'lz':.1,'lt':24}; BT={'rx':.95,'rz':-1.15,'rt':-14,'lx':-.85,'lz':.75,'lt':26}
    mk2('Short3',[(6,k_(-30,-5,(-96,-22),(-110,28),(70,-26),y=-.34,z=-.1,rx=.8,rz=-.95,ry=.4,rt=-10,**S_)),(11,k_(-28,4,(-132,14),(-146,66),(20,-12),y=-.2,z=.1,hy=8,hp=-6,rx=.5,rz=-.9,ry=1.15,rt=0,**S_)),(15.5,k_(-34,9,(-140,24),(-152,78),(8,-8),y=-.22,z=.24,hy=10,hp=-8,rx=.46,rz=-.95,ry=1.45,rt=0,**S_)),
      (20,k_(22,24,(-108,10),(-126,62),(104,-22),y=-.16,z=-.1,hy=-6,hp=-14,rx=.34,rz=-3.1,ry=2.45,rt=4,**S_)),(23.5,k_(24,25,(-104,8),(-122,64),(110,-20),y=-.16,z=-.16,hy=-6,hp=-14,rx=.34,rz=-3.1,ry=2.4,rt=4,**S_)),
      (28.5,k_(22,22,(-106,8),(-124,62),(106,-20),y=-.17,z=-.18,hy=-6,hp=-12,rx=.36,rz=-3.0,ry=2.3,rt=4,**S_)),(35,k_(8,0,(-116,6),(-134,52),(78,-22),y=-.3,z=-.3,hy=0,hp=-2,ry=.3,**{**BT,'rz':-1.5})),(40,k_(4,-8,(-120,0),(-138,40),(64,-26),y=-.42,z=-.3,hy=0,hp=0,ry=0,**BT)),home(58)],66,19,14,23,40,'Short2',2.5,jolt=[(20,2.2)],wh=(14,25,1.5,2.2),stab=True)
    # 4 lets go of it: the sword tips over and drops into the low left hand, which drives it up under the guard
    RL_,CT=13,26
    def drop(fr): return throw(fr,RL_,CT,0,say='drop')
    mk2('Short4',[(5,k_(-16,-4,(-40,6),(-40,78),(66,-40),y=-.3,z=-.1,rx=1.0,rz=-.5,rt=-20,lx=-.95,lz=.5,lt=20)),(10,k_(-6,2,(0,16),(-2,88),(54,-40),y=-.2,z=-.06,hy=2,rx=1.05,rz=-.3,rt=-24,lx=-.95,lz=.3,lt=20)),(13,k_(0,1,(4,14),(2,84),(34,-30),y=-.22,z=-.02,hy=2)),
      (19,k_(14,-1,(-22,22),(0,40),(10,-30),y=-.36,z=.3,hy=-8,hp=8,**FW)),(26,k_(32,-9,(-52,12),(0,-12),(14,-44),y=-.55,z=.3,hy=-20,hp=6,**FW)),(31,k_(46,-15,(-66,4),(6,4),(86,-58),y=-.68,z=.26,hy=-24,hp=8,**FW)),
      (34.5,{'left':L_(50,-34),'blade':(4,16)}),(37,k_(-30,-6,(-118,-20),(-10,30),(6,6),y=-.34,z=-.5,lsf=.45,hy=4,hp=0,rx=1.1,rz=.75,rt=-34,lx=-.9,lz=-1.5,lt=2)),(40,k_(-38,-3,(-126,-22),(-14,34),(0,14),y=-.28,z=-.54,lsf=.4,hy=6)),(50,k_(-36,-3,(-124,-22),(-14,36),(4,14),y=-.3,z=-.46,lsf=.2,hy=6,rx=1.1,rz=.75,rt=-34,lx=-.9,lz=-1.5,lt=2)),
      (60,k_(-20,-4,(-50,-30),(-60,60),(14,-18),y=-.34,**FT)),home(70)],80,37,32,42,50,'Short3',2,passes=[(RL_,CT-2,1,(0,0,0)),(54,62,0,(0,.35,-.35))],jolt=[(37,2)],wh=(30,48,2.2,2.0),stab=True,free=drop)
    # 5 drops onto the left leg and sweeps the floor with the right one; the sword goes round the back into the right hand on the way
    LG_={'lx':-.35,'lz':.1,'lt':6}
    mk2('Short5',[(5,k_(-40,-8,(-100,-26),(-40,50),(30,-6),y=-.45,z=-.2,spin=0,hy=8,rx=1.2,rz=.7,rt=-30,lx=-.7,lz=-.6,lt=0)),(11,k_(-52,-14,(-118,-10),(-60,40),(40,-24),y=-.85,roll=6,z=-.1,spin=-14,hy=22,hp=4,rx=1.5,rz=.9,rt=-40,**LG_)),(15,k_(-54,-14,(-122,-8),(-64,38),(44,-28),y=-.95,roll=10,z=-.06,spin=-18,hy=26,hp=4,rx=1.7,rz=.8,rt=-44,**LG_)),
      (20,k_(10,-12,(-70,10),(-30,36),(70,-30),y=-1.0,roll=20,spin=78,hy=-30,hp=2,rx=2.5,rz=-.3,ry=.28,rt=-80,**LG_)),(26,k_(22,-10,(-90,-10),(150,-10),(124,-40),y=-.92,roll=16,spin=200,hy=-20,rx=2.4,rz=-.5,ry=.35,rt=-80,**LG_)),
      (33,k_(6,-10,(-130,-40),(-170,-10),(150,-40),y=-.72,roll=6,spin=300,hy=-10,rx=1.6,rz=.1,ry=.2,rt=-40,lx=-.7,lz=.1,lt=10)),(41,k_(-16,-10,(-112,-26),(-128,14),(80,-40),y=-.56,roll=0,spin=356,hy=0,rx=1.15,rz=-.4,ry=0,rt=-26,lx=-1.0,lz=.5,lt=22)),(46,k_(-18,-10,(-106,-24),(-118,18),(70,-40),y=-.54,spin=360,rx=1.15,rz=-.4,rt=-26,lx=-1.0,lz=.5,lt=22)),home(62,spin=360)],
      72,20,16,25,46,'Short4',1,passes=[(24,35,0,(0,-.05,.65))],jolt=[(20,2)],edge=False)
    # 6 side aerial: sinks, throws the free arm, goes over with the legs wide, and the landing puts the chop through them
    A0,A1=17,45; R=plane(0,-6,(.8,-.6,0)); c=lambda t:pl(R,t); X={'rx':1.15,'rz':-.3,'rt':-30,'lx':-1.1,'lz':.35,'lt':30}; W6=turn(A0,A1,-360,lead=20,tail=24,tuck=.9)
    def up(f,yaw,p,aa,bb,L,**k): h=G*((f-A0)/60)*((A1-f)/60)/2; return (f,k_(yaw,p,aa,bb,L,y=h,ry=h+.1,ly=h+.1,**X,**k))
    mk2('Short6',[(f,{'wheel':w}) for f,w in W6]+[(7,k_(-30,-14,(-116,-30),(-120,20),(60,-50),y=-.16,z=-.1,rx=1.25,rz=-.5,rt=-24,lx=-1.05,lz=.5,lt=24)),(12,k_(-20,-12,(-104,-34),(-112,30),(20,-50),y=-.05,roll=-6,z=-.1,rx=1.3,rz=-.55,rt=-20,lx=-1.0,lz=.5,lt=24)),(17,k_(16,0,(-60,26),(-70,90),(70,70),y=0,roll=0,z=-.1,rx=1.1,rz=-.4,rt=-26,lx=-.9,lz=.4,lt=24)),
      up(24,30,0,(-24,40),(30,100),(86,40)),up(31,34,0,(16,36),(70,66),(92,14)),up(38,32,0,(34,34),(100,52),(86,0)),(41,AB(c(-74),c(-120))),(43.5,AB(c(-36),c(-64))),
      (46,k_(2,-12,c(0),c(0),(104,-20),sf=.35,y=-.05,z=-.3,ry=0,ly=0,rx=1.15,rz=-.8,rt=-18,lx=-1.1,lz=.75,lt=20)),(48,AB(c(36),c(50))),(52,k_(-38,-18,c(40),c(46),(126,-6),y=-.1,z=-.4,hy=12,rx=1.15,rz=-.85,rt=-18,lx=-1.1,lz=.8,lt=20)),
      (64,k_(-40,-16,c(48),c(62),(120,-14),y=-.3,z=-.36,hy=12,rx=1.15,rz=-.85,rt=-18,lx=-1.1,lz=.8,lt=20)),home(80)],90,46,41,52,64,'Short5',1.5,jolt=[(47,2.6)],air=True,wh=(39,62,1.7,None),air_=dict(a=A0,b=A1,down=.85,sink=.7,lean=18,tc=11))
def heavies():
    home=lambda f,**k:(f,k_(-14,-5,(-56,-34),(-28,30),(50,-44),y=-.3,**k))
    # right click 1: laid over the shoulders, it rolls across the back of the neck into the left hand; coil, hang, and one flat cut through everything
    P=plane(0,-4,(.99,.06,0)); a=lambda t:pl(P,t); LO={'rx':1.2,'rz':.9,'rt':-40,'lx':-1.15,'lz':-.9,'lt':10}; ST_={'rx':1.15,'rz':1.0,'rt':-36,'lx':-.95,'lz':-1.75,'lt':4}
    mk2('ShortH1',[(6,k_(-24,-6,(-104,4),(-96,40),(70,-20),y=-.3,**FT)),(11,k_(-22,-30,(-118,8),(-112,12),(96,6),y=-.5,z=.2,hp=14,**LO)),(16,k_(0,-38,(-128,14),(-168,18),(118,12),y=-.62,z=.3,hp=20)),(21.5,k_(20,-34,(-112,4),(130,14),(124,10),y=-.62,z=.28,hp=18,hy=-8,**LO)),
      (27,k_(48,-18,(-40,-30),(128,12),(122,4),y=-.6,z=.26,hp=8,hy=-26,**BK)),(34,k_(66,-14,(-8,-26),(158,14),(136,2),y=-.7,z=.36,hy=-40,hp=4,**BK)),(40,k_(74,-13,(0,-24),(172,12),(142,0),y=-.76,z=.42,hy=-46,hp=4,**BK)),
      (42.5,{'left':W_(P,-66),'blade':a(-134)}),(44.3,{'left':W_(P,-34),'blade':a(-68)}),(46,k_(0,-12,(-84,-34),a(0),W_(P,2),lsf=.45,y=-.56,z=-.7,hy=0,hp=0,**ST_)),(47.8,{'left':W_(P,24),'blade':a(54)}),(51,k_(-58,-8,(-132,-18),a(92),W_(P,40),lsf=.3,y=-.62,z=-.82,hy=12,**ST_)),
      (66,k_(-62,-7,(-136,-18),a(106),W_(P,44),lsf=.2,y=-.56,z=-.74,hy=12,**ST_)),(73,{'blade':(-62,62)}),(78,k_(-28,-5,(-44,-30),(-66,66),(24,-26),y=-.36,z=-.3)),home(88)],100,46,41,52,66,None,4,passes=[(13.5,24,1,(0,.62,.62)),(73,81,0,(0,.4,-.35))],jolt=[(47,3.4)],wh=(38,64,2.8,2.2))
    # right click 2: tossed straight up with a slow tumble, round goes the body, and the heel meets the pommel just as it comes level. It comes back off them end over end
    C1={'lx':-.3,'lz':.1,'lt':10}; T0,HK,T1=16,48,82
    LV=lambda a:rx(rad(a))
    def sword(fr):
        s0=sole(fr[HK-3],'Right Leg'); u=np.array([0,.02,-1.]); pk=s0+u*(.85+BAL); p1=pk+u*3.4
        throw(fr,T0,HK-3,-1,p1=pk,R1=LV(-90),say='toss')
        for i in range(HK-3,HK+1): fr[i]['Handle']=(LV(-90),pk+(p1-pk)*((i-HK+3)/3)**1.15-LV(-90)[:,1]*BAL) # off the boot, into them
        for i in range(HK+1,HK+5): fr[i]['Handle']=(LV(-90),p1+u*.5*math.sin(min(1,(i-HK)/2)*math.pi/2)-LV(-90)[:,1]*BAL) # stuck for a moment
        return throw(fr,HK+4,T1,1,p0=p1+u*.5,R0=LV(-90),say='back')
    mk2('ShortH2',[(7,k_(-22,-12,(-40,-62),(-20,-4),(40,-44),y=-.62,hp=-4,**FT)),(11,k_(-22,-13,(-34,-60),(-16,6),(42,-44),y=-.66,hp=0,**FT)),(16,k_(-4,3,(-4,22),(0,72),(66,-14),y=-.08,z=-.1,hp=12,spin=0,**FT)),(20,k_(-4,4,(-6,44),(0,90),(72,-4),y=-.1,hp=18,spin=0,**FT)),
      (27,k_(-20,0,(-20,0),(0,90),(50,-30),y=-.3,hp=20,hy=6,spin=-14,rx=1.0,rz=.4,rt=-40,lx=-.7,lz=-.5,lt=0)),(34,k_(-30,-6,(-18,-34),(0,90),(26,-38),y=-.42,spin=-80,hy=-10,hp=14,rx=.8,rz=.35,ry=.2,rt=-20,lx=-.4,lz=-.2,lt=0)),
      (41,k_(-24,-20,(-22,-40),(0,90),(30,-42),y=-.4,spin=-160,hy=-60,hp=6,rx=.5,rz=.8,ry=.9,rt=0,**C1)),(47.5,k_(-20,-44,(-60,-44),(0,90),(70,-40),y=-.3,z=.1,spin=-196,hy=-84,hp=8,rx=.55,rz=3.1,ry=2.6,rt=0,**C1)),(54,k_(-20,-42,(-64,-40),(0,90),(74,-36),y=-.3,z=.1,spin=-200,hy=-84,hp=8,rx=.55,rz=3.1,ry=2.5,rt=0,**C1)),
      (63,k_(-10,-8,(-50,-10),(0,90),(60,-30),y=-.34,spin=-280,hy=-30,hp=12,rx=.8,rz=.5,ry=.4,rt=-20,**C1)),(72,k_(-12,3,(-26,36),(-4,88),(58,-34),y=-.2,spin=-354,hy=0,hp=18,ry=0,**FT)),(82,k_(-12,4,(-22,46),(-8,84),(56,-36),y=-.16,spin=-360,hp=14,**FT)),(89,k_(-22,-5,(-40,-4),(-40,70),(52,-40),y=-.44,spin=-360,hp=4,**FT)),home(104,spin=-360)],114,HK,HK-3,HK+4,92,None,2,jolt=[(HK,3.6)],stab=True,edge=False,free=sword)
    # right click 3, the murder stroke: half a turn out of the hand, both hands take the BLADE, and the crossguard comes down like a hammer
    op=lambda a,e:(a+180 if a<=0 else a-180,-e); F0,F1,F2,F3=13,27,82,97
    def flip_(fr): return throw(throw(fr,F0,F1,0,say='flip'),F2,F3,0,say='flip back')
    LO={'rx':1.2,'rz':.85,'rt':-40,'lx':-1.1,'lz':-.7,'lt':8}; HI={'rx':1.1,'rz':1.0,'rt':-34,'lx':-1.0,'lz':-1.55,'lt':4}
    mk2('ShortH3',[(7,k_(-16,-9,(-34,-44),(-20,24),(44,-44),y=-.5,hp=0,**FT)),(13,k_(-8,0,(-10,6),(-4,70),(40,-20),y=-.2,hp=6,**FT)),(20,k_(-16,2,(-16,24),op(10,30),(34,4),y=-.2,hp=8)),(27,k_(-24,0,(-24,22),op(-20,74),(44,10),y=-.36,hp=6,hy=8,**LO)),
      (37,k_(-40,12,(-60,66),op(-130,60),(-20,72),y=-.28,z=.16,hp=10,hy=16,**LO)),(44,k_(-46,17,(-72,74),op(-150,36),(-34,80),y=-.3,z=.24,hp=8,hy=20,**LO)),(49.5,k_(-20,2,(-30,52),op(-40,88),(20,50),y=-.3,z=-.1,hp=2,hy=6)),
      (53,k_(8,-20,(-8,-2),op(-2,-8),(22,-4),sf=.4,lsf=.3,y=-.5,z=-.5,hp=4,hy=-4,**HI)),(57,k_(16,-24,(4,-18),op(6,-26),(16,-24),sf=.3,lsf=.3,y=-.6,z=-.56,hp=14,hy=-6,**HI)),(70,k_(15,-22,(3,-16),op(5,-22),(16,-22),sf=.2,lsf=.2,y=-.56,z=-.5,hp=12,hy=-6,**HI)),
      (77,k_(8,-16,(0,-30),op(0,-20),(30,-40),y=-.55,z=-.3,hp=6,**HI)),(82,k_(0,-6,(-4,-4),op(0,16),(40,-40),y=-.4,z=-.1,hp=4)),(89,k_(-8,-2,(-18,8),(0,-10),(46,-42),y=-.34,hp=4,**FT)),(97,k_(-12,-4,(-34,-6),(-14,50),(50,-44),y=-.36,**FT)),home(110)],120,53,48,57,72,None,3,
      slide=[(F0,0),(F0+3,2.35),(F2-1,2.35),(F2+3,0)],jolt=[(54,3.8)],edge=False,wh=(38,68,2.8,2.2),free=flip_,two_=(F1-5,F1+3,74,80,1.35))
    # right click 4, the vault: plants it in the floor, hand on the pommel like a cane, swings the whole body up on it and puts both feet through them
    PX=np.array([1.35,-.15,-1.55]); DN_=-rx(rad(0)); P0,P1=20,66; V0,V1=30,60
    POLE=rx(rad(180-7)); GP=PX-POLE[:,1]*0
    def plant(fr):
        for i in range(P0,P1+1): fr[i]['Handle']=(POLE@ry(rad(0)),GP.copy())
        for i in range(P0-6,P0): # the last of the stab: from the hand's own path onto the spot
            R,t=fr[i]['Handle']; w=sm((i-P0+6)/6); E=POLE@R.T; an=math.acos(np.clip((np.trace(E)-1)/2,-1,1)); ax=unit(np.array([E[2,1]-E[1,2],E[0,2]-E[2,0],E[1,0]-E[0,1]])+1e-9); fr[i]['Handle']=(axang(ax,an*w)@R,t*(1-w)+GP*w)
        for i in range(P1+1,P1+9):
            R,t=fr[i]['Handle']; w=1-sm((i-P1)/8); E=POLE@R.T; an=math.acos(np.clip((np.trace(E)-1)/2,-1,1)); ax=unit(np.array([E[2,1]-E[1,2],E[0,2]-E[2,0],E[1,0]-E[0,1]])+1e-9); fr[i]['Handle']=(axang(ax,an*w)@R,t*(1-w)+GP*w)
        return reach(fr,'Right',lambda i:fr[i]['Handle'][1],lambda i:1. if P0-6<=i<=P1+8 else 0.)
    SQ={'rx':1.05,'rz':.3,'rt':-24,'lx':-.8,'lz':-.5,'lt':8}
    def bd(f,yaw,p,y,z,A,L,rz,ry,**k): return (f,k_(yaw,p,A,(0,-83),L,y=y,z=z,rx=.45,lx=-.45,rz=rz,lz=rz+.12,ry=ry,ly=ry-.12,rt=0,lt=0,**k))
    mk2('ShortH4',[(7,k_(-22,4,(-30,40),(-20,60),(50,-30),y=-.2,hp=4,**FT)),(13,k_(-20,8,(-20,74),(0,-60),(54,-14),y=-.1,z=.06,hp=-4,**FT)),(16,k_(-16,4,(-14,50),(0,-80),(52,-16),y=-.14,z=0,hp=-6,**SQ)),(20,k_(-6,-18,(-8,-34),(0,-83),(60,-20),y=-.55,z=-.2,hp=-6,**SQ)),(25,k_(-6,-22,(-4,-50),(0,-83),(70,-40),y=-.95,z=-.3,hp=6,hy=0,rx=.9,rz=.1,rt=-16,lx=-.7,lz=-.4,lt=6)),
      (31,k_(-6,-4,(0,-70),(0,-83),(80,-10),y=.15,z=-.62,hp=4,rx=.7,rz=.1,rt=-10,lx=-.6,lz=0,lt=6)),bd(36,-4,30,.85,-.82,(0,-80),(96,10),-1.6,1.4),bd(41,-2,58,1.15,-.86,(0,-84),(104,16),-3.4,2.3,hp=-14),bd(44,-2,66,1.2,-.9,(0,-84),(108,14),-4.2,2.9,hp=-20),bd(50,-2,64,1.18,-.92,(0,-84),(108,10),-4.2,2.8,hp=-20),
      bd(56,-4,30,.7,-.8,(0,-80),(96,-6),-2.0,.9,hp=-6),(61,k_(-6,2,(0,-70),(0,-83),(84,-20),y=0,z=-.6,hp=0,ry=0,ly=0,rx=.7,rz=-1.2,rt=-10,lx=-.7,lz=-.9,lt=6)),(66,k_(-10,-16,(-6,-56),(0,-83),(72,-34),y=-.75,z=-.5,hp=4,rx=.95,rz=-.1,rt=-16,lx=-.8,lz=-.9,lt=6)),
      (76,k_(-18,-8,(-46,-20),(-20,10),(56,-42),y=-.5,z=-.2,hp=0,**FT)),home(90)],100,45,40,49,78,None,2,jolt=[(45,3.4)],edge=False,free=plant)
def rest():
    g_=lambda yaw,p,a,b,L,**k:k_(yaw,p,a,b,L,**{**FT,**k})
    mk('Draw_Short',[(10,g_(-34,4,(-128,-30),(-150,-60),(40,-40),y=-.2)),(18,g_(-30,2,(-60,30),(-40,110),(34,-20),y=-.12)),(28,g_(-16,-6,(-30,-30),(0,10),(30,-18),y=-.44))],46,16,12,26,38,edge=False); CL['Draw_Short']['attrs']={'SwapTime':14/60}
    # idles: one loose turn of the wrist each way; the blade up for a look
    Wd=lambda t:(-16,t) # a wheel beside the body: straight up, out front, down, behind
    mk('ShortTwirl',[(12,g_(-24,-2,(-84,-2),Wd(88),(50,-48),y=-.12))]+[(12+6.5*i,{'blade':Wd(88-90*i)}) for i in range(1,8)]+[(58,g_(-26,-3,(-86,-2),Wd(-542),(48,-46),y=-.16)),(70,g_(-18,-6,(-64,-34),(-34,-664),(52,-50),y=-.36))],94,30,20,40,80,edge=False); CL['ShortTwirl']['attrs']={}
    mk('ShortLook',[(20,g_(-10,2,(4,-6),(16,82),(40,-52),y=-.1,hy=4,hp=-2)),(44,g_(-8,3,(2,-4),(40,74),(44,-56),y=-.14,hy=8,hp=2)),(66,g_(-8,2,(4,-5),(-14,80),(42,-54),y=-.1,hy=-4,hp=0)),(84,g_(-22,-6,(-36,-36),(-20,6),(30,-24),y=-.42))],106,50,30,60,100,edge=False); CL['ShortLook']['attrs']={}
    for k in('Draw_Short','ShortTwirl','ShortLook'): CL[k]['pri']='Action'
    t=open('hset.py').read(); g={**globals()}; exec(t[t.index('def ride('):t.index("CL['HammerReady']")],g)
    CL['ShortReady']={'frames':[flat(g['ride'](i,150)) for i in range(151)],'attrs':{},'step':2,'loop':1,'pri':'Idle'}
    def sh(p,a,b): # carry: hand low at the side, point forward
        o={k:(I3,np.zeros(3)) for k in PN}; o['Head']=(I3,np.array([0,1.5,0])); o['Left Arm']=(I3,np.array([-1.5,0,0])); o['Right Leg']=(I3,np.array([.5,-2,0])); o['Left Leg']=(I3,np.array([-.5,-2,0]))
        R=arc(np.array([0,-1.,0]),D(a[0],a[1]+p)); piv=np.array([1.5,.5,0]); H=arc(np.array([0,1.,0]),D(*b)); o['Right Arm']=(R,piv-R[:,1]*.5); o['Handle']=(H@ry(rad(CRL)),piv-R[:,1]*1.4); return flat(o)
    CL['ShortCarry']={'frames':[sh(0,(-46,-68),(-20,6))]*2,'step':60}
    CL['ShortRunCarry']={'frames':[sh(5*math.sin(2*math.pi*i/16),(-70,-58),(-160,-30+5*math.sin(2*math.pi*i/16-.7))) for i in range(17)],'step':3}
    for k in('ShortCarry','ShortRunCarry'): CL[k].update(attrs={},loop=1,pri='Action',only='Right Arm,Handle')
    for c in CL.values(): c.update(weapon='Short'); c.setdefault('bspin',[0]); c.setdefault('fly',[0])
CRL=0
if __name__=='__main__':
    lights(); heavies(); rest(); json.dump({'clips':CL,'weapons':{'Short':parts}},open(os.environ.get('OUT','hset.json'),'w'))
    for n,c in CL.items():
        F_=np.array(c['frames']).reshape(len(c['frames']),8,12); N=len(F_)-1; m=[]
        for p in range(1,8): q=[math.degrees(math.acos(np.clip((np.trace(F_[i,p,3:].reshape(3,3).T@F_[i+1,p,3:].reshape(3,3))-1)/2,-1,1))) for i in range(N)]; m.append('%s%.0f@%d'%(PN[p].replace('Right ','r').replace('Left ','l')[:5],max(q),np.argmax(q)))
        l=lint({**c,'attrs':{'CancelTime':N/60}}); print(f'{n:13}',{k:'%.2f@%d'%v for k,v in l.items() if v[0]>.1},' '.join(m))
    names=[k for k in CL if 'only' not in CL[k]]; S=190
    for v in sys.argv[1:]:
        W=Image.new('RGB',(10*S,len(names)*S))
        for r,n in enumerate(names):
            c=CL[n]; nn=len(c['frames'])-1; h=-1
            if 'HitTime' in c['attrs']: h=round(c['attrs']['HitTime']*60); cc=round(c['attrs']['CancelTime']*60); fs=[0,h//3,round(h*.6),h-4,h-2,h,h+2,h+5,cc,(cc+nn)//2]
            else: fs=np.linspace(0,nn,10).round().astype(int)
            for k,i in enumerate(fs): im=h2eng.shot(c['frames'][i],v,S,18,v!='front'); ImageDraw.Draw(im).text((3,2),f'{n} f{i}'+(' HIT' if i==h else ''),fill=(220,0,0)); W.paste(im,(k*S,r*S))
        W.save(f'h3_{v}.png')
