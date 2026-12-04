/* COURSES (/courses): the course cards. Each course a plate and its weeks; a card opens into a board: the plate, the week (its question, four
   lines, the slip), TOUR and PRINT, the slides, the weeks at the foot by their marks. The weeks are kept in admin (WORDS > COURSES), never
   here; this phone keeps the last it had, so the cards open offline. PRINT sends the week's slip to the printer through the one print engine */
(function () {
'use strict';
const T = window.THERMAL, LOOK = { sis: ["--s1","--s2","--s3"], fai: ["--f1","--f2","--f3"] };
let COURSES = {}, SAY = {}, Q = null;
const DECK = id => "https://docs.google.com/presentation/d/" + id + "/edit";
const STAGES = [["a",3],["b",3],["c",4],["d",2]];
const say = t => SAY[t] || t;
const keep = { get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* this visit */ } } };
const use = l => { COURSES = {}; (Array.isArray(l) ? l : []).forEach(c => { if (c && c.id && Array.isArray(c.weeks) && c.weeks.length) COURSES[c.id] = Object.assign({}, c, { look: c.look === "fai" ? "fai" : "sis", c: LOOK[c.look === "fai" ? "fai" : "sis"] }); }); };
function load() {
  use(keep.get("da.courses.v1", [])); drawGrid(); route();
  fetch("/api/settings", { cache: "no-store" }).then(r => r.ok ? r.json() : {}).then(j => { try { SAY = j.say ? JSON.parse(j.say) || {} : {}; } catch (e) { SAY = {}; } let o = null; try { o = j.printq ? JSON.parse(j.printq) : null; } catch (e) { o = null; } Q = T ? T.settle(o, null) : null; if (!board.hidden) renderWeek(); }).catch(() => {});
  fetch("/api/courses", { cache: "no-store" }).then(r => r.ok ? r.json() : null).then(j => { if (!j || !Array.isArray(j.courses)) return; keep.set("da.courses.v1", j.courses); const was = board.hidden ? null : [state.c, state.w]; use(j.courses); drawGrid(); if (was && COURSES[was[0]]) { state.w = Math.min(was[1], COURSES[was[0]].weeks.length); renderWeek(); } else route(); }).catch(() => {});
}
/* each week can hold its own small game later: window.NGCOURSE.games["sis-3"] = (el, week, course) => { … }. None yet */
const NG = window.NGCOURSE = window.NGCOURSE || { games: {} };
function game(c, wk) { const el = document.getElementById("game"); if (!el) return; el.innerHTML = ""; const g = NG.games && NG.games[c.id + "-" + wk]; if (typeof g === "function") try { g(el, c.weeks[wk - 1], c); } catch (e) { el.innerHTML = ""; } }
/* the slip to the printer: its lines in mono at the printer's width, solid black, sent as a print as the class card sends its slips */
function send() {
  const c = COURSES[state.c], w = c && c.weeks[state.w - 1], out = document.getElementById("say"); if (!w || !T) return; out.textContent = "· · ·";
  const Wd = 512, M = 18, cv = document.createElement("canvas"); cv.width = Wd; cv.height = 12000; const x = cv.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, Wd, cv.height); x.fillStyle = "#000"; x.textBaseline = "top";
  let y = 10; const line = (t, font, lh) => { x.font = font; let s = String(t || ""); while (s.length && x.measureText(s).width > Wd - 2 * M) s = s.slice(0, -1); x.fillText(s, M, y); y += lh; };
  line(c.name, "600 17px Plex, monospace", 26); x.fillRect(M, y + 2, Wd - 2 * M, 3); y += 16;
  const fit = Math.max(12, Math.min(20, Math.floor((Wd - 2 * M) / (Math.max.apply(null, w.s.map(l => String(l).length).concat(20)) * 0.6))));
  w.s.forEach(l => line(l, "500 " + fit + "px Plex, monospace", Math.round(fit * 1.45))); y += 30;
  const o = document.createElement("canvas"); o.width = Wd; o.height = Math.ceil(y / 8) * 8; o.getContext("2d").drawImage(cv, 0, 0);
  const opts = Object.assign(T.opts(Q || T.settle(null, null)), { grey: false }), code = "DA-" + Array.from(crypto.getRandomValues(new Uint8Array(4)), n => "0123456789ABCDEFGHJKMNPQRSTVWXYZ"[n % 32]).join("");
  const body = { kind: "record", code, body: JSON.stringify({ type: "course", c: c.id, w: state.w }), lat: -37.8136, lng: 144.9631, dest: keep.get("da.to", "novelglobal") || "novelglobal", escpos: btoa(atob(T.raster(T.solid(o, 150), opts))), thumb: T.thumb(o), from: "courses", stage: "courses" };
  fetch("/api/stories", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }).then(r => { out.textContent = say(r.ok ? "SENT" : "NOT SENT"); }, () => { out.textContent = say("OFFLINE"); });
}
const GLYPH = {
 Key:["M5 20a7 7 0 1 0 14 0a7 7 0 1 0 -14 0","M19 20H35","M29 20V26","M33 20V25"],
 Ladder:["M13 5V35","M27 5V35","M13 11H27","M13 17H27","M13 23H27","M13 29H27"],
 Tag:["M7 20L16 9H34V31H16Z","M18 20a2 2 0 1 0 4 0a2 2 0 1 0 -4 0"],
 Weight:["M12 15H28L33 34H7Z","M17 10a3 3 0 1 0 6 0a3 3 0 1 0 -6 0"],
 Swap:["M7 14H31","M25 8L31 14L25 20","M33 26H9","M15 20L9 26L15 32"],
 Refusal:["M10 4H30V35L27 32L24 35L21 32L18 35L15 32L12 35L10 33Z","M14 11H26","M14 17H26","M14 23H22"],
 Coupon:["M5 10H35V30H5Z","~M23 10V30","M9 16H19","M9 22H17"],
 Crack:["!M20 3L15 13L23 20L14 28L19 37"],
 Rules:["M8 8H32","M8 13H27","M8 18H32","M8 23H25","M8 28H32","M8 33H22"],
 Cutoff:["M8 6H32V17H8Z","~M3 23H37","M12 30H28"],
 Carbon:["M7 7H25V29H7Z","M14 12H33V34H14Z"],
 Return:["M31 13A12 12 0 1 0 32 24","M31 5V13H23"],
 Walk:["M11 23c0-5 6-5 6 0v5c0 4-6 4-6 0Z","M23 10c0-5 6-5 6 0v5c0 4-6 4-6 0Z","*M15 34a1.3 1.3 0 1 0 .1 0","*M27 21a1.3 1.3 0 1 0 .1 0"],
 Receipt:["M10 4H30V36L25 33L20 36L15 33L10 36Z","M14 10H26","M14 15H26","M14 20H26","!M14 28H26"],
 Gap:["*M6 10H19V30H6Z","~M27 10V30","M24 30H35"],
 Depth:["M8 8H32","M8 14H32","!M8 21H32","!M8 30H32"],
 Flip:["M10 8L20 18L30 8Z","*M10 32L20 22L30 32Z"],
 Echo:["M14 9A11 11 0 0 0 14 31","M22 14A6 6 0 0 1 22 26","M28 7A13 13 0 0 1 28 33"],
 "Price tag":["M6 20L14 9H34V31H14Z","M18 15V25","M21 15V25","M24 15V25","M26 15V25","M30 15V25"],
 Fork:["M20 36V20","M20 20L8 5","M20 20V4","M20 20L32 5"],
 Strip:["M12 3V37","M28 3V37","M12 10H28","M12 18H28","M12 26H28","~M8 3V37","~M32 3V37"],
 Frame:["M6 14V6H14","M26 6H34V14","M34 26V34H26","M14 34H6V26","*M13 13H27V27H13Z"],
 Banner:["M5 12H35L30 20L35 28H5Z","M10 20H24"],
 Admit:["M5 10H35V16A4 4 0 0 0 35 24V30H5V24A4 4 0 0 0 5 16Z","~M21 10V30"]
};
const esc = s => String(s).replace(/[&<>"']/g, ch => ({"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[ch]));
const glyph = (n, size) => '<svg viewBox="0 0 40 40" width="'+size+'" height="'+size+'" aria-hidden="true">'+(GLYPH[n]||[]).map(d=>{
  const t=d[0];const p=/[~!*]/.test(t)?d.slice(1):d;
  if(t==="*")return '<path d="'+p+'" fill="var(--ink)"/>';
  return '<path d="'+p+'" fill="none" stroke="var(--ink)" stroke-width="'+(t==="!"?3:1.4)+'" stroke-linecap="round" stroke-linejoin="round"'+(t==="~"?' stroke-dasharray="2 3"':'')+'/>';
}).join('')+'</svg>';
const rng = seed => {let s=(seed*9973)%2147483647||7;return ()=>(s=s*16807%2147483647)/2147483647};
function plate(course, wk){
  const r=rng(wk*31+(course.look==="sis"?3:11)),[c1,c2,c3]=course.c.map(v=>"var("+v+")");
  const t=(wk-1)/11,sx=70+t*260,sy=78-Math.sin(Math.PI*t)*34;
  let o='<svg viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice" aria-hidden="true">';
  for(let i=0;i<4;i++){o+='<ellipse class="wc" cx="'+(60+r()*280).toFixed(0)+'" cy="'+(70+r()*170).toFixed(0)+'" rx="'+(60+r()*70).toFixed(0)+'" ry="'+(40+r()*50).toFixed(0)+'" fill="'+[c1,c2,c3,c1][i]+'" opacity=".32" filter="url(#wc)"/>';}
  const sun=course.look==="sis";
  for(const rad of [16,26,38])o+='<circle cx="'+sx+'" cy="'+sy+'" r="'+rad+'" fill="none" stroke="'+c3+'" stroke-width="1.1"/>';
  if(!sun){let h='';for(let i=0;i<6;i++){const a=Math.PI/3*i+Math.PI/6;h+=(i?'L':'M')+(sx+Math.cos(a)*12).toFixed(1)+' '+(sy+Math.sin(a)*12).toFixed(1)}o+='<path d="'+h+'Z" fill="'+c3+'" opacity=".55"/>';}
  else o+='<circle cx="'+sx+'" cy="'+sy+'" r="9" fill="'+c3+'" opacity=".7"/>';
  for(let i=0;i<20;i++){const a=Math.PI*2*i/20;for(let k=0;k<3;k++){const d=46+k*6;o+='<circle cx="'+(sx+Math.cos(a)*d).toFixed(1)+'" cy="'+(sy+Math.sin(a)*d).toFixed(1)+'" r="1" fill="var(--ink)" opacity="'+(0.5-k*0.14)+'"/>'}}
  const inkO=o=>'stroke="var(--ink)" stroke-width="1.1" fill="none" stroke-linecap="round" opacity="'+o+'"',ink=inkO(.85);
  if(sun){
    o+='<path d="M0 204H400" '+ink+'/>';
    for(let y=214;y<300;y+=9)for(let x=(y%18?0:12);x<400;x+=26)o+='<path d="M'+x+' '+y+'h12" '+inkO(.22)+'/>';
    const jx=90+r()*80,jy=238;
    o+='<path d="M'+(jx-24)+' '+jy+'Q'+jx+' '+(jy-36)+' '+(jx+24)+' '+jy+'Q'+jx+' '+(jy+7)+' '+(jx-24)+' '+jy+'Z" '+ink+'/>';
    for(let i=0;i<5;i++){const x=jx-16+i*8;o+='<path d="M'+x+' '+(jy+3)+'q4 12 0 22t0 22" '+inkO(.6)+'/>'}
    for(let i=0;i<40;i++)o+='<circle cx="'+(jx-18+r()*36).toFixed(1)+'" cy="'+(jy-20+r()*18).toFixed(1)+'" r=".9" fill="'+c1+'"/>';
    const tx=300+r()*30;
    o+='<path d="M'+tx+' 204V150M'+tx+' 172L'+(tx-18)+' 150M'+tx+' 165L'+(tx+20)+' 142" '+ink+'/>';
    for(let i=0;i<260;i++){const a=r()*Math.PI*2,d=Math.sqrt(r());o+='<circle cx="'+(tx+Math.cos(a)*d*66).toFixed(1)+'" cy="'+(118+Math.sin(a)*d*44).toFixed(1)+'" r="'+(0.7+r()*1.1).toFixed(2)+'" fill="'+(r()<.25?"var(--ink)":c2)+'" opacity=".85"/>'}
  } else {
    const gx=200;
    o+='<path d="M'+(gx-20)+' 80Q'+gx+' 92 '+(gx+20)+' 80L'+(gx+24)+' 106H'+(gx-24)+'Z" '+ink+'/>';
    o+='<path d="M'+(gx-28)+' 84q-8 6 -2 14M'+(gx+28)+' 84q8 6 2 14" '+ink+'/>';
    o+='<path d="M'+(gx-24)+' 106C'+(gx-34)+' 170 '+(gx-52)+' 230 '+(gx-60)+' 268H'+(gx+60)+'C'+(gx+52)+' 230 '+(gx+34)+' 170 '+(gx+24)+' 106" '+ink+'/>';
    o+='<path d="M'+gx+' 268V292M'+(gx-22)+' 292H'+(gx+22)+'" '+ink+'/>';
    o+='<path d="M10 '+(40+r()*30).toFixed(0)+'C120 60 150 140 '+(gx-24)+' 106" '+inkO(.5)+' stroke-dasharray="1 4"/>';
    for(let y=236;y<268;y+=6)for(let x=gx-56;x<=gx+56;x+=6){const ins=Math.abs(x-gx)<(y-106)*0.45;if(ins&&r()<.8)o+='<circle cx="'+x+'" cy="'+y+'" r="1.2" fill="'+c1+'"/>'}
    for(let i=0;i<70;i++){const x=gx+40+r()*150,y=150+r()*130;o+='<circle cx="'+x.toFixed(1)+'" cy="'+y.toFixed(1)+'" r="'+(0.8+r()*1.4).toFixed(2)+'" fill="'+(r()<.5?c2:c1)+'" opacity="'+(0.3+r()*.6).toFixed(2)+'"/>'}
    for(let i=0;i<5;i++){const x=gx+90+r()*110,y=170+r()*100;o+='<path d="M'+x.toFixed(0)+' '+y.toFixed(0)+'q8 -10 16 0q-8 10 -16 0Z" '+inkO(.55)+'/>'}
  }
  return o+'</svg>';
}
const store={get(k){try{return localStorage.getItem(k)}catch(e){return null}},set(k,v){try{localStorage.setItem(k,v);return true}catch(e){return false}}};
const logoHTML=()=>{const src=store.get("rmit-logo");return src&&/^data:image\//.test(src)?'<img src="'+esc(src)+'" alt="RMIT">':'+'};
const logoSlot=()=>'<label class="logo'+(store.get("rmit-logo")?' has':'')+'" title="Drop or choose the official RMIT logo file" data-logo><input type="file" accept="image/png,image/svg+xml,image/jpeg,image/webp" hidden>'+logoHTML()+'</label>';
const tabsMini=wk=>{let o='<div class="tabs" aria-hidden="true">',n=0;STAGES.forEach(([,len],si)=>{for(let i=0;i<len;i++){n++;o+='<i class="'+(n===wk?'on':'')+(i===0&&si?' gap':'')+'"></i>'}});return o+'</div>'};
const QUIET=[["M6 20a14 14 0 1 0 28 0a14 14 0 1 0 -28 0","M20 6V34","M6 20H34"],["M8 30H32","M12 30V18H28V30","M16 18V12H24V18"],["M4 24q8 -8 16 0t16 0","M4 30q8 -8 16 0t16 0"],["M20 20m-14 0a14 14 0 1 0 28 0a14 14 0 1 0 -28 0","M20 20m-8 0a8 8 0 1 0 16 0a8 8 0 1 0 -16 0","M20 20L32 12"],["M10 34L20 6L30 34Z"],["M8 8H32V32H8Z","M8 20H32"],["M20 6V34","M10 14L20 6L30 14"]];
const quiet=i=>'<div class="tile quiet" aria-hidden="true"><svg viewBox="0 0 40 40">'+QUIET[i].map(d=>'<path d="'+d+'" fill="none" stroke="var(--ink2)" stroke-width="1"/>').join('')+'</svg></div>';
const island='<div class="tile quiet" aria-label="The classroom island" role="img" style="opacity:1"><svg viewBox="0 0 40 40">'+['M12 17H28V27H12Z','M15 17V13H25V17','M16 27V31H24V27'].map(d=>'<path d="'+d+'" fill="none" stroke="var(--ink)" stroke-width="1.2"/>').join('')+Array.from({length:18},(_,i)=>{const a=i/18*Math.PI*2;return '<circle cx="'+(20+Math.cos(a)*17).toFixed(1)+'" cy="'+(22+Math.sin(a)*15).toFixed(1)+'" r=".8" fill="var(--ink)"/>'}).join('')+'</svg></div>';
const card=c=>{const w=c.weeks[0];return '<div class="tile course" role="button" tabindex="0" data-open="'+c.id+'" aria-label="'+esc(c.name)+', open Week 1"><div class="top"><span class="name">'+esc(c.name)+'</span>'+logoSlot()+'</div><div class="plate">'+plate(c,1)+'</div><div class="wk1"><b>'+esc(w.n)+'</b><span>'+esc(w.q)+'</span></div>'+tabsMini(1)+'</div>'};
const grid=document.getElementById("grid");
const drawGrid=()=>{const l=Object.values(COURSES),mid=l.length===2?card(l[0])+island+card(l[1]):l.length===1?quiet(6)+card(l[0])+island:island+l.slice(0,2).map(card).join("");grid.innerHTML=quiet(0)+quiet(1)+quiet(2)+mid+quiet(3)+quiet(4)+quiet(5)+l.slice(2).map(card).join("")};
const $=id=>document.getElementById(id);
const board=$("board");
const state={c:null,w:1,step:-1,from:null};
const ROWS=[["Do","d"],["Print","p"],["Lock","l"],["Keep","k"]];
function renderWeek(){
  const c=COURSES[state.c],w=c.weeks[state.w-1];
  $("bname").textContent=c.name;
  $("blogo").innerHTML=logoSlot();
  $("deck").hidden=!w.deck;if(w.deck)$("deck").href=DECK(w.deck);$("deck").textContent=say("Slides");$("tour").setAttribute("aria-label",say("Tour"));$("print").textContent=say("Print");$("say").textContent="";game(c,state.w);
  $("deck").setAttribute("aria-label","Week "+state.w+" slides, opens Google Slides");
  $("art").innerHTML=plate(c,state.w)+'<div class="glyph">'+glyph(w.n,52)+'<div><b>'+esc(w.n)+'</b></div></div>';
  $("q").textContent=w.q;
  $("rows").innerHTML=ROWS.map(([,key],i)=>'<li data-i="'+(i+1)+'"><span>'+esc(w[key])+'</span></li>').join('');
  $("slip").className="slip";
  $("slip").innerHTML=w.s.map(l=>'<div>'+(esc(l)||'&nbsp;')+'</div>').join('')+'<div class="mark">'+glyph(w.n,22)+'</div>';
  let o='',n=0;STAGES.forEach(([,len])=>{o+='<div class="stage"><div>';for(let i=0;i<len;i++){n++;o+='<button class="tab" data-w="'+n+'" aria-label="Week '+n+', '+esc(c.weeks[n-1].n)+'" aria-current="'+(n===state.w)+'">'+glyph(c.weeks[n-1].n,24)+'</button>'}o+='</div></div>'});
  $("tabs").innerHTML=o;
  setStep(-1);
}
let printTimer=null;
function printSlip(){
  const s=$("slip"),lines=[...s.children];clearInterval(printTimer);
  if(matchMedia("(prefers-reduced-motion: reduce)").matches){s.className="slip";return}
  s.className="slip printing";let i=0;
  printTimer=setInterval(()=>{if(i>=lines.length){clearInterval(printTimer);return}lines[i++].classList.add("on")},110);
}
function setStep(n){
  state.step=n;
  $("q").classList.toggle("lit",n===0);
  [...$("rows").children].forEach((li,i)=>li.classList.toggle("lit",n===i+1));
  const d=$("tdots");d.hidden=n<0;d.innerHTML=Array.from({length:5},(_,i)=>'<i class="'+(i<=n?'on':'')+'"></i>').join('');
  $("tour").textContent=say(n<0?"Tour":n>=4?"Done":"Next");
  if(n===2)printSlip();
}
function open(cid,wk,fromEl){
  state.c=cid;state.w=Math.min(COURSES[cid].weeks.length,Math.max(1,wk||1));renderWeek();
  const was=board.hidden;board.hidden=false;document.body.style.overflow="hidden";
  if(was&&fromEl&&!matchMedia("(prefers-reduced-motion: reduce)").matches){
    const r=fromEl.getBoundingClientRect(),W=innerWidth,H=innerHeight;
    board.style.transition="none";board.style.clipPath="inset("+r.top+"px "+(W-r.right)+"px "+(H-r.bottom)+"px "+r.left+"px round 18px)";
    board.getBoundingClientRect();board.style.transition="";board.style.clipPath="inset(0 round 0)";
  }
  const h=cid+"-"+state.w;if(location.hash!=="#"+h)history.replaceState(null,"","#"+h);
  $("back").focus({preventScroll:true});
}
function close(){board.hidden=true;document.body.style.overflow="";clearInterval(printTimer);history.replaceState(null,"",location.pathname+location.search);const t=grid.querySelector('[data-open="'+state.c+'"]');t&&t.focus()}
function route(){const m=/^#([a-z0-9-]{1,20})-(\d{1,2})$/.exec(location.hash);if(m&&COURSES[m[1]])open(m[1],+m[2],null);else if(!board.hidden)close()}
grid.addEventListener("click",e=>{if(e.target.closest("[data-logo]"))return;const t=e.target.closest("[data-open]");if(t)open(t.dataset.open,1,t)});
grid.addEventListener("keydown",e=>{const t=e.target.closest("[data-open]");if(t&&(e.key==="Enter"||e.key===" ")){e.preventDefault();open(t.dataset.open,1,t)}});
$("back").addEventListener("click",close);
$("tabs").addEventListener("click",e=>{const b=e.target.closest("[data-w]");if(b){state.w=+b.dataset.w;renderWeek();history.replaceState(null,"","#"+state.c+"-"+state.w)}});
$("tour").addEventListener("click",()=>setStep(state.step>=4?-1:state.step+1));
$("print").addEventListener("click",()=>{printSlip();send()});
document.addEventListener("keydown",e=>{
  if(board.hidden)return;
  if(e.key==="Escape")close();
  else if(e.key==="ArrowRight"&&state.w<COURSES[state.c].weeks.length){state.w++;renderWeek();history.replaceState(null,"","#"+state.c+"-"+state.w)}
  else if(e.key==="ArrowLeft"&&state.w>1){state.w--;renderWeek();history.replaceState(null,"","#"+state.c+"-"+state.w)}
});
const takeLogo=file=>{if(!file||!/^image\//.test(file.type))return;const fr=new FileReader();fr.onload=()=>{store.set("rmit-logo",fr.result);drawGrid();if(!board.hidden)$("blogo").innerHTML=logoSlot()};fr.readAsDataURL(file)};
document.addEventListener("change",e=>{if(e.target.closest("[data-logo]"))takeLogo(e.target.files[0])});
document.addEventListener("click",e=>{if(e.target.closest("[data-logo]"))e.stopPropagation()},true);
document.addEventListener("dragover",e=>{if(e.target.closest("[data-logo]"))e.preventDefault()});
document.addEventListener("drop",e=>{const s=e.target.closest("[data-logo]");if(s){e.preventDefault();takeLogo(e.dataTransfer.files[0])}});
addEventListener("hashchange",route);
load();

})();
