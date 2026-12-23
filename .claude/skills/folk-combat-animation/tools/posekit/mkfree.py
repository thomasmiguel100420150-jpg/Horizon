# unarmed tour for the preview: plays the clips the way GaitPlayer / FreeMove do (fades, take-off, flight, turn rate), root motion included
import json,numpy as np,math
d=json.load(open('hset.json')); C={k:np.array(v['frames']).reshape(len(v['frames']),8,12) for k,v in d['clips'].items()}; G,JV,FV=110.,42.,44.
def proj(M): u,s,v=np.linalg.svd(M); return u@np.diag([1,1,np.sign(np.linalg.det(u@v))])@v
def mix(a,b,w):
    o=a*(1-w)+b*w
    for p in range(8): o[p,3:]=proj(o[p,3:].reshape(3,3)).reshape(9)
    return o
# fx = what FreeMove / SwordDash would draw: puffs [frame, x,y,z, count, size, see-through, floor tint 1|air 0], wind = frames with the limb trails on
fx=[]; wind=[]; dirt=[]; # dirt = FreeMove's scuff(): [frame, x, z, grains, scuff size, see-through, speed]
foot=[True,True]; out=[]; trk=[]; S=dict(y=0.,z=0.,v=0.,vy=0.); cur=None; old=None; fade=0; fl=1
def samp(c): n,t,sp,loop=c; F=C[n]; N=len(F)-1; x=t%N if loop else min(t,N); i=int(x); return F[i]*(1-(x-i))+F[min(i+1,N)]*(x-i)
def play(n,f=8,sp=1.,loop=False):
    global cur,old,fade,fl; old=last.copy() if cur else None; cur=[n,0.,sp,loop]; fade,fl=0,f
last=None
FLIPS=('FreeFront','FreeSideR','FreeSideL','FreeBack','FreeCork')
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
            if S['v']>18 and S['y']==0: fx.append([f,float(toe[0]),-2.85,float(toe[2]),2,1.1,.68,1]); dirt.append([f,float(toe[0]),float(toe[2]),3,1,.72,S['v']])
    cur[1]+=cur[2]; fade+=1
def run(n,frames,v,sp=1.,loop=True,f=14):
    if cur is None or cur[0]!=n: play(n,f,sp,loop)
    for _ in range(frames): tick(v)
def jump(clip,flip=None,at=.42,v=None): # at = seconds after take-off of the second press
    play(clip,4)
    for _ in range(5): tick(v)
    S['vy']=JV; t=0; did=False; dust(6,2.6); scuffs(4,1.3,.6)
    while True:
        if flip and not did and t>=at: S['vy']=max(S['vy'],FV); T=(S['vy']+math.sqrt(S['vy']**2+2*G*S['y']))/G; play(flip,5,min(1.7,max(.8,.72/(T-.05)))); did=True; dust(4,1.8,.8,S['y']+.2,0)
        S['vy']-=G/60; S['y']+=S['vy']/60; t+=1/60
        if S['y']<=0: S['y']=0; break
        tick(v)
def land(run_=None,n=14):
    dust(13,4.4); scuffs(7,1.7,.5); play('FreeLand' if not run_ else run_,3)
    for _ in range(34 if not run_ else 10): tick(0 if not run_ else 30)
run('FreeReady',70,0); run('FreeHop',100,0,loop=False); run('FreeReady',20,0); run('FreeWalk',100,10); run('FreeRun',90,30,f=12)
jump('FreeLeapR',v=30); land('FreeLandRunR'); run('FreeRun',45,30,f=8)
jump('FreeLeapL','FreeFront',v=30); land('FreeLandRunL'); run('FreeRun',45,30,f=8)
jump('FreeLeapR','FreeSideR',v=30); land('FreeLandRunR'); run('FreeRun',40,30,f=8); run('FreeReady',40,0,f=16)
jump('FreeJump'); land(); run('FreeReady',16,0); jump('FreeJump','FreeBack',.2); land(); run('FreeReady',16,0); jump('FreeJump','FreeCork',.2); land(); run('FreeReady',40,0)
a=np.array(trk); k=np.hanning(31); k/=k.sum(); sm=np.stack([np.convolve(np.r_[[c[0]]*15,c,[c[-1]]*15],k,'valid') for c in a.T],1)
P=np.array(out).reshape(-1,8,12); m=np.linalg.norm(np.diff(P[:,1:7,:3],axis=0),axis=2).max(1); i=m.argsort()[-5:]; print(len(out),'frames; fastest part per frame',[(int(x),round(float(m[x]),2)) for x in i])
json.dump({'weapons':{'None':[]},'preview':out,'track':sm.tolist(),'fx':fx,'wind':wind,'dirt':dirt},open('prev.json','w'))
