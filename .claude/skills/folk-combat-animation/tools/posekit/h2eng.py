# hammer engine v2: hammer.py's model + engine, plus the right hand sliding up the haft (channel gr = studs above the Handle origin)
import sys; _av=sys.argv; sys.argv=sys.argv[:1]
s=open('hammer.py').read()
s=s.replace("'edge' if weapon in('Axe','Hammer')\");","'edge' if weapon in('Axe','Hammer')\").replace(\"'bspin':0}\",\"'bspin':0,'gy':-.5,'gr':0}\").replace(\"g=hand[i]+B[i]*gy\",\"g=hand[i]+B[i]*(C['gy'][i]-C['gr'][i])\")"
 ".replace(\"W=WP@R.T+hand[i]\",\"og=hand[i]-b*C['gr'][i]; W=WP@R.T+og\").replace(\"WP0@R.T+hand[i]\",\"WP0@R.T+og\").replace(\"tip=hand[i]+b*L\",\"tip=og+b*L\").replace(\"tips=hand+B*L\",\"tips=hand+B*(L-C['gr'][:,None])\")"
 ".replace(\"q['Handle']=(Hn[i],hand[i])\",\"q['Handle']=(Hn[i],hand[i]-B[i]*C['gr'][i])\").replace(\"o['y'] if True else 0\",\"o['y']\")\nassert src.count('gr')>5;")
# GRIP: the right hand stays at the bottom of the shaft (user): the gr numbers in the rows no longer slide it. WRIST (cosine): the shaft never folds back along its own forearm
s=s.replace("\nassert src.count('gr')>5;", """
import os; GRIP=float(os.environ.get('GRIP','-.65')); WRIST=float(os.environ.get('WRIST','-.5'))
for a_,b_ in(("    V={}\\n","    C['gr'][:]=GRIP; V={}\\n"),("        tip=og+b*L; m=max(m,","        m=max(m,WRIST-a); tip=og+b*L; m=max(m,")): assert src.count(a_)==1,a_; src=src.replace(a_,b_)
assert src.count('-2.95-tip')==1; src=src.replace('-2.95-tip','-2.75-tip') # the longer reach: blade corners stay off the floor
src='GRIP=%r; WRIST=%r\\n'%(GRIP,WRIST)+src
assert src.count('gr')>5;""")
s=s.split("# stance: hammer across")[0]
exec(compile(s,'h2','exec')); sys.argv=_av
import rend
DARK=dict((k,(44,45,52)) for k in rend.COL); DARK['Head']=(58,60,68); DARK['Right Arm']=(52,52,62); DARK['Left Arm']=(52,52,62)
def cam(az,el):
    a,e=math.radians(az),math.radians(el); b=np.array([math.sin(a)*math.cos(e),math.sin(e),math.cos(a)*math.cos(e)]); r=unit(np.cross([0,1,0],b)); return np.array([r,np.cross(b,r),b])
VW={'game':cam(-38,14),'gameR':cam(38,14),'back':cam(0,12),'front':cam(160,8),'side':cam(90,5),'left':cam(-90,5)}
def shot(fr,v,S,sc,dark=1):
    import io
    old=dict(rend.COL)
    if dark: rend.COL.update(DARK)
    im=rend.raster(fr,parts,VW[v],S,sc); rend.COL.update(old)
    if dark: a=np.array(im); m=(a==[38,40,48]).all(2); a[m]=[176,190,206]; im=Image.fromarray(a)
    return im
from PIL import Image,ImageDraw
