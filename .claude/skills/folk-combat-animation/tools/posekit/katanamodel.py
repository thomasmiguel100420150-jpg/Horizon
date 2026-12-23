# a long katana for two hands, plain parts. Right hand at 0 just under the guard, left hand at -1.15 on the pommel end; blade up +Y, cutting edge -Z
import math,numpy as np
from eng import rx,I3,eul
from axe import part
ED,ST,DK,GO,RA,GL=(230,234,240),(58,62,72),(22,22,28),(190,150,78),(226,218,200),(255,58,52)
BUTT,TIP,HOLD=-1.6,5.2,0.; HILT=True; ONE=True # HILT: the left hand keeps its place on the grip (gs), it doesn't slide. ONE: one cutting edge
up=eul(0,0,90); W=.17; T=.095; G=.62
def slip(d,s): # shoulders: an arm that reaches across the chest rolls its shoulder in and forward (s = 1 right, -1 left; d = arm direction in the chest's frame). Without it two stiff arms can't meet in front of the belly
    q=lambda x:(lambda x:x*x*(3-2*x))(np.clip(x,0,1)); a=q((-s*d[...,0]+.1)/.5); return np.stack([-s*.5*a,.4*a*np.maximum(0,d[...,1]),-.55*a*q(1.4-abs(d[...,1]))],-1)
bend=lambda y:.3*(max(0,y-G)/(TIP-G))**2 # sori
cyl=lambda n,a,b,d,c,m:part(n,'Cylinder',(b-a,d,d),(0,(a+b)/2,0),up,c,m)
parts=[part('Handle','Cylinder',(2.05,.25,.25),(0,-.475,0),up,RA,'Fabric'),cyl('Pommel',-1.62,-1.46,.32,GO,'Metal'),cyl('Collar',.5,.58,.31,GO,'Metal'),cyl('Guard',.58,.66,.78,DK,'Metal'),cyl('GuardRim',.6,.64,.85,GO,'Metal'),part('Habaki','Block',(.13,.18,.33),(0,.75,0),I3,GO,'Metal')]
for i in range(9): # crossed wrap, ray skin showing between
    for s in(1,-1): parts.append(part(f'Wrap{i+1}{"ab"[s<0]}','Block',(.275,.06,.25),(0,-1.37+i*.222,0),rx(math.radians(36*s)),DK,'Fabric'))
ys=np.linspace(.82,TIP-.4,11)
for k,(a,b) in enumerate(zip(ys,ys[1:])):
    p,q=np.array([0,a,bend(a)]),np.array([0,b,bend(b)]); t=(q-p)/np.linalg.norm(q-p); R=rx(math.atan2(t[2],t[1])); m=(p+q)/2; L=np.linalg.norm(q-p)+.02
    parts+=[part(f'Spine{k+1}','Block',(T,L,W),m+R@np.array([0,0,W/2]),R,ST,'Metal'),part(f'Hamon{k+1}','Block',(T+.006,L,.028),m,R,GL,'Neon')]
    for i,s in enumerate((-1,1)): Y=np.array([s,0,0.]); Z=R[:,2]; parts.append(part(f'Edge{k+1}{i}','Wedge',(L,T/2,W),m+R@np.array([s*T/4,0,-W/2]),np.stack([np.cross(Y,Z),Y,Z],1),ED,'Metal'))
a,b=ys[-1],TIP; R=rx(math.atan2(bend(b)-bend(a),b-a)); L=b-a+.03
parts.append(part('Tip','Wedge',(T,2*W,L),np.array([0,a,bend(a)])+R@np.array([0,L/2-.01,0]),R@np.array([[1.,0,0],[0,0,-1.],[0,1.,0]]),ED,'Metal'))
# the last .2 of the pommel sits inside the left fist: left out of the touch test
CLOUD=np.array([[0,y,bend(y)] for y in np.arange(-1.4,TIP+.01,.15)]+[[x,G,z] for x,z in((.39,0),(-.39,0),(0,.39),(0,-.39))])
if __name__=='__main__': print(len(parts),'parts')
