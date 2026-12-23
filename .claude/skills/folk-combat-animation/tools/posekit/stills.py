# py stills.py all.json out_prefix clip:frame[:yaw] ...  -> renders still frames (with the saya, frame part 8) side by side into out_prefix.png
import sys,json,subprocess as sp,glob,os,math
from PIL import Image
import katanamodel as WM, sayamodel as SM
D=json.load(open(sys.argv[1]))['clips']; out=sys.argv[2]; fr=[]; lab=[]
for a in sys.argv[3:]:
    n,f,*y=a.split(':'); v=list(D[n]['frames'][int(f)])
    if len(v)>=120: v=v[:96]+v[108:120] # 8 = empty Handle2, 9 = saya: the renderer's 9th part
    elif len(v)<108: v=v+v[7*12:8*12]
    if y: # turn the whole pose about the root (camera stays): see it from another side
        c,s=math.cos(math.radians(float(y[0]))),math.sin(math.radians(float(y[0]))); import numpy as np; Ry=np.array([[c,0,s],[0,1,0],[-s,0,c]])
        V=np.array(v).reshape(-1,12); V[:,:3]=V[:,:3]@Ry.T; V[:,3:]=(np.einsum('ij,njk->nik',Ry,V[:,3:].reshape(-1,3,3))).reshape(-1,9); v=V.ravel().tolist()
    fr.append(v); lab.append(a)
d=dict(weapons={'K':WM.parts+SM.parts},preview=fr,track=[[0,0]]*len(fr),eye=[7.5,-6.5,1.2],look=[0,0,-.7],blur=0,pct=60)
os.makedirs(out+'_f',exist_ok=True); [os.remove(f) for f in glob.glob(out+'_f/*.png')]; json.dump(d,open(out+'_t.json','w'))
B=sorted(glob.glob('C:/Program Files/Blender Foundation/*/blender.exe'))[-1]
sp.run([B,'-b','-P','still_preview.py','--',out+'_t.json',out+'_f',*map(str,range(len(fr)))],stdout=sp.DEVNULL,stderr=sp.DEVNULL)
ims=[Image.open(f).convert('RGB') for f in sorted(glob.glob(out+'_f/*.png'))]; w,h=ims[0].size; k=min(1,2200/(w*len(ims)))
W=Image.new('RGB',(int(w*k)*len(ims),int(h*k)))
for i,im in enumerate(ims): W.paste(im.resize((int(w*k),int(h*k))),(i*int(w*k),0))
W.save(out+'.png'); print(out+'.png',len(ims))
