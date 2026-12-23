# Runs authored straight on the joints (user: "runs a lil goofy, arms detaching a lil much as well"): every limb stays on its socket, the planted foot moves at exactly the run speed,
# the swing leg folds (pushed up into the hip = bent knee), arms hang at the ends and whip through. runs.json: 8-part frames. py runs.py
import json,math,numpy as np
from scipy.interpolate import CubicHermiteSpline,PchipInterpolator
rad=math.radians; unit=lambda v:v/np.linalg.norm(v); I3=np.eye(3)
def rx(a): c,s=math.cos(a),math.sin(a); return np.array([[1,0,0],[0,c,-s],[0,s,c]])
def ry(a): c,s=math.cos(a),math.sin(a); return np.array([[c,0,s],[0,1,0],[-s,0,c]])
def rz(a): c,s=math.cos(a),math.sin(a); return np.array([[c,-s,0],[s,c,0],[0,0,1]])
GROUND=-2.9
RUN=dict( # degrees and studs. phase 0 = right foot lands
  NewRun =dict(v=25.7,n=33,lean=19,nod=2,twist=13,roll=3,y=-.36,bob=.17,z=-.16,front=30,back=44,kick=62,reach=50,fold=1.36,head=.75,arm=52,arm_mid=6,out=9,out_sw=3,yaw=13,lag=.04),
  NNewRun=dict(v=27.6,n=32,lean=29,nod=2,twist=10,roll=3,y=-.5 ,bob=.13,z=-.3 ,front=32,back=46,kick=66,reach=50,fold=1.32,head=.8 ,arm=9 ,arm_mid=-58,out=14,out_sw=3,yaw=4,lag=.04),
  FreeRun=dict(v=30.0,n=32,lean=22,nod=2,twist=15,roll=3,y=-.4 ,bob=.2 ,z=-.2 ,front=31,back=46,kick=68,reach=52,fold=1.34,head=.75,arm=58,arm_mid=4,out=8,out_sw=3,yaw=14,lag=.04))
def torso(p,u): # u = phase 0..1
    w=2*math.pi*u; mid=2*math.pi*(u-p['d']/2); R=ry(rad(p['twist'])*math.cos(mid+math.pi*0+.0)*1)@rx(rad(-p['lean']+p['nod']*math.cos(2*mid)))@rz(rad(p['roll'])*math.cos(mid)*0+rad(p['roll'])*math.sin(w)); return R,np.array([0,p['y']-p['bob']*math.cos(2*mid),p['z']])
def leg(p,s,u): # angle (+ = forward), length
    U=u%1; d=p['d']
    if U<=d: return None
    return float(p['A'](U)),float(p['Ln'](U))
def build(n,p):
    N=p['n']; T=N/60; per=p['v']*T
    p['d']=.1
    for _ in range(6): # contact time: the foot sweeps front -> back at the run speed, hip height from the body
        hip=[]
        for e in(0,p['d']): R,t=torso(p,e); hip.append((t+R@np.array([.5,-1,0]))[1]-GROUND)
        sweep=hip[0]*math.tan(rad(p['front']))+hip[1]*math.tan(rad(p['back'])); p['d']=sweep/per
    d=p['d']; R0,t0=torso(p,0); h0=t0+R0@np.array([.5,-1,0]); z0=h0[2]-(h0[1]-GROUND)*math.tan(rad(p['front'])); p['z0']=z0
    def stance(u): R,t=torso(p,u); h=t+R@np.array([.5,-1,0]); f=np.array([h[0]+.02,GROUND,z0+per*u]); v=f-h; return math.degrees(math.atan2(-v[2],-v[1])),math.hypot(v[1],v[2])
    e=1e-3; a0,l0=stance(0); a1,l1=stance(d); s0=(stance(e)[0]-a0)/e; s1=(a1-stance(d-e)[0])/e; m0=(stance(e)[1]-l0)/e; m1=(l1-stance(d-e)[1])/e; p['st']=stance
    W=1-d; X=lambda f:d+W*f
    kt=[d,X(.16),X(.48),X(.83),1.]; kv=[a1,-p['kick'],4,p['reach'],a0]; sl=[s1,0,(p['reach']+p['kick'])/(W*.67)*1.25,0,s0]; p['A']=CubicHermiteSpline(kt,kv,sl)
    lt=[d,X(.2),X(.45),X(.72),1.]; lv=[l1,1.75,p['fold'],1.62,l0]; p['Ln']=CubicHermiteSpline(lt,lv,[m1*.3,-1.2,0,1.2,m0*.3])
    fr=[]
    for i in range(N):
        u=i/N; R,t=torso(p,u); q={'Torso':(R,t)}; mid=2*math.pi*(u-d/2)
        tw=p['twist']*math.cos(mid); H=ry(rad(-tw*.8))@R@rx(rad(p['lean']*p['head'])); H=R@(R.T@H); q['Head']=(H,t+R@np.array([0,1,0])+H@np.array([0,.5,0]))
        for k,s,o in(('Right Leg',1,0),('Left Leg',-1,.5)):
            U=(u+o)%1; h=t+R@np.array([.5*s,-1,0]); a,l=p['st'](U) if U<=d else (float(p['A'](U)),float(p['Ln'](U))); l=min(l,2.)
            y=np.array([0,math.cos(rad(a)),math.sin(rad(a))]); f=unit(R[:,0]*.5+np.array([.5,0,0])); x=unit(f-y*(f@y)); q[k]=(np.stack([x,y,np.cross(x,y)],1),h-y*(l-1))
        for k,s,o in(('Right Arm',1,.5),('Left Arm',-1,0)): # with the opposite leg
            c=math.cos(2*math.pi*(u+o-p['reachu']-p['lag'])); g=math.sin(2*math.pi*(u+o-p['reachu']-p['lag']))
            a=p['arm_mid']+p['arm']*(c+.06*math.cos(3*math.acos(max(-1,min(1,c))))) # the hang at the ends
            Y=ry(rad(s*(p['yaw']*max(0,c)-0*g)))
            Rb=ry(rad(tw*.35)); A=Rb@Y@rx(rad(a))@rz(rad(s*(p['out']+p['out_sw']*c*-1))); q[k]=(A,t+R@np.array([s,.5,0])-A@np.array([-.5*s,.5,0]))
        q['HumanoidRootPart']=(I3,np.zeros(3)); A=q['Right Arm']; q['Handle']=(A[0],A[1]-A[0][:,1]*.9); fr.append(q)
    return fr
PN=['HumanoidRootPart','Torso','Head','Right Arm','Left Arm','Right Leg','Left Leg','Handle']
if __name__=='__main__':
    out={}
    for n,p in RUN.items():
        p['reachu']=.9; fr=build(n,p); F=np.array([[np.r_[q[k][1],q[k][0].ravel()] for k in PN] for q in fr]); out[n]=dict(frames=[[r.tolist() for r in f] for f in F],len=p['n']/60,Foot=p['v']); N=len(F)
        o=[]
        for k in(3,4,5,6,1,2): Q=F[:,k,3:].reshape(-1,3,3); a=np.array([math.degrees(math.acos(np.clip((np.trace(Q[i].T@Q[(i+1)%N])-1)/2,-1,1))) for i in range(N)]); o.append('%s %.0f/%.0f'%(PN[k][:7],a.max(),abs(a-np.roll(a,1)).max()))
        low=[min((F[i,k,:3]+F[i,k,3:].reshape(3,3)@np.array([x,-1,z]))[1] for x in(-.5,.5) for z in(-.5,.5)) for k in(5,6) for i in range(N)]; leg=F[:,5,:3]-F[:,5,3:].reshape(-1,3,3)[:,:,1]
        print(n,'loop %.3f contact %.2f (%.1f frames) deepest foot corner %.2f toe y max %.2f'%(N/60,p['d'],p['d']*N,min(low),leg[:,1].max()),'| turn/jerk',' '.join(o))
    json.dump(out,open('runs.json','w'))
