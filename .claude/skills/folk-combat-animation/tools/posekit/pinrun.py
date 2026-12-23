# The runs keep the studied motion (every rotation and its timing as authored); only the sliding goes: arms turn about the shoulder, legs about the hip.
# A leg on its hip is 2 long or shorter (pushed up into the body = bent knee): it folds while it swings forward, and is never allowed through the floor.
import json,math,sys,numpy as np
unit=lambda v:v/np.linalg.norm(v); I3=np.eye(3); FLOOR=-2.97; PN=['HumanoidRootPart','Torso','Head','Right Arm','Left Arm','Right Leg','Left Leg','Handle']
def soft(x,e): return e*np.logaddexp(0,x/e)
def circ(a,k): k=np.array(k,float); k/=k.sum(); m=len(k)//2; return sum(w*np.roll(a,j-m,0) for j,w in enumerate(k))
def scale(R,s): # rotation shrunk about its own axis
    a=math.acos(np.clip((np.trace(R)-1)/2,-1,1))
    if a<1e-6: return R
    k=np.array([R[2,1]-R[1,2],R[0,2]-R[2,0],R[1,0]-R[0,1]])/(2*math.sin(a)); K=np.array([[0,-k[2],k[1]],[k[2],0,-k[0]],[-k[1],k[0],0]]); a*=s; return I3+math.sin(a)*K+(1-math.cos(a))*K@K
def pin(F,dy=0.,fold=.6,trim=None): # F: frames x 8 x 12 (world, root at 0)
    F=F.copy(); N=len(F); R=lambda p:F[:,p,3:].reshape(-1,3,3)
    if trim: # (degrees the body is stood up, arm swing kept, arm middle moved): legs and head keep their own angles
        up,keep,to=trim; rot=lambda a:np.array([[1,0,0],[0,math.cos(a),-math.sin(a)],[0,math.sin(a),math.cos(a)]])
        for i in range(N): F[i,1,3:]=(rot(math.radians(up))@F[i,1,3:].reshape(3,3)).ravel()
        for p in(3,4):
            Q=R(p); a=np.unwrap(np.arctan2(Q[:,2,1],Q[:,1,1])); m=(a.max()+a.min())/2; k=round(m/(2*math.pi))*2*math.pi; a-=k; m-=k
            for i in range(N): F[i,p,3:]=(rot((m+math.radians(to)+(a[i]-m)*keep)-a[i])@Q[i]).ravel()
    F[:,1:7,1]+=dy; T,t=R(1),F[:,1,:3]; info={}
    F[:,2,:3]=t+np.einsum('nij,j->ni',T,[0,1,0])+np.einsum('nij,j->ni',R(2),[0,.5,0])
    for p,s in((3,1),(4,-1)): F[:,p,:3]=t+np.einsum('nij,j->ni',T,[s,.5,0])-np.einsum('nij,j->ni',R(p),[-.5*s,.5,0])
    for p,s in((5,.5),(6,-.5)):
        h=t+np.einsum('nij,j->ni',T,[s,-1,0]); Q=R(p); a=np.unwrap(np.arctan2(Q[:,2,1],Q[:,1,1])); v=(np.roll(a,-1)-np.roll(a,1)); v=(v+math.pi)%(2*math.pi)-math.pi; w=np.clip(v/v.max(),0,1)**1.5
        L=2-fold*circ(w,[1,2,3,2,1]); up=Q[:,1,1]; sole=.5*abs(Q[:,1,2])*0 # room to the floor along the leg
        room=np.where(up>.15,(h[:,1]-FLOOR)/np.maximum(up,.15),9.); L=L-soft(L-room,.03); L=np.maximum(L,1.2); L=circ(L,[1,2,1]); F[:,p,:3]=h-Q[:,:,1]*(L-1)[:,None]; info[p]=L
    F[:,7]=np.c_[F[:,3,:3]-R(3)[:,:,1]*.9,F[:,3,3:]]; return F,info
def feet(n,F,L,info):
    N=len(F)
    for p in(5,):
        Q=F[:,p,3:].reshape(-1,3,3); f=F[:,p,:3]-Q[:,:,1]; v=(np.roll(f[:,2],-1)-f[:,2])*N/L; st=f[:,1]<f[:,1].min()+.1; a=np.array([math.degrees(math.acos(np.clip((np.trace(Q[i].T@Q[(i+1)%N])-1)/2,-1,1))) for i in range(N)])
        print(f'{n:9} loop {L:.3f} foot y {f[:,1].min():.2f}..{f[:,1].max():.2f} down {st.sum()}/{N} at {np.where(st)[0].tolist()} speed {np.round(v[st],1).tolist()} leg length {info[p].min():.2f}..{info[p].max():.2f} turn {a.max():.0f} jerk {abs(a-np.roll(a,1)).max():.0f}')
TRIM=dict(NewRun=(9,.66,4),NNewRun=(8,.5,22))
if __name__=='__main__':
    G=json.load(open('gaitfix3.json')); out={}
    for n,dy in(('NewRun',float(sys.argv[1]) if len(sys.argv)>1 else 0),('NNewRun',float(sys.argv[2]) if len(sys.argv)>2 else 0)):
        F=np.array(G[n+'_old']['frames']); P,i=pin(F,dy,trim=TRIM[n]); feet(n,P,G[n]['len'],i); out[n]=dict(frames=P.tolist(),len=G[n]['len'])
    json.dump(out,open('pinrun.json','w'))
