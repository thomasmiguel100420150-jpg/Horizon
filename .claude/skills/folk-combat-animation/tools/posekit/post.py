# py post.py raw.json out.json     the polish stage by itself (the poses are made by katana.py): silk = path and roll, loops, then strike.py = timing
import sys,json,numpy as np; from silk import silk,loop; import katanamodel as WM; HB=np.array(WM.CLOUD,float)
LOOPS={'KatanaReady':(4.2,1),'KatanaWater':(4.2,1),'KatanaWind':(4.2,1),'KatanaMoon':(4.2,1),'KatanaCalm':(4.2,1),'KatanaSheath':(4.2,1),'KatanaWalk':(2.7,0),'KatanaStroll':(2.7,0)}
def job(a):
    n,C,ready=a; F=np.array(C['frames']); F=F.reshape(len(F),-1,12)
    if n in LOOPS: F,hl=loop(F,C.get('hl') or [0.]*len(F),HB,*LOOPS[n]); C['frames']=np.round(F.reshape(len(F),-1),5).tolist(); C['hl']=[round(float(x),3) for x in hl] if C.get('hl') else C.get('hl'); C.get('hl') or C.pop('hl',0); return n,C
    at=C.get('attrs') or {}; hits=[round(float(x)*60) for x in str(at.get('HitTimes') or at.get('HitTime') or '').split(',') if x]; c=round(at['CancelTime']*60) if hits else 0
    F,hl,h,c=silk(F,C['hl'],hits,c,HB,n not in('Draw_Katana','KatanaFlick','KatanaRest'),n,ready); C['frames']=np.round(F.reshape(len(F),-1),5).tolist(); C['hl']=hl
    if h: at.update(HitTime=h[0]/60,CancelTime=c/60); 'HitTimes' in at and at.update(HitTimes=','.join('%.3f'%(x/60) for x in h))
    return n,C
if __name__=='__main__':
    from concurrent.futures import ProcessPoolExecutor
    D=json.load(open(sys.argv[1])); K=D['clips']; N=[n for n,C in K.items() if n.startswith(('Katana','Draw_Katana')) and (n in LOOPS or '_' in n or n in('KatanaFlick','KatanaRest') or 'HitTime' in (C.get('attrs') or {}))]
    if len(sys.argv)>3: N=[n for n in N if n in sys.argv[3:]]
    with ProcessPoolExecutor(12) as ex:
        for n,C in ex.map(job,[(n,K[n],K['KatanaReady']) for n in N]): K[n]=C
    json.dump(D,open(sys.argv[2],'w'))
