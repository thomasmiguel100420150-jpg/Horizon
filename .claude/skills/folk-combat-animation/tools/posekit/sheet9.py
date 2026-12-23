# big stills of any clip, one or two blades. py sheet9.py file.json out.png Clip:view:f,f,...   (views back game gameR front side left)
import json,sys; from h2eng import *; import rend
d=json.load(open(sys.argv[1])); S=250; R=[a.split(':') for a in sys.argv[3:]]; P=next(iter(d['weapons'].values())); P2=[p for p in P if p['name'][:2]=='L_' or p['name']=='Handle2']; P1=[p for p in P if p not in P2]; _b=rend.boxes
def boxes(fr,w):
    o=_b(fr,P1)
    if len(fr)>96:
        H=np.array(fr[99:108]).reshape(3,3); h=np.array(fr[96:99])
        for q in P2: t=np.array(q['cf']); o.append(((H@t[3:].reshape(3,3),h+H@t[:3]),q['size'],tuple(max(60,int(255*x)) for x in q['c'])))
    return o
rend.boxes=boxes; R=[(n,v,[min(int(f),len(d['clips'][n]['frames'])-1) for f in fs.split(',')]) for n,v,fs in R]; W=Image.new('RGB',(max(len(r[2]) for r in R)*S,len(R)*S))
for r,(n,v,fs) in enumerate(R):
    for k,f in enumerate(fs): im=shot(d['clips'][n]['frames'][f],v,S,25); ImageDraw.Draw(im).text((3,2),f'{n} {v} f{f}',fill=(220,0,0)); W.paste(im,(k*S,r*S))
W.save(sys.argv[2])
