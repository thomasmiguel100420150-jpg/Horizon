# TEMPLATE. Copy, edit the block marked EDIT, run:  py newmove.py
# -> mymove.json, out/MyMove.gif + _sheet.jpg + .json (read the sheet), MyMove.lua (paste into Studio's command bar)
import json,os,subprocess,sys
os.chdir(os.path.dirname(os.path.abspath(__file__)))
from swordpolish import *          # cut, raw, merge, twirl, stab, M, moves, run + every archetype in arch.py
NAME='MyMove'
# ---- EDIT ----------------------------------------------------------------
UNARMED=False                      # True: no weapon drawn (jumps, flips, dodges)
SLOT='Slash1'                      # a slot with no 'frm' chain: starts from the ready pose
put(SLOT, cut(-1, 35, 0,  8,11,16,24,30,56, feet=RLb, big=8))
# other shapes (pick one):
# raw(SLOT, spin_lr(5,8,18,24,36), 58, [18], 32)                 # spin, cut at the end
# raw(SLOT, iai(10,13,17,24,38), 58, [17], 32)                   # draw cut from the hip
# raw(SLOT, flipchop(6,9,31,29,34,41,54,y=3.6), 84, [34], 54)    # front-flip slam
# raw(SLOT, slam(10,26,35,40,46,60,feet=RLw), 92, [40], 60)      # overhead stomp
# raw(SLOT, thrust(26,31,36,44,58,feet=RLb), 88, [36], 58)       # lunge thrust
M[SLOT].pop('from',None)
# movement instead of an attack (set UNARMED=True): rows of (frame, channels), here a knee-bend jump
# raw(SLOT, J((10,{'y':-.5,'pitch':-14,'arm':(-20,-60),'left':(20,-60),**SQ}), (16,{'y':.2,'pitch':-4,'arm':(-25,20),'left':(25,20)}),
#             (32,{'y':3.2,'ry':.9,'ly':.9,'pitch':-6,'arm':(-45,55),'left':(45,55)}), (48,{'y':-.6,'ry':0,'ly':0,'pitch':-16,'arm':(-30,-40),'left':(30,-40),**SQ}),
#             (64,{'y':0,'pitch':0,'arm':(-20,-45),'left':(20,-45),**SQ})), 76, [32], 56)
# --------------------------------------------------------------------------
clip,info=run.chainrun([SLOT])[SLOT]
json.dump({'clips':{NAME:clip},'weapons':run.d['weapons'],'unarmed':UNARMED},open('mymove.json','w'))
print('clearance warnings:',{k:v for k,v in lint(clip).items() if v[0]>.12} or 'none')
subprocess.run([sys.executable,'render_moves.py','mymove.json','out'],check=True)
subprocess.run([sys.executable,'to_roblox.py','mymove.json',NAME],check=True)
