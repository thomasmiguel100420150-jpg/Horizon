# attack archetypes. Every one is written in facing space: az + = left, el + = up (over 90 = over the top), one row per key frame.
# phases (frames): w wound up, o cut starts, h contact, f cut spent, c next move may start. Torso: chest twist + a little lean, never side to side.
from eng import D
def LG(az,el): return (az*.45,el-16) if az<56 else (az*.45+(az-56)*1.35,el-8)
def K(*rows):
    d={}
    for r in rows:
        if isinstance(r,list):
            for q in r: rows=rows  # (lists are flattened by J)
        f,q=r
        for k,v in q.items(): d.setdefault(k,[]).append((f,D(*(LG(*v) if k=='left' else v)) if k in('arm','left','blade') else v))
    return d
def J(*parts):
    out=[]
    for p in parts: out+=p if isinstance(p,list) else [p]
    return out
def mix(a,b,k): return a+(b-a)*k
RL={'rx':.62,'rz':-.85,'rt':-4,'lx':-.62,'lz':.6,'lt':16}   # right foot forward
LL={'rx':.64,'rz':.65,'rt':-22,'lx':-.6,'lz':-.85,'lt':4}   # left foot forward
RLw={**RL,'rz':-1.2,'lz':.95}
SQ={'rx':.72,'rz':.15,'rt':-14,'lx':-.72,'lz':-.1,'lt':14}  # square
def rows(w,o,h,f,c,W,O,M,H,F_,C,feet,feetw=None):
    r=[(w,{**W,'z':.1,**(feetw or {})}),(o,O),(mix(o,h,.55),M),(h,{**H,'z':-.17,**(feet or {})}),(f,{**F_,'z':-.19,**(feet or {})})]
    if c: r.append((c,{**C,**(feet or {})}))
    return r
# ---- one-handed sword / axe
def down_rl(w,o,h,f,c=None,feet=RL,fw=None,hi=62,y=1): # forehand, high right to low left
    return rows(w,o,h,f,c,{'yaw':-30*y,'pitch':-1,'arm':(-60,hi),'blade':(-165,52),'left':(34,-30),'hy':-6,'hp':-2},
     {'yaw':-32*y,'pitch':-1,'arm':(-58,hi-2),'blade':(-156,50),'left':(38,-26)},{'arm':(-44,40),'blade':(-84,46)},
     {'yaw':4,'pitch':-7,'arm':(-8,4),'blade':(0,8),'left':(74,-54),'hy':2},{'yaw':26,'pitch':-10,'arm':(32,-30),'blade':(96,-22),'left':(124,-50),'hy':4},
     {'yaw':28,'pitch':-9,'arm':(38,-35),'blade':(112,-16),'left':(126,-52)},feet,fw)
def back_lr(w,o,h,f,c=None,feet=RL,fw=None,el=0): # backhand, left to right
    return rows(w,o,h,f,c,{'yaw':30,'pitch':-4,'arm':(40,-10+el),'blade':(134,14+el),'left':(104,-60),'hy':5},
     {'yaw':32,'pitch':-4,'arm':(38,-10+el),'blade':(128,12+el),'left':(104,-60)},{'arm':(22,-6+el),'blade':(72,4+el)},
     {'yaw':2,'pitch':-6,'arm':(-12,0+el),'blade':(-6,0+el),'left':(62,-56),'hy':0},{'yaw':-24,'pitch':-3,'arm':(-58,12+el),'blade':(-116,16+el),'left':(30,-50),'hy':-4},
     {'yaw':-27,'pitch':-1,'arm':(-64,18+el),'blade':(-132,26+el),'left':(26,-50)},feet,fw)
def chop(w,o,h,f,c=None,feet=RL,fw=None,two=0,deep=0): # overhead, down the middle
    t={'two':two}
    return rows(w,o,h,f,c,{'yaw':-12,'pitch':4,'arm':(-12,114),'blade':(-8,200),'left':(30,-16),'hy':-2,'hp':1,'two':0},
     {'yaw':-12,'pitch':5,'arm':(-12,112),'blade':(-8,196),'left':(30,-14),'two':0},{'arm':(-9,74),'blade':(-6,132)},
     {'yaw':5,'pitch':-11-deep/2,'arm':(0,6),'blade':(1,18),'left':(66,-54),'hp':-4,**t},{'yaw':10,'pitch':-15-deep,'arm':(8,-36),'blade':(8,-34),'left':(104,-54),'hp':-5,**t},
     {'yaw':10,'pitch':-13-deep,'arm':(10,-42),'blade':(10,-34),'left':(108,-56),'two':two},feet,fw)
def rise_rl(w,o,h,f,c=None,feet=LL,fw=None): # scooped low right, ripped up to the left
    return rows(w,o,h,f,c,{'yaw':-32,'pitch':-9,'arm':(-64,-42),'blade':(-150,-14),'left':(40,-34),'hy':-5,'hp':-3},
     {'yaw':-34,'pitch':-10,'arm':(-62,-42),'blade':(-140,-18),'left':(42,-30)},{'arm':(-44,-30),'blade':(-82,-26)},
     {'yaw':2,'pitch':-3,'arm':(-10,6),'blade':(-6,-2),'left':(74,-52),'hy':2},{'yaw':26,'pitch':6,'arm':(30,48),'blade':(70,72),'left':(118,-46),'hy':4},
     {'yaw':28,'pitch':5,'arm':(34,54),'blade':(100,72),'left':(122,-48)},feet,fw)
def rise_up(w,o,h,f,c=None,feet=RL,fw=None): # crouched, the tip low in front, ripped straight up the centre line
    return rows(w,o,h,f,c,{'yaw':-22,'pitch':-10,'arm':(-28,-62),'blade':(-70,-24),'left':(44,-36),'hy':-4,'hp':2},
     {'yaw':-24,'pitch':-11,'arm':(-26,-62),'blade':(-60,-26),'left':(46,-34)},{'arm':(-16,-44),'blade':(-28,-30)},
     {'yaw':2,'pitch':-3,'arm':(-6,4),'blade':(-4,-2),'left':(80,-54),'hp':0},{'yaw':12,'pitch':6,'arm':(-8,72),'blade':(-8,100),'left':(112,-46),'hp':4},
     {'yaw':12,'pitch':6,'arm':(-10,82),'blade':(-12,118),'left':(116,-48)},feet,fw)
PIV={'rx':.5,'rz':.3,'ry':.28,'rt':-8,'lx':-.38,'lz':-.05,'lt':6,'ly':0}; PIVL={'rx':.38,'rz':-.05,'ry':0,'rt':-6,'lx':-.5,'lz':.3,'ly':.28,'lt':8}
def hold(f,c,**q): return [(c,q)]
def spin_lr(w,o,h,f,c,feet=LL,turn=-360): # backhand carried round by a full turn to the right
    r=back_lr(w,o,h,f,c,feet,None,0); sp=[(w,{'spin':14,'hy':8}),(o,{'spin':-20,'hy':-30}),(mix(o,h,.5),PIVL),(mix(o,h,.6),{'spin':-200,'hy':20}),(h,{'spin':turn+40,'hy':-12}),(f,{'spin':turn,'hy':-4})]
    r[1][1].update(arm=(26,-12),blade=(96,-4)); r[2][1].update(arm=(6,-14),blade=(38,-10),left=(84,-46))
    return r+sp
def spin_rl(w,o,h,f,c,feet=RL,turn=360,low=0): # forehand carried round by a full turn to the left
    r=rows(w,o,h,f,c,{'yaw':-26,'pitch':-2,'arm':(-62,12),'blade':(-140,14),'left':(36,-34),'hy':-5},{'yaw':-28,'pitch':-5,'arm':(-58,4-low),'blade':(-128,2-low),'left':(44,-38)},
     {'arm':(-44,-6-low),'blade':(-84,-8-low),'left':(60,-44)},{'yaw':2,'pitch':-7,'arm':(-12,-4-low),'blade':(-16,-4-low),'left':(84,-48)},
     {'yaw':26,'pitch':-5,'arm':(34,-8-low),'blade':(92,-4),'left':(120,-48),'hy':4},{'yaw':28,'pitch':-4,'arm':(40,-12),'blade':(112,0),'left':(124,-50)},feet,None)
    return r+[(w,{'spin':-12}),(o,{'spin':24,'hy':26}),(mix(o,h,.5),PIV),(mix(o,h,.6),{'spin':turn-170,'hy':-24}),(h,{'spin':turn-30,'hy':10}),(f,{'spin':turn,'hy':4})]
def whirl(w,o,h1,h2,f,c,low=0): # two low turns to the left, the blade held out front, one cut per turn
    r=[(w,{'yaw':-28,'pitch':-4,'arm':(-62,0),'blade':(-136,6),'left':(38,-36),'spin':-14,**SQ}),(o,{'yaw':-26,'pitch':-6,'arm':(-56,-8-low),'blade':(-116,-6-low),'left':(50,-40),'spin':30,'hy':24}),
       (h1,{'yaw':-6,'pitch':-7,'arm':(-30,-10-low),'blade':(-30,-10-low),'left':(84,-40),'spin':360,'hy':10,**LL}),(h2,{'yaw':0,'arm':(-16,-6-low),'blade':(-14,-6-low),'left':(88,-42),'spin':690,'hy':8,**RL}),
       (f,{'yaw':26,'pitch':-5,'arm':(34,-10),'blade':(92,-6),'left':(120,-48),'spin':720,'hy':4,**RL}),((o+h1)/2,PIV),((h1+h2)/2,PIVL),(c,{'yaw':28,'pitch':-4,'arm':(40,-14),'blade':(112,0),'left':(124,-50),**RL})]
    return r
def slam(w,t,o,h,f,c,two=1,feet=RL): # gather low, heave it over the head, strain, stomp and bury it
    r=g_chop(t*.8+w*.2,o,h,f,c,deep=4,feet=feet,fw=LL) if two else chop(t*.8+w*.2,o,h,f,c,feet,LL,0,4); r.insert(0,(w,{'yaw':14,'pitch':-10,'arm':(4,-30),'blade':(0,10),'left':(60,-50),'hy':3,'two':0,**SQ})); return r
def thrust(w,o,h,f,c,feet=RL): # drawn back level beside the ribs, then straight through
    return [(w*.55,{'arm':(-50,-40),'blade':(-20,6),'yaw':-16}),(w,{'yaw':-38,'pitch':1,'arm':(-118,-44),'blade':(-4,3),'left':(8,-14),'hy':-4,'z':.28,**LL}),(o,{'yaw':-40,'pitch':1,'arm':(-124,-42),'blade':(-3,3),'left':(8,-4)}),
      (mix(o,h,.62),{'arm':(-64,-52),'blade':(-2,2)}),(h,{'yaw':22,'pitch':-9,'arm':(0,-3),'blade':(0,0),'left':(140,-30),'sf':.45,'hy':2,'z':-.34,**RLw}),
      (f,{'yaw':24,'pitch':-9,'arm':(1,-3),'blade':(0,-1),'left':(144,-32),'sf':.45,'z':-.34,**RLw}),(c,{'yaw':10,'pitch':-5,'arm':(-6,-16),'blade':(0,2),'left':(110,-44),'sf':.1,**RL})]
def iai(w,o,h,f,c): # coiled side-on with the blade at the left hip, one waist-high draw cut, held
    return rows(w,o,h,f,c,{'yaw':36,'pitch':-12,'arm':(44,-34),'blade':(150,-14),'left':(70,-44),'hy':4},{'yaw':38,'pitch':-13,'arm':(42,-32),'blade':(146,-12),'left':(66,-42)},{'arm':(20,-18),'blade':(70,-8)},
      {'yaw':-2,'pitch':-9,'arm':(-16,-6),'blade':(-14,-6),'left':(96,-44),'hy':0},{'yaw':-30,'pitch':-6,'arm':(-66,0),'blade':(-112,0),'left':(122,-34),'hy':-4},{'yaw':-33,'pitch':-5,'arm':(-72,4),'blade':(-124,4),'left':(126,-34)},{**LL,'lz':-1.05,'rz':.85},{**SQ})
def flipchop(w,t0,t1,o,h,f,c,dirn=-1,y=5.2,cut=None): # crouch, somersault, chop on the way down
    r=cut(o-3,o,h,f,c,feet=RLw,fw=SQ) if cut else chop(o-3,o,h,f,c,RLw,SQ,0,3); dg=cut is not None; mid=(t0+t1)/2
    r=[(w,{'yaw':-8,'pitch':-14,'arm':(-30,-40),'blade':(-120,-20) if dg else (-60,-6),'left':(30,-40),'y':-.45,'flip':0,**SQ}),(t0,{'y':.3,'flip':0,'arm':(-24,30),'blade':(-40,-50) if dg else (-40,70),'left':(24,20)})]+r
    r+=[(mid,{'y':y,'flip':180*dirn,'rx':.5,'lx':-.5}),(t1,{'flip':360*dirn}),(h,{'y':-.05}),(f,{'y':-.35}),(c,{'y':-.2}),(mid,{'ry':.9,'ly':.9,'rz':-.25,'lz':-.15}),(h-1,{'ry':0,'ly':0})]
    return r
# ---- greatsword: both hands on the grip in front of the chest, the blade does the travelling
def g(w,o,h,f,c,W,M,H,F_,feet=RL,fw=None,two=(1,1,1,1)):
    Q=lambda q,t,y: {**{'yaw':q[0],'pitch':q[1],'arm':q[2],'blade':q[3],'two':t,'left':(26,-12) if q[2][1]>80 else (30,-30),'sf':.4 if t>.5 else 0},**y}
    r=[(w,{**Q(W,two[0],fw or {}),'z':.1}),(o,{**Q(W,two[0],{}),'yaw':W[0]*1.06}),(mix(o,h,.55),{'arm':M[0],'blade':M[1]}),(h,{**Q(H,two[1],feet),'z':-.17}),(f,{**Q(F_,two[2],feet),'z':-.19})]
    if c: r.append((c,{**Q(F_,two[3],feet),'yaw':F_[0]*1.05}))
    return r
def g_down(w,o,h,f,c=None,**k): return g(w,o,h,f,c,(-34,-1,(14,38),(-150,44)),((16,24),(-72,46)),(2,-8,(24,-6),(-4,14)),(28,-11,(44,-30),(82,-18)),**k)
def g_back(w,o,h,f,c=None,**k): return g(w,o,h,f,c,(36,-5,(56,-18),(128,10)),((44,-14),(66,4)),(4,-7,(22,-8),(0,2)),(-28,-3,(-2,10),(-104,18)),**k)
def g_rise(w,o,h,f,c=None,**k): return g(w,o,h,f,c,(-32,-9,(6,-38),(-132,-12)),((14,-32),(-76,-22)),(2,-5,(24,-8),(-4,2)),(26,6,(44,42),(58,78)),**k)
def g_riseup(w,o,h,f,c=None,**k): return g(w,o,h,f,c,(-18,-10,(14,-56),(-50,-20)),((18,-40),(-22,-24)),(0,-4,(20,-6),(-2,6)),(8,7,(22,66),(4,108)),**k)
def g_chop(w,o,h,f,c=None,deep=0,**k): return g(w,o,h,f,c,(-8,5,(18,104),(-4,196)),((18,70),(-3,132)),(3,-11-deep/2,(22,-2),(0,20)),(6,-16-deep,(24,-40),(2,-30)),two=(0,.9,1,1),**k)
def g_spin(w,o,h,f,c,turns=1,hits=None):
    r=g(w,o,h,f,c,(-32,-4,(10,-4),(-128,6)),((14,-12),(-84,-6)),(0,-7,(22,-12),(-10,-4)),(28,-6,(44,-18),(84,-4)),feet=RL,fw=SQ); T=360*turns
    r+=[(w,{'spin':-14}),(o,{'spin':26,'hy':24})]
    if turns==1: r+=[(mix(o,h,.5),PIV),(mix(o,h,.6),{'spin':190,'hy':-20}),(h,{'spin':330,'hy':8}),(f,{'spin':360,'hy':4})]
    else: r=[q for q in r if abs(q[0]-mix(o,h,.55))>.01]+[((o+hits[0])/2,PIV),((h+hits[0])/2,PIVL),(hits[0],{'spin':352,'arm':(16,-12),'blade':(-30,-8),'hy':8,**LL}),(h,{'spin':690,'hy':8}),(f,{'spin':720,'hy':4})]
    return r
# ---- dagger, reverse grip: the blade stands square out of the bottom of the fist; the fist leads a slash, the point leads a stab
def d(w,o,h,f,c,W,H,F_,feet=RL,fw=None):
    Q=lambda q,y: {**{'yaw':q[0],'pitch':q[1],'arm':q[2],'blade':q[3],'left':q[4]},**y}
    r=[(w,{**Q(W,fw or {}),'z':.08}),(o,{**Q(W,{}),'yaw':W[0]*1.08}),(h,{**Q(H,feet or {}),'z':-.16}),(f,{**Q(F_,feet or {}),'z':-.18})]
    if c: r.append((c,{**Q(F_,feet or {}),'yaw':F_[0]*1.06}))
    return r
def d_rl(w,o,h,f,c=None,**k): return d(w,o,h,f,c,(-32,2,(-74,14),(-160,-2),(40,-30)),(6,-7,(10,2),(-66,-8),(84,-50)),(34,-9,(52,-10),(-22,-12),(122,-46)),**k)
def d_lr(w,o,h,f,c=None,**k): return d(w,o,h,f,c,(34,-6,(54,0),(-18,-22),(112,-54)),(6,-7,(14,2),(-66,-14),(80,-54)),(-26,-3,(-62,10),(-146,-8),(34,-44)),**k)
def d_stab(w,o,h,f,c=None,**k): return d(w,o,h,f,c,(-14,4,(-14,112),(-6,26),(34,-14)),(4,-10,(-2,22),(0,-58),(72,-52)),(12,-16,(6,-26),(2,-92),(106,-50)),**k)
def d_rip(w,o,h,f,c=None,**k): return d(w,o,h,f,c,(-26,-12,(-38,-50),(-120,-30),(44,-34)),(0,-5,(-10,2),(-16,-76),(80,-52)),(14,6,(-8,74),(-6,-8),(114,-46)),**k)
def spun(r,w,o,h,f,T=360): s=1 if T>0 else -1; return r+[(w,{'spin':-12*s}),(o,{'spin':30*s,'hy':20*s}),(mix(o,h,.5),PIV),(mix(o,h,.6),{'spin':T*.55,'hy':-20*s}),(h,{'spin':T-30*s,'hy':8*s}),(f,{'spin':T,'hy':4*s})]

def quick(hits,w,f,c,amp=1): # alternating cuts with no stop between them: the extremes sit halfway between the hits
    r=[(w,{'yaw':-24*amp,'pitch':-2,'arm':(-54,22),'blade':(-122,26),'left':(40,-34),**SQ})]; side=1
    for i,h in enumerate(hits):
        n=hits[i+1] if i+1<len(hits) else None; e=(h+n)/2+.3 if n else f; s=side; tilt=(-14 if i%2==0 else 10)*(1 if i<2 else -1)
        r.append((h,{'yaw':2*s,'pitch':-7,'arm':(-10,2),'blade':(-4*s,4),'left':(84,-50),**(RL if i%2==0 else RL)}))
        r.append((e,{'yaw':24*s*amp,'pitch':-5,'arm':(30,tilt) if s>0 else (-54,tilt),'blade':(84,tilt) if s>0 else (-116,tilt),'left':(112,-50) if s>0 else (50,-42)})); side=-s
    r.append((c,{'yaw':-25*amp*side*1.0,'arm':(34,-14) if side<0 else (-58,6),'blade':(98,-8) if side<0 else (-126,14)})); return r
def d_quick(hits,w,f,c):
    out=[]; t=w
    for i,h in enumerate(hits):
        n=hits[i+1] if i+1<len(hits) else None; e=(h+n)/2-.2 if n else f; fn=d_rl if i%2==0 else d_lr
        q=fn(t,t+.5,h,e,None if n else c,feet=RL); out+=q if i==0 else q[2:]; t=e
    return out
def shift(r,**add): # nudge channels of a whole move
    for f,q in r:
        for k,v in add.items():
            if k in q: q[k]=q[k]*v
    return r
def toss(up,catch): # the blade leaves the hand, turns over three times and drops back into it
    return [(up,{'fly':0,'bspin':0}),((up+catch)/2,{'fly':4.2}),(catch,{'fly':0,'bspin':1080})]
