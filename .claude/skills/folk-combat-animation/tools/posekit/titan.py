# the colossal axe: axe.py's shape, half as big again, black iron with hot seams. Same axes: edges on the Handle's -Z / +Z
import numpy as np
s=open('axe.py').read().split("if __name__=='__main__'")[0]
def sub(a,b):
    global s; assert s.count(a)>=1,a; s=s.replace(a,b)
sub("ED,ST,DK,BR,LE,GL=(206,216,220),(96,112,120),(34,42,46),(176,134,74),(58,40,34),(255,150,50)","ED,ST,DK,BR,LE,GL=(186,190,200),(58,60,70),(30,30,36),(122,40,34),(50,30,28),(255,70,30)")
sub("CY,RAD,T,BEV,STEP,SEG=4.0,1.45,.2,.42,25","CY,RAD,T,BEV,STEP,SEG=4.6,1.85,.4,.58,25")
sub("(4.3,.26,.26),(0,2.75,0)","(5.0,.36,.36),(0,3.0,0)"); sub("(.3,1.5,.3)","(.36,1.5,.36)"); sub("(.22,.44,.44)","(.26,.6,.6)"); sub("(.46,)*3","(.62,)*3"); sub("(.35,.07,.35)","(.42,.08,.42)")
sub("(.46,1.05,.95)","(.66,1.5,1.1)"); sub("(.2,.56,.56),(0,CY+.62,0)","(.26,.78,.78),(0,CY+.86,0)"); sub("(.26,.56,.56),(0,CY-.66,0)","(.34,.78,.78),(0,CY-.9,0)"); sub("(.3,.4,.4),(0,CY-.98,0)","(.5,.54,.54),(0,CY-1.3,0)")
sub("(.2,.17,.62),(0,CY+1.0","(.34,.24,.6),(0,CY+1.28"); sub("x*.085","x*.12"); sub("np.arange(-.9,5.3,.2)","np.arange(-.9,6.1,.2)"); sub("o=np.array([0,CY,s*.28])","o=np.array([0,CY,s*.3])"); sub("(s*.25,CY,0)","(s*.34,CY,0)"); sub("(s*.27,CY,0)","(s*.36,CY,0)"); sub("(.1,.66,.66)","(.12,.94,.94)"); sub("(.4,.4,.4)","(.58,.58,.58)"); sub("ex*x*.1)","ex*x*.2)")
s=s.replace("parts.append(part(f'Line{f}{k+3}','Block',","parts.append(part(f'Line{f}{k+3}','Block',",1)
exec(compile(s,'titan','exec'))
for s_ in(-1,1): # hot seams up the haft's collar and rivets on the cheeks
    for y in(-.48,.48): parts.append(part(f'Rivet{s_}{y}','Cylinder',(.72,.2,.2),(0,CY+y,s_*.36),I3,BR,'Metal'))
for i in range(3): parts.append(part(f'Seam{i+1}','Cylinder',(.08,.42,.42),(0,1.5+i*.6,0),up,GL,'Neon'))
if __name__=='__main__': print(len(parts),'parts; top',CLOUD[:,1].max(),'reach',abs(CLOUD[:,2]).max())
