# py render_moves.py sword|katana <outdir> [clip ...] -> <clip>.gif (back view | side view, real time),
# <clip>_sheet.png (every 2nd frame, numbered) and <clip>.json (attrs + per-frame tip speed, chest yaw, hip height, feet)
import sys,json,os,math,glob,shutil,subprocess as sp
import numpy as np
from PIL import Image,ImageDraw
kind,out=sys.argv[1],os.path.abspath(sys.argv[2]); os.makedirs(out,exist_ok=True)
if kind.endswith('.json'): kind=os.path.abspath(kind)
os.chdir(os.path.dirname(os.path.abspath(__file__)))  # works from any folder
WEAP={'unarmed':('Free','None'),'katana_move':('Katana','Katana'),'greatsword':('Great','Greatsword'),'dagger':('Swift','Dagger'),'axe':('Axe','Axe'),'hammer':('Hammer','Hammer'),'shortsword':('Short','Shortsword'),'akimbo':('Akimbo','Akimbo'),'titan':('Titan','Titan'),'spear':('Spear','Spear')}
def keys(prefix):  # the installed clips, decoded from tools/src/Keys*.lua (7+ parts x pos*2000, quat xyzw*32767)
    import re,base64
    out={}
    for f in glob.glob(os.path.join(SRC,'Keys*.lua')):
        for line in open(f,encoding='utf8'):
            m=re.match(r'\t((?:Draw_)?%s[A-Za-z0-9]*) = \{ n = (\d+)'%prefix,line)
            if not m: continue
            a={k:(v.strip('"') if v[0]=='"' else float(v)) for k,v in re.findall(r'(\w+) = ("[^"]*"|-?[\d.]+)',line.split('attrs = {',1)[1].split('}',1)[0])}
            d=np.frombuffer(base64.b64decode(re.search(r'\bd = "([^"]*)"',line)[1]),'<i2').astype(float)
            d=d.reshape(int(m[2])+1,-1,7); fr=[]
            for F in d:
                v=[0,0,0,1,0,0,0,1,0,0,0,1]
                for p in F:
                    x,y,z,w=p[3:]/np.linalg.norm(p[3:])
                    R=[1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w),2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w),2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)]
                    v+=[*(p[:3]/2000),*R]
                fr.append(v)
            out[m[1]]={'frames':fr,'attrs':a}
    if kind=='katana_move': out={k:v for k,v in out.items() if not re.match(r'KatanaH?\d$',k)}
    return dict(sorted(out.items()))
SRC=next(p for p in(os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','src'),os.path.expanduser('~/.claude/skills/folk-combat-animation/tools/src')) if os.path.isdir(p))
SWORDLIKE=kind.endswith('.json')  # your own clips file (newmove.py): drawn with the sword
if SWORDLIKE: D=json.load(open(kind)); kind='sword'
elif kind in('locomotion','parkour'):
    D={'clips':{k:v for k,v in json.load(open('studio_clips.json'))['clips'].items() if k.startswith('Gait_')==(kind=='locomotion')}}
elif kind in WEAP: D={'clips':keys(WEAP[kind][0])}
else: D=json.load(open('sword_new.json' if kind=='sword' else 'katana_all.json'))
if SWORDLIKE: D.setdefault('weapons',json.load(open('sword_new.json'))['weapons'])
if SWORDLIKE and D.get('unarmed'): kind='unarmed'
names=sys.argv[3:] or (list(D['clips']) if kind!='katana' else [f'Katana{i}' for i in range(1,8)]+[f'KatanaH{i}' for i in range(1,4)])
if kind in WEAP:
    model=json.load(open('weapons_all.json'))[WEAP[kind][1]]; BL={'greatsword':6.4,'dagger':2.5,'axe':3.3,'hammer':5.0,'titan':5.9,'spear':4.7,'akimbo':2.9,'shortsword':3.3,'katana_move':5.2,'unarmed':0}[kind]
if kind=='sword': model=[{'mat':'Metal','shape':'Block','name':f'p{i}',**q} for i,q in enumerate(D['weapons']['Sword'])]; BL=4.0
elif kind=='katana':
    import katanamodel as WM, sayamodel as SM; model=WM.parts+SM.parts; BL=5.2
if kind in('unarmed','locomotion','parkour'): model=[]; BL=0
from doctor import blender
B=blender()
def pose(v,yaw):
    v=list(v)
    if kind.startswith('katana') and len(v)>=120: v=v[:96]+v[108:120]
    elif len(v)<108: v=v+v[7*12:8*12]
    c,s=math.cos(math.radians(yaw)),math.sin(math.radians(yaw)); Ry=np.array([[c,0,s],[0,1,0],[-s,0,c]])
    V=np.array(v).reshape(-1,12); V[:,:3]=V[:,:3]@Ry.T; V[:,3:]=(np.einsum('ij,njk->nik',Ry,V[:,3:].reshape(-1,3,3))).reshape(-1,9); return V.ravel().tolist()
for n in names:
    c=D['clips'][n]; F=c['frames']; a=c['attrs']; step=1 if 'dt' in c else 4 if len(F)>120 else 2; idx=list(range(0,len(F),step)); tmp=f'_r_{n}'
    hits=[round(float(x)*60) for x in str(a['HitTimes']).split(',')] if 'HitTimes' in a else [round(a.get('HitTime',a.get('ReleaseTime',0))*60)]
    fr=[pose(F[i],y) for i in idx for y in(0,90)]
    d=dict(weapons={'K':model},preview=fr,track=[[0,0]]*len(fr),eye=[12,-11,2.3] if kind in('greatsword','spear','titan','hammer','katana_move','katana') else [10,-9,1.8],look=[0,0,-.4],blur=0,pct=35)
    pk=max(float(v[13]) for v in F)  # jumps / flips: pull the camera back and aim higher so they stay in frame
    if pk>1: z=1+pk*.22; d['eye']=[d['eye'][0]*z,d['eye'][1]*z,d['eye'][2]+pk*.5]; d['look']=[0,0,-.4+pk*.5]
    shutil.rmtree(tmp,ignore_errors=True); os.makedirs(tmp); json.dump(d,open(tmp+'.json','w'))
    sp.run([B,'-b','-P','still_preview.py','--',tmp+'.json',tmp,*map(str,range(len(fr)))],stdout=sp.DEVNULL,stderr=sp.DEVNULL,check=True)
    ims=[Image.open(f).convert('RGB') for f in sorted(glob.glob(tmp+'/*.png'))]; assert len(ims)==len(fr),(n,len(ims),len(fr))
    w,h=ims[0].size; cw=int(w*.6); x0=(w-cw)//2; cells=[]
    for k,i in enumerate(idx):
        cell=Image.new('RGB',(cw*2,h))
        for j in range(2): cell.paste(ims[2*k+j].crop((x0,0,x0+cw,h)),(j*cw,0))
        g=ImageDraw.Draw(cell); hit=('HitTime' in a or 'HitTimes' in a or 'ReleaseTime' in a) and any(abs(i-t)<=step//2 for t in hits)
        g.rectangle([0,0,130,24],fill=(200,30,30) if hit else (0,0,0)); g.text((4,2),f'f{i}'+(' HIT' if hit else ''),fill=(255,255,255)); cells.append(cell.resize((int(cell.width*.6),int(cell.height*.6))))
    strip=Image.new('RGB',(cells[0].width*5,cells[0].height),(200,30,30))  # one 32-colour palette for the whole GIF: a quarter of the size
    for j in range(4): strip.paste(cells[j*len(cells)//4],(j*cells[0].width,0))
    pal=strip.quantize(colors=32,dither=Image.Dither.NONE); q=[x.quantize(palette=pal,dither=Image.Dither.NONE) for x in cells]
    q[0].save(f'{out}/{n}.gif',save_all=True,append_images=q[1:],duration=int(1000*c.get('dt',step/60)),loop=0,optimize=True)
    cols=6; k=min(1,330/cells[0].width); cw2,ch2=int(cells[0].width*k),int(h*k)
    sheet=Image.new('RGB',(cols*cw2,((len(cells)+cols-1)//cols)*ch2),(255,255,255))
    for i,cell in enumerate(cells): sheet.paste(cell.resize((cw2,ch2)),((i%cols)*cw2,(i//cols)*ch2))
    sheet.save(f'{out}/{n}_sheet.jpg',quality=80)
    V=np.array(F); tip=V[:,84:87]+V[:,87:96].reshape(-1,3,3)[:,:,1]*BL; sp_=[0]+[round(float(x)) for x in np.linalg.norm(np.diff(tip,axis=0),axis=1)/c.get('dt',1/60)]
    R=V[:,15:24].reshape(-1,3,3); yaw=[round(math.degrees(math.atan2(r[0,2],r[2,2]))) for r in R]
    json.dump({'attrs':a,'hits':hits if 'HitTime' in a or 'HitTimes' in a else [],'frames':len(F),'fps':round(1/c['dt'],2) if 'dt' in c else 60,'tipSpeed':sp_,'chestYaw':yaw,'hipY':[round(float(y),2) for y in V[:,13]],'torsoZ':[round(float(z),2) for z in V[:,14]]},open(f'{out}/{n}.json','w'),separators=(',',':'),default=float)
    shutil.rmtree(tmp); os.remove(tmp+'.json'); print(n,len(cells),flush=True)
