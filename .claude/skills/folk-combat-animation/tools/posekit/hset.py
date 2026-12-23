# the whole hammer set, on hammer.py's engine, stance and model. py hset.py [views] -> hset.json {clips, weapons}
import sys; _a=sys.argv[1:]; sys.argv=sys.argv[:1]
s=open('hammer.py').read(); s=s.replace("'edge' if weapon in('Axe','Hammer')\");","'edge' if weapon in('Axe','Hammer')\").replace(\"'bspin':0}\",\"'bspin':0,'gy':1.45}\").replace(\"g=hand[i]+B[i]*gy\",\"g=hand[i]+B[i]*C['gy'][i]\");")
exec(compile(s.split("if __name__=='__main__'")[0],'hammer','exec'))
from lint import lint
SPIN=E; CL={}; ST={}; D_=d['clips']
def q(yaw,pitch,arm,blade,two=1,gy=1.45,left=(26,-14),**k): return {'yaw':yaw,'pitch':pitch,'arm':arm,'blade':blade,'two':two,'gy':gy,'left':left,'hy':yaw*.1,'hp':-1,**k}
R1={'rx':.68,'rz':-.95,'rt':-4,'lx':-.68,'lz':.75,'lt':18}; L1={'rx':.7,'rz':.8,'rt':-24,'lx':-.66,'lz':-.95,'lt':4}; SQ1={'rx':.78,'rz':.2,'rt':-16,'lx':-.78,'lz':-.15,'lt':16}
def mk(name,rows,n,h,on,off,c,frm=None,lunge=1.5):
    fr,st,info=solve({'len':n,'hits':[h],'cancel':c,'keys':K(*rows)},GH,ST.get(frm),'Hammer'); ST[name]=st
    at={'HitTime':h/60,'TrailOn':on/60,'TrailOff':off/60,'CancelTime':c/60,'LungeOn':on/60,'LungeOff':h/60,'LungeSpeed':lunge}
    CL[name]={'fly':[0]*(n+1),'bspin':[0]*(n+1),'frames':[flat(x) for x in fr],'attrs':at,'weapon':'Hammer'}
# 1: off the shoulder, left to right
mk('Hammer1',[(11,q(38,-3,(50,-4),(122,42),z=.1,**SQ1)),(16,q(42,-4,(52,-2),(128,44))),(19.5,{'arm':(40,-8),'blade':(66,18),'gy':1.1}),
 (22,q(6,-11,(20,-12),(0,0),gy=.7,z=-.17,**L1)),(27,q(-30,-9,(-18,-18),(-96,-10),two=.35,gy=.5,left=(34,-22),z=-.2,**L1)),(36,q(-33,-8,(-26,-20),(-118,-4),two=0,left=(30,-26),**L1))],58,22,17,28,36)
# 2: straight back, right to left
mk('Hammer2',[(8,q(-38,-4,(4,4),(-142,24),two=.8,gy=.5,z=.08,**L1)),(12,q(-40,-5,(6,4),(-146,24),two=1,gy=.5)),(15.5,{'arm':(14,-4),'blade':(-76,10),'gy':.7}),
 (18,q(2,-11,(24,-10),(-2,0),gy=.9,z=-.17,**R1)),(23,q(32,-11,(46,-26),(92,-9),gy=1.2,z=-.2,**R1)),(33,q(34,-12,(50,-30),(112,-10),gy=1.3,**R1))],56,18,13,24,33,'Hammer1')
# 3: scooped off the floor, up over the head
mk('Hammer3',[(7,q(38,-17,(48,-34),(118,-10),gy=1.2,z=.08,y=-.12,**R1)),(11,q(40,-18,(48,-34),(112,-12),gy=1.1,y=-.15)),(14.5,{'arm':(36,-24),'blade':(56,-13),'gy':.9}),
 (17,q(6,-6,(24,-4),(2,0),gy=.7,z=-.17,y=0,**L1)),(22,q(-8,7,(16,66),(-14,94),two=.2,gy=.5,z=-.1,hp=8,**L1)),(32,q(-12,8,(16,92),(-12,142),two=0,left=(40,-14),gy=.5,hp=6,**L1))],58,17,12,23,32,'Hammer2')
# 4: buried in the floor
mk('Hammer4',[(11,q(-12,9,(8,112),(-6,196),two=0,left=(38,-12),gy=.6,z=.16,hp=4,**SQ1)),(20,q(-12,11,(8,114),(-6,200),two=0,left=(38,-10),gy=.6,z=.2,hp=3,y=.05)),(23.6,{'arm':(13,72),'blade':(-3,112),'gy':.6,'pitch':-4,'two':.5}),
 (27,q(5,-29,(20,-52),(0,-3),gy=.8,z=-.28,hp=2,y=-.3,**R1)),(31,q(7,-32,(20,-56),(1,-5),gy=.8,z=-.31,hp=4,y=-.36,**R1)),(48,q(6,-29,(20,-54),(1,-4),gy=.9,z=-.28,hp=7,y=-.3,**R1))],78,27,21,31,48,'Hammer3',2)
CL['HammerH1']=clip # the reference spin
# heavy 2: gather, heave it up, hop and split the floor
mk('HammerH2',[(13,q(12,-20,(26,-46),(14,-2),gy=1.1,z=.05,y=-.2,hp=4,**SQ1)),(22,q(2,-4,(16,44),(4,92),two=.6,gy=.8,hp=4)),(31,q(-12,10,(8,113),(-6,200),two=0,left=(38,-12),gy=.6,z=.16,y=.0,hp=6,**SQ1)),(41,q(-14,14,(8,117),(-6,210),two=0,left=(38,-6),gy=.5,z=.22,y=-.12,hp=4)),
 (44.4,{'arm':(13,84),'blade':(-4,132),'pitch':2,'y':.8,'ry':.7,'ly':.7,'rz':-.2,'lz':.3,'two':.5}),(48,q(5,-32,(20,-54),(0,-3),gy=.8,z=-.32,hp=4,y=-.4,ry=0,ly=0,**{**R1,'rz':-1.1,'lz':.95})),
 (52,q(7,-36,(20,-58),(1,-5),gy=.8,z=-.35,hp=6,y=-.48)),(72,q(6,-32,(20,-56),(1,-4),gy=.9,z=-.3,hp=9,y=-.38,**{**R1,'rz':-1.1,'lz':.95}))],102,48,42,52,72,None,3)
# draw: up over the head at the swap (f14), heaved down into the stance
mk('Draw_Hammer',[(12,q(-8,7,(-12,116),(-20,96),two=0,left=(40,-30),hp=4)),(19,q(-8,8,(-12,118),(-6,112),two=0,left=(40,-26),hp=4)),(34,q(20,-14,(8,-40),(62,36),y=-.14))],52,20,12,30,44); CL['Draw_Hammer']['attrs']={'SwapTime':14/60}
# idles: set the head down on the floor and lean; bounce the haft in the palm
mk('HammerRest',[(26,q(14,-12,(14,-58),(34,-11),gy=1.1,hp=6)),(40,q(8,-10,(12,-54),(30,-12),two=0,left=(60,-52),gy=-.2,hy=-14,hp=10)),(96,q(6,-9,(12,-54),(30,-12),two=0,left=(60,-52),gy=-.2,hy=20,hp=8)),(112,q(12,-13,(14,-56),(36,-8),gy=1.1,hp=2))],150,60,20,30,100); CL['HammerRest']['attrs']={}
mk('HammerHeft',[(14,q(18,-11,(6,-50),(64,42))),(24,q(14,-5,(6,-18),(58,58),hp=2)),(34,q(17,-11,(6,-48),(63,42))),(44,q(14,-6,(6,-26),(59,54),hp=2)),(56,q(17,-10,(5,-47),(63,44)))],76,40,20,30,60); CL['HammerHeft']['attrs']={}
# the stance breathes: upper body rides on the hips, feet stay
def ride(i,N,n=2):
    g=GH['frame']; a=2*math.pi*i/N; T,t=g['Torso']; piv=t+T@np.array([0,-1,0]); X=ry(rad(2.2*math.sin(a)))@rx(rad(1.5*math.sin(n*a-.3)-1.5*math.sin(-.3))); dy=np.array([.05*math.sin(a),.05*math.sin(n*a),0]); o={'HumanoidRootPart':(I3,np.zeros(3))}
    for k in('Torso','Head','Right Arm','Left Arm','Handle'): R,c=g[k]; o[k]=(X@R,piv+X@(c-piv)+dy)
    R,c=o['Head']; nk=c-R[:,1]*.5; H=ry(rad(8*math.sin(2*a)*(.6+.4*math.sin(a+1))))@R; o['Head']=(H,nk+H[:,1]*.5)
    for k,s in(('Right Leg',1),('Left Leg',-1)):
        R,c=g[k]; so=c-R[:,1]; hip0=T@np.array([s*.5,-1,0])+t; off=T.T@(c+R[:,1]-hip0); T2,t2=o['Torso']; hip=t2+T2@(np.array([s*.5,-1,0])+off); y=unit(hip-so); x=unit(R[:,0]-y*(R[:,0]@y)); o[k]=(np.stack([x,y,np.cross(x,y)],1),hip-y)
    return o
CL['HammerReady']={'frames':[flat(ride(i,180)) for i in range(181)],'attrs':{},'weapon':'Hammer','step':2,'loop':1,'pri':'Idle','bspin':[0],'fly':[0]}
# carried on the right shoulder, the other arm free: walk still, run bounces once a stride
def sh(p,b):
    A=eul(0,0,0)@np.stack([[1,0,0],[0,1,0],[0,0,1]],0); arm=D(4,-14+p); R=frames_along(np.array([-I3[:,1],arm]),I3,'arm',[])[1]; piv=np.array([1.55,.5,-.05]); hand=piv+R@np.array([0,-1.4,0]); up=D(-4,180-(44+b)); H=frames_along(np.array([I3[:,1],up]),I3,'blade',[])[1]
    o={k:(I3,np.zeros(3)) for k in PN}; o['Head']=(I3,np.array([0,1.5,0])); o['Left Arm']=(I3,np.array([-1.5,0,0])); o['Right Leg']=(I3,np.array([.5,-2,0])); o['Left Leg']=(I3,np.array([-.5,-2,0])); o['Right Arm']=(R,piv-R[:,1]*.5); o['Handle']=(H@rx(rad(-20))@rz(rad(-10)),hand); return flat(o) # the tilt clears the body through every parkour move (searched with ParkourAuthor.check)
CL['HammerCarry']={'frames':[sh(0,0),sh(0,0)],'step':60}
CL['HammerRunCarry']={'frames':[sh(4*math.sin(2*math.pi*i/16),5*math.sin(2*math.pi*i/16-.7)) for i in range(17)],'step':3}
for k in('HammerCarry','HammerRunCarry'): CL[k].update(attrs={},weapon='Hammer',loop=1,pri='Action',only='Right Arm,Handle',bspin=[0],fly=[0])
for k in('Draw_Hammer','HammerRest','HammerHeft'): CL[k]['pri']='Action' # PRI = written by SlashAuthor.build as they are
json.dump({'clips':CL,'weapons':{'Hammer':parts}},open('hset.json','w'))
# ---- checks
HP=np.array([[a*.78,y,b*1.24] for a in(-1,1) for y in(3.3,4.9) for b in(-1,0,1)])
for n,c in CL.items():
    F=np.array(c['frames']).reshape(len(c['frames']),8,12); m=[]; N=len(F)-1
    for p in range(1,8): a=[math.degrees(math.acos(np.clip((np.trace(F[i,p,3:].reshape(3,3).T@F[i+1,p,3:].reshape(3,3))-1)/2,-1,1))) for i in range(N)]; m.append('%s%.0f@%d'%(PN[p].replace('Right ','r').replace('Left ','l')[:5],max(a),np.argmax(a)))
    hp=[(F[i,7,:3]+HP@F[i,7,3:].reshape(3,3).T) for i in range(N+1)]; low=[h[:,1].min() for h in hp]
    def hin(i):
        w=0; P2=F[i,7,:3]+np.array([[a*.7,y,b*1.15] for a in(-1,0,1) for y in(3.4,4.1,4.8) for b in(-1,-.5,0,.5,1)])@F[i,7,3:].reshape(3,3).T
        for nm,h in(('Torso',(1,1,.5)),('Head',(.6,.6,.6)),('Right Arm',(.5,1,.5)),('Left Arm',(.5,1,.5)),('Right Leg',(.5,1,.5)),('Left Leg',(.5,1,.5))): j=PN.index(nm); w=max(w,depth(P2,F[i,j,3:].reshape(3,3),F[i,j,:3],h))
        return w
    hi=[hin(i) for i in range(N+1)]
    l=lint({**c,'attrs':{'CancelTime':N/60}}); print(f'{n:14}',{k:'%.2f@%d'%v for k,v in l.items() if v[0]>.1},'head-in %.2f@%d low %.2f@%d |'%(max(hi),np.argmax(hi),min(low),np.argmin(low)),' '.join(m))
from PIL import Image,ImageDraw
for vw in [v for v in _a if ':' not in v]:
    M=rend.view(vw); names=[n for n in CL if n not in('HammerReady','HammerRunCarry')]; W=Image.new('RGB',(12*170,len(names)*170))
    for r,n in enumerate(names):
        fr=CL[n]['frames']
        for k,i in enumerate(np.linspace(0,len(fr)-1,12).round().astype(int)):
            im=rend.raster(fr[i],parts,M,170,12); h=CL[n]['attrs'].get('HitTime',-1)*60; ImageDraw.Draw(im).text((3,2),f'{n} f{i}',fill=(255,255,0)); W.paste(im,(k*170,r*170))
    W.save(f'hs_{vw}.png')

for z in [v for v in _a if ':' in v]:
    vw,n=z.split(':'); M=rend.view(vw); fr=CL[n]['frames']; e=round(CL[n]['attrs'].get('CancelTime',(len(fr)-1)/60)*60); W=Image.new('RGB',(8*240,480))
    for k,i in enumerate(np.linspace(0,e,16).round().astype(int)): im=rend.raster(fr[i],parts,M,240,17); ImageDraw.Draw(im).text((3,2),f'{n} f{i}',fill=(255,255,0)); W.paste(im,(k%8*240,k//8*240))
    W.save(f'hz_{n}.png')
