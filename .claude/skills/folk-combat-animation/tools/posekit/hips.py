# how far each leg is off its hip, along the leg's own axes: pulled out (a gap under the torso), off centre (sideways / fore-aft), pushed in (a bent knee, hidden in the torso)
import json,sys,numpy as np
def off(F): # frames x 8 x 12 -> (2 legs, frames, 3): x, y (+ = in, - = out), z
    r=[]; T=F[:,1]; R=T[:,3:].reshape(-1,3,3)
    for p,s in((5,.5),(6,-.5)):
        L=F[:,p]; Q=L[:,3:].reshape(-1,3,3); hip=T[:,:3]+R@np.array([s,-1,0]); r.append(np.einsum('nij,ni->nj',Q,L[:,:3]+Q[:,:,1]-hip))
    return np.array(r)
if __name__=='__main__':
    C=json.load(open(sys.argv[1] if len(sys.argv)>1 else 'hset.json'))['clips']
    for n,c in C.items():
        r=off(np.array(c['frames']).reshape(-1,8,12)); f=lambda a:'%5.2f@%-3d'%(a.max(),a.max(0).argmax()); print(f'{n:13}','pulled out',f(-r[...,1]),'off centre',f(np.hypot(r[...,0],r[...,2])),'pushed in',f(r[...,1]))
