# the moveset pipeline. py setpipe.py <set> build|check|film|pack|all      spec = set_<set>.py
#   build  runs the spec's generators, merges their clips into <set>_all.json
#   check  gate.py (edge, body, arms, floor, joins, loops, stance): stops the pipeline when anything is out
#   film   tour.py -> 3 Blenders side by side -> <set>_film.mp4 + <set>_sheet.png
#   pack   <set>_pack/*.lua (Keys, set module, weapon parts, manifest) -> Downloads/model2/_swordpush/*<tag>.rbxm (tag = argument 3)
import sys,os,json,subprocess as sp,glob,shutil
name,cmd=sys.argv[1:3]; arg=sys.argv[3:]; S=__import__('set_'+name); ALL=f'{name}_all.json'; env=dict(os.environ,PYTHONWARNINGS='ignore'); H=os.path.dirname(os.path.abspath(__file__))
def py(*a): r=sp.run([sys.executable,*a],env=env,cwd=H); r.returncode and sys.exit(f'stopped at {a}')
def build():
    for b in S.BUILD: r=sp.run([sys.executable,*b.split()],env=env,cwd=H,capture_output=True,text=True); r.returncode and sys.exit(b+'\n'+r.stderr[-2000:])
    d=json.load(open(S.JSON[0]))
    for j in S.JSON[1:]: d['clips'].update(json.load(open(j))['clips'])
    for k in getattr(S,'DROP',[]): d['clips'].pop(k,None)
    json.dump(d,open(ALL,'w')); print(len(d['clips']),'clips ->',ALL)
def check(): py('gate.py',name,ALL)
def film():
    py('tour.py',name,ALL,f'{name}_tour.json'); t=json.load(open(f'{name}_tour.json')); n=len(t['preview']); out=f'{H}/{name}_film{os.getpid()}'; B=sorted(glob.glob('C:/Program Files/Blender Foundation/*/blender.exe'))[-1]; k=3
    P=[sp.Popen([B,'-b','-P','free_preview.py','--',f'{name}_tour.json',out],env=dict(env,FS=str(i*n//k),FE=str((i+1)*n//k-1)),cwd=H,stdout=sp.DEVNULL,stderr=sp.DEVNULL) for i in range(k)]; [p.wait() for p in P]
    got=len(glob.glob(out+'/*.png')); got==n or sys.exit(f'{got} of {n} frames rendered'); movie(out,t)
def movie(out,t):
    from PIL import Image,ImageDraw
    sp.run(['ffmpeg','-y','-loglevel','error','-framerate','60','-i',out+'/%04d.png','-c:v','libx264','-crf','17','-pix_fmt','yuv420p',f'{name}_film.mp4'],check=True,cwd=H)
    W=Image.new('RGB',(400*6,250*len(t['mark'])))
    for r,(m,h) in enumerate(t['mark']):
        for c,o in enumerate((-45,-22,-8,-3,0,12)): im=Image.open(f'{out}/{h+o:04}.png').convert('RGB').resize((400,250)); ImageDraw.Draw(im).text((4,4),f'{m} {o:+d}',fill=(255,0,0)); W.paste(im,(c*400,r*250))
    W.save(f'{name}_sheet.png'); print(f'{name}_film.mp4 {name}_sheet.png')
def pack():
    tag=arg[0]; o=f'{name}_pack'; os.makedirs(o,exist_ok=True); [os.remove(f) for f in glob.glob(o+'/*.lua')]
    py('ex_hset.py',o,str(S.KEYS),ALL); ks=sorted(os.path.basename(f)[:-4] for f in glob.glob(o+'/Keys*.lua'))
    for f in arg[1:]: shutil.copy(f,o); ks.append(os.path.basename(f)[:-4]) # other Keys modules to ship along
    open(f'{o}/Set_{S.NAME}.lua','w',newline='\n').write(S.LUA)
    g=lambda v:','.join('%.5g'%(x if abs(x)>1e-6 else 0) for x in v); P=__import__(S.WEAPON).parts; SY=getattr(__import__(S.WEAPON),'SAYA',None)
    open(f'{o}/{S.NAME}Parts.lua','w',newline='\n').write(f'-- name, shape, size, CFrame numbers, colour, material\nreturn {{ blade = {S.BLADE}, span = Vector2.new({S.SPAN[0]}, {S.SPAN[1]}),'+(f' saya = {{{g(SY)}}},' if SY else '')+f' parts = {{\n'+',\n'.join('{"%s","%s",{%s},{%s},{%s},"%s"}'%(p['name'],p['shape'],g(p['size']),g(p['cf']),','.join(str(round(c*255)) for c in p['c']),p['mat']) for p in P)+'} }\n')
    rows=[]
    for k in [*ks,f'Set_{S.NAME}',f'{S.NAME}Parts']:
        b=open(f'{o}/{k}.lua','rb').read(); h=0
        for c in b: h=(h*31+c)%1000000007
        rows.append(f'{k} = {{ {len(b)}, {h} }}')
    clips=json.load(open(ALL))['clips']; open(f'{o}/SetManifest.lua','w',newline='\n').write(f'return {{ set = "{S.NAME}", files = {{ {", ".join(rows)} }}, clips = {{ '+', '.join('"%s"'%c for c in clips)+' } }\n')
    shutil.copy(os.path.join(H,'SetInstall.lua'),o); V=os.path.expanduser('~/.claude/skills/roblox-vfx/tools/vfxstudy.py'); D=os.path.expanduser('~/Downloads/model2/_swordpush')
    for f in glob.glob(o+'/*.lua'): b=os.path.basename(f)[:-4]; sp.run([sys.executable,'-I',V,'wrap',f,f'{D}/{b}{tag}.rbxm',b],check=True)
    print(f'packed. Now: 1) _swordpush/copy.ps1 in the terminal tab  2) in Studio Edit: TAG = "{tag}" return loadstring(game:GetObjects("rbxasset://_swordtmp/SetInstall{tag}.rbxm")[1].Source)()')
for c in(['build','check','film'] if cmd=='all' else [cmd]): globals()[c]()
