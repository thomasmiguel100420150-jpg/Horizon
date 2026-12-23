# py strike.py in.json out.json [light heavy wind]   the last pass of a set: no pose changes, only WHEN. Each cut runs to a tip speed (studs/s), wind-ups are quicker where the blade travels and hang where it hangs
import sys,json,numpy as np; from scipy.interpolate import PchipInterpolator as PCHIP; from silk import rvec,orth,blur,calm,clear,lefthand,grade; import katanamodel as WM; HB=np.array(WM.CLOUD,float)
BL=5.2; CAP={1:37,3:47,4:48,7:60} # most degrees a frame: chest, arms, blade
def at(X,u): i=np.minimum(u.astype(int),len(X)-2); w=(u-i).reshape((-1,)+(1,)*(X.ndim-1)); return X[i]*(1-w)+X[i+1]*w
def play(G,hl,dt,hits,c,soft): # the poses at new times; hits, cancel and end on whole frames. The body runs on a softer clock than the blade: it starts first, turns longer and settles later (soft = how much)
    n=len(G)-1; j=np.arange(n+1); t=np.r_[0,np.cumsum(dt)]; K=[0,*hits,c,n]; T=[0]; up=lambda M,v:np.einsum('nij,nj->ni',M,v); dn=lambda M,v:np.einsum('nji,nj->ni',M,v); TM=lambda A,B:np.einsum('nji,njk->nik',A,B); MM=lambda A,B:np.einsum('nij,njk->nik',A,B)
    for a,b in zip(K,K[1:]): T.append(T[-1]+max(1,round(t[b]-t[a])))
    tt=t+PCHIP(t[K],np.array(T)-t[K])(t) # the rounding to whole frames is spread smoothly: no speed step at a hit
    if np.diff(tt).min()<.05: tt=np.interp(np.arange(n+1),K,T)
    m=np.arange(T[-1]+1); u=np.interp(m,tt,j); f=np.min([np.clip(abs(m-k)/9,0,1) for k in(0,T[-2],T[-1])],0); f=f*f*(3-2*f)*soft; lead=np.max([np.exp(-((m-h+2)/6.)**2) for h in T[1:-2]],0)*1.6
    ub=np.clip(np.maximum.accumulate(u*(1-f)+f*blur(np.interp(m+lead,m,u)[:,None],3.5)[:,0]),0,n)
    R=G[:,:,3:].reshape(n+1,-1,3,3); P=G[:,:,:3]; r=lambda p,v:orth(at(R[:,p],v)); T1=R[:,1]; O=np.zeros((len(u),G.shape[1],12)); S=np.zeros((len(u),G.shape[1],3,3)); X=np.zeros((len(u),G.shape[1],3))
    for p in(1,2,5,6): S[:,p]=r(p,ub); X[:,p]=at(P[:,p],ub)
    S[:,0]=np.eye(3) if G.shape[1] else 0; X[:,0]=P[0,0]; S[:,0]=R[0,0]; B=S[:,1]; l={p:TM(T1,R[:,p]) for p in(3,4)}; s={p:dn(T1,P[:,p]+R[:,p,:,1]*.5-P[:,1]) for p in(3,4)}; grip=dn(R[:,3],P[:,7]-P[:,3]); fist=dn(R[:,7],P[:,4]-R[:,4,:,1]*.9-P[:,7])
    A=S[:,3]=MM(B,orth(at(l[3],u))); X[:,3]=X[:,1]+up(B,at(s[3],u))-A[:,:,1]*.5; S[:,7]=r(7,u); X[:,7]=X[:,3]+up(A,at(grip,u)); L=MM(B,orth(at(l[4],u))); h=np.clip((np.interp(u,j,hl)-.5)/.45,0,1); h=h*h*(3-2*h)
    a4,b4=S[:,4].copy(),X[:,4].copy(); lefthand(X[:,7]+up(S[:,7],at(fist,u)),X[:,1]+up(B,at(s[4],u)),L,h,a4,b4); w_=np.min([np.clip(abs(m-k)/3,0,1) for k in(0,T[-2],T[-1])],0); sm=lambda x:x*(1-w_.reshape((-1,)+(1,)*(x.ndim-1)))+blur(x,.9)*w_.reshape((-1,)+(1,)*(x.ndim-1)); S[:,4],X[:,4]=orth(sm(a4)),sm(b4); O[:,:,:3]=X; O[:,:,3:]=S.reshape(len(u),-1,9)
    for k,f0 in((0,0),(c,T[-2]),(n,T[-1])): O[f0]=G[k] # the joins stay exact
    return O,np.interp(u,j,hl),T[1:-2],T[-2]
def strike(G,hl,hits,c,want,wind=.78,soft=1.,hard=1.):
    n=len(G)-1; m=np.arange(n)+.5; R=G[:,:,3:].reshape(n+1,-1,3,3); V={p:np.linalg.norm(rvec(R[:,p]),axis=1) for p in CAP}; tip=np.linalg.norm(np.diff(G[:,7,:3]+R[:,7,:,1]*BL,axis=0),axis=1)*60
    tp=G[:,7,:3]+R[:,7,:,1]*BL; vz=[]
    for h in hits: v=(tp[min(n,h+1)]-tp[max(0,h-3)]); vz.append(-v[1]/max(np.linalg.norm(v),1e-6)) # + = the tip comes DOWN at the hit, - = it rises
    # GRAVITY: a cut from above falls: a long slow lift, a hang at the top, then the speed builds all the way down (constant-g ramp) and stops dead in the target.
    # A cut upward is the opposite: it leaves the coil at full speed and slows as it climbs.
    sl=[7.5 if z>.45 else 2.4 if z<-.45 else 3.2 for z in vz]; sr=[1.5 if z>.45 else 4.2 if z<-.45 else 2.2 for z in vz]
    if ACCEL: sl=[2.4]*len(hits); sr=[1.6]*len(hits)
    bump=np.array([np.where(m<h-.5,(np.clip(1-(h-.5-m)/13.,0,1)**1.7 if z>.45 and not ACCEL else np.clip(1-(h-.5-m)/11.,0,1)**2.4 if ACCEL else np.exp(-((m-h+.5)/l_)**2)),np.exp(-((m-h+.5)/r_)**2)) for h,l_,r_,z in zip(hits,sl,sr,vz)]) # down: speed climbs linearly over 13 frames (constant g)
    if ACCEL: wind=.82
    move=np.clip((blur(V[7][:,None],3)[:,0]-3)/8,0,1); q=1-(1-wind)*move*(m<hits[-1]+30)-.06; q=blur(q[:,None],3)[:,0]
    tipf=tip/60; body=np.max([V[p]/CAP[p] for p in(1,3,4)],0); e=tipf/4+V[7]/60+.2*body+.02; far=np.min([np.clip((abs(m-h+1)-5)/5,0,1) for h in hits],0); e=blur(np.log(e)[:,None],1.2)[:,0]; q=q*np.exp(np.clip((e-blur(e[:,None],8)[:,0])*.9,-.9,.8)*far) # between the cuts the BLADE's speed swells and fades once, no stutter
    yaw=np.unwrap(np.arctan2(R[:,1,0,2],R[:,1,2,2])); spins=[ACCEL and abs(yaw[h]-yaw[max(0,h-12)])>np.radians(170) for h in hits]
    for k,h in enumerate(hits): # one hang, right before the cut lets go
        if spins[k]: continue
        lo=max(2,h-16,(hits[k-1]+6) if k else 0); hi=h-6
        if hi>lo: i=lo+int(np.argmin(blur((V[7]/q)[:,None],1.5)[lo:hi,0])); q=q*(1+HANG*((2.8 if vz[k]>.45 else 1.7) if k==0 else (2.0 if vz[k]>.45 else .9))*np.exp(-((m-i)/(4. if vz[k]>.45 else 3.))**2)) # a cut from above hangs longer at the top
    for h,z in zip(hits,vz): q=q*(1+(.4 if FLOW else .8 if ACCEL or want==820 else 1.9 if z>.45 else 1.7)*np.exp(-((m-h-(7 if z>.45 else 5))/(3.4 if z>.45 else 3.0))**2)) # ANIME: the cut ends in a held pose (a fall from above sits heavy in the target)
    for h,sn in zip(hits,spins):
        if sn: q[max(0,h-18):h+2]=np.minimum(q[max(0,h-18):h+2],.6) # a spin never stalls: it goes round in one go
    q=blur(q[:,None],1.2)[:,0]
    g=np.zeros(len(hits)); lim=np.max([V[p]/CAP[p] for p in CAP],0)
    ch=np.einsum('nji,njk->nik',R[:,1],R[:,3]); so=np.einsum('nji,nj->ni',R[:,1],G[:,3,:3]+R[:,3,:,1]*.5-G[:,1,:3]) # the shoulder in its socket, the arm against the chest
    soc=np.max([np.linalg.norm(np.diff(so,axis=0),axis=1)/.34,np.linalg.norm(rvec(ch),axis=1)/27],0)
    for _ in range(80): # each hit on its own, up to the wanted speed or what the joints can do
        dt=q/(1+(g[:,None]*bump).sum(0)); go=False
        for k,h in enumerate(hits):
            s=slice(max(0,h-8),min(n,h+4))
            if (tip/dt)[s].max()<want and (lim/dt)[s].max()<hard and (soc/dt)[s].max()<min(hard,1.1) and g[k]<(3.4 if vz[k]>.45 else 2.2): g[k]+=.04; go=True
        if not go: break
    return play(G,hl,dt,hits,c,soft)
def edge(G,hits,c): # at the new speed the cutting edge (-Z) leads through every cut: a smooth roll about the blade, nothing at the joins
    n=len(G); R=G[:,7,3:].reshape(n,3,3); H=G[:,7,:3]+R[:,:,1]*BL*.95; v=np.gradient(H,axis=0)*60; u=v-R[:,:,1]*(v*R[:,:,1]).sum(1)[:,None]; s=np.linalg.norm(u,axis=1); z=-R[:,:,2]; x=R[:,:,0]
    e=np.arctan2(-(u*x).sum(1),(u*z).sum(1)); w=np.full(n,.02); on=np.zeros(n,bool)
    for h in hits: on[max(1,h-9):h+5]=True
    on&=(s>55)&(abs(e)<np.radians(60)); w[on]=1; r=calm((e*on)[:,None],w,6,[0,c,n-1])[:,0]; co,si=np.cos(r)[:,None],np.sin(r)[:,None]
    R=np.stack([x*co-R[:,:,2]*si,R[:,:,1],x*si+R[:,:,2]*co],2); G[:,7,3:]=R.reshape(n,9); return G
HANG=1.; ACCEL=False; FLOW=False
def one(a_):
    global HANG,ACCEL,FLOW
    name,C,ready,want,Wd=a_; HANG=.25 if name in('Katana1','Katana3','KatanaSheathH1') else 1.; Wd=.95 if name=='Katana1' else .62 if name in('KatanaWaterH1','KatanaWindH1','KatanaMoonH1','KatanaCalmH1','KatanaSheathH1') else Wd # the opening cut goes at once
    FLOW=name in('Katana1','Katana2','Katana3','Katana4','Katana5','Katana6') # the chain runs on: no held pose, a short gather
    if FLOW and name!='Katana1': HANG=.3
    if name in('Katana1','Katana2'): want=820; FLOW=False; ACCEL_=True; HANG=.2 # the opening pair hits harder and stops dead
    if Wd in(.95,.62): HANG=.1 if Wd==.95 else .05
    import re; ACCEL=bool(re.match(r'Katana2[1-4H]',name)); a=C['attrs']; G=np.array(C['frames']); G=G.reshape(len(G),-1,12); hits=[round(float(x)*60) for x in str(a.get('HitTimes') or a['HitTime']).split(',')]; c=round(a['CancelTime']*60); best=None
    for hard,soft in [(h_,s_) for h_ in(1.6,1.45,1.3,1.15,1.) for s_ in(.3,.15)]+[(1.,.6),(1.,1.)]: # fastest first, the first that passes the gate
        F,hl,h,c2=strike(G,np.array(C['hl']),hits,c,want,Wd,soft,hard); F=edge(F,h,c2); clear(F,HB,[0,c2,len(F)-1]); v=grade((F,np.round(hl,3).tolist(),h,c2),name,ready)
        if best is None or v<best[0]-.05: best=(v,F,hl,h,c2,(hard,soft))
        if v==0: break
    v,F,hl,h,c2,soft=best; C['frames']=np.round(F.reshape(len(F),-1),5).tolist(); C['hl']=np.round(hl,3).tolist(); a.update(HitTime=h[0]/60,TrailOn=(h[0]-(5 if name=='Katana1' or ACCEL else 9))/60,TrailOff=(h[-1]+(6 if name=='Katana1' else 5 if ACCEL else 12))/60,CancelTime=c2/60,LungeOn=(h[0]-6)/60,LungeOff=h[-1]/60)
    if len(h)>1: a['HitTimes']=','.join('%.3f'%(x/60) for x in h)
    return name,C,f'{name} body {soft} grade {v:.2f}'
if __name__=='__main__':
    from concurrent.futures import ProcessPoolExecutor
    D=json.load(open(sys.argv[1])); L,H,Wd=[float(x) for x in (sys.argv[3:]+['650','720','.72'][len(sys.argv)-3:])[:3]]; K=D['clips']; J=[(n,C,K['KatanaReady'],H if n in('Katana1','Katana2','Katana6','Katana7','KatanaH1','KatanaH2','KatanaH3') else L,Wd) for n,C in K.items() if n.startswith('Katana') and 'HitTime' in (C.get('attrs') or {})]
    with ProcessPoolExecutor(10) as ex:
        for n,C,msg in ex.map(one,J): K[n]=C; print(msg)
    json.dump(D,open(sys.argv[2],'w'))
