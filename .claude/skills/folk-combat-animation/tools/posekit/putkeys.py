# changed clips back into the Keys modules they came from, rows replaced in place. py putkeys.py new.json Keys2.lua... -> out dir
import json,sys,re,subprocess,os,shutil
src=sys.argv[1]; names=sys.argv[2].split(','); out=sys.argv[3]; import os; S=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','src','')
C=json.load(open(src))['clips']; os.makedirs('tmpk',exist_ok=True); shutil.copy('hset.json','hset_keep.json'); json.dump({'clips':{n:C[n] for n in names}},open('hset.json','w')); subprocess.run([sys.executable,'ex_hset.py','tmpk','9'],check=True); shutil.copy('hset_keep.json','hset.json')
R={m.group(1):m.group(0) for m in re.finditer(r'^\t(\w+) = \{.*$',open('tmpk/Keys9.lua').read(),re.M)}; F={}
for n in names:
    f=C[n]['file']; t=F.get(f) or open(S+f+'.lua',encoding='utf8').read(); m=re.findall(r'^\t%s = \{.*$'%n,t,re.M); assert len(m)==1; F[f]=t.replace(m[0],R[n])
for f,t in F.items(): open(f'{out}/{f}.lua','w',newline='\n').write(t); print(f,len(t))
