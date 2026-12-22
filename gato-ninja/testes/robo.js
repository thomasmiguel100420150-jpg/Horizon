// Robô que joga usando só os botões (inp), no mesmo passo fixo do jogo.
// Uso: node testes/robo.js   (precisa do playwright)
const {chromium}=require('playwright'),path=require('path');
const url='file://'+path.resolve(__dirname,'../index.html');
function play({l,style,max=150}){
  const T=16;GN.fast=1;GN.start(l);const I=GN.inp,log=[];let near=null,held=0,hp=3,late=0;const S=()=>GN.s;
  const go2=()=>{I.jp=1;I.j=1;held=22},press=()=>{if(style!='lento')go2();else if(!late)late=2+(Math.random()*8|0)}; // lento: 2 a 9 quadros de atraso
  for(let k=0;k<max*60;k++){
    const{P,G,L,mode}=S();if(mode=='end')return{ok:1,t:S().time.toFixed(1),deaths:G.deaths,fish:G.fish+'/'+G.total,matilha:near,gold:G.gold,log};
    if(P.hp<hp||(P.dead&&hp)){log.push((P.x/T).toFixed(0)+(P.dead?'†':''))}hp=P.dead?0:P.hp;
    if(late&&!--late)go2();if(G.pack&&!G.pack.gone&&!G.pack.wait)near=Math.min(near??999,P.x-G.pack.x|0);I.r=1;I.l=0;if(held>0){held--;if(!held)I.j=0}
    if(style=='parado')I.r=0;
    else if(style=='direita'){}
    else if(style=='pula'){if(P.floor&&k%30==0)press()}
    else if(G.boss){const b=G.boss,bx=b.x+22,d=bx-P.x-5,a=Math.abs(d),dir=Math.sign(d);I.r=I.l=0;const go=q=>{I.r=+(q>0);I.l=+(q<0)};
      const w=G.waves.find(w=>Math.abs(w.x-P.x)<34&&Math.sign(w.vx)==Math.sign(P.x-w.x));
      if(b.s=='st'||b.s=='eat'){if(a>6)go(d);if(P.floor&&a<48)press();else if(!P.floor&&P.air&&P.vy>0&&a>30)press()}
      else if(b.s=='run'){if(P.floor&&a<78)press();if(!P.floor)go(d)}
      else if(b.s=='air'){go(P.x<13*T?1:-1)}
      else{if(a<90)go(P.x<5*T?1:P.x>21*T?-1:-d);if(a<60&&P.floor)press()}
      if(w&&P.floor)press();
      if(style=='peixe'&&G.fish&&b.s=='i'&&a<170&&b.inv<=0&&!G.thrown.length){go(d);if(P.f==dir)I.f=1}}
    else{
      const sup=[...L.solids,...L.ones.filter(o=>!(o.c>.4))],fy=P.y+15;
      const under=x=>sup.some(s=>x>=s.x&&x<s.x+s.w&&s.y>=fy-3&&s.y<fy+70);
      const wall=L.solids.some(s=>s.x>P.x&&s.x<P.x+34&&s.y<fy-4&&s.y+s.h>P.y);
      const dog=L.dogs.find(d=>d.x>P.x-6&&d.x-P.x<(d.v<0?62:46)&&Math.abs(d.y-P.y)<26&&!/st|eat|lure/.test(d.s));
      const mv=L.ones.find(o=>o.k=='m'&&o.x0>P.x-60&&o.x0-P.x<130&&o!=P.on);
      if(P.floor){
        if(P.on&&P.on.k=='m'){const q=P.on;const land=L.solids.filter(s=>s.x>P.x).sort((a,b)=>a.x-b.x)[0];
          if(q.ax?land.x-(q.x+q.w)>50:q.y-land.y>50)I.r=+(P.x+5<q.x+q.w/2);else if(P.x>q.x+q.w-16)press()}
        else if(!under(P.x+16)){
          if(mv&&mv.x0>P.x&&((mv.ax&&mv.x-P.x>52)||(mv.ay&&mv.y<fy-40)))I.r=0;else press()}
        else if(wall||dog)press();
      }else if(P.vy>60&&P.air>0){let safe=0;const n=sup.filter(s=>s.x+s.w>P.x&&s.x<P.x+100);
        // só gasta o pulo duplo se a queda não termina num telhado
        let x=P.x+5,y=fy,vy=P.vy;for(let i=0;i<70&&!safe;i++){const y0=y;vy=Math.min(340,vy+21.6);y+=vy/60;x+=112/60;if(n.some(s=>x>s.x&&x<s.x+s.w&&y0<=s.y+3&&y>=s.y))safe=1;if(n.some(s=>s.h&&x+5>s.x&&x<s.x+s.w&&y>s.y+4))break}
        if(!safe&&mv&&P.x>mv.x+8&&P.x<mv.x+mv.w+30&&P.y<mv.y){I.r=0;I.l=+(P.x>mv.x+mv.w/2)}else if(!safe||(dog&&P.y>dog.y-20))press()}
    }
    GN.step()}
  const{P,G,li}=S();return{ok:0,x:(P.x/T).toFixed(0),deaths:G.deaths,boss:G.boss?.hp,log:log.slice(0,14)}
}
(async()=>{const b=await chromium.launch(),errs=[];
 const jobs=[[0,'bom'],[1,'bom'],[2,'bom'],[3,'bom'],[3,'peixe'],[0,'lento'],[1,'lento'],[2,'lento'],[3,'lento'],[0,'direita'],[2,'parado'],[0,'pula'],[1,'pula'],[2,'pula'],[3,'parado']];
 const out=await Promise.all(jobs.map(async([l,style])=>{const p=await(await b.newContext()).newPage();p.on('pageerror',e=>errs.push(e.message));await p.goto(url,{waitUntil:'load'});const r=await p.evaluate(play,{l,style});return`fase ${l+1} ${style}: ${JSON.stringify(r)}`}));
 console.log(out.join('\n'));console.log('erros:',errs);await b.close();
 process.exitCode=errs.length||out.slice(0,4).some(s=>!s.includes('"ok":1'))||/"matilha":null/.test(out[2])?1:0})();
