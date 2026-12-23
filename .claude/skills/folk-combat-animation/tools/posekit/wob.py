import sys,json,numpy as np; from silk import rvec
for f in sys.argv[1:]:
    D=json.load(open(f))['clips']; print(f); tot=0
    for n,c in D.items():
        a=c.get('attrs') or {}
        if not(n[:7]=='KatanaH' or n[6:].isdigit() or n[:6]=='Katana' and('_' in n or n[-2:]=='H1')): continue
        F=np.array(c['frames']).reshape(-1,8,12); o=[]
        R=F[:,:,3:].reshape(-1,8,3,3); L=lambda a,b:np.einsum('nji,njk->nik',R[:,a],R[:,b])
        for M in(R[:,1],R[:,3],R[:,4],R[:,7],L(1,3),L(3,7)): v=rvec(M); o.append('%3.0f/%-3.0f'%(np.linalg.norm(v,axis=1).max(),np.linalg.norm(np.diff(v,axis=0),axis=1).max()))
        s=np.einsum('nji,nj->ni',R[:,1],F[:,3,:3]+R[:,3,:,1]*.5-F[:,1,:3]); o.append('slide %.2f'%np.linalg.norm(np.diff(s,axis=0),axis=1).max())
        tot+=a.get('CancelTime',0)*(len(n)==7); print(f'{n:18}',*o,len(F),a.get('HitTimes') or round(a.get('HitTime',0),2),round(a.get('CancelTime',0),2))
    print('chest, arm, left, BLADE, arm in chest, blade in fist, shoulder slide'); print('combo',round(tot,2))
