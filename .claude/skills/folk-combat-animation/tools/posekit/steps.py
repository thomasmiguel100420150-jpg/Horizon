import json,sys,numpy as np
d=json.load(open(sys.argv[1]))['clips']
for n in['Katana1','Katana2','Katana3','Katana4','Katana5','Katana6','KatanaH1','KatanaH2','KatanaH3','KatanaWaterH1','KatanaCalmH1']:
    F=np.array(d[n]['frames']); F=F.reshape(len(F),-1,12); ev=[]
    for p,nm in((5,'R'),(6,'L')):
        y=F[:,p,1]-F[:,0,1]; base=np.percentile(y,10); lift=y-base; xz=np.hypot(*np.gradient(F[:,p][:,[0,2]],axis=0).T)
        on=(lift>.12)|(xz>.05); i=0
        while i<len(F):
            if on[i]:
                j=i
                while j<len(F) and on[j]: j+=1
                if j-i>=2: ev.append((i,j-1,nm,round(float(xz[i:j].sum()),2)))
                i=j
            else: i+=1
    ev.sort(); print(n,len(F),' '.join(f'{a}-{b}{k}:{s}' for a,b,k,s in ev))
