import json,sys,numpy as np
C=json.load(open(sys.argv[1]))['clips']; P=["Root","Torso","Head","RArm","LArm","RLeg","LLeg","Axe"]
L=[k for k in C if 'HitTime' in C[k]['attrs'] and k[-2]!='H']
for a,b in zip(L,L[1:]):
    c=round(C[a]['attrs']['CancelTime']*60); x,y=[np.array(q).reshape(8,12) for q in(C[a]['frames'][c],C[b]['frames'][0])]
    print(a,b,' '.join('%s %.2fst %.1fdeg'%(P[p],np.linalg.norm(x[p,:3]-y[p,:3]),np.degrees(np.arccos(np.clip((np.trace(x[p,3:].reshape(3,3).T@y[p,3:].reshape(3,3))-1)/2,-1,1)))) for p in range(1,8)))
