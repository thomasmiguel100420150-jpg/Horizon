# the same line as tools/src/MoveTable.lua, from a clip file. py movetable.py all.json blade
import sys,json,math,numpy as np
D=json.load(open(sys.argv[1]))['clips']; B=float(sys.argv[2])
for n,c in D.items():
    a=c.get('attrs') or {}
    if 'HitTime' not in a: continue
    F=np.array(c['frames']); F=F.reshape(len(F),-1,12); R=F[:,7,3:].reshape(-1,3,3); p=F[:,7,:3]+R[:,:,1]*B*.85; h=round(a['HitTime']*60); d=p[min(len(p)-1,h+1)]-p[max(0,h-3)]; d=d/np.linalg.norm(d)
    w=sorted([(abs(v),(x if v>0 else y)+str(round(abs(v)*100))) for v,x,y in((d[0],'R','L'),(d[1],'U','D'),(-d[2],'F','B')) if abs(v)>.25],reverse=True); T=F[h,1]
    hs=', '.join('%.2f'%float(x) for x in a['HitTimes'].split(',')) if 'HitTimes' in a else '%.2f'%a['HitTime']
    print(f"{n}|{hs}|{a['CancelTime']:.2f}|{(len(F)-1)/60:.2f}|{' '.join(x[1] for x in w)}|{p[h,1]+3:.1f}|{T[1]:+.1f}|{math.degrees(math.acos(min(1,T[3:].reshape(3,3)[1,1]))):.0f}|{np.linalg.norm(np.diff(p,axis=0),axis=1).max()*60:.0f}")
