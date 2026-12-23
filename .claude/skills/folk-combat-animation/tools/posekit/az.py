import json,sys,numpy as np,math
d=json.load(open(sys.argv[1]))['clips']
for n in ['Katana1','Katana2','Katana3','Katana4','Katana5','Katana6','KatanaH1','KatanaH2','KatanaH3','KatanaCalmH1']:
    c=d[n]; a=c['attrs']; F=np.array(c['frames']); F=F.reshape(len(F),-1,12)
    hs=[round(float(x)*60) for x in str(a.get('HitTimes') or a['HitTime']).split(',')]
    out=[]
    for h in hs:
        s=[]
        for o in(-10,-6,-3,0,4):
            i=max(0,min(len(F)-1,h+o)); R=F[i,7,3:].reshape(3,3); y=R[:,1]; T=F[i,1,3:].reshape(3,3); yl=y
            az=math.degrees(math.atan2(-yl[0],-yl[2])); el=math.degrees(math.asin(max(-1,min(1,yl[1])))); s.append(f'{az:+.0f}/{el:+.0f}')
        out.append(' '.join(s))
    print(f'{n:13s}',' | '.join(out))
