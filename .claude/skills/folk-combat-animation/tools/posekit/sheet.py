# py sheet.py out.png view clip ... : 12 even frames per clip
import sys,json; a=sys.argv[1:]; sys.argv=sys.argv[:1]
import numpy as np,shutil,os
for f in('hammer.py',):
    if not os.path.exists(f): shutil.copy('../short/'+f,f)
import h2eng; from PIL import Image,ImageDraw
d=json.load(open('hset.json'))['clips']; V=a[1].split(','); S=150; N=a[2:]; W=Image.new('RGB',(12*S,len(N)*len(V)*S))
h2eng.parts[:]=[]
r=0
for n in N:
    for v in V:
        F=d[n]['frames']
        for k,i in enumerate(np.linspace(0,len(F)-1,12).round().astype(int)):
            im=h2eng.shot(F[i],v,S,15,v!='front'); ImageDraw.Draw(im).text((3,2),f'{n} {i}',fill=(220,0,0)); W.paste(im,(k*S,r*S))
        r+=1
W.save(a[0])
