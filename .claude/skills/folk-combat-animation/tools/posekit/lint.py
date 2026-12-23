# what the old QA never looked at: limb-vs-body overlap, plus wrist angle, per clip over the whole attack
import json,sys,numpy as np
from rend import parts,BL

H={'Torso':(1,1,.5),'Head':(.6,.6,.6),'Right Arm':(.5,1,.5),'Left Arm':(.5,1,.5),'Right Leg':(.5,1,.5),'Left Leg':(.5,1,.5)}
g=np.linspace(-.92,.92,7)
def pts(h,lo=-1): # sample volume of a limb box (lower part only for limbs rooted in the torso)
    ys=np.linspace(lo,1,9);return np.array([[x*h[0],y*h[1],z*h[2]] for x in g[::2] for y in ys*.95 for z in g[::2]])
def frac(A,a,ha,B,hb,ylo,yhi):
    P=pts(ha);P=P[(P[:,1]>=ylo)&(P[:,1]<=yhi)];q=((P@A[0].T+A[1])-B[1])@B[0]
    dep=np.min(np.array(hb)-np.abs(q),1);return max(0,dep.max())
def lint(c):
    k=c['attrs'];n=len(c['frames']);end=min(n,round(k.get('CancelTime',9)*60)+1);r={x:(0,0) for x in('rT','lT','rH','lH','aa','ra_leg','la_leg','legs')};wr=[]
    for f in range(end):
        p=parts(c['frames'][f]);R=lambda a,b,lo,hi:frac(p[a],a,H[a],p[b],H[b],lo,hi)
        v={'rT':R('Right Arm','Torso',-1,.25),'lT':R('Left Arm','Torso',-1,.25),'rH':R('Right Arm','Head',-1,1),'lH':R('Left Arm','Head',-1,1),'aa':R('Right Arm','Left Arm',-1,1),
           'ra_leg':max(R('Right Arm','Right Leg',-1,.5),R('Right Arm','Left Leg',-1,.5)),'la_leg':max(R('Left Arm','Right Leg',-1,.5),R('Left Arm','Left Leg',-1,.5)),'legs':R('Right Leg','Left Leg',-1,.6)}
        for x in v:
            if v[x]>r[x][0]: r[x]=(v[x],f)
    return r
if __name__=="__main__":
    d=json.load(open(sys.argv[1]))
    print('clip      '+' '.join(f'{x:>10}' for x in('rT','lT','rH','lH','aa','ra_leg','la_leg','legs')))
    tot={}
    for n,c in d['clips'].items():
        if not c['attrs']: continue
        r=lint(c);print(f'{n:10}'+' '.join(f'{v[0]:6.2f}@{v[1]:<3}' for v in r.values()))
        for x,v in r.items(): tot.setdefault(x,[]).append(v[0])
    print('median    '+' '.join(f'{np.median(v):10.2f}' for v in tot.values()))
