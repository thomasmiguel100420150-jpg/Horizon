# the flips of the other sets, finished frames in, finished frames out: time for a crouch first, one parabola, constant momentum, a landing that gives. py refly.py in.json out.json
import sys,json,math,numpy as np
from eng import *
exec(compile(open('air.py').read().split("if __name__")[0],'air','exec'))
PN=["HumanoidRootPart","Torso","Head","Right Arm","Left Arm","Right Leg","Left Leg","Handle"]
def un(f): f=np.array(f,float).reshape(8,12); return {k:(f[i,3:].reshape(3,3),f[i,:3].copy()) for i,k in enumerate(PN)}
def fl(q): return [float(x) for k in PN for x in(*q[k][1],*q[k][0].ravel())]
def at(fr,s): # the pose between two frames
    i=int(min(s,len(fr)-1.001)); u=s-i
    if u<1e-6: return dict(fr[i])
    o={}
    for k in PN:
        (A,a),(B,b)=fr[i][k],fr[i+1][k]; E=B@A.T; an=math.acos(np.clip((np.trace(E)-1)/2,-1,1)); ax=np.array([E[2,1]-E[1,2],E[0,2]-E[2,0],E[1,0]-E[0,1]]); L=np.linalg.norm(ax); o[k]=((axang(ax/L,an*u)@A if L>1e-9 else A),a*(1-u)+b*u)
    return o
def tilt(fr): U=np.array([q['Torso'][0][:,1] for q in fr]); return np.degrees(np.unwrap(np.arctan2(U[:,2],U[:,1])))
def about(q,deg): # whole body turned about its centre of mass
    c=comof(q); M=rx(rad(deg)); return {k:(v if k=='HumanoidRootPart' else (M@v[0],c+M@(v[1]-c))) for k,v in q.items()}
def flip(c,a,b,a2,add=0,lead=16,tail=20,tuck=1.3,keep=6,soft=0,**lp):
    '''a, b = old take-off and landing frames; a2 = new take-off, landing = b+add. Everything after b moves by `add` frames, so the hit keeps its distance to the landing'''
    fr=[un(f) for f in c['frames']]; n=len(fr)-1; b2=b+add; t=tilt(fr); s_=np.sign(t[b]-t[a]); tot=t[b]+(0)-t[a]; g=dict(turn(a2,b2,t[min(n,b+9)]-t[0],lead,tail,tuck)); out=[]
    for i in range(n+add+soft+1):
        s=i*a/a2 if i<a2 else (a+(b-a)*(i-a2)/(b2-a2) if i<b2 else (b+(i-b2)*3/(3+soft) if i<b2+3+soft else i-add-soft)) # soft = the first 3 frames on the floor take this many longer
        q=at(fr,s); now=np.interp(s,np.arange(n+1),t)-t[0]
        if a2-9<i<b2+9:
            want=np.interp(i,sorted(g),[g[k] for k in sorted(g)]); w=sm((i-a2+9)/8)*(1-sm((i-b2+2)/11)); q=about(q,(want-now)*w) # hands over to the old landing pose
        out.append(q)
    out=offfloor(leap(out,a2,b2,**lp),skip=(a2,b2-keep),tip=TIP)
    mv=lambda f:b2+(f-b)*(3+soft)/3 if b<=f<b+3 else f+add+(soft if f>=b+3 else 0)
    A={k:(round(mv(v*60))/60 if not isinstance(v,str) and 'Speed' not in k else v) for k,v in c['attrs'].items()}
    return {**c,'frames':[fl(q) for q in out],'attrs':A,'bspin':[0]*(len(out))}
def dip(fr,f0,f1,f2,d,lean=8): # down by d at f1 and back, feet planted
    for i in range(max(0,f0),min(len(fr)-1,f2)+1):
        x=sm((i-f0)/(f1-f0)) if i<=f1 else 1-sm((i-f1)/(f2-f1)); q=fr[i]; s={k:sole(q,k) for k in('Right Leg','Left Leg')}; hip=q['Torso'][1]+q['Torso'][0]@np.array([0,-1,0]); M=axang(np.array([1.,0,0]),-rad(lean*x)); o=np.array([0,-d*x,0])
        for k in('Torso','Head','Right Arm','Left Arm','Handle'): R,p=q[k]; q[k]=((M@R) if k!='Head' else R,hip+M@(p-hip)+o)
        for k in s: leg_to(q,k,s[k])
    return fr
def toss(c,a,b,add,turns=2): # thrown up off a dip of the knees, caught with another
    fr=[un(f) for f in c['frames']]; n=len(fr)-1; b2=b+add; out=[at(fr,i if i<a else (a+(b-a)*(i-a)/(b2-a) if i<b2 else i-add)) for i in range(n+add+1)]
    dip(out,0,8,a+1,.5); dip(out,b2-5,b2+4,b2+16,.35,5); throw(out,a,b2,turns,say='SwiftH3')
    A={k:(v+add/60 if not isinstance(v,str) and 'Speed' not in k else v) for k,v in c['attrs'].items()}
    return {**c,'frames':[fl(q) for q in out],'attrs':A,'bspin':[float(np.clip((i-a)/(b2-a),0,1)*360*turns) for i in range(len(out))]}
TIP=3.5
if __name__=='__main__':
    C=json.load(open(sys.argv[1]))['clips']; o={}
    o['Swift5']=flip(C['Swift5'],7,44,15,2,down=.75,sink=.7)
    o['SwiftH2']=flip(C['SwiftH2'],6,48,15,0,down=.75,sink=.7)
    TIP=4.5; o['NHeavy3']=flip(C['NHeavy3'],7,39,15,6,down=.75,sink=.75)
    TIP=5; o['HammerH2']=flip(C['HammerH2'],27,54,27,4,down=.05,sink=.1,soft=3)
    o['SwiftH3']=toss(C['SwiftH3'],14,38,5)
    for k,c in o.items():
        F=np.array(c['frames']).reshape(-1,8,12); print(k,len(F)-1,'hit %.0f'%(c['attrs']['HitTime']*60),'biggest step (st)',{p[:7]:'%.2f@%d'%(d.max(),d.argmax()) for p,d in((PN[j],np.linalg.norm(np.diff(F[:,j,:3],axis=0),axis=1)) for j in(1,3,5,6))},'tilt rate',np.round(np.diff(tilt([un(f) for f in c['frames']]))[::3]).astype(int).tolist())
    json.dump({'clips':{**C,**o}},open(sys.argv[2],'w'))
