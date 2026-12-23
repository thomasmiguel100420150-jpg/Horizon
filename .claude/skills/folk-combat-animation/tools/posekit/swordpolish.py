# the normal sword (Slash1-5, Heavy1-4), re-keyed: straight cut planes, alternating sides, coil -> snap -> stop. py swordpolish.py -> sword_new.json
import json,math,sys
import numpy as np
import run,moves; from arch import *; from lint import lint
M=moves.M
BACK={'rx':.6,'rz':.45,'rt':-20,'lx':-.6,'lz':-.45,'lt':6}  # weight on the rear foot while coiled
def cut(s,tau,lift,w,o,h,f,c,n,frm=None,feet=None,big=0,deep=0):
    """s -1 forehand (starts right) / +1 backhand. tau + = cuts down, - = rises.
    big coil held w..o, the whole body thrown into the hit, finish pose frozen f..c"""
    el=lambda th:lift+math.degrees(math.atan(math.tan(math.radians(tau))*math.sin(math.radians(th))))
    ae=lambda th:max(-62,min(72,tau*1.35*math.sin(math.radians(th))+(14 if th>0 else -4)))
    def q(th,arm,yaw,pitch,z,y,hy,left,**x): return {'blade':(s*th,el(th)),'arm':(s*arm,ae(th)),'yaw':s*yaw,'pitch':pitch,'z':z,'y':y,'hp':pitch*.3,'hy':-s*hy,'left':left,**x}
    OUT=(96,-34) if s<0 else (34,-40); IN=(30,-20) if s<0 else (112,-50)
    B=big*.5; back=dict(BACK) if s<0 else {**BACK,'rz':-.35,'lz':.45}; fw=feet or RLb
    coil=q(135+B,74+B*.4,62+B*.4,10,.22,-.05,8,IN,**back)
    r=[(max(2,round(w*.6)),q(105,56,38,4,.14,-.04,5,IN,**back)),(w,coil),(o,q(146+B,80+B*.4,70+B*.4,11,.26,-.08,9,IN,**back))]
    d=h-o
    for u,th,ar,yw in((.3,120,70,54),(.55,88,52,32),(.78,46,28,10)): r.append((round(o+d*u),{'blade':(s*th,el(th)),'arm':(s*ar,ae(th)),'yaw':s*yw}))
    r+=[(h,q(0,0,-18,-21-deep,-.5-deep*.02,-.17-deep*.02,-4,(78,-50) if s<0 else (60,-56),**fw)),
        (h+1,{'blade':(-s*52,el(-52)),'arm':(-s*30,ae(-52))}),
        (h+3,q(-108-B*.5,-74,-58-B*.3,-26-deep,-.62,-.23-deep*.02,-10,OUT,**fw)),
        (f,q(-124-B*.5,-84,-66-B*.3,-27-deep,-.6,-.25-deep*.02,-11,OUT,**fw)),
        (c,q(-126-B*.5,-86,-67-B*.3,-26-deep,-.62,-.23-deep*.02,-11,OUT,**fw))]
    a={'HitTime':h/60,'TrailOn':(h-5)/60,'TrailOff':(h+5)/60,'CancelTime':c/60,'LungeOn':(h-6)/60,'LungeOff':h/60}
    m={}
    for f_,q_ in r: m.setdefault(f_,{}).update(q_)
    return sorted(m.items()),a,n,frm
def put(name,spec):
    r,a,n,frm=spec; old=M[name]['attrs']; a={**{k:v for k,v in old.items() if k not in('HitTimes',)},**a}
    M[name]={'keys':K(*r),'attrs':a,'len':n}; moves.GUARD[name]='SwordReady'
    if frm: M[name]['from']=frm
RL_={**RL,'rz':-1.0,'lz':.75}; LL_={**LL,'rz':.6,'lz':-.9}; RLb={**RL,'rz':-1.25,'lz':.95}
def raw(name,rows,n,hits,cancel,frm=None,on=None,off=None):
    a={k:v for k,v in M[name]['attrs'].items() if k not in('HitTimes','LungeSpeed')}
    a.update(HitTime=hits[0]/60,TrailOn=(on if on is not None else hits[0]-5)/60,TrailOff=(off or hits[-1]+6)/60,CancelTime=cancel/60,LungeOn=(hits[0]-6)/60,LungeOff=hits[0]/60)
    if len(hits)>1: a['HitTimes']=','.join(f'{h/60:.3f}' for h in hits)
    M[name]={'keys':K(*rows),'attrs':a,'len':n}; moves.GUARD[name]='SwordReady'
    if frm: M[name]['from']=frm
LLb={**LL,'rz':.95,'lz':-1.25}
def stab(t,feet,yaw=22,low=-3,deep=0):  # drawn back beside the ribs, then straight through on a new foot
    out={'arm':(0,low),'blade':(0,0),'yaw':yaw,'pitch':-10-deep,'left':(140,-30),'sf':.45,'z':-.42-deep*.01,'y':-.18-deep*.01,**feet}
    return [(t-6,{'arm':(-120,-42),'blade':(-4,3),'yaw':-36,'pitch':2,'left':(10,-16),'z':.22}),(t-3,{'arm':(-110,-48),'blade':(-2,2),'yaw':-22}),(t,out),(t+3,out)]
def merge(*p):
    m={}
    for part in p:
        for f,q in part: m.setdefault(f,{}).update(q)
    return sorted(m.items())
def twirl(rows,t0,t1,turns=1): return merge(rows,[(t0,{'bspin':0}),(t1,{'bspin':360*turns})])  # the blade windmills in the hand
# light chain: cleave (step right) -> rising (step left) -> twin cut flurry -> spin slash -> front flip slam
put('Slash1',cut(-1, 40, 0, 8,11,16,24,30,56,feet=RLb))
put('Slash2',cut( 1,-45, 8, 7,10,15,22,28,54,'Slash1',feet=LLb,big=12))
A_=cut(-1,30,0, 6,8,13,16,20,30,feet=RLb)[0]; B_=cut(1,-26,2, 5,6,11,19,27,50,feet=LLb,big=14)[0]
flurry=merge([r for r in A_ if r[0]<=16],[(f+17,q) for f,q in B_ if f+17>18])
raw('Slash3',flurry,70,[13,28],44,'Slash2',on=8,off=33)
raw('Slash4',twirl(spin_lr(5,8,18,24,36),30,46),58,[18],32,'Slash3',on=8)
raw('Slash5',twirl(flipchop(6,9,31,29,34,41,54,y=3.6),56,74),84,[34],54,'Slash4')
# heavies: stomp slam, double whirlwind, rising spin launcher, triple stab rush
raw('Heavy1',twirl(slam(10,26,35,40,46,60,feet=RLw),4,22),92,[40],60)
raw('Heavy2',whirl(14,20,32,48,56,68,4),96,[32,48],66,on=20,off=54)
h=36; raw('Heavy3',twirl(rise_rl(24,h-5,h,h+6,62)+[(h+1,{'spin':0}),(h+6,{'spin':110,'hy':20}),(h+14,{'spin':345}),(h+18,{'spin':360,'hy':4})],3,20),94,[h],62)
rush=merge(stab(18,RLb),stab(30,LLb,yaw=26,low=10),[r for r in stab(46,RLb,yaw=28,low=-8,deep=8) if r[0]>33],[(62,{'arm':(2,-8),'blade':(0,-2),'yaw':28,'pitch':-18,**RLb})])
raw('Heavy4',rush,88,[18,30,46],66,on=12,off=52)
NAMES=['Slash1','Slash2','Slash3','Slash4','Slash5','Heavy1','Heavy2','Heavy3','Heavy4']
if __name__=='__main__':
    res={}
    for g in(NAMES[:5],['Heavy1'],['Heavy2'],['Heavy3'],['Heavy4']): res.update(run.chainrun(g))
    json.dump({'clips':{n:res[n][0] for n in NAMES},'weapons':run.d['weapons']},open('sword_new.json','w'))
    for n in NAMES:
        c,i=res[n]; a=c['attrs']; F=np.array(c['frames'])
        tip=F[:,84:87]+F[:,87:96].reshape(-1,3,3)[:,:,1]*run.BL[c['weapon']]; v=np.linalg.norm(np.diff(tip,axis=0),axis=1)*60; h=round(a['HitTime']*60)
        l=lint(c); print(f"{n:7}"+' '.join(f'{k}{x[0]:.2f}@{x[1]}' for k,x in l.items() if x[0]>.12),f"| hit {a['HitTime']:.2f} cancel {a['CancelTime']:.2f} tip@hit {v[max(0,h-2):h+2].max():.0f} peak {v.max():.0f}@{v.argmax()} hipmin {F[:,13].min():.2f} bladefix {i['bfix']:.0f}")
