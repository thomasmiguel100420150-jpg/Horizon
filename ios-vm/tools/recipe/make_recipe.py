"""make_recipe.py IPSW OS_IMAGE RUNS DISKS TICKET PATCHES OUT : writes down how to rebuild an installed disk from Apple's own files.

  IPSW      Apple's firmware file
  OS_IMAGE  the system image inside it, unpacked (dmg_runs.py lists its runs, undmg unpacks them)
  RUNS      the list dmg_runs.py wrote
  DISKS     the virtual iPhone's disks after a complete restore of that firmware
  TICKET    the boot ticket used for that restore (make_ticket.py)
  PATCHES   the graphics edits (make_patches.py)

A recipe holds positions, sizes, checksums and file system bookkeeping. iOS itself isn't in it: the phone fetches every
byte of that from Apple. The app's Recipe.kt reads the file and Installer.kt carries it out.

The format is gzip around "VRC1", then values in the order written at the end of this file. A blob is a big-endian u32
length and its bytes. A column is a u32 count and that many zigzag varints, each the difference from the one before.
Blocks are 4 KB. "Image" blocks count from the start of the file system in OS_IMAGE, "disk" blocks from the start of the
finished disk. The steps:

  runs     compressed runs of the image, grouped into pieces of about 16 MB with a checksum each
  copies   blocks that go straight from a decoded run to the disk; keeps are blocks the later steps need again
  tree     the system volume's file tree: Apple's records in Apple's order, packed into new nodes at new places
  unpack   files Apple ships compressed (preinstalled apps) and the restore stores uncompressed
  rest     what remains of the file system's own structures, as copies from kept blocks plus a few new bytes
  edits    the graphics edits
  small    contents of the iPhone's small disks
  sums     SHA-256 of every 64 MB of the finished disk"""
import sys,os,json,zlib,struct,zipfile,hashlib,subprocess,collections,time,bisect,gzip,tempfile
import concurrent.futures as cf
from apfs import *; from dmg_runs import member as whereis; from make_patches import where,CACHE
B=4096
IPSW,RAW,RUNS,DISKS,TICKET,PATCHES,OUT=sys.argv[1:8]; DISK=DISKS+'/root'
# This firmware. The names are its archive members.
URL='https://updates.cdn-apple.com/2020SummerSeed/fullrestores/001-35886/5FE9BE2E-17F8-41C8-96BB-B76E2B225888/iPhone11,8,iPhone12,1_14.0_18A5351d_Restore.ipsw'
VERSION,BUILD='14.0','18A5351d'; OSNAME='038-44337-083.dmg'
BOOT=(('kernelcache.research.iphone12b','kernelcache'),('Firmware/all_flash/DeviceTree.n104ap.im4p','devicetree'),('Firmware/038-44337-083.dmg.trustcache','trustcache'))
BLANK=('firmware','panic_log') # the restore fills these, the emulator doesn't need them
OSPOS=whereis(IPSW,OSNAME)[0]; IMG=17408; PART=24576; BASE=PART//B # where the file system starts in the image and on the disk
t0=time.time()
def say(*a): print(f'[{time.time()-t0:5.1f}]',*a,flush=True)
def zz(n): return n<<1 if n>=0 else (-n<<1)-1
class Out:
    def __init__(s): s.b=bytearray(); s.sizes={}
    def note(s,name,f): a=len(s.b); f(); s.sizes[name]=len(zlib.compress(bytes(s.b[a:]),9))
    def u32(s,n): s.b+=struct.pack('>I',n)
    def blob(s,d): s.u32(len(d)); s.b+=d
    def col(s,v):
        s.u32(len(v)); p=0
        for x in v:
            n=zz(x-p); p=x
            while n>127: s.b.append(n&127|128); n>>=7
            s.b.append(n)
def leaves_of(v):
    r=[]
    def w(oid):
        a=v.omap[oid]; n=Node(v.c.block(a))
        if n.level==0: r.append((oid,a)); return
        for i in range(n.n): w(U('<Q',n.kv(i)[1])[0])
    w(v.root_oid); return r
src=Container(RAW,IMG); sv=src.volumes()[0]; dst=Container(DISK,PART); vols=dst.volumes(); dv=[v for v in vols if v.role==1][0]
L,files,alloc,eph,sm=live(dst)
meta=set()
for v in L.values(): meta.update(v)
ip=U('<QIIQQ',sm,152); ipbase,ipcnt=ip[3],ip[2]
meta.update(range(ipbase,ipbase+ipcnt))
livebl=set(b+BASE for b in meta)
for o in files.values():
    for p,k in o: livebl.update(range(p+BASE,p+k+BASE))
total=os.path.getsize(DISK)//B
livebl.update(range(0,BASE)); livebl.update(range(BASE+dst.nblocks,total)); say('live blocks',len(livebl))
# 1. blocks that are plain copies
mp=tempfile.mkdtemp()+'/map'; subprocess.run([os.path.dirname(os.path.abspath(__file__))+'/blockmap',RAW,str(IMG),DISK,mp],check=True)
copy={}; zero=set()
for l in open(mp):
    p=l.split(); d=int(p[1])
    if p[0]=='C':
        s0,n=int(p[2]),int(p[3])
        for i in range(n):
            if d+i in livebl: copy[d+i]=s0+i
    elif p[0]=='Z': zero.update(x for x in range(d,d+int(p[2])) if x in livebl)
f=open(DISK,'rb'); fd=f.fileno()
rest=livebl-copy.keys()-zero; say('copied',len(copy),'zero',len(zero),'to make',len(rest))
rest={b for b in rest if os.pread(fd,B,b*B)!=bytes(B)}; say('not zero',len(rest))
# 2. the system volume's tree, rebuilt from Apple's own records
sl=leaves_of(sv); recs=[]
SHIFT=collections.Counter()
for _,a in sl:
    n=Node(src.block(a)); recs+=[n.kv(i) for i in range(n.n)]
say('source leaves',len(sl),'records',len(recs)); idx={bytes(k):i for i,(k,_) in enumerate(recs)}
def moved(k,v,sh):
    if k[7]>>4==8:
        p,=U('<Q',v,8)
        if p: return v[:8]+struct.pack('<Q',p+sh)+v[16:]
    return v
dl=leaves_of(dv)
for _,a in dl[:400]:
    n=Node(dst.block(a))
    for i in range(n.n):
        k,v=n.kv(i)
        if k[7]>>4==8 and bytes(k) in idx: SHIFT[U('<Q',v,8)[0]-U('<Q',recs[idx[bytes(k)]][1],8)[0]]+=1
shift=SHIFT.most_common(1)[0][0]; xid0=collections.Counter(U('<Q',dst.block(a),16)[0] for _,a in dl).most_common(1)[0][0]; say('extents move by',shift,'xid',xid0)
cur=0; nd=[]; bad=0
for oid,a in dl:
    b=dst.block(a); n=Node(b); k0=bytes(n.kv(0)[0]); i=idx.get(k0)
    o,x,ty,st=U('<QQII',b,8)
    if i is not None and i>=cur and x==xid0 and n.flags==2:
        try: q=build_node(o,x,ty,st,2,0,[(k,moved(k,v,shift)) for k,v in recs[i:i+n.n]])
        except struct.error: q=None
        if q==b: nd.append((a+BASE,o,i-cur,n.n)); cur=i+n.n; rest.discard(a+BASE); T=(ty,st); continue
    bad+=1
say('tree leaves rebuilt',len(nd),'others',bad,'types',[hex(t) for t in T])
# 3. files Apple ships compressed and the installer unpacked
def walk(v,o,p,kids):
    for n,(i,t) in kids.get(o,{}).items():
        if t==4: yield from walk(v,i,p+'/'+n,kids)
        elif t==8: yield p+'/'+n,i
def load(v):
    kids=collections.defaultdict(dict); ino={}; xat=collections.defaultdict(dict); ext=collections.defaultdict(list); where={}
    for _,a in leaves_of(v):
        b=v.c.block(a); n=Node(b)
        for j in range(n.n):
            ko,kl,vo,vl=U('<HHHH',b,n.toc+8*j); k=b[n.ks+ko:n.ks+ko+kl]; val=b[n.ve-vo:n.ve-vo+vl]; w,=U('<Q',k); t=w>>60; o=w&((1<<60)-1)
            if t==9: ln=U('<I',k,8)[0]&0x3ff; kids[o][k[12:12+ln-1].decode()]=(U('<Q',val)[0],U('<H',val,16)[0]&15)
            elif t==3: ino[o]=bytes(val)
            elif t==4: ln,=U('<H',k,8); xat[o][k[10:10+ln-1].decode()]=(bytes(val),a*B+n.ve-vo)
            elif t==8: ext[o].append((U('<Q',k,8)[0],U('<Q',val)[0]&((1<<56)-1),U('<Q',val,8)[0]))
    return kids,ino,xat,ext
sk,si,sx,se=load(sv)
def stream(ext,off,n):
    """image byte positions of n bytes at off of a stream: [(position, length)]"""
    r=[]
    for l,ln,p in sorted(ext):
        x=max(off,l); e=min(off+n,l+ln)
        if x<e: assert p; r.append((p*B+x-l,e-x))
    assert sum(q[1] for q in r)==n,(off,n,r)
    m=[r[0]]
    for q in r[1:]:
        if m[-1][0]+m[-1][1]==q[0]: m[-1]=(m[-1][0],m[-1][1]+q[1])
        else: m.append(q)
    return m
def rdsrc(pos,n): return src.m[IMG+pos:IMG+pos+n]
def gather(ps): return b''.join(rdsrc(*q) for q in ps)
def cut(ps,n):
    """pieces without their first n bytes"""
    r=[]
    for p,l in ps:
        k=min(n,l); n-=k
        if l>k: r.append((p+k,l-k))
    return r
def xval(i,name):
    """-> function giving the pieces of an extended attribute's data, and its length"""
    v,pos=sx[i][name]; fl,ln=U('<HH',v)
    if fl&2: return (lambda o,n:[(pos+4+o,n)]),ln
    oid,size=U('<QQ',v,4); e=se[oid]; return (lambda o,n:stream(e,o,n)),size
def unpack(i):
    """chunks (pieces, codec, length) and content of a file Apple stored compressed"""
    at,ln=xval(i,'com.apple.decmpfs'); mg,ty,size=U('<4sIQ',gather(at(0,16))); assert mg==b'fpmc',mg
    ch=[]; out=b''
    if ty in(1,3,9):
        ps=at(16,ln-16) if ln>16 else []; d=gather(ps)
        if ty==3 and d[0]&15!=15: ch=[(ps,1,size)]; out=zlib.decompress(d)
        elif ty==1: ch=[(ps,0,size)]; out=d
        else: ch=[(cut(ps,1),0,size)]; out=d[1:]
    elif ty==4:
        at2,_=xval(i,'com.apple.ResourceFork'); do,=U('>I',gather(at2(0,16))); n,=U('<I',gather(at2(do+4,4)))
        for j in range(n):
            o,l=U('<II',gather(at2(do+8+8*j,8))); ps=at2(do+4+o,l); d=gather(ps); want=min(65536,size-len(out))
            if d[0]&15==15: ch.append((cut(ps,1),0,want)); out+=d[1:]
            else: ch.append((ps,1,want)); out+=zlib.decompress(d)
    else: raise SystemExit(f'compression type {ty}')
    assert len(out)==size,(ty,len(out),size); return ch,out
bysum={}
for top in ('/private/var/staged_system_apps','/private/var/MobileAsset','/System/Library/PreinstalledAssetsV2','/usr/standalone/firmware'):
    for p,i in walk(sv,sv.find(top),'',sk):
        if 'com.apple.decmpfs' in sx.get(i,{}): ch,out=unpack(i); bysum.setdefault(hashlib.sha256(out).digest(),(ch,len(out)))
say('compressed source files',len(bysum))
z=zipfile.ZipFile(IPSW); members=[]; zf=open(IPSW,'rb'); mdata=[]; tick=open(TICKET,'rb').read()
cand=[(i,z.read(i)) for i in z.infolist() if 90<i.file_size<20e6 and i.filename!=OSNAME]; vbase=1<<40; mpos=vbase
def member(info,data,save=None):
    global mpos
    for m in members:
        if m['name']==info.filename: m['save']=m.get('save') or save; return m
    zf.seek(info.header_offset); h=zf.read(30); start=info.header_offset+30+sum(struct.unpack_from('<HH',h,26))
    m=dict(name=info.filename,at=start,packed=info.compress_size,deflated=info.compress_type==8,size=info.file_size,sha256=hashlib.sha256(data).hexdigest(),pos=mpos-vbase)
    if save: m['save']=save
    members.append(m); mpos+=info.file_size; return m
for name,save in BOOT:
    i=z.getinfo(name); member(i,z.read(i),save)
infl=[]; known=[] # known: (disk byte, length, virtual source position)
def tofile(ext,off,n):
    r=[]
    for l,ln,p in ext:
        a=max(off,l); e=min(off+n,l+ln)
        if a<e: r.append((a-off,e-a,(p+BASE)*B+a-l))
    return r
odd=0; nf=0
for v in vols:
    if v.role==1: continue
    dk,di,dx,de=load(v)
    for o,ext in de.items():
        ext=[e for e in ext if e[2]]
        if not any(p+BASE+j in rest for l,ln,p in ext for j in range(ln//B)): continue
        ino=next((i for i in ([o] if o in di else [])),None)
        if ino is None: ino=next((i for i,val in di.items() if U('<Q',val,8)[0]==o),None)
        val=di.get(ino); size=None
        if val:
            n,_=U('<HH',val,92); p=96+4*n
            for i in range(n):
                ty,fl,sz=U('<BBH',val,96+4*i)
                if ty==8: size,=U('<Q',val,p)
                p+=(sz+7)&~7
        raw=bytearray(sum(ln for l,ln,p in ext))
        for l,ln,p in ext: raw[l:l+ln]=dst.block(p,ln//B)
        size=len(raw) if size is None else size; body=bytes(raw[:size]); hit=bysum.get(hashlib.sha256(body).digest()); nf+=1
        if hit and hit[1]==size:
            off=0; ok=True
            for ps,cod,rl in hit[0]:
                for a,n,d in tofile(ext,off,rl): infl.append([(q,l,2,0,0,0,0) for q,l in ps[:-1]]+[(*ps[-1],cod,rl,a,n,d)])
                off+=rl
            if any(raw[size:]): odd+=1
            for l,ln,p in ext:
                for j in range(ln//B): rest.discard(p+BASE+j)
            continue
        for i,data in cand:
            at=body.find(data[:200])
            if at>=0 and body[at:at+len(data)]==data:
                m=member(i,data); known+=[(d,n,vbase+m['pos']+a) for a,n,d in tofile(ext,at,len(data))]; break
infl.sort(key=lambda g:g[0][0]); multi=sum(len(g)>1 for g in infl); infl=[x for g in infl for x in g]
say('unpacked files checked',nf,'chunks',len(infl),'in pieces',multi,'split',sum(1 for x in infl if x[5]!=x[3]),'junk after end',odd,'members',[m['name'].split('/')[-1] for m in members],'still to make',len(rest))
# 4. everything else: small file system structures, written out except where they repeat Apple's records or files
rest=sorted(rest); names=set(); want=b''.join(os.pread(fd,B,b*B) for b in rest); kn=sorted(known); ks=[k[0] for k in kn]
staged=set(); q=[sv.find('/private/var/staged_system_apps')]
while q:
    o=q.pop(); staged.add(o)
    for n,(i,t) in sk.get(o,{}).items(): q.append(i) if t==4 else staged.add(i)
refs=[]
for _,a in sl:
    b=src.block(a); n=Node(b); ids={U('<Q',n.kv(i)[0])[0]&((1<<60)-1) for i in (0,n.n//2,n.n-1)}
    if ids&staged or min(ids)<=17: refs.append(a)
G=10; grams={}
for a in refs:
    b=src.block(a); n=Node(b)
    for i in range(n.ks-56 and n.ks,B-G):
        g=b[i:i+G]
        if g not in grams and g.count(0)<G-2: grams[g]=(a,i)
say('reference nodes',len(refs),'grams',len(grams),'blocks to write out',len(rest))
kinds=collections.Counter(); ops=[]; lit=bytearray(); litrun=0
def flush(n,pos):
    global litrun
    ops.append((litrun,n,pos)); litrun=0
for bi,blk in enumerate(rest):
    b=want[bi*B:bi*B+B]; dpos=blk*B; i=0
    j=bisect.bisect_right(ks,dpos)-1; seg=[]
    while j>=0 and kn[j][0]+kn[j][1]>dpos: seg.append(kn[j]); j-=1
    j=bisect.bisect_right(ks,dpos)
    while j<len(kn) and kn[j][0]<dpos+B: seg.append(kn[j]); j+=1
    if seg:
        for d,n,pos in sorted(seg):
            a=max(d,dpos)-dpos; e=min(d+n,dpos+B)-dpos
            lit+=b[i:a]; litrun+=a-i; flush(e-a,pos+dpos+a-d); i=e
        lit+=b[i:]; litrun+=B-i; kinds['installer files']+=1; continue
    ty=U('<I',b,24)[0]; leafy=(ty&0xffff in(2,3)) and U('<I',b,28)[0]==14 and not U('<H',b,34)[0]
    if not leafy: lit+=b; litrun+=B; kinds[hex(ty) if (ty&0xffff)<0x40 else 'other']+=1; continue
    kinds['leaf']+=1
    while i<B:
        g=b[i:i+G]; h=grams.get(g)
        if h:
            a,o=h; s_=src.block(a); n=G
            while i+n<B and o+n<B and s_[o+n]==b[i+n]: n+=1
            flush(n,a*B+o); i+=n
        else: lit.append(b[i]); litrun+=1; i+=1
if litrun: flush(0,0)
say('kinds',dict(kinds),'ops',len(ops),'literal bytes',len(lit))
# 5. what to fetch, in pieces of about 16 MB, and what goes where
runs=[]
for l in open(RUNS):
    ty,sec,cnt,off,ln=map(int,l.split())
    if sec>=34 and (sec-34)//8<sv.c.nblocks and ln: assert ty==0x80000007 and (sec-34)%8==0 and cnt%8==0; runs.append(((sec-34)//8,cnt//8,OSPOS+off,ln))
starts=[r[0] for r in runs]
def runof(b):
    i=bisect.bisect_right(starts,b)-1; assert starts[i]<=b<starts[i]+runs[i][1],('block outside every run',b); return i
keep=set()
for _,a in sl: keep.add(a)
for pos,cl,*_ in infl: keep.update(range(pos//B,(pos+cl-1)//B+1))
for l,n,pos in ops:
    if n and pos<vbase: keep.update(range(pos//B,(pos+n-1)//B+1))
per=collections.defaultdict(list)
for d,s_ in copy.items(): per[runof(s_)].append((s_,d))
kp=collections.defaultdict(list)
for s_ in keep: kp[runof(s_)].append(s_)
roff=[r[2] for r in runs]; rlen=[r[3] for r in runs]; cc=[];cs=[];cd=[];cn=[];kc=[];ks_=[];kn_=[]
for r in range(len(runs)):
    n0=len(cs)
    for s_,d in sorted(per.get(r,[]),key=lambda x:(x[1]-x[0],x[0])):
        if len(cs)>n0 and cs[-1]+cn[-1]==s_ and cd[-1]+cn[-1]==d: cn[-1]+=1
        else: cs.append(s_); cd.append(d); cn.append(1)
    cc.append(len(cs)-n0); n0=len(ks_)
    for s_ in sorted(kp.get(r,[])):
        if len(ks_)>n0 and ks_[-1]+kn_[-1]==s_: kn_[-1]+=1
        else: ks_.append(s_); kn_.append(1)
    kc.append(len(ks_)-n0)
first=[]; sums=b''; i=0; zf2=open(IPSW,'rb')
while i<len(roff):
    j=i
    while j<len(roff) and roff[j]+rlen[j]-roff[i]<=16<<20: 
        if j>i: assert roff[j]==roff[j-1]+rlen[j-1],('gap',j)
        j+=1
    zf2.seek(roff[i]); sums+=hashlib.sha256(zf2.read(roff[j-1]+rlen[j-1]-roff[i])).digest(); first.append(i); i=j
say('runs',len(roff),'pieces',len(first),'copies',len(cs),'keeps',len(ks_),'kept MB',round(len(keep)*B/1e6,1))
# 6. checksums of the finished disk: the live blocks with the edits applied, and nothing else
ext=dv.extents(dv.find(CACHE)); edits=[(where(ext,off,len(old)//2,PART),bytes.fromhex(old),bytes.fromhex(new)) for off,old,new,why in json.load(open(PATCHES))]
REG=64<<20; lb=sorted(livebl-zero)
def regsum(r):
    buf=bytearray(REG); lo,hi=r*REG//B,(r+1)*REG//B; i=bisect.bisect_left(lb,lo); end=bisect.bisect_left(lb,hi)
    while i<end:
        j=i
        while j+1<end and lb[j+1]==lb[j]+1: j+=1
        n=(j-i+1)*B; buf[(lb[i]-lo)*B:(lb[i]-lo)*B+n]=os.pread(fd,n,lb[i]*B); i=j+1
    for p,old,new in edits:
        for k in range(len(new)):
            if r*REG<=p+k<(r+1)*REG: assert buf[p+k-r*REG]==old[k]; buf[p+k-r*REG]=new[k]
    return hashlib.sha256(buf).digest()
with cf.ThreadPoolExecutor(3) as ex_: regs=list(ex_.map(regsum,range((total*B)//REG)))
say('checksums done')
small=[]
for n in ('firmware','syscfg','ctrl_bits','nvram','effaceable','panic_log'):
    d=open(f'{DISKS}/{n}','rb').read(); small.append((n,d))
info=dict(version=VERSION,build=BUILD,url=URL,ipsw=os.path.getsize(IPSW),disk=total*B,blocks=sv.c.nblocks,region=REG,shift=shift,xid=xid0,type=T[0],subtype=T[1],members=members,small=[dict(name=n,size=len(d),keep=n not in BLANK) for n,d in small])
o=Out(); o.b+=b'VRC1'; js=json.dumps(info,separators=(',',':')).encode(); o.note('info',lambda:o.blob(js)); o.note('ticket',lambda:o.blob(tick))
o.note('runs',lambda:(o.col(starts),o.col(roff),o.col(rlen),o.col(first),o.blob(sums)))
o.note('copies',lambda:(o.col(cc),o.col(cs),o.col(cd),o.col(cn))); o.note('keeps',lambda:(o.col(kc),o.col(ks_),o.col(kn_)))
o.note('tree',lambda:(o.col([a for _,a in sl]),*[o.col(list(x)) for x in zip(*nd)])); o.note('unpack',lambda:[o.col(list(x)) for x in zip(*infl)])
o.note('rest where',lambda:o.col(rest)); o.note('rest ops',lambda:[o.col(list(x)) for x in zip(*ops)]); o.note('rest bytes',lambda:o.blob(bytes(lit)))
o.note('edits',lambda:(o.col([e[0] for e in edits]),o.col([len(e[2]) for e in edits]),o.blob(b''.join(e[2] for e in edits))))
o.note('small disks',lambda:[o.blob(d if n not in BLANK else b'') for n,d in small]); o.note('checksums',lambda:o.blob(b''.join(regs)))
open(OUT,'wb').write(gzip.compress(bytes(o.b),9,mtime=0)); say('recipe',os.path.getsize(OUT),'bytes from',len(o.b),o.sizes)
