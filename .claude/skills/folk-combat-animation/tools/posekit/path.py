import json,numpy as np
d=json.load(open('katana_all.json'))['clips']
for n in('Katana1','Katana2'):
    print(n,d[n]['attrs'].get('HitTimes') or d[n]['attrs']['HitTime'])
    for i in range(0,32,2):
        F=np.array(d[n]['frames'][i]).reshape(-1,12); R=F[7,3:].reshape(3,3); tip=F[7,:3]+R[:,1]*5.2; h=F[7,:3]; T=F[1,3:].reshape(3,3)
        print(i,'hand',np.round(h-F[1,:3],1),'tip',np.round(tip,1),'yaw',int(np.degrees(np.arctan2(T[0,2],T[2,2]))),'hipY',round(F[1,1],2))
