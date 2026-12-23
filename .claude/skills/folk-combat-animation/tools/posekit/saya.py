# py saya.py in.json out.json   the last pass: every katana clip gets the saya as part 9 (8 = an empty Handle2) (its own frame = the blade's frame when sheathed).
# At rest it hangs at the left hip (REST, torso frame). Clips that start sheathed (KatanaSheath*) or end sheathed (*_Sheath): while the blade is in,
# the saya lies on the blade's line; when the hand pulls it is yanked back along it (window); out, it swings home in EASE frames. The left hand holds it.
import sys,json,math,numpy as np
from eng import D,unit
import sayamodel as SM
REST_AT=((-1.3,-1.0,-.95),140,-55); EXIT=5; OUT=4.55; EASE=12; GRIP=1.42
def rest(m,az,el):
    b=D(az,el); dn=np.array([0,-1.,0]); Z=unit(dn-b*(b@dn)); X=np.cross(b,Z); R=np.stack([X,b,Z],1); return R,np.array(m)-R@SM.at(SM.MOUTH)
RR,RO=rest(*REST_AT)
sm=lambda x:(lambda x:x*x*(3-2*x))(np.clip(x,0,1))
def rotv(R): a=math.acos(np.clip((np.trace(R)-1)/2,-1,1)); ax=np.array([R[2,1]-R[1,2],R[0,2]-R[2,0],R[1,0]-R[0,1]]); n=np.linalg.norm(ax); return (ax/n if n>1e-9 else np.array([0,1.,0])),a
def axang(ax,a): K=np.array([[0,-ax[2],ax[1]],[ax[2],0,-ax[0]],[-ax[1],ax[0],0]]); return np.eye(3)+math.sin(a)*K+(1-math.cos(a))*K@K
def slerp(A,B,w): ax,a=rotv(B@A.T); return axang(ax,a*w)@A
def arc(a,b): a,b=unit(a),unit(b); v=np.cross(a,b); c=a@b; K=np.array([[0,-v[2],v[1]],[v[2],0,-v[0]],[-v[1],v[0],0]]); return np.eye(3)+K+K@K/(1+c) if c>-.999 else axang(unit(np.cross(a,[0,1,0])),math.pi)
def window(hl,Rl,idx,loop=False): # frames (in the order idx) while the blade is in: saya origin per frame, torso frame.
    # R6 arms are far shorter than the blade, so the draw is a snap: once the hand starts to pull, the saya is yanked back along the blade's line
    # (saya-biki) and the blade is clear EXIT frames later; then it swings home (run). Loops never pull.
    i0=idx[0]; b0=Rl[i0][:,1]; out={}; go=None
    for k,i in enumerate(idx):
        if go is None and not loop and (hl[i0]-hl[i])@b0>.06: go=k
        q=0. if go is None else sm((k-go)/EXIT)
        if q>=1: break
        out[i]=(Rl[i],hl[i]+Rl[i][:,1]*OUT*q)
    return out
def run(C,name):
    F=np.array(C['frames']); n=len(F)-1; F=F.reshape(n+1,-1,12)[:,:8]; T=F[:,1,3:].reshape(-1,3,3); t=F[:,1,:3]
    hl=np.einsum('nji,nj->ni',T,F[:,7,:3]-t); Rl=np.einsum('nji,njk->nik',T,F[:,7,3:].reshape(-1,3,3))
    S=[(RR,RO)]*(n+1); w=np.zeros(n+1); idx=list(range(n+1))
    for pre,ok in((True,name.startswith('KatanaSheath')),(False,name.endswith('_Sheath'))):
        if not ok: continue
        W=window(hl,Rl,idx if pre else idx[::-1],C.get('loop')==1); e=max(W) if pre else min(W)
        for i,v in W.items(): S[i]=v; w[i]=1
        if len(W)<=n:
            for k in range(1,EASE+1): # out: home again / in: from home to meet the tip
                i=e+k if pre else e-k
                if not 0<=i<=n: break
                q=sm(k/EASE); A,o=W[e]; S[i]=(slerp(A,RR,q),o*(1-q)+RO*q); w[i]=max(w[i],1-sm(k/(EASE*.7)))
    G=np.zeros((n+1,10,12)); G[:,:8]=F # 8 = Handle2 (none: zeros), 9 = Saya
    if name=='Katana7': # sheathed in the middle of the clip: seat frame = the stillest frame before the hit
        h=round(C['attrs']['HitTime']*60); sp=np.linalg.norm(np.diff(hl,axis=0),axis=1)+np.linalg.norm(np.diff(Rl[:,:,1],axis=0),axis=1)*2
        lo=8; seat=[i for i in range(lo,h-3) if math.acos(np.clip(Rl[i][:,1]@unit(np.array([-.9,-.31,.31])),-1,1))<math.radians(25)]
        m=min(seat or range(lo,h-3),key=lambda i:sp[i]); a0=m
        while a0>lo and math.acos(np.clip(Rl[a0-1][:,1]@Rl[m][:,1],-1,1))<math.radians(12): a0-=1
        W=window(hl,Rl,list(range(a0,n+1))); e=max(W); print('saya seat',a0,m,'out',e,'hit',h,'seated-like',len(seat))
        for i,v in W.items(): S[i]=v; w[i]=1
        for k_ in range(1,EASE+1):
            q=sm(k_/EASE); w_=1-sm(k_/(EASE*.7))
            for i,(A,o) in ((e+k_,W[e]),(a0-k_,W[a0])):
                if 0<=i<=n and i not in W: S[i]=(slerp(A,RR,q),o*(1-q)+RO*q); w[i]=max(w[i],w_)
    for i in range(n+1):
        A,o=S[i]; Rw=T[i]@A; G[i,9,:3]=t[i]+T[i]@o; G[i,9,3:]=Rw.ravel()
        if w[i]>0: # the left hand on the saya, a little behind the mouth if it can't reach further
            b=Rw[:,1]; base=G[i,9,:3]; piv=t[i]+T[i]@np.array([-1,.5,0]); d=np.clip((piv-base)@b-SM.MOUTH,.12,1.3)
            for _ in range(3):
                tg=base+b*(SM.MOUTH+d); 
                if np.linalg.norm(tg-piv)<=GRIP or d>=1.3: break
                d+=.15
            RL=F[i,4,3:].reshape(3,3); v=unit(np.array([-.5,-1.4,0])); R2=arc(RL@v,tg-piv)@RL; R2=slerp(RL,R2,w[i])
            G[i,4,3:]=R2.ravel(); G[i,4,:3]=piv+R2@np.array([-.5,-.5,0])
    C['frames']=np.round(G.reshape(n+1,-1),5).tolist(); C['saya']=True
if __name__=='__main__':
    d=json.load(open(sys.argv[1]))
    for n,C in d['clips'].items():
        if (n.startswith('Katana') or n=='Draw_Katana') and 'only' not in C and len(C['frames'][0])==96: run(C,n)
    json.dump(d,open(sys.argv[2],'w'))
