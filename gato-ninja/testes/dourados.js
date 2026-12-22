// Procura, por força bruta de botões, um jeito de pegar cada peixe dourado e voltar vivo a um telhado.
const {chromium}=require('playwright'),path=require('path');
(async()=>{const b=await chromium.launch(),p=await b.newPage();await p.goto('file://'+path.resolve(__dirname,'../index.html'));
const out=await p.evaluate(()=>{GN.fast=1;const res=[],T=16,I=GN.inp;
 for(let l=0;l<3;l++)for(let k=0;k<3;k++){GN.start(l);const L=GN.s.L;L.dogs=[];L.D.chase&&(GN.s.G.pack=null);const chase=L.D.chase;L.D.chase=null;const f=L.fish.find(q=>q.gold&&q.k==k);let ok=null;
  const sup=[...L.solids,...L.ones];const starts=[];for(const s of sup)for(let x=Math.max(s.x+2,f.x-110);x<Math.min(s.x+s.w-12,f.x+110);x+=12)starts.push([x,s.y-15]);
  for(const b of L.bounce)if(Math.abs(b.x-f.x)<120)starts.push([b.x+14,b.y-60]);
  srch:for(const[x,y]of starts)for(const d of[0,1,-1])for(const a of[1,14])for(const db of[0,14,20,26,34]){
   const P=GN.s.P,G=GN.s.G;G.gold=0;G.deaths=0;if(!L.fish.includes(f))L.fish.push(f);f.got=0;for(const o of L.ones)if(o.k=='c'){o.c=0;o.y=o.y0}
   Object.assign(P,{x,y,vx:0,vy:0,hp:3,dead:0,inv:0,lock:0,on:null,floor:false,gnd:-99,prs:-99,air:1,boost:0});let got=0;
   for(let t=0;t<170;t++){I.l=+(!got&&d<0);I.r=+(!got&&d>0);if(got&&G.cp){const n=L.solids.filter(s=>s.h>50).sort((u,v)=>Math.abs(u.x+u.w/2-P.x)-u.w/2-Math.abs(v.x+v.w/2-P.x)+v.w/2)[0];I.l=+(P.x>n.x+n.w-14);I.r=+(P.x<n.x+4);if(L.bounce.some(b=>P.x>b.x-14&&P.x<b.x+44))I.l=1;if(P.floor&&(I.l||I.r)||P.air&&P.vy>150&&(I.l||I.r))I.jp=1}
    I.j=1;if(t==a||(db&&t==a+db))I.jp=1;GN.step();if(GN.s.P!==P||P.dead||P.hp<3)break;if(G.gold)got=1;if(got&&P.floor&&(P.on?P.on.k=='p':1)){ok=[(x/T).toFixed(1),d,a,db];break srch}}
   if(GN.s.P!==P){GN.s.L.dogs=[]}}
  L.D.chase=chase;res.push(`fase ${l+1} dourado ${k+1}: ${ok?'ok '+ok:'NAO ACHOU'}`)}return res});
console.log(out.join('\n'));await b.close();process.exitCode=out.some(s=>s.includes('NAO'))?1:0})();
