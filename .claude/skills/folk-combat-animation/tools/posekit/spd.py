import json,numpy as np,sys;d=json.load(open('sword_new.json'))['clips']
for n in d:
    F=np.array(d[n]['frames']);tip=F[:,84:87]+F[:,87:96].reshape(-1,3,3)[:,:,1]*4.0;v=np.linalg.norm(np.diff(tip,axis=0),axis=1)*60
    h=round(d[n]['attrs']['HitTime']*60);print(n,h,[int(x) for x in v[max(0,h-7):h+5]])
