# weapon through the arms: py col.py file.json...   deepest the shaft above the hand, or the axe head, sits in each arm (studs), frames over .12. The butt inside the fist is the grip itself: not counted
import sys,json,numpy as np
Y=np.arange(-1.2,5,.1)
for f in sys.argv[1:]:
    D=json.load(open(f)); W=D['weapons']['Hammer']; HD=[]
    for w in W:
        c=np.array(w['cf']); s=np.array(w['size'])/2
        if c[1]+max(s)>2: HD+=[c[:3]+c[3:].reshape(3,3)@(s*np.array([a,b,d])) for a in(-1,0,1) for b in(-1,0,1) for d in(-1,0,1)]
    HD=np.array([h for h in HD if h[1]>1.9]); tot=0
    for n,c in D['clips'].items():
        F=np.array(c['frames']).reshape(-1,8,12); o=[]; gy=[]; an=[]
        for q in F:
            R=q[7,3:].reshape(3,3); h=q[7,:3]; A=q[3,3:].reshape(3,3); g=(q[3,:3]-A[:,1]*.9-h)@R[:,1]; gy.append(g); an.append(-A[:,1]@R[:,1]); r=[]
            for p in(3,4):
                P=np.r_[h+np.outer(Y[Y>g+.6],R[:,1]),h+HD@R.T]; L=(P-q[p,:3])@q[p,3:].reshape(3,3); r.append(max(0,float(np.min(np.array([.5,1,.5])+.08-abs(L),1).max())))
            o.append(r)
        o=np.array(o); b=np.where(o.max(1)>.12)[0]; tot+=len(b); print(f'{n:14} grip {min(gy):.2f}..{max(gy):.2f} fold {min(an):.2f}  R {o[:,0].max():.2f}  L {o[:,1].max():.2f}  bad {len(b)}/{len(F)} {b[:1]}..{b[-1:]}')
    print(f,'total bad',tot)
print('head y',HD[:,1].min(),HD[:,1].max(),[ (w['name'],round(w['cf'][1],2),w['size'][1]) for w in W if w['cf'][1]<.6])
