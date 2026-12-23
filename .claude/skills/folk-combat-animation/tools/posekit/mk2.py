exec(compile(open('air.py').read().split("if __name__")[0],'air','exec'))
# moves where the sword does not stay in the right hand: hand-offs (passes), a sideways body roll (channel wheel) and a free flight (free). exec'd inside shortsword.py
def passes_at(ps,n,h0=0):
    h=np.full(n+1,float(h0)); off=np.zeros((n+1,3)); i=np.arange(n+1)
    for a,b,to,o in ps: u=np.clip((i-a)/(b-a),0,1); s=u*u*(3-2*u); h=h*(1-s)+to*s; off+=np.array(o,float)*(4*u*(1-u))[:,None]
    return h,off
def grip(q,p): R,t=q[p]; return t-R[:,1]*.9
def snap_hold(fr): # last word on where the sword is: exactly in the hand that has it
    for q in fr:
        v=q['Hold'][1]; H=q['Handle'][0]; q['Handle']=(H,grip(q,'Right Arm')*(1-v[0])+grip(q,'Left Arm')*v[0]+q['Torso'][0]@v[1:4]-H[:,1]*v[4])
    return fr
def mk2(name,rows,n,h,on,off,c,frm=None,lunge=0,edge=True,jolt=(),air=False,passes=(),free=None,wh=None,hits=None,stab=False,top=3.2,air_=None,slide=None,two_=None):
    global STAB
    old,STAB=STAB,stab; rows=sorted(rows,key=lambda k:k[0]); S0=ST[frm] if frm else None; h0=S0['Hold'] if S0 else 0; hv,ho=passes_at(passes,n,h0); sl=interp(slide,np.arange(n+1))[:,0] if slide else np.zeros(n+1)
    clip={'len':n,'hits':[h],'cancel':c,'keys':K(*rows),'jolt':jolt,'edge':edge,'air':air}
    for _ in(0,1):
        fr,st,info=solve(clip,GH,S0,'Hammer')
        gl=clip['gl']; clip['ovr']=lambda hand,res,B:np.array([hand[i]*(1-hv[i])+gl[i]*hv[i]+res[i]['Torso'][0]@ho[i]-B[i]*sl[i] for i in range(n+1)])
    for i,q in enumerate(fr): q['Hold']=(I3,np.r_[hv[i],ho[i],sl[i]])
    fr=armroll(fr,GH); st['A'],st['L']=fr[c]['Right Arm'][0],fr[c]['Left Arm'][0]
    if edge: fr=reroll(fr,GH['H'])
    if wh: fr=whip(fr,h,*wh)
    if edge or wh: fr=polish(fr,[h],c,top)
    fr=snap_hold(fr)
    if air_: fr=offfloor(leap(fr,**air_),skip=(air_['a'],air_['b']-6))
    if free: fr=free(fr)
    if two_: i0,i1,j0,j1,gl_=two_; fr=reach(fr,'Left',lambda i:fr[i]['Handle'][1]+fr[i]['Handle'][0][:,1]*gl_,lambda i:float(sm((i-i0)/(i1-i0))*(1-sm((i-j0)/(j1-j0)))))
    st.update(A=fr[c]['Right Arm'][0],L=fr[c]['Left Arm'][0],H=fr[c]['Handle'][0],arm=-fr[c]['Right Arm'][0][:,1],left=-fr[c]['Left Arm'][0][:,1],blade=fr[c]['Handle'][0][:,1],Hold=round(float(fr[c]['Hold'][1][0])),wheel=0)
    T,t=fr[c]['Torso']
    for k,p,x in(('sR','Right Arm',1.5),('sL','Left Arm',-1.5)): st[k]=T.T@(fr[c][p][1]+fr[c][p][0][:,1]*.5-t)-np.array([x,.5,0])
    for k in('sf','su','si','lsf'): st[k]=0
    ST[name]=st; STAB=old
    CL[name]={'fly':[0]*(n+1),'bspin':[0]*(n+1),'frames':[flat(x) for x in fr],'attrs':{'HitTime':h/60,'TrailOn':on/60,'TrailOff':off/60,'CancelTime':c/60,'LungeOn':on/60,'LungeOff':h/60,'LungeSpeed':lunge},'weapon':'Hammer'}
