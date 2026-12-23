# the shortsword, plain parts: leaf blade, both edges on the Handle's -Z / +Z. parts, CLOUD = points for body / floor checks
import math,numpy as np
from eng import eul,I3
from axe import part
ED,ST,DK,BR,LE,GL=(222,230,236),(150,164,176),(40,46,58),(214,166,70),(92,30,34),(70,190,255)
TIP=3.5; up=eul(0,0,90); ex=np.array([1.,0,0]); T=.15
ROW=[(.62,.24),(1.15,.2),(1.8,.26),(2.35,.3),(2.85,.25),(3.2,.14),(TIP,.0)] # height, half width of the blade
parts=[part('Handle','Cylinder',(1.0,.27,.27),(0,.02,0),up,LE,'Fabric'),part('Pommel','Ball',(.46,)*3,(0,-.62,0),I3,BR,'Metal'),part('PommelCap','Cylinder',(.1,.34,.34),(0,-.45,0),up,DK,'Metal'),
 part('Guard','Block',(.26,.17,1.0),(0,.55,0),I3,BR,'Metal'),part('GuardCore','Block',(.32,.28,.42),(0,.57,0),I3,DK,'Metal'),part('Fuller','Block',(T+.012,1.75,.07),(0,1.5,0),I3,DK,'Metal'),part('Spine','Block',(T-.01,2.3,.16),(0,1.75,0),I3,ST,'Metal')]
for i in range(4): parts.append(part(f'Wrap{i+1}','Cylinder',(.06,.31,.31),(0,-.33+i*.22,0),up,BR if i in(0,3) else DK,'Metal'))
for s,f in((-1,'F'),(1,'B')):
    parts+=[part('GuardEnd'+f,'Ball',(.25,)*3,(0,.6,s*.52),I3,BR,'Metal'),part('Gem'+f,'Ball',(.17,)*3,(s*.15,.57,0),I3,GL,'Neon')]
    for k,((y0,a),(y1,b)) in enumerate(zip(ROW,ROW[1:])): # two wedges a side per stretch: a diamond section, thin at the edge
        p,q=np.array([0,y0,s*a]),np.array([0,y1,s*b]); t=(q-p)/np.linalg.norm(q-p); r=np.array([0,-t[2],t[1]])*s; r=r if r[2]*s>0 else -r; Z=-r; w=np.linalg.norm(q-p)+.015; h=max(.1,min(a,b) if k<5 else .12); m=(p+q)/2
        for i,x in enumerate((-1,1)): Y=ex*x; X=np.cross(Y,Z); parts.append(part(f'Edge{f}{k+1}{i}','Wedge',(w,T/2,h),m-r*h/2+Y*T/4,np.stack([X,Y,Z],1),ED if k%2 else (212,221,229),'Metal'))
CLOUD=np.array([[0,y,0] for y in np.arange(-.75,TIP+.01,.15)]+[[0,.57,s*z] for s in(-1,1) for z in(.3,.6)]+[[0,y,s*a] for y,a in ROW for s in(-1,1)])
if __name__=='__main__': print(len(parts),'parts')
