# the unarmed movement set: idle, walk, run, jumps, flips, landings. Channels -> smooth keys -> parts; planted feet by leg_to, air poses carried on the centre of mass (the game's root does the rising).
import json,sys,os
src=open('eng.py').read(); exec(compile(src,'eng','exec')); exec(compile(open('air.py').read().split("if __name__")[0],'air','exec'))
PN=['HumanoidRootPart','Torso','Head','Right Arm','Left Arm','Right Leg','Left Leg','Handle']; I3=np.eye(3)
JG,JV=110.,42. # the set's own gravity and take-off speed (SwordSets row): 8 studs up, .76 s in the air
LA=5; AIR=round(2*JV/JG*60) # frames of crouch before the feet leave, frames in the air
# x y z = hips (studs), lean + = forward, yaw + = left, roll + = to the right; hp hy hr = head against the root's heading, hk = 1: head rides the torso
# rp lp = arm raised forward, ro lo = out to the side, rw lw = turned about itself; rk lk = leg drawn up (a bent knee), rl ll = leg forward, rs ls = leg out, rt lt = turned out
# rf lf = how much the foot is planted at (rx,rz) (lx,lz), ry ly = heel up
B0=dict(x=0,y=-.12,z=0,lean=4,yaw=0,roll=0,hp=0,hy=0,hr=0,hk=0,rp=6,ro=10,rw=0,lp=6,lo=10,lw=0,rl=0,rs=3,rk=0,rt=0,ll=0,ls=3,lk=0,lt=0,rf=0,rx=.6,rz=0,ry=0,lf=0,lx=-.6,lz=0,ly=0,flip=0,spin=0,side=0)
def pose(o,com=None):
    o={**B0,**o}
    T=ry(rad(o['yaw']))@rx(rad(-o['lean']))@rz(rad(-o['roll'])); t=np.array([o['x'],o['y'],o['z']]); hip=t+np.array([0,-1,0]); t=hip+T@np.array([0,1,0]); q={'HumanoidRootPart':(I3,np.zeros(3)),'Torso':(T,t)}
    Hw=ry(rad(o['hy']))@rx(rad(o['hp']))@rz(rad(-o['hr'])); Ht=T@Hw; k=o['hk']; E=Ht@Hw.T; a=math.acos(np.clip((np.trace(E)-1)/2,-1,1)); ax=np.array([E[2,1]-E[1,2],E[0,2]-E[2,0],E[1,0]-E[0,1]]); H=Hw if a<1e-5 else axang(unit(ax),a*k)@Hw
    q['Head']=(H,t+T@np.array([0,1,0])+H@np.array([0,.5,0]))
    for s,n in((1,'r'),(-1,'l')):
        S='Right ' if s>0 else 'Left '; R=T@rz(rad(s*o[n+'o']))@rx(rad(o[n+'p']))@ry(rad(o[n+'w'])); q[S+'Arm']=(R,t+T@np.array([s*1.,.5,0])+R@np.array([s*.5,-.5,0]))
        h=t+T@np.array([s*.5,-1,0]); L=T@rz(rad(s*o[n+'s']))@rx(rad(o[n+'l']))@ry(rad(-s*o[n+'t'])); free=(L,h-L[:,1]*(1-o[n+'k']))
        w=o[n+'f']
        if w>0:
            foot=np.array([o[n+'x'],-3+o[n+'y'],o[n+'z']]); p=dict(q); p[S+'Leg']=(ry(rad(-s*o[n+'t'])),free[1]); leg_to(p,S+'Leg',foot); G_=p[S+'Leg']
            if w<1:
                E=G_[0]@L.T; a=math.acos(np.clip((np.trace(E)-1)/2,-1,1)); ax=np.array([E[2,1]-E[1,2],E[0,2]-E[2,0],E[1,0]-E[0,1]]); R_=L if a<1e-5 else axang(unit(ax),a*w)@L; free=(R_,free[1]*(1-w)+G_[1]*w)
            else: free=G_
        q[S+'Leg']=free
    if com is not None: # turn the whole body about its balance point and put that point where the root carries it
        c=comof(q); W=rx(rad(-o['flip']))@rz(rad(-o['side']))@ry(rad(o['spin'])); q={k:((W@R,com+W@(p-c)) if k!='HumanoidRootPart' else (R,p)) for k,(R,p) in q.items()}
    a=q['Right Arm']; q['Handle']=(a[0],a[1]-a[0][:,1]*.9); return q
def chan(keys,n,loop=False): # keys [(frame,{channel:value})]: every channel eased through the keys that name it
    F=np.arange(n+1.); out=[dict(B0) for _ in range(n+1)]
    for c in B0:
        K=[(f,k[c]) for f,k in keys if c in k]
        if not K: continue
        if loop: K=[(f+j*n,v) for j in(-1,0,1) for f,v in K if f<n]; v=interp(K,F,False)[:,0] if len(K)>3 else np.full(n+1,K[0][1])
        else: v=interp(K,F)[:,0]
        for i in range(n+1): out[i][c]=float(v[i])
    return out
def mir(k): # left for right
    m={}
    for c,v in k.items():
        if c in('x','yaw','roll','hy','hr','spin','side'): m[c]=-v
        elif c!='lo' and c!='ro' and len(c)==2 and c[0] in 'rl' and c not in('rp',): m[('l' if c[0]=='r' else 'r')+c[1]]=-v if c[1] in 'xw' else v
        elif c=='rp': m['lp']=v
        elif c in('lo','ro'): m['r'+'o' if c=='lo' else 'lo']=v
        else: m[c]=v
    return m
CL={}
def put(n,fr,pri,**k): CL[n]=dict(frames=[flat(q) for q in fr],attrs=k.pop('attrs',{}),bspin=[0],pri=pri,weapon='None',**k)
ST=pose({**B0,'rf':1,'lf':1}); COM=comof(ST) # standing balance point: what the root carries
# ---------------------------------------------------------------- stance: upright, facing forward, feet under the shoulders, one half a step back (user: "should always be mostly upright w normal angling")
RD_=dict(x=0,y=-.07,z=0,lean=2,yaw=-5,roll=0,hp=0,hy=0,rp=3,ro=8,rw=-4,lp=7,lo=8,lw=4,rf=1,rx=.62,rz=.26,ry=.0,rt=10,lf=1,lx=-.58,lz=-.2,ly=0,lt=5)
def rdch(i,n=240):
    u=2*math.pi*i/n; s=math.sin; c=math.cos; br=s(2*u); sh=s(u); o=dict(RD_) # two breaths to one shift of weight; every part answers a beat later than the one under it
    o['y']+=.035*br-.03*sh*sh; o['x']+=.08*sh; o['z']+=.03*s(u-.6); o['lean']+=1.*s(2*u-.5); o['yaw']+=1.6*s(u-.7); o['roll']+=.8*sh; o['hy']+=3*s(u-1.6); o['hp']+=1.2*s(2*u-1.2)
    o['rp']+=3.6*s(2*u-.9)+2*s(u-1); o['lp']+=3.6*s(2*u-1.2)-2*s(u-1); o['ro']+=2.6*s(2*u-.6); o['lo']+=2.6*s(2*u-.8); o['rw']+=4*s(u-1.4); o['lw']+=4*s(u-1.6); return o
RD=rdch(0) # every clip that ends standing ends on the loop's first frame
def stand(keys,n): return [pose(o) for o in chan([(0,RD)]+keys+[(n,RD)],n)]
def rest():
    put('FreeReady',[pose(rdch(i)) for i in range(241)],'Idle',loop=1)
    # shakes the arms loose, rolls the neck, settles
    put('FreeLoosen',stand([(14,dict(y=-.2,lean=1,yaw=-6,hp=10,hy=0,hr=0,rp=-12,ro=20,lp=-10,lo=20)),(26,dict(hp=-12,hr=16,hy=14,rp=10,ro=26,lp=12,lo=24,roll=2)),(38,dict(hp=-16,hr=0,hy=0,y=-.26)),(50,dict(hp=-10,hr=-16,hy=-16,roll=-2,rp=8,lp=8)),(62,dict(hp=6,hr=0,hy=-4,y=-.12,lean=-3,yaw=4,rp=-24,ro=30,lp=-24,lo=30,roll=0)),(76,dict(y=-.2,lean=6,yaw=-5,rp=20,ro=14,lp=20,lo=14,hp=-3,hy=0)),(88,dict(y=-.09,lean=3,yaw=-5,rp=4,lp=7,hp=0))],108),'Action')
    # light feet: three quick hops, changing the lead foot and back
    K=[]; n=14
    A_=dict(rx=.62,rz=.26,rt=10,lx=-.58,lz=-.2,lt=5,yaw=-5); B_=dict(rx=.58,rz=-.2,rt=5,lx=-.62,lz=.26,lt=10,yaw=5)
    for j,(p,q) in enumerate([(A_,B_),(B_,A_),(A_,A_)]):
        f=10+j*(n+6); dn=dict(y=-.36,lean=6,hp=-2); K+=[(f,{**dn,**p,'rp':2,'lp':8,'ro':18,'lo':18,'ry':0,'ly':0}),(f+4,dict(y=-.02,lean=3,ry=.12,ly=.12)),(f+8,{**{k:(p[k]+q[k])/2 for k in p},'y':.22,'ry':.5,'ly':.42,'rp':24,'lp':26,'ro':22,'lo':22}),(f+12,{**q,'y':-.1,'ry':.0,'ly':.0,'lean':4})]
    K.append((70,{**A_,'y':-.36,'lean':6,'rp':8,'lp':11,'ry':0,'ly':0})); put('FreeHop',stand(K+[(84,dict(y=-.09,lean=3,rp=4,lp=8))],100),'Action')
    # putting the weapon away: the hand sweeps down past the hip and opens
    put('Draw_Free',stand([(9,dict(y=-.12,yaw=6,lean=2,rp=58,ro=12,lp=-8,lo=16,hy=-4)),(17,dict(y=-.24,yaw=-18,lean=6,rp=-30,ro=20,lp=26,lo=12,hy=-5,hp=-4)),(27,dict(y=-.1,yaw=-6,lean=3,rp=2,ro=13,lp=10,hy=0,hp=0))],42),'Action',attrs={'SwapTime':14/60})
    s=pose({**B0,'rp':4,'ro':14,'lp':4,'lo':14}); put('FreeCarry',[s,s],'Idle',loop=1,step=60,only='Right Arm,Handle'); put('FreeRunCarry',[s,s],'Action',loop=1,step=60,only='Handle')
# ---------------------------------------------------------------- jumps. Frame 0-LA on the floor (feet planted), then the root flies: the balance point stays with it
def air(keys,n,a,b=None): # a = last frame with the feet planted
    out=[]; 
    for i,o in enumerate(chan(keys,n)):
        w=sm((i-a+1)/3) if a>0 else 1.
        q=pose(o); c=comof(q) if w<1 else None
        out.append(pose(o,COM*w+c*(1-w) if c is not None else COM))
    return out
REACH=dict(y=0,lean=5,rl=12,rk=.04,rs=5,ll=6,lk=.04,ls=5,rf=0,lf=0,hp=-12) # looking at the floor, toes searching for it
E_=LA+AIR # the frame the feet touch again
def jumps():
    cr=dict(y=-.7,lean=25,z=.15,rp=-52,ro=12,lp=-52,lo=12,hp=6,rf=1,lf=1,rx=.55,rz=.1,lx=-.55,lz=-.1) # both arms back, hips down
    up=dict(y=.05,lean=-3,z=0,rp=128,ro=14,lp=134,lo=14,hp=12,rl=-8,ll=-14,rk=0,lk=0,rf=0,lf=0)
    put('FreeJump',air([(0,dict(y=-.45,lean=14,rp=-10,lp=-10,rf=1,lf=1,rx=.55,rz=.1,lx=-.55,lz=-.1)),(LA-1,cr),(LA+1,dict(rf=.6,lf=.6,lean=14)),(LA+8,up),(LA+20,dict(lean=9,rp=92,ro=46,lp=96,lo=46,rl=48,rk=.42,ll=18,lk=.2,hp=-2,rs=4,ls=5)),(LA+33,dict(lean=12,rp=62,ro=66,lp=64,lo=66,rl=34,rk=.3,ll=20,lk=.18,hp=-12)),(E_,{**REACH,'rp':52,'ro':52,'lp':54,'lo':52}),(E_+10,{**REACH,'rp':48,'ro':48,'lp':50,'lo':48})],E_+10,LA),'Action')
    # running leap: drives off the left foot, right knee up, a long split over the top, then scissors to land on the lead foot
    L=[(0,dict(y=-.3,lean=16,yaw=8,rl=-30,rk=.3,lf=1,lx=-.35,lz=-.3,rp=20,lp=10,ro=14,lo=14)),(LA-1,dict(y=-.55,lean=20,yaw=12,rl=10,rk=.45,lf=1,lx=-.35,lz=.35,rp=30,ro=14,lp=-46,lo=14,hp=4)),(LA+2,dict(lf=.35)),(LA+7,dict(y=0,lean=7,yaw=16,rl=84,rk=.5,rs=4,ll=-38,lk=0,lf=0,rp=-44,ro=22,lp=96,lo=12,hp=6)),(LA+21,dict(lean=13,yaw=8,rl=66,rk=.12,ll=-56,lk=.1,rp=-20,ro=52,lp=74,lo=42,hp=-2)),(LA+34,dict(lean=14,yaw=-4,rl=46,rk=.05,ll=-30,lk=.3,rp=22,ro=58,lp=34,lo=58,hp=-9)),(E_,dict(lean=12,yaw=-8,rl=26,rk=.02,ll=-12,lk=.35,rp=36,ro=40,lp=6,lo=40,hp=-10)),(E_+10,dict(lean=11,yaw=-8,rl=24,ll=-10,lk=.35,rp=36,ro=40,lp=6,lo=40,hp=-10))]
    put('FreeLeapR',air(L,E_+10,LA),'Action'); put('FreeLeapL',air([(f,mir(k)) for f,k in L],E_+10,LA),'Action')
    n=48; put('FreeFall',[pose({**B0,**REACH,'lean':10+2*math.sin(2*math.pi*i/n),'rp':58+9*math.sin(2*math.pi*i/n),'lp':58-9*math.sin(2*math.pi*i/n),'ro':62+7*math.cos(2*math.pi*i/n),'lo':62-7*math.cos(2*math.pi*i/n),'rl':20+14*math.sin(2*math.pi*i/n+.6),'ll':8-14*math.sin(2*math.pi*i/n+.6),'rk':.2+.1*math.cos(2*math.pi*i/n),'lk':.2-.1*math.cos(2*math.pi*i/n)},COM) for i in range(n+1)],'Action',loop=1)
# ---------------------------------------------------------------- landings: the feet stay where they touched, the hips go down on the speed they had and come back
def lands():
    ft=dict(rf=1,lf=1,rx=.62,lx=-.62,rz=-.12,lz=.12,rt=8,lt=8)
    put('FreeLand',[pose(o) for o in chan([(0,{**ft,'y':-.05,'lean':6,'rp':52,'ro':52,'lp':54,'lo':52,'hp':-12}),(5,dict(y=-.8,lean=30,z=.2,rp=24,ro=44,lp=26,lo=44,hp=-4)),(8,dict(y=-.86,lean=33,z=.24,rp=4,ro=34,lp=8,lo=34,hp=0)),(16,dict(y=-.5,lean=18,z=.12,rp=-6,ro=20,lp=0,lo=20,hp=2)),(27,{**{k:RD[k] for k in('yaw','rx','rz','rt','lx','lz','lt')},'y':-.2,'lean':6,'z':.05,'rp':10,'ro':16,'lp':20,'lo':14,'hp':0}),(38,RD)],38)],'Action')
    R=[(0,dict(y=-.1,lean=13,yaw=-8,rf=1,rx=.4,rz=-.75,ll=-12,lk=.35,rp=36,ro=40,lp=6,lo=40,hp=-8)),(5,dict(y=-.72,lean=30,yaw=-2,rx=.4,rz=.1,ll=14,lk=.5,rp=14,ro=26,lp=20,lo=26,hp=0)),(11,dict(y=-.4,lean=24,yaw=12,rf=1,rz=1.1,ll=52,lk=.4,rp=52,ro=16,lp=-34,lo=18)),(16,dict(y=-.2,lean=20,yaw=14,rf=0,rz=1.6,rl=-46,rk=.1,ll=60,lk=.3,rp=66,lp=-50))]
    put('FreeLandRunR',[pose(o) for o in chan(R,16)],'Action'); put('FreeLandRunL',[pose(o) for o in chan([(f,mir(k)) for f,k in R],16)],'Action')
# ---------------------------------------------------------------- flips, from the air: throw the arms, tuck tight (the spin speeds up), open (it slows), spot the floor
def flips():
    D=42; n=D+12
    def spin(ch,total,a=2,b=D,lead=10,tail=14,tuck=1.9): return [(f,{ch:v}) for f,v in turn(a,b,total,lead,tail,tuck,0)]
    T_=dict(rl=112,rk=.55,rs=5,ll=112,lk=.55,ls=5,hk=1,hp=-26,lean=0,rp=64,ro=-4,lp=64,lo=-4) # knees to the chest, hands on the shins
    O_=dict(hk=.2,hp=-14,rl=10,rk=.04,ll=6,lk=.04,rs=6,ls=6,lean=6)
    start=dict(y=0,lean=2,rl=20,rk=.2,ll=8,lk=.1,rp=70,ro=40,lp=70,lo=40,hk=.3,rf=0,lf=0)
    put('FreeFront',air([(0,start),(6,dict(lean=14,rp=150,ro=12,lp=150,lo=12,rl=-6,ll=-12,rk=0,lk=0,hk=1,hp=-18)),(16,T_),(25,T_),(34,dict(hk=.7,hp=-4,rl=46,ll=40,rk=.2,lk=.2,rp=84,ro=40,lp=84,lo=40,lean=0)),(D+2,{**O_,'rp':60,'ro':58,'lp':60,'lo':58}),(n,{**O_,'rp':52,'ro':52,'lp':52,'lo':52})]+spin('flip',360),n,0),'Action2')
    put('FreeBack',air([(0,start),(8,dict(lean=-16,rp=170,ro=8,lp=170,lo=8,rl=-20,ll=-24,rk=0,lk=0,hk=1,hp=22)),(17,{**T_,'hp':-10}),(25,{**T_,'hp':6}),(34,dict(hk=.8,hp=16,rl=30,ll=26,rk=.15,lk=.15,rp=70,ro=44,lp=70,lo=44,lean=2)),(D+2,{**O_,'rp':62,'ro':56,'lp':62,'lo':56}),(n,{**O_,'rp':54,'ro':52,'lp':54,'lo':52})]+spin('flip',-360),n,0),'Action2')
    S=[(0,start),(6,dict(roll=-12,rp=120,ro=52,lp=60,lo=10,rl=-18,ll=26,rs=14,ls=8,hk=1,rk=0,lk=0)),(15,dict(roll=8,rl=-34,rs=26,ll=52,ls=18,rk=0,lk=.06,rp=54,ro=8,lp=30,lo=4,hk=1,hp=-6)),(26,dict(roll=8,rl=36,rs=28,ll=-30,ls=20,rp=44,ro=12,lp=40,lo=10,hk=1)),(35,dict(roll=2,rl=22,ll=-6,rs=12,ls=14,rp=60,ro=54,lp=50,lo=60,hk=.7)),(D+2,{**O_,'roll':0,'rp':50,'ro':64,'lp':46,'lo':66}),(n,{**O_,'rp':48,'ro':56,'lp':46,'lo':58})] # legs open like an aerial, scissoring over the top
    put('FreeSideR',air(S+spin('side',360,tuck=.6),n,0),'Action2'); put('FreeSideL',air([(f,mir(k)) for f,k in S+spin('side',360,tuck=.6)],n,0),'Action2')
    # cork: laid out backwards off one leg with one full twist; the arms wrap to start it and open to stop it
    C=[(0,start),(8,dict(lean=-12,rp=150,ro=16,lp=120,lo=40,rl=34,ll=-26,rk=.05,lk=0,hk=1,hp=18)),(15,dict(lean=-4,rp=66,ro=-30,lp=74,lo=-30,rl=10,ll=-4,rs=2,ls=2,hk=1,hp=4,rk=0)),(27,dict(rp=66,ro=-30,lp=74,lo=-30,rl=8,ll=2,hk=1)),(35,dict(rp=78,ro=48,lp=78,lo=48,rl=26,ll=18,rk=.12,lk=.12,hk=.8,hp=12)),(D+2,{**O_,'rp':60,'ro':60,'lp':60,'lo':60}),(n,{**O_,'rp':54,'ro':54,'lp':54,'lo':54})]
    put('FreeCork',air(C+spin('flip',-360,tuck=.9)+spin('spin',360,8,37,6,10,1.6),n,0),'Action2')
# ---------------------------------------------------------------- walk and run: the measured template (skill roblox-gait), feet locked to the set's speeds
WALK,RUN=10,30
SW=[float(x) for x in os.environ.get('SW','40,60').split(',')] # leg swing past this many degrees is squeezed in, never past the second
def seat(q): # the studied runs slide the legs off the hips (1.1 studs): put each leg back on its hip, pointing at the same foot, never pulled out, pushed in .6 at most (user: "legs detach a lil too much")
    T,t=q['Torso']
    for k,s in(('Right Leg',.5),('Left Leg',-.5)):
        R,c=q[k]; hip=t+T@np.array([s,-1,0]); v=c-R[:,1]-hip; a=math.degrees(math.atan2(-v[2],-v[1])); b=SW[0]+(SW[1]-SW[0])*math.tanh((abs(a)-SW[0])/(SW[1]-SW[0])) if abs(a)>SW[0] else abs(a); v=rx(rad(math.copysign(b,a)-a))@v; d=np.linalg.norm(v); e=.06; L=2-(math.log1p(math.exp(min(60,(2-d)/e)))*e); L=1.4+math.log1p(math.exp(min(60,(L-1.4)/e)))*e
        y=-v/d; f=R[:,0]; x=unit(f-y*(f@y)); q[k]=(np.stack([x,y,np.cross(x,y)],1),hip-y*(L-1))
    for k,s in(('Right Arm',1),('Left Arm',-1)): R=q[k][0]; q[k]=(R,t+T@np.array([s,.5,0])-R@np.array([-.5*s,.5,0])) # arms stay on the shoulders
    return q
def gaits():
    G_=os.path.expanduser('~/.claude/skills/roblox-gait'); sys.path.insert(0,G_); av=sys.argv; sys.argv=sys.argv[:1]; import gait as g; sys.argv=av
    def go(name,base,v,per,speed):
        p=g.extract_params(g.clip(base)); p.update(v); c=g.plant(g.make(g.synth(p,per),name=name)); c,info=g.lock(c,speed); c=g.plant(c); L=c['keyframes'][-1]['t']; n=round(L*60); tr=g.A.tracks(c); nl=g.A.uses_nlerp(c); fr=[]
        for i in range(n+1):
            W=g.A.fk(g.RIG,{k:g.A.sample_track(t,L*(i%n)/n,nl) for k,t in tr.items()}); q={k:(np.array(W[k][3:]).reshape(3,3),np.array(W[k][:3])) for k in PN if k in W}; q['HumanoidRootPart']=(I3,np.zeros(3)); a=q['Right Arm']; q['Handle']=(a[0],a[1]-a[0][:,1]*.9); fr.append(seat(q) if name!='FreeRun' else q)
        if name=='FreeRun': # the studied run as it is, limbs turning on their joints
            import pinrun; F,inf=pinrun.pin(np.array([[np.r_[q[k][1],np.ravel(q[k][0])] for k in pinrun.PN] for q in fr[:n]]),float(os.environ.get('DY','0'))); pinrun.feet(name,F,n/60,inf); fr=[{k:(f[i,3:].reshape(3,3),f[i,:3]) for i,k in enumerate(pinrun.PN)} for f in F]; fr+=fr[:1]; speed=25*(n/60)/L # between the planted foot's 21 and the 30 it runs at: a quick step, little slide
        print(name,'loop %.3f s (%d frames at 60, real %.3f)'%(n/60,n,L),info); put(name,fr,'Movement',loop=1,attrs={'Foot':round(speed*L/(n/60),3)})
    go('FreeWalk','walk',json.loads(os.environ.get('W','{}')) or dict(lean=-7,nod=2,twist=15,roll=2.2,drop=-.2,bob=.1,head=3,head_nod=2,head_roll=1.5,arm=34,arm_fwd=8,arm_yaw=14,arm_out=9,arm_flare=2,arm_snap=0,leg=33,leg_fwd=4,lift=.3,leg_y=.2,arm_y=-.06,arm_z=0),.8,WALK)
    go('FreeRun','run',json.loads(os.environ.get('R','{}')) or dict(lean=-27,nod=3,twist=19,roll=7,drop=-.3,bob=.24,head=17,head_nod=3,head_roll=0,arm=70,arm_fwd=18,arm_yaw=26,arm_out=15,arm_flare=4,arm_snap=4,arm_slide=0,arm_y=0,arm_z=0,leg=74,leg_fwd=-8,leg_out=-3,leg_flare=3,lift=.75,leg_y=.5,slide=.6,leg_z=-.25),.6,RUN)
PTS={k:np.array([[a*x,b*y,c*z] for a in(-1,1) for b in(-1,-.33,.33,1) for c in(-1,0,1)]) for k,(x,y,z) in {'Right Arm':(.5,1,.5),'Left Arm':(.5,1,.5),'Right Leg':(.5,1,.5),'Left Leg':(.5,1,.5)}.items()}
def check():
    from itertools import product
    for n,c in CL.items():
        F=np.array(c['frames']).reshape(-1,8,12); N=len(F)-1; P=F[:,:,:3]; R=F[:,:,3:].reshape(-1,8,3,3); m=[]
        if N<3: continue
        for p in range(1,7): # fastest turn, and the sharpest change of speed (a pop)
            a=np.array([math.degrees(math.acos(np.clip((np.trace(R[i,p].T@R[i+1,p])-1)/2,-1,1))) for i in range(N)]); m.append('%s%.0f/%.0f'%(PN[p].replace('Right ','r').replace('Left ','l')[:4],a.max(),abs(np.diff(a)).max()))
        feet=min(((PTS[k]@R[i,PN.index(k)].T+P[i,PN.index(k)])[:,1].min(),i) for i in range(N+1) for k in('Right Leg','Left Leg')); d=0
        for i in range(N+1):
            for k in('Right Arm','Left Arm'):
                W=PTS[k]@R[i,PN.index(k)].T+P[i,PN.index(k)]
                for b,h in((1,(.98,1,.5)),(2,(.6,.6,.6)),(5,(.5,1,.5)),(6,(.5,1,.5))): q=((W-P[i,b])@R[i,b]); x=(np.array(h)-abs(q)).min(1).max(); d=max(d,x if b!=1 else (x if x<9 else 0))
        print(f'{n:13}{N:4} feet {feet[0]:.2f}@{feet[1]} arm in body {d:.2f} |',' '.join(m),'| seam %.3f'%abs(F[0]-F[-1]).max() if c.get('loop') else '')
if __name__=='__main__' and os.environ.get('ONLYGAIT'): gaits(); check(); json.dump({'clips':CL},open(os.environ['ONLYGAIT'],'w')); sys.exit()
if __name__=='__main__':
    rest(); jumps(); lands(); flips(); gaits(); check(); json.dump({'clips':CL,'weapons':{'None':[]}},open('hset.json','w'))
