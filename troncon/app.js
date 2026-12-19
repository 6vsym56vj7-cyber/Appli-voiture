// Tronçon La Rochelle — application logic
{
const $=i=>document.getElementById(i);
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const CATS=[
 {id:"citadine",n:"Citadine",c:"#ff5a4f"},{id:"berline",n:"Berline",c:"#2e6bff"},{id:"suv",n:"SUV",c:"#00a88a"},{id:"sportive",n:"Sportive",c:"#e8175d"},
 {id:"electrique",n:"Électrique",c:"#0aa5e0"},{id:"moto",n:"Moto",c:"#ff8a00"},{id:"utilitaire",n:"Utilitaire",c:"#7a4dff"},{id:"pl",n:"Poids lourd",c:"#d99a00"}];
const ALLC={id:"all",n:"Toutes",c:"#2a4bff"};
const cat=id=>CATS.find(x=>x.id===id)||ALLC;
const PTS=[10,8,6,5,4,3,2,1];
const HEART='<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 21s-7.5-4.6-9.6-9.2C.9 8.4 3 4.5 6.6 4.5c2.1 0 3.6 1.2 4.4 2.6.8-1.4 2.3-2.6 4.4-2.6 3.6 0 5.7 3.9 4.2 7.3C19.5 16.4 12 21 12 21z"/></svg>';
const I={
 carte:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2z"/><path d="M9 4v14M15 6v14"/></svg>',
 parcours:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="5" cy="18" r="2.5"/><circle cx="19" cy="6" r="2.5"/><path d="M7.5 18H15a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h7.5"/></svg>',
 classements:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M3 21V13h5v8M10 21V8h5v13M17 21v-6h4v6M2 21h20"/></svg>',
 fil:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M3 12h4l3-8 4 16 3-8h4"/></svg>',
 amis:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="9" cy="8" r="4"/><path d="M2 21c0-4 3-6 7-6s7 2 7 6"/><path d="M19 8v6M16 11h6"/></svg>',
 profil:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-6 8-6s8 2 8 6"/></svg>'};
const VIEWS=[["carte","Carte"],["parcours","Parcours"],["classements","Classements"],["fil","Fil"],["amis","Amis"],["profil","Profil"]];

let M=null,T=[],TB={},RB={};
let st={view:"carte",mode:"explore",cat:"all",seg:null,route:null,fcat:"citadine",scope:"all",feed:"all",sub:"troncons",rsort:"pop",rq:"",showRoute:null};
let plan={wp:[],legs:[]};let gps=null;
let shared={},social={},routesDb={},me=null,db=null,user=null,names={},hits=[],online=false,statusTxt="Connexion…";

// ---------- helpers
const fmt=t=>{t=Math.round(t);const h=Math.floor(t/3600),m=Math.floor(t%3600/60),s=t%60;return (h?h+":"+String(m).padStart(2,"0"):m)+":"+String(s).padStart(2,"0")};
const kmhv=(m,t)=>t>0?m/1000/(t/3600):0;
const n1=v=>v.toFixed(1).replace(".",",");
const kmh=(s,t)=>n1(kmhv(s.m,t));
const kmt=m=>(m/1000).toFixed(m<10000?2:1).replace(".",",");
const km=s=>kmt(s.m);
const legal=(s,c)=>c==="pl"?s.t8:s.tl;
const limTxt=s=>s.lims.length>1?s.lims[0]+"–"+s.lims[s.lims.length-1]:String(s.lims[0]||s.lim);
const maxLim=(s,c)=>c==="pl"?Math.min(s.lim,80):s.lim;
const SEG=id=>TB[id]||RB[id];
const today=()=>{const d=new Date();return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0")};
const ago=ts=>{const d=Math.floor((Date.now()-ts)/864e5);return d<=0?"aujourd’hui":d===1?"hier":"il y a "+d+" jours"};
const HUES=["#ff5a4f","#2e6bff","#00a88a","#e8175d","#0aa5e0","#ff8a00","#7a4dff","#d99a00","#1d9e5c","#c2410c"];
const hue=id=>{let h=0;for(const ch of String(id))h=(h*31+ch.charCodeAt(0))|0;return HUES[Math.abs(h)%HUES.length]};
const nameOf=id=>id===me?(names[id]&&names[id]!=="Conducteur"?names[id]:"Moi"):(DEMO[id]?.name||names[id]||"Conducteur");
const ini=id=>nameOf(id).split(/[\s.]+/).filter(Boolean).slice(0,2).map(w=>w[0]).join("").toUpperCase();
const av=(id,cl="")=>`<span class="av ${cl}" style="background:${hue(id)}">${esc(ini(id))}</span>`;
let seed=11;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;

// ---------- road graph (real streets, one-ways respected)
let G=null;
function buildGraph(){
 const n=M.nodes,adj=Array.from({length:n},()=>[]),edges=[],NX=new Float64Array(n),NY=new Float64Array(n);
 M.roads.forEach(([c,p,lim,ow,a,b])=>{
  NX[a]=p[0];NY[a]=p[1];NX[b]=p[p.length-2];NY[b]=p[p.length-1];
  if(c===5||ow===9)return;
  let len=0;for(let i=2;i<p.length;i+=2)len+=Math.hypot(p[i]-p[i-2],p[i+1]-p[i-1]);
  const e=edges.length;edges.push({p,lim,len,a,b});
  if(ow!==-1)adj[a].push([e,b,1]);
  if(ow!==1)adj[b].push([e,a,0]);
 });
 // grid of routable nodes for snapping
 const cell=120,grid=new Map();
 for(let i=0;i<n;i++){if(!adj[i].length)continue;const k=Math.floor(NX[i]/cell)+","+Math.floor(NY[i]/cell);(grid.get(k)||grid.set(k,[]).get(k)).push(i)}
 // grid of road vertices for speed-limit lookup
 const lgrid=new Map(),lc=60;
 M.roads.forEach(([c,p,lim])=>{for(let i=0;i<p.length;i+=2){const k=Math.floor(p[i]/lc)+","+Math.floor(p[i+1]/lc);(lgrid.get(k)||lgrid.set(k,[]).get(k)).push(p[i],p[i+1],lim)}});
 G={adj,edges,NX,NY,grid,cell,lgrid,lc};
}
function snap(x,y){
 const {grid,cell,NX,NY}=G;let best=-1,bd=1e9;const cx=Math.floor(x/cell),cy=Math.floor(y/cell);
 for(let r=1;r<=4&&best<0;r++)for(let i=-r;i<=r;i++)for(let j=-r;j<=r;j++){const L=grid.get((cx+i)+","+(cy+j));if(!L)continue;for(const k of L){const d=Math.hypot(NX[k]-x,NY[k]-y);if(d<bd){bd=d;best=k}}}
 return best;
}
function limAt(x,y){
 const {lgrid,lc}=G;const cx=Math.floor(x/lc),cy=Math.floor(y/lc);let bd=45,v=null;
 for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){const L=lgrid.get((cx+i)+","+(cy+j));if(!L)continue;for(let k=0;k<L.length;k+=3){const d=Math.hypot(L[k]-x,L[k+1]-y);if(d<bd){bd=d;v=L[k+2]}}}
 return v;
}
// Dijkstra on legal travel time
function route(a,b){
 if(a===b)return {p:[G.NX[a],G.NY[a]],len:0,t:0,t8:0,byLim:{},edges:0};
 const n=G.NX.length,dist=new Float64Array(n).fill(Infinity),prev=new Int32Array(n).fill(-1),pe=new Int32Array(n).fill(-1),pf=new Int8Array(n);
 const h=[];const push=(d,v)=>{h.push([d,v]);let i=h.length-1;while(i){const p=(i-1)>>1;if(h[p][0]<=h[i][0])break;[h[p],h[i]]=[h[i],h[p]];i=p}};
 const pop=()=>{const top=h[0],last=h.pop();if(h.length){h[0]=last;let i=0;for(;;){const l=2*i+1,r=l+1;let m=i;if(l<h.length&&h[l][0]<h[m][0])m=l;if(r<h.length&&h[r][0]<h[m][0])m=r;if(m===i)break;[h[m],h[i]]=[h[i],h[m]];i=m}}return top};
 dist[a]=0;push(0,a);
 while(h.length){const [d,v]=pop();if(d>dist[v])continue;if(v===b)break;
  for(const [e,w,f] of G.adj[v]){const E=G.edges[e],nd=d+E.len/E.lim;if(nd<dist[w]){dist[w]=nd;prev[w]=v;pe[w]=e;pf[w]=f;push(nd,w)}}}
 if(!isFinite(dist[b]))return null;
 const seq=[];for(let v=b;v!==a;v=prev[v])seq.push([pe[v],pf[v]]);seq.reverse();
 const p=[];let len=0,t=0,t8=0;const byLim={};
 for(const [e,f] of seq){const E=G.edges[e];const q=E.p;const pts=[];for(let i=0;i<q.length;i+=2)pts.push([q[i],q[i+1]]);if(!f)pts.reverse();
  for(const [i,pt] of pts.entries()){if(i===0&&p.length)continue;p.push(pt[0],pt[1])}
  len+=E.len;t+=E.len/1000/E.lim*3600;t8+=E.len/1000/Math.min(E.lim,80)*3600;byLim[E.lim]=(byLim[E.lim]||0)+E.len}
 return {p,len,t,t8,byLim,edges:seq.length};
}
function summarize(p,len,t,t8,byLim){
 const ks=Object.keys(byLim).map(Number).sort((a,b)=>a-b);const tot=ks.reduce((s,k)=>s+byLim[k],0)||1;
 const lims=ks.filter(k=>byLim[k]>=.08*tot);const lim=ks.reduce((a,k)=>byLim[k]>(byLim[a]||0)?k:a,ks[0]||50);
 return {p,m:Math.round(len),tl:Math.round(t*10)/10,t8:Math.round(t8*10)/10,lims:lims.length?lims:[lim],lim,byLim};
}
// which tronçons a path covers
function covered(p){
 const cell=40,g=new Set();
 for(let i=0;i<p.length-2;i+=2){const d=Math.hypot(p[i+2]-p[i],p[i+3]-p[i+1]),n=Math.max(1,Math.ceil(d/15));for(let k=0;k<=n;k++){const x=p[i]+(p[i+2]-p[i])*k/n,y=p[i+1]+(p[i+3]-p[i+1])*k/n;g.add(Math.floor(x/cell)+","+Math.floor(y/cell))}}
 const near=(x,y)=>{const cx=Math.floor(x/cell),cy=Math.floor(y/cell);for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)if(g.has((cx+i)+","+(cy+j)))return true;return false};
 return T.filter(s=>{let ok=0,n=0;for(let i=0;i<s.p.length;i+=2){n++;if(near(s.p[i],s.p[i+1]))ok++}return ok/n>.8});
}

// ---------- demo content (fictional)
const DEMO={};let demoEff=[],demoRoutes=[];
function makeDemo(){
 const N=["Inès R.","Karim B.","Léa M.","Thomas G.","Chloé D.","Yanis L.","Manon P.","Hugo F.","Sarah K.","Lucas V.","Camille T.","Nolan S.","Jade A.","Mehdi O.","Zoé C.","Paul H.","Amina E.","Romain J.","Élise N.","Antoine W.","Lina B.","Maxime R.","Sofia G.","Bastien L.","Nora T.","Julien P.","Clara M.","Rayan D."];
 N.forEach((n,i)=>{DEMO["d"+i]={name:n,cat:CATS[(i*3)%CATS.length].id}});
 // demo parcours between tronçon ends
 const pairs=[[0,7,"Grand tour Est–Ouest"],[2,4,"Du port aux Minimes"],[5,11,"Liaison nord"],[1,9,"Boucle des boulevards"],[3,6,"Centre-ville express"],[12,8,"Rocade et retour en ville"],[10,2,"Traversée sud"]];
 pairs.forEach(([i,j,n],k)=>{const A=T[i],B=T[j];if(!A||!B)return;const a=snap(A.p[0],A.p[1]),b=snap(B.p[B.p.length-2],B.p[B.p.length-1]);const r=route(a,b);if(!r||r.len<800)return;
  const s=summarize(r.p,r.len,r.t,r.t8,r.byLim);demoRoutes.push({...s,id:"demo-"+k,n,owner:"d"+((k*5)%N.length),ts:Date.now()-(k*6+2)*864e5,likes0:[34,21,17,12,9,6,3][k]||2,demo:true,k:"Parcours"})});
 for(const r of demoRoutes)RB[r.id]=r;
 Object.keys(DEMO).forEach(id=>{const c=DEMO[id].cat;
  [...T,...demoRoutes].forEach(s=>{if(rnd()<(s.demo?.32:.58)){const f=1.05+rnd()*.6;const ts=Date.now()-Math.floor(rnd()*40)*864e5-Math.floor(rnd()*864e5);demoEff.push({who:id,seg:s.id,cat:c,t:Math.round(legal(s,c)*f),ts,last:ts,n:1+Math.floor(rnd()*rnd()*14),demo:true})}})});
}
function allRoutes(){
 const out=[...demoRoutes];
 for(const [uid,d] of Object.entries(routesDb))for(const r of d.list||[]){if(!r||typeof r.id!=="string"||!Array.isArray(r.p)||r.p.length<4)continue;out.push({...r,n:String(r.n||"Parcours"),owner:uid,k:"Parcours",lims:Array.isArray(r.lims)?r.lims.map(Number):[Number(r.lim)||50],lim:Number(r.lim)||50,m:+r.m||0,tl:+r.tl||1,t8:+r.t8||1})}
 return out;
}
function syncRoutes(){for(const k of Object.keys(RB))delete RB[k];for(const r of allRoutes())RB[r.id]=r}
function efforts(){
 const out=demoEff.filter(e=>SEG(e.seg));
 for(const [uid,d] of Object.entries(shared))for(const [k,v] of Object.entries(d.best||{})){
  const [seg,c]=k.split("|");const s=SEG(seg);
  if(s&&CATS.some(x=>x.id===c)&&typeof v?.t==="number"&&v.t>0)out.push({who:uid,seg,cat:c,t:v.t,ts:v.ts||Date.parse(v.at)||0,n:Math.max(1,+v.n||1),last:+v.last||v.ts||0});}
 return out;
}
const adds=id=>Array.isArray(social[id]?.add)?social[id].add:[];
const myAdds=()=>me?adds(me):[];
const isFriend=id=>myAdds().includes(id)&&(DEMO[id]||adds(id).includes(me));
const friends=()=>myAdds().filter(isFriend);
const incoming=()=>me?Object.keys(social).filter(id=>id!==me&&adds(id).includes(me)&&!myAdds().includes(id)&&!(social[me]?.ign||[]).includes(id)):[];
const sent=()=>myAdds().filter(id=>!isFriend(id));
const myLikes=()=>me&&Array.isArray(social[me]?.likes)?social[me].likes:[];
const likeCount=r=>(r.likes0||0)+Object.values(social).filter(s=>Array.isArray(s.likes)&&s.likes.includes(r.id)).length;
const drivers=r=>new Set(efforts().filter(e=>e.seg===r.id).map(e=>e.who)).size;
const pop=r=>likeCount(r)*2+drivers(r);
const akey=e=>e.who+"|"+e.seg+"|"+e.cat+"|"+e.t;
const myKudos=()=>me&&Array.isArray(social[me]?.kudos)?social[me].kudos:[];
const kudosOf=e=>{const k=akey(e);let n=0;for(const v of Object.values(social))if(Array.isArray(v.kudos)&&v.kudos.includes(k))n++;if(e.demo){let h=0;for(const ch of k)h=(h*31+ch.charCodeAt(0))|0;n+=Math.abs(h)%9}return n};
function legend(seg){const c={};for(const e of efforts())if(e.seg===seg)c[e.who]=(c[e.who]||0)+(e.n||1);let w=null;for(const k in c)if(!w||c[k]>c[w])w=k;return w?{who:w,n:c[w]}:null}

function board(seg,c,scope){
 const keep=scope==="friends"?new Set([me,...friends()]):null;const best={};
 for(const e of efforts())if(e.seg===seg&&(c==="all"||e.cat===c)&&(!keep||keep.has(e.who))){const k=e.who+"|"+e.cat;if(!best[k]||e.t<best[k].t)best[k]=e}
 return Object.values(best).sort((a,b)=>a.t-b.t);
}
function cityRank(c){const pts={};for(const s of T)board(s.id,c).slice(0,8).forEach((e,i)=>{pts[e.who]=pts[e.who]||{who:e.who,p:0,cat:e.cat};pts[e.who].p+=PTS[i]});return Object.values(pts).sort((a,b)=>b.p-a.p)}

// ---------- shell
function renderShell(){
 const inc=incoming().length||"";
 const tab=([id,n])=>`<a href="#${id}" aria-current="${st.view===id?"page":"false"}">${I[id]}<span>${n}</span>${id==="amis"?`<span class="badge">${inc}</span>`:""}</a>`;
 $("tabs").innerHTML=VIEWS.map(tab).join("");$("btabs").innerHTML=VIEWS.map(tab).join("");
 $("cats").innerHTML=[ALLC,...CATS].map(c=>`<button class="chip" data-c="${c.id}" style="--k:${c.c}" aria-pressed="${c.id===st.cat}"><i></i>${c.n}</button>`).join("");
 document.documentElement.style.setProperty("--c",cat(st.cat).c);
 for(const [id] of VIEWS)$("v-"+id).classList.toggle("on",st.view===id);
}
function render(){
 renderShell();
 ({carte:renderMapUI,parcours:renderRoutes,classements:renderClass,fil:renderFeed,amis:renderFriends,profil:renderProfile})[st.view]();
 window.claude?.hot?.snapshot?.(()=>({...st,run:null,picking:false,plan:plan.wp}));
}

// ---------- mini shape
function shape(s,w,h,stroke,bg){
 const p=s.p;let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;for(let i=0;i<p.length;i+=2){x0=Math.min(x0,p[i]);x1=Math.max(x1,p[i]);y0=Math.min(y0,p[i+1]);y1=Math.max(y1,p[i+1])}
 const pad=22,sc=Math.min((w-2*pad)/Math.max(1,x1-x0),(h-2*pad)/Math.max(1,y1-y0)),ox=(w-(x1-x0)*sc)/2,oy=(h-(y1-y0)*sc)/2;
 const step=Math.max(1,Math.floor(p.length/2/300));let d="";for(let i=0;i<p.length;i+=2*step)d+=(i?"L":"M")+((p[i]-x0)*sc+ox).toFixed(1)+" "+((p[i+1]-y0)*sc+oy).toFixed(1);
 d+="L"+((p[p.length-2]-x0)*sc+ox).toFixed(1)+" "+((p[p.length-1]-y0)*sc+oy).toFixed(1);
 const a=[(p[0]-x0)*sc+ox,(p[1]-y0)*sc+oy],b=[(p[p.length-2]-x0)*sc+ox,(p[p.length-1]-y0)*sc+oy];
 return `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMid meet" aria-hidden="true">${bg?`<rect width="${w}" height="${h}" fill="${bg}"/>`:""}<path d="${d}" fill="none" stroke="${stroke}" stroke-opacity=".25" stroke-width="16" stroke-linecap="round" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="${stroke}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/><circle cx="${a[0]}" cy="${a[1]}" r="8" fill="${stroke}"/><circle cx="${b[0]}" cy="${b[1]}" r="8" fill="${bg||"#fff"}" stroke="${stroke}" stroke-width="4"/></svg>`;
}
function limBars(byLim,col){
 const ks=Object.keys(byLim).map(Number).sort((a,b)=>a-b),tot=ks.reduce((s,k)=>s+byLim[k],0)||1;
 return `<div class="lims">${ks.map(k=>`<div class="lr"><span>${k} km/h</span><span class="b"><i style="width:${byLim[k]/tot*100}%;background:${col||"var(--c)"}"></i></span><span>${Math.round(byLim[k]/tot*100)} %</span></div>`).join("")}</div>`;
}

// ---------- map thumbnails with the real streets
function drawThumb(c){
 const s=c.dataset.s==="gps"?gps:SEG(c.dataset.s);if(!s||!paths)return;
 const w=c.clientWidth,h=c.clientHeight;if(!w||!h)return;const r=devicePixelRatio||1;c.width=w*r;c.height=h*r;const g=c.getContext("2d");
 const b=bbox(s.p,[1e9,1e9,-1e9,-1e9]),bw=Math.max(300,b[2]-b[0]),bh=Math.max(200,b[3]-b[1]);
 const sc=Math.min(w/(bw*1.35),h/(bh*1.35)),ox=w/2-(b[0]+b[2])/2*sc,oy=h/2-(b[1]+b[3])/2*sc;
 const D=dark();g.setTransform(r,0,0,r,0,0);g.fillStyle=D?"#1d2024":"#f3f1ec";g.fillRect(0,0,w,h);
 g.setTransform(r*sc,0,0,r*sc,ox*r,oy*r);g.fillStyle=D?"#1c3024":"#d4ebc9";g.fill(paths.green);g.fillStyle=D?"#17324b":"#a9d3f2";g.fill(paths.water);
 g.lineCap=g.lineJoin="round";
 for(let k=4;k>=0;k--){g.strokeStyle=D?(k<2?"#8a7a3a":"#3b4047"):(k<2?"#ffd77a":"#ffffff");g.lineWidth=(k<2?3.2:k<4?2.4:1.4)/sc;g.stroke(paths.roads[k])}
 const col=c.dataset.col||"#2a4bff",P=pathOf(s.p);
 g.strokeStyle="#fff";g.lineWidth=8/sc;g.stroke(P);g.strokeStyle=col;g.lineWidth=4.5/sc;g.stroke(P);
 const dot=(x,y,f)=>{g.beginPath();g.arc(x,y,6/sc,0,7);g.fillStyle=f?col:"#fff";g.fill();g.lineWidth=3/sc;g.strokeStyle=f?"#fff":col;g.stroke()};
 dot(s.p[0],s.p[1],1);dot(s.p[s.p.length-2],s.p[s.p.length-1],0);
}
const thumbIO=new IntersectionObserver(en=>{for(const x of en)if(x.isIntersecting){thumbIO.unobserve(x.target);drawThumb(x.target)}},{rootMargin:"300px"});
const thumbMO=new MutationObserver(()=>{for(const c of document.querySelectorAll("canvas.thumb:not([data-seen])")){c.dataset.seen=1;thumbIO.observe(c)}});
thumbMO.observe(document.getElementById("views"),{childList:true,subtree:true});
const thumb=(id,col,h=190)=>`<canvas class="thumb" data-s="${esc(id)}" data-col="${col}" style="height:${h}px" aria-hidden="true"></canvas>`;

// ---------- MAP canvas
const cv=$("map"),cx=cv.getContext("2d");
let V={s:.1,x:0,y:0},paths=null,W=0,H=0,dpr=1,fitted=0;
function dark(){const t=document.documentElement.dataset.theme;return t?t==="dark":matchMedia("(prefers-color-scheme: dark)").matches}
const pathOf=p=>{const P=new Path2D();P.moveTo(p[0],p[1]);for(let i=2;i<p.length;i+=2)P.lineTo(p[i],p[i+1]);return P};
function buildPaths(){
 paths={roads:[],water:new Path2D(),green:new Path2D(),seg:{}};
 for(let c=0;c<7;c++)paths.roads[c]=new Path2D();
 for(const [c,p] of M.roads){const P=paths.roads[c];P.moveTo(p[0],p[1]);for(let i=2;i<p.length;i+=2)P.lineTo(p[i],p[i+1])}
 const poly=(P,p)=>{P.moveTo(p[0],p[1]);for(let i=2;i<p.length;i+=2)P.lineTo(p[i],p[i+1]);P.closePath()};
 for(const [,p] of M.water)poly(paths.water,p);for(const [,p] of M.green)poly(paths.green,p);
 for(const s of T)paths.seg[s.id]=pathOf(s.p);
}
function bbox(p,b){for(let i=0;i<p.length;i+=2){b[0]=Math.min(b[0],p[i]);b[2]=Math.max(b[2],p[i]);b[1]=Math.min(b[1],p[i+1]);b[3]=Math.max(b[3],p[i+1])}return b}
function fitTo(b,maxS=.6){
 const panel=st.run||st.mode!=="explore"||st.seg||st.showRoute,wide=W>700;
 const left=panel&&wide?Math.min(500,W*.45):20,bottom=panel&&!wide?Math.min(H*.5,360):20,top=st.run?20:70;
 const s=Math.min((W-left-70)/Math.max(50,b[2]-b[0]),(H-top-bottom-30)/Math.max(50,b[3]-b[1]));V.s=Math.min(Math.max(s,.03),maxS);
 V.x=(b[0]+b[2])/2-(left+(W-left-50)/2)/V.s;V.y=(b[1]+b[3])/2-(top+(H-top-bottom)/2)/V.s;
}
function fit(){const b=[1e9,1e9,-1e9,-1e9];T.forEach(s=>bbox(s.p,b));fitTo(b)}
function clampV(){const mn=Math.max(W/M.w,H/M.h);if(V.s<mn)V.s=mn;V.x=Math.max(0,Math.min(M.w-W/V.s,V.x));V.y=Math.max(0,Math.min(M.h-H/V.s,V.y))}
function strokeLine(p,col,w,casing){const P=pathOf(p);if(casing){cx.strokeStyle="#fff";cx.lineWidth=(w+5)/V.s;cx.stroke(P)}cx.strokeStyle=col;cx.lineWidth=w/V.s;cx.stroke(P)}
function marker(x,y,fill,stroke,label){cx.beginPath();cx.arc(x,y,10/V.s,0,7);cx.fillStyle=fill;cx.fill();cx.lineWidth=3.5/V.s;cx.strokeStyle=stroke;cx.stroke();
 if(label){cx.save();cx.setTransform(dpr,0,0,dpr,0,0);cx.font="800 11px Outfit,sans-serif";cx.textAlign="center";cx.textBaseline="middle";cx.fillStyle=stroke;cx.fillText(label,(x-V.x)*V.s,(y-V.y)*V.s+.5);cx.restore()}}
function draw(){
 if(!paths||!W)return;clampV();
 const D=dark();
 const C=D?{land:"#1d2024",water:"#17324b",green:"#1c3024",cas:"#0e0f11",r:["#ecc94b","#e0b54a","#d9d9d9","#b9bcc2","#5c6168","#4a4e55","#43474d"]}
          :{land:"#f3f1ec",water:"#a9d3f2",green:"#d4ebc9",cas:"#cfcac0",r:["#ffd46b","#ffe08a","#ffffff","#ffffff","#ffffff","#f2f0ea","#fbfaf7"]};
 cx.setTransform(dpr,0,0,dpr,0,0);cx.fillStyle=C.land;cx.fillRect(0,0,W,H);
 cx.setTransform(dpr*V.s,0,0,dpr*V.s,-V.x*V.s*dpr,-V.y*V.s*dpr);
 cx.fillStyle=C.green;cx.fill(paths.green);cx.fillStyle=C.water;cx.fill(paths.water);
 cx.lineCap="round";cx.lineJoin="round";
 const z=Math.max(.5,Math.min(2.6,V.s*5)),wd=[6,5,4.4,3.6,2.2,1.6,1.4],show=c=>c<4||(c<6&&V.s>.08)||V.s>.14;
 for(let c=6;c>=0;c--){if(!show(c))continue;cx.strokeStyle=C.cas;cx.lineWidth=(wd[c]*z+1.6)/V.s;cx.stroke(paths.roads[c])}
 for(let c=6;c>=0;c--){if(!show(c))continue;cx.strokeStyle=C.r[c];cx.lineWidth=wd[c]*z/V.s;cx.stroke(paths.roads[c])}
 const col=cat(st.cat).c;
 const faded=st.mode!=="explore"||!!st.run;
 cx.globalAlpha=faded?.3:.85;
 for(const s of T){if(s.id===st.seg&&!faded)continue;cx.strokeStyle=col;cx.lineWidth=5.5/V.s;cx.stroke(paths.seg[s.id])}
 cx.globalAlpha=1;
 if(st.run&&SEG(st.run.id)){const s=SEG(st.run.id);strokeLine(s.p,col,9,1);marker(s.p[0],s.p[1],col,"#fff","A");marker(s.p[s.p.length-2],s.p[s.p.length-1],"#fff",col,"B")}
 else if(st.mode==="explore"){
  if(st.showRoute&&RB[st.showRoute]){const r=RB[st.showRoute];strokeLine(r.p,"#7a4dff",7,1);marker(r.p[0],r.p[1],"#7a4dff","#fff");marker(r.p[r.p.length-2],r.p[r.p.length-1],"#fff","#7a4dff")}
  if(st.seg&&TB[st.seg]){const s=TB[st.seg];strokeLine(s.p,col,8,1);marker(s.p[0],s.p[1],col,"#fff");marker(s.p[s.p.length-2],s.p[s.p.length-1],"#fff",col)}
 }
 if(st.mode==="plan"){
  for(const l of plan.legs)if(l)strokeLine(l.p,col,7,1);
  plan.wp.forEach((n,i)=>marker(G.NX[n],G.NY[n],i===0?col:"#fff",i===0?"#fff":col,String(i+1)));
 }
 if(st.mode==="gps"&&gps){strokeLine(gps.p,"#ff2d55",5,1);marker(gps.p[0],gps.p[1],"#ff2d55","#fff");marker(gps.p[gps.p.length-2],gps.p[gps.p.length-1],"#fff","#ff2d55")}
 // labels
 if(st.mode==="explore"&&!st.run){cx.setTransform(dpr,0,0,dpr,0,0);cx.font="600 13px Outfit,sans-serif";cx.textAlign="center";cx.textBaseline="middle";
 for(const s of T){if(V.s<.12&&s.id!==st.seg)continue;const i=Math.floor(s.p.length/4)*2,x=(s.p[i]-V.x)*V.s,y=(s.p[i+1]-V.y)*V.s;if(x<0||y<0||x>W||y>H)continue;
  const w=cx.measureText(s.n).width+16;cx.fillStyle=s.id===st.seg?col:(D?"#111214":"#fff");cx.beginPath();cx.roundRect(x-w/2,y-24,w,22,11);cx.fill();
  cx.fillStyle=s.id===st.seg?"#fff":(D?"#f1f2f4":"#121316");cx.fillText(s.n,x,y-13)}}
}
function resize(){const r=cv.getBoundingClientRect();if(!r.width)return;W=r.width;H=r.height;dpr=devicePixelRatio||1;cv.width=W*dpr;cv.height=H*dpr;if(!fitted&&T.length){fitted=1;fit()}draw()}
const mapRO=new ResizeObserver(resize);mapRO.observe(cv);
const zoomAt=(f,px,py)=>{const ns=Math.min(3,Math.max(.03,V.s*f));V.x+=px/V.s-px/ns;V.y+=py/V.s-py/ns;V.s=ns;draw()};
const ptrs=new Map();let moved=0;
cv.addEventListener("pointerdown",e=>{cv.setPointerCapture(e.pointerId);ptrs.set(e.pointerId,{x:e.offsetX,y:e.offsetY});moved=0;cv.classList.add("drag")});
cv.addEventListener("pointermove",e=>{const p=ptrs.get(e.pointerId);if(!p)return;
 if(ptrs.size===2){const [a,b]=[...ptrs.values()];const d0=Math.hypot(a.x-b.x,a.y-b.y);p.x=e.offsetX;p.y=e.offsetY;const [c,d]=[...ptrs.values()];const d1=Math.hypot(c.x-d.x,c.y-d.y);if(d0>0)zoomAt(d1/d0,(c.x+d.x)/2,(c.y+d.y)/2);moved=99;return}
 const dx=e.offsetX-p.x,dy=e.offsetY-p.y;moved+=Math.abs(dx)+Math.abs(dy);V.x-=dx/V.s;V.y-=dy/V.s;p.x=e.offsetX;p.y=e.offsetY;draw()});
const up=e=>{const was=ptrs.has(e.pointerId);ptrs.delete(e.pointerId);cv.classList.remove("drag");if(was&&e.type==="pointerup"&&moved<6&&!ptrs.size)tap(e.offsetX,e.offsetY)};
cv.addEventListener("pointerup",up);cv.addEventListener("pointercancel",up);
cv.addEventListener("wheel",e=>{e.preventDefault();zoomAt(Math.exp(-e.deltaY*.0015),e.offsetX,e.offsetY)},{passive:false});
function tap(px,py){
 const x=px/V.s+V.x,y=py/V.s+V.y;
 if(st.run)return;
 if(st.mode==="plan"){addWp(x,y);return}
 if(st.mode!=="explore")return;
 let best=null,bd=18/V.s;
 for(const s of T)for(let i=0;i<s.p.length-2;i+=2){const ax=s.p[i],ay=s.p[i+1],dx=s.p[i+2]-ax,dy=s.p[i+3]-ay,l=dx*dx+dy*dy||1;let t=((x-ax)*dx+(y-ay)*dy)/l;t=Math.max(0,Math.min(1,t));const d=Math.hypot(x-ax-t*dx,y-ay-t*dy);if(d<bd){bd=d;best=s}}
 st.seg=best?best.id:null;st.showRoute=null;renderMapUI();
}
$("zin").onclick=()=>zoomAt(1.5,W/2,H/2);$("zout").onclick=()=>zoomAt(1/1.5,W/2,H/2);
$("zfit").onclick=()=>{if(st.mode==="plan"&&plan.legs.length){const b=[1e9,1e9,-1e9,-1e9];plan.legs.forEach(l=>l&&bbox(l.p,b));fitTo(b)}else if(st.mode==="gps"&&gps)fitTo(bbox(gps.p,[1e9,1e9,-1e9,-1e9]));else fit();draw()};
new MutationObserver(draw).observe(document.documentElement,{attributes:true,attributeFilter:["data-theme"]});
matchMedia("(prefers-color-scheme: dark)").addEventListener("change",draw);

// ---------- planner
function addWp(x,y){const n=snap(x,y);if(n<0)return;
 if(plan.wp.length){const r=route(plan.wp[plan.wp.length-1],n);if(!r){planMsg="Impossible de rejoindre ce point en voiture (sens interdit ou rue fermée).";renderMapUI();return}plan.legs.push(r)}
 plan.wp.push(n);planMsg="";renderMapUI();}
let planMsg="";
function rebuildLegs(){plan.legs=[];for(let i=1;i<plan.wp.length;i++)plan.legs.push(route(plan.wp[i-1],plan.wp[i]))}
function planSummary(){
 const L=plan.legs.filter(Boolean);if(!L.length)return null;
 const p=[];let len=0,t=0,t8=0,edges=0;const byLim={};
 for(const l of L){for(let i=0;i<l.p.length;i+=2){if(p.length&&i===0)continue;p.push(l.p[i],l.p[i+1])}len+=l.len;t+=l.t;t8+=l.t8;edges+=l.edges;for(const k in l.byLim)byLim[k]=(byLim[k]||0)+l.byLim[k]}
 return {...summarize(p,len,t,t8,byLim),edges};
}

// ---------- GPS import (GPX)
function parseGPX(txt){
 const doc=new DOMParser().parseFromString(txt,"application/xml");
 const pts=[...doc.querySelectorAll("trkpt,rtept")].map(n=>({lat:+n.getAttribute("lat"),lon:+n.getAttribute("lon"),t:Date.parse(n.querySelector("time")?.textContent||"")})).filter(q=>isFinite(q.lat)&&isFinite(q.lon));
 if(pts.length<2)throw new Error("Aucun point GPS trouvé dans ce fichier.");
 const [lon0,lat0,KX,KY]=M.o;
 return pts.map(q=>({x:(q.lon-lon0)*KX,y:(lat0-q.lat)*KY,t:isFinite(q.t)?q.t:null}));
}
function analyse(tr,sample){
 const p=[];for(const q of tr)p.push(Math.round(q.x),Math.round(q.y));
 let dist=0,moving=0,over=0,overD=0,vmax=0;const timed=tr.every(q=>q.t!==null);const byLim={};let tl=0,t8=0;
 const sp=[],sdt=[];
 for(let i=1;i<tr.length;i++){const a=tr[i-1],b=tr[i],d=Math.hypot(b.x-a.x,b.y-a.y);dist+=d;
  const L=limAt((a.x+b.x)/2,(a.y+b.y)/2);if(L){byLim[L]=(byLim[L]||0)+d;tl+=d/1000/L*3600;t8+=d/1000/Math.min(L,80)*3600}
  if(timed){const dt=(b.t-a.t)/1000;if(dt>0){const v=d/dt*3.6;sp.push(v);sdt.push(dt);if(v>3)moving+=dt;if(L&&v>L+3){over+=dt;overD+=d}}}}
 let harsh=0,last=-9;for(let i=2;i<sp.length-2;i++){const v0=(sp[i-2]+sp[i-1])/2,v1=(sp[i+1]+sp[i+2])/2,dt=sdt[i-1]+sdt[i]+sdt[i+1];if(dt>0&&dt<20&&Math.abs(v1-v0)/3.6/dt>3&&i-last>3){harsh++;last=i}}
 for(let i=1;i<sp.length-1;i++){const v=(sp[i-1]+sp[i]+sp[i+1])/3;if(v<200)vmax=Math.max(vmax,v)}
 const dur=timed?(tr[tr.length-1].t-tr[0].t)/1000:0;
 // efforts on tronçons and parcours
 const found=[];
 if(timed)for(const s of [...T,...Object.values(RB)]){
  const ax=s.p[0],ay=s.p[1],bx=s.p[s.p.length-2],by=s.p[s.p.length-1];
  for(let i=0;i<tr.length;i++){if(Math.hypot(tr[i].x-ax,tr[i].y-ay)>30)continue;
   let j=-1;for(let k=i+1;k<tr.length;k++)if(Math.hypot(tr[k].x-bx,tr[k].y-by)<30){j=k;break}
   if(j<0)break;
   // the track must follow the whole tronçon
   let ok=0,n=0;for(let q=0;q<s.p.length;q+=Math.max(2,Math.floor(s.p.length/20)*2)){n++;for(let k=i;k<=j;k++)if(Math.hypot(tr[k].x-s.p[q],tr[k].y-s.p[q+1])<40){ok++;break}}
   if(ok/n>.85){found.push({s,t:(tr[j].t-tr[i].t)/1000});}
   break}}
 const sLim=timed?Math.max(0,Math.round(100-overD/Math.max(1,dist)*300)):null,sSoft=timed?Math.max(0,100-harsh*6):null;
 const score=timed?Math.round(sLim*.65+sSoft*.35):null;
 return {p,dist,dur,moving,vmax,over,overD,timed,found,byLim,tl,t8,sample,harsh,sLim,sSoft,score};
}
function sampleTrack(){
 // a fictional drive along real streets, under the limits, with stops
 const A=T[Math.floor(rnd()*T.length)],B=T[Math.floor(rnd()*T.length)];
 const r=route(snap(A.p[0],A.p[1]),snap(B.p[B.p.length-2],B.p[B.p.length-1]))||route(snap(T[0].p[0],T[0].p[1]),snap(T[7].p[0],T[7].p[1]));
 const tr=[];let t=Date.now()-36e5;const p=r.p;
 for(let i=0;i<p.length-2;i+=2){const d=Math.hypot(p[i+2]-p[i],p[i+3]-p[i+1]),L=limAt((p[i]+p[i+2])/2,(p[i+1]+p[i+3])/2)||50;const v=L*(.55+rnd()*.38)/3.6;const n=Math.max(1,Math.round(d/(v*3)));
  for(let k=0;k<n;k++){tr.push({x:p[i]+(p[i+2]-p[i])*k/n,y:p[i+1]+(p[i+3]-p[i+1])*k/n,t});t+=d/n/v*1000}
  if(rnd()<.04)t+=(5+rnd()*25)*1000}
 tr.push({x:p[p.length-2],y:p[p.length-1],t});return tr;
}
$("gpxf").addEventListener("change",async e=>{const f=e.target.files[0];if(!f)return;
 try{gps=analyse(parseGPX(await f.text()),false);gpsMsg="";fitTo(bbox(gps.p,[1e9,1e9,-1e9,-1e9]))}catch(err){gps=null;gpsMsg=err.message||"Fichier illisible."}
 e.target.value="";renderMapUI()});
let gpsMsg="";

// ---------- map UI
function renderMapUI(){
 const sm=W&&W<600,modes=[["explore","Explorer"],["plan",sm?"Créer":"Créer un parcours"],["gps",sm?"GPS":"Trajet GPS"]];
 $("modes").innerHTML=modes.map(([id,n])=>`<button data-mode="${id}" aria-pressed="${st.mode===id}">${n}</button>`).join("");
 cv.classList.toggle("plan",st.mode==="plan");
 const hint=$("hint");hint.hidden=!(st.mode==="plan"&&plan.wp.length<2);hint.textContent=plan.wp.length?"Touche la carte pour ajouter l’étape suivante":"Touche la carte pour placer le départ";
 const sh=$("sheet");
 document.body.classList.toggle("running",!!st.run);
 $("fab").hidden=!!st.run||st.mode!=="explore"||st.picking||((st.seg||st.showRoute)&&W<600);
 if(st.run)sh.innerHTML=runSheet();
 else if(st.picking)sh.innerHTML=pickSheet();
 else if(st.mode==="explore")sh.innerHTML=exploreSheet();
 else if(st.mode==="plan")sh.innerHTML=planSheet();
 else sh.innerHTML=gpsSheet();
 sh.hidden=!sh.innerHTML;
 draw();
}
function exploreSheet(){
 if(st.showRoute&&RB[st.showRoute]){const r=RB[st.showRoute];
  return `<div class="h">${av(r.owner,"sm")}<h3>${esc(r.n)}<div class="muted" style="font:500 14px Outfit">${km(r)} km · par ${esc(nameOf(r.owner))}</div></h3><button class="x" data-close aria-label="Fermer">×</button></div>
  <div class="kpis"><div><b>${fmt(r.tl)}</b><span>Temps légal</span></div><div><b>${likeCount(r)}</b><span>J’aime</span></div><div><b>${drivers(r)}</b><span>Conducteurs</span></div></div>
  <div class="acts"><button class="btn sm go-sm" data-start="${esc(r.id)}">Start</button><button class="btn alt sm" data-openroute="${esc(r.id)}">Classement</button></div>`}
 if(!st.seg)return "";
 const s=TB[st.seg],c=st.cat==="all"?"citadine":st.cat,b=board(s.id,st.cat),top=b[0],mine=me&&b.find(e=>e.who===me);
 return `<div class="h"><span class="lim">${maxLim(s,c)}</span><h3>${esc(s.n)}<div class="muted" style="font:500 14px Outfit">${km(s)} km · ${limTxt(s)} km/h · ${esc(s.k)}</div></h3><button class="x" data-close aria-label="Fermer">×</button></div>
 <div class="kpis"><div><b>${top?fmt(top.t):"–"}</b><span>Record${top?" · "+esc(nameOf(top.who)):""}</span></div><div><b>${fmt(legal(s,c))}</b><span>Temps légal mini</span></div><div><b>${mine?(b.indexOf(mine)+1)+"<span style='font-size:.55em'> / "+b.length+"</span>":"–"}</b><span>Ma place</span></div></div>
 <div class="acts"><button class="btn sm go-sm" data-start="${s.id}">Start</button><button class="btn alt sm" data-opentr="${s.id}">Classement</button></div>`;
}
function planSheet(){
 const S=planSummary();
 const head=`<div class="h"><h3>Nouveau parcours</h3>${plan.wp.length?`<button class="btn alt sm" data-undo>Annuler l’étape</button><button class="btn alt sm" data-clear>Effacer</button>`:""}</div>`;
 if(!S)return head+`<p class="rule">Touche la carte pour placer le départ, puis chaque étape. L’itinéraire suit les rues et respecte les sens uniques.</p>${planMsg?`<p class="msg bad">${esc(planMsg)}</p>`:""}`;
 const tr=covered(S.p),avg=kmhv(S.m,S.tl);
 return head+`<div class="kpis"><div><b>${kmt(S.m)}</b><span>km</span></div><div><b>${fmt(S.tl)}</b><span>Temps à la limite</span></div><div><b>${n1(avg)}</b><span>km/h de moyenne légale</span></div><div><b>${plan.wp.length}</b><span>Étapes</span></div><div><b>${S.edges}</b><span>Carrefours traversés</span></div></div>
 <div><b style="font-size:15px">Limitations sur le trajet</b>${limBars(S.byLim)}</div>
 ${tr.length?`<div><b style="font-size:15px">Tronçons empruntés</b><div class="acts" style="margin-top:6px">${tr.map(s=>`<span class="pill">${esc(s.n)}</span>`).join("")}</div></div>`:""}
 ${planMsg?`<p class="msg bad">${esc(planMsg)}</p>`:""}
 <div class="fields"><label for="rname" style="flex:1">Nom du parcours<input id="rname" maxlength="60" placeholder="Ex. Tour du port" style="width:100%"></label><button class="btn" data-saveroute ${!(online&&me)?"disabled":""}>Enregistrer</button></div>
 ${!(online&&me)?'<p class="rule">Connecte-toi sur claude.ai pour enregistrer et partager des parcours.</p>':""}<p class="msg" id="rmsg"></p>`;
}
function gpsSheet(){
 const head=`<div class="h"><h3>Trajet GPS</h3>${gps?`<button class="x" data-gclose aria-label="Fermer">×</button>`:""}</div>`;
 const pick=`<div class="acts"><button class="btn sm" data-gpx>Importer un fichier GPX</button><button class="btn alt sm" data-gsample>Essayer un trajet d’exemple</button></div>`;
 if(!gps)return head+`<p class="rule">La position de l’appareil n’est pas accessible dans cette page. Enregistre ton trajet avec une app GPS de ton téléphone, exporte-le en GPX, puis importe-le ici : l’app calcule tes statistiques et retrouve tes temps sur les tronçons et parcours.</p>${pick}${gpsMsg?`<p class="msg bad">${esc(gpsMsg)}</p>`:""}`;
 const g=gps,ok=g.found.filter(f=>f.t>0),ko=[];
 const ring=(v,l)=>{const C=2*Math.PI*30,col=v>=80?"#0a8f4a":v>=60?"#f59e0b":"#e5233b";return `<div class="ring"><svg viewBox="0 0 72 72" width="72" height="72"><circle cx="36" cy="36" r="30" fill="none" stroke="var(--line)" stroke-width="7"/><circle cx="36" cy="36" r="30" fill="none" stroke="${col}" stroke-width="7" stroke-linecap="round" stroke-dasharray="${C*v/100} ${C}" transform="rotate(-90 36 36)"/><text x="36" y="42" text-anchor="middle" font-size="19" font-weight="800" fill="currentColor">${v}</text></svg><span>${l}</span></div>`};
 return head+`${g.sample?'<p class="rule">Trajet d’exemple généré sur les vraies rues.</p>':""}
 ${g.timed?`<div class="scores">${ring(g.score,"Score de conduite")}${ring(g.sLim,"Respect des limitations")}${ring(g.sSoft,"Douceur · "+g.harsh+" à-coup"+(g.harsh>1?"s":""))}</div>`:""}
 <div class="kpis"><div><b>${kmt(g.dist)}</b><span>km</span></div>${g.timed?`<div><b>${fmt(g.dur)}</b><span>Durée</span></div><div><b>${fmt(g.moving)}</b><span>En mouvement</span></div><div><b>${n1(kmhv(g.dist,g.dur))}</b><span>km/h moyenne</span></div><div><b>${n1(kmhv(g.dist,g.moving))}</b><span>km/h en mouvement</span></div><div><b>${n1(g.vmax)}</b><span>km/h max</span></div>`:""}<div><b>${fmt(g.tl)}</b><span>Temps à la limite</span></div></div>
 ${g.timed?(g.over>0?`<p class="warn" style="margin:0">Au-dessus de la limitation pendant ${fmt(g.over)} (${Math.round(g.overD/g.dist*100)} % de la distance).</p>`:`<p style="margin:0;color:var(--ok);font-weight:600">Toujours sous les limitations.</p>`):'<p class="rule">Ce fichier n’a pas d’horodatage : seules la distance et les limitations sont calculées.</p>'}
 <div><b style="font-size:15px">Limitations rencontrées</b>${limBars(g.byLim)}</div>
 <div><b style="font-size:15px">Tronçons et parcours détectés</b>${g.found.length?`<div style="display:grid;gap:4px;margin-top:6px">${g.found.map(f=>{const bad=false;return `<div class="acts" style="justify-content:space-between"><span>${esc(f.s.n)}</span><span><b>${fmt(f.t)}</b> <small class="${bad?"warn":"muted"}">${bad?"non homologué":kmh(f.s,f.t)+" km/h"}</small></span></div>`}).join("")}</div>`:'<p class="rule">Aucun tronçon parcouru en entier.</p>'}</div>
 <div class="fields"><label for="gcat">Véhicule<select class="f" id="gcat">${CATS.map(x=>`<option value="${x.id}"${x.id===st.fcat?" selected":""}>${x.n}</option>`).join("")}</select></label>
 ${ok.length?`<button class="btn" data-gsave ${!(online&&me)||g.sample?"disabled":""}>Enregistrer ${ok.length} temps</button>`:""}</div>
 ${g.sample&&ok.length?'<p class="rule">Les temps d’un trajet d’exemple ne s’enregistrent pas.</p>':""}${ko.length?`<p class="rule">${ko.length} passage${ko.length>1?"s":""} trop rapide${ko.length>1?"s":""} : non homologué${ko.length>1?"s":""}.</p>`:""}
 <div class="acts"><button class="btn alt sm" data-g2route ${!(online&&me)?"disabled":""}>Créer un parcours depuis ce trajet</button>${pick}</div><p class="msg" id="gmsg"></p>`;
}

function pickSheet(){
 const q=(st.pq||"").toLowerCase(),R=Object.values(RB).sort((a,b)=>pop(b)-pop(a));
 const item=s=>`<button class="pk" data-start="${esc(s.id)}"><span class="lim">${maxLim(s,st.fcat)}</span><span><b>${esc(s.n)}</b><small>${RB[s.id]?"Parcours":"Tronçon"} · ${km(s)} km · légal ${fmt(legal(s,st.fcat))}</small></span></button>`;
 const f=x=>!q||x.n.toLowerCase().includes(q);
 return `<div class="h"><h3>Que veux-tu chronométrer ?</h3><button class="x" data-unpick aria-label="Fermer">×</button></div>
 <label for="pq" class="sr">Chercher</label><input id="pq" type="search" placeholder="Chercher une rue ou un parcours" value="${esc(st.pq||"")}" autocomplete="off">
 <div><b class="muted" style="font-size:14px">Tronçons</b>${T.filter(f).map(item).join("")||'<p class="empty">Aucun.</p>'}</div>
 <div><b class="muted" style="font-size:14px">Parcours populaires</b>${R.filter(f).slice(0,12).map(item).join("")||'<p class="empty">Aucun.</p>'}</div>`;
}
const GPS_URL="https://6vsym56vj7-cyber.github.io/Appli-voiture/";
function runSheet(){
 const r=st.run,s=SEG(r.id),L=legal(s,r.cat);
 const head=`<div class="h"><div style="flex:1"><span class="tag">${RB[s.id]?"Parcours":"Tronçon"}</span><h3 style="margin-top:4px">${esc(s.n)}</h3><div class="muted" style="font-size:14px">${km(s)} km · limitations ${limTxt(s)} km/h</div></div>${r.phase!=="running"?`<button class="x" data-rquit aria-label="Quitter">×</button>`:""}</div>`;
 if(r.phase==="ready")return head+`<div class="fields"><label for="rcat">Véhicule<select class="f" id="rcat">${CATS.map(x=>`<option value="${x.id}"${x.id===r.cat?" selected":""}>${x.n}</option>`).join("")}</select></label><div class="muted" style="font-size:14px">Temps légal<br><b style="font-size:22px;color:var(--ink)">${fmt(L)}</b></div></div>
  <div class="gowrap"><button class="go" data-rgo>Start</button></div><p class="rule" style="text-align:center">Au point <b>A</b>, le passager appuie sur Start. À l’arrivée au point <b>B</b>, il appuie sur Arrivée.</p>${RB[s.id]?"":`<a class="gpslink" href="${GPS_URL}?t=${encodeURIComponent(s.id)}" target="_blank" rel="noopener">📍 Chrono automatique avec le GPS du téléphone</a>`}`;
 if(r.phase==="running")return head+`<div class="clock" id="runclock">${fmt((Date.now()-r.t0)/1000)}</div>
  <div class="kpis" style="text-align:center"><div><b>${fmt(L)}</b><span>Temps légal</span></div><div><b>${n1(kmhv(s.m,L))}</b><span>km/h moyenne légale max</span></div></div>
  <div class="gowrap"><button class="go stop" data-rstop>Arrivée</button></div><button class="btn alt sm" data-rcancel style="justify-self:center">Annuler la course</button>`;
 const t=r.t,ok=t>0,b=board(s.id,r.cat),pos=ok?b.filter(e=>e.t<t).length+1:0,old=me&&shared[me]?.best?.[s.id+"|"+r.cat];
 return head+`<div class="clock">${fmt(t)}</div>
  <div class="kpis"><div><b>${kmh(s,t)}</b><span>km/h de moyenne</span></div><div><b>${ok?pos+"<span style='font-size:.55em'> / "+(b.length+(b.some(e=>e.who===me)?0:1))+"</span>":"–"}</b><span>Place ${esc(cat(r.cat).n.toLowerCase())}</span></div><div><b>${old?(t<old.t?"−"+fmt(old.t-t):"+"+fmt(t-old.t)):"1er"}</b><span>${old?"vs record perso":"passage ici"}</span></div></div>
  ${ok?(old&&t<old.t||!old?'<p class="won" style="justify-self:start">Nouveau record perso</p>':""):`<p class="msg bad">Non homologué : plus rapide que les limitations (minimum ${fmt(L)}).</p>`}
  <div class="acts">${ok?`<button class="btn" data-rsave ${!(online&&me)?"disabled":""}>Enregistrer</button>`:""}<button class="btn alt" data-rgo>Recommencer</button><button class="btn alt" data-rquit>Terminer</button></div>
  ${ok&&!(online&&me)?'<p class="rule">Connecte-toi sur claude.ai pour enregistrer.</p>':""}<p class="msg" id="runmsg"></p>`;
}
let runTimer=null,wake=null;
function startRun(id){st.run={id,phase:"ready",cat:st.fcat};st.picking=false;st.mode="explore";st.seg=null;st.showRoute=null;
 if(location.hash!=="#carte")location.hash="carte";setTimeout(()=>{fitTo(bbox(SEG(id).p,[1e9,1e9,-1e9,-1e9]),1.2);renderMapUI()},40)}
function endRun(){clearInterval(runTimer);runTimer=null;try{wake?.release()}catch(e){}wake=null;st.run=null;renderMapUI()}

// ---------- detail (tronçon or parcours)
function detail(id){
 const s=SEG(id),c=st.cat,b=board(id,c,st.scope),top=b[0],isR=!!RB[id];
 const lc=c==="all"?"citadine":c,mine=me&&b.find(e=>e.who===me),myPos=mine?b.indexOf(mine)+1:0,worst=b.length?b[Math.min(b.length,10)-1].t:1;
 const byLim=s.byLim||Object.fromEntries(s.lims.map(l=>[l,1]));
 return `<div class="hero">
   <div class="h"><span class="lim">${maxLim(s,lc)}</span><div><h2>${esc(s.n)}</h2><div class="k">${isR?"Parcours de "+esc(nameOf(s.owner))+(s.demo?" (démo)":""):esc(s.k)} · ${km(s)} km · limitations ${limTxt(s)} km/h</div></div></div>
   ${shape(s,800,150,"#fff")}
   <div class="stats">
    <div><b>${top?fmt(top.t):"–"}</b><span>Record${top?" · "+esc(nameOf(top.who)):""}</span></div>
    <div><b>${top?kmh(s,top.t):"–"}</b><span>km/h de moyenne</span></div>
    <div><b>${fmt(legal(s,lc))}</b><span>Temps aux limitations</span></div>
    <div><b>${myPos?myPos+"<span style='font-size:.45em;opacity:.8'> / "+b.length+"</span>":"–"}</b><span>Ma place</span></div>
   </div>
  </div>
  ${(()=>{const lg=legend(id);return `<div class="acts" style="margin-top:14px"><button class="btn go-sm" data-start="${esc(id)}">Start</button>${lg?`<span class="pill legend">${av(lg.who,"sm")} Légende locale : ${esc(nameOf(lg.who))} · ${lg.n} passage${lg.n>1?"s":""}</span>`:""}</div>`})()}
  ${isR?`<div class="acts" style="margin-top:10px"><button class="like" data-like="${esc(id)}" aria-pressed="${myLikes().includes(id)}" ${!(online&&me)?"disabled":""}>${HEART}${likeCount(s)}</button><span class="pill">${drivers(s)} conducteur${drivers(s)>1?"s":""}</span><button class="btn alt sm" data-showroute="${esc(id)}">Voir sur la carte</button>${s.owner===me&&!s.demo?`<button class="del" data-delroute="${esc(id)}">Supprimer</button>`:""}</div>
  ${s.byLim?`<div class="blk"><h3>Limitations sur le parcours</h3>${limBars(byLim)}</div>`:""}`:""}
  <div class="blk">
   <div class="bh"><h3>Classement ${c==="all"?"général":esc(cat(c).n.toLowerCase())}</h3><div class="seg2 light" role="group" aria-label="Qui afficher"><button data-scope="all" aria-pressed="${st.scope==="all"}">Tout le monde</button><button data-scope="friends" aria-pressed="${st.scope==="friends"}">Mes amis</button></div></div>
   <div>${b.length?b.slice(0,10).map((e,i)=>row(e,i+1,s,top.t,worst)).join("")+(mine&&myPos>10?row(mine,myPos,s,top.t,worst):""):`<p class="empty">${st.scope==="friends"?"Aucun ami n’a encore de temps ici.":"Aucun temps ici pour l’instant. La place est libre."}</p>`}</div>
  </div>
  <form id="rec" class="blk" novalidate data-seg="${esc(id)}">
   <h3>Enregistrer un passage</h3>
   <div class="fields">
    <label for="fcat">Véhicule<select class="f" id="fcat">${CATS.map(x=>`<option value="${x.id}"${x.id===st.fcat?" selected":""}>${x.n}</option>`).join("")}</select></label>
    <label for="fm">Min<input id="fm" type="number" inputmode="numeric" min="0" max="300"></label>
    <label for="fs">Sec<input id="fs" type="number" inputmode="numeric" min="0" max="59"></label>
    <button class="btn" type="submit">Valider</button>
   </div>
   <div class="fields" style="align-items:center"><span class="chrono" id="chr">0:00</span><button class="btn alt" type="button" id="chb">Lancer le chrono</button></div>
   <p class="msg" id="msg"></p>
   <p class="rule">Passager : lance le chrono au départ, arrête-le à l’arrivée. Ou importe ton trajet GPS depuis la carte. Le temps légal tient compte de chaque limitation réelle.</p>
  </form>`;
}
function row(e,pos,s,best,worst){
 const w=Math.max(8,100-((e.t-best)/Math.max(1,worst-best))*80),k=cat(e.cat).c;
 return `<div class="row${e.who===me?" me":""}"><div class="pos">${pos}</div>${av(e.who)}<div class="who"><b>${esc(nameOf(e.who))}</b><small><span class="dot" style="background:${k}"></span> ${esc(cat(e.cat).n)} · ${kmh(s,e.t)} km/h</small>${e.demo?'<span class="tag">démo</span>':""}${e.who!==me&&isFriend(e.who)?'<span class="tag">ami</span>':""}</div><div class="tm">${fmt(e.t)}<small>${pos===1?"record":"+"+fmt(e.t-best)}</small></div><div class="bar"><i style="width:${w}%;background:${k}"></i></div></div>`;
}

// ---------- PARCOURS view
function renderRoutes(){
 if(st.route&&RB[st.route]){$("rview").innerHTML=`<button class="back" data-rback>← Tous les parcours</button>`+detail(st.route);return}
 const q=st.rq.toLowerCase();
 let L=Object.values(RB).filter(r=>!q||r.n.toLowerCase().includes(q)||nameOf(r.owner).toLowerCase().includes(q));
 const popRank=Object.values(RB).sort((a,b)=>pop(b)-pop(a)).map(r=>r.id);
 L.sort(st.rsort==="pop"?(a,b)=>pop(b)-pop(a):st.rsort==="new"?(a,b)=>b.ts-a.ts:(a,b)=>b.m-a.m);
 $("rview").innerHTML=`<div class="bh" style="margin-bottom:16px"><h2>Parcours</h2><a class="btn" href="#carte" data-newroute>Créer un parcours</a></div>
 <div class="bh" style="margin-bottom:18px"><div class="seg2 light" role="group" aria-label="Trier"><button data-rsort="pop" aria-pressed="${st.rsort==="pop"}">Populaires</button><button data-rsort="new" aria-pressed="${st.rsort==="new"}">Récents</button><button data-rsort="long" aria-pressed="${st.rsort==="long"}">Plus longs</button></div>
 <label for="rq" class="sr">Chercher un parcours</label><input id="rq" class="search" type="search" placeholder="Chercher un parcours ou un auteur" value="${esc(st.rq)}" style="max-width:340px" autocomplete="off"></div>
 <div class="rgrid">${L.map(r=>{const k=hue(r.id),pr=popRank.indexOf(r.id)+1,top=board(r.id,"all")[0];
  return `<article class="rc">${pr<=3&&st.rsort==="pop"?`<span class="rank">N° ${pr}</span>`:""}<button class="shp" data-openroute="${esc(r.id)}" aria-label="Ouvrir ${esc(r.n)}">${thumb(r.id,k,150)}</button>
  <div class="bd"><h3>${esc(r.n)}</h3><div class="by">${av(r.owner,"sm")}${esc(nameOf(r.owner))}${r.demo?' <span class="tag">démo</span>':""} · ${ago(r.ts)}</div>
  <div class="kpis" style="grid-template-columns:repeat(3,minmax(0,1fr))"><div><b>${km(r)}</b><span>km</span></div><div><b>${fmt(r.tl)}</b><span>Temps légal</span></div><div><b>${top?fmt(top.t):"–"}</b><span>Record</span></div></div>
  <div class="ft"><button class="like" data-like="${esc(r.id)}" aria-pressed="${myLikes().includes(r.id)}" aria-label="J’aime" ${!(online&&me)?"disabled":""}>${HEART}${likeCount(r)}</button><span class="pill">${drivers(r)} conducteur${drivers(r)>1?"s":""}</span><button class="btn alt sm" data-openroute="${esc(r.id)}" style="margin-left:auto">Classement</button></div></div></article>`}).join("")||'<p class="empty">Aucun parcours trouvé.</p>'}</div>
 <p class="foot">Popularité = j’aime et nombre de conducteurs ayant un temps. Les parcours et compteurs marqués « démo » sont fictifs.</p>`;
 if(st.rqf){const f=$("rq");f.focus();f.setSelectionRange(f.value.length,f.value.length)}
}

// ---------- CLASSEMENTS view (tronçons + ville)
function renderClass(){
 const tabs=`<div class="bh" style="margin-bottom:18px"><h2>Classements</h2><div class="seg2 light" role="group" aria-label="Classement"><button data-sub="troncons" aria-pressed="${st.sub==="troncons"}">Tronçons</button><button data-sub="ville" aria-pressed="${st.sub==="ville"}">Le plus rapide de la ville</button></div></div>`;
 if(st.sub==="ville"){$("tview").innerHTML=tabs+cityHTML();return}
 if(!st.seg||!TB[st.seg])st.seg=T[0].id;
 $("tview").innerHTML=tabs+`<div class="pick"><label for="tsel">Tronçon<select class="f" id="tsel">${T.map(s=>`<option value="${s.id}"${s.id===st.seg?" selected":""}>${esc(s.n)} · ${km(s)} km</option>`).join("")}</select></label><button class="btn alt sm" data-showtr>Voir sur la carte</button></div>`+detail(st.seg);
}
function cityHTML(){
 const tot={};for(const c of CATS)for(const r of cityRank(c.id)){tot[r.who]=tot[r.who]||{...r,p:0};tot[r.who].p+=r.p}
 const all=Object.values(tot).sort((a,b)=>b.p-a.p),king=all[0],myRank=me?all.findIndex(x=>x.who===me)+1:0;
 const order=st.cat==="all"?CATS:[cat(st.cat),...CATS.filter(x=>x.id!==st.cat)];
 return `<p class="muted" style="max-width:62ch;margin:0">Sur chacun des ${T.length} tronçons, les 8 premiers de chaque catégorie marquent 10, 8, 6, 5, 4, 3, 2 et 1 points.${myRank?` Tu es <b style="color:var(--c)">${myRank}<sup>e</sup></b> sur ${all.length}.`:""}</p>
 ${king?`<div class="king"><div class="crown"><svg width="38" height="38" viewBox="0 0 40 40" aria-hidden="true"><path d="M5 30 L8 11 L16 20 L20 7 L24 20 L32 11 L35 30 Z" fill="#fff"/></svg></div>${av(king.who,"lg")}<div><b>${esc(nameOf(king.who))}</b><span class="muted">Roi de La Rochelle · ${king.p} points · ${esc(cat(king.cat).n)}${DEMO[king.who]?" · démo":""}</span></div></div>`:""}
 <div class="pods">${order.map(c=>{const r=cityRank(c.id).slice(0,5),mx=r[0]?.p||1;
  return `<div class="pod" style="--k:${c.c}"><h3><span class="dot" style="background:${c.c};width:12px;height:12px"></span>${c.n}</h3>${r.length?`<ol>${r.map(x=>`<li class="${x.who===me?"me":""}"><span>${esc(nameOf(x.who))}</span><span>${x.p} pts</span><span class="b"><i style="width:${x.p/mx*100}%"></i></span></li>`).join("")}</ol>`:"<p>Personne pour l’instant.</p>"}</div>`}).join("")}</div>`;
}

// ---------- FEED
function renderFeed(){
 const keep=st.feed==="friends"?new Set([me,...friends()]):null;
 const ev=efforts().filter(e=>!keep||keep.has(e.who)).sort((a,b)=>(b.last||b.ts)-(a.last||a.ts)).slice(0,30);
 const MED=["#f5b301","#a7b0ba","#c97a3d"];
 $("fview").innerHTML=`<div class="bh" style="max-width:680px;margin:0 auto 16px"><h2>Fil d’activité</h2><div class="seg2 light" role="group" aria-label="Fil"><button data-feed="all" aria-pressed="${st.feed==="all"}">Tout le monde</button><button data-feed="friends" aria-pressed="${st.feed==="friends"}">Mes amis</button></div></div>
 <div class="feed">${ev.length?ev.map(e=>{const s=SEG(e.seg),b=board(e.seg,e.cat),p=b.findIndex(x=>x.who===e.who&&x.cat===e.cat)+1,k=cat(e.cat).c,isR=!!RB[e.seg],kd=kudosOf(e),mine=myKudos().includes(akey(e)),lg=legend(e.seg);
  return `<article class="act"><div class="h">${av(e.who)}<div><b>${esc(nameOf(e.who))}</b>${e.demo?' <span class="tag">démo</span>':""}<small>${ago(e.last||e.ts)} · La Rochelle · <span class="dot" style="background:${k}"></span> ${esc(cat(e.cat).n)}</small></div></div>
  <h3 class="at">${esc(s.n)} <span class="tag">${isR?"Parcours":"Tronçon"}</span></h3>
  <div class="row3"><div><span>Temps</span><b>${fmt(e.t)}</b></div><div><span>Moyenne</span><b>${kmh(s,e.t)} km/h</b></div><div><span>Distance</span><b>${km(s)} km</b></div></div>
  ${p<=3||lg?.who===e.who||(e.n||1)>1?`<div class="ach">${p<=3?`<span class="medal" style="--m:${MED[p-1]}">${p}</span>${p===1?"Record du tronçon":p===2?"2e temps":"3e temps"} en ${esc(cat(e.cat).n.toLowerCase())}`:""}${lg?.who===e.who?`<span class="pill legend">Légende locale</span>`:""}${(e.n||1)>1?`<span class="muted">${e.n} passages</span>`:""}</div>`:""}
  <button class="mapbtn" ${isR?`data-openroute="${esc(s.id)}"`:`data-opentr="${s.id}"`} aria-label="Ouvrir ${esc(s.n)}">${thumb(s.id,k)}</button>
  <div class="ft"><button class="kudo" data-kudo="${esc(akey(e))}" aria-pressed="${mine}" ${!(online&&me)||e.who===me?"disabled":""}><svg viewBox="0 0 24 24" fill="currentColor"><path d="M2 21h4V9H2v12zm20-11a2 2 0 0 0-2-2h-6.3l1-4.6v-.3c0-.4-.2-.8-.4-1.1L13.2 1 6.6 7.6c-.4.4-.6.9-.6 1.4V19a2 2 0 0 0 2 2h9c.8 0 1.5-.5 1.8-1.2l3-7.1c.1-.2.2-.5.2-.7v-2z"/></svg>${kd?kd+" bravo"+(kd>1?"s":""):"Bravo"}</button><span class="muted" style="margin-left:auto;font-size:14px">Place ${p} / ${b.length}</span></div></article>`}).join(""):`<p class="empty">${st.feed==="friends"?"Pas encore d’activité de tes amis.":"Pas encore d’activité."}</p>`}</div>`;
}

// ---------- FRIENDS
function person(id,sub,btns){return `<div class="person">${av(id)}<div><b>${esc(nameOf(id))}${DEMO[id]?' <span class="tag">démo</span>':""}</b><small>${sub}</small></div>${btns}</div>`}
function stat(id){const e=efforts().filter(x=>x.who===id);const rec=T.filter(s=>CATS.some(c=>board(s.id,c.id)[0]?.who===id)).length;return `${e.length} passage${e.length>1?"s":""} · ${rec} record${rec>1?"s":""}`}
function renderFriends(){
 const box=$("aview");
 if(!online||!me){box.innerHTML=`<h2>Amis</h2><p class="empty" style="margin-top:10px">Ouvre l’app sur claude.ai, connecté à ton compte, pour ajouter des amis.</p>`;return}
 const q=st.q||"",fr=friends(),inc=incoming(),se=sent(),sug=Object.keys(DEMO).filter(id=>!myAdds().includes(id)).slice(0,6);
 const btn=id=>myAdds().includes(id)?`<button class="btn alt sm" data-unf="${esc(id)}">${isFriend(id)?"Retirer":"Annuler"}</button>`:`<button class="btn sm" data-add="${esc(id)}">Ajouter</button>`;
 const ql=q.toLowerCase(),found=q?[...hits.filter(h=>h.id!==me).map(h=>h.id),...Object.keys(DEMO).filter(id=>DEMO[id].name.toLowerCase().includes(ql))]:[];
 box.innerHTML=`<div class="fr"><div><h2>Amis</h2>
  <div style="margin-top:16px"><label for="fq" class="sr">Chercher quelqu’un</label><input id="fq" class="search" type="search" placeholder="Chercher un conducteur par son nom" value="${esc(q)}" autocomplete="off"></div>
  <div class="people">${q?(found.length?found.slice(0,12).map(id=>person(id,stat(id),btn(id))).join(""):'<p class="empty">Personne avec ce nom.</p>'):""}</div>
  ${inc.length?`<h3 class="sec">Demandes reçues <span class="badge">${inc.length}</span></h3><div class="people">${inc.map(id=>person(id,stat(id),`<button class="btn sm" data-add="${esc(id)}">Accepter</button><button class="btn alt sm" data-ign="${esc(id)}">Ignorer</button>`)).join("")}</div>`:""}
  <h3 class="sec">Mes amis · ${fr.length}</h3><div class="people">${fr.length?fr.map(id=>person(id,stat(id),btn(id))).join(""):'<p class="empty">Pas encore d’amis. Cherche quelqu’un ou ajoute une suggestion.</p>'}</div>
  ${se.length?`<h3 class="sec">Demandes envoyées</h3><div class="people">${se.map(id=>person(id,"En attente de réponse",btn(id))).join("")}</div>`:""}</div>
 <div><h3 class="sec" style="margin-top:6px">Suggestions</h3><p class="muted" style="margin:0 0 6px;font-size:14px">Pilotes démo actifs à La Rochelle. Ils acceptent tout de suite.</p>
  <div class="people">${sug.map(id=>person(id,esc(cat(DEMO[id].cat).n)+" · "+stat(id),btn(id))).join("")||'<p class="empty">Tu as ajouté toutes les suggestions.</p>'}</div></div></div>`;
 if(st.qf){const f=$("fq");f.focus();f.setSelectionRange(f.value.length,f.value.length)}
}
async function setSocial(patch){
 const cur={add:myAdds(),ign:social[me]?.ign||[],likes:myLikes(),kudos:myKudos().slice(-400),...patch};social[me]=cur;render();
 try{await db.doc("social/"+me).set(cur)}catch(e){}
}

// ---------- PROFILE
function renderProfile(){
 const mine=efforts().filter(e=>e.who===me&&me);
 const recs=me?T.flatMap(s=>CATS.filter(c=>board(s.id,c.id)[0]?.who===me)):[];
 const tot={};for(const c of CATS)for(const r of cityRank(c.id))tot[r.who]=(tot[r.who]||0)+r.p;
 const veh=shared[me]?.veh||st.fcat,myR=Object.values(RB).filter(r=>r.owner===me&&me);
 $("pview").innerHTML=`<div class="ph">${me?av(me,"lg"):'<span class="av lg" style="background:#9ba0a8">?</span>'}<div><h2>${esc(me?nameOf(me):"Invité")}</h2><span class="muted">La Rochelle · ${esc(cat(veh).n)}</span></div></div>
 <div class="tiles">
  <div class="tile"><b>${mine.length}</b><span>Passages</span></div>
  <div class="tile" style="--k:#ffc21a"><b>${recs.length}</b><span>Records détenus</span></div>
  <div class="tile" style="--k:#7a4dff"><b>${myR.length}</b><span>Parcours créés</span></div>
  <div class="tile" style="--k:#2e6bff"><b>${friends().length}</b><span>Amis</span></div>
  <div class="tile" style="--k:#00a88a"><b>${me?tot[me]||0:0}</b><span>Points ville</span></div>
 </div>
 <h3 style="margin-bottom:10px">Défis</h3><div class="badges">${challenges(mine,recs,myR).map(c=>`<div class="bdg${c.v>=c.g?" won2":""}" style="--k:${c.k}"><span class="ic">${c.i}</span><div><b>${c.n}</b><small>${c.d}</small><span class="pb"><i style="width:${Math.min(100,c.v/c.g*100)}%"></i></span><small>${Math.min(c.v,c.g)} / ${c.g}${c.v>=c.g?" · obtenu":""}</small></div></div>`).join("")}</div>
 ${me&&db?`<div class="fields" style="margin:22px 0"><label for="veh">Mon véhicule par défaut<select class="f" id="veh" style="background:var(--soft)">${CATS.map(x=>`<option value="${x.id}"${x.id===veh?" selected":""}>${x.n}</option>`).join("")}</select></label></div>`:""}
 <h3 style="margin:26px 0 8px">Mes parcours</h3>
 ${myR.length?`<div class="people">${myR.map(r=>`<div class="person"><div><b>${esc(r.n)}</b><small>${km(r)} km · ${likeCount(r)} j’aime · ${drivers(r)} conducteur${drivers(r)>1?"s":""}</small></div><button class="btn alt sm" data-openroute="${esc(r.id)}">Ouvrir</button></div>`).join("")}</div>`:'<p class="empty">Aucun parcours. Crée-en un depuis la carte.</p>'}
 <h3 style="margin:26px 0 8px">Mes meilleurs temps</h3>
 ${!online?'<p class="empty">Ouvre l’app sur claude.ai, connecté, pour enregistrer et partager tes temps.</p>':mine.length?`<div class="scroll"><table class="stack"><thead><tr><th>Tronçon ou parcours</th><th>Véhicule</th><th class="r">Temps</th><th class="r">Moyenne</th><th class="r">Place</th><th></th></tr></thead><tbody>${mine.sort((a,b)=>b.ts-a.ts).map(e=>{const s=SEG(e.seg),b=board(e.seg,e.cat),p=b.findIndex(x=>x.who===me)+1;
  return `<tr><td>${esc(s.n)}</td><td><span class="dot" style="background:${cat(e.cat).c};margin-right:6px"></span>${esc(cat(e.cat).n)}</td><td class="r"><b>${fmt(e.t)}</b></td><td class="r">${kmh(s,e.t)} km/h</td><td class="r">${p===1?'<span class="won">1er</span>':p+" / "+b.length}</td><td class="r"><button class="del" data-k="${esc(e.seg+"|"+e.cat)}">Retirer</button></td></tr>`}).join("")}</tbody></table></div>`:'<p class="empty">Aucun passage pour l’instant.</p>'}
 <p class="foot">Le temps légal est indiqué à titre de repère : c’est le temps en roulant pile aux limitations réelles. Les itinéraires respectent les sens uniques connus. Les pilotes et parcours marqués « démo » sont fictifs. Rues et limitations : OpenStreetMap via Overture Maps. ${esc(statusTxt)}</p>`;
}

function challenges(mine,recs,myR){
 const ic=d=>`<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
 const kd=mine.reduce((a,e)=>a+kudosOf(e),0),passes=mine.reduce((a,e)=>a+(e.n||1),0);
 return [
  {n:"Explorateur",d:"Rouler sur 5 tronçons différents",g:5,v:new Set(mine.filter(e=>TB[e.seg]).map(e=>e.seg)).size,k:"#0aa5e0",i:ic('<circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2 5-5 2 2-5z"/>')},
  {n:"Fidèle",d:"Compter 25 passages",g:25,v:passes,k:"#00a88a",i:ic('<path d="M4 12a8 8 0 1 0 3-6.2"/><path d="M4 4v4h4"/>')},
  {n:"Roi du bitume",d:"Détenir un record",g:1,v:recs.length,k:"#f5b301",i:ic('<path d="M3 18 5 7l5 5 2-7 2 7 5-5 2 11z"/>')},
  {n:"Bâtisseur",d:"Créer 2 parcours",g:2,v:myR.length,k:"#7a4dff",i:ic('<circle cx="6" cy="18" r="2.5"/><circle cx="18" cy="6" r="2.5"/><path d="M8 17c6 0 2-9 8-10"/>')},
  {n:"Sociable",d:"Avoir 3 amis",g:3,v:friends().length,k:"#2e6bff",i:ic('<circle cx="9" cy="8" r="3.5"/><path d="M3 20c0-3.5 2.7-5.5 6-5.5s6 2 6 5.5"/><path d="M17 11h5M19.5 8.5v5"/>')},
  {n:"Populaire",d:"Recevoir 10 bravos",g:10,v:kd,k:"#e8175d",i:ic('<path d="M7 11v9H4v-9zM7 11l4-8c1.5 0 2.5 1 2.2 2.6L12.6 9H19a2 2 0 0 1 2 2.3l-1.2 7A2 2 0 0 1 17.8 20H7"/>')}];
}

// ---------- actions
async function saveBest(entries){ // entries: [[segId,cat,t]]
 const cur={...(shared[me]?.best||{})};let n=0;
 for(const [seg,c,t] of entries){const k=seg+"|"+c,o=cur[k],better=!o||o.t>t;
  cur[k]={t:better?Math.round(t):o.t,at:better?today():o.at,ts:better?Date.now():o.ts,n:(o?Math.max(1,+o.n||1):0)+1,last:Date.now()};if(better)n++}
 const doc={...(shared[me]||{}),best:cur};await db.doc("efforts/"+me).set(doc);shared[me]=doc;return n;
}
async function save(form){
 const id=form.dataset.seg,s=SEG(id),c=$("fcat").value,m=+$("fm").value||0,sec=+$("fs").value||0,t=m*60+sec;
 const msg=(x,ok)=>{const e=$("msg");e.textContent=x;e.className="msg "+(ok?"good":"bad")};
 if(t<=0||sec>59)return msg("Saisis un temps valide (minutes et secondes).");
  if(!db||!me)return msg("Connecte-toi sur claude.ai pour enregistrer tes temps.");
 const old=shared[me]?.best?.[id+"|"+c];
 try{const n=await saveBest([[id,c,t]]);render();msg(n?`Record perso : ${fmt(t)}. Place ${board(id,c).findIndex(e=>e.who===me)+1}.`:`Passage compté. Ton record reste ${fmt(old.t)}.`,true)}catch(e){msg("Enregistrement refusé : il faut pouvoir contribuer à cette page.")}
}
async function saveRoute(S,name,src){
 const r={id:"r-"+Date.now().toString(36)+Math.floor(Math.random()*1e4).toString(36),n:name.slice(0,60),p:S.p,m:S.m,tl:S.tl,t8:S.t8,lims:S.lims,lim:S.lim,byLim:S.byLim,ts:Date.now(),src};
 const list=[...((routesDb[me]?.list)||[]),r].slice(-40);
 await db.doc("routes/"+me).set({list});routesDb[me]={list};syncRoutes();return r;
}

// ---------- events
function go(v){if(v==="troncons"||v==="ville"){st.sub=v;v="classements"}if(!VIEWS.some(x=>x[0]===v))v="carte";st.view=v;render();if(v==="carte")requestAnimationFrame(resize);$("v-"+v).scrollTop=0}
addEventListener("hashchange",()=>go(location.hash.slice(1)));
document.addEventListener("change",e=>{
 const id=e.target.id;
 if(id==="fcat"){st.fcat=e.target.value;const m=$("fm").value,s=$("fs").value;render();$("fm").value=m;$("fs").value=s}
 if(id==="gcat"){st.fcat=e.target.value;renderMapUI()}
 if(id==="rcat"&&st.run){st.run.cat=e.target.value;st.fcat=e.target.value;renderMapUI()}
 if(id==="tsel"){st.seg=e.target.value;renderClass()}
 if(id==="veh"&&db&&me){st.fcat=e.target.value;const d={...(shared[me]||{best:{}}),veh:e.target.value};shared[me]=d;db.doc("efforts/"+me).set(d).catch(()=>{});renderProfile()}
});
let qt=0;
document.addEventListener("input",e=>{
 if(e.target.id==="rq"){st.rq=e.target.value;st.rqf=1;renderRoutes()}
 if(e.target.id==="pq"){st.pq=e.target.value;renderMapUI();const f=$("pq");f.focus();f.setSelectionRange(f.value.length,f.value.length)}
 if(e.target.id==="fq"){st.q=e.target.value;st.qf=1;clearTimeout(qt);qt=setTimeout(async()=>{try{hits=st.q?(await user?.search?.(st.q))||[]:[];for(const h of hits)if(h.name)names[h.id]=h.name}catch(err){hits=[]}renderFriends()},250)}
});
document.addEventListener("focusout",e=>{if(e.target.id==="fq")st.qf=0;if(e.target.id==="rq")st.rqf=0});
document.addEventListener("click",async e=>{
 const t=e.target.closest("button,a");if(!t)return;const d=t.dataset;
 if(d.c){st.cat=d.c;if(st.cat!=="all")st.fcat=st.cat;render();return}
 if(t.id==="fab"){if(st.seg||st.showRoute)startRun(st.seg||st.showRoute);else{st.picking=true;renderMapUI()}return}
 if(d.unpick!==undefined){st.picking=false;renderMapUI();return}
 if(d.start){startRun(d.start);return}
 if(d.rgo!==undefined){const r=st.run;r.phase="running";r.t0=Date.now();clearInterval(runTimer);runTimer=setInterval(()=>{const c=$("runclock");if(c)c.textContent=fmt((Date.now()-r.t0)/1000)},200);try{wake=await navigator.wakeLock?.request("screen")}catch(e){}renderMapUI();return}
 if(d.rstop!==undefined){const r=st.run;r.t=Math.round((Date.now()-r.t0)/1000);r.phase="done";clearInterval(runTimer);renderMapUI();return}
 if(d.rcancel!==undefined){clearInterval(runTimer);st.run.phase="ready";renderMapUI();return}
 if(d.rquit!==undefined){endRun();return}
 if(d.rsave!==undefined){const r=st.run,m=$("runmsg");try{const n=await saveBest([[r.id,r.cat,r.t]]);const pos=board(r.id,r.cat).findIndex(e=>e.who===me)+1;t.disabled=true;m.textContent=(n?"Record perso enregistré":"Passage compté")+` · place ${pos}.`;m.className="msg good"}catch(err){m.textContent="Enregistrement refusé.";m.className="msg bad"}return}
 if(d.kudo){const K=myKudos();setSocial({kudos:K.includes(d.kudo)?K.filter(x=>x!==d.kudo):[...K,d.kudo]});return}
 if(d.mode){st.mode=d.mode;st.picking=false;st.seg=null;st.showRoute=null;planMsg="";renderMapUI();return}
 if(d.close!==undefined){st.seg=null;st.showRoute=null;renderMapUI();return}
 if(d.undo!==undefined){plan.wp.pop();plan.legs.pop();planMsg="";renderMapUI();return}
 if(d.clear!==undefined){plan={wp:[],legs:[]};planMsg="";renderMapUI();return}
 if(d.saveroute!==undefined){const S=planSummary(),nm=($("rname").value||"").trim();const m=$("rmsg");
  if(!nm){m.textContent="Donne un nom au parcours.";m.className="msg bad";return}
  try{const r=await saveRoute(S,nm,"plan");plan={wp:[],legs:[]};st.mode="explore";st.route=r.id;location.hash="parcours"}catch(err){m.textContent="Enregistrement refusé : il faut pouvoir contribuer à cette page.";m.className="msg bad"}return}
 if(d.gpx!==undefined){$("gpxf").click();return}
 if(d.gsample!==undefined){gps=analyse(sampleTrack(),true);gpsMsg="";fitTo(bbox(gps.p,[1e9,1e9,-1e9,-1e9]));renderMapUI();return}
 if(d.gclose!==undefined){gps=null;renderMapUI();return}
 if(d.gsave!==undefined){const ok=gps.found.filter(f=>f.t>0);const m=$("gmsg");
  try{const n=await saveBest(ok.map(f=>[f.s.id,st.fcat,f.t]));render();const m2=$("gmsg");m2.textContent=n?`${n} temps enregistré${n>1?"s":""}.`:"Tes records actuels sont déjà meilleurs.";m2.className="msg good"}catch(err){m.textContent="Enregistrement refusé.";m.className="msg bad"}return}
 if(d.g2route!==undefined){const g=gps;const p=[];for(let i=0;i<g.p.length;i+=2)if(!p.length||Math.hypot(g.p[i]-p[p.length-2],g.p[i+1]-p[p.length-1])>12)p.push(g.p[i],g.p[i+1]);
  const S=summarize(p,g.dist,g.tl,g.t8,g.byLim);try{const r=await saveRoute(S,"Trajet du "+new Date().toLocaleDateString("fr-FR"),"gps");gps=null;st.mode="explore";st.route=r.id;location.hash="parcours"}catch(err){const m=$("gmsg");m.textContent="Enregistrement refusé.";m.className="msg bad"}return}
 if(d.opentr){st.seg=d.opentr;st.sub="troncons";location.hash==="#classements"?render():location.hash="classements";return}
 if(d.openroute){st.route=d.openroute;location.hash==="#parcours"?render():location.hash="parcours";$("v-parcours").scrollTop=0;return}
 if(d.rback!==undefined){st.route=null;renderRoutes();return}
 if(d.newroute!==undefined){st.mode="plan";st.route=null;return}
 if(d.showroute){st.mode="explore";st.seg=null;st.showRoute=d.showroute;location.hash="carte";setTimeout(()=>{fitTo(bbox(RB[d.showroute].p,[1e9,1e9,-1e9,-1e9]));renderMapUI()},40);return}
 if(d.showtr!==undefined){st.mode="explore";st.showRoute=null;location.hash="carte";setTimeout(()=>{fitTo(bbox(TB[st.seg].p,[1e9,1e9,-1e9,-1e9]),1.2);renderMapUI()},40);return}
 if(d.rsort){st.rsort=d.rsort;renderRoutes();return}
 if(d.sub){st.sub=d.sub;renderClass();return}
 if(d.scope){st.scope=d.scope;render();return}
 if(d.feed){st.feed=d.feed;renderFeed();return}
 if(d.like){const L=myLikes();setSocial({likes:L.includes(d.like)?L.filter(x=>x!==d.like):[...L,d.like]});return}
 if(d.delroute){const list=(routesDb[me]?.list||[]).filter(r=>r.id!==d.delroute);routesDb[me]={list};syncRoutes();st.route=null;render();db.doc("routes/"+me).set({list}).catch(()=>{});return}
 if(t.id==="chb"){chrono?stopChrono(true):startChrono();return}
 if(d.add){setSocial({add:[...new Set([...myAdds(),d.add])]});return}
 if(d.unf){setSocial({add:myAdds().filter(x=>x!==d.unf)});return}
 if(d.ign){setSocial({ign:[...(social[me]?.ign||[]),d.ign]});return}
 if(d.k&&t.classList.contains("del")){const best={...(shared[me]?.best||{})};delete best[d.k];const doc={...(shared[me]||{}),best};shared[me]=doc;render();db.doc("efforts/"+me).set(doc).catch(()=>{})}
});
document.addEventListener("submit",e=>{e.preventDefault();save(e.target)});
let chrono=null,t0=0;
function startChrono(){t0=Date.now();$("chb").textContent="Arrivé";chrono=setInterval(()=>{const c=$("chr");if(c)c.textContent=fmt((Date.now()-t0)/1000)},250)}
function stopChrono(fill){if(!chrono)return;clearInterval(chrono);chrono=null;const t=Math.round((Date.now()-t0)/1000);if(fill&&$("fm")){$("fm").value=Math.floor(t/60);$("fs").value=t%60;$("chb").textContent="Lancer le chrono"}}

// ---------- shared data
async function resolveNames(ids){try{const ps=await user?.profiles?.(ids.filter(i=>!DEMO[i]));for(const id of Object.keys(ps||{}))if(ps[id]?.name)names[id]=ps[id].name}catch(e){}}
async function connect(){
 const cl=window.claude;if(!cl?.use){statusTxt="Hors ligne : seuls les contenus démo sont affichés.";render();return}
 user=await cl.use("user");db=await cl.use("db");
 if(!db){statusTxt="Données partagées indisponibles ici.";render();return}
 online=true;try{me=await user?.id?.()}catch(e){}
 const timer=setTimeout(()=>{statusTxt="Les données partagées tardent à répondre."},10000);
 db.collection("efforts").onSnapshot(async snap=>{clearTimeout(timer);
  const next={};for(const d of snap.docs){const v=d.data();if(v&&typeof v.best==="object")next[d.id]={best:v.best,veh:v.veh}}
  shared=next;if(me&&shared[me]?.veh&&!st.fcatSet){st.fcat=shared[me].veh;st.fcatSet=1}
  await resolveNames(Object.keys(next));const n=Object.keys(next).length;statusTxt=`${n} conducteur${n>1?"s":""} inscrit${n>1?"s":""}.`;render()},()=>{statusTxt="Lecture refusée."});
 db.collection("social").onSnapshot(async snap=>{
  const next={};for(const d of snap.docs){const v=d.data();if(v)next[d.id]={add:Array.isArray(v.add)?v.add.map(String):[],ign:Array.isArray(v.ign)?v.ign.map(String):[],likes:Array.isArray(v.likes)?v.likes.map(String):[],kudos:Array.isArray(v.kudos)?v.kudos.map(String):[]}}
  social=next;await resolveNames(Object.keys(next));render()},()=>{});
 db.collection("routes").onSnapshot(async snap=>{
  const next={};for(const d of snap.docs){const v=d.data();if(v&&Array.isArray(v.list))next[d.id]={list:v.list}}
  routesDb=next;syncRoutes();await resolveNames(Object.keys(next));render()},()=>{});
 render();
}

// ---------- boot
async function boot(d){
 if(d&&typeof d==="object")for(const k of ["cat","seg","fcat","scope","feed","mode","sub","rsort"])if(d[k])st[k]=d[k];
 let h=location.hash.slice(1);if(h==="troncons"||h==="ville"){st.sub=h;h="classements"}st.view=VIEWS.some(x=>x[0]===h)?h:"carte";renderShell();
 try{const r=await fetch("map.json");M=await r.json()}catch(e){$("v-carte").insertAdjacentHTML("beforeend",'<p class="empty" style="position:absolute;inset:40% 0 auto;text-align:center">Impossible de charger la carte.</p>');return}
 T=M.tron;TB=Object.fromEntries(T.map(s=>[s.id,s]));if(st.seg&&!TB[st.seg])st.seg=null;
 buildGraph();makeDemo();buildPaths();
 if(Array.isArray(d?.plan)){plan.wp=d.plan.filter(n=>n>=0&&n<M.nodes);rebuildLegs()}
 render();resize();connect();
}
window.claude?.hot?.ready?window.claude.hot.ready(boot):boot(window.claude?.hot?.data??{});
}
