import json,sys,numpy as np
d=json.load(open(sys.argv[1]))['clips']; N=['root','torso','head','rarm','larm','rleg','lleg','blade','blade2']
for n in sys.argv[2:]:
    F=np.array(d[n]['frames']).reshape(len(d[n]['frames']),-1,12); o=[]
    for p in range(1,F.shape[1]):
        R=F[:,p,3:].reshape(-1,3,3); a=np.degrees(np.arccos(np.clip((np.einsum('nij,nij->n',R[1:],R[:-1])-1)/2,-1,1))); v=np.linalg.norm(np.diff(F[:,p,:3],axis=0),axis=1); o.append(f'{N[p]} {a.max():.0f}@{a.argmax()} j{abs(np.diff(a)).max():.0f} {v.max():.2f}st@{v.argmax()}')
    print(n,' | '.join(o))
