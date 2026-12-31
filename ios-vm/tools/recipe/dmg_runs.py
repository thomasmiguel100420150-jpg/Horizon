"""dmg_runs.py IPSW MEMBER OUT : lists the compressed runs of a disk image inside a firmware file, without unpacking it.
Prints where the image starts in the file; OUT gets one "type sector count offset length" line per run, as undmg wants it."""
import plistlib,struct,sys,zipfile

def member(ipsw,name):
    """-> position and size of an uncompressed archive member"""
    with zipfile.ZipFile(ipsw) as z: i=z.getinfo(name)
    assert i.compress_type==0,'the image must be stored, not compressed'
    with open(ipsw,'rb') as f: f.seek(i.header_offset); h=f.read(30)
    return i.header_offset+30+sum(struct.unpack_from('<HH',h,26)),i.file_size
def runs(ipsw,name):
    at,size=member(ipsw,name); out=[]
    with open(ipsw,'rb') as f:
        f.seek(at+size-512); k=f.read(512); assert k[:4]==b'koly'; off,n=struct.unpack_from('>QQ',k,216); f.seek(at+off); p=plistlib.loads(f.read(n))
    for t in p['resource-fork']['blkx']:
        d=t['Data']; assert d[:4]==b'mish'; first,_,data=struct.unpack_from('>QQQ',d,8); n,=struct.unpack_from('>I',d,200)
        for i in range(n):
            ty,_,s,c,o,l=struct.unpack_from('>IIQQQQ',d,204+40*i)
            if ty!=0xffffffff: out.append((ty,first+s,c,data+o,l))
    return at,sorted(out,key=lambda r:r[1])
if __name__=='__main__':
    at,r=runs(*sys.argv[1:3]); print(at)
    with open(sys.argv[3],'w') as f: f.writelines('%d %d %d %d %d\n'%x for x in r)
