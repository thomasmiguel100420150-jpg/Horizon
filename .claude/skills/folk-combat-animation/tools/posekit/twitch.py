# py twitch.py all.json [names..]   what the eye reads as a twitch, away from the hits (frames hit-6..hit+4 left out)
# stut = times the blade speeds up again by 40%+ for under 10 frames; flip = the swing turns over 60 deg within 3 frames while moving; roll = deg spun about its own length; rollflip = that spin reversing; dead = longest run of frames where nothing moves
import sys,json,numpy as np; from silk import rvec
from scipy.signal import find_peaks
def row(n,C):
    G=np.array(C['frames']); G=G.reshape(len(G),-1,12); a=C.get('attrs') or {}; N=len(G)-1
    h=[round(float(x)*60) for x in str(a.get('HitTimes') or a.get('HitTime') or '').split(',') if x]; R=G[:,7,3:].reshape(-1,3,3); w=rvec(R); Y=R[:-1,:,1]; tw=(w*Y).sum(1); sw=w-Y*tw[:,None]; s=np.linalg.norm(w,axis=1); ss=np.linalg.norm(sw,axis=1)
    free=np.array([all(i<x-6 or i>x+4 for x in h) for i in range(N)])
    pk,pr=find_peaks(np.r_[0,s,0],prominence=1.5,width=(0,10)); pk=pk-1; st=[int(i) for i,p in zip(pk,pr['prominences']) if free[min(i,N-1)] and p>.35*s[min(i,N-1)]]
    fl=[i for i in range(3,N-3) if free[i] and ss[i-3]>2 and ss[i+3]>2 and sw[i-3]@sw[i+3]<.5*ss[i-3]*ss[i+3]]; fl=[i for i in fl if i-1 not in fl]
    rf=[i for i in range(2,N-2) if tw[i-2]*tw[i+2]<0 and min(abs(tw[i-2]),abs(tw[i+2]))>1.5 and free[i]]; rf=[i for i in rf if i-1 not in rf]
    mv=np.max([np.linalg.norm(rvec(G[:,p,3:].reshape(-1,3,3)),axis=1) for p in(1,3,7)],0); d=b=0
    for x in mv: d=d+1 if x<.25 else 0; b=max(b,d)
    pkT=[]
    for x in h[:1]: pkT=[int(np.argmax(np.linalg.norm(rvec(G[max(0,x-14):x+4,p,3:].reshape(-1,3,3)),axis=1)))-min(x,14) for p in(1,3,7)]
    # head: degrees its face is off straight ahead at the hits
    hd=[round(np.degrees(np.arccos(np.clip(G[x,2,3:].reshape(3,3)[2,2],-1,1)))) for x in h]
    return f'{n:15} {N:3}f stut {st} flip {fl} roll {abs(tw).sum():.0f} max {abs(tw).max():.0f} rollflip {rf} dead {b} lead {pkT} head {hd}'
if __name__=='__main__':
    D=json.load(open(sys.argv[1]))['clips']
    for n,c in D.items():
        if len(c['frames'])>8 and (n in sys.argv[2:] or not sys.argv[2:] and n.startswith('Katana') and len(c['frames'][0])>90): print(row(n,c))
