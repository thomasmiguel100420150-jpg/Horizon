# how far each arm's shoulder corner is off the torso's shoulder, body lean / twist / bob, arm and leg swing. py arms.py file.json clip...
import json,sys,numpy as np
d=json.load(open(sys.argv[1])); d=d.get('clips',d)
for n in sys.argv[2:] or d:
    F=np.array(d[n]['frames']).reshape(-1,8,12); T=F[:,1]; R=T[:,3:].reshape(-1,3,3); lean=np.degrees(np.arctan2(-R[:,2,1],R[:,1,1])); yaw=np.degrees(np.arctan2(-R[:,0,2],R[:,0,0])); o='%-12s lean %3.0f..%3.0f twist %3.0f..%3.0f roll %3.0f..%3.0f y %.2f..%.2f |'%(n,lean.min(),lean.max(),yaw.min(),yaw.max(),*(lambda r:(r.min(),r.max()))(np.degrees(np.arcsin(R[:,1,0]))),T[:,1].min(),T[:,1].max())
    for p,s in((3,1),(4,-1)):
        L=F[:,p]; Q=L[:,3:].reshape(-1,3,3); v=L[:,:3]+Q@np.array([-s*.5,.5,0])-T[:,:3]-R@np.array([s,.5,0]); w=np.einsum('nij,ni->nj',R,v); a=-Q[:,:,1]; b=np.einsum('nij,ni->nj',R,a); o+=' arm gap %.2f (body x %.2f..%.2f y %.2f..%.2f z %.2f..%.2f) world pitch %3.0f..%3.0f out %3.0f..%3.0f |'%(np.linalg.norm(v,axis=1).max(),*(x for k in range(3) for x in(w[:,k].min(),w[:,k].max())),*(lambda q:(q.min(),q.max()))(np.degrees(np.arctan2(-a[:,2],-a[:,1]))),*(lambda q:(q.min(),q.max()))(s*np.degrees(np.arcsin(b[:,0]))))
    for p in(5,):
        Q=F[:,p,3:].reshape(-1,3,3); a=-Q[:,:,1]; q=np.degrees(np.arctan2(-a[:,2],-a[:,1])); o+=' leg %3.0f..%3.0f'%(q.min(),q.max())
    print(o)
