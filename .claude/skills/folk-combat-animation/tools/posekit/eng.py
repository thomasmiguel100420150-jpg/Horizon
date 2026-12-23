# pose engine: sparse key poses -> clean R6 clips (root space, x right, y up, -z forward). Hips stay quiet; chest twist, arms and legs do the work.
import numpy as np, json, math
I3=np.eye(3); rad=np.radians
def unit(v): v=np.asarray(v,float); return v/np.linalg.norm(v,axis=-1,keepdims=True)
def rx(a): c,s=math.cos(a),math.sin(a); return np.array([[1,0,0],[0,c,-s],[0,s,c]])
def ry(a): c,s=math.cos(a),math.sin(a); return np.array([[c,0,s],[0,1,0],[-s,0,c]])
def rz(a): c,s=math.cos(a),math.sin(a); return np.array([[c,-s,0],[s,c,0],[0,0,1]])
def eul(p,y,r): return ry(rad(y))@rx(rad(p))@rz(rad(r))
def uneul(R): p=math.asin(-R[1,2]); return np.degrees([p,math.atan2(R[0,2],R[2,2]),math.atan2(R[1,0],R[1,1])])
def D(az,el): a,e=rad(az),rad(el); return np.array([-math.sin(a)*math.cos(e),math.sin(e),-math.cos(a)*math.cos(e)]) # az + = left, el + = up (el > 90 = over the top, behind)
def axang(ax,t):
    x,y,z=ax; c,s=math.cos(t),math.sin(t); C=1-c
    return np.array([[c+x*x*C,x*y*C-z*s,x*z*C+y*s],[y*x*C+z*s,c+y*y*C,y*z*C-x*s],[z*x*C-y*s,z*y*C+x*s,c+z*z*C]])
def arc(a,b): # shortest rotation taking unit a to b
    c=np.cross(a,b); s=np.linalg.norm(c); 
    return I3 if s<1e-9 else axang(c/s,math.atan2(s,a@b))
def sm(u): u=np.clip(u,0,1); return u*u*(3-2*u)
def tang(t,v,mono):
    n=len(t); m=np.zeros_like(v); d=np.diff(v,axis=0)/np.diff(t)[:,None]
    for i in range(1,n-1):
        h0,h1=t[i]-t[i-1],t[i+1]-t[i]
        if mono:
            a,b=d[i-1],d[i]; ok=a*b>0; m[i]=np.where(ok,(h0+h1)*3/np.where(ok,((2*h1+h0)/np.where(ok,a,1)+(h1+2*h0)/np.where(ok,b,1)),1),0)
        else: m[i]=(d[i-1]*h1+d[i]*h0)/(h0+h1)
    return m
def interp(keys,F,mono=True): # keys [(f,value)], rests at both ends
    keys=sorted(keys,key=lambda k:k[0]); t=np.array([k[0] for k in keys],float); v=np.array([np.atleast_1d(k[1]) for k in keys],float)
    if len(t)==1: return np.repeat(v,len(F),0)
    m=tang(t,v,mono); x=np.clip(F,t[0],t[-1]); i=np.clip(np.searchsorted(t,x,side='right')-1,0,len(t)-2)
    h=t[i+1]-t[i]; u=((x-t[i])/h)[:,None]; h=h[:,None]
    return (2*u**3-3*u**2+1)*v[i]+(u**3-2*u**2+u)*h*m[i]+(3*u**2-2*u**3)*v[i+1]+(u**3-u**2)*h*m[i+1]
def gauss(v,s):
    if s<=0: return v
    r=int(3*s)+1; k=np.exp(-.5*(np.arange(-r,r+1)/s)**2); k/=k.sum(); 
    return np.stack([np.convolve(np.r_[[c[0]]*r,c,[c[-1]]*r],k,'valid') for c in v.T],1)
BL={'Sword':4.7,'Greatsword':6.3,'Dagger':2.45,'Axe':3.2}
HILT={'Sword':(-.85,.65,.6),'Greatsword':(-1.82,.9,1.72),'Dagger':(-.62,.46,.36),'Axe':(-.85,.65,.1)}
def weapon_pts(w):
    L=BL[w]; p,g,h=HILT[w]; P=[[0,y,0] for y in np.arange(p,L+.01,.22)]+[[x,g,0] for x in np.linspace(-h,h,7)]
    if w=='Axe': P+=[[0,y,z] for y in(2.3,2.8) for z in(-.9,-.45,.4)]
    return np.array(P)
BOX={'Torso':(1,1,.5),'Head':(.6,.6,.6),'Right Arm':(.5,1,.5),'Left Arm':(.5,1,.5),'Right Leg':(.5,1,.5),'Left Leg':(.5,1,.5)}
def depth(P,R,t,h,pad=0): q=np.abs((P-t)@R); return float(np.min(np.array(h)+pad-q,1).max())
LIMB=np.array([[x,y,z] for x in(-.46,0,.46) for y in np.linspace(-.95,.75,8) for z in(-.46,0,.46)])
LIMBL=LIMB[LIMB[:,1]<.2]
SC={'yaw':0,'pitch':0,'roll':0,'x':0,'y':0,'z':0,'spin':0,'flip':0,'rx':.6,'rz':.3,'ry':0,'rt':-10,'lx':-.6,'lz':-.3,'ly':0,'lt':10,'hy':0,'hp':0,'two':0,'sf':0,'su':0,'si':0,'lsf':0,'fly':0,'bspin':0}
LEAD={'yaw':1.5,'pitch':1,'roll':1,'z':2,'rx':2.5,'rz':2.5,'ry':2.5,'rt':2.5,'lx':2.5,'lz':2.5,'ly':2.5,'lt':2.5,'left':-1}
def guard_of(fr): # channels + exact frames of a stance, from its part CFrames
    from rend import parts
    p=parts(fr); T,t=p['Torso']; a=uneul(T); g={'frame':p,'yaw':a[1],'pitch':a[0],'roll':a[2],'x':t[0],'y':t[1],'z':t[2]}
    for k,n in(('r','Right Leg'),('l','Left Leg')):
        R,c=p[n]; s=c-R[:,1]; g[k+'x'],g[k+'y'],g[k+'z']=s[0],s[1]+3-.5*math.sqrt(max(0,1-R[1,1]**2)),s[2]; g[k+'t']=math.degrees(math.atan2(-R[2,0],R[0,0]))
        g[k+'y']=max(0,g[k+'y'])
    h=uneul(p['Head'][0]); g['hy'],g['hp']=h[1],h[0]
    g['A'],g['L'],g['H']=p['Right Arm'][0],p['Left Arm'][0],p['Handle'][0]; g['arm'],g['left'],g['blade']=-g['A'][:,1],-g['L'][:,1],g['H'][:,1]
    for k,n,s in(('R','Right Arm',1),('L','Left Arm',-1)):
        R,c=p[n]; g['s'+k]=T.T@(c+R[:,1]*.5-t)-np.array([1.5*s,.5,0])
    return g
def frames_along(d,R0,ax,marks): # d[i] unit directions of column ax*sign; transport R0 along, then spread twist so that frame f has orientation R (or edge dir) given
    sgn=-1 if ax=='arm' else 1; n=len(d); R=[R0]
    for i in range(1,n): R.append(arc(d[i-1],d[i])@R[-1])
    tw=[(0,0.)]
    for f,want,kind in marks:
        Y=sgn*R[f][:,1]
        if kind=='full': x0,x1=R[f][:,0],want[:,0]
        else: # edge: -Z of the handle faces `want`
            w=want-Y*(want@Y); 
            if np.linalg.norm(w)<.2: continue
            x0,x1=-R[f][:,2],unit(w)
        x1=unit(x1-Y*(x1@Y)); a=math.degrees(math.atan2(np.cross(x0,x1)@Y,x0@x1)); p=tw[-1][1]
        if kind=='edge2': a=min((a,a+180,a-180),key=lambda q:abs(q-p)) # either edge
        tw.append((f,p+((a-p+180)%360-180)))
    if tw[-1][0]<n-1 : tw.append((n-1,tw[-1][1]))
    t=interp(tw,np.arange(n))[:,0]
    return [axang(sgn*R[i][:,1],rad(t[i]))@R[i] for i in range(n)]
def maxsmooth(v,s,w): # grow then smooth so the clearing never under-shoots much
    n=len(v); o=np.array([v[max(0,i-w):i+w+1][np.argmax(np.linalg.norm(v[max(0,i-w):i+w+1],axis=1))] for i in range(n)]); return gauss(o,s)
CAND=sorted([(x,y,z) for x in(0,.1,.2,.3,.4) for y in(0,.12,.25) for z in(0,-.12,-.25,-.4,-.55,.15)],key=lambda c:math.sqrt(c[0]**2+(1.4*c[1])**2+c[2]**2*(1 if c[2]<0 else 2)))
ROTS=sorted([(a,b) for a in range(-48,49,8) for b in range(-48,49,8)],key=lambda c:math.hypot(*c))
def solve(clip,guard,start=None,weapon='Sword',dbg=None):
    """clip: {len, hits:[f], on, off, cancel, keys:{channel:[(f,v)]}}; start = channel dict + frames of the pose it begins on"""
    n=clip['len']; F=np.arange(n+1); G=guard; P=start or G; K=clip['keys']; C={}; pre=3 if start is None else 2
    for ch,d in SC.items():
        ks=[k for k in K.get(ch,[]) if 0<k[0]<n]
        a,b=P.get(ch,d),G.get(ch,d)
        if ch in('spin','flip','bspin'): a,b=0,(round(ks[-1][1]/360)*360 if ks else 0)
        ks=[(0,a)]+[(max(1,k[0]-LEAD.get(ch,0)),k[1]) for k in ks]+[(n,b)]
        C[ch]=gauss(interp(ks,F),.5)[:,0]
    sp={k:np.hypot(np.gradient(C[k+'x']),np.gradient(C[k+'z'])) for k in 'rl'}
    for k,j in(('r','l'),('l','r')): # a foot that travels is picked up; the one that moves less stays down
        a=np.clip(sp[k]*2.2,0,.34)*sm((sp[k]-sp[j]*1.05+.004)/.02); C[k+'y']=np.maximum(C[k+'y'],gauss(a[:,None],1.2)[:,0]); C[k+'y'][0]=P.get(k+'y',0); C[k+'y'][-1]=G[k+'y']
    V={}
    for ch in('arm','left','blade'):
        ks=[(0,P[ch])]+[(max(1,k[0]-LEAD.get(ch,0)),np.array(k[1],float)) for k in K.get(ch,[]) if 0<k[0]<n]+[(n,G[ch])]
        kk=[ks[0]] # nearly opposite directions: go round through a midpoint, or the straight line between them passes the shoulder and the arm snaps
        for a,b in zip(ks,ks[1:]):
            u0,u1=unit(a[1]),unit(b[1]); an=math.degrees(math.acos(np.clip(u0@u1,-1,1)))
            if an>100 and b[0]-a[0]>1: kk+=[((a[0]+b[0])/2,axang(unit(np.cross(u0,u1)+1e-6),rad(an/2))@u0)]
            kk.append(b)
        ks=kk
        V[ch]=unit(gauss(interp(ks,F,False),.45)); V[ch][0],V[ch][-1]=P[ch],G[ch]
    out=[]; WP=weapon_pts(weapon)
    # torso, head, legs
    S=[]
    for i in F:
        o={c:C[c][i] for c in SC}; T=eul(o['pitch'],o['yaw'],o['roll']); legs={}; gr=0; dy=0
        for k,s in(('r',1),('l',-1)): # the planted feet set the hip height: legs stay full length instead of folding into the body
            g=max(0,1-o[k+'y']/.3); hip=T@np.array([s*.5,-1,0]); d2=(o[k+'x']-hip[0]-o['x'])**2+(o[k+'z']-hip[2]-o['z'])**2
            dy+=g*(math.sqrt(max(.5,4-min(d2,3)))+.25*math.sqrt(d2)-3-hip[1]); gr+=g
        base=dy/gr if gr>.01 else 0
        S.append((o,T,base))
    auto=gauss(np.array([[s[2]] for s in S]),1.2)[:,0]
    res=[]; 
    yy=[]
    for i,(o,T,_) in enumerate(S): yy.append(min(.0,auto[i])+o['y'] if True else 0)
    yy=np.array(yy); w0=P.get('y',0)-yy[0]; w1=G.get('y',0)-yy[-1] # meet the stance's own height at the ends
    for i in F: yy[i]+=w0*(1-sm(i/8))+w1*sm((i-n*.6)/(n*.4))
    for i,(o,T,_) in enumerate(S):
        t=np.array([o['x'],yy[i],o['z']]); hd=eul(o['hp'],o['hy'],0); hp=t+T@np.array([0,1,0]); q={'Torso':(T,t),'Head':(hd,hp+hd@np.array([0,.5,0]))}
        for k,s,nm in(('r',1,'Right Leg'),('l',-1,'Left Leg')):
            hip=t+T@np.array([s*.5,-1,0]); so=np.array([o[k+'x'],-3+o[k+'y'],o[k+'z']]); v=hip-so; d=np.linalg.norm(v)
            if d>2.12: so=so+v/d*(d-2.12); v=hip-so
            y=unit(v); so=so+np.array([0,.5*math.sqrt(max(0,1-y[1]**2)),0])*(1 if o[k+'y']<.3 else .5); y=unit(hip-so); f=ry(rad(o[k+'t']))[:,0]; x=unit(f-y*(f@y))
            q[nm]=(np.stack([x,y,np.cross(x,y)],1),so+y)
        res.append(q)
    # right arm
    An=frames_along(V['arm'],P['A'],'arm',[(n,G['A'],'full')])
    sh0=np.array([P.get('sR',np.zeros(3))]); sh1=G['sR']; cen=np.array([[res[i]['Torso'][0]@np.array([1.5,.5,0])+res[i]['Torso'][1]] for i in F])[:,0]
    def ease_ends(a,b): return np.array([a*(1-sm(i/8))+b*sm((i-n*.7)/(n*.3)) for i in F])
    base=ease_ends(sh0[0],sh1)+np.array([[-C['si'][i],C['su'][i],-C['sf'][i]] for i in F])
    def armshift(side,R,pivot,base):
        fix=np.zeros((n+1,3)); nm=side+' Arm'
        for i in F:
            T,t=res[i]['Torso']; hR,ht=res[i]['Head']
            for c in CAND:
                c=np.array([c[0]*(1 if side=='Right' else -1),c[1],c[2]]); pv=pivot[i]+T@(base[i]+c); P_=(LIMB@R[i].T)+pv-R[i][:,1]*.5; 
                if depth(P_[LIMB[:,1]<.35] if True else P_,T,t,BOX['Torso'])<.1 and depth(P_,hR,ht,BOX['Head'])<.04: break
            else: c=np.array([.4*(1 if side=='Right' else -1),0,-.25])
            fix[i]=c
        fix=maxsmooth(fix,1.6,1); fix*=np.minimum(1,np.minimum(sm(F/4),sm((n-F)/6)))[:,None]
        return fix
    fix=armshift('Right',An,cen,base); pivR=np.array([cen[i]+res[i]['Torso'][0]@(base[i]+fix[i]) for i in F])
    hand=np.array([pivR[i]+An[i]@np.array([0,-1.4,0]) for i in F])
    # blade: clear of the body, then its edge faces the way it travels at each contact
    B=V['blade']; 
    def left_at(i,H):
        o=S[i][0]; T,t=res[i]['Torso']; ls=np.array(P.get('sL',np.zeros(3)))*(1-sm(i/8))+G['sL']*sm((i-n*.7)/(n*.3))
        return ls
    bfix=np.zeros((n+1,2)); 
    def rot(b,c):
        u=np.array([0,1,0]) if abs(b[1])<.9 else np.array([1,0,0]); e=unit(np.cross(u,b)); f=np.cross(b,e); v=b+e*math.tan(rad(c[0]))+f*math.tan(rad(c[1])); return unit(v)
    L=BL[weapon]
    def bpen(i,b,full=False):
        R=arc(np.array([0,1,0]),b) if b[1]>-.999 else rx(math.pi); W=WP@R.T+hand[i]; m=0
        # guard plates are tested with their real heading later; here the blade line only
        for nm in('Torso','Head','Right Leg','Left Leg'): m=max(m,depth(WP0@R.T+hand[i],*res[i][nm],BOX[nm],.06))
        a=-An[i][:,1]@b # blade folding back onto its own forearm
        tip=hand[i]+b*L; m=max(m,-2.95-tip[1]); 
        if weapon=='Axe': m=max(m,-2.9-(hand[i]+b*2.6)[1])
        return m
    WP0=np.array([[0,y,0] for y in np.arange(-.5,L+.01,.2)]) 
    for i in F:
        if 0<i<n and bpen(i,B[i])>.01:
            best=None
            for c in ROTS:
                if bpen(i,rot(B[i],c))<=.01: best=c; break
            bfix[i]=best or (0,0)
    raw=bfix.copy(); bfix=maxsmooth(bfix,1.5,1); bfix*=np.minimum(1,np.minimum(sm(F/4),sm((n-F)/5)))[:,None]
    B=np.array([rot(B[i],bfix[i]) if abs(bfix[i]).max()>.01 else B[i] for i in F])
    tips=hand+B*L; marks=[]
    if clip.get('edge',True):
        for h in clip['hits']:
            v=tips[min(n,h+1)]-tips[max(0,h-1)]; marks.append((h,v,'edge' if weapon=='Axe' else 'edge2'))
    Hn=frames_along(B,P['H'],'blade',marks+[(n,G['H'],'full')])
    # left arm, free or on the grip
    cenL=np.array([res[i]['Torso'][0]@np.array([-1.5,.5,0])+res[i]['Torso'][1] for i in F]); lb=ease_ends(np.array(P.get('sL',np.zeros(3))),G['sL'])+np.array([[0,0,-C['lsf'][i]] for i in F])
    ld=V['left'].copy(); gy={'Greatsword':-.62,'Sword':-.45,'Axe':-.6,'Dagger':0}[weapon]
    for i in F:
        tw=C['two'][i]
        if tw>.01:
            T=res[i]['Torso'][0]; g=hand[i]+B[i]*gy; lb[i]=lb[i]+np.array([0,0,-.35*tw]); pv=cenL[i]+T@lb[i]; v=g-pv; d=np.linalg.norm(v); s=T.T@(v/d)*np.clip(d-1.45,0,.6); lb[i]=lb[i]+s*tw; pv=cenL[i]+T@lb[i]
            ld[i]=unit(ld[i]*(1-tw)+unit(g-pv)*tw)
    ld[1:n]=unit(gauss(ld,.8))[1:n]
    Ln=frames_along(ld,P['L'],'arm',[(n,G['L'],'full')]); lf=armshift('Left',Ln,cenL,lb); pivL=np.array([cenL[i]+res[i]['Torso'][0]@(lb[i]+lf[i]) for i in F])
    fr=[]
    for i in F:
        q=res[i]; q['Right Arm']=(An[i],pivR[i]-An[i][:,1]*.5); q['Left Arm']=(Ln[i],pivL[i]-Ln[i][:,1]*.5); q['Handle']=(Hn[i],hand[i]); o=S[i][0]
        if o['fly']>.01 or o['bspin']%360:
            R,t=q['Handle']; mid=t+R[:,1]*L/2+np.array([0,o['fly'],0]); R=R@rx(rad(o['bspin'])); q['Handle']=(R,mid-R[:,1]*L/2)
        if o['spin'] or o['flip']:
            M=ry(rad(o['spin']))@rx(rad(o['flip'])); c=q['Torso'][1] if o['flip'] else np.zeros(3)
            if o['flip']: M=ry(rad(o['spin']))@rx(rad(o['flip'])); q={k:(M@R,ry(rad(o['spin']))@c+M@(t-c)) for k,(R,t) in q.items()}
            else: q={k:(M@R,M@t) for k,(R,t) in q.items()}
        q['HumanoidRootPart']=(I3,np.zeros(3)); fr.append(q)
    for k,(R1,t1) in G['frame'].items(): # the last frames land exactly on the stance
        if k=='HumanoidRootPart': continue
        R,t=fr[n][k]; E=R1@R.T; an=math.acos(np.clip((np.trace(E)-1)/2,-1,1)); ax=unit(np.array([E[2,1]-E[1,2],E[0,2]-E[2,0],E[1,0]-E[0,1]])+1e-12); dt=t1-t
        for i in range(max(1,n-10),n+1): w=sm((i-n+10)/10); r,q=fr[i][k]; fr[i][k]=(axang(ax,an*w)@r,q+dt*w)
    c=clip['cancel']; st={k:C[k][c] for k in SC}; st['spin']=st['flip']=st['fly']=st['bspin']=0; st['y']=yy[c]
    st.update(arm=V['arm'][c],left=ld[c],blade=B[c],A=An[c],L=Ln[c],H=Hn[c],sR=base[c]+fix[c],sL=lb[c]+lf[c])
    info={'fly':[float(x) for x in C['fly']],'bspin':[float(x) for x in C['bspin']],'bfix':float(np.abs(raw).max()),'bf':int(np.abs(raw).max(1).argmax()),'sh':float(np.linalg.norm(fix,axis=1).max()),'wr':[float(np.degrees(np.arccos(np.clip(V['arm'][i]@B[i],-1,1)))) for i in F]}
    return fr,st,info
PN=["HumanoidRootPart","Torso","Head","Right Arm","Left Arm","Right Leg","Left Leg","Handle"]
def flat(q): return [round(float(x),4) for n in PN for x in (*q[n][1],*q[n][0].reshape(9))]
