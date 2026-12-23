import json
from arch import *
M={}; GUARD={}
A={n:c['attrs'] for n,c in json.load(open('clips.json'))['clips'].items()}
SETG={'Slash':'SwordReady','Heavy':'SwordReady','Great':'HeavyReady','Swift':'SwiftReady','Axe':'AxeReady'}
LEN={}
def delay(n,d): # a rushed opener gets d more frames to wind up
    a=A[n]
    for k in list(a):
        if k=='HitTimes': a[k]=','.join(f'{float(x)+d/60:.3f}' for x in a[k].split(','))
        elif k!='LungeSpeed': a[k]+=d/60
    LEN[n]=d
for n,q in (('NGreat1',5),('NGreatH2',5),('NSlash4',2),('NAxe3',2),('NSlash3',1),('Slash1',1),('NSwift2',1),('Swift2',1),('NSwiftH2',3),('NSwiftH3',2)): delay(n,q)
def T(n): # o, h (list), f, c of a clip as it plays today
    a=A[n]; hs=[float(x)*60 for x in a['HitTimes'].split(',')] if 'HitTimes' in a else [a['HitTime']*60]
    return a['TrailOn']*60,hs,a['TrailOff']*60,a['CancelTime']*60
def put(n,r,frm=None):
    M[n]={'keys':K(*[q for q in r])}; b=n.lstrip('N'); GUARD[n]=('N' if n[0]=='N' else '')+next(v for k,v in SETG.items() if b.startswith(k))
    if frm: M[n]['from']=frm
    M[n]['attrs']=dict(A[n]); M[n]['add']=LEN.get(n,0)
def s1(n,fn,w,frm=None,sn=.25,**k): # one cut, on today's timing; the blade waits sn of the way in, then goes
    o,h,f,c=T(n); h=h[0]; o=min(mix(o,h,sn),h-4.2 if w<9 else h-5); f=max(f,h+3); put(n,fn(min(w,o-1),o,h,f,max(c,f+2),**k),frm)
# ---------------- TOTAL SET 1
s1('Slash1',down_rl,8.5); s1('Slash2',back_lr,5.5,'Slash1',feet=RL); s1('Slash3',rise_rl,6.5,'Slash2'); 
o,h,f,c=T('Slash4'); put('Slash4',spin_lr(6,o,h[0],f,c),'Slash3')
s1('Slash5',chop,13,'Slash4',sn=.5,deep=4,feet=RLw,fw=LL)
o,h,f,c=T('Heavy1'); put('Heavy1',slam(13,32,h[0]-5,h[0],h[0]+4,c,feet=RLw))
o,h,f,c=T('Heavy2'); put('Heavy2',spin_rl(30,o-4,h[0],h[0]+12,c,low=6))
o,h,f,c=T('Heavy3'); r=rise_rl(28,h[0]-5,h[0],h[0]+6,c)+[(h[0]+1,{'spin':0}),(h[0]+6,{'spin':110,'hy':20}),(h[0]+14,{'spin':345}),(h[0]+18,{'spin':360,'hy':4})]; put('Heavy3',r)
o,h,f,c=T('Heavy4'); put('Heavy4',thrust(26,h[0]-4.6,h[0],h[0]+6,c))
s1('Great1',g_down,13); s1('Great2',g_back,8,'Great1'); s1('Great3',g_rise,11,'Great2',feet=LL); s1('Great4',g_chop,26,'Great3',sn=.45,deep=5,feet=RLw,fw=LL)
o,h,f,c=T('GreatH1'); put('GreatH1',g_spin(30,o-4,h[0],h[0]+12,c)); s1('GreatH2',g_chop,26,sn=.2,deep=8,feet=RLw,fw=LL)
o,h,f,c=T('Swift1'); put('Swift1',J(d_rl(3,3.5,h[0],h[0]+2),d_lr(h[0]+3,h[0]+3.4,h[1],h[1]+3,c+1)))
o,h,f,c=T('Swift2'); put('Swift2',J(d_rl(2,2.6,h[0],h[0]+2),d_stab(h[0]+4,h[0]+4.5,h[1],h[1]+3,c)),'Swift1')
o,h,f,c=T('Swift3'); put('Swift3',J(spun(d_rl(4,6,h[0],h[0]+2,feet=LL),4,6,h[0],h[0]+3),d_lr(h[0]+4,h[0]+5,h[1],h[1]+3,c)),'Swift2')
o,h,f,c=T('Swift4'); put('Swift4',J(d_rip(14,16,h[0],h[0]+4),spun(d_rl(h[0]+8,h[0]+10,h[1],h[1]+3,c,feet=LL),h[0]+8,h[0]+10,h[1],h[1]+3)),'Swift3')
o,h,f,c=T('Swift5'); put('Swift5',flipchop(7,12,38,h[0]-4,h[0],h[0]+4,c,cut=d_stab),'Swift4')

def hits(n,*fr): M[n]['attrs'].update(HitTimes=','.join(f'{x/60:.3f}' for x in fr),HitTime=fr[0]/60)
put('SwiftH1',J(spun(d_rl(10,13,22,24.5),10,13,22,25),[q for q in d_lr(25,25.5,30,33)][2:],[(34,{'spin':360}),(44.5,{'spin':720,'hy':4})],[q for q in d_rl(34,35,41,45,60)][0:]))
M['SwiftH1']['keys']['spin']=[(10,-12),(13,30),(18,200),(22,340),(25,360),(34,350),(36,390),(41,690),(45,720)]; hits('SwiftH1',22,30,41); M['SwiftH1']['attrs'].update(TrailOn=14/60,TrailOff=46/60)
o,h,f,c=T('SwiftH2'); put('SwiftH2',flipchop(7,12,42,h[0]-4,h[0],h[0]+4,c,dirn=1,cut=d_stab))
o,h,f,c=T('SwiftH3'); put('SwiftH3',[(7,{'yaw':10,'pitch':-9,'arm':(-6,-30),'blade':(-70,-10),'left':(60,-50),'hp':0,**SQ}),(12,{'yaw':-4,'pitch':6,'arm':(-12,88),'blade':(-70,20),'left':(50,-40),'hp':22,**SQ}),(28,{'hp':30,'pitch':8,'arm':(-12,96),'blade':(-60,16),'left':(40,-30)}),(42,{'hp':14})]+toss(12,42)+d_stab(47,h[0]-4.5,h[0],h[0]+4,c,feet=RLw))
H=lambda r:shift(r,yaw=1.1,pitch=1.25)
s1('Axe1',lambda *a,**k:H(down_rl(*a,hi=74,**k)),10); s1('Axe2',lambda *a,**k:H(back_lr(*a,**k)),8,'Axe1'); s1('Axe3',chop,20,'Axe2',deep=5,feet=RLw,fw=LL)
o,h,f,c=T('AxeH1'); put('AxeH1',H(spin_rl(16,20,h[0],h[0]+9,c,low=4))); s1('AxeH2',lambda *a,**k:H(rise_rl(*a,**k)),22)
R=A['AxeThrow']['ReleaseTime']*60; put('AxeThrow',chop(14,R-7,R+1,R+6,A['AxeThrow']['CancelTime']*60,RLw,LL,0,3))
# ---------------- TOTAL SET 2: quick, upright, its own choreography
s1('NSlash1',rise_up,6)
def sp(n,fn,w,frm=None,**k): o,h,f,c=T(n); put(n,fn(w,w+2.5,h[0],h[0]+5,c,**k),frm)
sp('NSlash2',spin_rl,4,'NSlash1',feet=LL); s1('NSlash3',chop,7,'NSlash2',deep=3)
def pair(n,a,b,w,frm=None,ka={},kb={}):
    o,h,f,c=T(n); m=(h[0]+h[1])/2; put(n,J(a(w,max(w+.6,h[0]-4.2),h[0],m-.3,**ka),b(m,m+.4,h[1],h[1]+3.5,c,**kb)[(2 if h[1]-h[0]<9 else 1):]),frm)
pair('NSlash4',down_rl,back_lr,8,'NSlash3')
o,h,f,c=T('NSlash5'); put('NSlash5',iai(17,h[0]-5,h[0],h[0]+4,c),'NSlash4')
def long(n,a,b,w,w2,frm=None,ka={},kb={}): o,h,f,c=T(n); put(n,J(a(w,h[0]-5,h[0],h[0]+5,**ka),b(h[1]-w2,h[1]-4.5,h[1],h[1]+3.5,c,**kb)),frm)
long('NHeavy1',rise_up,chop,9,10,ka={'feet':LL},kb={'deep':2,'feet':RLw})
o,h,f,c=T('NHeavy2'); put('NHeavy2',whirl(9,12,h[0],h[1],h[1]+4,c,4))
o,h,f,c=T('NHeavy3'); put('NHeavy3',flipchop(6,10,34,h[0]-4,h[0],h[0]+4,c,dirn=-1))
o,h,f,c=T('NHeavy4'); put('NHeavy4',quick(h,7,h[-1]+3.5,c))
s1('NGreat1',g_riseup,10); M['NGreat1']['keys']['blade'].insert(0,(4.5,D(-95,30))); s1('NGreat2',g_chop,8,'NGreat1',deep=3)
o,h,f,c=T('NGreat3'); put('NGreat3',g_spin(6,8.5,h[0],h[0]+5,c),'NGreat2')
long('NGreat4',g_riseup,g_chop,9,10,'NGreat3',ka={'feet':LL},kb={'deep':4,'feet':RLw})
o,h,f,c=T('NGreatH1'); h=[19,31]; put('NGreatH1',g_spin(8,10,h[1],h[1]+4,c+6,turns=2,hits=h)); hits('NGreatH1',*h); M['NGreatH1']['attrs'].update(TrailOn=11/60,TrailOff=35/60,CancelTime=40/60,LungeOn=11/60,LungeOff=33/60); LEN['NGreatH1']=3; M['NGreatH1'].update(add=3)
pair('NGreatH2',g_down,g_back,7.5); 
pair('NSwift1',d_rl,d_lr,3); s1('NSwift2',d_rip,2,'NSwift1')
put('NSwift3',d_quick([8,14,20,26],3.5,29,33),'NSwift2'); hits('NSwift3',8,14,20,26); M['NSwift3']['attrs'].update(TrailOn=5/60,CancelTime=33/60,TrailOff=29/60); M['NSwift3']['add']=2
o,h,f,c=T('NSwift4'); put('NSwift4',spun(d_rl(2.5,4,h[0],h[0]+3,c),2.5,4,h[0],h[0]+3),'NSwift3')
long('NSwift5',d_rip,d_stab,5,9,'NSwift4',ka={'feet':LL},kb={'feet':RLw})
o,h,f,c=T('NSwiftH1'); r=d_rl(7,9,h[0],h[0]+5)+d_rl(h[1]-5,h[1]-4,h[1],h[1]+4,c)[2:]; r[2][1].update(yaw=0,arm=(-4,2),blade=(-70,-6)); r[3][1].update(yaw=0,arm=(0,0),blade=(-66,-6)); put('NSwiftH1',r+[(7,{'spin':-12}),(9,{'spin':20,'hy':20}),(h[0],{'spin':345,'hy':8}),(h[1],{'spin':690,'hy':8}),(h[1]+4,{'spin':720,'hy':4})])
s1('NSwiftH2',d_stab,8.5,feet=RLw); s1('NSwiftH3',d_lr,11,feet={**LL,'lz':-1.05,'rz':.85},fw=SQ)
s1('NAxe1',lambda *a,**k:H(rise_up(*a,**k)),5); s1('NAxe2',chop,6,'NAxe1',deep=4); sp('NAxe3',spin_rl,7,'NAxe2',feet=LL)
o,h,f,c=T('NAxeH1'); put('NAxeH1',whirl(7,10,h[0],h[1],h[1]+5,c,3)); o,h,f,c=T('NAxeH2'); put('NAxeH2',iai(12,h[0]-5,h[0],h[0]+5,c))
R=A['NAxeThrow']['ReleaseTime']*60; put('NAxeThrow',chop(9,R-6,R+1,R+5,A['NAxeThrow']['CancelTime']*60,RLw,LL,0,2))
M['Swift2']['attrs']['TrailOn']=.05
