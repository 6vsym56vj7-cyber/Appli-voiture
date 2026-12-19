"use strict";
// Tronçon GPS — chrono automatique sur les tronçons de La Rochelle.
// Départ déclenché au franchissement de la ligne A, arrivée au franchissement de la ligne B.
const $ = s => document.querySelector(s);
const cv = $("#map"), cx = cv.getContext("2d");
const Q = new URLSearchParams(location.search);
const GATE = 25;          // demi-largeur des lignes de départ / arrivée (m)
const MAX_ACC = 40;       // précision GPS maximale acceptée (m)
const COVER = 0.85;       // part du tronçon à suivre pour valider l'arrivée
const CAT = {citadine:"#ff5a4f",berline:"#2e6bff",suv:"#00a88a",sportive:"#e8175d",electrique:"#0aa5e0",moto:"#ff8a00",utilitaire:"#7a4dff",pl:"#d99a00"};
const CATN = {citadine:"Citadine",berline:"Berline",suv:"SUV",sportive:"Sportive",electrique:"Électrique",moto:"Moto",utilitaire:"Utilitaire",pl:"Poids lourd"};

let M = null, T = [], LG = null;
let V = {x:5000, y:3500, s:0.15};
let follow = true, pos = null, lastFix = null;
let mode = "home", tab = "troncons", sel = null, query = "";
let cat = localStorage.getItem("tg.cat") || "berline";
let track = [], run = null, result = null, watchId = null, wake = null, tick = null;

/* ---------- utils ---------- */
const fmt = s => { if (s == null || !isFinite(s)) return "–"; s = Math.max(0, s); const m = Math.floor(s / 60), r = s - m * 60; return m >= 60 ? `${Math.floor(m/60)}h${String(m%60).padStart(2,"0")}` : `${m}:${r.toFixed(1).padStart(4,"0")}`; };
const fmtClock = s => { s = Math.max(0, s); const m = Math.floor(s / 60), r = s - m * 60; return `${String(m).padStart(2,"0")}:${r.toFixed(1).padStart(4,"0")}`; };
const km = m => m >= 1000 ? (m/1000).toFixed(2).replace(".", ",") + " km" : Math.round(m) + " m";
const esc = s => String(s).replace(/[&<>"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const toXY = (lat, lon) => { const [lon0, lat0, KX, KY] = M.o; return {x:(lon - lon0) * KX, y:(lat0 - lat) * KY}; };
function toast(t){ const e = $("#toast"); e.textContent = t; e.classList.add("on"); clearTimeout(toast.h); toast.h = setTimeout(() => e.classList.remove("on"), 2600); }
function vibrate(p){ try { navigator.vibrate && navigator.vibrate(p); } catch(e){} }
function beep(f = 880, d = .18){ try { const a = beep.a || (beep.a = new (window.AudioContext || window.webkitAudioContext)()); const o = a.createOscillator(), g = a.createGain(); o.frequency.value = f; g.gain.value = .15; o.connect(g); g.connect(a.destination); o.start(); o.stop(a.currentTime + d); } catch(e){} }

/* ---------- données ---------- */
function limAt(x, y){
 const c = 60, gx = Math.floor(x / c), gy = Math.floor(y / c); let bd = 45, v = null;
 for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++){ const L = LG.get((gx+i) + "," + (gy+j)); if (!L) continue;
  for (let k = 0; k < L.length; k += 3){ const d = Math.hypot(L[k] - x, L[k+1] - y); if (d < bd){ bd = d; v = L[k+2]; } } }
 return v;
}
function prepTroncon(s){
 const p = s.p, n = p.length;
 // direction des lignes de départ/arrivée : ~30 m le long du tracé
 const dirAt = (i0, step) => { let i = i0, d = 0; while (i + step >= 0 && i + step < n - 1 && d < 30){ d += Math.hypot(p[i+step] - p[i], p[i+step+1] - p[i+1]); i += step; }
  const dx = p[i] - p[i0], dy = p[i+1] - p[i0+1], L = Math.hypot(dx, dy) || 1; return [dx / L, dy / L]; };
 const da = dirAt(0, 2), db = dirAt(n - 2, -2);
 s.A = {x:p[0], y:p[1], dx:da[0], dy:da[1]};
 s.B = {x:p[n-2], y:p[n-1], dx:-db[0], dy:-db[1]};
 // points de passage tous les ~50 m
 s.cp = []; let acc = 50;
 for (let i = 2; i < n; i += 2){ acc += Math.hypot(p[i] - p[i-2], p[i+1] - p[i-1]); if (acc >= 50){ s.cp.push([p[i], p[i+1]]); acc = 0; } }
}
async function load(){
 M = await (await fetch("map.json")).json();
 T = M.tron; T.forEach(prepTroncon);
 LG = new Map();
 M.roads.forEach(([c, p, lim]) => { if (!lim) return; for (let i = 0; i < p.length; i += 2){ const k = Math.floor(p[i]/60) + "," + Math.floor(p[i+1]/60); (LG.get(k) || LG.set(k, []).get(k)).push(p[i], p[i+1], lim); } });
 buildPaths();
 V = {x:M.w * .55, y:M.h * .45, s:Math.min(innerWidth / M.w, innerHeight / M.h) * 1.6};
 if (Q.get("t")){ const s = T.find(x => x.id === Q.get("t")); if (s) sel = s; }
 resize(); render(); if (sel) fitTo(sel);
}

/* ---------- carte ---------- */
let PATHS = null;
function buildPaths(){
 PATHS = [0,1,2,3,4,5,6].map(() => new Path2D());
 for (const [c, p, , ow] of M.roads){ if (ow === 9 && c === 5) continue; const P = PATHS[c]; P.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) P.lineTo(p[i], p[i+1]); }
 PATHS.w = new Path2D(); for (const [, r] of M.water){ PATHS.w.moveTo(r[0], r[1]); for (let i = 2; i < r.length; i += 2) PATHS.w.lineTo(r[i], r[i+1]); PATHS.w.closePath(); }
 PATHS.g = new Path2D(); for (const [, r] of M.green){ PATHS.g.moveTo(r[0], r[1]); for (let i = 2; i < r.length; i += 2) PATHS.g.lineTo(r[i], r[i+1]); PATHS.g.closePath(); }
 for (const s of T){ s.path = new Path2D(); s.path.moveTo(s.p[0], s.p[1]); for (let i = 2; i < s.p.length; i += 2) s.path.lineTo(s.p[i], s.p[i+1]); }
}
let DPR = 1;
function resize(){ DPR = Math.min(2, devicePixelRatio || 1); cv.width = innerWidth * DPR; cv.height = innerHeight * DPR; draw(); }
function sheetPad(){ const sh = $("#sheet"); if (innerWidth >= 760) return {l:sh.offsetWidth + 32, b:0}; return {l:0, b:sh.offsetHeight}; }
function fitTo(s){
 let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (let i = 0; i < s.p.length; i += 2){ x0 = Math.min(x0, s.p[i]); x1 = Math.max(x1, s.p[i]); y0 = Math.min(y0, s.p[i+1]); y1 = Math.max(y1, s.p[i+1]); }
 const pd = sheetPad(), W = innerWidth - pd.l - 60, H = innerHeight - pd.b - 140;
 V.s = Math.min(2, Math.max(.02, Math.min(W / (x1 - x0 + 1), H / (y1 - y0 + 1))));
 V.x = (x0 + x1) / 2 - (pd.l / 2) / V.s; V.y = (y0 + y1) / 2 + (pd.b / 2 - 30) / V.s; follow = false; draw();
}
function centerOnPos(){ if (!pos) return; const pd = sheetPad(); V.x = pos.x - (pd.l / 2) / V.s; V.y = pos.y + (pd.b / 2 - 30) / V.s; }
function draw(){
 if (!M) return;
 const w = cv.width, h = cv.height, s = V.s * DPR;
 if (follow && pos) centerOnPos();
 cx.setTransform(1,0,0,1,0,0); cx.fillStyle = "#f2f0ea"; cx.fillRect(0, 0, w, h);
 cx.setTransform(s, 0, 0, s, w / 2 - V.x * s, h / 2 - V.y * s);
 cx.fillStyle = "#d4ecc6"; cx.fill(PATHS.g); cx.fillStyle = "#a9d3f5"; cx.fill(PATHS.w);
 cx.lineCap = cx.lineJoin = "round";
 const W = [7, 6, 5, 4, 3, 2, 2], C = ["#ffcf6b","#ffe08f","#fff","#fff","#fff","#f0eee8","#fff"];
 for (let c = 6; c >= 0; c--){ cx.strokeStyle = "#d5d2c9"; cx.lineWidth = Math.max(W[c] + 1.6, (W[c] + 1.6) / V.s * .12); if (c < 5) cx.stroke(PATHS[c]); }
 for (let c = 6; c >= 0; c--){ cx.strokeStyle = C[c]; cx.lineWidth = Math.max(W[c], W[c] / V.s * .12); cx.stroke(PATHS[c]); }
 const px = 1 / s * DPR;
 for (const t of T){ if (t === sel) continue; cx.strokeStyle = "#2a4bff66"; cx.lineWidth = 4 * px; cx.stroke(t.path); }
 if (sel){
  cx.strokeStyle = "#fff"; cx.lineWidth = 11 * px; cx.stroke(sel.path);
  cx.strokeStyle = CAT[cat] || "#2a4bff"; cx.lineWidth = 7 * px; cx.stroke(sel.path);
  if (run && run.cpOk) for (let i = 0; i < sel.cp.length; i++) if (run.cpOk[i]){ cx.fillStyle = "#fff"; cx.beginPath(); cx.arc(sel.cp[i][0], sel.cp[i][1], 2.2 * px, 0, 7); cx.fill(); }
  gate(sel.A, "#00a88a", "A", px); gate(sel.B, "#16181c", "B", px);
 }
 if (track.length > 1){ cx.strokeStyle = "#ff3b30"; cx.lineWidth = 4 * px; cx.beginPath(); cx.moveTo(track[0].x, track[0].y); for (const q of track) cx.lineTo(q.x, q.y); cx.stroke(); }
 if (pos){
  cx.fillStyle = "#2a4bff22"; cx.beginPath(); cx.arc(pos.x, pos.y, Math.max(pos.acc || 0, 4 * px), 0, 7); cx.fill();
  cx.fillStyle = "#fff"; cx.beginPath(); cx.arc(pos.x, pos.y, 10 * px, 0, 7); cx.fill();
  cx.fillStyle = "#2a4bff"; cx.beginPath(); cx.arc(pos.x, pos.y, 7 * px, 0, 7); cx.fill();
 }
}
function gate(G, col, lab, px){
 const nx = -G.dy, ny = G.dx;
 cx.strokeStyle = col; cx.lineWidth = 3 * px; cx.setLineDash([5 * px, 4 * px]); cx.beginPath(); cx.moveTo(G.x - nx * GATE, G.y - ny * GATE); cx.lineTo(G.x + nx * GATE, G.y + ny * GATE); cx.stroke(); cx.setLineDash([]);
 cx.fillStyle = col; cx.beginPath(); cx.arc(G.x, G.y, 11 * px, 0, 7); cx.fill();
 cx.fillStyle = "#fff"; cx.font = `800 ${12 * px}px system-ui`; cx.textAlign = "center"; cx.textBaseline = "middle"; cx.fillText(lab, G.x, G.y + .5 * px);
}
// déplacement, zoom molette, pincement
(function(){
 const pts = new Map(); let last = null;
 cv.addEventListener("pointerdown", e => { cv.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); last = null; });
 cv.addEventListener("pointermove", e => { if (!pts.has(e.pointerId)) return; const old = pts.get(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]);
  if (pts.size === 1){ V.x -= (e.clientX - old[0]) / V.s; V.y -= (e.clientY - old[1]) / V.s; follow = false; }
  else if (pts.size === 2){ const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (last) zoom(d / last, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); last = d; }
  draw(); });
 const up = e => { pts.delete(e.pointerId); last = null; };
 cv.addEventListener("pointerup", up); cv.addEventListener("pointercancel", up);
 cv.addEventListener("wheel", e => { e.preventDefault(); zoom(Math.exp(-e.deltaY * .0015), e.clientX, e.clientY); draw(); }, {passive:false});
 function zoom(f, mx, my){ const wx = V.x + (mx - innerWidth / 2) / V.s, wy = V.y + (my - innerHeight / 2) / V.s; V.s = Math.min(3, Math.max(.03, V.s * f)); if (!follow){ V.x = wx - (mx - innerWidth / 2) / V.s; V.y = wy - (my - innerHeight / 2) / V.s; } }
})();
$("#me").onclick = () => { follow = true; if (!pos) startWatch(); draw(); };
addEventListener("resize", resize);

/* ---------- GPS ---------- */
function startWatch(){
 if (watchId != null || sim) return;
 if (!navigator.geolocation){ gpsState("bad", "Pas de GPS"); return; }
 gpsState("mid", "Recherche…");
 watchId = navigator.geolocation.watchPosition(p => onFix({lat:p.coords.latitude, lon:p.coords.longitude, acc:p.coords.accuracy, v:p.coords.speed, t:p.timestamp}),
  e => gpsState("bad", e.code === 1 ? "GPS refusé" : "GPS indisponible"), {enableHighAccuracy:true, maximumAge:0, timeout:20000});
}
function gpsState(k, t){ const g = $("#gps"); g.className = "gps " + k; g.querySelector("span").textContent = t; }
function onFix(f){
 if (!M) return;
 Object.assign(f, toXY(f.lat, f.lon));
 gpsState(f.acc <= 15 ? "ok" : f.acc <= MAX_ACC ? "mid" : "bad", `± ${Math.round(f.acc)} m`);
 if (f.v == null || f.v < 0){ f.v = lastFix && f.t > lastFix.t ? Math.hypot(f.x - lastFix.x, f.y - lastFix.y) / ((f.t - lastFix.t) / 1000) : 0; }
 pos = f;
 if (f.acc > MAX_ACC){ draw(); return; }
 const prev = lastFix; lastFix = f;
 if (mode === "armed" || mode === "run"){ track.push(f); }
 if (mode === "armed" && prev && sel){
  const c = cross(sel.A, prev, f);
  if (c){ run = {t0:c.t, idx:track.length - 1, cpOk:new Array(sel.cp.length).fill(false), vmax:0, dist:0, last:{x:c.x, y:c.y}}; mode = "run"; vibrate([80, 60, 80]); beep(988); toast("Top départ !"); render(); }
 } else if (mode === "run"){
  if (run.last) run.dist += Math.hypot(f.x - run.last.x, f.y - run.last.y); run.last = f; run.vmax = Math.max(run.vmax, f.v * 3.6);
  if (sel){
   sel.cp.forEach((c, i) => { if (!run.cpOk[i] && Math.hypot(c[0] - f.x, c[1] - f.y) < 40) run.cpOk[i] = true; });
   const cov = run.cpOk.filter(Boolean).length / Math.max(1, sel.cp.length);
   const c = prev && cross(sel.B, prev, f);
   if (c && cov >= COVER){ finish(c.t); return; }
  }
 }
 updateLive(); draw();
}
// franchissement d'une ligne (porte) entre deux positions : renvoie l'instant interpolé
function cross(G, a, b){
 const sa = (a.x - G.x) * G.dx + (a.y - G.y) * G.dy, sb = (b.x - G.x) * G.dx + (b.y - G.y) * G.dy;
 if (!(sa <= 0 && sb > 0)) return null;
 const f = sa === sb ? 0 : -sa / (sb - sa), x = a.x + (b.x - a.x) * f, y = a.y + (b.y - a.y) * f;
 const lat = Math.abs((x - G.x) * -G.dy + (y - G.y) * G.dx);
 if (lat > GATE) return null;
 return {t:a.t + (b.t - a.t) * f, x, y};
}

/* ---------- déroulé ---------- */
async function keepAwake(on){
 try { if (on && "wakeLock" in navigator && !wake){ wake = await navigator.wakeLock.request("screen"); wake.addEventListener("release", () => wake = null); } else if (!on && wake){ await wake.release(); wake = null; } } catch(e){}
}
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && (mode === "armed" || mode === "run")) keepAwake(true); });
function arm(){
 startWatch(); keepAwake(true); track = []; run = null; result = null;
 if (sel){ mode = "armed"; fitTo(sel); setTimeout(() => { follow = true; draw(); }, 2500); }
 else { mode = "run"; run = {t0:sim ? sim.clock : Date.now(), idx:0, vmax:0, dist:0, last:pos, free:true}; if (pos) track.push(pos); follow = true; beep(988); }
 if (sim) sim.go();
 clearInterval(tick); tick = setInterval(updateLive, 100);
 render();
}
function finish(t1){
 clearInterval(tick); keepAwake(false);
 const free = !sel;
 const now = t1 || (lastFix ? lastFix.t : Date.now());
 const t = (now - run.t0) / 1000;
 if (free){
  let dist = 0, vmax = 0; for (let i = 1; i < track.length; i++){ dist += Math.hypot(track[i].x - track[i-1].x, track[i].y - track[i-1].y); vmax = Math.max(vmax, track[i].v * 3.6); }
  result = {free:true, t, dist, vmax, found:detect(track)};
 } else {
  result = {free:false, t, dist:sel.m, vmax:run.vmax, seg:sel};
  const k = "tg.best." + sel.id + "|" + cat, b = +localStorage.getItem(k) || 0;
  result.prev = b || null; result.pb = !b || t < b; if (result.pb) localStorage.setItem(k, t);
  vibrate([120, 80, 120, 80, 200]); beep(1318, .3);
 }
 saveHist(); mode = "done"; render(); draw();
}
function abandon(){ clearInterval(tick); keepAwake(false); if (sim) sim.stop(); mode = "home"; run = null; track = []; render(); draw(); }
// détection des tronçons parcourus dans une trace (trajet libre)
function detect(tr){
 const out = [];
 for (const s of T){
  for (let i = 1; i < tr.length; i++){ const a = cross(s.A, tr[i-1], tr[i]); if (!a) continue;
   const ok = new Array(s.cp.length).fill(false);
   for (let j = i; j < tr.length; j++){
    s.cp.forEach((c, k) => { if (!ok[k] && Math.hypot(c[0] - tr[j].x, c[1] - tr[j].y) < 40) ok[k] = true; });
    const b = j > i && cross(s.B, tr[j-1], tr[j]);
    if (b){ if (ok.filter(Boolean).length / Math.max(1, s.cp.length) >= COVER) out.push({s, t:(b.t - a.t) / 1000}); break; }
   }
  }
 }
 return out;
}

/* ---------- historique & GPX ---------- */
function hist(){ try { return JSON.parse(localStorage.getItem("tg.hist") || "[]"); } catch(e){ return []; } }
function saveHist(){
 if (track.length < 2) return;
 const t0 = track[0].t;
 const h = hist(); h.unshift({id:"a" + Date.now(), ts:Date.now(), cat, n:result.free ? "Trajet libre" : result.seg.n, sid:result.free ? null : result.seg.id, t:result.t, dist:result.dist, vmax:result.vmax,
  found:(result.found || []).map(f => [f.s.n, f.t]), pts:track.map(q => [Math.round(q.lat * 1e6), Math.round(q.lon * 1e6), q.t - t0, Math.round(q.v * 10)]), t0});
 while (h.length > 40) h.pop();
 try { localStorage.setItem("tg.hist", JSON.stringify(h)); } catch(e){ h.length = Math.max(1, h.length >> 1); try { localStorage.setItem("tg.hist", JSON.stringify(h)); } catch(_){} }
 result.hid = h[0].id;
}
function gpx(a){
 const pts = a.pts.map(([la, lo, dt]) => `<trkpt lat="${(la/1e6).toFixed(6)}" lon="${(lo/1e6).toFixed(6)}"><time>${new Date(a.t0 + dt).toISOString()}</time></trkpt>`).join("\n");
 return `<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="Tronçon GPS" xmlns="http://www.topografix.com/GPX/1/1">\n<metadata><name>${esc(a.n)}</name><time>${new Date(a.t0).toISOString()}</time></metadata>\n<trk><name>${esc(a.n)}</name><type>${esc(a.cat)}</type><trkseg>\n${pts}\n</trkseg></trk>\n</gpx>\n`;
}
async function exportGpx(id){
 const a = hist().find(x => x.id === id); if (!a) return;
 const name = `troncon-${new Date(a.ts).toISOString().slice(0,16).replace(/[:T]/g, "-")}.gpx`;
 const file = new File([gpx(a)], name, {type:"application/gpx+xml"});
 try { if (navigator.canShare && navigator.canShare({files:[file]})){ await navigator.share({files:[file], title:a.n}); return; } } catch(e){ if (e.name === "AbortError") return; }
 const u = URL.createObjectURL(file), l = document.createElement("a"); l.href = u; l.download = name; document.body.appendChild(l); l.click(); l.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000);
 toast("GPX téléchargé — importez-le dans Tronçon");
}

/* ---------- interface ---------- */
function d2(s){ return pos ? Math.hypot(s.A.x - pos.x, s.A.y - pos.y) : null; }
function render(){
 const sh = $("#sheet");
 if (mode === "home"){
  const list = T.filter(s => !query || s.n.toLowerCase().includes(query.toLowerCase())).map(s => ({s, d:d2(s)})).sort((a, b) => (a.d ?? 1e9) - (b.d ?? 1e9) || a.s.n.localeCompare(b.s.n));
  const b = s => +localStorage.getItem("tg.best." + s.id + "|" + cat) || null;
  sh.innerHTML = `<div class="grab"></div>
   <div class="seg"><button data-tab="troncons" class="${tab === "troncons" ? "on" : ""}">Tronçon</button><button data-tab="libre" class="${tab === "libre" ? "on" : ""}">Trajet libre</button><button data-tab="hist" class="${tab === "hist" ? "on" : ""}">Historique</button></div>
   ${tab === "troncons" ? `
    <button class="start" id="go">${sel ? "START" : "Choisir"}</button>
    ${sel ? `<p class="big">${esc(sel.n)}</p><p class="sub" style="text-align:center">${km(sel.m)} · ${esc(sel.k || "")} · limite ${sel.lim} km/h</p>` : `<p class="sub" style="text-align:center">Choisissez un tronçon puis Start. Le chrono part tout seul en passant la ligne A et s'arrête à la ligne B.</p>`}
    <input type="search" id="q" placeholder="Rechercher un tronçon" value="${esc(query)}">
    <div class="list">${list.map(({s, d}) => `<button class="it ${s === sel ? "on" : ""}" data-sel="${s.id}"><span class="dot">${(s.m/1000).toFixed(1)}</span><span><b>${esc(s.n)}</b><small>${esc(s.k || "")} · ${s.lim} km/h${b(s) ? " · record " + fmt(b(s)) : ""}</small></span><span class="r">${d != null ? km(d) : ""}</span></button>`).join("")}</div>`
   : tab === "libre" ? `
    <button class="start" id="go">START</button>
    <p class="sub" style="text-align:center">Enregistre tout le trajet : distance, moyenne, vitesse max, et les tronçons traversés. Export GPX pour Tronçon.</p>`
   : histHtml()}
   <div class="note">Catégorie : <select id="cat" style="font:inherit;border:0;background:none;font-weight:700;color:${CAT[cat]}">${Object.keys(CAT).map(k => `<option value="${k}" ${k === cat ? "selected" : ""}>${CATN[k]}</option>`).join("")}</select>${sim ? " · mode simulation" : ""}</div>`;
 } else if (mode === "armed"){
  sh.innerHTML = `<div class="grab"></div><h2>${esc(sel.n)}</h2><p class="sub">Rendez-vous à la ligne de départ <b style="color:#00a88a">A</b>. Le chrono démarre automatiquement en la franchissant.</p>
   <button class="start wait" id="nop">EN ATTENTE</button>
   <div class="stats"><div class="st"><b id="ld">–</b><small>jusqu'à A</small></div><div class="st"><b id="lv">–</b><small>km/h</small></div><div class="st lim"><b id="ll">–</b><small>limite</small></div></div>
   <div class="row"><button class="btn r" id="ab">Annuler</button>${sim ? `<button class="btn" id="simgo">Simuler</button>` : ""}</div>`;
 } else if (mode === "run"){
  sh.innerHTML = `<div class="grab"></div><p class="sub" style="text-align:center;margin:0 0 6px">${sel ? esc(sel.n) : "Trajet libre"}</p>
   <div class="clock" id="clk">00:00.0</div>
   ${sel ? `<div class="bar"><i id="pg"></i></div>` : ""}
   <div class="stats"><div class="st"><b id="lv">–</b><small>km/h</small></div><div class="st lim"><b id="ll">–</b><small>limite</small></div><div class="st"><b id="ld">–</b><small>${sel ? "reste" : "distance"}</small></div></div>
   <div class="row">${sel ? `<button class="btn r" id="ab">Abandonner</button>` : `<button class="btn r" id="ab">Annuler</button><button class="btn p" id="stop">Arrivée</button>`}</div>`;
 } else if (mode === "done"){
  const r = result;
  sh.innerHTML = `<div class="grab"></div><p class="sub" style="text-align:center;margin:0">${r.free ? "Trajet libre" : esc(r.seg.n)} · <span style="color:${CAT[cat]};font-weight:700">${CATN[cat]}</span></p>
   <div class="clock">${fmt(r.t)}</div>
   ${!r.free ? `<p class="big" style="color:${r.pb ? "#00a88a" : "var(--mut)"}">${r.pb ? (r.prev ? `Record perso ! −${fmt(r.prev - r.t)}` : "Premier passage, record perso !") : `Record : ${fmt(r.prev)} (+${fmt(r.t - r.prev)})`}</p>` : ""}
   <div class="stats"><div class="st"><b>${km(r.dist)}</b><small>distance</small></div><div class="st"><b>${r.t > 0 ? Math.round(r.dist / r.t * 3.6) : "–"}</b><small>moy. km/h</small></div><div class="st"><b>${Math.round(r.vmax) || "–"}</b><small>max km/h</small></div></div>
   ${!r.free ? `<p class="sub" style="text-align:center">Temps aux limitations : ${fmt(cat === "pl" ? r.seg.t8 : r.seg.tl)} (référence)</p>` : ""}
   ${r.free && r.found.length ? `<p class="sub" style="margin:4px 0 6px">Tronçons traversés</p>${r.found.map(f => `<div class="found"><span>${esc(f.s.n)}</span><b>${fmt(f.t)}</b></div>`).join("")}` : ""}
   <div class="row" style="margin-top:10px"><button class="btn" id="home">Terminé</button>${r.hid ? `<button class="btn p" data-gpx="${r.hid}">Exporter GPX</button>` : ""}</div>
   <div class="note">Importez le GPX dans Tronçon (bouton GPS de la carte) pour publier le temps dans les classements.</div>`;
 }
 bind(); updateLive();
}
function histHtml(){
 const h = hist();
 if (!h.length) return `<p class="sub" style="text-align:center;margin:20px 0">Aucune sortie enregistrée pour l'instant.</p>`;
 return `<div class="list">${h.map(a => `<div class="it"><span class="dot" style="background:${CAT[a.cat]}22;color:${CAT[a.cat]}">${a.sid ? "T" : "L"}</span><span><b>${esc(a.n)}</b><small>${new Date(a.ts).toLocaleString("fr-FR", {day:"numeric", month:"short", hour:"2-digit", minute:"2-digit"})} · ${km(a.dist)} · ${fmt(a.t)}</small></span><span class="r"><button class="btn" style="padding:8px 10px;font-size:13px" data-gpx="${a.id}">GPX</button></span></div>`).join("")}</div>
  <div class="row" style="margin-top:10px"><button class="btn r" id="clr">Effacer l'historique</button></div>`;
}
function bind(){
 const on = (s, f) => { const e = $(s); if (e) e.onclick = f; };
 document.querySelectorAll("[data-tab]").forEach(b => b.onclick = () => { tab = b.dataset.tab; if (tab !== "troncons") { sel = null; draw(); } render(); });
 document.querySelectorAll("[data-sel]").forEach(b => b.onclick = () => { sel = T.find(s => s.id === b.dataset.sel); fitTo(sel); render(); });
 document.querySelectorAll("[data-gpx]").forEach(b => b.onclick = () => exportGpx(b.dataset.gpx));
 on("#go", () => { if (tab === "troncons" && !sel){ $("#q").focus(); toast("Choisissez un tronçon dans la liste"); return; } arm(); });
 on("#ab", abandon); on("#stop", () => finish()); on("#home", () => { mode = "home"; track = []; run = null; render(); draw(); });
 on("#simgo", () => sim.go(true));
 on("#clr", () => { if (confirm("Effacer tout l'historique ?")){ localStorage.removeItem("tg.hist"); render(); } });
 const q = $("#q"); if (q) q.oninput = () => { query = q.value; const p = q.selectionStart; render(); const n = $("#q"); n.focus(); n.setSelectionRange(p, p); };
 const c = $("#cat"); if (c) c.onchange = () => { cat = c.value; localStorage.setItem("tg.cat", cat); render(); draw(); };
}
function updateLive(){
 const set = (s, v) => { const e = $(s); if (e) e.textContent = v; };
 const v = pos ? Math.round(pos.v * 3.6) : null, L = pos ? limAt(pos.x, pos.y) : null;
 set("#lv", v ?? "–"); set("#ll", L ?? "–");
 const ll = $("#ll"); if (ll) ll.parentNode.style.background = v && L && v > L + 3 ? "#ffe9e7" : "";
 if (mode === "armed" && sel) set("#ld", pos ? km(Math.hypot(sel.A.x - pos.x, sel.A.y - pos.y)) : "–");
 if (mode === "run" && run){
  const now = sim ? sim.now() : Date.now();
  set("#clk", fmtClock((now - run.t0) / 1000));
  if (sel){ const cov = run.cpOk.filter(Boolean).length / Math.max(1, sel.cp.length); const pg = $("#pg"); if (pg) pg.style.width = Math.round(cov * 100) + "%"; set("#ld", km(Math.max(0, sel.m * (1 - cov)))); }
  else set("#ld", km(run.dist));
 }
}

/* ---------- simulation (?demo) : roule le long du tronçon pour essayer sans voiture ---------- */
let sim = null;
if (Q.has("demo")){
 sim = { clock:Date.now(), h:null, now(){ return this.clock; },
  stop(){ clearInterval(this.h); this.h = null; },
  go(force){
   if (this.h || (!force && mode !== "armed" && !(mode === "run" && run.free))) return;
   const s = sel || T[0], p = s.p, pts = [];
   const [lon0, lat0, KX, KY] = M.o;
   // 120 m d'approche avant A, le tronçon, puis 60 m après B
   for (let k = 120; k > 0; k -= 10) pts.push([s.A.x - s.A.dx * k, s.A.y - s.A.dy * k]);
   for (let i = 0; i < p.length; i += 2) pts.push([p[i], p[i+1]]);
   for (let k = 10; k <= 60; k += 10) pts.push([s.B.x + s.B.dx * k, s.B.y + s.B.dy * k]);
   let i = 0, rest = 0, cur = pts[0].slice(); const spd = Q.get("demo") === "fast" ? 4 : 1;
   const emit = () => onFix({lat:lat0 - cur[1] / KY, lon:lon0 + cur[0] / KX, acc:6, v:null, t:this.clock});
   emit();
   this.h = setInterval(() => {
    const L = limAt(cur[0], cur[1]) || 50, v = (L - 2) / 3.6; let step = v; this.clock += 1000;
    while (step > 0 && i < pts.length - 1){ const n = pts[i+1], d = Math.hypot(n[0] - cur[0], n[1] - cur[1]); if (d <= step){ cur = n.slice(); step -= d; i++; } else { cur[0] += (n[0] - cur[0]) / d * step; cur[1] += (n[1] - cur[1]) / d * step; step = 0; } }
    emit(); if (i >= pts.length - 1){ this.stop(); if (mode === "run" && run.free) finish(); }
   }, 1000 / spd);
  } };
}

if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(() => {});
load().then(() => { if (!sim) startWatch(); else gpsState("ok", "Simulation"); });
