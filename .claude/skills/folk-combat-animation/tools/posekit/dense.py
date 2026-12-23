# every move, 20 evenly picked frames up to a bit past the cancel, from two cameras. py dense.py out.png view names...
import sys,json,gladius,h2eng; from h2eng import *; h2eng.parts=gladius.parts
from concurrent.futures import ProcessPoolExecutor as X
import os; d=json.load(open(os.environ.get('CLIPS','h4.json')))['clips']; S=230
def one(a): n,i,v=a; im=h2eng.shot(d[n]['frames'][i],v,S,20,v!='front'); h=round(d[n]['attrs'].get('HitTime',-1)*60); ImageDraw.Draw(im).text((3,2),f'{n} {i}'+(' HIT' if i==h else ''),fill=(220,0,0)); return im
if __name__=='__main__':
    out,v=sys.argv[1:3]; J=[]
    for n in sys.argv[3:]:
        c=d[n]; h=round(c['attrs'].get('HitTime',.5)*60); e=min(len(c['frames'])-1,round(c['attrs'].get('CancelTime',1.5)*60)+8); f=sorted({*np.linspace(0,h-6,9).round().astype(int),h-4,h-2,h,h+2,h+4,*np.linspace(h+8,e,4).round().astype(int)}); f=(f+[e]*18)[:18]; J+=[(n,int(i),v) for i in f]
    W=Image.new('RGB',(9*S,(len(J)+8)//9*S))
    with X(8) as ex:
        for k,im in enumerate(ex.map(one,J)): W.paste(im,(k%9*S,k//9*S))
    W.save(out)
