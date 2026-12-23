# py where.py <set> clip[:from-to] ...   which part the weapon is in, frame by frame, and where on the shaft
import sys,json,numpy as np; from h2eng import depth,BOX,PN
SP=__import__('set_'+sys.argv[1]); hb=np.array(__import__(SP.WEAPON).CLOUD,float); D=json.load(open(sys.argv[1]+'_all.json'))['clips']
for a in sys.argv[2:]:
    n,*r=a.split(':'); F=np.array(D[n]['frames']); F=F.reshape(len(F),-1,12); lo,hi=map(int,r[0].split('-')) if r else (0,len(F)-1)
    for i in range(lo,min(hi,len(F)-1)+1):
        f=F[i]; w=hb@f[7,3:].reshape(3,3).T+f[7,:3]; o=[]
        for p in range(1,7):
            R=f[p,3:].reshape(3,3); q=w
            if p in(3,4): k=np.linalg.norm(w-(f[p,:3]-R[:,1]*.9),axis=1)>.9; q=w[k]; y=hb[k,1]
            else: y=hb[:,1]
            d=(np.array(BOX[PN[p]])-abs((q-f[p,:3])@R)).min(1); j=int(d.argmax())
            if d[j]>.05: o.append(f'{PN[p]} {d[j]:.2f} at {y[j]:.1f}')
        if o: print(n,i,'; '.join(o))
