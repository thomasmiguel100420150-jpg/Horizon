# software renderer: contact sheets of posed R6 rigs. py rend.py clips.json out.png view Name...   view: 34 (front 3/4), cam (behind), top, side
import json,sys,numpy as np
from PIL import Image,ImageDraw
SZ={'Torso':(2,2,1),'Head':(1.2,1.2,1.2),'Right Arm':(1,2,1),'Left Arm':(1,2,1),'Right Leg':(1,2,1),'Left Leg':(1,2,1)}
P=["HumanoidRootPart","Torso","Head","Right Arm","Left Arm","Right Leg","Left Leg","Handle"]
COL={'Torso':(70,100,215),'Head':(245,205,60),'Right Arm':(235,90,60),'Left Arm':(90,205,235),'Right Leg':(60,170,80),'Left Leg':(155,225,115)}
def cf(a): return np.array(a[3:12]).reshape(3,3),np.array(a[:3])
def parts(fr): return {n:cf(fr[i*12:i*12+12]) for i,n in enumerate(P)}
F=[([0,1,3,2],(-1,0,0)),([4,6,7,5],(1,0,0)),([0,4,5,1],(0,-1,0)),([2,3,7,6],(0,1,0)),([0,2,6,4],(0,0,-1)),([1,5,7,3],(0,0,1))]
V=np.array([[x,y,z] for x in(-.5,.5) for y in(-.5,.5) for z in(-.5,.5)])
def view(kind):
    import math
    az,el={'34':(145,12),'cam':(20,14),'side':(90,5),'top':(0,80),'front':(180,5)}[kind]
    a,e=math.radians(az),math.radians(el)
    b=np.array([math.sin(a)*math.cos(e),math.sin(e),math.cos(a)*math.cos(e)]) # toward camera (+z is behind the character)
    r=np.cross([0,1,0],b);r/=np.linalg.norm(r);u=np.cross(b,r);return np.array([r,u,b])
def boxes(fr,w):
    p=parts(fr);out=[]
    for n,s in SZ.items(): out.append((p[n],s,COL[n]))
    R,t=p['Head'];out.append(((R,t+R@np.array([0,.15,-.6])),(.8,.2,.06),(20,20,20)))
    R,t=p['Torso'];out.append(((R,t+R@np.array([0,.35,-.5])),(1,.6,.06),(240,240,250)))
    H,h=p['Handle']
    for q in w:
        R,t=cf(q['cf']);c=tuple(int(255*x) for x in q['c']);out.append(((H@R,h+H@t),q['size'],tuple(max(60,x) for x in c)))
    return out
def raster(fr,w,M,S=230,sc=20,trail=None):
    Z=np.full((S,S),-1e9);I=np.zeros((S,S,3),np.uint8)+np.array([38,40,48],np.uint8)
    L=np.array([.35,.8,.5]);L/=np.linalg.norm(L)
    bx=[((np.eye(3),np.array([0,-3.05,0])),(8,.08,8),(62,64,74))]+boxes(fr,w)
    for (R,t),s,c in bx:
        v=(V*np.array(s))@R.T+t; q=v@M.T; X=S/2+q[:,0]*sc; Y=S*.55-q[:,1]*sc
        for idx,nn in F:
            n=R@np.array(nn);
            if (M@n)[2]<=0: continue
            lam=.5+.5*max(0,n@(M.T@np.array([.3,.7,.65])))
            col=np.clip(np.array(c)*lam,0,255)
            ring=idx
            for tri in((ring[0],ring[1],ring[2]),(ring[0],ring[2],ring[3])):
                x=X[list(tri)];y=Y[list(tri)];z=q[list(tri),2]
                x0,x1=int(max(0,x.min())),int(min(S-1,x.max()+1));y0,y1=int(max(0,y.min())),int(min(S-1,y.max()+1))
                if x0>=x1 or y0>=y1: continue
                gx,gy=np.meshgrid(np.arange(x0,x1+1),np.arange(y0,y1+1))
                d=(y[1]-y[2])*(x[0]-x[2])+(x[2]-x[1])*(y[0]-y[2])
                if abs(d)<1e-9: continue
                a=((y[1]-y[2])*(gx-x[2])+(x[2]-x[1])*(gy-y[2]))/d;b=((y[2]-y[0])*(gx-x[2])+(x[0]-x[2])*(gy-y[2]))/d;g=1-a-b
                zz=a*z[0]+b*z[1]+g*z[2];m=(a>=-.001)&(b>=-.001)&(g>=-.001)&(zz>Z[y0:y1+1,x0:x1+1])
                Z[y0:y1+1,x0:x1+1][m]=zz[m];I[y0:y1+1,x0:x1+1][m]=col
    im=Image.fromarray(I)
    if trail is not None:
        d=ImageDraw.Draw(im);pts=[]
        for p in trail: q=M@p;pts.append((S/2+q[0]*sc,S*.55-q[1]*sc))
        if len(pts)>1: d.line(pts,fill=(255,255,255),width=2)
        for p in pts: d.ellipse((p[0]-2,p[1]-2,p[0]+2,p[1]+2),fill=(255,80,80))
    return im
BL={'Sword':4.7,'Greatsword':6.3,'Dagger':2.45,'Axe':3.2}
def phases(c,n=8):
    a=c['attrs'];k=len(c['frames'])-1;on,off,hit,can=[a.get(x,0)*60 for x in('TrailOn','TrailOff','HitTime','CancelTime')]
    return [min(k,max(0,round(x))) for x in(on*.55,on,(on*2+hit)/3,(on+2*hit)/3,hit,(hit+off)/2,off,(off+k)/2)]
def sheet(d,out,vw,names,S=230):
    M=view(vw);W=Image.new('RGB',(8*S,len(names)*(S+14)));dr=ImageDraw.Draw(W)
    for r,n in enumerate(names):
        c=d['clips'][n];ph=phases(c);w=d['weapons'][c['weapon']];bl=BL[c['weapon']]
        tips=[]
        for fr in c['frames']:
            R,t=parts(fr)['Handle'];tips.append(t+R@np.array([0,bl,0]))
        for i,f in enumerate(ph):
            sc=S/ (13 if bl>5 else 11 if bl>3 else 8.5)
            im=raster(c['frames'][f],w,M,S,sc,tips[max(0,ph[1]):f+1] if i>0 else None);W.paste(im,(i*S,r*(S+14)+14))
            dr.text((i*S+4,r*(S+14)+1),f"{n} f{f}"+(" HIT" if i==4 else ""),fill=(255,255,255))
    W.save(out)
if __name__=='__main__': sheet(json.load(open(sys.argv[1])),sys.argv[2],sys.argv[3],sys.argv[4:])
