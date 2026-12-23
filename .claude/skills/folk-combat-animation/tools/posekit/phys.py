# finds every stretch in the air (body or sword) and says how far it is from a real throw: g in studs/s2, worst miss from the parabola, crouch before, sink after. py phys.py file.json...
import json,sys,numpy as np,math
B=np.array([[a,b,c] for a in(-.5,.5) for b in(-1,1) for c in(-.5,.5)])
def runs(m):
    o=[];s=None
    for i,x in enumerate([*m,False]):
        if x and s is None: s=i
        if not x and s is not None: o.append((s,i-1)); s=None
    return o
def fit(y): # least squares parabola
    t=np.arange(len(y))/60; p=np.polyfit(t,y,2); return -2*p[0],float(np.abs(np.polyval(p,t)-y).max())
def com(F): return (F[:,1,:3]*.4+F[:,2,:3]*.1+(F[:,3,:3]+F[:,4,:3])*.1+(F[:,5,:3]+F[:,6,:3])*.15)
if __name__=='__main__':
    seen=set()
    for fn in sys.argv[1:]:
        for n,c in json.load(open(fn))['clips'].items():
            if n in seen: continue
            F=np.array(c['frames']); 
            if F.ndim!=2 or len(F)<12: continue
            seen.add(n); F=F.reshape(len(F),8,12); ft=np.array([min((f[p,:3]+B@f[p,3:].reshape(3,3).T)[:,1].min() for p in(5,6)) for f in F]); C=com(F)
            out=[]
            for a,b in runs(ft>-2.8):
                if b-a<5: continue
                g,e=fit(C[a:b+1,1]); up=F[a:b+1,1,3:].reshape(-1,3,3)[:,1,1].min(); out.append(f'AIR {a}-{b} rise {C[a:b+1,1].max()-C[a,1]:.1f} g {g:.0f} miss {e:.2f} crouch {C[0,1]-C[max(0,a-14):a+1,1].min():.2f} land {C[0,1]-C[b:b+14,1].min():.2f}'+(' FLIP' if up<-.3 else ''))
            H=F[:,7,3:].reshape(-1,3,3); gr=np.minimum(np.linalg.norm(F[:,3,:3]-F[:,3,3:].reshape(-1,3,3)[:,:,1]*.9-F[:,7,:3],axis=1),np.linalg.norm(F[:,4,:3]-F[:,4,3:].reshape(-1,3,3)[:,:,1]*.9-F[:,7,:3],axis=1))
            for a,b in runs(gr>.9):
                if b-a<5: continue
                m=F[:,7,:3]+H[:,:,1]*1.4; g,e=fit(m[a:b+1,1]); sp=[math.degrees(math.acos(np.clip(H[i,:,1]@H[i+1,:,1],-1,1))) for i in range(a,b)]; out.append(f'FLY {a}-{b} rise {m[a:b+1,1].max()-m[a,1]:.1f} g {g:.0f} miss {e:.2f} spin/f {min(sp):.0f}..{max(sp):.0f}')
            if any(c.get('fly',[0])) or np.any(np.array(c.get('bspin',[0]),float)): out.append('FLYchan max %.1f bspin %s'%(max(c.get('fly',[0])),max(np.ravel(c['bspin']),key=abs)))
            if out: print(n.ljust(11),len(F)-1,c.get('attrs',{}).get('HitTime'),'|',' | '.join(out))
