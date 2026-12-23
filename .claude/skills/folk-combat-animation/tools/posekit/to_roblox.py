# py to_roblox.py <clips.json> <ClipName> [more...] -> <ClipName>.lua
# Paste the .lua into Studio's command bar (Edit). It builds ReplicatedStorage.CombatClips.<Name> (KeyframeSequence, 60 fps,
# attributes HitTime etc.) for a standard R6 rig. The weapon needs Motor6D "SwordMotor": Part0 Right Arm, Part1 the weapon's
# Handle, C0 = CFrame.new(0,-0.9,0)*CFrame.Angles(-math.pi/2,0,0), C1 = identity; blade along the Handle's +Y, edge toward -Z.
import sys,json
import numpy as np
def M(p,r): m=np.eye(4); m[:3,:3]=np.array(r,float).reshape(3,3); m[:3,3]=p; return m
I=[1,0,0,0,1,0,0,0,1]; Rt=[-1,0,0,0,0,1,0,1,0]; Rr=[0,0,1,0,1,0,-1,0,0]; Rl=[0,0,-1,0,1,0,1,0,0]; G=[1,0,0,0,0,1,0,-1,0]
NAMES=['HumanoidRootPart','Torso','Head','Right Arm','Left Arm','Right Leg','Left Leg','Handle','Handle2']
J={'Torso':(0,M((0,0,0),Rt),M((0,0,0),Rt)),'Head':(1,M((0,1,0),Rt),M((0,-.5,0),Rt)),
 'Right Arm':(1,M((1,.5,0),Rr),M((-.5,.5,0),Rr)),'Left Arm':(1,M((-1,.5,0),Rl),M((.5,.5,0),Rl)),
 'Right Leg':(1,M((1,-1,0),Rr),M((.5,1,0),Rr)),'Left Leg':(1,M((-1,-1,0),Rl),M((-.5,1,0),Rl)),
 'Handle':(3,M((0,-.9,0),G),M((0,0,0),I)),'Handle2':(4,M((0,-.9,0),G),M((0,0,0),I))}
def transforms(v):
    n=len(v)//12; P=[M(v[12*i:12*i+3],v[12*i+3:12*i+12]) for i in range(n)]
    out={}
    for i in range(1,min(n,9)):
        name=NAMES[i]
        if name=='Handle2' and (n==9 and not np.any(np.array(v[96:108])) ): continue
        p0,C0,C1=J[name]; T=np.linalg.inv(C0)@np.linalg.inv(P[p0])@P[i]@C1
        out[name]=[*T[:3,3],*T[:3,:3].ravel()]
    return out
def lua(clips,names):
    rows=[]
    for name in names:
        c=clips[name]; dt=c.get('dt',1/60); fr=[]
        for v in c['frames']:
            t=transforms(v)
            fr.append('{'+','.join('["%s"]={%s}'%(k,','.join('%g'%round(float(x),4) for x in a)) for k,a in t.items())+'}')
        attrs=','.join('%s=%s'%(k,json.dumps(x)) for k,x in c.get('attrs',{}).items())
        rows.append('{name="%s",dt=%.6f,attrs={%s},frames={\n%s}}'%(name,dt,attrs,',\n'.join(fr)))
    return '''local clips={%s}
local folder=game.ReplicatedStorage:FindFirstChild("CombatClips") or Instance.new("Folder",game.ReplicatedStorage) folder.Name="CombatClips"
local PARENT={Torso="HumanoidRootPart",Head="Torso",["Right Arm"]="Torso",["Left Arm"]="Torso",["Right Leg"]="Torso",["Left Leg"]="Torso",Handle="Right Arm",Handle2="Left Arm"}
for _,c in ipairs(clips) do
 local ks=Instance.new("KeyframeSequence") ks.Name=c.name ks.Priority=Enum.AnimationPriority.Action ks.Loop=false
 for k,v in pairs(c.attrs) do ks:SetAttribute(k,v) end
 for i,f in ipairs(c.frames) do
  local kf=Instance.new("Keyframe") kf.Time=(i-1)*c.dt
  local poses={} local root=Instance.new("Pose") root.Name="HumanoidRootPart" root.Weight=0 poses.HumanoidRootPart=root kf:AddPose(root)
  for _,n in ipairs({"Torso","Head","Right Arm","Left Arm","Right Leg","Left Leg","Handle","Handle2"}) do
   local a=f[n] if a then local p=Instance.new("Pose") p.Name=n p.CFrame=CFrame.new(table.unpack(a)) poses[n]=p poses[PARENT[n]]:AddSubPose(p) end
  end
  ks:AddKeyframe(kf)
 end
 local old=folder:FindFirstChild(c.name) if old then old:Destroy() end
 ks.Parent=folder print("built",c.name,#c.frames,"frames")
end
-- Play it in Studio: track = animator:LoadAnimation(a) where a.AnimationId = game:GetService("KeyframeSequenceProvider"):RegisterKeyframeSequence(ks)
-- (Studio only). For the live game, right-click the KeyframeSequence > Save to Roblox and use the published id.
'''%',\n'.join(rows)
if __name__=='__main__':
    D=json.load(open(sys.argv[1]))['clips']; names=sys.argv[2:] or list(D)
    out=(sys.argv[2] if len(names)==1 else 'clips')+'.lua'
    open(out,'w',newline='\n').write(lua(D,names)); print('wrote',out)
