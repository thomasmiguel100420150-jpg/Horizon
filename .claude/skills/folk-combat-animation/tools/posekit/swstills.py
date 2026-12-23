import sys,json,subprocess as sp,glob,os,math
from PIL import Image
import numpy as np
D=json.load(open('sword_new.json')); out=sys.argv[1]; fr=[]
for a in sys.argv[2:]:
    n,f,y=a.split(':'); v=list(D['clips'][n]['frames'][int(f)]); v=v+v[7*12:8*12] if len(v)==96 else v
    c,s=math.cos(math.radians(float(y))),math.sin(math.radians(float(y))); Ry=np.array([[c,0,s],[0,1,0],[-s,0,c]])
    V=np.array(v).reshape(-1,12); V[:,:3]=V[:,:3]@Ry.T; V[:,3:]=(np.einsum('ij,njk->nik',Ry,V[:,3:].reshape(-1,3,3))).reshape(-1,9); fr.append(V.ravel().tolist())
d=dict(weapons={'K':[{'mat':'Metal','shape':'Block','name':f'p{i}',**q} for i,q in enumerate(D['weapons']['Sword'])]},preview=fr,track=[[0,0]]*len(fr),eye=[7.5,-6.5,1.2],look=[0,0,-.7],blur=0,pct=60)
os.makedirs(out+'_f',exist_ok=True); [os.remove(f) for f in glob.glob(out+'_f/*.png')]; json.dump(d,open(out+'_t.json','w'))
B=sorted(glob.glob('C:/Program Files/Blender Foundation/*/blender.exe'))[-1]
sp.run([B,'-b','-P','still_preview.py','--',out+'_t.json',out+'_f',*map(str,range(len(fr)))],stdout=sp.DEVNULL,stderr=sp.DEVNULL)
ims=[Image.open(f).convert('RGB') for f in sorted(glob.glob(out+'_f/*.png'))]; w,h=ims[0].size; k=min(1,2200/(w*len(ims)))
W=Image.new('RGB',(int(w*k)*len(ims),int(h*k)))
for i,im in enumerate(ims): W.paste(im.resize((int(w*k),int(h*k))),(i*int(w*k),0))
W.save(out+'.png'); print(out+'.png',len(ims))
