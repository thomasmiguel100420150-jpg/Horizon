import json,sys,importlib
from eng import *; import moves; from lint import lint
from multiprocessing import Pool
d=json.load(open('clips.json'))
G={n:guard_of(d['clips'][n]['frames'][0]) for n in d['clips'] if n.endswith('Ready')}
def freearm(fr): # the dagger guard's free arm hung 0.28 into the chest: M.READY lr 34 -> 10
    fr=list(fr); R=np.array(fr[12+3:24]).reshape(3,3); t=np.array(fr[12:15]); A=R@eul(70,4,10); c=t+R@np.array([-1.5,.5,0])+A@np.array([0,-.5,0]); fr[48:60]=[*c,*A.ravel()]; return fr
for n in('SwiftReady','NSwiftReady'): G[n]=guard_of(freearm(d['clips'][n]['frames'][0]))
def chainrun(names):
    out={}; st={}
    for n in names:
        m=moves.M[n]; a=dict(m.get('attrs') or d['clips'][n]['attrs']); w=d['clips'][n]['weapon']
        hits=[round(float(x)*60) for x in a['HitTimes'].split(',')] if 'HitTimes' in a else [round(a['HitTime']*60)]
        clip={'len':m.get('len',len(d['clips'][n]['frames'])-1+m.get('add',0)),'hits':hits,'cancel':round(a['CancelTime']*60),'keys':m['keys']}
        fr,s,info=solve(clip,G[moves.GUARD[n]],st.get(m.get('from')),w); st[n]=s
        out[n]=({'fly':info['fly'],'bspin':info['bspin'],'frames':[flat(q) for q in fr],'attrs':a,'weapon':w},info)
    return out
if __name__=='__main__':
    want=sys.argv[1].split(',') if len(sys.argv)>1 else list(moves.M)
    groups={}
    for n in moves.M:
        r=n
        while moves.M[r].get('from'): r=moves.M[r]['from']
        groups.setdefault(r,[]).append(n)
    gs=[g for g in groups.values() if any(x in want for x in g)]
    with Pool(min(6,len(gs))) as p: res={k:v for r in p.map(chainrun,gs) for k,v in r.items()}
    try: old=json.load(open('new.json'))['clips']
    except Exception: old={}
    old.update({k:v[0] for k,v in res.items()}); json.dump({'clips':old,'weapons':d['weapons']},open('new.json','w'))
    for n,(c,i) in res.items():
        l=lint(c); a=c['attrs']; h=round(a['HitTime']*60); o=round(a['TrailOn']*60)
        tip=[np.array(f[84:87])+np.array(f[87:96]).reshape(3,3)[:,1]*BL[c['weapon']] for f in c['frames']]; v=[np.linalg.norm(tip[k+1]-tip[k])*60 for k in range(len(tip)-1)]
        print(f"{n:10} "+' '.join(f'{k}{v2[0]:.2f}@{v2[1]}' for k,v2 in l.items() if v2[0]>.12)+f" | bladefix {i['bfix']:.0f}@{i['bf']} armshift {i['sh']:.2f} wrist on {i['wr'][o]:.0f} hit {i['wr'][h]:.0f} | tip pk {max(v):.0f}@{int(np.argmax(v))} hit@{h} low {min(t[1] for t in tip):.2f}")
