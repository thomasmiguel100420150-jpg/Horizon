# the axe on the finished clips: deepest point in the body, lowest point, edge lead at the hit. py axlint.py clips.json
import json,sys,numpy as np,math; from h2eng import depth,BOX,PN; W_=__import__(sys.argv[2] if len(sys.argv)>2 else 'axe')
C=json.load(open(sys.argv[1]))['clips']; hb=W_.CLOUD; LN=hb[:,1].max()*.85
for n,c in C.items():
    F=np.array(c['frames']).reshape(len(c['frames']),8,12); st=1 if len(F)<170 else 6; w=[(0,0,'')]; lo=[]
    for i in range(0,len(F),st):
        W=F[i,7,:3]+hb@F[i,7,3:].reshape(3,3).T; lo.append((round(float(W[:,1].min()),2),i))
        if 'only' in c: continue
        hl=F[i,4,:3]-F[i,4,3:].reshape(3,3)[:,1]*.9; W4=W[np.linalg.norm(W-hl,axis=1)>.9] if np.linalg.norm(F[i,7,:3]-hl)<1 else W # the sword may be in the left hand: its grip is not a clash
        for p in(1,2,4,5,6): w.append((round(float(depth(W4 if p==4 else W,F[i,p,3:].reshape(3,3),F[i,p,:3],BOX[PN[p]])),2),i,PN[p]))
    w.sort(reverse=True); e=''
    if 'HitTime' in c['attrs']:
        h=round(c['attrs']['HitTime']*60); H=F[:,7,3:].reshape(-1,3,3); hd=F[:,7,:3]+H[:,:,1]*LN; v=np.gradient(hd,axis=0); e='edge off '+' '.join(f"{i-h:+d}:{math.degrees(math.acos(min(1,abs(H[i,:,2]@(u:=v[i]-H[i,:,1]*(v[i]@H[i,:,1])))/np.linalg.norm(u)))):.0f}" for i in range(h-5,h+5))
    print(f'{n:14} body {w[0]} {w[1] if len(w)>1 else ""} low {min(lo)} start {lo[0][0]} end {lo[-1][0]} {e}')
for n in [k for k in C if 'only' in C[k]]:
    F=np.array(C[n]['frames']).reshape(-1,8,12); w=[]
    for i in range(len(F)):
        W=F[i,7,:3]+hb@F[i,7,3:].reshape(3,3).T
        for k,c_ in(('Torso',(0,0,0)),('Head',(0,1.5,0)),('Left Arm',(-1.5,0,0)),('Right Leg',(.5,-2,0)),('Left Leg',(-.5,-2,0))): w.append((round(float(depth(W,np.eye(3),np.array(c_,float),BOX[k])),2),i,k))
    print(n,'vs a straight body',sorted(w,reverse=True)[:2])
for n in [k for k in C if 'HitTime' in C[k]['attrs']]:
    F=np.array(C[n]['frames']).reshape(-1,8,12); h=round(C[n]['attrs']['HitTime']*60); B=np.array([[a,b,c_] for a in(-.5,.5) for b in(-1,1) for c_ in(-.5,.5)])
    ft=[min((F[i,p,:3]+B@F[i,p,3:].reshape(3,3).T)[:,1].min() for p in(5,6)) for i in range(len(F))]; ax=[(F[i,7,:3]+hb@F[i,7,3:].reshape(3,3).T)[:,1].min() for i in range(h-1)]
    print(n,'feet lowest %.2f@%d'%(min(ft),int(np.argmin(ft))),'axe before the hit lowest %.2f@%d'%(min(ax),int(np.argmin(ax))))
