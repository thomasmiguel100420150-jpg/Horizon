# the sheathed guard (iai) of the katana: KatanaSheath + its draw cut KatanaSheathH1 + the draws and the re-sheathings between it and the other guards.
# Run from katana.py (sheath_moves) or alone for testing: py sheath.py  -> sheath.json (needs katana_state.pkl)
import numpy as np
def sheath_moves(g):
    K,guard,opener,flow,ST_,CL2=g['K'],g['guard'],g['opener'],g['flow'],g['ST_'],g['CL2']; OFFH=g['OFFH']
    # iai: low, the left hip forward, right hand on the hilt in front of the belly, the saya held out by the left hand, edge up
    guard('KatanaSheath',dict(yaw=24,hy=-20,lean=7,y=-.62,hp=4,rx=.55,rz=-1.25,rt=8,lx=-.5,lz=1.05,lt=36),SA,SB,hl=0.,edge=(0,1,0))
    S_=lambda f,B,a,L=None,yaw=20,**b:K(f,B,yaw,a,L,**b)
    # the draw (nukitsuke): out along the saya's line and straight up across him to high right, the left hand yanks the saya back;
    # that rising draw is the wind-up of the shared kesa (cut) that every opener runs into = nukitsuke + kirioroshi
    opener('KatanaSheathH1',[S_(3,(135,-6),(50,-38),hl=0,yaw=24,lean=8,y=-.62),S_(7,(104,-4),(24,-26),hl=0,yaw=16,lean=7,y=-.6),S_(11,(46,12),(-6,-8),OFFH,hl=0,yaw=4,lean=5,y=-.5),
        S_(15,(-60,34),(-20,18),OFFH,hl=0,yaw=-14,lean=1,y=-.4,hy=10)]+g['CUT'])
    # draw into chudan (the same line out), and the way back in (noto): the blood flicked off, then that line in reverse
    draw=[S_(6,(135,-4),(50,-36),hl=0),S_(11,(118,4),(20,-22),hl=0,yaw=14),S_(16,(80,16),(0,-10),hl=0,yaw=6),S_(22,(40,30),(10,0),hl=.3,yaw=2),S_(28,(8,28),(24,-8),hl=1,yaw=0)]
    flow('Sheath','Ready',46,*draw)
    back=lambda f:[S_(f,(-64,-22),(-34,-22),OFFH,hl=0,yaw=-6),S_(f+8,(10,22),(18,-6),hl=0,yaw=4),S_(f+14,(46,26),(10,0),hl=0,yaw=8),S_(f+20,(84,14),(0,-12),hl=0,yaw=14),S_(f+26,(120,2),(22,-24),hl=0,yaw=18)]
    flow('Ready','Sheath',58,*back(6)); flow('Moon','Sheath',60,S_(6,(-20,40),(-20,10),hl=.4),*back(12)); flow('Calm','Sheath',56,*back(4)[1:]) # already low and one-handed: no flick
    return ['KatanaSheath','KatanaSheathH1','KatanaSheath_Ready','KatanaReady_Sheath','KatanaMoon_Sheath','KatanaCalm_Sheath']
SA,SB=(65,-46),(135,-10)
if __name__=='__main__':
    import sys,pickle,json; sys.argv=['katana.py','x']; import os; g={'__name__':'kat','__file__':os.path.abspath('katana.py')}; exec(open('katana.py',encoding='utf8').read(),g)
    s=pickle.load(open('katana_state.pkl','rb')); g['ST_'].update(s['ST']); g.update(RQ=s['RQ'],Z0=s['Z0'],RDC=s['RDC']); g['CL2']['KatanaReady']=s['ready']; g['CL2']['Katana1']=s['k1']
    names=sheath_moves(g); json.dump({'clips':{n:g['CL2'][n] for n in names}},open('sheath.json','w')); print(names)
