# py tip.py file.json height Clip:from-to ...   where a point on the weapon is, frame by frame: x y z, speed
import sys,json,numpy as np
D=json.load(open(sys.argv[1]))['clips']
for a in sys.argv[3:]:
    n,r=a.split(':'); x,y=map(int,r.split('-')); F=np.array(D[n]['frames']); F=F.reshape(len(F),-1,12); p=F[:,7,:3]+F[:,7,3:].reshape(-1,3,3)[:,:,1]*float(sys.argv[2]); v=np.linalg.norm(np.gradient(p,axis=0),axis=1)*60
    print(n,'  '.join(f'{i}:{p[i,0]:.1f},{p[i,1]:.1f},{p[i,2]:.1f}({v[i]:.0f})' for i in range(x,y+1)))
