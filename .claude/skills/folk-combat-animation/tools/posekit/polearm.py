# engine for long weapons held in two hands (spear, staff, glaive). Body = unarmed.py's channels; the right arm (A) and the shaft (B) are keyed as directions;
# the LEFT hand is never keyed while it holds: it is solved onto the shaft and slides along it. Used by spear.py:  W='spearmodel'; RD='...'; exec(open('polearm.py').read())
# extra channels: g = where on the shaft the right hand holds (studs along it, the butt is negative); hl = left hand on the shaft 0..1; gs = how far ahead of the right hand the left one would like to be
import sys,os,json; _s=open('akimbo.py',encoding='utf8').read(); _s=_s[_s.index("import sys,os,json"):_s.index("ST_={}; CL2={}")]
_i=_s.index('_n="RD_='); _j=_s.index('\n',_i); _s=_s[:_i]+'_n=RD'+_s[_j:]; _s=_s.replace('twinkatana',W).replace("PN=PN[:8]+['Handle2']","PN=PN[:8]"); exec(compile(_s,'akimbo','exec'))
WM=__import__(W); BUTT,TOP=WM.BUTT,WM.TIP; SH=np.arange(BUTT+.1,TOP,.3); ARM=1.4; HILT=getattr(WM,'HILT',False); ONE=getattr(WM,'ONE',False) ;CM=.1 if HILT else .3 # HILT: short grip, the left hand stays at gs (it can't slide). ONE: one cutting edge
SLIP=getattr(WM,'slip',lambda d,s:np.zeros(np.shape(d)))
CH=[*B0,'g','hl','gs','px','pz']
E3=np.array([0,0,1.]); tan=lambda a:np.tan(np.radians(a)); nrm=lambda v:v/np.linalg.norm(v,axis=-1,keepdims=True)
def grid(m1,s1,m2,s2): # offsets (arm, arm, shaft, shaft) in degrees, the zero one first
    a=[(x,y) for x in np.arange(-m1,m1+1,s1) for y in np.arange(-m1,m1+1,s1) if math.hypot(x,y)<=m1+.1]; b=[(x,y) for x in np.arange(-m2,m2+1,s2) for y in np.arange(-m2,m2+1,s2) if math.hypot(x,y)<=m2+.1]
    o=np.array([(*p,*q) for p in a for q in b],float); return o[np.argsort((o**2).sum(1),kind='stable')]
def pen(P,R,c,h): # deepest of the points P (C,N,3) in a box; R c may be one or per candidate; a mask sets points aside
    L=np.einsum('cni,cij->cnj',P-(c[:,None] if c.ndim==2 else c),np.broadcast_to(R,(len(P),3,3))) if R.ndim==3 else (P-(c[:,None] if c.ndim==2 else c))@R; return (np.asarray(h)-abs(L)).min(2)
def frame(d,x0): Y=-d; x=nrm(x0-Y*(Y*x0).sum(-1,keepdims=True)); return np.stack([x,Y,np.cross(x,Y)],-1)
def reach(p,h,b,gs): # shaft line through h along b against the sphere of the left arm: where the left hand sits, and how far it misses
    m=((p-h)*b).sum(-1); d=np.linalg.norm(p-h-b*m[...,None],axis=-1); w=np.sqrt(np.maximum(0,ARM**2-d**2)); t=np.where(abs(m+w-gs)<=abs(m-w-gs),m+w,m-w); return t,np.maximum(0,d-ARM)
def costs(q,dA,XA,ZA,dB,XB,ZB,g,hl,gs,O,fl,stiff,dL):
    T,t=q['Torso']; A=nrm(dA+tan(O[:,:1])*XA+tan(O[:,1:2])*ZA); B=nrm(dB+tan(O[:,2:3])*XB+tan(O[:,3:4])*ZB); u_=abs(A[:,1:2])*(not HILT); sr=t+T[:,1]*.5+T[:,0]*(1.5-.5*u_)+XA*.5*u_+SLIP(A@T,1)@T.T; sl=t+T@np.array([-1.5,.5,0]); h=sr+A*ARM
    P=h[:,None]+B[:,None]*(SH-g)[None,:,None]; c=(O[:,:2]**2).sum(1)/225*.5+(O[:,2:]**2).sum(1)/225*(1+stiff+3*HILT)
    def add(D,w=1.): return w*(50*np.maximum(0,D+.06)+300*np.maximum(0,D+.06)**2)
    for k in('Torso','Head','Right Leg','Left Leg'): c=c+add(pen(P,*q[k],BOX[k]).max(1),3. if HILT else 1.)
    RA=frame(A,XA); far=abs(SH-g)>.85; c=c+add(pen(P[:,far],RA,sr+A*.9,BOX['Right Arm']).max(1),3. if HILT else 1.)
    c=c+add(np.maximum(0,pen(sr[:,None]+A[:,None]*np.array([.5,.9,1.3])[None,:,None],T,t,BOX['Torso']).max(1)+CM)) # the arm itself against the chest
    if hl>.02:
        if HILT:
            tau=np.full(len(B),float(gs)); X=h+B*gs; s0=sl; d=nrm(X-s0)
            for _ in range(4): sl=s0+SLIP(d@T,-1)@T.T; d=nrm(X-sl)
            miss=np.maximum(0,abs(np.linalg.norm(X-sl,axis=1)-ARM)-.06); c=c+hl*(16*miss+50*miss**2)
        else: tau,miss=reach(sl,h,B,gs); X=h+B*tau[:,None]; d=nrm(X-sl); c=c+hl*(22*miss+40*miss**2+.35*(tau-gs)**2+20*np.maximum(0,g+tau-WM.HOLD)+20*np.maximum(0,.45-abs(tau)))
        LA_=frame(d,np.broadcast_to(T[:,0],d.shape)); sl=sl if sl.ndim==2 else np.broadcast_to(sl,d.shape); D=np.where(abs((SH-g)[None]-tau[:,None])>.85,pen(P,LA_,sl+d*.9,BOX['Left Arm']),-9); c=c+hl*add(D.max(1)); c=c+hl*add(np.maximum(0,pen(sl[:,None]+d[:,None]*np.array([.5,.9,1.3])[None,:,None],T,t,BOX['Torso']).max(1)+CM))
    if hl<.98: c=c+(1-hl)*add(pen(P,frame(dL[None],T[None,:,0])[0],t+T@np.array([-1.5,.5,0])+dL*.9,BOX['Left Arm']).max(1))
    return c+add(np.maximum(0,fl-(P[:,:,1].min(1)-.06)),.6)
def viterbi(Q,A,B,XA,XB,g,hl,gs,fl,stiff,L,O,ends=True,loop=False,keep=260,tw=2.6): # the calmest path of small corrections that keeps shaft, arms, body, floor and the left hand's reach apart
    n=len(Q); C=[]; I=[]
    for i in range(n):
        c=costs(Q[i],A[i],XA[i],np.cross(XA[i],-A[i]),B[i],XB[i],np.cross(XB[i],B[i]),g[i],hl[i],gs[i],O,fl[i],stiff[i],L[i])
        j=np.array([0]) if ends and i in(0,n-1) else np.argsort(c)[:keep]; C.append(c[j]); I.append(j)
    D=[C[0]]; bk=[]
    for i in range(1,n): m=D[-1][None]+tw*(((O[I[i]][:,None]-O[I[i-1]][None])/15)**2).sum(2); b=m.argmin(1); bk.append(b); D.append(m[np.arange(len(b)),b]+C[i])
    k_=int(D[-1].argmin()); p=[k_]
    for b in bk[::-1]: p.append(int(b[p[-1]]))
    p=p[::-1]; return np.array([O[I[i][p[i]]] for i in range(n)]),np.array([C[i][p[i]] for i in range(n)])
O1=grid(48,12,24,12); O2=grid(16,8,16,8); O3=grid(8,4,8,4)
def along(d,R0,ax,m): # frames_along, with the first frame turned onto the first direction
    return frames_along(d,arc((-1 if ax=='arm' else 1)*R0[:,1],d[0])@R0,ax,m)
def hold(Q,A,B,RA0,HA0,ea,eb,g,hl,gs,L,RL0,el,fl,stiff,ends=True,loop=False): # poses + keyed directions -> right arm, weapon, left arm written into Q. ea eb el = [(frame, orientation, 'full')]
    n=len(Q)-1; g,hl,gs=map(np.asarray,(g,hl,gs)); RA=along(A,RA0,'arm',ea); HA=along(B,HA0,'blade',eb); X=[r[:,0] for r in RA]; Y=[r[:,0] for r in HA]; off=0
    for O,s in((O1,1.6),(O2,1.2),(O3,.9)):
        v,_=viterbi(Q,A,B,X,Y,g,hl,gs,fl,stiff,L,O,ends); w=gauss(np.r_[v[:-1],v[:-1],v[:-1],v[:1]],s)[n:2*n+1] if loop else gauss(v,s)
        if ends: e_=np.arange(n+1); w=w*(sm(np.clip(e_/5,0,1))*sm(np.clip((n-e_)/5,0,1)))[:,None]
        A=np.array([unit(A[i]+tan(w[i,0])*X[i]+tan(w[i,1])*np.cross(X[i],-A[i])) for i in range(n+1)]); B=np.array([unit(B[i]+tan(w[i,2])*Y[i]+tan(w[i,3])*np.cross(Y[i],B[i])) for i in range(n+1)])
        RA=along(A,RA0,'arm',ea); HA=along(B,HA0,'blade',eb); X=[r[:,0] for r in RA]; Y=[r[:,0] for r in HA]; off=max(off,abs(w).max())
    H=[]; X_=[]; dl=[]; tau=[]; pt=None
    for i,q in enumerate(Q):
        T,t=q['Torso']; R=RA[i]; u=abs(R[1,1])*(not HILT); p=(t+T@np.array([1,.5,0])+R@np.array([.5,0,0]))*u+(t+T@np.array([1.5,.5,0]))*(1-u)+T@SLIP(-R[:,1]@T,1); q['Right Arm']=(R,p-R[:,1]*.5); h=p-R[:,1]*ARM; q['Handle']=(HA[i],h-HA[i][:,1]*g[i]); H.append(h)
        sl=t+T@np.array([-1.5,.5,0]); ta,_=reach(sl,h,HA[i][:,1],gs[i] if pt is None or hl[i]<.02 else .5*gs[i]+.5*pt); tau.append(float(ta)); pt=float(ta)
    tau=np.array(gs,float) if HILT else gauss(np.array(tau)[:,None],1.2)[:,0]
    for i,q in enumerate(Q): T,t=q['Torso']; sl=t+T@np.array([-1.5,.5,0]); X_.append(H[i]+HA[i][:,1]*tau[i]); d=unit(X_[i]-sl); w=float(sm(hl[i])); dl.append(unit(L[i]*(1-w)+d*w+1e-6))
    miss=np.zeros(n+1)
    for _ in range(6): # the arm's twist moves its ball joint: aim again from the real one
        RL=along(np.array(dl),RL0,'arm',el)
        for i,q in enumerate(Q):
            T,t=q['Torso']; R=RL[i]; u=abs(R[1,1])*(not HILT); p=(t+T@np.array([-1,.5,0])+R@np.array([-.5,0,0]))*u+(t+T@np.array([-1.5,.5,0]))*(1-u)+T@SLIP(-R[:,1]@T,-1); w=float(sm(hl[i])); dl[i]=unit(L[i]*(1-w)+unit(X_[i]-p)*w+1e-6); e=X_[i]-(p-R[:,1]*ARM); m=np.linalg.norm(e); miss[i]=m*w; q['Left Arm']=(R,p-R[:,1]*.5+e*w*min(1,.38/max(m,1e-6)))
    return off,miss
ST_={}; CL2={}
def onto(Q,q0,f0=0): # a loop solved on its own lands a hair off the stance: turn every frame by the same local amount
    E={x:(Q[f0][x][0].T@q0[x][0],q0[x][1]-Q[f0][x][1]) for x in('Right Arm','Left Arm','Handle')}
    for q in Q:
        for x,(r,d) in E.items(): q[x]=(q[x][0]@r,q[x][1]+d)
    n=len(Q)-1; E={x:(*rotv(Q[0][x][0]@Q[n][x][0].T),Q[0][x][1]-Q[n][x][1]) for x in E} # and close the seam
    m_=min(30,n)
    for i in range(m_):
        w=1-float(sm(i/m_))
        for x,(ax,an,d) in E.items(): R,p=Q[n-i][x]; Q[n-i][x]=(axang(ax,an*w)@R,p+d*w)
def flat2(q): return [round(float(x),5) for p in PN for x in(*q[p][1],*np.ravel(q[p][0]))]
def k(f,A=None,B=None,L=None,**b): # one key: right arm, shaft, left arm (only matters while hl < 1)
    o={'f':f,**b}
    for n,d in(('A',A),('B',B),('L',L)):
        if d is not None: o[n]=vec(d)
    return o
def rollfix2(fr,hits,n,l1=.5,l2=12,lo=45,hi=105,win=(10,4,7,3)): # two edges: the nearer one leads
    R=np.array([q['Handle'][0] for q in fr]); H=np.array([q['Handle'][1] for q in fr])+R[:,:,1]*(TOP-.6); v=np.gradient(H,axis=0)*60; e=np.zeros(n+1); s=np.zeros(n+1)
    for i in range(n+1): Y=R[i][:,1]; u=v[i]-Y*(v[i]@Y); s[i]=np.linalg.norm(u); e[i]=math.degrees(math.atan2(-u@R[i][:,0],-u@R[i][:,2]))
    j=np.arange(n+1); w=sm((s-lo)/(hi-lo))*np.max([np.clip((j-x+win[0])/win[1],0,1)*np.clip((x+win[2]-j)/win[3],0,1) for x in hits],0); a=e.copy(); p=0.
    if w.max()<.05: return 0
    for i in j:
        a[i]=p+((e[i]-p+180)%360-180 if ONE else (e[i]-p+90)%180-90)
        if w[i]>.02: p=a[i]
    I=np.eye(n+1); D1=np.diff(I,axis=0); D2=np.diff(D1,axis=0); M=np.vstack([np.sqrt(w)[:,None]*I*3,math.sqrt(l1)*D1,math.sqrt(l2)*D2,300*I[:2],300*I[-2:]]); x=np.linalg.lstsq(M,np.concatenate([np.sqrt(w)*3*a,np.zeros(len(M)-n-1)]),rcond=None)[0]
    for i in j: fr[i]['Handle']=(fr[i]['Handle'][0]@ry(rad(x[i])),fr[i]['Handle'][1])
    return abs(np.diff(x)).max()
def channels(ks,n,P,lift=True): # body channels with the travelling foot picked up and the hips held by the planted feet
    F=np.arange(n+1.); C={}
    for ch in CH:
        r=[(x['f'],x[ch]) for x in ks if ch in x and 0<x['f']<n]; a=P[ch]; b=RDC[ch]
        if ch in('spin','flip','side'): b=round((r[-1][1] if r else a)/360)*360
        if ch in('px','pz'): C[ch]=np.full(n+1,r[0][1] if r else a); continue
        C[ch]=gauss(interp([(0,a)]+r+[(n,b)],F),.6)[:,0]; C[ch][0]=a; C[ch][-1]=b
    sp={q:np.hypot(np.gradient(C[q+'x']),np.gradient(C[q+'z'])) for q in 'rl'}
    for q,o in(('r','l'),('l','r')): u=gauss((np.clip(sp[q]*2.2,0,.34)*sm((sp[q]-sp[o]*1.05+.004)/.02))[:,None],1.2)[:,0]; u[0]=0; C[q+'y']=np.maximum(C[q+'y'],u)
    return C,F
def mk(name,ks,n,hits,c,frm=None,air=None,lunge=0,off=8,on=8,edge=True,lungeon=None,ga=GA,deep=(0,0),l2=12,aim=()): # aim = frames where the shaft may not be corrected (thrusts); deep = frames it may go through the floor
    S=ST_.get(frm); P=dict(S['ch']) if S else RDC; P=P if not S else {**P,**{x:(P[x]+180)%360-180 for x in('spin','flip','side')}}; ks=sorted(ks,key=lambda x:x['f']); C,F=channels(ks,n,P); tl={}
    dy=np.zeros(n+1)
    for q in 'rl': tl[q]=np.zeros(n+1)
    for i in range(n+1):
        o={x:C[x][i] for x in CH}; T=ry(rad(o['yaw']))@rx(rad(-o['lean']))@rz(rad(-o['roll'])); a_=d=0
        for q,s in(('r',1),('l',-1)):
            w=o[q+'f']*max(0,1-o[q+'y']/.3); h=T@np.array([s*.5,0,0]); d2=min(3,(o['x']+h[0]-o[q+'x'])**2+(o['z']+h[2]-o[q+'z'])**2); a_+=w; d+=w*(math.sqrt(4-d2)+.25*math.sqrt(d2)-2-h[1]); tl[q][i]=.25*math.sqrt(d2)*o[q+'f']
        dy[i]=min(0,d/a_) if a_>.05 else 0
    dy=gauss(dy[:,None],1.5)[:,0]; dy+=(P['y']-(C['y'][0]+dy[0]))*(1-sm(F/8)); dy*=1-sm((F-n*.7)/(n*.3))
    for q in 'rl': tl[q]=(tl[q]+((S['tl'][q] if S else 0)-tl[q][0])*(1-sm(F/8)))*(1-sm((F-n*.7)/(n*.3)))
    Z=S or Z0; V={ch:dirs([(x['f'],x[ch]) for x in ks if ch in x],n,Z[ch],Z0[ch]) for ch in 'ABL'}
    Q=[]; chs=[]; cp=[]
    for i in range(n+1):
        o={x:float(C[x][i]) for x in CH}; o['y']+=dy[i]; chs.append(dict(o)); o.update(spin=0,flip=0,side=0)
        for q in 'rl': o[q+'y']+=tl[q][i]
        Q.append(pose({x:o[x] for x in B0}))
    for q,ch in zip(Q,chs): pv=np.array([ch['px'],0,ch['pz']]); cm=comof(q); cp.append((pv+ry(rad(ch['spin']))@(cm-pv),cm))
    c1=[x[0].copy() for x in cp]
    if air:
        a,b=air; T_=(b-a)/60; A0,A1=c1[a].copy(),c1[b].copy()
        for i in range(a,b+1): t=(i-a)/60; c1[i]=A0+(A1-A0)*t/T_; c1[i][1]+=ga*t*(T_-t)/2
    fl=np.array([-99. if deep[0]<=i<=deep[1] or max(abs((chs[i][x]+180)%360-180) for x in('flip','side'))>12 else -3-(c1[i][1]-cp[i][1][1]) for i in range(n+1)]); st=np.zeros(n+1)
    for h in aim: st=np.maximum(st,14*np.exp(-((F-h)/5)**2))
    fu=lambda R:[(n,R,'full')]
    o_,miss=hold(Q,V['A'],V['B'],Z['RA'],Z['HA'],fu(Z0['RA']),fu(Z0['HA']),C['g'],C['hl'],C['gs'],V['L'],Z['RL'],fu(Z0['RL']),fl,st)
    tw=lambda ch:ry(rad(ch['spin']))@rx(rad(-ch['flip']))@rz(rad(ch['side'])); fr=[]
    for q,ch,c_,(_,c0) in zip(Q,chs,c1,cp): M=tw(ch); fr.append({x:((M@R,c_+M@(p-c0)) if x!='HumanoidRootPart' else (R,p)) for x,(R,p) in q.items()})
    rp=rollfix2(fr,hits,n,l2=l2) if edge else 0
    for f0,q0,sg in((0,S['q'] if S else RQ,1),(n,RQ,-1)): # both ends exact
        E={x:(*rotv(q0[x][0]@fr[f0][x][0].T),q0[x][1]-fr[f0][x][1]) for x in PN[1:]}
        for i in range(8):
            w=1-float(sm(i/8)); z=f0+sg*i
            for x,(ax,an,d) in E.items(): R,p=fr[z][x]; fr[z][x]=(axang(ax,an*w)@R,p+d*w)
    q=fr[c]; M=tw(chs[c]).T; ch=dict(chs[c]); q0={x:(M@q[x][0]) for x in('Right Arm','Left Arm','Handle')}
    ST_[name]=dict(ch=ch,A=-q0['Right Arm'][:,1],L=-q0['Left Arm'][:,1],B=q0['Handle'][:,1],RA=q0['Right Arm'],RL=q0['Left Arm'],HA=q0['Handle'],tl={x:tl[x][c] for x in 'rl'},q=q)
    h0=hits[0]; a_={'HitTime':h0/60,'TrailOn':(h0-on)/60,'TrailOff':(hits[-1]+off)/60,'CancelTime':c/60,'LungeOn':(lungeon if lungeon is not None else h0-on)/60,'LungeOff':hits[-1]/60,'LungeSpeed':lunge}
    if len(hits)>1: a_['HitTimes']=','.join('%.3f'%(x/60) for x in hits)
    CL2[name]=dict(frames=[flat2(q) for q in fr],attrs=a_,bspin=[0],hl=[round(float(x),3) for x in C['hl']]); print(f'{name:10}{n} f, hits {hits}, cancel {c}, corrected by {o_:.0f} deg at most, left hand misses by {(miss*(C['hl']>.97)).max():.2f} @{int((miss*(C['hl']>.97)).argmax())}, roll {rp:.0f} deg a frame')
def stance(A,B,L,g,gs): # solve the ready pose itself: RQ, Z0, RDC
    global RQ,Z0,RDC
    RDC={**{x:0. for x in CH},**rdch(0),'g':g,'hl':1.,'gs':gs}; Q=[pose({x:RDC[x] for x in B0}) for _ in range(2)]; A,B,L=map(vec,(A,B,L)); T=Q[0]['Torso'][0]; R0=arc(ADN,A)@I3; H0=arc(np.array([0,1.,0]),B)@I3; e=H0[:,2]; z=unit(np.array([0,1.,0])-B*B[1]); H0=np.stack([np.cross(B,z),B,z],1) # an edge up
    o,m=hold(Q,np.array([A,A]),np.array([B,B]),R0,H0,[],[],[g]*2,[1.]*2,[gs]*2,np.array([L,L]),arc(ADN,L)@T,[],[-3.]*2,[0]*2,ends=False); RQ=Q[0]
    Z0=dict(A=-RQ['Right Arm'][0][:,1],B=RQ['Handle'][0][:,1],L=-RQ['Left Arm'][0][:,1],RA=RQ['Right Arm'][0],HA=RQ['Handle'][0],RL=RQ['Left Arm'][0]); h=RQ['Right Arm'][1]-RQ['Right Arm'][0][:,1]*.9; l=RQ['Left Arm'][1]-RQ['Left Arm'][0][:,1]*.9; RDC['gs']=float((l-h)@Z0['B']); print(f'stance: corrected {o:.0f} deg, left hand misses by {m.max():.2f}, hands {RDC["gs"]:.2f} apart')
def follow(Q,A,B,g,loop,L=None,hl=0.,gs=2.,fl=-3.,edge=None): # ready loop, gaits, air clips: directions per frame, no keys
    n=len(Q)-1; A,B=np.array(A),np.array(B); L=np.array(L if L is not None else [-q['Left Arm'][0][:,1] for q in Q]); e_=np.array([0,1.,0]) if edge is None else -np.asarray(edge,float); z=unit(e_-B[0]*(B[0]@e_)+1e-3*E3); H0=np.stack([unit(np.cross(B[0],z)),B[0],z],1); R0=arc(-Q[0]['Right Arm'][0][:,1],A[0])@Q[0]['Right Arm'][0]; RL=[q['Left Arm'] for q in Q]
    fu=lambda R:[(n,R,'full')] if loop else []
    o,m=hold(Q,A,B,R0,H0,fu(R0),fu(H0),np.broadcast_to(g,n+1),np.broadcast_to(hl,n+1),np.broadcast_to(gs,n+1),L,RL[0][0],fu(RL[0][0]),np.broadcast_to(fl,n+1),np.zeros(n+1),ends=False,loop=loop)
    if not np.any(hl):
        for q,r in zip(Q,RL): q['Left Arm']=r
    return Q
