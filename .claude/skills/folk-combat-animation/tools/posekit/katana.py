# the two-handed katana: moves 101-109. py katana.py [x] -> katana.json (x = skip walk / run / jumps). Engine: polearm.py with HILT (two fists at fixed places on a short grip).
# Guard = chudan: chest square to the enemy, both fists in front of the belly, point at his throat. The shoulders roll in and forward (katanamodel.slip), that is what lets two stiff arms meet.
# Seen from the chest the blade may point from -100 (right) to about +5 (left): so on the way to the left the chest turns WITH it. K() keys the right arm in the chest's own frame.
# 1 kesa from the right shoulder | 2 swallow: up from the left hip, back down the same line | 3 thrust to the throat, both hands | 4 lets the blow slide off (hilt high, point down), comes round over the head, cuts the other diagonal
# 5 drops to one knee, flat cut through the waist | 6 overhead, hangs, one cut to the floor | H1 at the hip, stillness, one-handed flash, second cut | H2 rising cut into a back flip, chop on landing | H3 full moon, one long pass, flick
W='katanamodel'; RD="RD_=dict(x=0,y=-.36,z=0,lean=4,yaw=26,roll=0,hp=-1,hy=0,rp=2,ro=16,rw=0,lp=40,lo=2,lw=0,rf=1,rx=.45,rz=-1.05,ry=.0,rt=4,lf=1,lx=-.45,lz=1.2,ly=0,lt=32)"
exec(open('polearm.py',encoding='utf8').read())
GS=-1.15
def K(f,B=None,yaw=None,a=None,L=None,**b): # blade in the world, right arm in the chest's frame (az + = across the chest)
    return k(f,None if a is None else (yaw+a[0],a[1]),B,L,**({} if yaw is None else {'yaw':yaw}),**b)
RF=dict(rx=.42,rz=-1.5,rt=4,lx=-.4,lz=1.1,lt=30); RL=dict(rx=.42,rz=-2.0,rt=4,lx=-.4,lz=1.3,lt=34); BK=dict(rx=.45,rz=-.45,rt=8,lx=-.45,lz=1.15,lt=30); LF=dict(rx=.45,rz=1.1,rt=-30,lx=-.42,lz=-1.5,lt=-4); SQ=dict(rx=.8,rz=-.1,rt=-10,lx=-.8,lz=.2,lt=20)
import copy,pickle

RS1=dict(rx=.45,rz=-2.0,rt=4,lx=-.45,lz=1.15,lt=30); LS1=dict(rx=.45,rz=-2.0,rt=4,lx=-.4,lz=-.3,lt=30); RFt=dict(rx=.42,rz=-1.5,rt=4,lx=-.4,lz=1.1,lt=30); BKt=dict(rx=.45,rz=-.45,rt=8,lx=-.45,lz=1.15,lt=30); RLt=dict(rx=.42,rz=-2.0,rt=4,lx=-.4,lz=1.3,lt=34); LFt=dict(rx=.45,rz=1.1,rt=-30,lx=-.42,lz=-1.5,lt=-4)
ADJ={'cut':{19:dict(yaw=-52),21:dict(yaw=-46),22:dict(yaw=-30),29:dict(lx=-.5,lz=-.3,lt=12)}, # TWIST-STEPS: more chest twist in the coil, one more step through the cut

 'KatanaH1':{18:dict(yaw=80),34:dict(yaw=90),39:dict(yaw=80),47:dict(yaw=-44),55:dict(yaw=-60),63:dict(yaw=-20)},
 'KatanaH2':{8:dict(yaw=-30),16:dict(yaw=-50),19:dict(yaw=-48),22:dict(yaw=30),25:dict(yaw=50)}}
SPEEDUP={'Katana5':.76,'KatanaH1':.85,'KatanaH2':.85,'KatanaH3':.78}
def adjust(name,ks):
    rows={}
    if name in OPEN: rows.update(ADJ['cut'])
    for f,d in ADJ.get(name,{}).items(): rows[f]={**rows.get(f,{}),**d}
    out=[]
    for x in ks:
        x=dict(x); d=rows.get(x['f'])
        if d:
            if 'yaw' in d and 'A' in x:
                dy=d['yaw']-x.get('yaw',0); v=np.array(x['A'],float); az=math.degrees(math.atan2(-v[0],-v[2])); el=math.degrees(math.asin(max(-1,min(1,v[1])))); x['A']=D(az+dy,el)
            x.update(d)
        out.append(x)
    return out
def tuned(name): return [{q:(np.array(v) if isinstance(v,list) else v) for q,v in k.items()} for k in TUNED[name]['ks']]
_mk=mk; _rf=rollfix2; SS=2 # the path is solved in slow motion (SS times as many frames), then played back with its own speed curve: retime()
FLY={}; RISE={}; OPEN=('KatanaWaterH1','KatanaWindH1','KatanaMoonH1','KatanaCalmH1','KatanaSheathH1')
def rollfix2(fr,hits,n,l1=.5,l2=12,lo=45,hi=105): # the edge leads wherever the blade is fast, not only at the hits: wheels, halos, wind-ups
    return _rf(fr,sorted(hits),n,l1*SS_,l2*SS_**2,lo/SS_,hi/SS_,(10,4,7,3) if SS_==1 else (16,6,15,6))
TUNED=json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'katana_tuned.json'))) if os.path.exists(os.path.join(os.path.dirname(os.path.abspath(__file__)),'katana_tuned.json')) else {} # keys tune.py found (delete a row to go back to the hand-keyed move)
[TUNED.pop(q,None) for q in ('Katana1','Katana2','Katana3','Katana6','KatanaCalmH1','KatanaMoonH1','KatanaWindH1','KatanaWaterH1','KatanaSheathH1')]; SS_=1; CHM={('KatanaH1',44):34,('KatanaH1',76):69}; STOP={('KatanaH1',44):55} # chamber of a hit if not the last key before h-5; where a cut dies when another wind-up follows
VJ,VM=20.,9. # studs a second at the tip: passing from one move into the next, and in the hang. Never zero: he slows, he does not stop
def slow(x): return (x/.22)*np.exp(1-x/.22)
def curve(n,L,kind,Vp=0): # how far along (0..L studs) at frames 0..n of one stretch. 'wind': starts slow, stays slow, sinks into the hang | 'up': rising into the hit | 'down': dying away after it | 'rest': holds the end of the cut a moment, then goes home
    x=np.linspace(0,1,n*8+1); dt=1/480
    if kind in('up','down'): # v = lo + (V - lo) x^p: the whole stretch builds up (or runs out), not just the last two frames
        lo=VM if kind=='up' else VJ; y=x if kind=='up' else 1-x; lo=min(lo,.5*L*60/n); T=n/60; V=min(Vp,lo+(L/T-lo)*(1+(4.2 if kind=='up' else 7))); a,b=.6,14.
        for _ in range(50): m=(a+b)/2; a,b=(m,b) if (lo+(V-lo)*y**m)[:-1].sum()*dt>L else (a,m)
        v=lo+(V-lo)*y**m
    else:
        base=VJ*(1-x)**(2 if kind=='wind' else 5)+(VM*x if kind=='wind' else 0); base=base*min(1,.6*L/max(1e-6,base.mean()*n/60)); g=x**2.2*(1-x)**1.3 if kind=='rest' else x*(1-x)**1.3; v=base+g*(L-base[:-1].sum()*dt)/max(1e-6,g[:-1].sum()*dt)
    d=np.r_[0,np.cumsum((v[1:]+v[:-1])/2)][::8]; return d*L/d[-1]
def reroll(F,hits,c,cap=17): # the blade's roll about its own length, solved on the finished frames (after retime the old solution is squeezed into 1-2 frames: 150 degrees a frame, a glitch). Edge first at the hits, as little roll as possible everywhere else
    import itertools
    n=len(F)-1; R=F[:,7,3:].reshape(-1,3,3).copy(); H=F[:,7,:3]+R[:,:,1]*(TOP-.6); v=np.gradient(H,axis=0)*60; T=[R[0]] # T = carried along without any roll
    for i in range(1,n+1): T.append(arc(T[-1][:,1],R[i][:,1])@T[-1])
    T=np.array(T); e=np.zeros(n+1); sp=np.zeros(n+1)
    for i in range(n+1): Y=T[i][:,1]; u=v[i]-Y*(v[i]@Y); sp[i]=np.linalg.norm(u); e[i]=math.degrees(math.atan2(-u@T[i][:,0],-u@T[i][:,2]))
    M0=T[n].T@R[n]; end=math.degrees(math.atan2(M0[0,2],M0[0,0])); j=np.arange(n+1); win=np.max([np.clip((j-h+8)/3,0,1)*np.clip((h+5-j)/3,0,1) for h in hits],0) if hits else np.zeros(n+1); w=sm((sp-60)/80)*(.03+.97*win); w[:2]=w[-2:]=0
    I=np.eye(n+1); D1=np.diff(I,axis=0); D2=np.diff(D1,axis=0); C=np.vstack([300*I[:2],300*I[-2:]]); best=None; edges=[0]+[(x+y)//2 for x,y in zip(hits,hits[1:])]+[min(n,(hits[-1]+c)//2+3)] if hits else [0]
    base=e.copy(); p=0.
    for i in j:
        base[i]=p+(e[i]-p+180)%360-180
        if w[i]>.02: p=base[i]
    for l1 in(.02,.05,.12,.3,.8):
        P=np.linalg.inv((M:=np.vstack([np.sqrt(w)[:,None]*I,math.sqrt(l1)*D1,math.sqrt(l1*8)*D2,C])).T@M)
        for ks in itertools.product((-360,0,360),repeat=len(hits)+1):
            a=base.copy()
            for q,k in enumerate(ks[:-1]): a[edges[q]:edges[q+1]+(q==len(hits)-1)*(n+1)]+=k
            en=end+ks[-1]; b=np.concatenate([np.sqrt(w)*a,np.zeros(2*n-1),[0,0],[300*en]*2]); x=P@(M.T@b); r=abs(np.diff(x)).max(); er=max([abs(x[q]-a[q]) for h in hits for q in range(h-5,h+4) if sp[q]>60],default=0); cost=max(0,r-cap)*3+max(0,er-6)*6+r*.2+np.sqrt(np.mean(np.diff(x)**2))
            if best is None or cost<best[0]: best=(cost,x,r,er)
    for i in j: F[i,7,3:]=(T[i]@ry(rad(best[1][i]))).reshape(9)
    return F,best[2],best[3]
def finish(name,F,hits,c): # roll, then tell the next move which way the blade really lies at the cancel
    F,r,e=reroll(F,hits,c); print(f'   {name}: rolls {r:.0f} deg a frame at most, edge within {e:.0f} deg at the hits')
    if name in ST_: R=F[c,7,3:].reshape(3,3).copy(); ST_[name]['HA']=R; ST_[name]['q']={**ST_[name]['q'],'Handle':(R,F[c,7,:3].copy())}
    return F
def turned(F,p=7): # degrees the blade (or another part) turns from frame to frame, roll and all
    Y=F[:,p,3:].reshape(-1,3,3); return np.degrees(np.arccos(np.clip((np.einsum('nij,nij->n',Y[1:],Y[:-1])-1)/2,-1,1)))
PACE=dict(wind=.95,between=1.0,after=1.0,home=1.0); PACES={'KatanaH1':dict(wind=.9,between=1.0),'KatanaH3':dict(wind=1.0,between=1.05),**{f'Katana{x}1':dict(wind=1.0) for x in('','WaterH','WindH','MoonH','CalmH','SheathH')}}; AT={} # how much longer each stretch lasts than it was keyed; AT = name -> (hits, cancel, length) as played
def paced(name,n,hits,c): # keyed frame -> played frame
    p={**PACE,**PACES.get(name,{})}; K_=[0,*hits,c,n]; f=[0]; w=[p['wind'],*[p['between']]*(len(hits)-1),p['after'],p['home']]
    for a,b,q in zip(K_,K_[1:],w): f.append(round(f[-1]+(b-a)*q))
    AT[name]=(f[1:-2],f[-2],f[-1]); return lambda x:float(np.interp(x,K_,f))
def retime(name,fr,hl,n,hits,ch,stop,c): # slow-motion frames -> n+1 frames with the speed where it belongs
    F=np.array(fr); N=len(F)-1; F=F.reshape(N+1,-1,12); tip=F[:,7,:3]+F[:,7,[4,7,10]]*(TOP-.3); d=np.linalg.norm(np.diff(tip,axis=0),axis=1)+1.2*np.linalg.norm(np.diff(F[:,1,:3],axis=0),axis=1)+.8*np.linalg.norm(np.diff(F[:,5:7,:3],axis=0),axis=2).max(1)+2.2*np.radians(turned(F,1))+.9*np.maximum(np.radians(turned(F,3)),np.radians(turned(F,4)))+.002; d=np.maximum(d,np.radians(turned(F))*4) if name in OPEN else d; S=np.r_[0,np.cumsum(d)]; at=lambda f:S[int(round(f*SS))]; go=lambda f:int(round(tm(f))); tm=paced(name,n,hits,c); n2=go(n)
    A=[(0,0,'')]
    for k,h in enumerate(hits):
        A.append((max(A[-1][0]+5,go(h)-(12 if len(hits)<2 else 11)),at(ch[k]),'wind' if k==0 or stop.get(hits[k-1]) else 'down')); A.append((go(h),at(h),'up'))
        if stop.get(h): A.append((go(stop[h]),at(stop[h]),'down'))
    if A[-1][2]!='down': A.append((go(c),at(c),'down'))
    else: A.append((go(c),at(c),'wind'))
    A.append((n2,S[-1],'rest')); P=np.zeros(n2+1); V={}
    for (f0,s0,_),(f1,s1,k) in zip(A,A[1:]): k=='up' and V.update({f1:min(345.,(s1-s0)*60/1.3)})
    for (f0,s0,_),(f1,s1,k) in zip(A,A[1:]): P[f0:f1+1]=s0+curve(f1-f0,s1-s0,k,V.get(f1) if k=='up' else V.get(f0,0))
    u=np.interp(P,S,np.arange(N+1)); out=[]
    for x in u:
        a=min(int(x),N-1); w=x-a; q=F[a]*(1-w)+F[a+1]*w
        for p in range(1,q.shape[0]): R0,R1=F[a,p,3:].reshape(3,3),F[a+1,p,3:].reshape(3,3); ax,an=rotv(R1@R0.T); q[p,3:]=(axang(ax,an*w)@R0).reshape(9)
        out.append(q)
    return np.array(out),np.interp(u,np.arange(N+1),hl),[a[0] for a in A if a[2] in('wind','down') and a[0]!=go(c)]
def soft(F,hl,name,n,hits,c,air): # a flying move: the ground parts take longer, the flight only a little (he hangs)
    d=np.r_[np.full(air[0],1.4),np.full(air[1]-air[0],1.14),np.full(n-air[1],1.35)]; d=gauss(d[:,None],3)[:,0]; f=np.r_[0,np.cumsum(d)]; n2=int(round(f[-1])); f*=n2/f[-1]; u=np.interp(np.arange(n2+1),f,np.arange(n+1)); out=[]
    for x in u:
        a=min(int(x),n-1); w=x-a; q=F[a]*(1-w)+F[a+1]*w
        for p in range(1,q.shape[0]): R0,R1=F[a,p,3:].reshape(3,3),F[a+1,p,3:].reshape(3,3); ax,an=rotv(R1@R0.T); q[p,3:]=(axang(ax,an*w)@R0).reshape(9)
        out.append(q)
    AT[name]=([int(round(f[h])) for h in hits],int(round(f[c])),n2); return np.array(out),[round(float(v),3) for v in np.interp(u,np.arange(n+1),hl)]
def stamp(name): # the played times into the clip
    h,c,n=AT[name]; a=CL2[name]['attrs']; a.update(HitTime=h[0]/60,TrailOn=(h[0]-12)/60,TrailOff=(h[-1]+14)/60,CancelTime=c/60,LungeOn=(h[0]-8)/60,LungeOff=h[-1]/60)
    if len(h)>1: a['HitTimes']=','.join('%.3f'%(x/60) for x in h)
def tremble(F,*a): return F # the shiver after a cut read as a shaky blade: gone
def mk(name,ks,n,hits,c,*a,**b):
    global SS_
    if name in TUNED: ks=tuned(name); b['l2']=TUNED[name]['l2']
    ks=adjust(name,ks)
    if name in ('Katana3','Katana4','Katana5','Katana6','Katana7'): # UPRIGHT: same hips and strides as cuts 1 and 2, no deep crouch through the chain
        ks=[dict(x) for x in ks]
        for x in ks:
            if x.get('y',0)<0: x['y']*=.55
            if x.get('z',0)<0: x['z']*=.7
            if x.get('lean',0)>9: x['lean']=9+(x['lean']-9)*.3
            if x.get('rz',0)<-1.35: x['rz']=-1.35
            if x.get('lz',0)>.9: x['lz']=.9
    f_=SPEEDUP.get(name)
    if f_: # SPIN-FAST: the spin moves played back shorter
        ks=sorted(ks,key=lambda x:x['f']); p_=0; o_=[]
        for x in ks: x=dict(x); x['f']=max(p_+1,int(round(x['f']*f_))); p_=x['f']; o_.append(x)
        ks=o_; n=int(round(n*f_)); hits=[int(round(h*f_)) for h in hits]; c=int(round(c*f_))
        for q_ in('lungeon',):
            if b.get(q_) is not None: b[q_]=int(round(b[q_]*f_))
    if not(name[:7]=='KatanaH' or name[6:].isdigit() or name in OPEN): return _mk(name,ks,n,hits,c,*a,**b)
    for x in ks:
        if x.get('lean',0)>4: x['lean']*=1.25
        if x.get('z',0)<-.5: x['z']*=1.08
    LEADF=1.5
    if name!='KatanaH2': # the chest goes first, arms and blade are drawn after it
        E=[]
        for x in ks:
            if 'yaw' in x and 4<x['f']<c and 'flip' not in x: E.append(dict(f=x['f']-LEADF,yaw=x.pop('yaw'),**({'hy':x.pop('hy')} if 'hy' in x else {})))
        ks=ks+E
    if name in FLY: # gravity sets the time in the air
        _mk(name,ks,n,hits,c,*a,**b); C=CL2[name]; F,C['hl']=soft(np.array(C['frames']).reshape(n+1,-1,12),C['hl'],name,n,hits,c,b['air']); h,c2,n2=AT[name]; C['frames']=[[round(float(v),5) for v in f] for f in finish(name,tremble(F,h,[],c2),h,c2).reshape(n2+1,-1)]; stamp(name); return
    ch=[CHM.get((name,h),max([x['f'] for x in ks if x['f']<=h-5])) for h in hits]; stop={h:STOP[name,h] for h in hits if (name,h) in STOP}
    for x in ks: x['f']*=SS
    for q in('on','off','lungeon','aim'):
        if q in b and b[q] is not None: b[q]=tuple(v*SS for v in b[q]) if q=='aim' else b[q]*SS
    b.setdefault('on',8*SS); b.setdefault('off',8*SS); SS_=SS; _mk(name,ks,n*SS,[h*SS for h in hits],c*SS,*a,**b); SS_=1; C=CL2[name]
    F,hl,hang=retime(name,C['frames'],C['hl'],n,hits,ch,stop,c); h,c2,n2=AT[name]; F=finish(name,tremble(F,h,hang,c2),h,c2); C['frames']=[[round(float(v),5) for v in f] for f in F.reshape(n2+1,-1)]; C['hl']=[round(float(v),3) for v in hl]; stamp(name)
AIR_=dict(rf=0,lf=0); GND=dict(rf=1,lf=1)
def opener(m,ks,l2=6): # the first cut out of another guard: the same one-arm draw swipe as Katana1 (SWIPE-ALL)
    mk(m,copy.deepcopy(SWIPE_OPEN),42,[13],23,m[:-2],lunge=52,lungeon=6,l2=4); ST_.pop(m); CL2[m]['pri']='Action2' # no move number of its own: SlashAuthor writes it as it is
OFFH=(56,-52); WING=(104,-14) # the free left hand: by the hip, or opened out behind him like a wing while the right one cuts
SWIPE_OPEN=[K(4,(-118,30),-56,(-40,22),OFFH,hl=0,lean=4,y=-.55,z=-.05,hy=30),K(9,(-138,40),-66,(-50,28),OFFH,hl=0,lean=3,y=-.6,z=.15,hy=36),K(13,(0,8),14,(14,2),OFFH,hl=0,lean=14,y=-.75,z=-1.1,hy=-6,**RS1),K(17,(114,-18),68,(45,-18),OFFH,hl=0,lean=11,y=-.8,z=-1.15,hy=-30,**RS1),K(23,(122,-20),72,(46,-20),OFFH,hl=0,lean=10,y=-.8,z=-1.15,hy=-32,**RS1),K(36,(14,34),10,(20,-8),hl=1,lean=3,y=-.3,z=-.3)]
RS2=dict(rx=.45,rz=-1.35,rt=4,lx=-.45,lz=.9,lt=28); LS2=dict(rx=.45,rz=-1.35,rt=4,lx=-.42,lz=-.35,lt=24) # shorter strides: the hips stay up
def PL(f,th,tau,lift,yaw,arm,**b): return K(f,(th,lift+math.degrees(math.atan(math.tan(math.radians(tau))*math.sin(math.radians(-th))))),yaw,arm,OFFH,hl=0,**b)
SWIPE=[PL(4,-108,30,8,-50,(-40,22),lean=5,y=-.4,z=-.05,hy=26),PL(8,-122,30,8,-62,(-46,28),lean=3,y=-.42,z=.12,hy=32),PL(10,-60,30,8,-28,(-22,18),lean=8,y=-.46,z=-.4,hy=12,**RS2),PL(11,0,30,8,12,(12,4),lean=12,y=-.5,z=-.8,hy=-6,**RS2),PL(12,62,30,8,48,(32,-6),lean=12,y=-.52,z=-.85,hy=-18,**RS2),PL(15,122,30,8,70,(48,-12),lean=10,y=-.5,z=-.85,hy=-28,**RS2),PL(21,128,30,8,74,(50,-13),lean=9,y=-.47,z=-.85,hy=-30,**RS2),K(32,(14,34),10,(20,-8),hl=1,lean=3,y=-.3,z=-.3)]
def moves(): # dragon style: the blade never stops, one circle runs into the next
    end=K(54,(22,30),30,(22,-8),lean=3,y=-.3,z=-.25,hy=-6)
    cut=[K(19,(-176,66),-24,(22,58),lean=-7,y=-.12,z=.3,hy=16,**BK),K(21,(-176,86),-20,(28,76),lean=-8,y=-.05,z=.2,hy=8,**BK),K(22,(0,86),-8,(20,76),lean=-4,y=-.2,z=0,hy=0,**BK),K(24,(2,42),10,(18,38),lean=3,y=-.5,z=-.45,hy=0,**RL),K(26,(2,4),24,(24,-6),lean=9,y=-.85,z=-.95,hy=0,**RL),K(29,(62,-22),56,(29,-38),lean=8,y=-.8,hp=-4),K(38,(108,-28),80,(35,-34),lean=9,y=-.82,z=-.9,hy=-38,**RL),end]; globals()['CUT']=copy.deepcopy(cut) # SAYA: the sheathed opener runs into it too
    mk('Katana1',copy.deepcopy(SWIPE),38,[11],19,lunge=52,lungeon=6,l2=4) # ONE-ARM DRAW SWIPE: out of the sheath at the left hip, one flat cut to the right, fast # kesa: one slow circle past the left hip and over the back, then the cut grows out of it, through to the left hip
    for n,ks in dict(Water=[K(9,(-142,52),-20,(10,24)),K(15,(-150,44),-26,(8,30))],Wind=[K(7,(-50,14),30,(6,54)),K(14,(-124,34),-8,(6,46))],Moon=[K(8,(-176,48),-2,(28,50)),K(15,(-156,42),-18,(16,40))],Calm=[K(5,(-70,-18),-8,(-24,-34),OFFH,hl=0),K(10,(-140,4),-24,(-14,4),OFFH,hl=0),K(16,(-152,44),-22,(6,30),hl=.7)]).items():
        opener(f'Katana{n}H1',ks+cut)
    mk('Katana2',[PL(4,118,36,10,74,(44,-16),lean=10,y=-.52,z=-.8,hy=-30,**RS2),PL(8,126,36,10,80,(48,-18),lean=11,y=-.55,z=-.75,hy=-34,**RS2),PL(10,60,36,10,44,(30,-6),lean=11,y=-.52,z=-.9,hy=-12,**LS2),PL(11,0,36,10,2,(12,8),lean=10,y=-.48,z=-1.0,hy=4,**LS2),PL(12,-60,36,10,-36,(-18,22),lean=5,y=-.42,z=-1.05,hy=18,**LS2),PL(15,-118,36,10,-58,(-36,34),lean=1,y=-.36,z=-1.05,hy=28,**LS2),PL(22,-128,36,10,-62,(-38,36),lean=0,y=-.35,z=-1.05,hy=30,**LS2),K(34,(14,34),10,(20,-8),hl=1,lean=3,y=-.3,z=-.3)],38,[11],19,'Katana1',lunge=50,l2=6) # THE ANSWER: straight back up one line, ends high right
    mk('Katana3',[K(6,(-150,66),-28,(24,62),hl=1,lean=-5,y=-.15,z=-.3),K(10,(-122,56),-22,(22,52),hl=1,lean=-4,y=-.2,z=-.2),K(14,(10,2),12,(18,-4),hl=1,lean=12,y=-1.0,z=-1.1,**RS1),K(18,(104,-28),80,(40,-26),hl=1,lean=14,y=-1.0,z=-1.15,hp=6,**RS1),K(22,(106,-30),82,(40,-28),hl=1,lean=14,y=-1.0,z=-1.15,hp=6,**RS1),K(32,(110,10),40,(30,0),hl=.3,lean=3,y=-.5,z=-.6),K(42,(14,34),10,(20,-8),hl=1,lean=3,y=-.3,z=-.3)],46,[14],20,'Katana2',lunge=48,l2=6) # DIAGONAL KESA: high outside right down across the front to low left
    mk('Katana4',[K(5,(130,-4),82,(40,-10),hl=1,lean=6,y=-.7,z=-.3),K(8,(134,-4),84,(42,-10),hl=1,lean=8,y=-.8,z=-.2),K(11,(4,2),12,(16,-2),hl=1,lean=9,y=-.95,z=-1.05,**RS1),K(15,(-66,0),-24,(0,-4),hl=1,lean=7,y=-.9,z=-1.1,**RS1),K(20,(-124,-8),-42,(-10,-14),hl=1,lean=7,y=-.85,z=-1.1,hy=26,**RS1),K(30,(-14,34),4,(18,-8),hl=1,lean=3,y=-.3,z=-.3)],40,[11],17,'Katana3',lunge=44,l2=6) # TWO-HAND SWEEP: one fast flat cut from the left, step in, through to the right # coil: backs all the way round, flat cut to the right
    mk('Katana5',[K(8,(-150,24),-38,(-18,8),OFFH,hl=0,lean=9,y=-.64,z=-.4,hp=5,**SQ),K(15,(-150,24),-42,(-18,8),OFFH,hl=0,lean=10,y=-.66,z=-.4),K(21,(0,14),10,(14,6),WING,hl=0,lean=0,y=-.1,z=-.6,hp=0,ry=.2,ly=.2,spin=0),K(26,(40,26),20,(20,22),spin=60,ry=0,ly=0,lean=-8,y=0,hl=0,**GND),K(30,(-60,28),4,(12,24),spin=140,hl=0),K(34,(-84,16),-14,(0,14),spin=230,hl=0),K(40,(2,-4),20,(20,-8),WING,spin=360,hl=0,lean=4),K(44,(78,-8),46,(32,-12),hl=0,lean=4),
      K(52,(110,-8),62,(36,-10),hl=.4,lean=6,y=-.5,z=-.6,**{**RF,**GND}),K(56,(112,-8),64,(36,-8),hl=.8,lean=10,y=-1.05,z=-.7,**RF),K(64,(104,-6),62,(35,-8),hl=1,lean=8,y=-.9,z=-.7,**RF),K(78,(22,30),28,(22,-8),lean=3,y=-.3,z=-.25)],92,[21,40],46,'Katana4',lunge=20,l2=4) # the dragon rises: up out of the crouch, turning, flat cut in the air
    mk('Katana6',[K(4,(136,4),74,(40,-4),OFFH,hl=0,lean=6,y=-.8,z=-.2,hy=-34),K(10,(-4,2),4,(14,-4),OFFH,hl=0,lean=12,y=-1.0,z=-1.1,hy=6,**RS1),K(13,(-130,4),-54,(-24,-6),OFFH,hl=0,lean=8,y=-.95,z=-1.15,hy=30,**RS1),K(16,(-136,4),-58,(-26,-6),OFFH,hl=0,lean=8,y=-.95,z=-1.15,hy=34,**RS1),K(21,(4,2),12,(22,-4),OFFH,hl=0,lean=14,y=-1.05,z=-1.3,hy=-6,**LS1),K(24,(128,2),68,(40,-4),OFFH,hl=0,lean=8,y=-1.0,z=-1.35,hy=-30,**LS1),K(27,(132,4),72,(42,-4),OFFH,hl=0,lean=8,y=-1.0,z=-1.35,hy=-32,**LS1),K(31,(-4,2),4,(14,-4),OFFH,hl=0,lean=14,y=-1.05,z=-1.45,hy=6,**LS1),K(35,(-128,6),-52,(-24,-8),OFFH,hl=0,lean=8,y=-1.0,z=-1.5,hy=30,**LS1),K(42,(-110,10),-30,(-14,0),OFFH,hl=.3,lean=3,y=-.5,z=-.6),K(52,(14,34),10,(20,-8),hl=1,lean=3,y=-.3,z=-.3)],56,[10,21,31],36,'Katana5',lunge=54,l2=6) # TRIPLE CRESCENT: three wide flat cuts, one step in, one cross-in
    mk('Katana7',[K(8,(70,16),6,(0,-12),hl=0,lean=6,y=-.65,z=-.3,hy=-12),K(16,(136,-18),24,(65,-46),hl=0,lean=7,y=-.65,z=-.1,hy=-20),K(30,(141,-19),28,(65,-46),hl=0,lean=9,y=-.75,z=.0,hy=-24),K(34,(104,-4),20,(24,-26),hl=0,lean=12,y=-.85,z=-.3,hy=-14),K(38,(0,12),2,(8,6),OFFH,hl=0,lean=14,y=-.85,z=-1.4,hy=8,**RS1),K(42,(-118,36),-40,(-36,26),OFFH,hl=0,lean=6,y=-.7,z=-1.55,hy=30,**RS1),K(58,(-124,38),-42,(-38,26),OFFH,hl=0,lean=5,y=-.7,z=-1.55,hy=30,**RS1),K(74,(14,34),10,(20,-8),hl=1,lean=3,y=-.3,z=-.3)],76,[38],58,'Katana6',lunge=64,l2=6) # SHEATHE AND DRAW: the blade goes home, a held beat, one long lunging draw cut up across him
def heavies():
    mk('KatanaH1',[K(9,(84,40),44,(30,4),(50,-50),hl=.3,lean=3,y=-.3,z=.1,hy=-20,),K(18,(156,-12),64,(56,-46),(60,-62),hl=0,lean=12,y=-.85,z=.3,hy=-50,hp=4,),K(34,(160,-10),68,(58,-46),(64,-62),lean=15,y=-1.0,z=.42,hy=-56,hp=6,**{'lz':1.4}),K(39,(150,-6),60,(52,-34),(80,-50),lean=10,y=-.85,z=.1,hl=0),K(42,(84,0),44,(30,-6),(96,-40),hl=0),K(44,(-4,2),8,(0,0),(120,-24),hl=0,lean=4,y=-.8,z=-.85,hy=0,**{**RL,'rz':-2.1}),K(47,(-72,6),-24,(-28,4),(116,-20),lean=2,y=-.85,z=-1.05),K(55,(-118,14),-36,(-34,10),(112,-20),lean=2,y=-.82,z=-1.0,hl=0,hy=8,**{**RL,'rz':-2.1}),K(63,(-60,70),0,(16,50),(20,40),hl=.5,lean=-3,y=-.3,z=-.4),K(69,(-150,70),-28,(24,64),hl=1,lean=-6,y=-.1,z=-.3,hy=0,**RL),K(73,(-130,62),-24,(22,56),hp=-8,z=-.4),K(76,(10,2),12,(18,-4),lean=8,y=-.65,z=-.85,**RL),K(79,(104,-28),80,(40,-26),lean=14,y=-1.0,z=-1.0,hp=6),K(90,(106,-30),82,(40,-28),lean=14,y=-1.0,z=-.98,hp=6,**RL),K(106,(4,30),16,(22,-8),lean=3,y=-.35,z=-.25,hp=-1)],120,[44,76],92,lunge=34,lungeon=36,l2=1.5)
    a,b=24,62
    mk('KatanaH2',[K(8,(-40,-20),-2,(18,-30),lean=10,y=-.6,z=.2,**BK),K(16,(-66,-38),-18,(14,-44),lean=18,y=-1.2,z=.3,hp=8,**SQ),K(19,(-60,-38),-16,(14,-44),lean=16,y=-1.15,z=.1),K(22,(0,4),14,(24,0),lean=0,y=-.3,z=-.35,ry=.1,ly=.1,hp=4),K(25,(20,62),24,(26,34),lean=-12,y=.1,z=-.2,ry=.4,ly=.4,**GND),
      K(32,(-100,70),-34,(24,62),lean=-8,y=.05,z=0,ry=0,ly=0,**GND),K(43,(-150,72),-28,(24,66),lean=-8,y=.1,z=.1,**GND),K(54,(-146,68),-28,(24,60),lean=-6,y=.05,**GND),K(60,(-146,68),-28,(24,60),lean=-2),K(63,(-132,62),-24,(22,54),hp=-10,lean=0,y=-.3,z=0,**RF,**GND),K(66,(10,2),12,(18,-4),lean=10,y=-.9,z=-.5,**{**RF,**GND}),K(69,(104,-28),80,(40,-26),lean=15,y=-1.1,z=-.65,hp=6,**RF),K(80,(106,-30),82,(40,-28),lean=15,y=-1.08,z=-.62,hp=6,**RF),K(96,(4,30),16,(22,-8),lean=3,y=-.3,z=-.15,hp=-1)],110,[22,66],82,lunge=14,lungeon=12,l2=6)
    mk('KatanaH3',[K(10,(-60,14),-24,(-6,-6),OFFH,hl=.3,lean=3,y=-.3,z=.1,**BK),K(18,(-126,8),-42,(-18,-8),OFFH,hl=0,lean=6,y=-.7,z=.3,hy=34,**BK),K(25,(-132,8),-44,(-18,-8),OFFH,hl=0,lean=7,y=-.75,z=.35,hy=36),K(34,(0,0),12,(14,-2),WING,hl=0,lean=6,y=-.6,z=-.4,spin=0,hy=0,px=0,pz=-.3,**SQ),K(39,(50,6),30,(24,4),OFFH,hl=0,spin=90,ly=.4,y=-.3,lean=3),K(45,(44,8),30,(22,6),spin=220,ly=.5,hl=0),K(52,(6,2),20,(18,-2),WING,spin=360,ly=0,hl=0,lean=6,y=-.6),K(57,(50,8),30,(24,6),OFFH,hl=0,spin=460,ly=.4,y=-.3,lean=3),K(63,(44,8),30,(22,6),spin=586,ly=.5,hl=0),
      K(70,(2,-2),20,(18,-6),WING,spin=720,ly=0,hl=0,lean=9,y=-.95,z=-.9,**{**RL,'rz':-2.1}),K(74,(80,-10),54,(32,-12),OFFH,hl=0,lean=9,y=-1.0,z=-1.1),K(84,(112,-12),66,(36,-12),OFFH,hl=0,lean=8,y=-1.0,z=-1.1,hy=-30,**{**RL,'rz':-2.1}),K(94,(114,-10),66,(36,-10),hl=0),K(101,(150,20),40,(34,30),hl=0,y=-.6),K(107,(-140,40),4,(6,30),OFFH,hl=0,lean=0,y=-.2,z=-.5,hy=0),K(113,(-60,-24),-8,(-28,-34),OFFH,hl=0),K(121,(-40,-28),-4,(-30,-40),OFFH,hl=0,lean=1,y=-.08,z=-.4),K(130,(-10,10),8,(6,-20),hl=.4),K(138,(2,26),16,(22,-12),hl=1,z=-.1)],150,[34,52,70],90,lunge=40,lungeon=28,l2=8,on=5,off=5) # storm: two whole turns, the blade out, then the blood off it
def guard(name,ch,A,B,hl=1.,n=240,edge=(0,0,-1),look=0.,**at_): # a standing loop: body channels over the ready pose's, arm in the chest's frame, blade in the world
    s=lambda i,a,p:a*(math.sin(4*math.pi*i/240-p)+math.sin(p)); b={**rdch(0),**ch}; Q=[]; T=ry(rad(b['yaw']))@rx(rad(-b['lean']))@rz(rad(-b['roll'])); d=[]
    for q,g in(('r',1),('l',-1)): h=T@np.array([g*.5,0,0]); w=(b['x']+h[0]-b[q+'x'])**2+(b['z']+h[2]-b[q+'z'])**2; d.append(math.sqrt(4-w)+.25*math.sqrt(w)-2-h[1])
    b['y']=min(0,min(d)*.7+max(d)*.3)
    for i in range(n+1): r,r0=rdch(i),rdch(0); o={x:b[x]+r[x]-r0[x] for x in r}; o['hy']+=look*math.sin(2*math.pi*i/n)**3; Q.append(pose({x:v for x,v in o.items() if x in B0}))
    a,bl=T@vec(A),vec(B); follow(Q,[unit(a+np.array([0,s(i,.02,.9),0])) for i in range(n+1)],[unit(bl+np.array([s(i,.012,1.),s(i,.03,.6),0])) for i in range(n+1)],0.,True,hl=hl,gs=GS,edge=edge); onto(Q,Q[0])
    CL2[name]=dict(frames=[flat2(q) for q in Q],attrs=at_,bspin=[0],pri='Idle',loop=1,hl=[hl]*(n+1)); q=Q[0]; ST_[name]=dict(ch={**RDC,**{x:v for x,v in b.items() if x in RDC},'hl':hl},tl=dict(r=0.,l=0.),q=q,A=-q['Right Arm'][0][:,1],L=-q['Left Arm'][0][:,1],B=q['Handle'][0][:,1],RA=q['Right Arm'][0],RL=q['Left Arm'][0],HA=q['Handle'][0])
def flow(a,b,n,*ks,l2=6): # from one guard into another: a whole movement with circles in it, quick in the middle, soft at both ends
    global RQ,Z0,RDC,SS_
    old=RQ,Z0,RDC; X=ST_['Katana'+b]; RQ,Z0,RDC=X['q'],{q:X[q] for q in('A','B','L','RA','HA','RL')},X['ch']; name=f'Katana{a}_{b}'
    if name in TUNED: ks=tuned(name); l2=TUNED[name]['l2']
    for x in ks: x['f']*=2
    SS_=2; _mk(name,list(ks),2*n,[n],2*n-20,'Katana'+a,l2=l2); SS_=1; RQ,Z0,RDC=old; ST_.pop(name); C=CL2[name]; F=np.array(C['frames']); N=len(F)-1; F=F.reshape(N+1,-1,12); tip=F[:,7,:3]+F[:,7,[4,7,10]]*(TOP-.3)
    F=reroll(F,[],0)[0]; D=turned(F); n=max(n,math.ceil(D.sum()*1.65/12.5)); S=np.r_[0,np.cumsum(np.maximum(np.linalg.norm(np.diff(tip,axis=0),axis=1),np.radians(D)*5)+1.5*np.linalg.norm(np.diff(F[:,1:7,:3],axis=0),axis=2).max(1)+.02)]; t=np.linspace(0,1,n+1); P=S[-1]*(t-.72*np.sin(2*math.pi*t)/(2*math.pi)); u=np.interp(P,S,np.arange(N+1)); out=[]
    for x in u:
        i=min(int(x),N-1); w=x-i; q=F[i]*(1-w)+F[i+1]*w
        for p in range(1,q.shape[0]): R0,R1=F[i,p,3:].reshape(3,3),F[i+1,p,3:].reshape(3,3); ax,an=rotv(R1@R0.T); q[p,3:]=(axang(ax,an*w)@R0).reshape(9)
        out.append([round(float(v),5) for v in q.reshape(-1)])
    CL2[name]=dict(frames=out,attrs={},bspin=[0],pri='Action',hl=[round(float(v),3) for v in np.interp(u,np.arange(N+1),C['hl'])])
def flows():
    ST_['KatanaReady']=dict(ch=dict(RDC),tl=dict(r=0.,l=0.),q=RQ,**Z0); W=lambda f,az,el,**b:K(f,(az,el),0,(-34,10),OFFH,hl=0,**b) # a wheel at arm's length on the right
    wheel=lambda f:[W(f,-30,-34),W(f+5,-120,-34),W(f+10,-178,6),W(f+15,-110,44),W(f+20,-14,44)] # down, back, up, over: once round beside him
    flow('Calm','Ready',46,*wheel(8),K(34,(24,34),20,(16,0),hl=.5),K(39,(8,28),24,(20,-12),hl=1))
    flow('Calm','Water',50,*wheel(8),K(34,(60,50),6,(18,40),hl=.4),K(40,(150,60),-6,(16,34),hl=1))
    flow('Calm','Wind',50,*wheel(8),K(34,(70,30),20,(14,60),hl=.4),K(39,(170,16),34,(12,66),hl=.8),K(44,(-90,4),50,(8,62),hl=1))
    flow('Calm','Moon',52,*wheel(8),K(34,(60,34),6,(20,56),hl=.4),K(40,(120,44),6,(30,54),hl=1))
    flow('Ready','Calm',50,K(8,(-40,30),8,(0,0),hl=.5),K(14,(-110,44),-4,(-16,20),OFFH,hl=0),K(20,(176,30),-6,(-28,20),hl=0),K(26,(-120,-26),-4,(-34,-10),hl=0),K(33,(-50,-34),2,(-28,-40),hl=0))
    flow('Water','Calm',48,K(8,(-160,30),-12,(-6,20),hl=.5),K(14,(-130,-14),-10,(-28,6),OFFH,hl=0),K(21,(-60,-34),-4,(-32,-20),hl=0),K(27,(-10,-30),2,(-22,-46),hl=0))
    flow('Wind','Calm',50,K(8,(-60,0),40,(-6,50),hl=.4),K(15,(-140,10),16,(-24,30),OFFH,hl=0),K(22,(-130,-28),4,(-34,0),hl=0),K(30,(-50,-34),4,(-28,-36),hl=0))
    flow('Moon','Calm',50,K(8,(-150,40),0,(10,50),hl=.4),K(15,(-130,0),-6,(-24,24),OFFH,hl=0),K(22,(-110,-32),-4,(-34,-6),hl=0),K(30,(-46,-34),2,(-28,-36),hl=0))
    flow('Water','Ready',42,K(7,(-160,44),-6,(16,46)),K(13,(150,38),8,(28,50)),K(19,(96,24),22,(36,36)),K(25,(40,14),34,(32,8)),K(31,(8,14),28,(24,-10)))
    flow('Wind','Ready',44,K(8,(-56,0),40,(6,44),hl=.7),K(14,(-120,0),16,(-4,30),OFFH,hl=.1),K(20,(-170,34),6,(4,36),hl=.1),K(26,(60,66),16,(22,30),hl=.7),K(33,(8,26),24,(24,-4),hl=1))
    flow('Ready','Water',46,K(7,(56,-6),40,(32,-12)),K(13,(104,-8),52,(36,10)),K(19,(152,24),40,(36,42)),K(26,(-160,30),8,(24,48)),K(33,(-124,44),-8,(16,34)))
    flow('Ready','Wind',48,K(7,(-50,20),6,(8,-4)),K(13,(-110,14),-6,(4,20),hl=.6),K(19,(-176,30),6,(8,46),OFFH,hl=.2),K(26,(100,30),24,(12,66),hl=.2),K(33,(10,24),44,(10,66),hl=.7),K(39,(-14,4),54,(6,62),hl=1))
    flow('Ready','Moon',46,K(7,(60,-4),40,(34,-10)),K(13,(110,-4),50,(38,14)),K(20,(156,30),36,(38,44)),K(27,(-170,28),10,(32,54)),K(33,(-166,48),6,(32,54)))
    flow('Water','Wind',52,K(7,(-170,44),-8,(16,46),hl=.5),K(13,(110,26),6,(14,68),OFFH,hl=0),K(19,(20,18),16,(10,72),hl=0),K(25,(-70,16),24,(8,72),hl=0),K(31,(-160,18),34,(8,70),hl=0),K(37,(110,24),44,(10,66),hl=.4),K(43,(30,12),54,(8,60),hl=1))
    flow('Wind','Moon',50,K(8,(-56,-8),36,(0,40),hl=.6),K(14,(-120,-20),14,(-20,14),OFFH,hl=0),K(20,(-176,10),0,(-24,24),hl=0),K(26,(-110,46),0,(-10,40),hl=0),K(31,(-10,52),4,(10,50),hl=.2),K(36,(80,50),8,(26,54),hl=.8),K(42,(140,54),8,(32,54),hl=1))
    flow('Moon','Ready',48,K(8,(-150,24),4,(26,60),hl=.6),K(14,(-60,18),6,(12,72),OFFH,hl=0),K(20,(30,16),8,(10,74),hl=0),K(26,(120,22),10,(16,68),hl=.2),K(32,(170,56),14,(28,52),hl=.8),K(37,(60,74),20,(26,34),hl=1),K(42,(6,40),25,(22,0)))
def guards():
    guard('KatanaWater',dict(yaw=-14,hy=12,lean=2,rx=.5,rz=1.0,rt=34,lx=-.45,lz=-1.0,lt=2),(12,16),(-128,66)) # hasso: hilt by the right cheek, blade upright, left foot leads
    guard('KatanaWind',dict(yaw=58,hy=-54,lean=2,rx=.5,rz=-1.1,rt=6,lx=-.5,lz=1.3,lt=48),(6,58),(4,-16)) # kasumi: hilt at the temple, blade level, point at his eyes
    guard('KatanaMoon',dict(yaw=6,hy=-4,lean=-2,hp=2,rx=.45,rz=-.9,rt=4,lx=-.45,lz=.9,lt=26),(34,52),(172,58)) # jodan: overhead
    guard('KatanaCalm',dict(yaw=8,hy=-6,lean=0,hp=-2,rx=.5,rz=-.12,rt=10,lx=-.5,lz=.22,lt=16,lp=4,lo=7,lw=0),(-12,-62),(-14,-22),hl=0.,n=480,edge=(0,-1,0),look=26.) # off guard: one hand, point low, looks round
def pose_clip(name,ks,n,**at_): mk(name,ks,n,[n//2],n-10,edge=False); ST_.pop(name); CL2[name].update(attrs=at_,pri='Action')
def rest():
    s=lambda i,a,p:a*math.sin(2*math.pi*i/240*2-p); Q=[pose({x:v for x,v in rdch(i).items() if x in B0}) for i in range(241)]
    rel=lambda d,i:unit(d+np.array([s(i,.02,1.),s(i,.03,.6),0])-np.array([s(0,.02,1.),s(0,.03,.6),0])); follow(Q,[rel(Z0['A'],i) for i in range(241)],[rel(Z0['B'],i) for i in range(241)],0.,True,hl=1.,gs=GS); onto(Q,RQ)
    CL2['KatanaReady']=dict(frames=[flat2(q) for q in Q],attrs={},bspin=[0],pri='Idle',loop=1,hl=[1.]*241)
    pose_clip('Draw_Katana',[K(6,(80,20),40,(40,-30),(60,-60),hl=.2,lean=3,y=-.2,hy=-10),K(14,(156,-16),56,(52,-40),(70,-60),hl=0,lean=6,y=-.36,hy=-40),K(19,(150,-12),54,(52,-36),(80,-56)),K(26,(40,24),20,(20,0),(90,-40),lean=0,y=-.2,hy=-6,**SQ),K(32,(-30,44),-2,(-14,16),(80,-40),hl=0),K(40,(-6,62),8,(14,14),(30,-20),hl=.6),K(48,(2,44),14,(22,-8),hl=1)],60,SwapTime=14/60)
    pose_clip('KatanaFlick',[K(10,(0,56),14,(16,-6),(40,-40),hl=.2),K(20,(-30,66),4,(-16,10),(50,-60),lean=0,y=-.08,hl=0,hy=6,**SQ),K(32,(-60,62),-2,(-40,16),(50,-64),hy=4),K(37,(-58,30),-4,(-44,-10)),K(41,(-52,-32),-6,(-46,-38),(50,-66),lean=2,hp=-3),K(60,(-50,-34),-6,(-46,-40),(50,-66),hl=0,hp=-6),K(66,(-48,8),-2,(-32,-22),hl=0),K(74,(-18,48),4,(2,4),(40,-50),hl=.1,hy=0,hp=-1),K(86,(2,36),14,(20,-14),hl=1)],98)
    pose_clip('KatanaRest',[K(18,(8,-14),16,(24,-40),lean=1,y=-.08,hy=0),K(34,(8,-18),14,(24,-42),lean=0,y=-.06,hy=26,hp=-2),K(72,(10,-18),18,(24,-42),lean=0,y=-.06,hy=-28,hp=1),K(96,(8,-14),16,(24,-40),hy=0,hp=-1),K(118,(4,30),16,(22,-16))],132)
HA_,HB_=(20,8),(-110,64) # hasso, in the chest frame: flips
JA_,JB_=(-34,-30),(-118,2) # jumps: one hand, the blade out beside him
def travel():
    global PN
    jumps(); lands(); flips(); gaits(); lq=lambda f:{p:(np.array(f[i*12+3:i*12+12]).reshape(3,3),np.array(f[i*12:i*12+3])) for i,p in enumerate(PN[:8])}
    for n,c in list(CL.items()):
        if n[:4]!='Free': continue
        lp=bool(c.get('loop')); Q=[lq(f) for f in c['frames']]; N=len(Q)-1; gait=n in('FreeWalk','FreeRun')
        if n=='FreeWalk': global STR; STR=[dict(q) for q in Q]
        if gait: # walking: the guard, a little lower. Running: hilt by the right side of the chest, blade upright over the shoulder (hasso). Both hands, always
            run=n=='FreeRun'; s=[2*math.pi*i/N for i in range(N+1)]; v=[q['Torso'][0] for q in Q]
            A=[T@vec((HA_ if run else (24,-24))) for T in v]; B=[unit((T@vec(HB_) if run else vec((4,22)))+np.array([.02*math.sin(x),.04*math.sin(2*x),0])) for x,T in zip(s,v)]
            if run: A=[T@vec((-20,-54)) for T in v]; B=[unit(vec((-126,-9))+np.array([.03*math.sin(x),.05*math.sin(2*x),.04*math.sin(x)])) for x in s] # one hand, low, the blade trailing out beside him; the left arm pumps
            follow(Q,A,B,0.,True,hl=0. if run else 1.,gs=GS,fl=-3.); onto(Q,Q[0])
        elif n=='FreeLand': # the body comes round into the stance first, the blade after it
            lo=lambda i:sm(np.clip((i-N+22)/22,0,1)); h_=[float(sm(np.clip((i-N+24)/14,0,1))) for i in range(N+1)]; A=[]; B=[]; a0=[-q['Right Arm'][0][:,1] for q in Q]
            E={x:(*rotv(RQ[x][0]@Q[N][x][0].T),RQ[x][1]-Q[N][x][1]) for x in PN[1:]}
            for i in range(N+1):
                w=float(lo(i))
                for x,(ax,an,d) in E.items(): R,p=Q[i][x]; Q[i][x]=(axang(ax,an*w)@R,p+d*w)
                v=Q[i]['Torso'][0]@vec(JB_); out=np.zeros(3); B.append(unit(v*(1-w)+Z0['B']*w+out)); A.append(unit(Q[i]['Torso'][0]@vec(JA_)*(1-w)+Z0['A']*w))
            follow(Q,A,B,0.,lp,hl=h_,gs=GS)
            E={x:(*rotv(RQ[x][0]@Q[N][x][0].T),RQ[x][1]-Q[N][x][1]) for x in PN[1:]}
            for i in range(14):
                w=1-float(sm(i/14))
                for x,(ax,an,d) in E.items(): R,p=Q[N-i][x]; Q[N-i][x]=(axang(ax,an*w)@R,p+d*w)
        else: # in the air: both hands, blade up over the right shoulder, turning with the body
            two='Katana'+n[4:] in('KatanaSideR','KatanaSideL','KatanaFront','KatanaBack','KatanaCork'); a_,b_=(HA_,HB_) if two else (JA_,JB_)
            A=[q['Torso'][0]@vec(a_) for q in Q]; B=[q['Torso'][0]@vec(b_) for q in Q]
            follow(Q,A,B,0.,lp,hl=float(two),gs=GS,edge=Q[0]['Torso'][0]@np.array([0,0,-1.]) if two else None,fl=-99. if 'Land' not in n else -3.); lp and onto(Q,Q[0])
        CL2['Katana'+n[4:]]={**{x:c[x] for x in('attrs','pri') if x in c},'bspin':[0],'frames':[flat2(q) for q in Q],**({'loop':1} if lp else {})}
    v=[q['Torso'][0] for q in STR]; N=len(STR)-1; s=[2*math.pi*i/N for i in range(N+1)] # off guard at a walk: the blade hangs low in the right hand
    follow(STR,[unit(T@vec((-12,-60))+np.array([0,0,.07*math.sin(x)])) for x,T in zip(s,v)],[unit(vec((-16,-19))+np.array([.02*math.sin(x),.035*math.sin(2*x),0])) for x in s],0.,True); onto(STR,STR[0]); CL2['KatanaStroll']={**CL2['KatanaWalk'],'frames':[flat2(q) for q in STR]}
    q=pose({**B0,'lp':4,'lo':12}); follow([q,q],[vec((6,-46))]*2,[vec((4,26))]*2,0.,False); f=flat2(q)
    for n,p in(('KatanaCarry','Idle'),('KatanaRunCarry','Action')): CL2[n]=dict(frames=[f,f],attrs={},bspin=[0],pri=p,loop=1,step=60,only='Right Arm,Handle')
def record(): # what each move was built from, for tune.py
    R={}; m0,o0,f0=mk,opener,flow; g=globals(); c=copy.deepcopy; keys=lambda n,ks:c(tuned(n) if n in TUNED else list(ks))
    def m(n,ks,*a,**b):
        if 'H1' not in n[7:] or n=='KatanaH1': R[n]=('mk',keys(n,ks),c(a),{**c(b),**({'l2':TUNED[n]['l2']} if n in TUNED else {})},c(ST_.get(a[3] if len(a)>3 else None)))
        m0(n,ks,*a,**b)
    def o(n,ks,l2=6): R[n]=('opener',keys(n,ks),(),{'l2':TUNED[n]['l2'] if n in TUNED else l2},None); o0(n,ks,l2)
    def f(a,b,n,*ks,l2=6): nm=f'Katana{a}_{b}'; R[nm]=('flow',keys(nm,ks),(a,b,n),{'l2':TUNED[nm]['l2'] if nm in TUNED else l2},None); f0(a,b,n,*ks,l2=l2)
    g.update(mk=m,opener=o,flow=f); return R
if __name__=='__main__':
    REC=record()
    stance((46,-18),(3,24),(-30,-40),0.,GS); guards(); moves(); heavies(); rest(); flows(); __import__('sheath').sheath_moves(globals())
    pickle.dump(dict(REC=REC,ST=ST_,RQ=RQ,Z0=Z0,RDC=RDC,ready=CL2['KatanaReady'],k1=CL2['Katana1']),open('katana_state.pkl','wb'))
    # polish (silk, loops, strike) = post.py + strike.py, see rb.sh
    if not ARGS: travel()
    json.dump({'clips':CL2,'weapons':{'Katana':WM.parts}},open('katana.json','w')); print(len(CL2),'clips')
