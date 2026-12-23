# the double-bitted greataxe, plain parts: both edges on the Handle's -Z / +Z, so it runs on the hammer's swings. parts, CLOUD = points for body / floor checks
import math,numpy as np
from eng import eul,I3
ED,ST,DK,BR,LE,GL=(206,216,220),(96,112,120),(34,42,46),(176,134,74),(58,40,34),(255,150,50)
CY,RAD,T,BEV,STEP,SEG=4.0,1.45,.2,.42,25,(-2,-1,0,1,2)
def part(n,sh,sz,p,M,c,m): return {'name':n,'shape':sh,'size':[float(x) for x in sz],'cf':[*map(float,p),*map(float,np.asarray(M).ravel())],'c':[x/255 for x in c],'mat':m}
up=eul(0,0,90)
parts=[part('Handle','Block',(.3,1.5,.3),(0,.15,0),I3,LE,'Fabric'),part('Haft','Cylinder',(4.3,.26,.26),(0,2.75,0),up,DK,'Metal'),part('Butt','Cylinder',(.22,.44,.44),(0,-.7,0),up,BR,'Metal'),part('Pommel','Ball',(.46,)*3,(0,-.95,0),I3,ST,'Metal'),
 part('Core','Block',(.46,1.05,.95),(0,CY,0),I3,DK,'Metal'),part('BandTop','Cylinder',(.2,.56,.56),(0,CY+.62,0),up,BR,'Metal'),part('BandLow','Cylinder',(.26,.56,.56),(0,CY-.66,0),up,BR,'Metal'),part('Collar','Cylinder',(.3,.4,.4),(0,CY-.98,0),up,LE,'Fabric')]
for i in range(6): parts.append(part(f'Wrap{i+1}','Block',(.35,.07,.35),(0,-.45+i*.24,0),I3,BR if i in(0,5) else DK,'Fabric'))
for i,x in enumerate((-1,1)): # the spike on top: two wedges back to back
    Y=np.array([0,0,x],float); Z=np.array([0,-1.,0]); parts.append(part(f'Spike{i+1}','Wedge',(.2,.17,.62),(0,CY+1.0,x*.085),np.stack([np.cross(Y,Z),Y,Z],1),ED,'Metal'))
CLOUD=[[0,y,0] for y in np.arange(-.9,5.3,.2)]
ex=np.array([1.,0,0])
for s,f in((-1,'F'),(1,'B')):
    for k in SEG:
        a=math.radians(k*STEP); r=np.array([0,math.sin(a),s*math.cos(a)]); o=np.array([0,CY,s*.28]); rr=RAD+(.12 if abs(k)==2 else 0) # horns a touch longer
        Z=-r; w=2*rr*math.tan(math.radians(STEP/2)); th=T-.012*abs(k)-(.006 if k>0 else 0); L=rr-BEV
        parts.append(part(f'Bit{f}{k+3}','Block',(th,w*.86,L-.12),o+r*(L+.12)/2,np.stack([ex,np.cross(Z,ex),Z],1),ST,'Metal'))
        parts.append(part(f'Line{f}{k+3}','Block',(T+.05,2*(L-.14)*math.tan(math.radians(STEP/2))+.03,.09),o+r*(L-.14),np.stack([ex,np.cross(Z,ex),Z],1),BR,'Metal'))
        for i,x in enumerate((-1,1)):
            Y=ex*x; parts.append(part(f'Edge{f}{k+3}{i}','Wedge',(w,th/2,BEV),o+r*(rr-BEV/2)+Y*th/4,np.stack([np.cross(Y,Z),Y,Z],1),ED,'Metal'))
        t=np.cross(r,ex); CLOUD+=[list(o+r*q+t*w*u+ex*x*.1) for q in(.5,1,rr) for u in(-.5,.5) for x in(-1,1)]
for s,t in((-1,'L'),(1,'R')): parts+=[part('Seal'+t,'Cylinder',(.1,.66,.66),(s*.25,CY,0),I3,BR,'Metal'),part('Gem'+t,'Ball',(.4,.4,.4),(s*.27,CY,0),I3,GL,'Neon')]
CLOUD=np.array(CLOUD)
if __name__=='__main__': print(len(parts),'parts; top',CLOUD[:,1].max(),'reach',abs(CLOUD[:,2]).max())
