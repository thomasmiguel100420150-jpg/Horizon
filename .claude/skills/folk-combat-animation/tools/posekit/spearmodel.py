# the spear, plain parts. Shaft along Handle +Y, right hand at 0 +- the grip slide; leaf head with two edges on +-Z
import math,numpy as np
from eng import rx,I3,eul
from axe import part
LK,BD,ST,ED,JA,TA=(34,24,30),(188,150,82),(96,106,118),(224,232,236),(52,232,140),(150,26,36)
BUTT,TIP,HOLD=-3.2,4.7,2.9 # ends of the shaft; the left hand stays below HOLD
up=eul(0,0,90); cyl=lambda n,a,b,d,c,m:part(n,'Cylinder',(b-a,d,d),(0,(a+b)/2,0),up,c,m)
parts=[part('Handle','Cylinder',(1.2,.25,.25),(0,0,0),up,LK,'Wood'),cyl('ShaftUp',.6,3.1,.23,LK,'Wood'),cyl('ShaftLow',-2.75,-.6,.23,LK,'Wood'),cyl('Ferrule',-3.0,-2.7,.3,BD,'Metal'),part('ButtSpike','Wedge',(.2,.2,.2),(0,-3.1,0),eul(180,0,0),ST,'Metal'),
 cyl('BandLow',-.72,-.6,.29,BD,'Metal'),cyl('BandMid',.6,.72,.29,BD,'Metal'),cyl('JadeLow',-.85,-.72,.27,JA,'Neon'),cyl('Socket',2.95,3.35,.32,BD,'Metal'),cyl('JadeRing',2.84,2.95,.34,JA,'Neon')]
for i in range(5): a=2*math.pi*i/5; parts.append(part(f'Tassel{i+1}','Block',(.12,.52,.12),(.17*math.cos(a),2.62,.17*math.sin(a)),rx(.3*math.sin(a))@eul(0,0,17*math.cos(a)),TA,'Fabric'))
def leaf(y): return .40*math.sin(math.pi*min(1,max(0,(y-3.2)/1.5))**.62)*(1 if y<4.69 else 0) # half width of the head
ys=np.linspace(3.3,TIP,8)
for i,(a,b) in enumerate(zip(ys,ys[1:])):
    m=(a+b)/2; w=max(.07,leaf(m)); L=b-a+.015; parts.append(part(f'Rib{i+1}','Block',(.13*(1-.5*i/7),L,max(.08,w*.5)),(0,m,0),I3,ST,'Metal'))
    for s in(1,-1):
        for t in(1,-1): X=np.array([0,1.,0]); Y=np.array([t,0,0.]); Z=np.array([0,0,-s*1.]); M=np.stack([np.cross(Y,Z),Y,Z],1); parts.append(part(f'Edge{i+1}{"ab"[s<0]}{"cd"[t<0]}','Wedge',(L,.05,w),np.array([t*.025,m,s*(w/2+w*.12)]),M,ED,'Metal'))
CLOUD=np.array([[0,y,0] for y in np.arange(BUTT,TIP+.01,.16)]+[[0,y,s*leaf(y)] for y in(3.6,3.9,4.2,4.5) for s in(1,-1)])
if __name__=='__main__': print(len(parts),'parts')
