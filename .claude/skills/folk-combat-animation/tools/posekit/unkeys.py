# Keys*.lua -> clips json (the installed truth). py unkeys.py out.json Keys1.lua ...
import re,json,base64,sys,numpy as np
def mat(q): x,y,z,w=(q/np.linalg.norm(q)); return np.array([[1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w)],[2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w)],[2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)]])
out={}
for fn in sys.argv[2:]:
    for m in re.finditer(r'^\t(\w+) = \{ n = (\d+), attrs = \{(.*?)\}, bspin = \{(.*?)\},(.*?) d = "(.*?)" \}',open(fn).read(),re.M):
        n,N,at,bs,ex,d=m.groups(); a=np.frombuffer(base64.b64decode(d),'<i2').reshape(int(N)+1,7,7).astype(float); fr=[]
        for f in a: fr.append([0,0,0,1,0,0,0,1,0,0,0,1]+[float(v) for p in f for v in(*p[:3]/2000,*mat(p[3:]).ravel())])
        A={}
        for k,v in re.findall(r'(\w+) = ("[^"]*"|[-\d.]+)',at): A[k]=v.strip('"') if v[0]=='"' else float(v)
        b=[float(x) for x in bs.split(',') if x.strip()]; out[n]={'frames':fr,'attrs':A,'bspin':b or [0]*(int(N)+1),'fly':[0],'ex':ex,'file':fn.split('/')[-1][:5]}
json.dump({'clips':out},open(sys.argv[1],'w')); print(len(out),[k for k in out])
