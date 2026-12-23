# does the cutting edge lead? py edge.py file.json [clip prefix]   angle between the head's travel (square to the shaft) and the nearer edge (+-Z of the Handle), through the live part of the swing
import sys,json,math,numpy as np
D=json.load(open(sys.argv[1]))['clips']
for n,c in D.items():
    a=c['attrs']
    if 'HitTime' not in a: continue
    F=np.array(c['frames']).reshape(-1,8,12); R=F[:,7,3:].reshape(-1,3,3); H=F[:,7,:3]+R[:,:,1]*4; h=round(a['HitTime']*60); o=[]
    for i in range(round(a['TrailOn']*60),min(len(F)-1,round(a['TrailOff']*60)+1)):
        v=(H[min(i+1,len(F)-1)]-H[i-1])*30; y=R[i][:,1]; v=v-y*(v@y); s=np.linalg.norm(v); z=R[i][:,2]@v/max(s,1e-6); o.append((i-h,round(math.degrees(math.acos(min(1,abs(z))))),'+-'[int(z<0)],round(s)))
    print(f'{n:9} hit {h}: '+' '.join(f'{k:+d}:{g}{q}({s})' for k,g,q,s in o))
