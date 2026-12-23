import sys,json,numpy as np,silk
D=json.load(open(sys.argv[1]))['clips']
for n in [k for k in D if k[6:].isdigit() or k[-2:] in('H1','H2','H3')]:
    C=D[n]; G=np.array(C['frames']); G=G.reshape(len(G),-1,12); a=C['attrs']; h=[round(float(x)*60) for x in str(a.get('HitTimes') or a['HitTime']).split(',')]; c=round(a['CancelTime']*60); N=len(G)-1
    R=G[:,7,3:].reshape(-1,3,3); Y=R[:,:,1]; tw=(silk.rvec(R)*Y[:-1]).sum(1); S=np.r_[0,np.cumsum(tw)]; H=G[:,7,:3]+Y*4.9; v=np.gradient(H,axis=0); u=v-Y*(v*Y).sum(1)[:,None]; e=np.degrees(np.arctan2(-(u*R[:,:,0]).sum(1),(u*-R[:,:,2]).sum(1)))
    print(f'{n:14}',' '.join(f'{k}:{S[k]:.0f}' for k in (0,*h,c,N)),'| edge err at start',e[2].round(),'at hits',[e[x].round() for x in h],'| turn of the point',np.linalg.norm(silk.rvec(R)-tw[:,None]*Y[:-1],axis=1).sum().round())
