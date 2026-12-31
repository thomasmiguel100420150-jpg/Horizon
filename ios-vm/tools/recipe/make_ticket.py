"""make_ticket.py BuildManifest.plist OUT : a boot ticket for the emulated iPhone, made from the public build manifest and signed with a throw-away key.
Real tickets are signed by Apple for one real device; the emulator doesn't check the signature, so nobody's ticket is needed."""
import datetime,plistlib,sys
from cryptography import x509; from cryptography.x509.oid import NameOID
from cryptography.hazmat.primitives import hashes,serialization; from cryptography.hazmat.primitives.asymmetric import rsa,padding

# --- writing DER
def ln(n):
    if n<128: return bytes([n])
    x=n.to_bytes((n.bit_length()+7)//8,'big'); return bytes([128|len(x)])+x
def tlv(tag,c): return tag+ln(len(c))+c
def priv(n):
    out=[n&127]; n>>=7
    while n: out.insert(0,128|n&127); n>>=7
    return bytes([0xff])+bytes(out)
SEQ=b'\x30'; SET=b'\x31'; IA5=b'\x16'; INT=b'\x02'; OCT=b'\x04'; BOOL=b'\x01'
# --- the ticket
ECID=0x1122334455667788
NAMES={"rosi":"OS","krnl":"KernelCache","dtre":"DeviceTree","rdtr":"RestoreDeviceTree","trst":"StaticTrustCache","rtsc":"RestoreTrustCache","mtfw":"Multitouch","anef":"ANE","aopf":"AOP","avef":"AVE","hpas":"Ap,HapticAssets","acfw":"AudioCodecFirmware","gfxf":"GFX","ispf":"ISP","lphp":"LeapHaptics","pmpf":"PMP","siof":"SIO","sepi":"SEP","rsep":"RestoreSEP","rdsk":"RestoreRamDisk","isys":"SystemVolume","msys":"Ap,SystemVolumeCanonicalMetadata",
 "illb":"LLB","ibot":"iBoot","ibec":"iBEC","ibss":"iBSS","logo":"AppleLogo","rlgo":"RestoreLogo","recm":"RecoveryMode","bat0":"BatteryLow0","bat1":"BatteryLow1","batF":"BatteryFull","chg0":"BatteryCharging0","chg1":"BatteryCharging1","glyP":"BatteryPlugin","rkrn":"RestoreKernelCache"}
f4=lambda s:int.from_bytes(s.encode(),'big')
def prop(name,val): return tlv(priv(f4(name)),tlv(SEQ,tlv(IA5,name.encode())+val))
def integer(n): b=n.to_bytes((n.bit_length()+8)//8 or 1,'big'); return tlv(INT,b)
yes,no=tlv(BOOL,b'\xff'),tlv(BOOL,b'\0')
man=[o for o in plistlib.load(open(sys.argv[1],'rb'))['BuildIdentities'] if o['Info']['DeviceClass'].lower()=='n104ap' and o['Info'].get('RestoreBehavior')=='Erase'][0]['Manifest']
manp=[('BNCH',tlv(OCT,bytes(32))),('BORD',integer(4)),('CEPO',integer(1)),('CHIP',integer(0x8030)),('CPRO',yes),('CSEC',yes),('ECID',integer(ECID)),('SDOM',integer(1)),('snon',tlv(OCT,bytes(20))),('srvn',tlv(OCT,bytes(20)))]
def group(name,props): return tlv(priv(f4(name)),tlv(SEQ,tlv(IA5,name.encode())+tlv(SET,b''.join(prop(*p) for p in sorted(props)))))
items=[('MANP',group('MANP',manp))]; missing=[]
for cc,name in NAMES.items():
    if name not in man: missing.append(name); continue
    items.append((cc,group(cc,[('DGST',tlv(OCT,man[name]['Digest'])),('EKEY',yes),('EPRO',yes),('ESEC',yes)])))
manb=tlv(SET,group('MANB',[]) and tlv(priv(f4('MANB')),tlv(SEQ,tlv(IA5,b'MANB')+tlv(SET,b''.join(v for _,v in sorted(items))))))
def cert(cn,key,icn,ikey,ca):
    now=datetime.datetime(2020,1,1); nm=lambda c:x509.Name([x509.NameAttribute(NameOID.COMMON_NAME,c)])
    return x509.CertificateBuilder().subject_name(nm(cn)).issuer_name(nm(icn)).public_key(key.public_key()).serial_number(1).not_valid_before(now).not_valid_after(now+datetime.timedelta(days=36500)).add_extension(x509.BasicConstraints(ca,None),True).sign(ikey,hashes.SHA384()).public_bytes(serialization.Encoding.DER)
root=rsa.generate_private_key(65537,4096); leaf=rsa.generate_private_key(65537,4096)
certs=cert('Vessel local boot',leaf,'Vessel local root',root,False)
sig=leaf.sign(manb,padding.PKCS1v15(),hashes.SHA384())
out=tlv(SEQ,tlv(IA5,b'IM4M')+tlv(INT,b'\0')+manb+tlv(OCT,sig)+tlv(SEQ,certs))
open(sys.argv[2],'wb').write(out); print(len(out),'bytes,',len(items)-1,'images, not in manifest:',missing)
