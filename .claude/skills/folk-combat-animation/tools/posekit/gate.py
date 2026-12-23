# one pass / fail over a whole set. py gate.py <set> all.json      exit code 1 = something is out. Limits = what shipped on the greataxe and colossal axe
import sys,json,math,numpy as np; from h2eng import depth,BOX,PN
c_only=lambda c:'only' in c
def main(name,path):
    SP=__import__('set_'+name); W=__import__(SP.WEAPON); hb=np.array(W.CLOUD,float); top=hb[:,1].max()*.85; D=json.load(open(path))['clips']; bad=[]; info=[]
    B=np.array([[a,b,c] for a in(-.5,.5) for b in(-1,1) for c in(-.5,.5)]); Fs={n:np.array(c['frames']).reshape(len(c['frames']),-1,12) for n,c in D.items()}; rdy=Fs[SP.NAME+'Ready'][0]
    ang=lambda x,y:math.degrees(math.acos(max(-1,min(1,(np.trace(x.reshape(3,3).T@y.reshape(3,3))-1)/2))))
    def lim(n,what,v,m,worse=1):
        if (v-m)*worse>0: bad.append(f'{n}: {what} {v:.2f} (limit {m})')
    def one(n,c,a,F,j,tag):
        R=F[:,j,3:].reshape(-1,3,3); w=F[:,None,j,:3]+np.einsum('fij,kj->fki',R,hb); low=w[:,:,1].min(1); hit=round(a['HitTime']*60) if 'HitTime' in a else None; hits=[round(float(x)*60) for x in a['HitTimes'].split(',')] if 'HitTimes' in a else [hit]; hits=c['hh'][j-7] if 'hh' in c else hits
        if 'only' in c: return
        if n in getattr(SP,'AIR',()): pass # only ever played up in the air
        elif hit is None: lim(n,'weapon under the floor'+tag,low.min(),-3.35,-1)
        else: # a cut may start with the weapon still buried by the last slam
            lim(n,'weapon under the floor before the hit'+tag,low[int(np.argmax(low>-3.35)):hit-1].min(),-3.35,-1); lim(n,'weapon too deep'+tag,low.min(),-4.3,-1)
        ft=min((F[i,p,:3]+B@F[i,p,3:].reshape(3,3).T)[:,1].min() for i in range(len(F)) for p in(5,6)); j==7 and lim(n,'feet under the floor',ft,-3.6,-1)
        worst=0; arm=0; at=0; deep=0
        for i in range(0,len(F),1 if len(F)<200 else 6):
            for p in(1,2,5,6):
                x=float(depth(w[i],F[i,p,3:].reshape(3,3),F[i,p,:3],BOX[PN[p]]))
                if x>worst: worst,at=x,i
            k=0
            for p in(3,4): # the shaft over the fist + the head; the fist itself is the grip
                A=F[i,p,3:].reshape(3,3); hand=F[i,p,:3]-A[:,1]*.9; q=w[i][np.linalg.norm(w[i]-hand,axis=1)>.9]; L=(q-F[i,p,:3])@A; k=max(k,float(np.min(np.array([.5,1,.5])-abs(L),1).max()) if len(L) else 0)
            arm+=k>.12; deep=max(deep,k)
        lim(n,f'weapon in the body{tag} @{at}',worst,.125); lim(n,'frames with the weapon in an arm'+tag,arm,2)
        if getattr(SP,'SMOOTH',0): lim(n,'weapon deep in an arm'+tag,deep,.2)
        if c.get('loop'): lim(n,'loop seam',float(abs(F[0]-F[-1]).max()),.03)
        if hit is not None:
            H=F[:,j,:3]+R[:,:,1]*top; v=np.gradient(H,axis=0)*60; e=0; pk=0
            for i in {i for h in hits for i in range(max(1,h-8 if len(hits)==1 else h-2),min(len(F)-1,h+(4 if len(hits)==1 else 2)))}:
                y=R[i][:,1]; u=v[i]-y*(v[i]@y); s=np.linalg.norm(u); pk=max(pk,s)
                if s>60 and getattr(SP,'EDGE',True) and n not in getattr(SP,'NOEDGE',()): z=R[i][:,2]@u/s; e=max(e,math.degrees(math.acos(min(1,abs(z) if not getattr(SP,'ONE_EDGE',0) else max(-1,-z)))))
            lim(n,'edge off the swing (deg)'+tag,e,getattr(SP,'EDGEMAX',12)); lim(n,'ends off the stance'+tag,float(abs(F[-1]-rdy).max()),.05); info.append(f"{n}{tag} hits {','.join('%.2f'%(h/60) for h in hits)}s, tip {pk:.0f} st/s, edge within {e:.0f} deg")
    if getattr(SP,'SMOOTH',0): # nothing may jump: degrees a frame of blade, arms and the blade in the fist; away from the hits the turn may not change abruptly either
        for n,F in Fs.items():
            if len(F)<9 or c_only(D[n]): continue
            R=lambda p:F[:,p,3:].reshape(-1,3,3); a=lambda X:np.degrees(np.arccos(np.clip((np.einsum('nij,nij->n',X[1:],X[:-1])-1)/2,-1,1))); H=R(7); hs=[round(float(x)*60) for x in str((D[n].get('attrs') or {}).get('HitTimes') or (D[n].get('attrs') or {}).get('HitTime') or '').split(',') if x]
            Q=np.einsum('nij,nkj->nik',H[1:],H[:-1]); w=np.stack([Q[:,2,1]-Q[:,1,2],Q[:,0,2]-Q[:,2,0],Q[:,1,0]-Q[:,0,1]],1); t=a(H); w=w/np.maximum(1e-6,np.linalg.norm(w,axis=1))[:,None]*t[:,None]; jo=np.linalg.norm(np.diff(w,axis=0),axis=1); free=np.array([all(i<h-4 or i>h+3 for h in hs) for i in range(len(t))])
            for what,v,m in(('blade snap',t,63),('blade snap away from the hit',t*free,42),('blade jerk away from the hit',jo*free[1:],25),('chest snap',a(R(1)),40),('right arm snap',a(R(3)),50),('left arm snap',a(R(4)),51),('wrist snap',a(np.einsum('nji,njk->nik',R(3),H)),72)): lim(n,f'{what} @{int(v.argmax())}',float(v.max()),m)
    for n,c in D.items(): # two hands on one shaft (clips that carry 'hl'): the left fist on it, the arm in its socket
        if 'hl' not in c: continue
        g=o=0; gi=oi=0
        for i,f in enumerate(Fs[n]):
            if c['hl'][i]<.97: continue
            R=lambda k:f[k,3:].reshape(3,3); x=f[4,:3]-R(4)[:,1]*.9-f[7,:3]; y=R(7)[:,1]; d=float(np.linalg.norm(x-y*(x@y))); u=abs(R(4)[1,1])*(not hasattr(W,'slip')); s=f[1,:3]+R(1)@np.array([-1-.5*(1-u),.5,0])-u*R(4)[:,0]*.5; s=s+(R(1)@W.slip(-R(4)[:,1]@R(1),-1) if hasattr(W,'slip') else 0); z=float(np.linalg.norm(f[4,:3]+R(4)[:,1]*.5-s))
            if d>g: g,gi=d,i
            if z>o: o,oi=z,i
        lim(n,f'left hand off the shaft @{gi}',g,.25); lim(n,f'left arm out of its socket @{oi}',o,.45 if getattr(SP,'SMOOTH',0) else .4)
    for n,c in D.items():
        for j in range(7,Fs[n].shape[1]): one(n,c,c.get('attrs') or {},Fs[n],j,'' if j==7 else ' (left)')
    L=[n for n in D if 'HitTime' in (D[n].get('attrs') or {}) and n[-2]!='H']
    for x,y in zip(L,L[1:]):
        p,q=Fs[x][round(D[x]['attrs']['CancelTime']*60)],Fs[y][0]; lim(x+'>'+y,'joint jump (studs)',max(np.linalg.norm(p[k,:3]-q[k,:3]) for k in range(1,len(p))),.1); lim(x+'>'+y,'turn jump (deg)',max(ang(p[k,3:],q[k,3:]) for k in range(1,len(p))),4)
    print('\n'.join(info)); print('PASS: %d clips'%len(D) if not bad else 'FAIL\n  '+'\n  '.join(bad)); return not bad
if __name__=='__main__': sys.exit(0 if main(sys.argv[1],sys.argv[2]) else 1)
