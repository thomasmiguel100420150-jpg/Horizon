import json,numpy as np,sys
d=json.load(open('katana_all0.json'))['clips']
for n in sys.argv[1:]:
    F=np.array(d[n]['frames']); G=F.reshape(len(F),-1,12); R=G[:,7,3:].reshape(-1,3,3); H=G[:,7,:3]+R[:,:,1]*5.2*.95; v=np.gradient(H,axis=0)*60; u=v-R[:,:,1]*(v*R[:,:,1]).sum(1)[:,None]
    e=np.degrees(np.arctan2(-(u*R[:,:,0]).sum(1),(u*-R[:,:,2]).sum(1))); h=round(d[n]['attrs']['HitTime']*60)
    print(n,h,[(i,int(e[i]),int(np.linalg.norm(u[i]))) for i in range(max(0,h-9),min(len(F),h+6))])
