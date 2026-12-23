# the overhead flip (HammerH2) on a real parabola, after greataxe.py and before ex_hset.py: py rf.py. G 115 instead of 80: same airtime, a higher jump, so the long axe clears the floor as it swings under
import sys,json; sys.argv=['refly.py']; src=open('refly.py').read().split("if __name__=='__main__'")[0]; exec(compile(src,'refly','exec'))
d=json.load(open('hset.json')); C=d['clips']; G=115.
if len(C['HammerH2']['frames'])==122:
    TIP=5; c=C['HammerH2']=flip(C['HammerH2'],27,54,27,4,down=.05,sink=.1,soft=3); c['fly']=[0]*len(c['frames']); json.dump(d,open('hset.json','w'))
print(len(C['HammerH2']['frames']),C['HammerH2']['attrs'])
