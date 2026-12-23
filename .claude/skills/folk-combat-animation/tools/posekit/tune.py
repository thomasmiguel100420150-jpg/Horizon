# py tune.py <clip> <seed> <tries>   jitters the keys of one clip (cut, opener or stance change) until gate.py is happy. Needs katana_state.pkl (katana.py writes it)
import sys,copy,json,io,re,random,contextlib,pickle,numpy as np
_a=sys.argv[1:]; sys.argv=sys.argv[:1]
import katana as M, gate
name,seed,tries=_a[0],int(_a[1]),int(_a[2]); random.seed(seed); P=pickle.load(open('katana_state.pkl','rb')); M.RQ,M.Z0,M.RDC=P['RQ'],P['Z0'],P['RDC']; M.ST_.update(P['ST']); M.CL2['Katana1']=P['k1']; M.TUNED.clear()
kind,ks0,a0,b0,_=P['REC'][name]; hits=set(a0[1]) if kind=='mk' else set(); c=a0[2] if kind=='mk' else -1; cur=copy.deepcopy(ks0); best=(1e9,)
def build(k,b):
    k=copy.deepcopy(k)
    if kind=='mk': M.mk(name,k,*copy.deepcopy(a0),**copy.deepcopy(b))
    elif kind=='opener': M.opener(name,k,l2=b['l2'])
    else: M.flow(*a0,*k,l2=b['l2'])
def score():
    p=f'tune_{name}_{seed}.json'; json.dump({'clips':{'KatanaReady':P['ready'],name:M.CL2[name]},'weapons':{}},open(p,'w')); o=io.StringIO()
    with contextlib.redirect_stdout(o): ok=gate.main('katana',p)
    t=o.getvalue(); return 0 if ok else .01+sum(abs(float(v)-float(l))/max(.1,abs(float(l))) for v,l in re.findall(r'(-?[\d.]+) \(limit (-?[\d.]+)\)',t)),t
def rough(): F=np.array(M.CL2[name]['frames']); F=F.reshape(len(F),-1,12)[:,[1,3,4,7],3:]; return float((np.diff(F,3,axis=0)**2).sum()) # how much every joint's speed changes: low = flowing
for t in range(tries):
    k=copy.deepcopy(cur); b=copy.deepcopy(b0); z=random.choice((.5,1,1.6))
    if t:
        for x in k:
            if x['f'] in hits or x['f']==c or kind=='opener' and x['f']>=20 or random.random()<.5: continue
            for q in('A','B'):
                if q in x: v=x[q]+np.array([random.gauss(0,.06*z) for _ in range(3)]); x[q]=v/np.linalg.norm(v)
            for q,s in(('yaw',2.5),('hp',1.5),('hy',3),('y',.05),('z',.05)):
                if q in x: x[q]=x[q]+random.gauss(0,s*z)
        b['l2']=b0.get('l2',6)*2**random.gauss(0,.5)
    with contextlib.redirect_stdout(io.StringIO()): build(k,b)
    s,txt=score()
    if s<best[0]: best=(s,k,b.get('l2',6),txt,copy.deepcopy(M.ST_.get(name)),rough()); cur=copy.deepcopy(k); b0['l2']=best[2]
    if s==0: break
pickle.dump(dict(s=best[0],ks=[{q:(v.tolist() if hasattr(v,'tolist') else v) for q,v in x.items()} for x in best[1]],l2=best[2],t=best[3],rough=best[5],st=best[4],clip=None),open(f'tuned_{name}_{seed}.pkl','wb'))
