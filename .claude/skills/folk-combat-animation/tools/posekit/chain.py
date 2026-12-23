# py chain.py Katana4 Katana5 ... | openers | flows      tunes clips that fail gate.py. Combo cuts one after the other (each starts in the pose the last one ended in), the rest side by side; best seed -> katana_tuned.json
import sys,json,os,re,pickle,subprocess as sp
from concurrent.futures import ThreadPoolExecutor
e=dict(os.environ,PYTHONWARNINGS='ignore',OMP_NUM_THREADS='1',OPENBLAS_NUM_THREADS='1'); P=pickle.load(open('katana_state.pkl','rb')); N=[]
for a in sys.argv[1:]: N+=[n for n in P['REC'] if P['REC'][n][0]==a[:-1]] if a in('openers','flows') else [a]
def job(n,seeds,tries):
    Q=[sp.Popen([sys.executable,'tune.py',n,str(s),str(tries)],env=e,stdout=sp.PIPE,stderr=sp.STDOUT,text=True) for s in seeds]; O=[p.communicate()[0] for p in Q]
    R=[pickle.load(open(f'tuned_{n}_{s}.pkl','rb')) for s,p in zip(seeds,Q) if p.returncode==0]
    if not R: print(n,'CRASHED',O[0][-400:]); return
    tip=lambda d:float((re.findall(r'tip (\d+)',d['t']) or [0])[0]); b=min(R,key=lambda d:(d['s'],d['rough'])); print(n,round(b['s'],2),int(tip(b)) or '',sum(d['s']==0 for d in R),'of',len(R),'pass','' if b['s']==0 else b['t'].split('FAIL')[-1].strip().replace('\n',' ')[:260],flush=True); return b
def keep(n,b): T=json.load(open('katana_tuned.json')); T[n]=dict(ks=[{q:([round(x,4) for x in v] if isinstance(v,list) else v) for q,v in k.items()} for k in b['ks']],l2=b['l2']); json.dump(T,open('katana_tuned.json','w'))
import threading; LK=threading.Lock() # 12 + 8 processes at a time
def combo():
    for n in [n for n in N if P['REC'][n][0]=='mk' and n[6]!='H']:
        b=job(n,range(50,62),20)
        if b:
            with LK: keep(n,b)
            P['ST'][n]=b['st']; pickle.dump(P,open('katana_state.tmp','wb')); os.replace('katana_state.tmp','katana_state.pkl')
def rest():
    for n in [n for n in N if P['REC'][n][0]!='mk' or n[6]=='H']:
        b=job(n,range(60,68),40)
        if b:
            with LK: keep(n,b)
T_=[threading.Thread(target=f) for f in(combo,rest)]; [x.start() for x in T_]; [x.join() for x in T_]
