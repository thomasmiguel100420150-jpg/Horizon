import json,sys,numpy as np; from silk import rvec
for f in sys.argv[1:]:
    D=json.load(open(f))['clips']
    for n in('KatanaReady','KatanaWater','KatanaWind','KatanaMoon','KatanaCalm'):
        G=np.array(D[n]['frames']); G=G.reshape(len(G),-1,12); r=lambda p:max(np.degrees(np.arccos(np.clip((np.trace(G[i,p,3:].reshape(3,3)@G[0,p,3:].reshape(3,3).T)-1)/2,-1,1))) for i in range(len(G)))
        tip=G[:,7,:3]+G[:,7,[4,7,10]]*4.9; print(f,n,'range deg chest %.1f head %.1f arm %.1f blade %.1f  tip studs %.2f chest up %.3f'%(r(1),r(2),r(3),r(7),np.linalg.norm(tip-tip[0],axis=1).max(),np.ptp(G[:,1,1])))
