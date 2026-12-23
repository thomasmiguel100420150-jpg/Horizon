# the greataxe's movement set: walk, run, jump, running leap, fall, landings, one flip, the skid out of a run. unarmed.py's channels for the body; the axe is keyed as a direction (azimuth, elevation, root space) and drags behind its keys
import sys,os,json; V_=sys.argv[1:]; sys.argv=sys.argv[:1]
_s=open('unarmed.py',encoding='utf8').read(); exec(compile(_s[:_s.index("if __name__=='__main__' and")],'unarmed','exec'))
D_=json.load(open('hset.json' if os.path.exists('hset.json') else 'greataxe_set.json')); PARTS=D_['weapons']['Hammer']
R0_=np.array(D_['clips']['HammerReady']['frames'][0]).reshape(8,12); RF={k:(R0_[i,3:].reshape(3,3),R0_[i,:3]) for i,k in enumerate(PN)} # the stance every standing clip starts / ends on
LA=8 # frames the feet stay down before a jump
G_H,J_H=150.,44.; AIR=round(2*J_H/G_H*60); E_=LA+AIR
az_el=lambda v:(math.degrees(math.atan2(-v[0],-v[2])),math.degrees(math.asin(np.clip(v[1],-1,1))))
def stance():
    o=dict(B0); T,t=RF['Torso']; a=uneul(T); o.update(yaw=a[1],lean=-a[0],roll=-a[2],rf=1,lf=1); T=ry(rad(o['yaw']))@rx(rad(-o['lean']))@rz(rad(-o['roll'])); c=t-T@np.array([0,1,0])+np.array([0,1,0]); o.update(x=c[0],y=c[1],z=c[2])
    h=uneul(RF['Head'][0]); o.update(hp=h[0],hy=h[1],hr=-h[2])
    for n,S,s in(('r','Right ',1),('l','Left ',-1)):
        R=T.T@RF[S+'Arm'][0]; o[n+'p']=math.degrees(math.asin(np.clip(R[2,1],-1,1))); o[n+'o']=s*math.degrees(math.atan2(-R[0,1],R[1,1])); o[n+'w']=math.degrees(math.atan2(-R[2,0],R[2,2]))
        R,c=RF[S+'Leg']; f=c-R[:,1]; o.update({n+'x':f[0],n+'z':f[2],n+'y':max(0,f[1]+3),n+'t':-s*math.degrees(math.atan2(-R[2,0],R[0,0]))})
    return o
RDY=stance(); RB=az_el(RF['Handle'][0][:,1]); GR=-.65 # the hand sits at the bottom of the shaft (user), like greataxe.py's GRIP
def spring(d,w,z=.7,loop=False): # the head is heavy: it follows where the hand wants it a beat late and overshoots a little. w = stiffness (1/s)
    n=len(d); reps=4 if loop else 1; x=d[0].copy(); v=np.zeros(3); o=[]
    for r in range(reps):
        o=[]
        for i in range(n if not loop else n-1):
            for _ in range(4): a=w*w*(d[i]-x)-2*z*w*v; v=v+a/240; x=x+v/240
            o.append(unit(x))
    if loop: o.append(o[0])
    return np.array(o)
HAFT=np.array([[x,y,z] for y in np.arange(-1.1,4.2,.15) for x,z in((0,0),(.2,0),(-.2,0),(0,.2),(0,-.2))])
OPT=sorted([(a,z,e) for a in(0,5,10,15,20) for z in range(-48,49,6) for e in(-16,-8,0,6,12,18,24,32,40)],key=lambda c:math.hypot(c[0]*1.6,c[1],c[2]*1.3))
UP=HAFT[HAFT[:,1]>GR+.6]; HEAD=np.array([[a*.25,y,b*1.6] for a in(-1,1) for y in(3.1,3.85,4.6) for b in(-1,-.5,0,.5,1)]+[[0,5.2,0]])
def clear(fr,loop,floor): # (the same for a shaft folded back over the forearm, across the left arm, or a head under the floor)
    # where the butt of the haft would pass through the body: the smallest turn of the haft (and a little of the arm, outward) that goes round it, eased in and out
    def out(q,a,z,e):
        T,t=q['Torso']; M=T@rz(rad(a))@T.T; R,c=q['Right Arm']; p=t+T@np.array([1,.5,0]); R2=M@R; c2=p+R2@np.array([.5,-.5,0]); H=q['Handle'][0]; y=H[:,1]; b=ry(rad(z))@y; h=np.array([-b[2],0,b[0]]); h=h/max(np.linalg.norm(h),.35); b=unit(b*math.cos(rad(e))+np.cross(h,b)*math.sin(rad(e))); H=arc(y,b)@H; return (R2,c2),(H,c2-R2[:,1]*.9-H[:,1]*GR)
    def hit(q,o):
        (R,c),(H,h)=out(q,*o); W=h+HAFT@H.T; m=max(depth(W,q[k][0],q[k][1],BOX[k]) for k in('Torso','Head','Left Leg','Right Leg','Left Arm')); X=h+HEAD@H.T; m=max(m,depth(h+UP@H.T,R,c,BOX['Right Arm']),max(depth(X,q[k][0],q[k][1],BOX[k]) for k in('Torso','Left Leg','Right Leg'))); return max(m,-3.0-X[:,1].min()) if floor else m
    need=[]; last=(0,0,0)
    for q in fr:
        if hit(q,(0,0,0))<.05: need.append((0,0,0)); continue
        c=[o for o in OPT if hit(q,o)<.03]; last=min(c,key=lambda o:math.hypot(o[0]*1.6,o[1],o[2]*1.3)+.5*math.hypot(o[0]-last[0],o[1]-last[1],o[2]-last[2])) if c else last; need.append(last)
    n=len(need); v=np.array(need,float)
    if not v.any(): return fr
    if loop: v=np.r_[v[:-1],v[:-1],v]
    v=maxsmooth(v,2.5,3)
    if loop: v=v[n-1:2*n-1]; v[-1]=v[0]
    for q,a in zip(fr,v): q['Right Arm'],q['Handle']=out(q,*a)
    return fr
def axe_on(fr,keys,marks=0,end=True,w=0,loop=False,start=None,to=None,floor=True):
    '''fr: posed parts; keys [(frame,(az,el))]; marks = degrees the blade is tilted up from the stance's roll. The haft goes through the right hand, rolls as little as it can'''
    n=len(fr)-1; F=np.arange(n+1.); K=[(f,D(*a)) for f,a in keys]
    if loop: K=[(f+j*n,v) for j in(-1,0,1) for f,v in K if f<n]
    d=unit(interp(K,F,False))
    if w:
        s=spring(d,w,loop=loop)
        if end: u=sm((F-(n-16))/16)[:,None]; s=unit(s*(1-u)+d*u)
        d=s
    H0=RF['Handle'][0] if start is None else start; H0=arc(unit(H0[:,1]),d[0])@H0 # every clip carries the stance's roll on, so the axe never turns over in the hand between them
    if marks: H0=H0@ry(rad(marks))
    m=[]
    if end: m.append((n,RF['Handle'][0],'full'))
    if loop: m.append((n,H0,'full'))
    if to is not None: m.append((n,to,'full'))
    R=frames_along(d,H0,'blade',m)
    for i,q in enumerate(fr): a=q['Right Arm']; hand=a[1]-a[0][:,1]*.9; q['Handle']=(R[i],hand-R[i][:,1]*GR)
    return clear(clear(fr,loop,floor),loop,floor)
def blendq(a,b,w): # part by part towards the stance, hand kept on the haft by blending in the arm's space
    o={}
    def mixR(A,B): r=A.T@B; t=math.acos(np.clip((np.trace(r)-1)/2,-1,1)); return A if t<1e-6 else A@axang(unit(np.array([r[2,1]-r[1,2],r[0,2]-r[2,0],r[1,0]-r[0,1]])),t*w)
    for k in PN[:7]: o[k]=(mixR(a[k][0],b[k][0]),a[k][1]*(1-w)+b[k][1]*w)
    H=mixR(a['Handle'][0],b['Handle'][0]); r=o['Right Arm']; o['Handle']=(H,r[1]-r[0][:,1]*.9-H[:,1]*GR); return o
def settle(fr,m=14): n=len(fr)-1; return [blendq(q,RF,float(sm((i-(n-m))/m))) if i>n-m else q for i,q in enumerate(fr)]
def carry(fr,O,a): # put the balance point where the root flies, and turn the whole thing about it
    out=[]
    for i,(q,o) in enumerate(zip(fr,O)):
        w=sm((i-a+1)/4) if a>0 else 1.; c=comof(q); to=COM*w+c*(1-w); W=rx(rad(-o['flip'])); out.append({k:((W@R,to+W@(p-c)) if k!='HumanoidRootPart' else (R,p)) for k,(R,p) in q.items()})
    return out
TILT=float(os.environ.get('TL','35'))
JK=json.loads(os.environ.get('JK','[-165,2,-120,-10]'))
TR=(-150,-14) # the axe dragged behind on the run
ARM_T=dict(rp=-44,ro=24,rw=-18) # and the arm that drags it
REACH=dict(y=0,lean=7,rl=16,rk=.04,rs=7,ll=4,lk=.06,ls=7,rf=0,lf=0,hp=-12)
def jumps(only=False):
    S0={**RDY}; n=E_+10
    # standing: sinks deep under the load, drives up and hauls the axe after it; the head of the axe floats up last and hangs
    K=[(0,{**S0,'y':RDY['y']-.25,'lean':RDY['lean']+10}),(LA-2,dict(y=-1.0,lean=34,z=.2,yaw=-16,hp=8,rp=-16,ro=50,lp=-40,lo=20)),(LA+1,dict(rf=.6,lf=.6,y=-.3,lean=14,yaw=-12)),(LA+8,dict(y=0,lean=-4,yaw=-4,rf=0,lf=0,rl=-6,ll=-14,rs=8,ls=6,rt=12,lt=8,rp=14,ro=58,rw=-10,lp=104,lo=30,hp=10)),
       (LA+18,dict(lean=8,yaw=6,rl=46,rk=.4,ll=20,lk=.22,rp=64,ro=62,rw=0,lp=70,lo=62,hp=-4)),(LA+28,dict(lean=13,yaw=6,rl=32,rk=.24,ll=12,lk=.16,rp=66,ro=58,lp=56,lo=70,hp=-12)),(E_,{**REACH,'yaw':2,'rp':62,'ro':56,'rw':0,'lp':50,'lo':62}),(n,{**REACH,'yaw':2,'rp':58,'ro':56,'lp':46,'lo':58})]
    O=chan(K,n); fr=axe_on([pose(o) for o in O],[(0,RB),(LA-1,JK[:2]),(LA+6,JK[2:]),(LA+15,(-104,30)),(LA+25,(-112,64)),(E_,(-116,56)),(n,(-116,46))],0,end=False,w=17); put('HammerJump',carry(fr,O,LA),'Action')
    if only: return
    # off the run: one big stride up and out, the axe swings out behind and is dragged through the air
    for nm,m in(('R',lambda k:k),('L',mir)):
        arm={'rp','ro','rw','lp','lo','lw'}
        L=[(0,dict(y=-.4,lean=24,yaw=8,rl=-30,rk=.3,lf=1,lx=-.4,lz=-.3)),(LA-2,dict(y=-.85,lean=32,yaw=10,rl=4,rk=.42,lf=1,lx=-.4,lz=.55,hp=6)),(LA+2,dict(lf=.4,y=-.3)),(LA+8,dict(y=0,lean=14,yaw=10,rl=70,rk=.46,rs=5,ll=-44,lk=0,lf=0,hp=4)),(LA+19,dict(lean=18,yaw=4,rl=58,rk=.2,ll=-52,lk=.12,hp=-4)),(LA+29,dict(lean=17,yaw=-4,rl=42,rk=.06,ll=-30,lk=.32,hp=-10)),(E_,dict(lean=16,yaw=-8,rl=26,rk=.02,ll=-12,lk=.36,hp=-10)),(n,dict(lean=15,yaw=-8,rl=22,ll=-10,lk=.36,hp=-10))]
        A_=[(0,{**ARM_T,'lp':14,'lo':22}),(LA-2,dict(rp=-50,ro=26,lp=-30,lo=22)),(LA+8,dict(rp=-34,ro=48,rw=-14,lp=92,lo=26)),(LA+20,dict(rp=-12,ro=66,rw=-10,lp=78,lo=52)),(E_,dict(rp=-22,ro=54,rw=-12,lp=46,lo=58)),(n,dict(rp=-26,ro=50,lp=40,lo=56))]
        O=chan([(f,{c:v for c,v in m(k).items() if c not in arm}) for f,k in L]+A_,n); fr=axe_on([pose(o) for o in O],[(0,TR),(LA-1,(-146,-20)),(LA+7,(-140,-26)),(LA+18,(-128,14)),(LA+27,(-132,26)),(E_,(-138,18)),(n,(-140,12))],TILT,end=False,w=16); put('HammerLeap'+nm,carry(fr,O,LA),'Action')
    N=54; u=lambda i,p=0:math.sin(2*math.pi*i/N+p); O=[{**B0,**REACH,'lean':12+2*u(i),'yaw':3*u(i,1),'rp':52+6*u(i,.4),'ro':60+5*u(i,2),'lp':52-9*u(i),'lo':72-7*u(i,1.5),'rl':20+10*u(i,.6),'ll':8-12*u(i,.6),'rk':.2+.08*u(i,1.6),'lk':.2-.08*u(i,1.6)} for i in range(N+1)]
    put('HammerFall',carry(axe_on([pose(o) for o in O],[(i,(-116+5*u(i,1.2),50+7*u(i,.2))) for i in range(0,N+1,3)],0,end=False,loop=True,floor=False),O,0),'Action',loop=1)
def lands():
    ft={k:RDY[k] for k in('rx','rz','ry','rt','lx','lz','ly','lt')}; n=56
    # the legs take it, then the axe arrives: it drops past the hip, pulls the right shoulder down with it, and is hauled back into the stance
    K=[(0,{**RDY,'y':-.08,'lean':8,'yaw':2,'rp':62,'ro':56,'rw':0,'lp':50,'lo':62,'hp':-12}),(5,dict(y=-.95,lean=32,z=.2,yaw=-2,rp=36,ro=52,lp=30,lo=52,hp=-4)),(10,dict(y=-1.12,lean=40,roll=9,yaw=-14,z=.28,rp=4,ro=50,rw=-12,lp=-14,lo=48,hp=4)),(15,dict(y=-1.05,lean=38,roll=10,yaw=-18,rp=0,ro=50,lp=-22,lo=46,hp=6)),(27,dict(y=-.62,lean=20,roll=5,yaw=-14,z=.14,lp=0,lo=34,hp=2)),(42,{**RDY,'y':RDY['y']+.03,'lean':RDY['lean']-1}),(n,RDY)]
    O=chan(K,n); put('HammerLand',settle(axe_on([pose(o) for o in O],[(0,(-116,54)),(4,(-112,42)),(9,(-128,-4)),(13,(-134,-15)),(18,(-134,-10)),(30,(-124,-18)),(n,RB)],0,w=24,start=LASTH)),'Action')
    for nm,m in(('R',lambda k:k),('L',mir)):
        R=[(0,dict(y=-.12,lean=18,yaw=-8,rf=1,rx=.45,rz=-.75,ll=-12,lk=.35,hp=-8)),(6,dict(y=-.95,lean=38,yaw=-2,rx=.45,rz=.1,ll=14,lk=.5,hp=2)),(12,dict(y=-.62,lean=33,yaw=10,rf=1,rz=1.1,ll=48,lk=.42)),(18,dict(y=-.35,lean=27,yaw=13,rf=0,rz=1.6,rl=-46,rk=.1,ll=54,lk=.3))]
        A_=[(0,dict(rp=-22,ro=54,rw=-12,lp=46,lo=58)),(6,dict(rp=-30,ro=40,lp=10,lo=44)),(18,{**ARM_T,'lp':-20 if nm=='R' else 34,'lo':24})]; arm={'rp','ro','rw','lp','lo','lw'}
        O=chan([(f,{c:v for c,v in m(k).items() if c not in arm}) for f,k in R]+A_,18); put('HammerLandRun'+nm,axe_on([pose(o) for o in O],[(0,(-138,18)),(7,(-142,-16)),(11,(-146,-20)),(18,TR)],TILT,end=False,w=30),'Action')
def flip():
    # over the top of its own axe: heaved up and thrown over, its weight pulls the body round
    D1=40; n=D1+12; T_=dict(rl=100,rk=.55,rs=9,ll=100,lk=.55,ls=7,hk=1,hp=-20,lean=14,yaw=0,rp=118,ro=26,rw=0,lp=70,lo=6)
    K=[(0,dict(y=0,lean=4,rl=26,rk=.2,ll=10,lk=.12,rp=60,ro=58,lp=70,lo=52,rf=0,lf=0,hk=.2)),(7,dict(lean=-8,rp=150,ro=22,lp=140,lo=24,rl=-4,ll=-14,rk=0,lk=0,hk=1,hp=4)),(16,T_),(25,T_),(33,dict(hk=.7,rl=48,ll=38,rk=.22,lk=.2,rp=84,ro=44,lp=84,lo=48,lean=8,hp=-6)),(D1+2,{**REACH,'hk':0,'lean':8,'rp':62,'ro':56,'lp':54,'lo':62}),(n,{**REACH,'hk':0,'rp':58,'ro':56,'lp':48,'lo':60})]+[(f,{'flip':v}) for f,v in turn(2,D1,360,8,14,1.7,0)]
    O=chan(K,n); fr=[pose(o) for o in O]; put('HammerFront',carry(axe_on(fr,[(0,(-116,52)),(7,(-100,96)),(14,(-46,66)),(20,(-34,34)),(26,(-44,32)),(34,(-96,54)),(D1+2,(-114,56)),(n,(-116,48))],0,end=False,w=26,floor=False,start=LASTH,to=np.array(CL['HammerFall']['frames'][0]).reshape(8,12)[7,3:].reshape(3,3)),O,0),'Action2')
def stop():
    # the run ends but the axe does not: feet brace, it swings on past, then is hauled back
    n=62; K=[(0,{**RDY,**ARM_T,'y':-.45,'lean':22,'yaw':4,'roll':0,'lp':20,'lo':24,'rx':.7,'rz':.7,'ry':.3,'lx':-.65,'lz':-.9,'rt':4,'lt':4,'hp':0,'hy':0}),(7,dict(y=-.78,lean=2,z=.34,yaw=-10,lz=-1.35,rz=.85,ry=.1,rp=-30,ro=34,lp=44,lo=44)),(15,dict(y=-.82,lean=14,yaw=22,roll=6,z=.12,rp=26,ro=50,rw=0,lp=-20,lo=50,lz=-1.3,rx=.95,rz=.6,ry=0,rt=20,hp=2)),(22,dict(y=-.74,lean=19,yaw=27,roll=8,rp=34,ro=52,lp=-30,lo=46)),(36,dict(y=-.4,lean=8,yaw=4,roll=3,z=.06,rp=14,ro=50,rw=RDY['rw']*.6,lp=12,lo=36)),(48,{**RDY,'y':RDY['y']+.02}),(n,RDY)]
    O=chan(K,n); put('HammerStop',settle(axe_on([pose(o) for o in O],[(0,TR),(7,(-138,-17)),(12,(-106,-14)),(18,(-72,-10)),(24,(-62,-9)),(36,(-86,-17)),(48,(-104,-28)),(n,RB)],TILT,w=26)),'Action2')
def mass(c,w): return c
def gaits():
    G__=os.path.expanduser('~/.claude/skills/roblox-gait'); sys.path.insert(0,G__); av=sys.argv; sys.argv=sys.argv[:1]; import gait as g; sys.argv=av; import pinrun
    def go(base,v,per,speed):
        p=g.extract_params(g.clip(base)); p.update(v); c=g.plant(g.make(g.synth(p,per),name='x')); c,info=g.lock(c,speed); c=g.plant(c); L=c['keyframes'][-1]['t']; n=round(L*60); tr=g.A.tracks(c); nl=g.A.uses_nlerp(c); fr=[]
        for i in range(n):
            W=g.A.fk(g.RIG,{k:g.A.sample_track(t,L*i/n,nl) for k,t in tr.items()}); q={k:(np.array(W[k][3:]).reshape(3,3),np.array(W[k][:3])) for k in PN if k in W}; q['HumanoidRootPart']=(I3,np.zeros(3)); q['Handle']=q['Right Arm']; fr.append(q)
        print(base,'loop %.3f (%d frames)'%(L,n),info); return fr,n,L
    def hand(q,pit,out,tw): T,t=q['Torso']; R=T@rz(rad(out))@rx(rad(pit))@ry(rad(tw)); q['Right Arm']=(R,t+T@np.array([1,.5,0])+R@np.array([.5,-.5,0]))
    # walk: a trudge. Each step drops onto a bent leg and is pushed back up; the chest leans away from the axe, which swings late from a straight arm
    fr,n,L=go('walk',json.loads(os.environ.get('W','{}')) or dict(lean=-11,nod=3,twist=13,roll=4.5,drop=-.36,bob=.2,head=7,head_nod=2.5,head_roll=3,arm=30,arm_fwd=6,arm_yaw=12,arm_out=16,arm_flare=3,arm_snap=0,leg=35,leg_fwd=6,leg_out=3,lift=.3,leg_y=.22,arm_y=0,arm_z=0),1.12,6.4); s=lambda i,p,h=1:math.sin(2*math.pi*(h*i/n-p))
    for i,q in enumerate(fr):
        T,t=q['Torso']; hip=t-T[:,1]; W=rz(rad(3.)); q['Torso']=(W@T,hip+W@(t-hip)); q['Head']=(q['Head'][0],q['Torso'][1]+q['Torso'][0][:,1]+q['Head'][0][:,1]*.5); seat(q); hand(q,-20+8*s(i,.36),30+2.5*s(i,.2,2),-16)
    fr=axe_on(fr+[{**fr[0]}],[(i,(-140+8*s(i,.48),-24+3*s(i,.3,2))) for i in range(0,n+1,2)],0,end=False,loop=True); fr[-1]=fr[0]; put('HammerWalk',fr,'Movement',loop=1,attrs={'Foot':round(6.4*L/(n/60),3)})
    # run: the studied run under a load: lower, longer on the floor, the axe dragged behind and bouncing a beat after each step
    fr,n,L=go('run',json.loads(os.environ.get('R','{}')) or dict(lean=-22,nod=4,twist=17,roll=8,drop=-.6,bob=.14,head=16,head_nod=4,head_roll=0,arm=58,arm_fwd=10,arm_yaw=26,arm_out=22,arm_flare=6,arm_snap=4,arm_slide=0,arm_y=0,arm_z=0,leg=74,leg_fwd=-6,leg_out=-1,leg_flare=3,lift=.6,leg_y=.4,slide=.6,leg_z=-.25),.74,17)
    F,inf=pinrun.pin(np.array([[np.r_[q[k][1],np.ravel(q[k][0])] for k in PN] for q in fr]),0.); pinrun.feet('HammerRun',F,n/60,inf); fr=[{k:(f[i,3:].reshape(3,3),f[i,:3]) for i,k in enumerate(PN)} for f in F]; s=lambda i,p,h=1:math.sin(2*math.pi*(h*i/n-p))
    for i,q in enumerate(fr): hand(q,ARM_T['rp']+5*s(i,.1,2)+6*s(i,.4),ARM_T['ro']+3*s(i,.3,2),ARM_T['rw'])
    fr=axe_on(fr+[{**fr[0]}],[(i,(TR[0]+5*s(i,.55),TR[1]+5*s(i,.28,2))) for i in range(0,n+1,2)],TILT,end=False,loop=True); fr[-1]=fr[0]; put('HammerRun',fr,'Movement',loop=1,attrs={'Foot':float(os.environ.get('RF','12.5'))})
hb=np.array([[a*.25,y,b*1.6] for a in(-1,0,1) for y in(3.1,3.5,3.85,4.2,4.6) for b in(-1,-.7,-.35,0,.35,.7,1)]+[[0,y,0] for y in np.arange(-1.1,5,.2)])
def report():
    check(); CL['(stance)']=dict(frames=[flat(RF)]*3)
    for n,c in CL.items():
        F=np.array(c['frames']).reshape(-1,8,12); w=(0,0,''); low=[]; tw=[]
        for i,f in enumerate(F):
            H=f[7,3:].reshape(3,3); W=f[7,:3]+hb@H.T; low.append(W[:,1].min())
            for p in(1,2,4,5,6): w=max(w,(round(depth(W,f[p,3:].reshape(3,3),f[p,:3],BOX[PN[p]]),2),i,PN[p]))
            if i: A=F[i-1,7,3:].reshape(3,3); tw.append(math.degrees(math.acos(np.clip((np.trace(A.T@H)-1)/2,-1,1))))
        g=max(np.linalg.norm(f[7,:3]+f[7,3:].reshape(3,3)[:,1]*GR-(f[3,:3]-f[3,3:].reshape(3,3)[:,1]*.9)) for f in F)
        print(f'{n:15}{len(F)-1:4} axe in body {w} | lowest %.2f@%d | turn %.0f@%d/frame jerk %.0f | hand off haft %.2f'%(min(low),int(np.argmin(low)),max(tw),int(np.argmax(tw)),abs(np.diff(tw)).max(),g))
def sheet(out,names,views=('side','game')):
    import h2eng; from PIL import Image,ImageDraw; h2eng.parts[:]=PARTS; S=200; W=Image.new('RGB',(12*S,len(names)*len(views)*S)); r=0
    for n in names:
        for v in views:
            F=CL[n]['frames']
            for k,i in enumerate(np.linspace(0,len(F)-1,12).round().astype(int)): im=h2eng.shot(F[i],v,S,14,True); ImageDraw.Draw(im).text((3,2),f'{n} {i}',fill=(220,0,0)); W.paste(im,(k*S,r*S))
            r+=1
    W.save(out)
if __name__=='__main__':
    CL.clear(); jumps(); LASTH=np.array(CL['HammerJump']['frames'][E_]).reshape(8,12)[7,3:].reshape(3,3); lands(); flip(); stop(); gaits(); report()
    CL.pop('(stance)')
    for c in CL.values(): c['weapon']='Hammer'
    json.dump({'clips':CL,'weapons':{'Hammer':PARTS}},open('heavymove.json','w'))
    if V_: sheet('hm1.png',['HammerWalk','HammerRun','HammerStop']); sheet('hm2.png',['HammerJump','HammerLeapR','HammerLand','HammerLandRunR','HammerFront'],('game',))
