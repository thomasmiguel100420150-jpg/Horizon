# real air: everything that leaves the floor or the hand falls at the same G. leap = crouch, push, parabola, landing that gives; turn = spin with constant momentum (slow open, fast tucked); throw = a sword on its own.
# needs eng.py's names (np, math, arc, axang, unit, sm, rx, interp, gauss) in the namespace it is exec'd in
G=80. # studs/s2: 2 studs up = 27 frames in the air. (Roblox's 196 looks like popcorn, true scale 28 like the moon)
BAL=1.0 # balance point of the sword, studs up from the grip
MASS={'Torso':.4,'Head':.1,'Right Arm':.1,'Left Arm':.1,'Right Leg':.15,'Left Leg':.15}; BODY_=list(MASS)
def comof(q): return sum(q[k][1]*m for k,m in MASS.items())
def apex(T): return G*(T/60)**2/8
def low(q): # lowest corner of the feet
    return min((np.array([[a,-1,b] for a in(-.5,.5) for b in(-.5,.5)])@q[k][0].T+q[k][1])[:,1].min() for k in('Right Leg','Left Leg'))
def sole(q,k): return q[k][1]-q[k][0][:,1]
def leg_to(q,k,s): # the leg from its hip to a foot that stays put (shorter than 2 studs = a bent knee: the rest of the block is up inside the hips)
    R,c=q[k]; T,t=q['Torso']; hip=t+T@np.array([.5 if k[0]=='R' else -.5,-1,0]); v=hip-s; d=np.linalg.norm(v)
    if d>2.1: s=s+v/d*(d-2.1)
    y=unit(hip-s); f=R[:,0]; x=unit(f-y*(f@y)); q[k]=(np.stack([x,y,np.cross(x,y)],1),s+y)
def turn(a,b,total,lead=14,tail=16,tuck=1.4,f0=None): # [(frame, degrees)]: a little tip before take-off, then constant momentum: the rate goes as 1/inertia, most tucked half way; the last `tail` degrees are stood out on the floor
    s=np.sign(total); t=np.arange(a,b+1); u=(t-a)/(b-a); w=1+tuck*np.sin(math.pi*u)**2; c=np.r_[0,np.cumsum((w[1:]+w[:-1])/2)]; c/=c[-1]
    return [(f0 if f0 is not None else a-7,0.)]+[(int(f),float(s*(lead+(abs(total)-lead-tail)*x))) for f,x in zip(t,c)]+[(b+9,total)]
def leap(fr,a,b,down=.7,sink=.75,tc=9,tl=5,tr=15,lean=10,drift=True):
    '''fr = list of part dicts. Feet leave the floor after frame a and touch again at b. The centre of mass follows one parabola between them; before a the hips sink `down` and drive up to exactly the take-off speed, after b they give by `sink` from exactly the landing speed'''
    n=len(fr)-1; T=(b-a)/60; v=G*T/2; soles=[{k:sole(q,k) for k in('Right Leg','Left Leg')} for q in fr]
    for i in(a,b): # the touching foot on the floor at both ends
        d=-3-low(fr[i]); fr[i]={k:(R,p+np.array([0,d if k!='HumanoidRootPart' else 0,0])) if k!='Hold' else (R,p) for k,(R,p) in fr[i].items()}
    ca,cb=comof(fr[a]),comof(fr[b]); v0=(cb[1]-ca[1])/T+v; v1=-(v0-G*T)
    for i in range(a+1,b):
        t=(i-a)/60; u=t/T; c=comof(fr[i]); w=ca+(cb-ca)*u; w[1]=ca[1]+v0*t-G*t*t/2; d=w-c
        if not drift: d[0]=d[2]=0
        fr[i]={k:(R,p+d) if k not in('HumanoidRootPart','Hold') else (R,p) for k,(R,p) in fr[i].items()}
    def herm(u,x0,x1,m0,m1): return (2*u**3-3*u**2+1)*x0+(u**3-2*u**2+u)*m0+(3*u**2-2*u**3)*x1+(u**3-u**2)*m1
    tp=max(4,round(2.6*down/v0*60)); L0=a-tp-tc; off=np.zeros(n+1); tl=max(3,round(2.4*sink/v1*60))
    for i in range(max(0,L0),a): off[i]=-down*sm((i-L0)/tc) if i<a-tp else herm((i-a+tp)/tp,-down,0,0,v0*tp/60)
    for i in range(b+1,min(n,b+tl+tr)+1): off[i]=herm((i-b)/tl,0,-sink,-v1*tl/60,0) if i<=b+tl else -sink*(1-sm((i-b-tl)/tr))
    for i in range(n+1):
        if off[i]==0: continue
        q=fr[i]; o=np.array([0,off[i],0]); k_=np.clip(-off[i]/max(down,sink),0,1); hip=q['Torso'][1]+q['Torso'][0]@np.array([0,-1,0]); ax=q['Torso'][0][:,0]; ax=unit(np.array([ax[0],0,ax[2]])) if abs(ax[1])<.9 else np.array([1.,0,0]); M=axang(ax,-rad(lean*k_)) # folds forward at the hip as it sinks
        s={k:sole(q,k) for k in('Right Leg','Left Leg')}
        for k in('Torso','Head','Right Arm','Left Arm','Handle'): R,p=q[k]; q[k]=((M@R) if k!='Head' else (axang(ax,-rad(lean*k_*.4))@R),hip+M@(p-hip)+o)
        for k in s: leg_to(q,k,s[k])
    for q in fr: # whatever is left of a tilted foot under the floor
        for k in('Right Leg','Left Leg'):
            R,p=q[k]; m=(np.array([[x,-1,z] for x in(-.5,.5) for z in(-.5,.5)])@R.T+p)[:,1].min()
            if m<-3.14: q[k]=(R,p+np.array([0,-3.14-m,0]))
    return fr
def bang(R): return math.degrees(math.atan2(R[2,1],R[1,1])) # 0 blade up, -90 at the target, in the plane the character faces
def throw(fr,a,b,turns=0,p0=None,R0=None,p1=None,R1=None,say=''):
    '''the sword between frames a and b on its own: balance point on a parabola, one steady spin. Starts and ends in the pose the hands have it in (or p/R given = balance point, rotation). turns = whole extra turns, + back over the top towards the thrower, - forward'''
    R0=fr[a]['Handle'][0] if R0 is None else R0; R1=fr[b]['Handle'][0] if R1 is None else R1; p0=fr[a]['Handle'][1]+R0[:,1]*BAL if p0 is None else np.array(p0,float); p1=fr[b]['Handle'][1]+R1[:,1]*BAL if p1 is None else np.array(p1,float)
    T=(b-a)/60; v=(p1-p0)/T; v[1]+=G*T/2; a0,a1=bang(R0),bang(R1); a1=a0+((a1-a0+180)%360-180)+360*turns; E0=rx(rad(a0)).T@R0; E1=rx(rad(a1)).T@R1; D_=E1@E0.T; an=math.acos(np.clip((np.trace(D_)-1)/2,-1,1)); ax=unit(np.array([D_[2,1]-D_[1,2],D_[0,2]-D_[2,0],D_[1,0]-D_[0,1]])+1e-9)
    if say: h=[q['Handle'][1] for q in fr]; print(f'  throw {say} {a}-{b}: leaves at {np.linalg.norm(v):.0f} (up {v[1]:.0f}), hand was doing {np.linalg.norm(h[a]-h[a-2])*30:.0f}, up {max(0,v[1])**2/2/G:.1f} studs, spin {(a1-a0)/T:.0f} deg/s, odd twist {math.degrees(an):.0f}')
    for i in range(a,b+1):
        t=(i-a)/60; R=rx(rad(a0+(a1-a0)*t/T))@axang(ax,an*t/T)@E0; p=p0+v*t; p[1]=p0[1]+v[1]*t-G*t*t/2; fr[i]['Handle']=(R,p-R[:,1]*BAL)
    return fr
def reach(fr,side,target,w): # a hand taken to a point (root space) with weight w(i); the shoulder slides up to .55 to help
    k=side+' Arm'; s=1.5 if side=='Right' else -1.5
    for i,q in enumerate(fr):
        x=w(i)
        if x<=0: continue
        R,c=q[k]; sh=c+R[:,1]*.5; g=target(i); d=g-sh; L=np.linalg.norm(d); d=d/L; R2=arc(-R[:,1],d)@R; s2=sh+d*np.clip(L-1.4,-.4,.55); E=R2@R.T; an=math.acos(np.clip((np.trace(E)-1)/2,-1,1)); ax=unit(np.array([E[2,1]-E[1,2],E[0,2]-E[2,0],E[1,0]-E[0,1]])+1e-12)
        N=axang(ax,an*x)@R; q[k]=(N,sh+(s2-sh)*x-N[:,1]*.5)
    return fr
def offfloor(fr,tip=4.1,h=-2.95,skip=(0,0)): # the blade turned up about the grip by just enough to clear the floor, eased in and out
    n=len(fr)-1; need=np.zeros(n+1)
    for i,q in enumerate(fr):
        R,p=q['Handle']; y=R[1,1]
        if p[1]+y*tip<h and not skip[0]<=i<=skip[1]: need[i]=math.asin(np.clip((h-p[1])/tip,-1,1))-math.asin(np.clip(y,-1,1))
    if need.max()<=0: return fr
    w=np.array([need[max(0,i-3):i+4].max() for i in range(n+1)]); w=np.maximum(gauss(w[:,None],1.6)[:,0],need)
    for i,q in enumerate(fr):
        if w[i]>1e-4:
            R,p=q['Handle']; b=R[:,1]; ax=np.cross(b,[0,1,0]); L=np.linalg.norm(ax)
            if L>1e-3: g=q['Right Arm'][1]-q['Right Arm'][0][:,1]*.9; M=axang(ax/L,w[i]); q['Handle']=(M@R,g+M@(p-g))
    return fr
if __name__=='__main__': # a ball-park check: 30 frames of air at this G is 2.5 studs
    assert abs(80*.25/8-2.5)<1e-9
