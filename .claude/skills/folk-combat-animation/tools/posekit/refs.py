# reference runs and ours as the same numbers: phase (fraction of the loop after the right leg is furthest forward) and amplitude of each joint angle in world / body space
import os
import sys,json,math,numpy as np
G_=os.path.expanduser('~/.claude/skills/roblox-gait'); sys.path.insert(0,G_); av=sys.argv; sys.argv=sys.argv[:1]; import gait as g; sys.argv=av
PN=['HumanoidRootPart','Torso','Head','Right Arm','Left Arm','Right Leg','Left Leg']
def frames(n,N=48):
    c=g.clip(n); L=c['keyframes'][-1]['t']; cy=g.cycles(c); cy=cy if isinstance(cy,int) else 1; tr=g.A.tracks(c); nl=g.A.uses_nlerp(c); F=[]
    for i in range(N):
        W=g.A.fk(g.RIG,{k:g.A.sample_track(t,L/cy*i/N,nl) for k,t in tr.items()}); F.append([list(W[k][:3])+list(np.ravel(W[k][3:])) if k in W else [0]*3+[1,0,0,0,1,0,0,0,1] for k in PN])
    return np.array(F),L/cy
def show(n,F,L):
    N=len(F); R=lambda p:F[:,p,3:].reshape(-1,3,3); T=R(1); d=lambda p:np.degrees(np.unwrap(np.arctan2(R(p)[:,2,1],R(p)[:,1,1])))
    pit=lambda p:np.degrees(np.unwrap(np.arctan2(R(p)[:,2,1],R(p)[:,1,1])))  # + = limb end forward
    sig={'rleg':pit(5),'lleg':pit(6),'rarm':pit(3),'larm':pit(4),'twist(r shoulder fwd)':np.degrees(np.arctan2(-T[:,2,0],T[:,0,0])),'roll':np.degrees(np.arcsin(T[:,1,0]))}
    f=lambda s,h:np.fft.rfft(s)[h]*2/N; ph=lambda z:(-np.angle(z)/(2*math.pi)); r0=ph(f(sig['rleg'],1)); o=[]
    for k,s in sig.items(): z=f(s,1); o.append('%s %.0f..%.0f @%.2f'%(k,s.min(),s.max(),(ph(z)-r0)%1))
    y=F[:,1,1]; z=f(y,2); lean=np.degrees(np.arctan2(-T[:,2,1],T[:,1,1])); foot=F[:,5,:3]-R(5)[:,:,1]; o.append('y %.2f..%.2f high@%.2f lean %.0f..%.0f  rfoot y low@%.2f high %.2f'%(y.min(),y.max(),((ph(z)/2-r0)%.5),lean.min(),lean.max(),(foot[:,1].argmin()/N-r0)%1,foot[:,1].max()))
    print('%-10s %.3fs '%(n,L),' | '.join(o))
    return foot
if __name__=='__main__':
    out={}
    for n in g.names():
        F,L=frames(n); show(n,F,L); out[n]=dict(frames=F.tolist(),len=L)
    for j in('gaitfix3.json','runs.json'):
        d=json.load(open(j))
        for n in('NewRun_old','NewRun','NNewRun_old','NNewRun','FreeRun'):
            if n in d: F=np.array(d[n]['frames']); show(n[:10],F,d[n]['len']); out[j[0]+n]=dict(frames=[f[:8] for f in d[n]['frames']],len=d[n]['len'])
    for k in out: out[k]['frames']=[ (f+[f[3]])[:8] for f in out[k]['frames']]
    json.dump(out,open('refs.json','w'))
