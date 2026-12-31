"""A small read-only APFS reader, for a container that sits inside a file at a byte offset."""
import collections, mmap, os, struct, sys
U=struct.unpack_from
def fletcher(b):
    s1=s2=0
    for w in struct.unpack('<%dI'%((len(b)-8)//4), b[8:]):
        s1+=w; s2+=s1
    s1%=0xffffffff; s2%=0xffffffff
    c1=0xffffffff-((s1+s2)%0xffffffff); c2=0xffffffff-((s1+c1)%0xffffffff)
    return (c2<<32)|c1
class Node:
    __slots__=('b','flags','level','n','ks','ve','toc','fixed')
    def __init__(s,b):
        s.b=b; s.flags,s.level,s.n,toff,tlen=U('<HHIHH',b,32); s.fixed=bool(s.flags&4)
        s.toc=56+toff; s.ks=s.toc+tlen; s.ve=len(b)-(40 if s.flags&1 else 0)
    def kv(s,i,kl=16,vl=16):
        if s.fixed:
            k,v=U('<HH',s.b,s.toc+4*i); return s.b[s.ks+k:s.ks+k+kl], (b'' if v==0xffff else s.b[s.ve-v:s.ve-v+(8 if s.level else vl)])
        ko,kl,vo,vl=U('<HHHH',s.b,s.toc+8*i); return s.b[s.ks+ko:s.ks+ko+kl], (b'' if vo==0xffff else s.b[s.ve-vo:s.ve-vo+vl])
class Container:
    def __init__(s,path,off=0):
        s.f=open(path,'rb'); s.m=mmap.mmap(s.f.fileno(),0,access=mmap.ACCESS_READ); s.off=off; s.bs=4096
        b=s.block(0); assert b[32:36]==b'NXSB', b[32:36]
        s.bs,=U('<I',b,36); dblocks,_,dbase=U('<IIQ',b,104)
        best=None
        for i in range(dblocks&0x7fffffff):
            c=s.block(dbase+i)
            if c[32:36]==b'NXSB' and U('<Q',c,0)[0]==fletcher(c):
                x,=U('<Q',c,16)
                if best is None or x>best[0]: best=(x,dbase+i,c)
        s.xid,s.sbaddr,s.sb=best
        s.nblocks,=U('<Q',s.sb,40); s.omap_oid,=U('<Q',s.sb,160)
        s.fs=[o for o in U('<100Q',s.sb,184) if o]
        s.omap=s.omap_root(s.omap_oid)
    def block(s,n,cnt=1): o=s.off+n*s.bs; return s.m[o:o+cnt*s.bs]
    def omap_root(s,paddr): return U('<Q',s.block(paddr),48)[0]
    def lookup(s,root,oid,xid=None):
        xid=xid or 1<<63; want=(oid,xid); a=root
        while True:
            n=Node(s.block(a)); lo=-1
            for i in range(n.n):
                k,v=n.kv(i)
                if U('<QQ',k)<=want: lo=i
                else: break
            if lo<0: return None
            k,v=n.kv(lo)
            if n.level==0:
                if U('<Q',k)[0]!=oid: return None
                fl,sz,p=U('<IIQ',v); return p
            a,=U('<Q',v)
    def omap_all(s,root):
        out={}
        def w(a):
            n=Node(s.block(a))
            for i in range(n.n):
                k,v=n.kv(i)
                if n.level: w(U('<Q',v)[0])
                else: out[U('<Q',k)[0]]=U('<IIQ',v)[2]
        w(root); return out
    def volumes(s): return [Volume(s,o) for o in s.fs]
class Volume:
    def __init__(s,c,oid):
        s.c=c; s.addr=c.lookup(c.omap,oid); b=s.b=c.block(s.addr); assert b[32:36]==b'APSB'
        s.index,=U('<I',b,36); s.incompat,=U('<Q',b,56); s.omap_oid,s.root_oid,s.extref,s.snapmeta=U('<QQQQ',b,128)
        s.nfiles,s.ndirs,s.nlinks=U('<QQQ',b,184); s.name=b[704:960].split(b'\0')[0].decode(); s.role,=U('<H',b,964); s.fsflags,=U('<Q',b,264)
        s.alloc,=U('<Q',b,88); s.nsnap,=U('<Q',b,216); s.types=U('<III',b,116); s._o=None
    @property
    def omap(s):
        if s._o is None: s._o=s.c.omap_all(s.c.omap_root(s.omap_oid))
        return s._o
    def node(s,oid): return Node(s.c.block(s.omap[oid]))
    def records(s,first=None):
        """yield (key,val) of every record in order, optionally only those with this object id"""
        def w(oid):
            n=s.node(oid)
            for i in range(n.n):
                k,v=n.kv(i)
                if first is not None:
                    o=U('<Q',k)[0]&((1<<60)-1)
                    if n.level:
                        if o>first: return
                        if i+1<n.n and (U('<Q',n.kv(i+1)[0])[0]&((1<<60)-1))<first: continue
                    elif o!=first:
                        if o>first: return
                        continue
                if n.level: yield from w(U('<Q',v)[0])
                else: yield k,v
        yield from w(s.root_oid)
    def listdir(s,oid):
        r={}
        for k,v in s.records(oid):
            if U('<Q',k)[0]>>60==9:
                ln=U('<I',k,8)[0]&0x3ff; r[k[12:12+ln-1].decode()]=U('<Q',v)[0]
        return r
    def find(s,path):
        o=2
        for p in path.strip('/').split('/'):
            if p: o=s.listdir(o)[p]
        return o
    def inode(s,oid):
        r={'xattr':{},'ext':[]}
        for k,v in s.records(oid):
            t=U('<Q',k)[0]>>60
            if t==3:
                r['parent'],r['private']=U('<QQ',v); r['mode'],=U('<H',v,80); r['bsd'],=U('<I',v,68); r['prot'],=U('<I',v,60); r['iflags'],=U('<Q',v,48)
                n,_=U('<HH',v,92); p=96+4*n
                for i in range(n):
                    ty,fl,sz=U('<BBH',v,96+4*i)
                    if ty==8: r['size'],r['alloced'],r['crypto']=U('<QQQ',v,p)
                    p+=(sz+7)&~7
            elif t==4: ln,=U('<H',k,8); r['xattr'][k[10:10+ln-1].decode()]=v
            elif t==8: r['ext'].append((U('<Q',k,8)[0],)+U('<QQQ',v))
        if r.get('private',oid)!=oid:
            for k,v in s.records(r['private']):
                if U('<Q',k)[0]>>60==8: r['ext'].append((U('<Q',k,8)[0],)+U('<QQQ',v))
        return r
    def extents(s,oid): return [(l,ln&((1<<56)-1),p) for l,ln,p,_ in s.inode(oid)['ext']]
    def read(s,oid):
        r=s.inode(oid); out=bytearray(r.get('size',0))
        for l,ln,p,_ in r['ext']:
            ln&=(1<<56)-1
            if p: out[l:l+ln]=s.c.block(p,ln//s.c.bs)
        return bytes(out[:r.get('size',0)])
def gpt(path):
    with open(path,'rb') as f:
        for bs in (4096,512):
            f.seek(bs); h=f.read(92)
            if h[:8]==b'EFI PART':
                lba,n,sz=U('<QII',h,72); f.seek(lba*bs); t=f.read(n*sz); r=[]
                for i in range(n):
                    e=t[i*sz:(i+1)*sz]
                    if e[:16]!=bytes(16): a,b=U('<QQ',e,32); r.append((a*bs,(b-a+1)*bs,e[56:128].decode('utf-16le').rstrip('\0')))
                return r
def tree(c,a,out,leaf=None):
    out.append(a); n=Node(c.block(a))
    for i in range(n.n):
        k,v=n.kv(i)
        if n.level: tree(c,U('<Q',v)[0],out,leaf)
        elif leaf is not None: leaf.append((bytes(k),bytes(v)))
def live(c):
    """-> {what: [container block numbers]}"""
    L={}; sb=c.sb
    db,dbase=U('<I',sb,104)[0],U('<Q',sb,112)[0]; tb,tbase=U('<I',sb,108)[0],U('<Q',sb,120)[0]; di,dl,ti,tl=U('<IIII',sb,136)
    L['container superblock']=[0]; L['checkpoint descriptors']=[dbase+(di+i)%db for i in range(dl)]; L['checkpoint data']=[tbase+(ti+i)%tb for i in range(tl)]
    eph={}
    for a in L['checkpoint descriptors']:
        b=c.block(a)
        if U('<I',b,24)[0]&0xffff==12:
            for j in range(U('<I',b,36)[0]):
                ty,st,sz,_,fo,oid,pa=U('<IIIIQQQ',b,40+40*j); eph[oid]=(ty,st,sz,pa)
    # container object map
    def omap(a,name):
        ph=c.block(a); o=[a]; tree(c,U('<Q',ph,48)[0],o)
        if U('<Q',ph,56)[0]: tree(c,U('<Q',ph,56)[0],o)
        L[name]=o
    omap(c.omap_oid,'container omap')
    sm=c.block(eph[U('<Q',sb,152)[0]][3]); bs,bpc,cpcib,cpcab=U('<IIII',sm,32)
    blocks,chunks,cibs,cabs,free,ao=U('<QQIIQI',sm,48); addrs=U('<%dQ'%cibs,sm,ao)
    L['chunk info']=list(addrs); bm=[]; alloc=set(); 
    for a in addrs:
        b=c.block(a); idx,n=U('<II',b,32)
        for i in range(n):
            x,addr,cnt,fr,ba=U('<QQIIQ',b,40+32*i)
            if ba: 
                bm.append(ba); bits=c.block(ba)
                for w in range(cnt//8+(cnt%8>0)):
                    q=bits[w]
                    if q:
                        for z in range(8):
                            if q>>z&1: alloc.add(addr+w*8+z)
            elif fr!=cnt: print('no bitmap but used',addr,cnt,fr)
    L['bitmaps']=bm
    files={}
    for v in c.volumes():
        nm=v.name; L[nm+' superblock']=[v.addr]; omap(v.omap_oid,nm+' omap'); o=[]; tree(c,v.extref,o); L[nm+' extref']=o; o=[]; lf=[]; tree(c,v.snapmeta,o,lf); L[nm+' snapmeta']=o
        for k,val in lf:
            if U('<Q',k)[0]>>60==1: ex,sbl=U('<QQ',val); o=[]; tree(c,ex,o); L[nm+' snapshot extref']=o; L[nm+' snapshot superblock']=[sbl]
        L[nm+' tree']=list(v.omap.values()); o=[]
        for k,val in v.records():
            if U('<Q',k)[0]>>60==8:
                ln,p=U('<QQ',val); ln&=(1<<56)-1
                if p: o.append((p,ln//4096))
        files[nm]=o
    return L,files,alloc,eph,sm
def build_node(oid,xid,ty,st,flags,level,recs,info=b''):
    """the node APFS makes when records are added in order"""
    n=len(recs); fixed=flags&4; per=4 if fixed else 8
    tl=((n+7)//8)*8*per
    b=bytearray(4096); P_=struct.pack_into
    top=4096-len(info); ks=56+tl; ko=0; vo=0
    for i,(k,v) in enumerate(recs):
        vo+=len(v)
        if fixed: P_('<HH',b,56+4*i,ko,vo)
        else: P_('<HHHH',b,56+8*i,ko,len(k),vo,len(v))
        b[ks+ko:ks+ko+len(k)]=k; b[top-vo:top-vo+len(v)]=v; ko+=len(k)
    P_('<QQII',b,8,oid,xid,ty,st); P_('<HHI8H',b,32,flags,level,n,0,tl,ko,top-56-tl-ko-vo,0xffff,0,0xffff,0)
    if info: b[top:]=info
    P_('<Q',b,0,fletcher(bytes(b))); return bytes(b)
if __name__=='__main__':
    p=sys.argv[1]; parts=gpt(p) or [(0,os.path.getsize(p),'raw')]; print(parts)
    c=Container(p,parts[0][0]); print('blocks',c.nblocks,'xid',c.xid)
    for v in c.volumes(): print(v.index,v.name,'role',hex(v.role),'files',v.nfiles,'dirs',v.ndirs,'links',v.nlinks,'alloc GB',round(v.alloc*4096/1e9,2),'snaps',v.nsnap,'incompat',hex(v.incompat),'flags',hex(v.fsflags),'types',[hex(t) for t in v.types])
