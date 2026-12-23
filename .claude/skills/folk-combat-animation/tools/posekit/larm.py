import json,numpy as np,math,sys
C=json.load(open(sys.argv[1] if len(sys.argv)>1 else 'hset.json'))['clips']; G=json.load(open('clips.json'))['clips']
def an(R): return math.degrees(math.acos(np.clip((np.trace(R)-1)/2,-1,1)))
for n,c in [(k,v) for k,v in C.items() if 'only' not in v and not k.endswith('Ready')]+[(k,G[k]) for k in('Great1','Great3')]:
    F=np.array(c['frames']).reshape(len(c['frames']),8,12); N=len(F)-1; A=F[:,4,3:].reshape(-1,3,3); T=F[:,1,3:].reshape(-1,3,3); H=F[:,7,3:].reshape(-1,3,3)
    L=np.array([T[i].T@A[i] for i in range(N+1)]); Y=-L[:,:,1]
    ax=np.array([math.degrees(math.acos(np.clip(Y[i]@Y[i+1],-1,1))) for i in range(N)])
    ro=[]
    for i in range(N):
        D=L[i+1]@L[i].T; w=np.array([D[2,1]-D[1,2],D[0,2]-D[2,0],D[1,0]-D[0,1]]); s=np.linalg.norm(w); a=math.atan2(s/2,(np.trace(D)-1)/2); w=w/s*a if s>1e-9 else w*0; ro.append(math.degrees(w@Y[i]))
    ro=np.array(ro); sh=np.array([T[i].T@(F[i,4,:3]+A[i][:,1]*.5-F[i,1,:3])-np.array([-1.5,.5,0]) for i in range(N+1)]); sd=np.linalg.norm(np.diff(sh,axis=0),axis=1)
    hand=F[:,4,:3]-A[:,:,1]; B=H[:,:,1]; q=F[:,7,:3]; al=((hand-q)*B).sum(1); off=np.linalg.norm(hand-q-B*al[:,None],axis=1)
    acc=np.abs(np.diff(ax)); t=lambda a,k=4:' '.join(f'{a[i]:.0f}@{i}' for i in np.argsort(-np.abs(a))[:k])
    print(f'{n:11} axis {t(ax)} | roll total {np.abs(ro).sum():.0f} top {t(ro)} | jerk {t(acc,3)} | shoulder off max {np.linalg.norm(sh,axis=1).max():.2f}@{np.linalg.norm(sh,axis=1).argmax()} step {sd.max():.2f}@{sd.argmax()}')
    if n[:6]=='Hammer' and n in('Hammer1','Hammer3','Hammer4'): print('     off-hand gap to haft:',' '.join(f'{i}:{off[i]:.1f}' for i in range(0,min(N,52),3)))
