# no teleports: every stance change starts and ends exactly on its stances, and the blade never turns more than LIMIT degrees in a frame.  py snap.py katana_all.json Katana
import sys,json,numpy as np
D=json.load(open(sys.argv[1]))['clips']; N=sys.argv[2]; G=lambda n:(lambda f:f.reshape(len(f),-1,12))(np.array(D[n]['frames'])); bad=0
for n in D:
    if n.startswith(N) and '_' in n:
        a,b=n[len(N):].split('_'); F=G(n)
    elif n[-2:]=='H1' and n!=N+'H1': a,b=n[len(N):-2],None; F=G(n)
    else: continue
    Y=F[:,7,3:].reshape(-1,3,3); t=np.degrees(np.arccos(np.clip((np.einsum('nij,nij->n',Y[1:],Y[:-1])-1)/2,-1,1))); e0=abs(F[0]-G(N+a)[0]).max(); e1=abs(F[-1]-G(N+b)[0]).max() if b else 0; ok=e0<.02 and e1<.02 and t.max()<(29 if b else 63); bad+=not ok
    print(f'{n:20} {len(F)-1} f  start off {e0:.3f}  end off {e1:.3f}  fastest {t.max():.0f} deg a frame @{t.argmax()}  turned {t.sum():.0f} deg','' if ok else '  <-- BAD')
sys.exit(bad)
