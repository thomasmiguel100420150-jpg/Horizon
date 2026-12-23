# h4.json -> prev3.json: stance, the click combo, both heavies, with the game's own hit pause and camera kick. py mkprev.py [weapon module] [pauses,] [kicks,]
import json,sys
d=json.load(open('h4.json')); C=d['clips']; a=sys.argv[1:]; nums=lambda i,t:[float(x) for x in(a[i] if len(a)>i else t).split(',')]
HP=nums(1,'.12,.12,.14,.19,.19,.22'); KI=nums(2,'.75,.75,.85,1,1.05,1.1'); N=[k for k in C if 'HitTime' in C[k]['attrs']]; N=[k for k in N if k[-2]!='H']+[k for k in N if k[-2]=='H']
R=next(C[k] for k in C if k.endswith('Ready'))['frames']; p=R[:40]; marks=[]; combo=0; last=max(i for i,k in enumerate(N) if k[-2]!='H')
for i,(n,hp) in enumerate(zip(N,HP)):
    f=C[n]['frames']; h=round(C[n]['attrs']['HitTime']*60); end=round(C[n]['attrs']['CancelTime']*60) if i<last else len(f)-1; marks.append(len(p)+h); x=0.; t=0
    while x<end: # hold, then ease back to speed
        p.append(f[round(x)]); v=1
        if x>=h+2: k=t/60-(hp-.045); v=.06 if k<0 else .06+.94*min(1,k/.07)**2; t+=1
        x+=v
    if i==last: combo=len(p)
    if last<=i<len(N)-1: p+=R[:12]
p+=R[:15]; d['weapons']={'W':__import__(a[0] if a else 'axe').parts}; d['preview']=p; d['kick']=[[m,s] for m,s in zip(marks,KI)]; json.dump(d,open('prev3.json','w')); open('combo.txt','w').write(str(combo)); print(len(p),marks,combo)
