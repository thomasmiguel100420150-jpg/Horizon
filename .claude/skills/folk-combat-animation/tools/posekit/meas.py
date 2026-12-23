import json,sys,numpy as np
d=json.load(open(sys.argv[1])); d=d.get('clips',d) if isinstance(d,dict) else d
for nm,c in sorted(d.items()):
    if not nm.startswith('Katana') or any(s in nm for s in('Sheath','Ready','Water','Wind','Moon','Calm')) and 'H1' not in nm and '_' in nm: continue
    F=np.array(c['frames']); n=F.shape[0]; F=F.reshape(n,-1,12)
    R=F[:,1,3:].reshape(n,3,3); yaw=np.degrees(np.unwrap(np.arctan2(-R[:,0,2],R[:,2,2]))) if False else np.degrees(np.unwrap(np.arctan2(R[:,0,2],R[:,2,2])))
    # feet relative to the root, xz travel
    ft=[]
    for p in(5,6):
        rel=F[:,p,:3]-F[:,0,:3]; ft.append(np.abs(np.diff(rel[:,[0,2]],axis=0)).sum())
    print(f"{nm:18s} n={n:3d} torsoYaw range {np.ptp(yaw):6.1f}  foot travel R {ft[0]:5.1f} L {ft[1]:5.1f}")
