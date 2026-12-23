# blade glitches. py glitch.py all.json Name   1) inside each clip: blade turn per frame, sudden changes of it, wrist (handle in hand) jumps   2) the blends the game really makes
import sys,json,numpy as np
D=json.load(open(sys.argv[1]))['clips']; N=sys.argv[2]; G={n:np.array(c['frames']).reshape(len(c['frames']),-1,12) for n,c in D.items()}
R=lambda F,p:F[:,p,3:].reshape(-1,3,3)
ang=lambda A,B:np.degrees(np.arccos(np.clip((np.einsum('...ij,...ij->...',A,B)-1)/2,-1,1)))
def rv(M): # rotation vectors of per-frame turns
    a=np.radians(ang(M,np.eye(3))); v=np.stack([M[:,2,1]-M[:,1,2],M[:,0,2]-M[:,2,0],M[:,1,0]-M[:,0,1]],1); return np.degrees(a)[:,None]*v/np.maximum(1e-6,2*np.sin(a))[:,None]
print('clip                 arms R, L  turn/f   @   jolt  @   roll/f  @   wrist/f  @')
for n,F in G.items():
    if len(F)<4: continue
    H=R(F,7); A=R(F,3); w=rv(np.einsum('nij,nkj->nik',H[1:],H[:-1])); t=np.linalg.norm(w,axis=1); j=np.linalg.norm(np.diff(w,axis=0),axis=1); Y=H[:-1,:,1]; ro=abs((w*Y).sum(1)); W=np.einsum('nji,njk->nik',A,H); wr=ang(W[1:],W[:-1])
    a=D[n].get('attrs') or {}; hits=[round(float(x)*60) for x in str(a.get('HitTimes') or a.get('HitTime') or '').split(',') if x]
    al=[ang(R(F,p)[1:],R(F,p)[:-1]) for p in(3,4)]; print(f'{n:20} {al[0].max():3.0f}@{al[0].argmax():<3} {al[1].max():3.0f}@{al[1].argmax():<3} {t.max():5.0f} {t.argmax():4}  {j.max():5.0f} {j.argmax():4}  {ro.max():5.0f} {ro.argmax():4}   {wr.max():5.0f} {wr.argmax():4}  hits {hits}')
