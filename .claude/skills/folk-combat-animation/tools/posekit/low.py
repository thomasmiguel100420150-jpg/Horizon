import json,numpy as np
hb=np.array([[a*.25,y,b*1.6] for a in(-1,0,1) for y in(3.1,3.5,3.85,4.2,4.6) for b in(-1,-.7,-.35,0,.35,.7,1)]+[[0,y,0] for y in np.arange(-1.1,5,.2)])
D=json.load(open('hset.json'))['clips']; a=np.array(D['HammerReady']['frames'][0])
for n,c in D.items():
    F=np.array(c['frames']).reshape(-1,8,12); l=[(f[7,:3]+hb@f[7,3:].reshape(3,3).T)[:,1].min() for f in F]; print(n,'low %.2f@%d'%(min(l),np.argmin(l)),sum(x<-3.1 for x in l),'start vs stance %.3f end %.3f'%(abs(F[0].ravel()-a).max(),abs(F[-1].ravel()-a).max()))
