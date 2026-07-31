(() => {
'use strict';
const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
const lerp=(a,b,k)=>a+(b-a)*k;
const clamp=(v,a,b)=>v<a?a:v>b?b:v;
const smooth=x=>x*x*(3-2*x);
const easeIO=x=>x<.5?4*x*x*x:1-Math.pow(-2*x+2,3)/2;

/* ═══════════════════════════════════════════════════════════
   OPTIQUE
   LAMELLES = 9 gouverne toute la physique : une ouverture à
   nombre impair de lamelles donne 2N branches de diffraction
   (18), et les fantômes de flare comme les taches de bokéh
   prennent la forme d'un nonagone.
   ═══════════════════════════════════════════════════════════ */
const LAMELLES=9;
const STOPS=['16','11','8','5.6','4','2.8','2','1.4'];
const ANGLE_LUM=-2.30;

/* Trajet de la caméra sur toute la hauteur du document.
   metal : présence du mécanisme · lum : intensité
   defoc : défocalisation · temp : température (0 doré chaud → 1 pâle)
   Le trajet revient au centre à la fin : le diaphragme se referme. */
const TRAJET=[
  {s:0.00, x:.615, y:.325, r:.185, metal:1.00, lum:1.00, defoc:0.00, temp:.00},
  {s:0.18, x:.600, y:.305, r:.205, metal:1.00, lum:1.00, defoc:0.04, temp:.00},
  {s:0.30, x:.845, y:.135, r:.300, metal:0.46, lum:0.52, defoc:0.44, temp:.30},
  {s:0.44, x:1.07, y:.030, r:.450, metal:0.12, lum:0.30, defoc:0.78, temp:.55},
  {s:0.58, x:.030, y:.930, r:.540, metal:0.09, lum:0.32, defoc:0.90, temp:.30},
  {s:0.74, x:.500, y:1.16, r:.620, metal:0.05, lum:0.20, defoc:0.96, temp:.10},
  {s:0.88, x:.480, y:.600, r:.330, metal:0.55, lum:0.60, defoc:0.28, temp:.00},
  {s:1.00, x:.500, y:.455, r:.195, metal:1.00, lum:0.92, defoc:0.00, temp:.00},
];
function trajet(s){
  let a=TRAJET[0], b=TRAJET[TRAJET.length-1];
  for(let i=0;i<TRAJET.length-1;i++){
    if(s>=TRAJET[i].s && s<=TRAJET[i+1].s){ a=TRAJET[i]; b=TRAJET[i+1]; break; }
  }
  const sp=b.s-a.s, k=sp>0?smooth(clamp((s-a.s)/sp,0,1)):0;
  return {x:lerp(a.x,b.x,k), y:lerp(a.y,b.y,k), r:lerp(a.r,b.r,k),
          metal:lerp(a.metal,b.metal,k), lum:lerp(a.lum,b.lum,k),
          defoc:lerp(a.defoc,b.defoc,k), temp:lerp(a.temp,b.temp,k)};
}

/* fantômes de flare : reflets internes entre les lentilles, rangés
   sur l'axe source → centre du cadre. Les teintes froides viennent
   des traitements antireflet. */
const FANTOMES=[
  {k:-0.30,t:.030,c:[255,232,180],a:.085,creux:0},
  {k: 0.17,t:.015,c:[255,214,120],a:.115,creux:0},
  {k: 0.35,t:.052,c:[188,214,150],a:.048,creux:1},
  {k: 0.53,t:.023,c:[255,226,160],a:.095,creux:0},
  {k: 0.71,t:.082,c:[148,188,210],a:.034,creux:1},
  {k: 0.89,t:.036,c:[255,220,140],a:.078,creux:0},
  {k: 1.13,t:.126,c:[208,178,110],a:.030,creux:1},
  {k: 1.35,t:.043,c:[255,236,190],a:.064,creux:0},
  {k: 1.64,t:.068,c:[178,198,168],a:.030,creux:1},
];

const cv=document.getElementById('lumiere');
const ctx=cv.getContext('2d');
const mcv=document.createElement('canvas'), mctx=mcv.getContext('2d');
const bcv=document.createElement('canvas'), bctx=bcv.getContext('2d');
const BF=4;
let VW=0,VH=0,DIAG=0,PR=1,filterOK=true;

const MOTES=Array.from({length:72},(_,i)=>{
  const a=((i*2654435761)%1000)/1000, b=((i*40503)%997)/997, c=((i*97)%89)/89;
  return {a:a*6.2832, d:.14+b*.95, sp:.04+c*.14, ph:a*6.2832, s:.5+b*1.9, rot:a*6.2832};
});

function sizeCanvas(){
  PR=Math.min(devicePixelRatio||1,1.4);
  VW=innerWidth; VH=innerHeight; DIAG=Math.hypot(VW,VH);
  cv.width=Math.round(VW*PR); cv.height=Math.round(VH*PR);
  ctx.setTransform(PR,0,0,PR,0,0);
  mcv.width=Math.max(2,Math.round(VW*PR/2)); mcv.height=Math.max(2,Math.round(VH*PR/2));
  mctx.setTransform(PR/2,0,0,PR/2,0,0);
  bcv.width=Math.max(2,Math.round(VW*PR/BF)); bcv.height=Math.max(2,Math.round(VH*PR/BF));
  bctx.setTransform(PR/BF,0,0,PR/BF,0,0);
  try{ bctx.filter='blur(1px)'; filterOK=bctx.filter!=='none'; bctx.filter='none'; }
  catch(e){ filterOK=false; }
}

// la forme de l'ouverture : celle des fantômes et du bokéh
function nonagone(g,x,y,rad,rot,squashAng,squash){
  g.save(); g.translate(x,y);
  if(squash<1){ g.rotate(squashAng); g.scale(squash,1); g.rotate(-squashAng); }
  g.rotate(rot); g.beginPath();
  for(let i=0;i<LAMELLES;i++){
    const a=(i/LAMELLES)*6.2832-1.5708;
    const px=Math.cos(a)*rad, py=Math.sin(a)*rad;
    i?g.lineTo(px,py):g.moveTo(px,py);
  }
  g.closePath(); g.restore();
}

function drawMech(g,cx,cy,R,open,flow,rOpen){
  const Rb=R*1.30, d=rOpen+Rb, spin=-0.40+0.40*open;

  const barrel=g.createRadialGradient(cx-R*.35,cy-R*.42,R*.1,cx,cy,R*1.14);
  barrel.addColorStop(0,'#171204'); barrel.addColorStop(.62,'#0a0802'); barrel.addColorStop(1,'#030200');
  g.beginPath(); g.arc(cx,cy,R*1.115,0,6.2832); g.fillStyle=barrel; g.fill();

  const ring=g.createLinearGradient(
    cx+Math.cos(ANGLE_LUM)*R*1.1, cy+Math.sin(ANGLE_LUM)*R*1.1,
    cx-Math.cos(ANGLE_LUM)*R*1.1, cy-Math.sin(ANGLE_LUM)*R*1.1);
  ring.addColorStop(0,'#6f5810'); ring.addColorStop(.34,'#382d08');
  ring.addColorStop(.72,'#171303'); ring.addColorStop(1,'#201a04');
  g.beginPath(); g.arc(cx,cy,R*1.108,0,6.2832); g.arc(cx,cy,R*1.012,0,6.2832,true);
  g.fillStyle=ring; g.fill();

  const act=Math.round(open*(STOPS.length-1));
  for(let i=0;i<STOPS.length;i++){
    const a=-Math.PI/2+(i/STOPS.length)*6.2832, on=i===act;
    g.beginPath();
    g.moveTo(cx+Math.cos(a)*R*1.128, cy+Math.sin(a)*R*1.128);
    g.lineTo(cx+Math.cos(a)*R*(on?1.196:1.163), cy+Math.sin(a)*R*(on?1.196:1.163));
    g.strokeStyle=on?'rgba(245,215,106,.9)':'rgba(138,111,20,.3)';
    g.lineWidth=on?1.7:1; g.stroke();
  }

  g.save();
  g.beginPath(); g.arc(cx,cy,R*1.012,0,6.2832); g.clip();

  const gR=Math.max(rOpen*3,R*.18);
  const g0=g.createRadialGradient(cx,cy,0,cx,cy,gR);
  g0.addColorStop(0,`rgba(255,244,212,${.92*open*flow})`);
  g0.addColorStop(.26,`rgba(245,215,106,${.58*open*flow})`);
  g0.addColorStop(.58,`rgba(217,174,0,${.18*open*flow})`);
  g0.addColorStop(1,'rgba(217,174,0,0)');
  g.beginPath(); g.arc(cx,cy,gR,0,6.2832); g.fillStyle=g0; g.fill();

  const fringe=Math.max(.6,R*.0035);
  for(let i=0;i<LAMELLES;i++){
    const th=(i/LAMELLES)*6.2832+spin;
    const bx=cx+Math.cos(th)*d, by=cy+Math.sin(th)*d;
    const lit=0.28+0.72*Math.max(0,Math.cos(th-ANGLE_LUM)*.5+.5);

    // tôle noircie : une lamelle de diaphragme réfléchit très peu
    const gl=g.createLinearGradient(
      bx-Math.cos(ANGLE_LUM)*Rb, by-Math.sin(ANGLE_LUM)*Rb,
      bx+Math.cos(ANGLE_LUM)*Rb, by+Math.sin(ANGLE_LUM)*Rb);
    const hi=Math.round(lerp(16,74,lit)), mi=Math.round(lerp(8,32,lit));
    gl.addColorStop(0,`rgb(${hi},${Math.round(hi*.82)},${Math.round(hi*.22)})`);
    gl.addColorStop(.44,`rgb(${mi},${Math.round(mi*.80)},${Math.round(mi*.18)})`);
    gl.addColorStop(1,'rgb(4,3,0)');
    g.beginPath(); g.arc(bx,by,Rb,0,6.2832); g.fillStyle=gl; g.fill();

    g.beginPath(); g.arc(bx,by,Rb,0,6.2832);
    g.strokeStyle='rgba(0,0,0,.62)'; g.lineWidth=Math.max(2,R*.05); g.stroke();

    g.save(); g.globalCompositeOperation='lighter';
    g.beginPath(); g.arc(bx,by,Rb,0,6.2832);
    g.strokeStyle=`rgba(245,215,106,${.06+.10*lit*open})`;
    g.lineWidth=Math.max(1.5,R*.026); g.stroke();
    // aberration chromatique : bord froid d'un côté, chaud de l'autre
    g.beginPath(); g.arc(bx,by,Rb+fringe,0,6.2832);
    g.strokeStyle=`rgba(120,150,255,${.07+.10*lit})`;
    g.lineWidth=Math.max(.5,R*.0022); g.stroke();
    g.beginPath(); g.arc(bx,by,Rb-fringe,0,6.2832);
    g.strokeStyle=`rgba(255,168,72,${.08+.12*lit})`;
    g.lineWidth=Math.max(.5,R*.0022); g.stroke();
    g.restore();

    g.beginPath(); g.arc(bx,by,Rb,0,6.2832);
    const ge=g.createLinearGradient(
      bx-Math.cos(ANGLE_LUM)*Rb, by-Math.sin(ANGLE_LUM)*Rb,
      bx+Math.cos(ANGLE_LUM)*Rb, by+Math.sin(ANGLE_LUM)*Rb);
    ge.addColorStop(0,`rgba(248,222,140,${.28+.56*lit})`);
    ge.addColorStop(.5,`rgba(138,111,20,${.14+.28*lit})`);
    ge.addColorStop(1,'rgba(61,49,0,.09)');
    g.strokeStyle=ge; g.lineWidth=Math.max(.7,R*.0068); g.stroke();
  }

  const seat=g.createRadialGradient(cx,cy,R*.80,cx,cy,R*1.02);
  seat.addColorStop(0,'rgba(0,0,0,0)'); seat.addColorStop(1,'rgba(0,0,0,.88)');
  g.beginPath(); g.arc(cx,cy,R*1.012,0,6.2832); g.fillStyle=seat; g.fill();

  g.save(); g.globalCompositeOperation='lighter';
  const sp=Math.max(rOpen*2.1,R*.14);
  const g1=g.createRadialGradient(cx,cy,0,cx,cy,sp);
  g1.addColorStop(0,`rgba(255,248,224,${.78*open*flow})`);
  g1.addColorStop(.42,`rgba(245,215,106,${.24*open*flow})`);
  g1.addColorStop(1,'rgba(217,174,0,0)');
  g.beginPath(); g.arc(cx,cy,sp,0,6.2832); g.fillStyle=g1; g.fill();
  g.restore();
  g.restore();
}

function draw(open,tr,t,expo){
  const cx=tr.x*VW, cy=tr.y*VH;
  const R=tr.r*Math.min(VW,VH);
  const rOpen=R*(0.018+0.615*open);
  const L=tr.lum*(1-expo*0.88);            // la lumière s'efface pendant le flash
  const D=tr.defoc;
  const flow=0.88+0.12*Math.sin(t*1.1);
  // température : la couleur du faisceau varie selon la section
  const cW=Math.round(lerp(215,238,tr.temp)), cG=Math.round(lerp(174,214,tr.temp));

  ctx.clearRect(0,0,VW,VH);
  bctx.clearRect(0,0,VW,VH);

  if(tr.metal>0.05 && L>0.02){
    if(D<0.12 || !filterOK){
      ctx.save(); ctx.globalAlpha=tr.metal*(1-expo);
      drawMech(ctx,cx,cy,R,open,flow,rOpen);
      ctx.restore();
    }else{
      mctx.clearRect(0,0,VW,VH);
      drawMech(mctx,cx,cy,R,open,flow,rOpen);
      ctx.save();
      ctx.globalAlpha=tr.metal*(1-expo);
      ctx.filter=`blur(${Math.min(24,D*Math.min(VW,VH)*0.05)}px)`;
      ctx.drawImage(mcv,0,0,VW,VH);
      ctx.restore();
    }
  }

  /* ── couche diffuse ────────────────────────────────────── */
  const bl=bctx;
  bl.globalCompositeOperation='lighter';
  for(let i=0;i<20;i++){
    const a=i*2.39996+t*0.030;
    const sw=.72+.28*Math.sin(t*.85+i*1.7);
    const len=DIAG*(0.40+0.70*open)*sw;
    const wid=R*(.032+.058*open)*(0.55+0.9*((i%3)/2));
    const x1=cx+Math.cos(a)*rOpen*.35, y1=cy+Math.sin(a)*rOpen*.35;
    const x2=cx+Math.cos(a)*len,       y2=cy+Math.sin(a)*len;
    const rg=bl.createLinearGradient(x1,y1,x2,y2);
    rg.addColorStop(0,`rgba(245,${cW},${cG*0.5|0},${.28*open*sw*L})`);
    rg.addColorStop(.38,`rgba(217,${cG},0,${.10*open*sw*L})`);
    rg.addColorStop(1,'rgba(217,174,0,0)');
    bl.beginPath();
    bl.moveTo(x1-Math.sin(a)*wid*.3, y1+Math.cos(a)*wid*.3);
    bl.lineTo(x1+Math.sin(a)*wid*.3, y1-Math.cos(a)*wid*.3);
    bl.lineTo(x2+Math.sin(a)*wid,    y2-Math.cos(a)*wid);
    bl.lineTo(x2-Math.sin(a)*wid,    y2+Math.cos(a)*wid);
    bl.closePath(); bl.fillStyle=rg; bl.fill();
  }

  const bR=R*(.55+.9*open);
  const bg=bl.createRadialGradient(cx,cy,0,cx,cy,bR);
  bg.addColorStop(0,`rgba(255,246,216,${.66*open*flow*L})`);
  bg.addColorStop(.34,`rgba(245,${cW},${Math.round(106+60*tr.temp)},${.24*open*flow*L})`);
  bg.addColorStop(1,'rgba(217,174,0,0)');
  bl.beginPath(); bl.arc(cx,cy,bR,0,6.2832); bl.fillStyle=bg; bl.fill();

  // halation : le rougeoiement que l'émulsion laisse autour des hautes lumières
  const hR=bR*1.85;
  const hg=bl.createRadialGradient(cx,cy,bR*.5,cx,cy,hR);
  hg.addColorStop(0,`rgba(255,120,40,${.085*open*L})`);
  hg.addColorStop(.55,`rgba(190,70,20,${.035*open*L})`);
  hg.addColorStop(1,'rgba(150,50,10,0)');
  bl.beginPath(); bl.arc(cx,cy,hR,0,6.2832); bl.fillStyle=hg; bl.fill();

  // voile : la lumière parasite inonde le cadre et mange le contraste
  const vg=bl.createRadialGradient(cx,cy,0,cx,cy,DIAG*.9);
  vg.addColorStop(0,`rgba(217,174,0,${.055*open*L})`);
  vg.addColorStop(.45,`rgba(180,140,40,${.020*open*L})`);
  vg.addColorStop(1,'rgba(120,90,20,0)');
  bl.beginPath(); bl.arc(cx,cy,DIAG*.9,0,6.2832); bl.fillStyle=vg; bl.fill();

  bl.globalCompositeOperation='source-over';
  ctx.save();
  ctx.globalCompositeOperation='lighter';
  if(filterOK) ctx.filter=`blur(${Math.max(4,Math.min(VW,VH)*0.014)}px)`;
  ctx.drawImage(bcv,0,0,VW,VH);
  ctx.restore();

  /* ── artefacts nets ────────────────────────────────────── */
  ctx.save();
  ctx.globalCompositeOperation='lighter';

  /* étoile de diffraction : 18 branches parce que 9 lamelles.
     Elle n'existe que diaphragme fermé — plus l'ouverture est
     petite, plus la lumière diffracte sur les arêtes. C'est ce
     qui fait le bookend : elle revient quand l'iris se referme. */
  const star=Math.pow(1-open,1.4)*clamp(open*6,0,1)*L;
  if(star>0.02){
    const spikes=LAMELLES*2;
    for(let i=0;i<spikes;i++){
      const a=(i/spikes)*6.2832+0.18;
      const long=i%2===0;
      const len=DIAG*(long?.155:.085)*star;
      const wid=Math.max(.7,R*(long?.020:.013));
      const sg=ctx.createLinearGradient(cx,cy,cx+Math.cos(a)*len,cy+Math.sin(a)*len);
      sg.addColorStop(0,`rgba(255,250,232,${.55*star})`);
      sg.addColorStop(.22,`rgba(248,220,150,${.20*star})`);
      sg.addColorStop(1,'rgba(217,174,0,0)');
      ctx.beginPath();
      ctx.moveTo(cx-Math.sin(a)*wid, cy+Math.cos(a)*wid);
      ctx.lineTo(cx+Math.sin(a)*wid, cy-Math.cos(a)*wid);
      ctx.lineTo(cx+Math.cos(a)*len, cy+Math.sin(a)*len);
      ctx.closePath(); ctx.fillStyle=sg; ctx.fill();
    }
  }

  const fx=VW/2, fy=VH/2;
  const dl=Math.hypot(cx-fx,cy-fy)/(DIAG/2);
  const dedans=clamp(1.30-dl*0.72,0,1);
  const fInt=open*L*dedans;
  if(fInt>0.03){
    for(const F of FANTOMES){
      const gx=fx+(fx-cx)*F.k, gy=fy+(fy-cy)*F.k;
      const rad=DIAG*F.t*(0.85+0.3*open);
      if(gx<-rad*2||gx>VW+rad*2||gy<-rad*2||gy>VH+rad*2) continue;
      const al=F.a*fInt;
      nonagone(ctx,gx,gy,rad,F.k*1.7+t*0.02,0,1);
      if(F.creux){
        ctx.strokeStyle=`rgba(${F.c[0]},${F.c[1]},${F.c[2]},${al*1.5})`;
        ctx.lineWidth=Math.max(1,rad*.10); ctx.stroke();
        ctx.fillStyle=`rgba(${F.c[0]},${F.c[1]},${F.c[2]},${al*.30})`; ctx.fill();
      }else{
        ctx.fillStyle=`rgba(${F.c[0]},${F.c[1]},${F.c[2]},${al})`; ctx.fill();
        ctx.strokeStyle=`rgba(${F.c[0]},${F.c[1]},${F.c[2]},${al*.9})`;
        ctx.lineWidth=Math.max(.8,rad*.06); ctx.stroke();
      }
    }
  }

  // trait anamorphique : signature d'un objectif de cinéma
  const anam=open*L*dedans;
  if(anam>0.04){
    const ag=ctx.createLinearGradient(cx-DIAG*.5,cy,cx+DIAG*.5,cy);
    ag.addColorStop(0,'rgba(150,190,255,0)');
    ag.addColorStop(.34,`rgba(180,205,255,${.030*anam})`);
    ag.addColorStop(.5,`rgba(230,240,255,${.085*anam})`);
    ag.addColorStop(.66,`rgba(180,205,255,${.030*anam})`);
    ag.addColorStop(1,'rgba(150,190,255,0)');
    const ah=Math.max(1.4,R*.014);
    ctx.fillStyle=ag; ctx.fillRect(cx-DIAG*.5,cy-ah,DIAG,ah*2);
  }

  /* bokéh : une haute lumière hors du plan de netteté prend la
     forme de l'ouverture, avec un anneau plus clair (aberration
     sphérique) et un écrasement en œil-de-chat près des bords
     (vignettage mécanique) */
  for(const m of MOTES){
    const a=m.a+t*m.sp*.15;
    const rr=R*(1.1+.7*open)*m.d+Math.sin(t*m.sp+m.ph)*R*.06;
    const x=cx+Math.cos(a)*rr, y=cy+Math.sin(a)*rr;
    const rad=m.s*(1+D*7);
    if(x<-rad*2||x>VW+rad*2||y<-rad*2||y>VH+rad*2) continue;
    const near=clamp(1-(rr/(R*1.8)),0,1);
    const al=.34*open*near*L;
    if(al<0.012) continue;
    if(rad<2.2){
      ctx.beginPath(); ctx.arc(x,y,rad,0,6.2832);
      ctx.fillStyle=`rgba(255,242,206,${al})`; ctx.fill();
    }else{
      const ex=x-VW/2, ey=y-VH/2;
      const off=clamp(Math.hypot(ex,ey)/(DIAG/2),0,1);
      nonagone(ctx,x,y,rad,m.rot+t*.05,Math.atan2(ey,ex),1-0.46*off);
      ctx.fillStyle=`rgba(255,240,200,${al*.42})`; ctx.fill();
      ctx.strokeStyle=`rgba(255,248,224,${al*.95})`;
      ctx.lineWidth=Math.max(.6,rad*.17); ctx.stroke();
    }
  }
  ctx.restore();
}

/* ══════════════════════════════════════════════════════════
   PILOTAGE
   ══════════════════════════════════════════════════════════ */
const pin=document.getElementById('pin');
const expoSec=document.getElementById('expo');
const expoBloc=document.getElementById('expoBloc');
const fin=document.getElementById('fin');
const stopVal=document.getElementById('stopVal');
const lines=Array.from(document.querySelectorAll('.claim__l'));
const perfFill=document.getElementById('perfFill');
const root=document.documentElement;

const DIM=[43,35,0], BRIGHT=[237,228,207], ENCRE=[18,16,10];
function lightLine(el,k){
  const c=DIM.map((v,i)=>Math.round(lerp(v,BRIGHT[i],k)));
  el.style.color=`rgb(${c[0]},${c[1]},${c[2]})`;
  el.style.transform=`translateY(${(1-k)*14}px)`;
}

let pinP=0, globP=0, expoP=0, finP=0, introStart=null;

function readScroll(){
  const span=pin.offsetHeight-innerHeight;
  pinP=span>0?clamp(-pin.getBoundingClientRect().top/span,0,1):1;

  const total=root.scrollHeight-innerHeight;
  globP=total>0?clamp(scrollY/total,0,1):0;

  const es=expoSec.offsetHeight-innerHeight;
  expoP=es>0?clamp(-expoSec.getBoundingClientRect().top/es,0,1):0;

  const fs=fin.offsetHeight-innerHeight;
  finP=fs>0?clamp(-fin.getBoundingClientRect().top/fs,0,1):0;

  if(perfFill) perfFill.setAttribute('y',String(-40+(scrollY*0.5)%34));
  parallaxe();
}

/* parallaxe très légère : les plaques suivent le défilement à une
   vitesse un peu différente du texte. Amplitude volontairement
   faible — au-delà, ça devient un gadget. */
const parEls=[];
function collectPar(){
  parEls.length=0;
  document.querySelectorAll('[data-plaque]').forEach(el=>parEls.push({el,k:-0.055}));
  document.querySelectorAll('.panneau__mot').forEach(el=>parEls.push({el,k:0.028}));
}
function parallaxe(){
  if(reduce) return;
  const mid=innerHeight/2;
  for(const p of parEls){
    const r=p.el.getBoundingClientRect();
    if(r.bottom<-200||r.top>innerHeight+200) continue;
    const off=(r.top+r.height/2-mid)*p.k;
    p.el.style.transform=`translate3d(0,${clamp(off,-30,30).toFixed(1)}px,0)`;
  }
}

/* palier de surexposition : montée franche, plateau lisible, retour */
function palier(p){
  if(p<0.24) return smooth(p/0.24);
  if(p<0.76) return 1;
  return 1-smooth((p-0.76)/0.24);
}

function tick(ms){
  const t=ms/1000;
  if(introStart===null) introStart=ms;
  const intro=clamp((ms-introStart)/1750,0,1);

  const expo=palier(expoP);
  // l'iris s'ouvre au premier acte puis se referme au dernier
  const ouvre=Math.max(easeIO(intro)*0.16, easeIO(clamp((pinP-0.05)/0.66,0,1)));
  const ferme=easeIO(clamp((finP-0.16)/0.72,0,1));
  const open=Math.max(0.012, ouvre*(1-ferme));

  const tr=trajet(globP);
  draw(open,tr,t,expo);

  stopVal.textContent='f/'+STOPS[Math.round(open*(STOPS.length-1))];
  root.style.setProperty('--lx',(tr.x*100).toFixed(1)+'%');
  root.style.setProperty('--ly',(tr.y*100).toFixed(1)+'%');
  root.style.setProperty('--lum',((0.18+0.82*open)*tr.lum*(1-expo*0.9)).toFixed(3));
  root.style.setProperty('--expo',expo.toFixed(3));

  // l'encre du bloc citation apparaît avec le blanc
  const ec=BRIGHT.map((v,i)=>Math.round(lerp(v,ENCRE[i],expo)));
  expoBloc.style.color=`rgb(${ec[0]},${ec[1]},${ec[2]})`;
  expoBloc.style.opacity=(0.10+0.90*expo).toFixed(3);
  expoBloc.style.transform=`translateY(${(1-expo)*22}px)`;

  const base=Math.max(easeIO(intro)*0.28, ouvre*1.06);
  lines.forEach((el,i)=>lightLine(el,clamp((base-i*0.155)/0.40,0,1)));

  requestAnimationFrame(tick);
}

function boot(){
  sizeCanvas(); collectPar();
  if(reduce){
    draw(0.80,{x:.62,y:.32,r:.20,metal:1,lum:1,defoc:0,temp:0},0,0);
    stopVal.textContent='f/2';
    root.style.setProperty('--lum','1');
    lines.forEach(el=>lightLine(el,1));
    expoBloc.style.color='rgb(18,16,10)';
    root.style.setProperty('--expo','1');
    return;
  }
  readScroll(); requestAnimationFrame(tick);
}
addEventListener('scroll',readScroll,{passive:true});
addEventListener('resize',()=>{ sizeCanvas(); collectPar(); readScroll(); });

/* ── révélations : mise au point sur les plaques, lumière sur le texte ── */
if(!reduce && 'IntersectionObserver' in window){
  const io=new IntersectionObserver(es=>{
    es.forEach(e=>{
      if(!e.isIntersecting) return;
      e.target.classList.add('is-lit');
      e.target.querySelectorAll('[data-plaque]').forEach(p=>p.classList.add('is-lit'));
      io.unobserve(e.target);
    });
  },{threshold:.2,rootMargin:'0px 0px -8% 0px'});
  document.querySelectorAll('[data-panneau]').forEach(el=>io.observe(el));
}else{
  document.querySelectorAll('[data-panneau]').forEach(el=>el.classList.add('is-lit'));
  document.querySelectorAll('[data-plaque]').forEach(el=>el.classList.add('is-lit'));
}

/* ── carrousels : fondu par mise au point, boutons, points, glissé ── */
document.querySelectorAll('[data-carrousel]').forEach(box=>{
  const vues=Array.from(box.querySelectorAll('.vue'));
  if(vues.length<2) return;
  const pts=box.querySelector('[data-points]');
  const cpt=box.querySelector('[data-compte]');
  const tot=box.querySelector('[data-total]');
  let i=vues.indexOf(box.querySelector('.vue.est-active'));
  if(i<0) i=0;

  if(tot) tot.textContent=String(vues.length).padStart(2,'0');

  const boutons=vues.map((_,n)=>{
    const b=document.createElement('button');
    b.className='point'; b.type='button';
    b.setAttribute('role','tab');
    b.setAttribute('aria-label','Vue '+(n+1));
    b.addEventListener('click',()=>go(n));
    pts && pts.appendChild(b);
    return b;
  });

  function go(n){
    i=(n+vues.length)%vues.length;
    vues.forEach((v,k)=>v.classList.toggle('est-active',k===i));
    boutons.forEach((b,k)=>b.setAttribute('aria-current',k===i?'true':'false'));
    if(cpt) cpt.textContent=String(i+1).padStart(2,'0');
  }
  go(i);

  const prec=box.querySelector('[data-prec]'), suiv=box.querySelector('[data-suiv]');
  prec && prec.addEventListener('click',()=>go(i-1));
  suiv && suiv.addEventListener('click',()=>go(i+1));

  // glissé au doigt
  let x0=null;
  const cadre=box.querySelector('.plaque__cadre');
  cadre.addEventListener('pointerdown',e=>{ x0=e.clientX; });
  cadre.addEventListener('pointerup',e=>{
    if(x0===null) return;
    const d=e.clientX-x0; x0=null;
    if(Math.abs(d)>44) go(i+(d<0?1:-1));
  });
  cadre.addEventListener('pointercancel',()=>{ x0=null; });
});

/* ── boutons aimantés : la pilule se déplace vers le curseur ── */
document.querySelectorAll('[data-aimant]').forEach(b=>{
  if(reduce) return;
  b.addEventListener('pointermove',e=>{
    const r=b.getBoundingClientRect();
    const dx=e.clientX-(r.left+r.width/2), dy=e.clientY-(r.top+r.height/2);
    b.style.setProperty('--px',((e.clientX-r.left)/r.width*100).toFixed(1)+'%');
    b.style.setProperty('--py',((e.clientY-r.top)/r.height*100).toFixed(1)+'%');
    b.style.transform=`translate(${(dx*0.16).toFixed(1)}px,${(dy*0.22).toFixed(1)}px)`;
  });
  b.addEventListener('pointerleave',()=>{ b.style.transform='translate(0,0)'; });
});

if(document.fonts && document.fonts.ready) document.fonts.ready.then(boot); else boot();
})();