# the hammer set v3: one-handed on the shoulder. py h3.py [view:Clip ...]
from h2eng import *
def patch(a,b):
    global src; assert src.count(a)==1,(src.count(a),a); src=src.replace(a,b)
patch("    ld[1:n]=unit(gauss(ld,.8))[1:n]","    ld[1:n]=unit(gauss(ld,1.6))[1:n]; lb[1:n]=gauss(lb,1.6)[1:n]; m=np.linalg.norm(lb,axis=1,keepdims=True); lb[1:n]=(lb*np.minimum(1,.42/np.maximum(m,1e-6)))[1:n]")
patch("    for i in F:\n        tw=C['two'][i]\n","    rw=[]\n    for i in F: # how much of the grip is really in reach\n        g=hand[i]+B[i]*(C['gy'][i]-C['gr'][i]); rw.append(C['two'][i]*sm((2.15-np.linalg.norm(g-cenL[i]-res[i]['Torso'][0]@lb[i]))/.45))\n    rw=gauss(np.array(rw)[:,None],2)[:,0]\n    for i in F:\n        tw=rw[i]\n")
patch("    sp={k:np.hypot","    for jf,ja in clip.get('jolt',[]): # frame, size in degrees: two quick swings that die away\n        e=np.where(F>=jf,np.exp(-(F-jf)/4)*np.sin((F-jf)*2*math.pi/7),0)*ja; C['pitch']=C['pitch']+e*.8; C['roll']=C['roll']+e*.5; C['hp']=C['hp']-e*1.3; C['y']=C['y']-np.abs(e)*.018\n    sp={k:np.hypot")
patch("C[ch]=gauss(interp(ks,F),.5)[:,0]","C[ch]=silk(interp(ks,F,ch!='y' or not clip.get('air')),clip)[:,0]")
patch("V[ch]=unit(gauss(interp(ks,F,False),.45))","V[ch]=unit(silk(interp(ks,F,False),clip))")
patch("'lt':2.5,'left':-1}","'lt':2.5,'left':-1.5}"); patch("LEAD={'yaw':1.5,'pitch':1,","LEAD={'yaw':2.2,'pitch':1.6,")
SILK=3.6
def silk(v,clip):
    '''soft everywhere, crisp at the blow: the blur runs from .55 frames at the hit up to SILK away from it, and closes at both ends so they stay exact'''
    n=len(v)-1; i=np.arange(n+1); d=np.min([np.where(i<h,(h-i)-5,(i-h)-3) for h in clip['hits']],0); sg=np.minimum(.55+(SILK-.55)*sm(d/10),np.minimum(i,n-i)/2.2)
    L=np.array([0,.55,1,1.6,2.4,3.6,5]); G_=np.array([gauss(v,x) for x in L]); k=np.clip(np.searchsorted(L,sg,side='right')-1,0,len(L)-2); u=((sg-L[k])/(L[k+1]-L[k]))[:,None]
    return G_[k,i]*(1-u)+G_[k+1,i]*u
exec(compile(src,'eng_h5','exec'),globals()); BL['Hammer']=4.9; HILT['Hammer']=(-1.1,.3,.16)
def L_(A,E): return (A/.45,E+16) if A<25.2 else ((A+75.6)/1.8,E+8) # left arm given as a plain world direction (undoes arch.LG)
def armroll(fr,G):
    '''both arms: carried along with the chest, the roll left over spread evenly instead of flicking'''
    n=len(fr)-1
    for p in('Left Arm','Right Arm'):
        A=[q['Torso'][0].T@q[p][0] for q in fr]; R=[A[0]]
        for i in range(1,n+1): R.append(arc(A[i-1][:,1],A[i][:,1])@R[-1])
        e=math.degrees(math.atan2(np.cross(R[n][:,0],A[n][:,0])@A[n][:,1],R[n][:,0]@A[n][:,0]))
        for i in range(1,n): fr[i][p]=(fr[i]['Torso'][0]@R[i]@ry(rad(e*sm(i/n))),fr[i][p][1])
    return fr
import axe; parts=axe.parts # the greataxe took the hammer's place: same moves, both edges on the faces that lead
CL={}; ST={}
FT={'rx':1.22,'rz':.2,'rt':-32,'lx':-1.18,'lz':-.3,'lt':20}
RDY={'yaw':-8,'pitch':3,'arm':(-70,-44),'blade':(-112,-21),'two':0,'left':(62,-58),'gr':.9,'hy':0,'hp':-2,'y':-.12,**FT}
fr,_,_=run([(12,RDY),(24,RDY)],36,[18],30,G0,edge=False); GH=guard_of(flat(fr[18])); GH['gr']=.9
def q(yaw,pitch,arm,blade,two=1,gr=.2,left=None,**k):
    o={'yaw':yaw,'pitch':pitch,'arm':arm,'blade':blade,'two':two,'gr':gr,**k}
    if left: o['left']=left
    return o
B1={'rx':1.15,'rz':.5,'rt':-34,'lx':-1.05,'lz':-.6,'lt':14}
import os
SR=float(os.environ.get('SR','90')) # extra roll of the stance (the head has 4 equal sides): pick the one that leaves the least twist
R_,t_=GH['frame']['Handle']; R_=R_@ry(rad(SR)); GH['frame']['Handle']=(R_,t_); GH['H']=R_
def reroll(fr,G):
    '''the solver's roll about the haft is thrown away: least-roll path that has a striking face leading while the head is moving fast, and the stance's roll at the end'''
    n=len(fr)-1; H=[q['Handle'][0] for q in fr]; Y=np.array([h[:,1] for h in H]); hd=np.array([q['Handle'][1]+q['Handle'][0][:,1]*4.1 for q in fr]); R=[H[0]]
    for i in range(1,n+1): R.append(arc(Y[i-1],Y[i])@R[-1])
    v=np.gradient(hd,axis=0); sp=np.linalg.norm(v,axis=1); w=2*np.clip(sp/sp.max()*2.2-1,0,1)**2; a=np.zeros(n+1)
    def ang(i,x1,x0): x1=unit(x1-Y[i]*(x1@Y[i])); return math.degrees(math.atan2(np.cross(x0,x1)@Y[i],x0@x1))
    k0=int(sp.argmax())
    for i in range(n+1):
        if w[i]>0: a[i]=ang(i,v[i],-R[i][:,2])
    for rng in(range(k0+1,n+1),range(k0-1,-1,-1)):
        p=a[k0]
        for i in rng:
            if w[i]>0: a[i]=p+((a[i]-p+90)%180-90); p=a[i]
    e=ang(n,G[:,0],R[n][:,0]); best=None; I=np.eye(n+1); D1=np.diff(I,axis=0); D2=np.diff(D1,axis=0); W=np.diag(w*.5)
    M=np.vstack([D1,3*D2,W,50*I[:1],50*I[-1:]]); PI=np.linalg.pinv(M)
    for kb in(-2,-1,0,1,2):
        for m in(-1,0,1):
            b=np.concatenate([np.zeros(n),np.zeros(n-1),w*.5*(a+180*kb),[0],[50*(e+360*m)]]); t=PI@b; c=((M@t-b)**2).sum()
            if best is None or c<best[0]: best=(c,t)
    t=best[1]; t[0]=0
    for i in range(n+1): fr[i]['Handle']=(R[i]@ry(rad(t[i])),fr[i]['Handle'][1])
    return fr
def plane(az,el,v): u=D(az,el); v=np.array(v,float); return u,unit(v-(v@u)*u)
def pl(P,th): d=math.cos(rad(th))*P[0]+math.sin(rad(th))*P[1]; return (math.degrees(math.atan2(-d[0],-d[2])),math.degrees(math.asin(np.clip(d[1],-1,1)))) # a direction th degrees past contact in the swing's own plane
DONE=set(); HG={'Hammer1':(13,8),'Hammer2':(6,7),'Hammer3':(7,7),'Hammer4':(17,9),'HammerH1':(26,9),'HammerH2':(8,9)} # name: last key of the load, frames of hang
WH={'Hammer1':(7,35,2.7,2.2),'Hammer2':(4,34,3.0,2.6),'Hammer3':(7,43,1.9,1.7),'Hammer4':(17,44,3.2,2.5),'HammerH1':(25,66,2.5,2.4),'HammerH2':(37,62,2.6,2.3)} # name: from, to, how late the axe's speed comes, how late the body's (lower = leads)
def whip(fr,h,f0,f1,p,pb):
    '''same poses, new timing between f0 and f1: distance travelled ~ x^p up to the hit (top speed AT the hit), then it dies away from that same speed. The body uses the lower power, so the hips lead and the arms drag'''
    n=len(fr)-1; t=np.arange(n+1)
    def ang(M): return np.r_[0,[math.acos(np.clip((np.trace(M[i].T@M[i+1])-1)/2,-1,1)) for i in range(n)]]
    Rl=lambda a,b:[q[a][0].T@q[b][0] for q in fr]
    Sb=np.cumsum(4*ang([q['Torso'][0] for q in fr])+2*(ang([q['Right Leg'][0] for q in fr])+ang([q['Left Leg'][0] for q in fr]))+.08); Sa=np.cumsum(4*ang(Rl('Torso','Right Arm'))+4*ang(Rl('Right Arm','Handle'))+.08) # each half is timed by its own movement
    def g(p,S):
        a=.05; x=np.clip((t-f0)/(h-f0),0,1); A=S[h]-S[f0]; s=S[f0]+A*(a*x+(1-a)*x**p); v=A*(a+(1-a)*p)/(h-f0); B=S[f1]-S[h]; q=max(1.2,v*(f1-h)/B); y=np.clip((t-h)/(f1-h),0,1)
        s=np.where(t>h,S[h]+B*(1-(1-y)**q),s); o=np.where((t<=f0)|(t>=f1),t,np.interp(s,S,t)); L={'hits':[h]}; o=o[:,None].astype(float); return np.maximum.accumulate(silk(o,L)[:,0]).clip(0,n)
    def at(f,u):
        i=min(int(u),n-1); k=u-i; M=f(fr[i])[0]*(1-k)+f(fr[i+1])[0]*k; U,_,W=np.linalg.svd(M); return U@W,f(fr[i])[1]*(1-k)+f(fr[i+1])[1]*k
    def rel(a,b): return lambda q:(q[a][0].T@q[b][0],q[a][0].T@(q[b][1]-q[a][1]))
    ga,gb=g(p,Sa),g(pb,Sb); out=[]
    for i in t:
        o={k:at(lambda q,k=k:q[k],gb[i]) for k in fr[0] if k not in('Right Arm','Left Arm','Handle')}
        for k,par in(('Right Arm','Torso'),('Left Arm','Torso'),('Handle','Right Arm')): R,v=at(rel(par,k),ga[i]); P,w=o[par]; o[k]=(P@R,w+P@v)
        out.append(o)
    return out
def polish(fr,hits,c,top):
    '''last pass over arms and weapon, each in its parent's space, so the hand never leaves the haft: crisp at the blow, exact at both ends and near the cancel'''
    global SILK
    n=len(fr)-1; old,SILK=SILK,top; cl={'hits':hits}
    def rot(M): v=silk(np.array(M).reshape(n+1,9),cl).reshape(n+1,3,3); U,_,W=np.linalg.svd(v); return U@W
    lo={}
    for p in('Right Arm','Left Arm'):
        T=[q['Torso'] for q in fr]; R=[T[i][0].T@fr[i][p][0] for i in range(n+1)]; s=np.array([T[i][0].T@(fr[i][p][1]+fr[i][p][0][:,1]*.5-T[i][1]) for i in range(n+1)]); lo[p]=(rot(R),silk(s,cl))
    A=[q['Right Arm'] for q in fr]; hR=rot([A[i][0].T@fr[i]['Handle'][0] for i in range(n+1)]); g=np.array([fr[i]['Handle'][0].T@(A[i][1]-A[i][0][:,1]*.9-fr[i]['Handle'][1]) for i in range(n+1)]); g=silk(g,cl) # where the hand sits on the haft
    for i in range(n+1):
        T,t=fr[i]['Torso']
        for p in lo: R=T@lo[p][0][i]; fr[i][p]=(R,t+T@lo[p][1][i]-R[:,1]*.5)
        R,q=fr[i]['Right Arm']; H=R@hR[i]; fr[i]['Handle']=(H,q-R[:,1]*.9-H@g[i])
    SILK=old; return fr
def mk(name,rows,n,h,on,off,c,frm=None,lunge=0,edge=True,jolt=(),air=False):
    rows=sorted(rows,key=lambda k:k[0])
    if name in HG:
        f,d=HG[name]; rows=[(k+d if k>f else k,v) for k,v in rows]; n,h,on,off,c=n+d,h+d,on+d,off+d,c+d; jolt=[(a+d,b) for a,b in jolt]
        if name not in DONE: DONE.add(name); w=WH[name]; WH[name]=(w[0]+d,w[1]+d,*w[2:])
    fr,st,info=run(rows,n,[h],c,GH,edge=edge,jolt=jolt,air=air) if frm is None else solve({'len':n,'hits':[h],'cancel':c,'keys':K(*rows),'jolt':jolt},GH,ST[frm],'Hammer')
    fr=armroll(fr,GH); st['A'],st['L']=fr[c]['Right Arm'][0],fr[c]['Left Arm'][0]
    if edge: fr=reroll(fr,GH['H']); st['H']=fr[c]['Handle'][0]
    if edge:
        if name in WH: fr=whip(fr,h,*WH[name])
        fr=polish(fr,[h],c,3.2); st.update(A=fr[c]['Right Arm'][0],L=fr[c]['Left Arm'][0],H=fr[c]['Handle'][0],arm=-fr[c]['Right Arm'][0][:,1],left=-fr[c]['Left Arm'][0][:,1],blade=fr[c]['Handle'][0][:,1])
    T,t=fr[c]['Torso']
    for k,p,x in(('sR','Right Arm',1.5),('sL','Left Arm',-1.5)): st[k]=T.T@(fr[c][p][1]+fr[c][p][0][:,1]*.5-t)-np.array([x,.5,0])
    for k in('sf','su','si','lsf'): st[k]=0 # already inside sR / sL: counting them again made the arm hop at every join
    ST[name]=st
    CL[name]={'fly':[0]*(n+1),'bspin':[0]*(n+1),'frames':[flat(x) for x in fr],'attrs':{'HitTime':h/60,'TrailOn':on/60,'TrailOff':off/60,'CancelTime':c/60,'LungeOn':on/60,'LungeOff':h/60,'LungeSpeed':lunge},'weapon':'Hammer'}
def spin_():
    global CL
    w,o,h,f,u,c,N=15,34,42,46,57,70,94
    BK={'rx':.72,'rz':.8,'rt':-18,'lx':-.72,'lz':-.95,'lt':8}; LW={'rx':.72,'rz':1.0,'rt':-30,'lx':-.66,'lz':-1.15,'lt':6}
    E=[(6,{'yaw':2,'pitch':-5,'left':L_(48,-40),'two':0,'spin':-20,'hy':-18}),(8.5,{'arm':(-2,-18),'blade':(14,92)}),(10,{'spin':-92,'hy':-22,'rx':.4,'rz':.2,'ry':.35,'lx':-.4,'lz':-.05,}),
     (w,{'yaw':8,'pitch':-6,'arm':(24,-24),'blade':(94,24),'left':L_(104,-20),'two':0,'gr':0,'spin':-172,'hy':-14,'hp':2,'z':.05,**BK}),
     (26,{'yaw':30,'pitch':-18,'arm':(38,4),'blade':(114,44),'left':L_(112,-18),'two':0,'spin':-178,'hy':-34,'hp':0,'z':-.08,**BK}),
     (o,{'yaw':54,'pitch':-28,'arm':(50,16),'blade':(138,52),'left':L_(136,-2),'two':0,'spin':-186,'hy':-62,'y':-.4,'hp':0,'z':-.12,**BK}),
     (37.5,{'spin':-225,'arm':(30,-4),'blade':(98,18),'two':0,'hy':-30,'rx':.42,'rz':-.05,'ry':.3,'lx':-.46,'lz':.25}),
     (h,{'yaw':4,'pitch':-12,'arm':(-6,-8),'blade':(2,-4),'left':L_(84,-30),'two':0,'gr':0,'spin':-342,'hy':-6,'hp':-2,'z':-.22,'ry':0,**LW}),
     (f,{'yaw':-34,'pitch':-5,'roll':-4,'arm':(-64,4),'blade':(-104,2),'left':L_(52,-34),'two':0,'spin':-360,'hy':4,'z':-.3,**LW}),
     (50,{'yaw':-56,'pitch':1,'roll':-7,'arm':(-112,12),'blade':(-156,20),'left':L_(44,-30),'two':0,'hy':8}),
     (u,{'yaw':-64,'pitch':3,'roll':-7,'arm':(-132,14),'blade':(-150,70),'left':L_(40,-34),'two':0,'hy':6,'z':-.26,**LW}),
     (c,{'yaw':-57,'pitch':1,'roll':-4,'arm':(-124,10),'blade':(-130,82),'left':L_(42,-44),'two':0,'z':-.2,**LW}),(82,{'yaw':-32,'pitch':2,'roll':0,'arm':(-94,-16),'blade':(-124,28),'left':(46,-44),'two':0})]
    mk('HammerH1',E,N,h,36,48,c,None,2,jolt=[(h+1,2.5)])
def rest():
    L1={'rx':1.0,'rz':1.1,'rt':-36,'lx':-.85,'lz':-.95,'lt':6}
    # 66: sink, spring, one full front flip with the axe riding behind the back, and split the floor with the whole weight
    UP0,DN,TOP=19,44,3.3; hop=lambda f:TOP*max(0,1-((f-(UP0+DN)/2)/((DN-UP0)/2))**2); TU={'rx':.55,'rz':-.35,'lx':-.55,'lz':-.1,'rt':-14,'lt':8}
    def fl(f,tuck,sp,a,b,L,p=-12,**k): return (f,{'yaw':k.pop('yaw',-8),'pitch':p,'arm':a,'blade':b,'left':L_(*L),'two':0,'gr':.8,'y':hop(f),'ry':hop(f)+tuck,'ly':hop(f)+tuck*.8,'flip':sp,**TU,**k})
    mk('HammerH2',[(8,q(-34,-12,(-76,-36),(-132,0),two=0,left=L_(26,-40),gr=.9,y=-.5,hp=6,flip=0,**B1)),(14,q(-40,-27,(-80,-22),(-146,22),two=0,left=L_(34,-34),gr=.9,y=-1.12,hp=18,flip=0,**B1)),
     (19,q(-14,8,(-30,66),(-40,130),two=0,left=L_(24,10),gr=.9,y=.1,hp=0,ry=.1,ly=.1,flip=4,rx=.8,rz=.5,lx=-.7,lz=.2)),
     fl(23,.25,-18,(-4,112),(0,176),(26,30),p=2,hp=-6),fl(28,.75,-112,(0,120),(0,206),(40,-10),p=-22,hp=-16),fl(33,.85,-222,(0,122),(0,210),(52,-24),p=-26,hp=-16),fl(38,.45,-318,(0,118),(0,204),(46,-10),p=-6,hp=-4),
     fl(41.5,.2,-352,(2,108),(0,178),(48,0),p=6,hp=4),(43.5,{'arm':(4,72),'blade':(0,118)}),(45.5,{'arm':(9,12),'blade':(0,36)}),
     (47,q(14,-30,(14,-22),(0,-2),two=0,left=L_(84,-34),gr=.2,sf=.3,y=-.5,hp=4,ry=0,ly=0,z=-.3,flip=-360,**L1)),(52,q(20,-35,(15,-26),(1,7),two=0,left=L_(112,-28),gr=.2,sf=.3,y=-.78,hp=10,z=-.36,flip=-360)),(74,q(17,-29,(14,-28),(1,4),two=0,left=L_(102,-36),gr=.2,sf=.2,y=-.6,hp=10,z=-.28,flip=-360,**L1)),(94,q(-2,-6,(-38,-32),(-42,2),two=0,left=L_(44,-56),gr=.3,y=-.24))],112,47,40,52,74,None,3,jolt=[(48,5)],air=True)
    mk('Draw_Hammer',[(12,q(-12,7,(-20,114),(-24,92),two=0,left=(64,-34),hp=4)),(20,q(-14,8,(-20,116),(-14,108),two=0,left=(64,-30),hp=4)),(34,q(-14,-4,(-64,-45),(-106,-19),two=0,left=(54,-48),gr=.9,y=-.3)),(43,q(-8,4,(-71,-42),(-113,-22),two=0,left=(58,-57),gr=.9,y=-.1))],54,20,12,30,44,edge=False); CL['Draw_Hammer']['attrs']={'SwapTime':14/60}
    # idles: head down on the floor, a breather, back up; two bounces on the shoulder
    mk('HammerRest',[(16,q(-8,2,(-8,8),(-12,84),two=0,left=(58,-50))),(32,q(-4,-9,(6,-44),(2,0),two=0,left=(64,-52),y=-.2,hp=6)),(50,q(-8,-2,(4,-44),(4,-5),two=0,left=(72,-62),y=-.1,hy=-18,hp=2)),(82,q(-6,-3,(4,-44),(4,-5),two=0,left=(72,-60),y=-.12,hy=20,hp=0)),
     (100,q(-2,-10,(8,-44),(4,-3),two=.0,left=(60,-50),y=-.28,hp=2)),(118,q(-12,4,(-26,-4),(-48,66),two=0,left=(58,-50),y=-.1)),(134,q(-11,-2,(-67,-44),(-109,-17),two=0,left=(55,-50),gr=.9,y=-.24))],158,60,20,30,100,edge=False); CL['HammerRest']['attrs']={}
    mk('HammerHeft',[(12,q(-16,6,(-52,-14),(-86,50),two=0,left=(60,-54),gr=.6,y=-.08)),(22,q(-8,-2,(-18,-42),(28,150),two=0,left=(56,-50),gr=.4,y=-.28)),(31,q(-5,4,(-15,-34),(26,138),two=0,left=(62,-58),gr=.4,y=-.1,hy=10)),(40,q(-8,0,(-18,-41),(30,150),two=0,left=(56,-52),gr=.4,y=-.24,hy=8)),(62,q(-6,3,(-16,-39),(30,148),two=0,left=(60,-57),gr=.4,y=-.14,hy=-10)),(78,q(-16,4,(-50,-18),(-84,42),two=0,left=(60,-54),gr=.6,y=-.12)),(90,q(-12,-3,(-66,-44),(-108,-17),two=0,left=(56,-50),gr=.9,y=-.28))],108,60,20,30,100,edge=False); CL['HammerHeft']['attrs']={}
    for k in('Draw_Hammer','HammerRest','HammerHeft'): CL[k]['pri']='Action'
    src=open('hset.py').read(); g={**globals()}; exec(src[src.index('def ride('):src.index("CL['HammerReady']")],g)
    CL['HammerReady']={'frames':[flat(g['ride'](i,180)) for i in range(181)],'attrs':{},'step':2,'loop':1,'pri':'Idle'}
    SH={**RDY,'yaw':-4,'arm':(-16,-40),'blade':(30,148),'gr':.4}; f2,_,_=run([(12,SH),(24,SH)],36,[18],30,G0,edge=False); SF=f2[18]; T,t=SF['Torso']
    def sh(p,b): # the stance's own arm and grip, carried over onto the walk / run
        o={k:(I3,np.zeros(3)) for k in PN}; o['Head']=(I3,np.array([0,1.5,0])); o['Left Arm']=(I3,np.array([-1.5,0,0])); o['Right Leg']=(I3,np.array([.5,-2,0])); o['Left Leg']=(I3,np.array([-.5,-2,0]))
        piv=np.array([1.5,.5,0]); M=rx(rad(p))
        for k in('Right Arm','Handle'): R,c=SF[k]; R,c=T.T@R,T.T@(c-t); o[k]=(M@R,piv+M@(c-piv))
        R,c=o['Handle']; o['Handle']=(rx(rad(b))@R@rx(rad(10))@rz(rad(-20)),c); return flat(o) # searched: 0.00 in the body on every parkour, walk and run pose
    CL['HammerCarry']={'frames':[sh(0,0)]*2,'step':60,'attrs':{},'loop':1,'pri':'Action','only':'Right Arm,Handle'}
    CL['HammerRunCarry']={'frames':[sh(4*math.sin(2*math.pi*i/16),5*math.sin(2*math.pi*i/16-.7)) for i in range(17)],'step':3,'attrs':{},'loop':1,'pri':'Action','only':'Right Arm,Handle'}
    for c in CL.values(): c.update(weapon='Hammer'); c.setdefault('bspin',[0]); c.setdefault('fly',[0])
def lights():
    BW={'rx':1.15,'rz':.65,'rt':-44,'lx':-1.0,'lz':-.45,'lt':6}; SW={'rx':1.15,'rz':.85,'rt':-30,'lx':-.95,'lz':-1.2,'lt':4}; SP={**SW,'rt':2}
    def q1(yw,p,a,b,L,**k): return {'yaw':yw,'pitch':p,'arm':a,'blade':b,'left':L_(*L),'two':0,**k}
    back=lambda a,b:[((a+b)/2+1,q1(-2,-3,(-30,-38),(-46,-6),(44,-52),gr=.4,y=-.25))]
    AB=lambda a,b:{'arm':a,'blade':b}
    def st(h,*k): return [(h+o,AB(*x)) for o,x in zip((-4,-2,2),k)]
    # the left arm aims at the target while the hammer is hauled back, then is thrown back as the chest comes round: one move each way, never across the hammer
    # 1 chop
    P=plane(-2,-6,(-.8,-.6,0)); a=lambda t:pl(P,t)
    mk('Hammer1',[(9,q1(-58,9,a(-94),a(-146),(12,-20),gr=.9,z=.28,y=-.24,**BW)),(13,q1(-72,13,a(-106),a(-172),(6,-8),gr=.8,z=.46,y=-.4,ly=.5,lz=-.6)),(17,q1(-94,19,a(-120),a(-202),(14,8),gr=.5,z=.6,y=-.34,ly=1.15,lz=-.7))]+st(23,(a(-82),a(-148)),(a(-40),a(-80)),((42,-27),(62,-15)))+
     [(23,q1(12,-17,a(2),a(-2),(66,-34),gr=.1,sf=.4,z=-.44,y=-.56,ly=0,**SW)),(27,q1(62,-22,(66,-28),(102,-12),(112,-28),gr=.2,z=-.68,y=-.68)),(32,q1(74,-22,(77,-28),(124,-9),(128,-26),z=-.7,y=-.64)),(40,q1(57,-14,(74,-28),(119,-9),(122,-32),z=-.5,y=-.42,**SW))]+back(53,62),74,23,18,29,40,None,2,jolt=[(24,2.2)])
    # 2 backhand
    P2=plane(-2,-4,(.8,.58,0)); b=lambda t:pl(P2,t)
    mk('Hammer2',[(6,q1(68,-20,(80,-30),(130,-10),(124,-24),z=-.24,y=-.6,**SW)),(11,q1(94,-27,(91,-31),(148,-10),(140,2),z=-.08,y=-1.02,**SW))]+st(17,((72,-31),(110,-14)),((36,-27),(54,-15)),(b(40),b(62)))+
     [(17,q1(-2,-5,b(2),b(-2),(74,-44),sf=.3,z=-.6,y=-.32)),(21,q1(-56,12,b(70),b(110),(30,-50),z=-.5,y=0)),(26,q1(-70,16,b(84),b(146),(14,-42),z=-.34,y=0,ly=.0)),(35,q1(-57,9,b(78),b(140),(18,-44),z=-.2,y=-.18,**SW))],70,17,12,23,35,'Hammer1',1.5,jolt=[(18,2)])
    # 3 whirl: rides the backhand's momentum all the way round on the ball of the foot, eyes snapping back to the target first, axe trailing, then let go
    P3=plane(0,-6,(-1,0,0)); c_=lambda t:pl(P3,t)
    TK={'rx':.5,'rz':.05,'rt':-20,'ry':.28,'lx':-.45,'lz':-.1,'lt':6,'ly':0}
    mk('Hammer3',[(7,q1(-58,4,c_(-88),c_(-128),(16,-24),gr=.7,z=.16,y=-.34,spin=-10,hy=-2,**BW)),(7.5,q1(-80,9,c_(-106),c_(-168),(4,0),gr=.7,z=.4,y=-.5,spin=-18,hy=0,**{**BW,'ly':.8,'lz':-.6})),(12,q1(-68,2,c_(-100),c_(-158),(26,-18),gr=.8,z=.1,y=-.46,spin=22,hy=-26,**{**TK,'rx':.8,'rz':.3})),(16,q1(-66,-2,c_(-104),c_(-170),(60,-16),gr=.8,z=0,y=-.34,spin=104,hy=-58,**TK)),
     (20,q1(-64,-4,c_(-106),c_(-176),(84,-16),gr=.8,z=-.08,y=-.28,spin=205,hy=62,**TK)),(24,q1(-58,-6,c_(-98),c_(-172),(92,-20),gr=.7,z=-.2,y=-.4,spin=300,hy=44,**{**SW,'rt':-16,'lz':-.7,'ly':.25}))]+[(25.5,AB(c_(-78),c_(-146))),(27.5,AB(c_(-38),c_(-78))),(31,AB(c_(44),c_(70)))]+
     [(29,q1(12,-10,c_(4),c_(0),(100,-26),gr=.2,sf=.4,z=-.46,y=-.6,spin=352,hy=8,ly=0,**{**SW,'rt':-16})),(33,q1(66,-12,c_(72),c_(114),(122,-28),gr=.1,z=-.62,y=-.6,spin=362,hy=0)),(39,q1(80,-10,c_(84),c_(138),(138,-28),z=-.62,y=-.54,spin=360,**SP)),(48,q1(71,-7,c_(78),c_(128),(130,-34),z=-.48,y=-.42,spin=360,**SP))]+back(62,72),84,29,20,35,48,'Hammer2',2,jolt=[(30,2.4)])
    # 4 slam: one arm whirls it over the head, front foot off the floor, stomp and bury it; the floor kicks back
    mk('Hammer4',[(10,q1(14,4,(24,72),(34,98),(86,-30),gr=.8,z=0,y=-.1,**BW)),(17,q1(-18,13,(0,112),(0,182),(30,-6),gr=.9,z=.36,y=-.04,hp=8,**BW)),(24,q1(-30,25,(0,124),(0,217),(22,34),gr=.8,z=.62,y=.14,hp=15,ry=.16,ly=1.3,lz=-.55)),
     (26,AB((1,108),(0,180))),(27.5,{'y':.42,'ry':.42,'ly':.75}),(28,AB((4,66),(0,114))),(30,AB((8,6),(0,32))),
     (31.5,q1(16,-30,(10,-24),(0,-6),(72,-40),gr=.1,sf=.4,z=-.6,y=-.6,hp=2,ly=0,ry=0,**{**SW,'lz':-1.35})),(34,AB((12,-21),(1,6))),(38,q1(24,-36,(13,-28),(1,2),(108,-30),gr=.1,sf=.4,z=-.68,y=-.82,hp=8)),(54,q1(19,-27,(12,-26),(1,-2),(92,-42),gr=.2,sf=.2,z=-.5,y=-.54,hp=8,**{**SW,'lz':-1.35})),(73,q1(-2,-6,(-38,-34),(-42,1),(40,-58),gr=.3,y=-.24))],92,31,25,35,54,'Hammer3',2.5,jolt=[(32,4.5)])
if __name__=='__main__':
    lights(); spin_(); rest(); json.dump({'clips':CL,'weapons':{'Hammer':parts}},open(os.environ.get('OUT','hset.json'),'w'))
    hb=np.array([[a*.7,y,b*1.15] for a in(-1,0,1) for y in(3.4,4.1,4.8) for b in(-1,-.5,0,.5,1)]+[[0,y,0] for y in np.arange(-.9,3.4,.25)])
    def hin(F_):
        w=(0,0,'')
        for i in range(len(F_)):
            W=F_[i,7,:3]+hb@F_[i,7,3:].reshape(3,3).T
            for p in(1,2,4,5,6): d_=depth(W,F_[i,p,3:].reshape(3,3),F_[i,p,:3],BOX[PN[p]]); w=max(w,(round(d_,2),i,PN[p]))
        return w
    HP=np.array([[a*.78,y,b*1.24] for a in(-1,1) for y in(3.3,4.9) for b in(-1,0,1)])
    for n,c in CL.items():
        F_=np.array(c['frames']).reshape(len(c['frames']),8,12); N=len(F_)-1; m=[]
        for p in range(1,8): a=[math.degrees(math.acos(np.clip((np.trace(F_[i,p,3:].reshape(3,3).T@F_[i+1,p,3:].reshape(3,3))-1)/2,-1,1))) for i in range(N)]; m.append('%s%.0f@%d'%(PN[p].replace('Right ','r').replace('Left ','l')[:5],max(a),np.argmax(a)))
        low=[(F_[i,7,:3]+HP@F_[i,7,3:].reshape(3,3).T)[:,1].min() for i in range(N+1)]
        l=lint({**c,'attrs':{'CancelTime':N/60}}); print(f'{n:9}',{k:'%.2f@%d'%v for k,v in l.items() if v[0]>.1},hin(F_),'low %.2f@%d |'%(min(low),np.argmin(low)),' '.join(m))
    names=list(CL); S=190
    def sheet_(v):
        W=Image.new('RGB',(10*S,len(names)*S))
        for r,n in enumerate(names):
            c=CL[n]; nn=len(c['frames'])-1; h=-1
            if 'HitTime' in c['attrs']: h=round(c['attrs']['HitTime']*60); cc=round(c['attrs']['CancelTime']*60); fs=[0,h//3,round(h*.6),h-4,h-2,h,h+2,h+5,cc,(cc+nn)//2]
            else: fs=np.linspace(0,nn,10).round().astype(int)
            for k,i in enumerate(fs): im=shot(c['frames'][i],v,S,15.5,v!='front'); ImageDraw.Draw(im).text((3,2),f'{n} f{i}'+(' HIT' if i==h else ''),fill=(220,0,0)); W.paste(im,(k*S,r*S))
        W.save(f'h3_{v}.png')
    for v in sys.argv[1:]: sheet_(v)
