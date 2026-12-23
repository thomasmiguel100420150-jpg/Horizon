# the colossal axe's movement: heavymove.py's clips with the bigger axe, slower, the head scraping along the floor. after titanaxe.py: py titanmove.py [1]
import re
s=open('heavymove.py',encoding='utf8').read()
def sub(a,b,n=1):
    global s; assert s.count(a)==n,(s.count(a),a); s=s.replace(a,b)
s=s.replace("['HammerReady']","['TitanReady']"); s=re.sub(r"'Hammer(Walk|Run|Stop|JumpR?|Jump|Leap|LeapR|Land|LandRun|LandRunR|Fall|Front)",r"'Titan\1",s)
sub("D_=json.load(open('hset.json' if os.path.exists('hset.json') else 'greataxe_set.json'))","D_=json.load(open('titan.json'))"); sub("'heavymove.json'","'titanmove.json'"); sub("'hm1.png'","'tm1.png'"); sub("'hm2.png'","'tm2.png'")
sub("np.arange(-1.1,4.2,.15)","np.arange(-1.1,4.5,.15)"); sub("[[a*.25,y,b*1.6] for a in(-1,1) for y in(3.1,3.85,4.6) for b in(-1,-.5,0,.5,1)]+[[0,5.2,0]]","[[a*.3,y,b*2.1] for a in(-1,1) for y in(3.6,4.6,5.6) for b in(-1,-.5,0,.5,1)]+[[0,6.2,0]]")
sub("hb=np.array([[a*.25,y,b*1.6] for a in(-1,0,1) for y in(3.1,3.5,3.85,4.2,4.6) for b in(-1,-.7,-.35,0,.35,.7,1)]+[[0,y,0] for y in np.arange(-1.1,5,.2)])","import titan; hb=titan.CLOUD")
sub("G_H,J_H=150.,44.","G_H,J_H=102.,30.")
sub("1.12,6.4)","1.36,5.2)"); sub("'Foot':round(6.4*","'Foot':round(5.2*"); sub(".74,17)",".86,13)")
sub("(-140+8*s(i,.48),-24+3*s(i,.3,2))","(-152+5*s(i,.48),-20+1.5*s(i,.3,2))"); sub("hand(q,-20+8*s(i,.36),30+2.5*s(i,.2,2),-16)","hand(q,-34+6*s(i,.36),26+2.5*s(i,.2,2),-16)")
exec(compile(s,'titanmove','exec'))
