import json,sys,numpy as np
d=json.load(open(sys.argv[1]))['clips']; th=float(sys.argv[2]) if len(sys.argv)>2 else .2
for n in['Katana1','Katana2','Katana3','Katana4','Katana5','Katana6','KatanaH1','KatanaH2','KatanaH3','KatanaWaterH1','KatanaCalmH1']:
    F=np.array(d[n]['frames']); F=F.reshape(len(F),-1,12); ev=[]
    for p,nm in((5,'R'),(6,'L')):
        y=F[:,p,1]-F[:,0,1]; lift=y-np.percentile(y,5); i=0
        while i<len(F):
            if lift[i]>th:
                j=i
                while j<len(F) and lift[j]>th: j+=1
                k=i+int(np.argmax(lift[i:j])); ev.append((k,nm,round(float(lift[k]),2),j-i)); i=j
            else: i+=1
    ev.sort(); print(n,len(F),' '.join(f'{k}{nm}({h},{w}f)' for k,nm,h,w in ev))
