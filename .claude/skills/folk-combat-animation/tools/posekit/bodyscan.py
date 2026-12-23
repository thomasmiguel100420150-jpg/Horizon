import sys,json,numpy as np; from h2eng import depth,BOX,PN
import katanamodel as W
hb=np.array(W.CLOUD,float); D=json.load(open(sys.argv[1]))['clips']; thr=float(sys.argv[2]) if len(sys.argv)>2 else .05
for n,c in sorted(D.items()):
    if not n.startswith('Katana') or any(s in n for s in('Ready','Water','Wind','Moon','Calm','Sheath','Walk','Run','Jump','Land','Leap','Fall','Stroll','Carry','Rest','Flick','Cork','Front','Back','Side')) and 'H1' not in n: continue
    F=np.array(c['frames']); F=F.reshape(len(F),-1,12)[:,:8]
    R=F[:,7,3:].reshape(-1,3,3); w=F[:,None,7,:3]+np.einsum('fij,kj->fki',R,hb); res={}
    for i in range(len(F)):
        for p in(1,2,5,6):
            x=float(depth(w[i],F[i,p,3:].reshape(3,3),F[i,p,:3],BOX[PN[p]]))
            if x>thr: res.setdefault(PN[p],[]).append((i,round(x,2)))
    if res: print(n,{k:(len(v),max(v,key=lambda t:t[1]),v[0][0],v[-1][0]) for k,v in res.items()})
