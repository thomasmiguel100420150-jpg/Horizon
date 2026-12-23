# last pass over finished clips: silk(F,hl,hits,c) -> F,hl,hits,c.  1) joints smoothed in their parent's frame (jitter out, sockets stay shut)  2) time redistributed: no pose changes, spins turn evenly, nothing starts or reverses in one frame
import numpy as np; from h2eng import depth,BOX,PN
PAR={2:1,3:1,4:1,5:1,6:1,7:3}; ORDER=(1,2,3,4,5,6,7)
def orth(M): U,_,V=np.linalg.svd(M); return U@V
def rvec(R): # rotation vectors (deg) of per-frame turns
    Q=np.einsum('nij,nkj->nik',R[1:],R[:-1]); v=np.stack([Q[:,2,1]-Q[:,1,2],Q[:,0,2]-Q[:,2,0],Q[:,1,0]-Q[:,0,1]],1); a=np.arccos(np.clip((np.trace(Q,axis1=1,axis2=2)-1)/2,-1,1)); return np.degrees(a)[:,None]*v/np.maximum(1e-6,np.linalg.norm(v,axis=1))[:,None]
def blur(x,s): r=int(3*s)+1; k=np.exp(-.5*(np.arange(-r,r+1)/s)**2); k/=k.sum(); y=np.pad(x,[(r,r)]+[(0,0)]*(x.ndim-1),'edge'); return np.apply_along_axis(lambda q:np.convolve(q,k,'valid'),0,y)
DBG=0
def hurt(G,hb,val=0): # frames where the weapon is inside him or an arm (same sums as gate.py, a little stricter)
    o=np.zeros(len(G),bool); d=np.zeros(len(G)); m=0
    for i,f in enumerate(G):
        R=lambda p:f[p,3:].reshape(3,3); w=f[7,:3]+hb@R(7).T
        d[i]=max(float(depth(w,R(p),f[p,:3],BOX[PN[p]])) for p in(1,2,5,6)); o[i]=d[i]>.105; k=0
        for p in(3,4): q=w[np.linalg.norm(w-(f[p,:3]-R(p)[:,1]*.9),axis=1)>.9]; l=(q-f[p,:3])@R(p); y=np.min(np.array([.5,1,.5])-abs(l),1).max() if len(l) else 0; o[i]|=y>.1; k=max(k,y)
        m+=k>.118
    return max(0,d.max()-.122)*10+max(0,m-2) if val else o
def arm(P,R,hb): # how deep the blade lies in the right forearm, per frame
    o=np.zeros(len(P))
    for i in range(len(P)):
        w=P[i,7]+hb@R[i,7].T; A=R[i,3]; q=w[np.linalg.norm(w-(P[i,3]-A[:,1]*.9),axis=1)>.9]; l=(q-P[i,3])@A
        if len(l): o[i]=np.min(np.array([.5,1,.5])-abs(l),1).max()
    return o
def turn(v): # rotation vectors (rad) -> matrices
    a=np.linalg.norm(v,axis=1); u=v/np.maximum(a,1e-9)[:,None]; K=np.zeros((len(v),3,3)); K[:,0,1],K[:,0,2],K[:,1,0],K[:,1,2],K[:,2,0],K[:,2,1]=-u[:,2],u[:,1],u[:,2],-u[:,0],-u[:,1],u[:,0]; return np.eye(3)+np.sin(a)[:,None,None]*K+(1-np.cos(a))[:,None,None]*K@K
def clear(G,hb,keep): # both arms and the weapon together, a few hundredths of a stud away from him, eased in and out
    f=lambda g:max(float(depth(g[7,:3]+hb@g[7,3:].reshape(3,3).T,g[p,3:].reshape(3,3),g[p,:3],BOX[PN[p]])) for p in(1,2,5,6)); S=np.zeros((len(G),3)); i0=np.arange(len(G))
    for i in range(len(G)):
        d=f(G[i])
        if d<=.118 or d>.36: continue
        b=(d,np.zeros(3))
        for a in np.stack(np.meshgrid(*[(-1,0,1)]*3),-1).reshape(-1,3):
            if not a.any(): continue
            o=a/np.linalg.norm(a)*min(.2,d-.095); g=G[i].copy(); g[[3,4,7],:3]+=o; x=f(g)
            if x<b[0]: b=(x,o)
        q=np.exp(-.5*((i0-i)/5)**2)[:,None]*b[1]; S=np.where(abs(q)>abs(S),q,S)
    S*=np.min([np.clip(abs(i0-k)/4,0,1) for k in keep],0)[:,None]; G[:,[3,4,7],:3]+=S[:,None]
def grade(r,name,ready): # gate.py's own verdict on one version: 0 = passes
    import gate,io,json,re,os,contextlib
    G,hl,h,c=r; a={'HitTime':h[0]/60,'CancelTime':c/60} if h else {}
    if len(h)>1: a['HitTimes']=','.join('%.3f'%(x/60) for x in h)
    p=f'silk_{name}.json'; json.dump({'clips':{'KatanaReady':ready,name:dict(frames=np.round(G.reshape(len(G),-1),5).tolist(),attrs=a,hl=hl)},'weapons':{}},open(p,'w')); o=io.StringIO()
    with contextlib.redirect_stdout(o): ok=gate.main('katana',p)
    return 0 if ok else .01+sum(abs(float(v)-float(l))/max(.1,abs(float(l))) for v,l in re.findall(r'(-?[\d.]+) \(limit (-?[\d.]+)\)',o.getvalue()))
def silk(F,hl,hits,c,hb,retime=True,name='x',ready=None): # a few roundings and tempos, the first one that passes, else the best
    best=None
    for sig,thr,bl in((2.2,.1,250),(2.2,.18,250),(2.2,.1,40),(2.2,.18,40),(2.2,.1,10),(2.2,.18,10),(2.2,.1,3),(2.2,.18,3),(1.7,.1,3),(1.7,.18,3),(2.8,.14,1),(1.3,.15,1),(1.3,9,1)):
        for r in _silk(F,hl,hits,c,hb,sig,thr,retime=retime,blade=bl):
            keep=[0,len(r[0])-1]+([r[3]] if c else []); clear(r[0],hb,keep); v=grade(r,name,ready)
            if best is None or v<best[0]-.03: best=(v,r,sig,thr,bl)
            if v==0 or not retime: print(name,sig,thr,bl,round(v,2)); return r
    print(name,best[2:],round(best[0],2)); return best[1]
def calm(x,w,lam,pins): # the calmest curve near x (least change of acceleration), exact at the pins; x (n+1,k), w = how closely to follow per frame
    n=len(x); D=np.diff(np.eye(n),3,axis=0); w=w.copy(); w[pins]=1e6; return np.linalg.solve(np.diag(w)+lam*D.T@D,w[:,None]*x)
def unroll(R,X,hits,pins,top=4.9): # blade logic: the blade turns about its own length only as much as the cuts need (edge first at every hit, exact at the pins). Before: up to 580 degrees of spin in one attack
    n=len(R); Y=R[:,:,1]; B=[R[0]]
    for a,b in zip(Y,Y[1:]): v=np.cross(a,b); K=np.array([[0,-v[2],v[1]],[v[2],0,-v[0]],[-v[1],v[0],0]]); B.append((np.eye(3)+K+K@K/max(1e-6,1+a@b))@B[-1])
    B=orth(np.array(B)); th=np.unwrap(np.arctan2((R[:,:,0]*-B[:,:,2]).sum(1),(R[:,:,0]*B[:,:,0]).sum(1)))
    H=X+Y*top; v=np.gradient(H,axis=0)*60; u=v-Y*(v*Y).sum(1)[:,None]; sp=np.linalg.norm(u,axis=1); e=np.arctan2(-(u*R[:,:,0]).sum(1),(u*-R[:,:,2]).sum(1)); w=np.full(n,1e-5); y=th.copy(); last=0.
    for k in sorted([(p,0) for p in pins]+[(h,1) for h in hits]):
        f=[k[0]] if not k[1] else [i for i in range(max(1,k[0]-5),min(n-1,k[0]+4)) if sp[i]>50 or i==k[0]]
        t=th[f]+(np.where(abs(e[f])<np.radians(75),e[f],0) if k[1] else 0); t=np.unwrap(t)-2*np.pi*round((t[len(t)//2]-last)/(2*np.pi)); y[f]=t; w[f]=1 if k[1] else 1e6; last=t[-1]
    D=np.diff(np.eye(n),2,axis=0); r=np.linalg.solve(np.diag(w)+3*D.T@D,w*y); co,si=np.cos(r)[:,None],np.sin(r)[:,None]
    return np.stack([B[:,:,0]*co-B[:,:,2]*si,Y,B[:,:,0]*si+B[:,:,2]*co],2)
def lefthand(g,s4,L,h,R4,P4): # the left arm aimed from its shoulder at the grip, h = how much
    pull=np.zeros(len(g))
    for i in range(len(g)):
        if h[i]<.01: P4[i]=s4[i]-L[i][:,1]*.5; R4[i]=L[i]; continue
        d=g[i]-s4[i]; d/=np.linalg.norm(d); y=-L[i][:,1]; v=np.cross(y,d); co=y@d; K=np.array([[0,-v[2],v[1]],[v[2],0,-v[0]],[-v[1],v[0],0]]); Q=np.eye(3)+K+K@K/(1+co) if co>-.9 else np.eye(3); M=orth(((1-h[i])*np.eye(3)+h[i]*Q)[None])[0]@L[i]; x=s4[i]-M[:,1]*.5; e=g[i]-(x-M[:,1]*.9); m_=np.linalg.norm(e); pull[i]=m_*h[i]; e=e*max(0,1-.12/max(m_,1e-6)); R4[i]=M; P4[i]=x+e*h[i]
    return pull
def loop(F,hl,hb,sig,pin=True): # a looping clip: three rounds in a row, smoothed as one, the middle one kept
    n=len(F)-1; G=np.concatenate([F[:-1]]*2+[F]); q=np.r_[hl[:-1],hl[:-1],hl]; r=next(_silk(G,q,[],0,hb,sig,.1,retime=False,extra=[n,2*n] if pin else [])); G=r[0][n:2*n+1].copy(); G[-1]=G[0]; return G,r[1][n:2*n+1]
def _silk(F,hl,hits,c,hb,sig,thr,passes=40,retime=True,blade=1.,extra=()): # the blade is calmed in the WORLD, the arm in the chest, the fist only carries the blade: no wobble of the arm reaches the point
    F=F.copy(); n=len(F)-1; j=np.arange(n+1); pins=[0,n]+([c] if c else [])+list(extra); hl=np.asarray(hl,float); k=(sig/2.2)**6
    R=F[:,:,3:].reshape(n+1,-1,3,3); P=F[:,:,:3]; up=lambda M,v:np.einsum('nij,nj->ni',M,v); dn=lambda M,v:np.einsum('nji,nj->ni',M,v); TM=lambda A,B:np.einsum('nji,njk->nik',A,B); MM=lambda A,B:np.einsum('nij,njk->nik',A,B)
    R=R.copy(); R[:,7]=unroll(R[:,7],P[:,7],hits,pins) if retime else R[:,7]
    near=np.max([np.exp(-((j-h)/4.)**2) for h in hits] or [np.zeros(n+1)],0); W=1+14*near # the cut stays a cut
    T0=R[:,1]; loc={p:(TM(T0,R[:,p]),dn(T0,P[:,p]-P[:,1])) for p in(2,3,4,5,6)}; sh={p:loc[p][1]+loc[p][0][:,:,1]*.5 for p in(3,4)}; grip=dn(R[:,3],P[:,7]-P[:,3]); fist=dn(R[:,7],P[:,4]-R[:,4,:,1]*.9-P[:,7])
    low=min(-3.28,(P[:,7,None]+np.einsum('nij,kj->nki',R[:,7],hb))[:,:,1].min()-.02)
    rot=lambda M,w,l:orth(calm(M.reshape(n+1,9),w,l*k,pins).reshape(-1,3,3)); vec=lambda v,w,l:calm(v,w,l*k,pins)
    away=np.zeros((n+1,3)); ramp=np.min([np.clip(abs(j-p)/6,0,1) for p in pins],0)
    for _ in range(14): # where the rounded path cuts a corner through him: closer to the keyed one
        R2,P2=R.copy(),P.copy(); T=R2[:,1]=rot(R[:,1],W,60); P2[:,1]=vec(P[:,1],W,60)
        for p in(2,5,6): r,x=loc[p]; R2[:,p]=MM(T,rot(r,W,30)); P2[:,p]=P2[:,1]+up(T,vec(x,W,30))
        s={p:P2[:,1]+up(T,vec(sh[p],W*(.3 if p==3 else 1.5),400 if p==3 else 25)) for p in(3,4)}; A=MM(T,rot(loc[3][0],W*.6,400)); R2[:,3]=A; P2[:,3]=s[3]-A[:,:,1]*.5
        H=MM(turn(away),rot(R[:,7],W,90*blade)); R2[:,7]=H; P2[:,7]=P2[:,3]+up(A,vec(grip,W*.3,400)); L=MM(T,rot(loc[4][0],W*.6,400))
        g=P2[:,7]+up(H,vec(fist,np.maximum(hl,.02)*W,60)); h=np.clip((hl-.5)/.45,0,1); h=h*h*(3-2*h); h=calm(h[:,None],np.ones(n+1),20,pins).clip(0,1)[:,0] # the left hand goes where the grip is
        a4,b4=R2[:,4].copy(),P2[:,4].copy(); pull=lefthand(g,s[4],L,h,a4,b4); R2[:,4]=a4; P2[:,4]=b4
        R2[pins],P2[pins]=R[pins],P[pins]
        x=hurt(np.concatenate([P2,R2.reshape(n+1,-1,9)],2),hb)|((P2[:,7,None]+np.einsum('nij,kj->nki',R2[:,7],hb))[:,:,1].min(1)<low)|(pull>.45)
        y=arm(P2,R2,hb); bad=np.nonzero((y>thr)&(ramp>.3))[0]
        if not x.any() and not len(bad): break
        if len(bad): # the blade turns out of the forearm about the fist, eased over a dozen frames
            i=bad[y[bad].argmax()]; ax=np.cross(A[i,:,1],H[i,:,1])*(1 if A[i,:,1]@H[i,:,1]>0 else -1); away+=(np.exp(-((j-i)/6.)**2)*ramp)[:,None]*ax/max(1e-6,np.linalg.norm(ax))*np.radians(min(9,4+y[i]*18))
        W=W*(1+(0 if _>9 and len(bad) else 2.2)*np.clip(blur(x[:,None]*1.,2.5)[:,0]*5,0,1))
    if not retime: yield np.concatenate([P2,R2.reshape(n+1,-1,9)],2),list(map(float,hl)),list(hits),c; return
    R2=R2.copy(); EX={13:TM(R2[:,1],R2[:,3]),17:TM(R2[:,3],R2[:,7])}
    V={**{p:rvec(R2[:,p]) for p in(1,3,4,7)},**{p:rvec(M) for p,M in EX.items()}}; cap={1:17,3:30,4:30,7:36,13:22,17:30}; J={1:4.5,3:8,4:9,7:7,13:6,17:8}; m=np.arange(n)+.5
    near=np.max([np.clip(1-np.maximum(np.where(m<h,(h-m-3)/7,(m-h-1)/3),0),0,1) for h in hits] or [np.zeros(n)],0) # 1 at a hit: the cut keeps its swell
    s=np.max([np.linalg.norm(V[p],axis=1)/cap[p] for p in V],0)+.06; g=blur(s[:,None],9)[:,0]; dt=np.clip((s/g)**(.85*(1-near)),.5,2.2)
    for _ in range(passes):
        bad=np.ones(n)
        for p in V:
            v=V[p]/dt[:,None]; bad=np.maximum(bad,np.linalg.norm(v,axis=1)/(cap[p]*(1+.35*near))); a=np.linalg.norm(np.diff(v,axis=0),axis=1)/(J[p]*(1+1.0*np.maximum(near[1:],near[:-1]))); bad[1:]=np.maximum(bad[1:],np.sqrt(a)); bad[:-1]=np.maximum(bad[:-1],np.sqrt(a))
        if bad.max()<1.03: break
        dt=dt*np.maximum(1,blur((np.minimum(bad,1.5)[:,None]**.5),1.)[:,0])
    pk=(np.linalg.norm(V[7],axis=1)/dt*(near>.5)).max() if hits else 99
    if pk<25: dt=dt*(1-np.clip(1-pk/27,0,.36)*blur(near[:,None],2)[:,0]) # a soft cut: time itself runs quicker through the hit
    D0=dt
    for tempo in(1,1.03,.97,1.06,1.09,.94,1.12):
        dt=D0*tempo
        t=np.r_[0,np.cumsum(dt)]; K=[0,*hits]+([c] if c else [])+[n]; T=[0]
        for a,b in zip(K,K[1:]): T.append(T[-1]+max(1,round(t[b]-t[a])))
        tt=t.copy() # marks on whole frames
        for i,(a,b) in enumerate(zip(K,K[1:])): tt[a:b+1]=T[i]+(t[a:b+1]-t[a])*(T[i+1]-T[i])/(t[b]-t[a])
        u=np.interp(np.arange(T[-1]+1),tt,j); i=np.minimum(u.astype(int),n-1); w=(u-i)[:,None,None]
        G=np.concatenate([P2[i]*(1-w)+P2[i+1]*w,orth(R2[i]*(1-w[...,None])+R2[i+1]*w[...,None]).reshape(len(u),-1,9)],2); G[:,0]=F[0,0]
        yield G,[round(float(x),3) for x in np.interp(u,j,hl)],T[1:1+len(hits)],(T[-2] if c else 0)
