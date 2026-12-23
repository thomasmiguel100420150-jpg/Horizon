# two short katanas, one in each hand, both in reverse grip. unarmed.py's channels for the body; arms and blades are keyed as directions; frames carry a 9th part, Handle2 (the left blade).
# py akimbo.py  ->  akimbo.json (moves in akimbo_moves.py, weapon in twinkatana.py)
import sys,os,json; ARGS=sys.argv[1:]; sys.argv=sys.argv[:1]
_s=open('unarmed.py',encoding='utf8').read(); _s=_s[:_s.index("if __name__=='__main__' and")]
# the set's stance: upright, side on, blades lying back along both forearms: left hand in front as the guard, right hand low by the hip
_n="RD_=dict(x=0,y=-.1,z=0,lean=3,yaw=-22,roll=0,hp=-1,hy=0,rp=2,ro=16,rw=10,lp=46,lo=2,lw=-16,rf=1,rx=.82,rz=.42,ry=.0,rt=30,lf=1,lx=-.62,lz=-.5,ly=0,lt=0)"
i=_s.index("RD_=dict("); j=_s.index("\n",i); _s=_s[:i]+_n+_s[j:]
exec(compile(_s,'unarmed','exec')); import twinkatana; from h2eng import depth,BOX
PN=PN[:8]+['Handle2']; GA=110. # gravity of an attack's flight
def grip_(s,tilt=12,out=20,roll=0): # handle in its own arm: the blade leaves the little finger's side: back, `tilt` towards the elbow, `out` to the side; edge away from the elbow
    t,o=rad(tilt),rad(out); b=np.array([s*math.sin(o)*math.cos(t),math.sin(t),math.cos(o)*math.cos(t)]); e=np.array([0,-1.,0]); e=unit(e-b*(e@b)); return np.stack([np.cross(b,-e),b,-e],1)@ry(rad(roll))
GR_={1:grip_(1,6,16),-1:grip_(-1,18,40)}
SIDES=((1,'Right Arm','Handle'),(-1,'Left Arm','Handle2'))
def blades(q,GG=None):
    for s,a,h in SIDES: R,c=q[a]; q[h]=(R@(GG or GR_)[s],c-R[:,1]*.9)
    return q
def rotv(E): # rotation matrix -> axis, angle
    an=math.acos(np.clip((np.trace(E)-1)/2,-1,1)); return unit(np.array([E[2,1]-E[1,2],E[0,2]-E[2,0],E[1,0]-E[0,1]])+1e-9),an
# ---------------------------------------------------------------- engine
CH=[*B0,'sa','sl','px','pz'] # sa sl = shoulder slid forward; px pz = the spot he pivots on
RDC={**{k:0. for k in CH},**rdch(0)}; RQ=blades(pose(RDC)); ADN=np.array([0,-1.,0])
S0_=dict(A=-RQ['Right Arm'][0][:,1],L=-RQ['Left Arm'][0][:,1],B=RQ['Handle'][0][:,1],K=RQ['Handle2'][0][:,1])
def vec(v): return unit(np.array(v,float)) if len(v)==3 else D(*v)
def back(d,s,tilt=8,out=10): return arc(ADN,vec(d))@grip_(s,tilt,out)[:,1] # the blade's resting direction for an arm direction
def plane(az,el,v): u=D(az,el); v=np.array(v,float); return u,unit(v-(v@u)*u)
def at(P,t): return math.cos(rad(t))*P[0]+math.sin(rad(t))*P[1]
def k(f,A,L,B=None,K=None,**b): # one key pose. A L = arms, B K = blades (None = lying back in the hand)
    o={'f':f,**b}
    for n,d,h,bl,s in(('A',A,'B',B,1),('L',L,'K',K,-1)):
        if d is not None: o[n]=vec(d); o[h]=back(d,s) if bl is None else vec(bl)
    return o
def wheel(side,P,ks,lead): # a hand going round and round in one plane: keys (frame, angle past contact), blade ahead of the arm by lead [(angle, degrees)]
    F=np.arange(ks[0][0],ks[-1][0]+.1,2.); a=interp(ks,F)[:,0]; n,h=('A','B') if side>0 else('L','K')
    return [{'f':float(f),n:at(P,x),h:at(P,x+float(np.interp((x+180)%360-180,*zip(*lead))))} for f,x in zip(F,a)]
def dirs(ks,n,d0,d1,sig=.45):
    ks=[(0,d0)]+sorted([x for x in ks if 0<x[0]<n],key=lambda x:x[0])+[(n,d1)]; kk=[ks[0]]
    for a,b in zip(ks,ks[1:]): # nearly opposite directions go round through a midpoint
        an=math.degrees(math.acos(np.clip(a[1]@b[1],-1,1)))
        if an>95 and b[0]-a[0]>1: kk.append(((a[0]+b[0])/2,axang(unit(np.cross(a[1],b[1])+1e-6),rad(an/2))@a[1]))
        kk.append(b)
    V=unit(gauss(interp(kk,np.arange(n+1.),False),sig)); V[0],V[-1]=d0,d1; return V
BL_=twinkatana.CLOUD; LB_=np.array([[x,y,z] for x in(-.45,0,.45) for y in np.linspace(-.95,.35,7) for z in(-.45,0,.45)])
OP=sorted([(a,z,e) for a in(0,6,12,18,26) for z in range(-60,61,10) for e in(-40,-30,-20,-10,0,10,20,30,40)],key=lambda c:math.hypot(c[0]*1.5,c[1],c[2]))
def clearb(fr,skip=(0,0),loop=False,fl=-3.0): # each blade by the smallest turn (and a little of its arm, outward) past the body, the legs, the other arm and the floor; eased in and out
    for s,a,h in SIDES:
        oa='Left Arm' if s>0 else 'Right Arm'
        def out(q,o):
            T,t=q['Torso']; M=T@rz(rad(s*o[0]))@T.T; R,c=q[a]; p=c+R[:,1]*.5; R2=M@R; c2=p-R2[:,1]*.5; H=M@q[h][0]; y=H[:,1]; b=axang(R2[:,0],rad(o[2]))@axang(R2[:,1],rad(o[1]))@y; return (R2,c2),(arc(y,b)@H,c2-R2[:,1]*.9)
        def bad(q,o,f):
            (R,c),(H,g)=out(q,o); W=g+BL_@H.T; m=max(depth(W,*q[x],BOX[x]) for x in('Torso','Head','Left Leg','Right Leg',oa)); m=max(m,depth(W[np.linalg.norm(W-g,axis=1)>.9],R,c,BOX[a])); return m if skip[0]<=f<=skip[1] else max(m,fl-W[:,1].min())
        need=[]; last=(0,0,0)
        for f,q in enumerate(fr):
            if bad(q,(0,0,0),f)<.04: last=(0,0,0)
            else: c=[o for o in OP if bad(q,o,f)<.02]; last=min(c,key=lambda o:math.hypot(o[0]*1.5,o[1],o[2])+.6*math.hypot(o[0]-last[0],o[1]-last[1],o[2]-last[2])) if c else last
            need.append(last)
        v=np.array(need,float); n=len(v)
        if not v.any(): continue
        if loop: v=maxsmooth(np.r_[v[:-1],v[:-1],v],1.8,2)[n-1:2*n-1]; v[-1]=v[0]
        else: v=maxsmooth(v,1.8,2)*np.minimum(1,np.minimum(sm(np.arange(n)/4),sm((n-1-np.arange(n))/6)))[:,None]
        for q,o in zip(fr,v): q[a],q[h]=out(q,o)
    return fr
def rollfix(fr,h,hits,n,lo=45,hi=105,l1=.5,l2=12): # the cutting edge leads while the blade is quick, and turns over slowly between the cuts
    R=np.array([q[h][0] for q in fr]); H=np.array([q[h][1] for q in fr])+R[:,:,1]*2.4; v=np.gradient(H,axis=0)*60; e=np.zeros(n+1); s=np.zeros(n+1)
    for i in range(n+1): Y=R[i][:,1]; u=v[i]-Y*(v[i]@Y); s[i]=np.linalg.norm(u); e[i]=math.degrees(math.atan2(-u@R[i][:,0],-u@R[i][:,2])) # turn about Y that brings the edge (-Z) onto the travel
    j=np.arange(n+1); w=sm((s-lo)/(hi-lo))*(np.max([np.clip((j-x+(12 if len(hits)==1 else 8))/4,0,1)*np.clip((x+(9 if len(hits)==1 else 5)-j)/3,0,1) for x in hits],0) if hits else 0*s); a=e.copy(); p=0.
    if w.max()<.05: return 0
    for i in j:
        a[i]=p+((e[i]-p+180)%360-180)
        if w[i]>.02: p=a[i]
    I=np.eye(n+1); D1=np.diff(I,axis=0); D2=np.diff(D1,axis=0); best=None
    for off in(0,360,-360): # end on the stance's own roll, whichever way round is nearer
        M=np.vstack([np.sqrt(w)[:,None]*I*3,math.sqrt(l1)*D1,math.sqrt(l2)*D2,300*I[:2],300*I[-2:]]); b=np.concatenate([np.sqrt(w)*3*a,np.zeros(len(D1)+len(D2)+2),[300*off]*2]); x=np.linalg.lstsq(M,b,rcond=None)[0]; r=np.linalg.norm(M@x-b)
        if best is None or r<best[0]: best=(r,x)
    x=best[1]
    for i in j: fr[i][h]=(fr[i][h][0]@ry(rad(x[i])),fr[i][h][1])
    return abs(np.diff(x)).max()
ST_={}; CL2={}
def flat2(q): return [round(float(x),5) for p in PN for x in(*q[p][1],*np.ravel(q[p][0]))]
def mk(name,ks,n,hits,c,frm=None,air=None,lunge=0,off=8,on=8,edge=True,skip=(0,0),cut=(1,-1),lungeon=None,ga=GA,hh=None,l2=12):
    S=ST_.get(frm); P=S['ch'] if S else RDC; F=np.arange(n+1.); C={}; ks=sorted(ks,key=lambda x:x['f'])
    for ch in CH:
        r=[(x['f'],x[ch]) for x in ks if ch in x and 0<x['f']<n]; a=P[ch]; b=RDC[ch]
        if ch in('spin','flip','side'): b=round((r[-1][1] if r else a)/360)*360
        if ch in('px','pz'): C[ch]=np.full(n+1,r[0][1] if r else a); continue
        C[ch]=gauss(interp([(0,a)]+r+[(n,b)],F),.6)[:,0]; C[ch][0]=a
    sp={q:np.hypot(np.gradient(C[q+'x']),np.gradient(C[q+'z'])) for q in 'rl'}; tl={}
    for q,o in(('r','l'),('l','r')): u=gauss((np.clip(sp[q]*2.2,0,.34)*sm((sp[q]-sp[o]*1.05+.004)/.02))[:,None],1.2)[:,0]; u[0]=0; C[q+'y']=np.maximum(C[q+'y'],u); tl[q]=np.zeros(n+1) # a foot that travels is picked up
    dy=np.zeros(n+1)
    for i in range(n+1): # the planted feet set the height of the hips
        o={x:C[x][i] for x in CH}; T=ry(rad(o['yaw']))@rx(rad(-o['lean']))@rz(rad(-o['roll'])); g=d=0
        for q,s in(('r',1),('l',-1)):
            w=o[q+'f']*max(0,1-o[q+'y']/.3); h=T@np.array([s*.5,0,0]); d2=min(3,(o['x']+h[0]-o[q+'x'])**2+(o['z']+h[2]-o[q+'z'])**2); g+=w; d+=w*(math.sqrt(4-d2)+.25*math.sqrt(d2)-2-h[1]); tl[q][i]=.25*math.sqrt(d2)*o[q+'f']
        dy[i]=min(0,d/g) if g>.05 else 0
    dy=gauss(dy[:,None],1.5)[:,0]; d0=P['y']-(C['y'][0]+dy[0]); dy+=d0*(1-sm(F/8)); dy*=1-sm((F-n*.7)/(n*.3)); t0={q:(S['tl'][q] if S else 0)-tl[q][0] for q in 'rl'}
    for q in 'rl': tl[q]=(tl[q]+t0[q]*(1-sm(F/8)))*(1-sm((F-n*.7)/(n*.3)))
    Z=S or {**S0_,'RA':RQ['Right Arm'][0],'RL':RQ['Left Arm'][0],'HA':RQ['Handle'][0],'HL':RQ['Handle2'][0]}
    V={ch:dirs([(x['f'],x[ch]) for x in ks if ch in x],n,Z[ch],S0_[ch]) for ch in 'ALBK'}
    R_={g:frames_along(V[d],Z[g],kd,[(n,RQ[p][0],'full')]) for g,d,kd,p in(('RA','A','arm','Right Arm'),('RL','L','arm','Left Arm'),('HA','B','blade','Handle'),('HL','K','blade','Handle2'))}
    raw=[]; sh=np.zeros((n+1,2)); cp=[]
    for i in range(n+1):
        o={x:float(C[x][i]) for x in CH}; o['y']+=dy[i]; ch=dict(o); o.update(spin=0,flip=0,side=0)
        for q in 'rl': o[q+'y']+=tl[q][i]
        Q=pose(o); raw.append((Q,ch)); T,t=Q['Torso']
        for j,(s,R) in enumerate(((1,R_['RA'][i]),(-1,R_['RL'][i]))): # the arm keeps out of the chest: the shoulder slides forward, .4 at most
            for x in(0,.1,.2,.3,.4):
                p=t+T@np.array([s*1.5,.5,-x])
                if depth(LB_@R.T+p-R[:,1]*.5,T,t,BOX['Torso'])<.12: break
            sh[i,j]=x
    sh=gauss(np.stack([np.array([sh[max(0,i-2):i+3,j].max() for i in range(n+1)]) for j in(0,1)],1),1.6)*(1-sm((F-n*.75)/(n*.25)))[:,None]
    sh+=((S['sh'] if S else 0)-sh[0])[None]*(1-sm(F/6))[:,None]
    for i,(Q,ch) in enumerate(raw):
        T,t=Q['Torso']
        for s,a,h in SIDES:
            R,H=(R_['RA'][i],R_['HA'][i]) if s>0 else(R_['RL'][i],R_['HL'][i]); x=sh[i,0 if s>0 else 1]+ch['sa' if s>0 else 'sl']; u=abs(R[1,1]); p=(t+T@np.array([s,.5,-x])+R@np.array([s*.5,0,0]))*u+(t+T@np.array([s*1.5,.5,-x]))*(1-u) # hanging arm: on its ball joint; level arm: beside the shoulder
            if i==n or(i==0 and not S): p=RQ[a][1]+RQ[a][0][:,1]*.5
            Q[a]=(R,p-R[:,1]*.5); Q[h]=(H,Q[a][1]-R[:,1]*.9)
        pv=np.array([ch['px'],0,ch['pz']]); cm=comof(Q); cp.append((pv+ry(rad(ch['spin']))@(cm-pv),cm))
    c1=[x[0].copy() for x in cp]
    if air: # one parabola between the last frame on the floor and the first one back
        a,b=air; T_=(b-a)/60; A0,A1=c1[a].copy(),c1[b].copy()
        for i in range(a,b+1): t=(i-a)/60; c1[i]=A0+(A1-A0)*t/T_; c1[i][1]+=ga*t*(T_-t)/2
    tw=lambda ch:ry(rad(ch['spin']))@rx(rad(-ch['flip']))@rz(rad(ch['side'])); fr=[]
    for (Q,ch),c_,(_,c0) in zip(raw,c1,cp): W=tw(ch); fr.append({x:((W@R,c_+W@(p-c0)) if x!='HumanoidRootPart' else (R,p)) for x,(R,p) in Q.items()})
    fr=clearb(clearb(fr,skip),skip); rp=[rollfix(fr,h,(hits if hh is None else hh[0 if s>0 else 1]),n,l2=l2) if edge and s in cut else 0 for s,a,h in SIDES]
    if S: # meet the last cut's cancel pose exactly
        E_={x:(*rotv(S['q'][x][0]@fr[0][x][0].T),S['q'][x][1]-fr[0][x][1]) for x in PN[1:]}
        for i in range(8):
            w=1-float(sm(i/8))
            for x,(ax,an,d) in E_.items(): R,p=fr[i][x]; fr[i][x]=(axang(ax,an*w)@R,p+d*w)
    q=fr[c]; w=tw(raw[c][1]).T; ST_[name]=dict(ch=raw[c][1],A=-w@q['Right Arm'][0][:,1],L=-w@q['Left Arm'][0][:,1],B=w@q['Handle'][0][:,1],K=w@q['Handle2'][0][:,1],RA=w@q['Right Arm'][0],RL=w@q['Left Arm'][0],HA=w@q['Handle'][0],HL=w@q['Handle2'][0],sh=sh[c],tl={x:tl[x][c] for x in 'rl'},q=q)
    h0=hits[0]; a_={'HitTime':h0/60,'TrailOn':(h0-on)/60,'TrailOff':(hits[-1]+off)/60,'CancelTime':c/60,'LungeOn':(lungeon if lungeon is not None else h0-on)/60,'LungeOff':hits[-1]/60,'LungeSpeed':lunge}
    if len(hits)>1: a_['HitTimes']=','.join('%.3f'%(x/60) for x in hits)
    CL2[name]=dict(frames=[flat2(q) for q in fr],attrs=a_,bspin=[0],**({'hh':hh} if hh else {})); print(f'{name:12}{n} f, hits {hits}, cancel {c}, extra blade roll at most {rp[0]:.0f} / {rp[1]:.0f} deg a frame')
if __name__=='__main__':
    exec(compile(open('akimbo_moves.py').read(),'moves','exec')); moves(); rest()
    if not ARGS: travel()
    json.dump({'clips':CL2,'weapons':{'Akimbo':twinkatana.parts}},open('akimbo.json','w')); print(len(CL2),'clips')
