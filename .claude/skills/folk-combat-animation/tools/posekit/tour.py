# the set's tour for the film: plays the clips the way GaitPlayer / FreeMove / SwordCombat do (fades, take-off, flight, combo cancels). py tour.py <set> all.json out.json (setpipe.py film runs it)
import json,numpy as np,math
import sys; SP=__import__('set_'+sys.argv[1]); T_=SP.TOUR; N_=SP.NAME
d=json.load(open(sys.argv[2])); W_=d['clips'][N_+'Walk']['attrs']['Foot']; C={k:np.array(v['frames']).reshape(len(v['frames']),-1,12) for k,v in d['clips'].items()}; G,JV,FV=T_['g'],T_['v'],T_.get('flip',40.); kick=[]
def proj(M): u,s,v=np.linalg.svd(M); return u@np.diag([1,1,np.sign(np.linalg.det(u@v))])@v
def mix(a,b,w):
    o=a*(1-w)+b*w
    for p in range(len(o)): o[p,3:]=proj(o[p,3:].reshape(3,3)).reshape(9)
    return o
# fx = what FreeMove / SwordDash would draw: puffs [frame, x,y,z, count, size, see-through, floor tint 1|air 0], wind = frames with the limb trails on
fx=[]; wind=[]; dirt=[]; # dirt = FreeMove's scuff(): [frame, x, z, grains, scuff size, see-through, speed]
foot=[True,True]; out=[]; trk=[]; S=dict(y=0.,z=0.,v=0.,vy=0.); cur=None; old=None; fade=0; fl=1
def samp(c): n,t,sp,loop=c; F=C[n]; N=len(F)-1; x=t%N if loop else min(t,N); i=int(x); return F[i]*(1-(x-i))+F[min(i+1,N)]*(x-i)
def play(n,f=8,sp=1.,loop=False):
    global cur,old,fade,fl; old=last.copy() if cur else None; cur=[n,0.,sp,loop]; fade,fl=0,f
last=None
FLIPS=(N_+'Front',)
def scuffs(g,size,see):
    for p in(5,6): t=last[p,:3]-last[p,3:].reshape(3,3)[:,1]; dirt.append([len(out)-1,float(t[0]),float(t[2]+S['z']),g,size,see,S['v']])
def dust(n,size,see=.6,y=0.,tint=1): fx.append([len(out)-1,0,y-2.8,S['z'],n,size,see,tint])
def tick(v=None):
    global fade,last
    if v is not None: S['v']+=(v-S['v'])*.22
    S['z']-=S['v']/60; q=samp(cur).copy()
    if old is not None and fade<fl: w=(fade+1)/(fl+1); q=mix(old,q,w*w*(3-2*w))
    last=q.copy(); w=q.copy(); w[:,1]+=S['y']; w[:,2]+=S['z']; out.append([round(float(x),4) for x in w.reshape(-1)]); trk.append([S['z'],S['y']]); f=len(out)-1
    if cur[0] in FLIPS and .06<cur[1]/60<.64: wind.append(f)
    for i,p in enumerate((5,6)):
        toe=w[p,:3]-w[p,3:].reshape(3,3)[:,1]; h=toe[1]-S['y']
        if h>-2.55: foot[i]=False
        elif h<-2.8 and not foot[i]:
            foot[i]=True
            if S['v']>9 and S['y']==0: fx.append([f,float(toe[0]),-2.85,float(toe[2]),2,1.1,.68,1]); dirt.append([f,float(toe[0]),float(toe[2]),3,1,.72,S['v']])
    cur[1]+=cur[2]; fade+=1
def run(n,frames,v,sp=1.,loop=True,f=14):
    if cur is None or cur[0]!=n: play(n,f,sp,loop)
    for _ in range(frames): tick(v)
def jump(clip,flip=None,at=.42,v=None): # at = seconds after take-off of the second press
    play(clip,4)
    for _ in range(8): tick(v)
    S['vy']=JV; t=0; did=False; dust(6,2.6); scuffs(4,1.3,.6)
    while True:
        if flip and not did and t>=at: S['vy']=max(S['vy'],FV); T=(S['vy']+math.sqrt(S['vy']**2+2*G*S['y']))/G; play(flip,5,min(1.7,max(.8,.68/(T-.05)))); did=True; dust(4,1.8,.8,S['y']+.2,0)
        S['vy']-=G/60; S['y']+=S['vy']/60; t+=1/60
        if S['y']<=0: S['y']=0; break
        tick(v)
def land(run_=None,n=14):
    kick.append([len(out),.45 if not run_ else .25]); dust(16,5); scuffs(9,2.2,.45); play(N_+'Land' if not run_ else run_,3)
    for _ in range(50 if not run_ else 12): tick(0 if not run_ else 15)
wk,rn,rs=T_['walk'],T_['run'],T_.get('runrate',1.2); R_=N_+'Ready'; has=lambda k:N_+k in C # clips a set does not bring are skipped
run(N_+'Calm',80,0) if has('Calm') else run(R_,50,0)
if T_.get('idle') and not has('Calm'):
    play(T_['idle'],8)
    for _ in range(len(C[T_['idle']])-7): tick(0)
    run(R_,10,0,f=8)
run(N_+('Stroll' if has('Stroll') else 'Walk'),130,wk,wk/W_,f=16); run(N_+'Run',130,rn,rs,f=14)
if has('LeapR'): jump(N_+'LeapR',v=rn); land(N_+'LandRunR'); run(N_+'Run',50,rn,rs,f=8)
if has('Stop'):
    play(N_+'Stop',6)
    for _ in range(60): tick(0)
run(R_,20,0,f=9)
if has('Jump'): jump(N_+'Jump',*([N_+'Front',.28] if has('Front') else [])); land(); run(R_,30,0,f=9)
def flow(a,b,hold): # an authored stance change, then the stance it ends in
    play(f'{N_}{a}_{b}',8)
    for _ in range(len(C[f'{N_}{a}_{b}'])-1): tick(0)
    run(N_+b,hold,0,f=2)
if has('Calm_Ready'):
    for a,b,h in(('Ready','Calm',20),('Calm','Ready',20),('Ready','Water',24),('Water','Wind',24),('Wind','Moon',24)): flow(a,b,h)
if has('Moon_Sheath'): flow('Moon','Sheath',70); flow('Sheath','Ready',20); flow('Ready','Sheath',50) # the saya: iai stance, draw, back in, then the combo out of it
AT=[k for k in C if 'HitTime' in d['clips'][k]['attrs']]; AT=[k for k in AT if k[-2]!='H' or k[:-2]==N_]; LT=[k for k in AT if k[-2]!='H']; MARK=[]
if has('MoonH1'): LT[0]=N_+'MoonH1' # out of the guard he stands in
if has('SheathH1'): LT[0]=N_+'SheathH1'
for n in LT: # the combo, cut where the next press takes over; then the heavies whole
    play(n,3); t=d['clips'][n]['attrs']; h=round(t['HitTime']*60); MARK.append([n,len(out)+h])
    for i in range(round(t['CancelTime']*60) if n!=LT[-1] else len(C[n])-1):
        tick(0)
        if i==h: kick.append([len(out)-1,.35])
run(R_,30,0,f=6)
for n in AT:
    if n in LT: continue
    play(n,3); h=round(d['clips'][n]['attrs']['HitTime']*60); MARK.append([n,len(out)+h])
    for i in range(len(C[n])-1):
        tick(0)
        if i==h: kick.append([len(out)-1,.6]); dust(10,4)
    run(R_,30,0,f=6)
a=np.array(trk); k=np.hanning(31); k/=k.sum(); sm=np.stack([np.convolve(np.r_[[c[0]]*15,c,[c[-1]]*15],k,'valid') for c in a.T],1)
P=np.array(out).reshape(len(out),-1,12); m=np.linalg.norm(np.diff(P[:,1:7,:3],axis=0),axis=2).max(1); i=m.argsort()[-5:]; print(len(out),'frames; fastest part per frame',[(int(x),round(float(m[x]),2)) for x in i])
json.dump({'weapons':d['weapons'],'preview':out,'track':sm.tolist(),'fx':fx,'wind':wind,'dirt':dirt,'kick':kick,'pct':100,'mark':MARK},open(sys.argv[3],'w'))
