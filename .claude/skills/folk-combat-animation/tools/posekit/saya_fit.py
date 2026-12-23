# where the saya hangs at rest (torso frame), found by trying: the least it ever touches him in every katana clip
import json,sys,itertools,numpy as np
from eng import depth,BOX,D,unit
import sayamodel as S
PNM=["HumanoidRootPart","Torso","Head","Right Arm","Left Arm","Right Leg","Left Leg"]
def rest(m,az,el):
    b=D(az,el); dn=np.array([0,-1.,0]); Z=unit(dn-b*(b@dn)); X=np.cross(b,Z); R=np.stack([X,b,Z],1); return R,np.array(m)-R@S.at(S.MOUTH)
def score(F,R,o,C):
    T=F[:,1,3:].reshape(-1,3,3); P=F[:,1,:3]; W=np.einsum('nij,jk->nik',T,R); w=P[:,None]+np.einsum('nij,kj->nki',W,C)+np.einsum('nij,j->ni',T,o)[:,None]
    out=np.zeros(len(F))
    for p in(1,3,4,5,6):
        Rp=F[:,p,3:].reshape(-1,3,3); q=np.abs(np.einsum('nki,nij->nkj',w-F[:,p,None,:3],Rp)); out=np.maximum(out,np.min(np.array(BOX[PNM[p]])-q,2).max(1))
    return out
if __name__=='__main__':
    D_=json.load(open('katana_all.json'))['clips']; C=S.cloud()
    Fs={n:np.array(c['frames'])[::3].reshape(-1,len(c['frames'][0])//12,12) for n,c in D_.items() if n.startswith('Katana') and 'only' not in c}
    best=[]
    for mx,my,mz,az,el in itertools.product((-1.2,-1.35,-1.5),(-.85,-1.0,-1.15),(-.7,-.85,-1.0,-1.15),(135,145,155,165),(-25,-40,-55,-65)):
        R,o=rest((mx,my,mz),az,el); s=np.concatenate([score(F,R,o,C) for F in Fs.values()])
        best.append((np.percentile(s,95),(s>0).mean(),s.max(),(mx,my,mz,az,el)))
    best.sort()
    for b in best[:12]: print('p95 %.2f touch %.2f max %.2f'%b[:3],b[3])
