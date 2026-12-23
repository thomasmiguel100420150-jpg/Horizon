import json,numpy as np,katanamodel as WM; from silk import arm
D=json.load(open('katana_all.json'))['clips']; hb=np.array(WM.CLOUD,float)
for n,c in D.items():
    F=np.array(c['frames']); F=F.reshape(len(F),-1,12)
    if F.shape[1]<8 or n[:6]!='Katana': continue
    y=arm(F[:,:,:3],F[:,:,3:].reshape(len(F),-1,3,3),hb)
    if y.max()>.11: print(n,round(y.max(),2),y.argmax(),(y>.11).sum())
