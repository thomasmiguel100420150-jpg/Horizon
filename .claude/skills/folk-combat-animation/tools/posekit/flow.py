# py flow.py <set> [tip]   the combo as the game chains it: tip speed every 2nd frame (hits in []), and where a fast blade does not lead with its edge
import sys,json,numpy as np
S=__import__('set_'+sys.argv[1]); D=json.load(open(sys.argv[1]+'_all.json'))['clips']; tip=S.BLADE*.95
C=[n for n in D if 'HitTime' in (D[n]['attrs'] or {})]; L=[n for n in C if n[-2]!='H']
def data(n):
    F=np.array(D[n]['frames']); F=F.reshape(len(F),-1,12); R=F[:,7,3:].reshape(-1,3,3); H=F[:,7,:3]+R[:,:,1]*tip; v=np.gradient(H,axis=0)*60; u=v-R[:,:,1]*(v*R[:,:,1]).sum(1)[:,None]; s=np.linalg.norm(u,axis=1); e=np.degrees(np.arccos(np.clip(-(u*R[:,:,2]).sum(1)/np.maximum(s,1e-6),-1,1)))
    return F,np.linalg.norm(v,axis=1),s,e
for n in C:
    F,sp,s,e=data(n); a=D[n]['attrs']; h=[round(float(x)*60) for x in str(a.get('HitTimes',a['HitTime'])).split(',')]; c=round(a['CancelTime']*60); N=c+1 if n in L else len(F)
    bad=[(i,int(s[i]),int(e[i])) for i in range(N) if s[i]>55 and e[i]>35]
    print(n,'hits',h,'cancel',c,'peak %d @%d'%(sp[:N].max(),sp[:N].argmax())); print('   ',' '.join(f'[{int(sp[i])}]' if any(abs(i-x)<1 for x in h) else str(int(sp[i])) for i in range(0,N) if i%2==0 or i in h)); bad and print('    edge not leading:',' '.join('%d:%d/%d'%b for b in bad))
