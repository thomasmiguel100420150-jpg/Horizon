# two short katanas, plain parts. Right hand: parts on Handle; left hand: the same parts named L_* on Handle2. Grip at 0, blade up +Y, cutting edge on -Z, spine on +Z
import math,numpy as np
from eng import rx,I3,eul
from axe import part
ED,ST,DK,GO,GP,GL=(226,232,240),(74,80,96),(26,26,34),(196,158,84),(70,34,110),(176,96,255)
TIP=2.95; up=eul(0,0,90); W=.15; T=.085 # half width, thickness
bend=lambda y:.20*(max(0,y-.62)/2.33)**2 # sori: the point curves back to the spine side
def one(pre,h):
    P=[part(h,'Cylinder',(1.15,.26,.26),(0,0,0),up,GP,'Fabric'),part(pre+'Pommel','Cylinder',(.12,.31,.31),(0,-.6,0),up,GO,'Metal'),part(pre+'Collar','Cylinder',(.08,.3,.3),(0,.5,0),up,GO,'Metal'),part(pre+'Guard','Cylinder',(.08,.66,.66),(0,.58,0),up,DK,'Metal'),part(pre+'GuardRim','Cylinder',(.045,.72,.72),(0,.58,0),up,GO,'Metal'),part(pre+'Habaki','Block',(.12,.16,.3),(0,.69,0),I3,GO,'Metal')]
    for i in range(5): P.append(part(f'{pre}Wrap{i+1}','Block',(.275,.07,.2),(0,-.42+i*.2,0),rx(math.radians(38 if i%2 else -38)),DK,'Fabric'))
    ys=np.linspace(.7,TIP-.34,7)
    for k,(a,b) in enumerate(zip(ys,ys[1:])):
        p,q=np.array([0,a,bend(a)]),np.array([0,b,bend(b)]); t=(q-p)/np.linalg.norm(q-p); R=rx(math.atan2(t[2],t[1])); m=(p+q)/2; L=np.linalg.norm(q-p)+.02
        P+=[part(f'{pre}Spine{k+1}','Block',(T,L,W),m+R@np.array([0,0,W/2]),R,ST,'Metal'),part(f'{pre}Hamon{k+1}','Block',(T+.006,L,.03),m,R,GL,'Neon')]
        for i,s in enumerate((-1,1)): # two thin wedges: full thickness at the hamon, nothing at the edge
            Y=np.array([s,0,0.]); Z=R[:,2]; P.append(part(f'{pre}Edge{k+1}{i}','Wedge',(L,T/2,W),m+R@np.array([s*T/4,0,-W/2]),np.stack([np.cross(Y,Z),Y,Z],1),ED,'Metal'))
    a,b=ys[-1],TIP; R=rx(math.atan2(bend(b)-bend(a),b-a)); L=b-a+.03 # the point: one wedge, spine side long
    P.append(part(pre+'Tip','Wedge',(T,2*W,L),np.array([0,a,bend(a)])+R@np.array([0,L/2-.01,0]),R@np.array([[1.,0,0],[0,0,-1.],[0,1.,0]]),ED,'Metal'))
    return P
parts=one('','Handle')+one('L_','Handle2')
CLOUD=np.array([[0,y,bend(y)] for y in np.arange(-.6,TIP+.01,.15)]+[[x,.58,z] for x,z in((.33,0),(-.33,0),(0,.33),(0,-.33))])
if __name__=='__main__': print(len(parts),'parts')
