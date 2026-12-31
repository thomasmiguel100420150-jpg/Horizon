"""make_patches.py OS_IMAGE OUT.json : works out the edits that let iOS draw without a graphics chip and take its time.

The emulated iPhone has none. iOS can draw on the CPU, but several of its libraries never ask whether they have to.
It is also slower than a real one, and iOS closes an app that takes more than 20 seconds to open.
This finds those functions by name in Apple's shared library cache and writes down small same-size edits:
[[offset in the cache file, old bytes, new bytes, why], ...]."""
import json, mmap, struct, sys
from apfs import *

CACHE='/System/Library/Caches/com.apple.dyld/dyld_shared_cache_arm64e'
def where(ext,off,n,base):
    """disk position of a piece of a file, from the file's extents"""
    for l,ln,p in ext:
        if l<=off<l+ln:
            assert off+n<=l+ln; return base+p*4096+off-l
    raise SystemExit('offset not mapped')

class Cache:
    """The shared library cache, read straight out of the disk image."""
    def __init__(s,path,off,size):
        s.f=open(path,'rb'); s.m=mmap.mmap(s.f.fileno(),0,access=mmap.ACCESS_READ); s.o=off; s.size=size
        h=s.at(0,256); assert h[:4]==b'dyld'
        mo,mc,io,ic=U('<IIII',h,16); s.lso,s.lss=U('<QQ',h,72)
        s.maps=[U('<QQQII',s.at(mo+32*i,32),0) for i in range(mc)]
        s.images={}
        for i in range(ic):
            a,_,_,p,_=U('<QQQII',s.at(io+32*i,32),0); s.images[s.cstr(p)]=a
        s._loc=None
    def at(s,o,n): return s.m[s.o+o:s.o+o+n]
    def cstr(s,o): e=s.m.find(b'\0',s.o+o); return s.m[s.o+o:e].decode('utf8','replace')
    def fo(s,va):
        for a,z,o,_,_ in s.maps:
            if a<=va<a+z: return va-a+o
        raise KeyError(hex(va))
    def va(s,fo):
        for a,z,o,_,_ in s.maps:
            if o<=fo<o+z: return fo-o+a
    def locals(s):
        if s._loc is None:
            no,nc,so,ss,eo,ec=U('<6I',s.at(s.lso,24),0); s._loc=(s.lso+no,nc,s.lso+so,{U('<III',s.at(s.lso+eo+12*i,12),0)[0]:U('<III',s.at(s.lso+eo+12*i,12),0)[1:] for i in range(ec)})
        return s._loc
    def symbols(s,image):
        """name -> address for one library: its own table plus the cache's local symbols"""
        base=s.images[image]; h=s.fo(base); ncmds,=U('<I',s.at(h+16,4),0); p=h+32; out={}
        for _ in range(ncmds):
            cmd,sz=U('<II',s.at(p,8),0)
            if cmd==2:
                so,n,sto,sts=U('<IIII',s.at(p+8,16),0)
                t=s.at(so,16*n)
                for i in range(n):
                    x,ty,se,de,v=U('<IBBHQ',t,16*i)
                    if v and ty&0xe==0xe: out.setdefault(s.cstr(sto+x),v)
            p+=sz
        no,nc,so,ent=s.locals(); e=ent.get(h)
        if e:
            t=s.at(no+16*e[0],16*e[1])
            for i in range(e[1]):
                x,ty,se,de,v=U('<IBBHQ',t,16*i); out.setdefault(s.cstr(so+x),v)
        return out

NOP=bytes.fromhex('1f2003d5'); RET=bytes.fromhex('c0035fd6'); X0_0=bytes.fromhex('000080d2'); W0_0=bytes.fromhex('00008052'); W0_1=bytes.fromhex('20008052'); D0_30=bytes.fromhex('00d0671e')
F='/System/Library/Frameworks/%s.framework/%s'; P='/System/Library/PrivateFrameworks/%s.framework/%s'
def build(c):
    out=[]
    def put(va,new,why):
        fo=c.fo(va); old=c.at(fo,len(new)); out.append((fo,old,new,why))
    def sym(im,*names,need=True):
        s=c.symbols(im)
        for n in names:
            if n in s: return s[n]
        if need: raise SystemExit(f'{im}: none of {names}')
    ci=F%('CoreImage','CoreImage')
    for n in ('_wrapGLIsUsable','_wrapGLIsAccelerated','_CI_ENABLE_METAL_GPU','_CI_ENABLE_METAL_BLIT','_CI_ENABLE_MPS','_CI_ENABLE_METAL_CONVERT','_CI_ENABLE_METAL_CAPTURE','_CI_ENABLE_METAL_LABEL','_CI_ENABLE_METAL_IMAGEBLOCKS','_CI_HARVEST_SPECIALIZED_MTL_FUNCTIONS','_CI_USE_MTL_DAG_FOR_CIKL_SRC'):
        v=sym(ci,n,need=n=='_wrapGLIsUsable')
        if v: put(v,W0_0+RET,'CoreImage '+n)
    v=sym(ci,'_isWidget',need=False)
    if v: put(v,W0_1+RET,'CoreImage _isWidget')
    qc=F%('QuartzCore','QuartzCore'); r=sym(qc,'__ZN2CA3OGL22AsynchronousDispatcher8rendererEv')
    for n in ('__ZN2CA3OGL22AsynchronousDispatcher10stop_timerEv','__ZN2CA3OGLL17release_iosurfaceEP11__IOSurface'):
        a=sym(qc,n); code=c.at(c.fo(a),4*200)
        for i in range(200):
            w,=struct.unpack_from('<I',code,4*i)
            if w>>26==0x25:
                imm=w&0x3ffffff; imm-=(1<<26) if imm&(1<<25) else 0
                if a+4*i+4*imm==r: break
        else: raise SystemExit('no call to renderer in '+n)
        i+=1; assert (struct.unpack_from('<I',code,4*i)[0]>>24)!=0xb4
        for k in range(3): put(a+4*(i+k),NOP,n)
        for k in range(3,7):
            w,=struct.unpack_from('<I',code,4*(i+k))
            if w&0xfffff800==0xd73f0800: put(a+4*(i+k),NOP,n+' blraa'); break
        else: raise SystemExit('no blraa in '+n)
    put(r,X0_0+RET,'QuartzCore AsynchronousDispatcher::renderer')
    put(sym(qc,'___CADeviceSupportsCIF10_block_invoke'),RET,'QuartzCore CADeviceSupportsCIF10')
    put(sym(qc,'__ZN2CA12WindowServer10EAGLServer8rendererEv','__ZN2CA12WindowServer11AccelServer8rendererEv'),X0_0+RET,'QuartzCore server renderer')
    put(sym(P%('SpringBoardFoundation','SpringBoardFoundation'),'+[SBFCARenderer shouldUseXPCServiceForRendering]'),W0_1+RET,'SpringBoardFoundation render service')
    cm=P%('CMCapture','CMCapture')
    put(sym(cm,'_FigPreloadShaders','_FigCapturePreloadShaders'),RET,'CMCapture preload'); put(sym(cm,'_FigWaitForPreloadShadersCompletion','_FigCaptureWaitForPreloadShadersCompletion'),RET,'CMCapture wait')
    te='/usr/lib/libTelephonyUtilDynamic.dylib'
    put(sym(te,'__TelephonyRadiosDetermineRadio'),RET,'telephony radio')
    for n in ('_sTelephonyProduct','_sTelephonyRadio','_sTelephonyRadioVendor'): put(sym(te,n),bytes(4),n)
    nu=P%('NeutrinoCore','NeutrinoCore'); a=sym(nu,'-[NUDevice_iOS _newRendererWithCIContextOptions:error:]','-[NUDevice_iOS _newRendererWithOptions:error:]')
    def adrp_add(pc,t,reg):
        d=(t>>12)-(pc>>12); lo,hi=d&3,(d>>2)&0x7ffff
        return struct.pack('<II',0x90000000|lo<<29|hi<<5|reg,0x91000000|(t&0xfff)<<10|reg<<5|reg)
    k=sym(nu,'_OBJC_CLASS_$_NUSoftwareRenderer'); f=sym('/usr/lib/libobjc.A.dylib','_objc_alloc_init')
    put(a,adrp_add(a,k,0)+adrp_add(a+8,f,1)+struct.pack('<I',0xd61f0020),'NeutrinoCore software renderer')
    v=sym(P%('ClockKitUI','ClockKitUI'),'-[CLKUIMetalQuadView snapshotInRect:scale:time:]',need=False)
    if v: put(v,X0_0+RET,'ClockKitUI snapshot')
    # iOS multiplies its time limits for opening and updating apps by this. Slower iPhones have a bigger number too.
    put(sym(P%('FrontBoard','FrontBoard'),'-[FBApplicationProcessWatchdogPolicy _queue_watchdogScalingFactorForAppInfo:isResume:]'),D0_30+RET,'FrontBoard time limits x30')
    return out

if __name__=='__main__':
    c=Container(sys.argv[1],17408); v=c.volumes()[0]; ext=v.extents(v.find(CACHE)); assert len(ext)==1
    p=build(Cache(sys.argv[1],where(ext,0,1,17408),ext[0][1]))
    for fo,o,n,w in p: print(f'{fo:#011x} {o.hex()} -> {n.hex()}  {w}{"   (already)" if o==n else ""}')
    json.dump([[fo,o.hex(),n.hex(),w] for fo,o,n,w in p if o!=n],open(sys.argv[2],'w'),indent=0)
