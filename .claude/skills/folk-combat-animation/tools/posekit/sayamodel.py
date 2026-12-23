# the saya (scabbard) of the katana. Its own frame = the blade's frame when the blade is all the way in: +Y along the blade, edge side -Z
import math,numpy as np
from eng import rx,I3
from axe import part
import katanamodel as K
LAC,LAC2,HORN,GO,CORD=(30,12,16),(70,22,28),(232,222,196),(190,150,78),(48,56,150)
MOUTH,END=.72,5.36 # mouth ring and the end cap, along the blade
def at(y): return np.array([0,y,K.bend(y)])
def seg(n,a,b,sx,sz,c,m,o=(0,0)):
    p,q=at(a),at(b); t=(q-p)/np.linalg.norm(q-p); R=rx(math.atan2(t[2],t[1])); return part(n,'Block',(sx,np.linalg.norm(q-p)+.01,sz),(p+q)/2+R@np.array([o[0],0,o[1]]),R,c,m)
ys=np.linspace(MOUTH+.12,END,12)
parts=[seg('S_Koiguchi',MOUTH,MOUTH+.12,.23,.36,HORN,'SmoothPlastic')]
parts+=[seg(f'S_Saya{k+1}',a,b,.2,.32,LAC if k%4 else LAC2,'SmoothPlastic') for k,(a,b) in enumerate(zip(ys,ys[1:]))]
parts+=[seg('S_Band1',1.05,1.12,.215,.335,GO,'Metal'),seg('S_Kurikata',1.2,1.42,.09,.12,LAC,'SmoothPlastic',(.13,-.02)),
        seg('S_Sageo1',1.24,1.33,.24,.36,CORD,'Fabric'),seg('S_Sageo2',1.33,1.42,.24,.36,CORD,'Fabric'),seg('S_Sageo3',1.42,2.6,.06,.09,CORD,'Fabric',(.15,.08)),
        seg('S_Band2',END-.45,END-.4,.215,.335,GO,'Metal'),seg('S_Kojiri',END,END+.13,.23,.35,GO,'Metal')]
def cloud(): # points on the saya's skin for the touch test
    return np.array([at(y)+np.array([x,0,z]) for y in np.arange(MOUTH+.2,END+.1,.25) for x,z in((.1,0),(-.1,0),(0,.16),(0,-.16))])
if __name__=='__main__': print(len(parts),'parts')
