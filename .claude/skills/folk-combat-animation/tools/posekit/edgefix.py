# the cutting edge leads through the whole live swing, not only at contact: a smooth extra roll about the haft. py edgefix.py file.json (after every other pass; the grip sits on the roll axis, so the hand stays put)
import sys,json,math,numpy as np
def roll(F,head,h,c,lo=45,hi=110,one=False,l1=.6,l2=14,pre=13,post=7):
    '''F frames x 8 x 12. Least-squares roll: follows the edge where the head is fast, changes slowly elsewhere. 0 at both ends and from the cancel on (the next cut starts there)'''
    n=len(F)-1; R=F[:,7,3:].reshape(-1,3,3); H=F[:,7,:3]+R[:,:,1]*head; v=np.gradient(H,axis=0)*60; e=np.zeros(n+1); s=np.zeros(n+1)
    for i in range(n+1):
        Y=R[i][:,1]; u=v[i]-Y*(v[i]@Y); s[i]=np.linalg.norm(u); e[i]=math.degrees(math.atan2(u@R[i][:,0],u@R[i][:,2])) # turn about Y that brings +Z onto the travel
    w=np.clip((s-lo)/(hi-lo),0,1); w=w*w*(3-2*w); j=np.arange(n+1)-h; w*=np.clip((j+pre+3)/4,0,1)*np.clip((post+3-j)/3,0,1); k=int(np.argmax(s*w)); P=360 if one else 180; a=e.copy(); a[k]=(e[k]+P/2)%P-P/2
    if one: a[k]=((e[k]+180)+180)%360-180
    for rng in(range(k+1,n+1),range(k-1,-1,-1)):
        p=a[k]
        for i in rng:
            q=(e[i]+180 if one else e[i]); q=p+((q-p+P/2)%P-P/2)
            if w[i]>0: p=q
            a[i]=q
    I=np.eye(n+1); D1=np.diff(I,axis=0); D2=np.diff(D1,axis=0); W=np.sqrt(w)[:,None]*I*3; M=np.vstack([W,math.sqrt(l1)*D1,math.sqrt(l2)*D2,300*I[:2],300*I[c:]]); b=np.concatenate([W@a,np.zeros(len(D1)+len(D2)+2+n+1-c)])
    return np.linalg.lstsq(M,b,rcond=None)[0]
def fix(c,head,**k):
    F=np.array(c['frames']).reshape(-1,8,12); a=c['attrs']; t=roll(F,head,round(a['HitTime']*60),round(a['CancelTime']*60),**k)
    for i,x in enumerate(t):
        x=math.radians(x); F[i,7,3:]=(F[i,7,3:].reshape(3,3)@np.array([[math.cos(x),0,math.sin(x)],[0,1,0],[-math.sin(x),0,math.cos(x)]])).ravel()
    c['frames']=F.reshape(len(F),96).tolist() if not isinstance(c['frames'][0][0],list) else F.tolist(); return t
if __name__=='__main__':
    d=json.load(open(sys.argv[1])); hd=float(sys.argv[2]) if len(sys.argv)>2 else 4.0
    for n,c in d['clips'].items():
        if 'HitTime' in c['attrs']: t=fix(c,hd); print(n,'extra roll %.0f..%.0f, most %.1f a frame'%(t.min(),t.max(),abs(np.diff(t)).max()))
    json.dump(d,open(sys.argv[3] if len(sys.argv)>3 else sys.argv[1],'w'))
