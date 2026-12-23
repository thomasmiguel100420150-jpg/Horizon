import sys,json,numpy as np; from silk import rvec
D=json.load(open(sys.argv[1]))['clips']
for n in sys.argv[2:]:
    C=D[n]; G=np.array(C['frames']); G=G.reshape(len(G),-1,12); a=C['attrs']; h=[round(float(x)*60) for x in str(a.get('HitTimes') or a['HitTime']).split(',')]; c=round(a['CancelTime']*60); s=np.linalg.norm(rvec(G[:,7,3:].reshape(-1,3,3)),axis=1)
    print(n,'cancel',c,' '.join(f'[{x:.0f}]' if i+1 in h else f'{x:.0f}' for i,x in enumerate(s) if i<c+6))
