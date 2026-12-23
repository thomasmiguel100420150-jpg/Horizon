# two-handed hammer: turn the back on the target, heave it onto the shoulder, whip round and let go with the off hand. py hammer.py -> hammer.json
import json,sys,eng; from eng import *; from arch import K,SQ,RL,LL,mix; from lint import lint; import rend
# ---- the model: (name, shape, size, pos, euler deg, colour, material). +Y up the haft, hand at 0, strikes along -Z
ST,DK,BR,LE,GL=(70,92,94),(34,42,46),(168,128,74),(40,66,62),(92,190,170)
P=[('Handle','Block',(.3,1.5,.3),(0,.15,0),0,LE,'Fabric'),('Haft','Cylinder',(3.1,.26,.26),(0,2.2,0),(0,0,90),DK,'Metal'),
 ('Butt','Cylinder',(.22,.44,.44),(0,-.7,0),(0,0,90),BR,'Metal'),('Pommel','Ball',(.46,.46,.46),(0,-.95,0),0,ST,'Metal'),
 ('Core','Block',(1.2,1.25,1.5),(0,4.1,0),0,DK,'Metal'),('Cap','Block',(.8,.18,.9),(0,4.8,0),0,ST,'Metal'),('CapTop','Cylinder',(.2,.5,.5),(0,4.95,0),(0,0,90),BR,'Metal'),
 ('Collar','Cylinder',(.3,.56,.56),(0,3.4,0),(0,0,90),BR,'Metal'),('Collar2','Cylinder',(.3,.42,.42),(0,3.1,0),(0,0,90),LE,'Metal')]
for i in range(6): P.append((f'Wrap{i+1}','Block',(.35,.07,.35),(0,-.45+i*.24,0),0,BR if i in(0,5) else DK,'Fabric'))
for s,t in((-1,'F'),(1,'B')):
    P+=[('Band'+t,'Block',(1.5,1.56,.2),(0,4.1,s*.72),0,BR,'Metal'),('Plate'+t,'Block',(1.62,1.68,.34),(0,4.1,s*.95),0,ST,'Metal'),('Face'+t,'Block',(1.25,1.3,.16),(0,4.1,s*1.16),0,DK,'Metal'),
        ('Ring'+t,'Cylinder',(.1,.8,.8),(0,4.1,s*1.25),(0,90,0),BR,'Metal'),('Boss'+t,'Ball',(.5,.5,.5),(0,4.1,s*1.24),0,ST,'Metal')]
    for a in(-1,1):
        for b in(-1,1): P.append((f'Stud{t}{(a+1)//2}{(b+1)//2}','Ball',(.2,.2,.2),(a*.48,4.1+b*.5,s*1.24),0,BR,'Metal'))
for s,t in((-1,'L'),(1,'R')): P+=[('Seal'+t,'Cylinder',(.12,.82,.82),(s*.62,4.1,0),0,BR,'Metal'),('Gem'+t,'Ball',(.46,.46,.46),(s*.64,4.1,0),0,GL,'Neon')]
def R_(e): return I3 if e==0 else eul(*e)
parts=[{'name':n,'shape':sh,'size':list(sz),'cf':[*p,*R_(e).ravel()],'c':[x/255 for x in c],'mat':m} for n,sh,sz,p,e,c,m in P]
eng.BL['Hammer']=4.9; eng.HILT['Hammer']=(-1.1,.3,.16); rend.BL['Hammer']=4.9
# ---- engine: the head is fat, so clear it as a ball-ish cloud; the off hand sits up the haft
src=open('eng.py').read()
src=src.replace("'Dagger':0}[weapon]","'Dagger':0,'Hammer':1.45}[weapon]").replace("WP0=np.array([[0,y,0] for y in np.arange(-.5,L+.01,.2)]) ","WP0=np.array([[0,y,0] for y in np.arange(-.9,L+.01,.2)]+([[a*.8,y,b*.8] for a in(-1,0,1) for b in(-1,0,1) for y in(3.3,4.1,4.9)] if weapon=='Hammer' else []))")
src=src.replace("'edge' if weapon=='Axe'","'edge' if weapon in('Axe','Hammer')"); exec(compile(src,'eng_h','exec'),globals()); BL['Hammer']=4.9; HILT['Hammer']=(-1.1,.3,.16)
d=json.load(open('clips.json')); G0=guard_of(d['clips']['HeavyReady']['frames'][0])
def run(rows,n,hits,cancel,G,**k): return solve({'len':n,'hits':hits,'cancel':cancel,'keys':K(*rows),**k},G,None,'Hammer')
# stance: hammer across the body, head by the left shoulder, knees soft
RDY={'yaw':16,'pitch':-9,'arm':(4,-44),'blade':(62,46),'left':(6,-30),'two':1,'hy':2,'hp':-2,'z':0,**RL}
fr,_,_=run([(12,RDY),(24,RDY)],36,[18],30,G0); GH=guard_of(flat(fr[18]))
w,o,h,f,u,c,N=15,34,42,46,57,70,94
BK={'rx':.72,'rz':.8,'rt':-18,'lx':-.72,'lz':-.95,'lt':8}; LW={'rx':.72,'rz':1.0,'rt':-30,'lx':-.66,'lz':-1.15,'lt':6}
E=[(5,{'yaw':12,'pitch':-13,'arm':(6,-40),'blade':(76,36),'two':1,'spin':-16,'hy':-18}),(9,{'spin':-85,'hy':-22,'rx':.4,'rz':.2,'ry':.35,'lx':-.4,'lz':-.05}),
 (w,{'yaw':8,'pitch':-6,'arm':(24,-24),'blade':(94,24),'left':(30,-10),'two':1,'spin':-172,'hy':-14,'hp':2,'z':.05,**BK}),
 (26,{'yaw':30,'pitch':-18,'arm':(38,4),'blade':(114,44),'left':(44,10),'two':1,'spin':-178,'hy':-34,'hp':0,'z':-.08,**BK}),
 (o,{'yaw':38,'pitch':-23,'arm':(42,10),'blade':(124,48),'left':(50,16),'two':1,'spin':-178,'hy':-52,'hp':0,'z':-.12,**BK}),
 (37.5,{'spin':-225,'arm':(30,-4),'blade':(98,18),'two':1,'hy':-30,'rx':.42,'rz':-.05,'ry':.3,'lx':-.46,'lz':.25}),
 (h,{'yaw':4,'pitch':-12,'arm':(-6,-8),'blade':(2,-4),'left':(20,-14),'two':.55,'spin':-342,'hy':-6,'hp':-2,'z':-.22,'ry':0,**LW}),
 (f,{'yaw':-34,'pitch':-5,'roll':-4,'arm':(-64,4),'blade':(-104,2),'left':(34,-12),'two':0,'spin':-360,'hy':4,'z':-.3,**LW}),
 (50,{'yaw':-56,'pitch':1,'roll':-7,'arm':(-112,12),'blade':(-156,20),'left':(26,-6),'two':0,'hy':8}),
 (u,{'yaw':-64,'pitch':3,'roll':-7,'arm':(-132,14),'blade':(-150,70),'left':(20,-4),'two':0,'hy':6,'z':-.26,**LW}),
 (c,{'yaw':-57,'pitch':1,'roll':-4,'arm':(-124,10),'blade':(-60,82),'left':(18,-12),'two':0,'z':-.2,**LW}),(82,{'yaw':-6,'pitch':-7,'roll':0,'arm':(-40,-18),'blade':(34,70),'left':(10,-20),'two':.2})]
fr,_,info=run(E,N,[h],c,GH)
at={'HitTime':h/60,'TrailOn':36/60,'TrailOff':48/60,'CancelTime':c/60,'LungeOn':36/60,'LungeOff':44/60,'LungeSpeed':d['clips']['GreatH1']['attrs'].get('LungeSpeed',10)}
clip={'fly':[0]*(N+1),'bspin':[0]*(N+1),'frames':[flat(q) for q in fr],'attrs':at,'weapon':'Hammer'}
json.dump({'clips':{'HammerHit':clip},'weapons':{'Hammer':parts}},open('hammer.json','w'))
if __name__=='__main__':
    print({k:v for k,v in lint(clip).items()}, 'bladefix',info['bfix'],info['bf'],'shift',info['sh'])
    S=np.array(clip['frames']).reshape(N+1,8,12)
    for p in range(1,8):
        a=[np.degrees(np.arccos(np.clip((np.trace(S[i,p,3:].reshape(3,3).T@S[i+1,p,3:].reshape(3,3))-1)/2,-1,1))) for i in range(N)]; print(PN[p],'max step %.0f@%d'%(max(a),np.argmax(a)),end='; ')
    from PIL import Image,ImageDraw
    for vw in sys.argv[1:]:
        W=Image.new('RGB',(8*230,4*230)); M=rend.view(vw)
        for k,i in enumerate(np.linspace(0,N,32).round().astype(int)):
            im=rend.raster(clip['frames'][i],parts,M,230,16); ImageDraw.Draw(im).text((4,2),'f%d'%i,fill=(255,255,0)); W.paste(im,((k%8)*230,(k//8)*230))
        W.save(f'h_{vw}.png')
