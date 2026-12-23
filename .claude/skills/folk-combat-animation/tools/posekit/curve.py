# weapon-head speed frame by frame round the hit (studs/s). py curve.py clips.json [handle to head, studs]. ok = peaks within a frame of the hit and was under 70% of it 4 frames earlier
import json,sys,numpy as np
C=json.load(open(sys.argv[1]))['clips']; L=float(sys.argv[2]) if len(sys.argv)>2 else 4
for n in C:
    if 'HitTime' not in C[n]['attrs']: continue
    F=np.array(C[n]['frames']).reshape(-1,8,12); h=round(C[n]['attrs']['HitTime']*60); d=F[:,7,:3]+F[:,7,3:].reshape(-1,3,3)[:,:,1]*L; v=np.r_[0,np.linalg.norm(np.diff(d,axis=0),axis=1)*60]
    w=v[h-12:h+6]; pk=h-12+int(w.argmax()); ok=abs(pk-h)<=1 and v[h-4]<.7*w.max()
    print('ok  ' if ok else 'LOOK',n.ljust(9),'hit',h,'|',' '.join(f'{x:.0f}' for x in v[max(0,h-16):h]),'[%.0f]'%v[h],' '.join(f'{x:.0f}' for x in v[h+1:h+13]))
