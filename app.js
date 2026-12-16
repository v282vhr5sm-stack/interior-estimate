/* 견적 작업실 — 인테리어 견적 앱 (PWA)
 * 데이터는 이 기기(IndexedDB)에 먼저 저장하고, 로그인하면 Supabase와 동기화합니다.
 * 수정 후 배포할 때는 sw.js의 VERSION 숫자를 올려야 기기에 새 버전이 적용됩니다.
 */
const APP_VERSION = '7.24.0';

/* ---------- constants ---------- */
const PROCS = [
  {k:'temp',n:'가설공사',pat:'scaffold'},
  {k:'demo',n:'철거',pat:'hatch'},{k:'plumb',n:'설비·방수',pat:'pipe'},{k:'elec',n:'전기·조명',pat:'wire'},
  {k:'carp',n:'목공',pat:'wood'},{k:'window',n:'창호·샷시',pat:'frame'},{k:'film',n:'필름',pat:'sheen'},
  {k:'paint',n:'도장',pat:'paint'},{k:'paper',n:'도배',pat:'paper'},{k:'tile',n:'타일',pat:'tile'},
  {k:'floor',n:'바닥재',pat:'plank'},{k:'bath',n:'욕실',pat:'hex'},{k:'kitchen',n:'주방·가구',pat:'cabinet'},
  {k:'etc',n:'기타·청소',pat:'dots'}];
const PMAP = Object.fromEntries(PROCS.map(p=>[p.k,p]));
const PY = 3.3058;

/* ---------- utils ---------- */
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2,7);
const num = v => { const n = parseFloat(String(v).replace(/,/g,'')); return isFinite(n) ? n : 0; };
const won = n => Math.round(n).toLocaleString('ko-KR');
const r1 = n => (Math.round(n*10)/10).toLocaleString('ko-KR');
const clone = o => JSON.parse(JSON.stringify(o));
const today = () => { const d=new Date(); return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0'); };
const ls = { get(k,d=null){ try{ const v=localStorage.getItem('ie:'+k); return v==null?d:v; }catch{ return d; } }, set(k,v){ try{ v==null?localStorage.removeItem('ie:'+k):localStorage.setItem('ie:'+k,v); }catch{} } };
/* 지운 직후 잠깐 뜨는 되돌리기 알림 */
function undoToast(what,undo){
  const t=document.createElement('div'); t.className='toast undo';
  t.innerHTML=`${esc(what)}을(를) 지웠습니다 <button class="btn sm">되돌리기</button>`;
  t.querySelector('button').addEventListener('click',async ()=>{ t.remove(); if(await undo()){ render(); toast('되돌렸습니다'); } });
  document.body.appendChild(t);
  setTimeout(()=>t.remove(),8000);
}
function toast(msg){ const t=document.createElement('div'); t.className='toast'; t.textContent=msg; document.body.appendChild(t); setTimeout(()=>t.remove(),2600); }
/* 현장 이름·고객 정보는 목록에서 이 작은 창으로만 고칩니다 (현장 화면에서는 보기만) */
function editSiteBox(p){
  return new Promise(res=>{
    const box=document.createElement('div'); box.className='modal';
    box.innerHTML=`<div class="modal-b ask" style="width:min(460px,100%)">
      <h3>현장 정보 수정</h3>
      <label class="fl">현장 이름<input class="f" id="es-name" value="${esc(p.name||'')}" placeholder="예: 상계동 주공 302동 1501호"></label>
      <div class="client-grid">
        <label class="fl">고객명<input class="f" id="es-client" value="${esc(p.client||'')}" placeholder="홍길동"></label>
        <label class="fl">연락처<input class="f" type="tel" id="es-phone" value="${esc(p.phone||'')}" placeholder="010-0000-0000"></label>
      </div>
      <label class="fl">현장 주소<input class="f" id="es-addr" value="${esc(p.address||'')}"></label>
      <div class="row" style="justify-content:flex-end;margin-top:6px">
        <button class="btn" data-x="no">취소</button><button class="btn pri" data-x="yes">저장</button></div></div>`;
    const close=save=>{
      if(save){ const prev=p.name||''; p.name=box.querySelector('#es-name').value.trim(); syncEstTitle(p,prev); p.client=box.querySelector('#es-client').value.trim();
        p.phone=box.querySelector('#es-phone').value.trim(); p.address=box.querySelector('#es-addr').value.trim(); saveProj(p); }
      box.remove(); document.removeEventListener('keydown',key); res(save);
    };
    const key=e=>{ if(e.key==='Escape') close(false); if(e.key==='Enter'&&e.target.tagName==='INPUT') close(true); };
    box.addEventListener('click',e=>{ const b=e.target.closest('[data-x]'); if(b) close(b.dataset.x==='yes'); else if(e.target===box) close(false); });
    document.addEventListener('keydown',key);
    document.body.appendChild(box);
    const el=box.querySelector('#es-name'); el.focus(); el.select();
  });
}
/* 실수로 눌러도 바로 지워지지 않도록, 직접 “삭제”를 한 번 더 고르게 합니다 */
function priceBox({title,lines=[],buttons=[]}){
  return new Promise(res=>{
    const box=document.createElement('div'); box.className='modal';
    box.innerHTML=`<div class="modal-b ask">
      <h3>${esc(title)}</h3>
      <ul class="ask-l">${lines.map(l=>`<li>${esc(l)}</li>`).join('')}</ul>
      <div class="row" style="justify-content:flex-end;margin-top:6px;gap:6px">
        ${buttons.map(b=>`<button class="btn ${b.danger?'del':'pri'}" data-k="${b.k}" ${b.disabled?'disabled':''}>${esc(b.label)}</button>`).join('')}
        <button class="btn" data-k="">닫기</button>
      </div></div>`;
    const close=v=>{ box.remove(); document.removeEventListener('keydown',key); res(v); };
    const key=ev=>{ if(ev.key==='Escape') close(''); };
    box.addEventListener('click',ev=>{ const b=ev.target.closest('[data-k]'); if(b) close(b.dataset.k); else if(ev.target===box) close(''); });
    document.addEventListener('keydown',key);
    document.body.appendChild(box);
  });
}
function askConfirm({title,lines=[],ok='삭제',cancel='취소',danger=true,checkbox=null}){
  return new Promise(res=>{
    const box=document.createElement('div'); box.className='modal';
    box.innerHTML=`<div class="modal-b ask">
      <h3>${esc(title)}</h3>
      ${lines.length?`<ul class="ask-l">${lines.map(l=>`<li>${esc(l)}</li>`).join('')}</ul>`:''}
      ${checkbox?`<label class="row" style="gap:8px;font-size:13px;padding:8px 10px;border:1px solid var(--line);border-radius:8px">
        <input type="checkbox" id="ask-cb" ${checkbox.checked?'checked':''}> ${esc(checkbox.label)}</label>`:''}
      <div class="row" style="justify-content:flex-end;margin-top:6px">
        <button class="btn" data-x="no">${esc(cancel)}</button>
        <button class="btn ${danger?'del':'pri'}" data-x="yes">${esc(ok)}</button>
      </div></div>`;
    const close=v=>{ const checked=!!box.querySelector('#ask-cb')?.checked;
      box.remove(); document.removeEventListener('keydown',key);
      res(v ? (checkbox?{ok:true,checked}:true) : false); };
    const key=e=>{ if(e.key==='Escape') close(false); };
    box.addEventListener('click',e=>{ const b=e.target.closest('[data-x]'); if(b) close(b.dataset.x==='yes'); else if(e.target===box) close(false); });
    document.addEventListener('keydown',key);
    document.body.appendChild(box);
    box.querySelector('[data-x="no"]').focus();
  });
}
/* 이름 하나만 묻는 작은 창 ( prompt 대신 — 폰에서도 잘 뜹니다 ) */
function askName({title='새 폴더',label='폴더 이름',value='',hint='',ok='만들기',check=null}={}){
  return new Promise(res=>{
    const box=document.createElement('div'); box.className='modal';
    box.innerHTML=`<div class="modal-b ask">
      <h3>${esc(title)}</h3>
      <label class="fl">${esc(label)}<input class="f" id="ask-nm" value="${esc(value)}" maxlength="40" placeholder="${esc(label)}"></label>
      ${hint?`<p class="muted small" style="margin:0">${esc(hint)}</p>`:''}
      ${check?`<label class="fp-sw"><input type="checkbox" id="ask-ck" ${check.checked?'checked':''}> ${esc(check.label)}</label>`:''}
      <div class="row" style="justify-content:flex-end;margin-top:6px">
        <button class="btn" data-x="no">취소</button>
        <button class="btn pri" data-x="yes">${esc(ok)}</button>
      </div></div>`;
    const close=v=>{
      const nm=(box.querySelector('#ask-nm')?.value||'').trim();
      const ck=!!box.querySelector('#ask-ck')?.checked;
      box.remove(); document.removeEventListener('keydown',key);
      res(v ? {name: nm||value||'새 폴더', checked: ck} : null);
    };
    const key=e=>{ if(e.key==='Escape') close(false); };
    box.addEventListener('keydown',e=>{ if(e.key==='Enter'&&e.target.id==='ask-nm'){ e.preventDefault(); close(true); } });
    box.addEventListener('click',e=>{ const b=e.target.closest('[data-x]'); if(b) close(b.dataset.x==='yes'); else if(e.target===box) close(false); });
    document.addEventListener('keydown',key);
    document.body.appendChild(box);
    const i=box.querySelector('#ask-nm'); i.focus(); i.select();
  });
}
function krWords(n){
  n=Math.round(n); if(n<=0) return '영';
  const d=['','일','이','삼','사','오','육','칠','팔','구'],u=['','십','백','천'],big=['','만','억','조'];
  let s='',i=0;
  while(n>0){ let c=n%10000, part='', j=0; while(c>0){ const g=c%10; if(g) part=d[g]+u[j]+part; c=Math.floor(c/10); j++; } if(part) s=part+big[i]+s; n=Math.floor(n/10000); i++; }
  return s;
}
const isTouch = () => matchMedia('(pointer:coarse)').matches;
/* 숫자만 적어도 전화번호 모양으로 바꿔줍니다 (010-1234-5678, 02-123-4567, 1588-1234) */
function formatPhone(v){
  const d=String(v??'').replace(/\D/g,'').slice(0,11);
  if(!d) return '';
  if(d.startsWith('02')){
    if(d.length<=2) return d;
    if(d.length<=5) return `${d.slice(0,2)}-${d.slice(2)}`;
    if(d.length<=9) return `${d.slice(0,2)}-${d.slice(2,5)}-${d.slice(5)}`;
    return `${d.slice(0,2)}-${d.slice(2,6)}-${d.slice(6,10)}`;
  }
  if(/^1[5-9]\d\d/.test(d) && d.length<=8) return d.length<=4 ? d : `${d.slice(0,4)}-${d.slice(4)}`;
  if(d.length<=3) return d;
  if(d.length<=7) return `${d.slice(0,3)}-${d.slice(3)}`;
  if(d.length<=10) return `${d.slice(0,3)}-${d.slice(3,6)}-${d.slice(6)}`;
  return `${d.slice(0,3)}-${d.slice(3,7)}-${d.slice(7)}`;
}
async function shareOrDownload(filename, blob){
  const file = new File([blob], filename, {type: blob.type});
  if(isTouch() && navigator.canShare?.({files:[file]})){
    try{ await navigator.share({files:[file], title:filename}); return true; }catch(e){ if(e?.name==='AbortError') return false; }
  }
  const a=document.createElement('a'); a.href=URL.createObjectURL(blob); a.download=filename; document.body.appendChild(a); a.click();
  setTimeout(()=>{ URL.revokeObjectURL(a.href); a.remove(); }, 2000);
  return true;
}

/* ---------- material swatches (drawn on canvas) ---------- */
const swCache = {};
function rng(seed){ let s=seed>>>0||1; return ()=>((s=Math.imul(s^s>>>15,1|s)+0x6D2B79F5|0, ((s^s>>>14)>>>0)/4294967296)); }
function hexA(h,a){ const n=parseInt(h.slice(1),16); return `rgba(${n>>16},${n>>8&255},${n&255},${a})`; }
function shade(h,f){ const n=parseInt(h.slice(1),16); let r=n>>16,g=n>>8&255,b=n&255; const t=f<0?0:255,p=Math.abs(f); r=Math.round((t-r)*p+r);g=Math.round((t-g)*p+g);b=Math.round((t-b)*p+b); return '#'+((1<<24)+(r<<16)+(g<<8)+b).toString(16).slice(1); }
const DEF_TONE = {scaffold:'#c9a961',hatch:'#9a9892',pipe:'#b87333',wire:'#2b2f33',wood:'#d8b98a',frame:'#8d9399',sheen:'#b89a78',paint:'#e9e5dc',paper:'#efece6',tile:'#e7e6e2',plank:'#b9885a',hex:'#dfe6e8',cabinet:'#e8e4dc',dots:'#cfd6d2'};
function swatch(pat, tone){
  tone = /^#[0-9a-f]{6}$/i.test(tone||'') ? tone : DEF_TONE[pat] || '#cccccc';
  const key = pat+tone; if(swCache[key]) return swCache[key];
  const W=320,H=240,c=document.createElement('canvas'); c.width=W;c.height=H; const g=c.getContext('2d'); const R=rng(key.split('').reduce((a,ch)=>a*31+ch.charCodeAt(0),7));
  g.fillStyle=tone; g.fillRect(0,0,W,H);
  const line=(x1,y1,x2,y2,col,w)=>{g.strokeStyle=col;g.lineWidth=w;g.beginPath();g.moveTo(x1,y1);g.lineTo(x2,y2);g.stroke();};
  switch(pat){
    case 'scaffold': {
      g.fillStyle='#e7e4dc'; g.fillRect(0,0,W,H);
      g.strokeStyle=shade(tone,-.25); g.lineWidth=9; g.lineCap='round';
      for(let x=36;x<W;x+=88){ g.beginPath(); g.moveTo(x,-10); g.lineTo(x,H+10); g.stroke(); }
      for(let y=56;y<H;y+=76){ g.beginPath(); g.moveTo(-10,y); g.lineTo(W+10,y); g.stroke(); }
      g.strokeStyle=hexA('#ffffff',.35); g.lineWidth=2;
      for(let x=36;x<W;x+=88){ g.beginPath(); g.moveTo(x-3,-10); g.lineTo(x-3,H+10); g.stroke(); }
      g.fillStyle=hexA(shade(tone,-.4),.5);
      for(let y=56;y<H;y+=76) for(let x=36;x<W;x+=88) g.fillRect(x-6,y-6,12,12);
      break; }
    case 'hatch':
      for(let x=-H;x<W;x+=16) line(x,H,x+H,0,hexA(shade(tone,-.35),.5),2);
      for(let i=0;i<14;i++){ g.fillStyle=shade(tone,(R()-.5)*.5); g.beginPath(); const x=R()*W,y=R()*H,s=8+R()*22; g.moveTo(x,y); for(let k=0;k<5;k++) g.lineTo(x+(R()-.5)*s*2,y+(R()-.5)*s*2); g.fill(); }
      break;
    case 'pipe':
      g.fillStyle='#e9ecee'; g.fillRect(0,0,W,H); g.lineCap='round';
      [[tone,34,[[-10,70],[180,70],[180,260]]],['#8fa4b3',26,[[340,160],[90,160],[90,-10]]]].forEach(([col,w,pts])=>{
        g.strokeStyle=shade(col,-.25);g.lineWidth=w+4;g.beginPath();pts.forEach((p,i)=>i?g.lineTo(...p):g.moveTo(...p));g.stroke();
        g.strokeStyle=col;g.lineWidth=w;g.stroke(); g.strokeStyle=hexA('#ffffff',.35);g.lineWidth=w/4;g.stroke();});
      break;
    case 'wire':
      ['#d0392b','#2c6fbb','#e4c21c','#3e9a4f','#f2f2f2'].forEach((col,i)=>{ g.strokeStyle=col;g.lineWidth=9;g.lineCap='round';g.beginPath(); g.moveTo(-10,40+i*38); g.bezierCurveTo(100,10+i*50,200,200-i*30,340,60+i*36); g.stroke(); g.strokeStyle=hexA('#ffffff',.3);g.lineWidth=2;g.stroke(); });
      break;
    case 'wood':
      for(let y=0;y<H;y+=3){ g.strokeStyle=hexA(shade(tone,-.3),.15+R()*.2); g.lineWidth=1; g.beginPath(); for(let x=0;x<=W;x+=8) g.lineTo(x,y+Math.sin(x/40+y/30)*4+R()*1.2); g.stroke(); }
      line(0,H/2,W,H/2,hexA('#000000',.25),2);
      break;
    case 'frame': {
      const gr=g.createLinearGradient(0,0,W,H); gr.addColorStop(0,'#cfe3ee'); gr.addColorStop(1,'#8fb3c8'); g.fillStyle=gr; g.fillRect(0,0,W,H);
      g.fillStyle=hexA('#ffffff',.35); g.beginPath(); g.moveTo(40,0);g.lineTo(110,0);g.lineTo(30,H);g.lineTo(-40,H);g.fill();
      g.strokeStyle=tone; g.lineWidth=22; g.strokeRect(11,11,W-22,H-22); line(W/2,0,W/2,H,tone,16);
      g.strokeStyle=shade(tone,-.3); g.lineWidth=2; g.strokeRect(22,22,W-44,H-44);
      break; }
    case 'sheen': {
      for(let y=0;y<H;y+=4){ g.strokeStyle=hexA(shade(tone,-.25),.2+R()*.15); g.lineWidth=1.5; g.beginPath(); for(let x=0;x<=W;x+=10) g.lineTo(x,y+Math.sin(x/55)*3); g.stroke(); }
      const gr=g.createLinearGradient(0,0,W,H); gr.addColorStop(.35,hexA('#ffffff',0)); gr.addColorStop(.5,hexA('#ffffff',.35)); gr.addColorStop(.65,hexA('#ffffff',0)); g.fillStyle=gr; g.fillRect(0,0,W,H);
      break; }
    case 'paint':
      for(let i=0;i<5;i++){ g.fillStyle=hexA(shade(tone,(R()-.5)*.12),.6); g.fillRect(i*70-10+R()*10,0,76,H); }
      for(let i=0;i<500;i++){ g.fillStyle=hexA(R()>.5?'#ffffff':'#000000',.035); g.fillRect(R()*W,R()*H,2,2); }
      g.fillStyle=hexA(shade(tone,-.4),.9); g.fillRect(W-98,H-70,70,26); g.fillStyle='#555'; g.fillRect(W-66,H-44,6,40);
      break;
    case 'paper':
      for(let y=0;y<H+30;y+=30) for(let x=((y/30)%2)*18;x<W+30;x+=36){ g.fillStyle=hexA(shade(tone,-.2),.35); g.beginPath(); g.moveTo(x,y-7);g.lineTo(x+5,y);g.lineTo(x,y+7);g.lineTo(x-5,y);g.fill(); }
      for(let i=0;i<900;i++){ g.fillStyle=hexA('#000000',.03); g.fillRect(R()*W,R()*H,1.5,1.5); }
      line(W*0.62,0,W*0.62,H,hexA('#000000',.12),1.5);
      break;
    case 'tile':
      for(let i=0;i<10;i++){ g.strokeStyle=hexA(shade(tone,-.35),.25); g.lineWidth=.8+R()*1.4; g.beginPath(); let x=R()*W,y=R()*H; g.moveTo(x,y); for(let k=0;k<6;k++){ x+=(R()-.3)*70; y+=(R()-.5)*40; g.lineTo(x,y);} g.stroke(); }
      for(let x=0;x<=W;x+=W/2) line(x,0,x,H,'#c4c1ba',5); for(let y=0;y<=H;y+=H/2) line(0,y,W,y,'#c4c1ba',5);
      break;
    case 'plank': {
      const ph=40; for(let r=0;r*ph<H;r++){ let x=-(r*97%180); while(x<W){ const w=150+R()*110; g.fillStyle=shade(tone,(R()-.5)*.22); g.fillRect(x,r*ph,w,ph);
        for(let k=0;k<6;k++){ g.strokeStyle=hexA(shade(tone,-.35),.18); g.lineWidth=1; g.beginPath(); const yy=r*ph+5+k*6; g.moveTo(x,yy); g.bezierCurveTo(x+w/3,yy+(R()-.5)*6,x+2*w/3,yy+(R()-.5)*6,x+w,yy); g.stroke(); }
        line(x,r*ph,x,r*ph+ph,hexA('#000000',.3),1.2); x+=w; }
        line(0,r*ph,W,r*ph,hexA('#000000',.3),1.2); }
      break; }
    case 'hex': {
      g.fillStyle='#b8bfc1'; g.fillRect(0,0,W,H); const s=14,hh=Math.sqrt(3)*s;
      for(let row=0;row*hh*0.5<H+hh;row++) for(let col=0;col*s*3<W+s*3;col++){ const cx=col*s*3+(row%2?s*1.5:0),cy=row*hh/2; g.fillStyle=shade(tone,(R()-.5)*.1); g.beginPath(); for(let k=0;k<6;k++){ const a=Math.PI/3*k; g.lineTo(cx+(s-1.5)*Math.cos(a),cy+(s-1.5)*Math.sin(a)); } g.fill(); }
      break; }
    case 'cabinet':
      g.fillStyle=shade(tone,-.08); g.fillRect(0,0,W,H);
      [[8,8,148,108],[164,8,148,108],[8,124,96,108],[112,124,96,108],[216,124,96,108]].forEach(([x,y,w,h])=>{ g.fillStyle=tone; g.fillRect(x,y,w,h); g.fillStyle=hexA('#ffffff',.25); g.fillRect(x,y,w,3); g.fillStyle='#6e6e6e'; g.fillRect(x+w/2-16,y+h-18,32,4); });
      break;
    default:
      for(let i=0;i<60;i++){ g.fillStyle=hexA(shade(tone,-.3),.3); g.beginPath(); g.arc(R()*W,R()*H,2+R()*6,0,7); g.fill(); }
  }
  return swCache[key] = c.toDataURL('image/jpeg',.82);
}
const procImg = k => swatch((PMAP[k]||PMAP.etc).pat);

/* ---------- local database (IndexedDB) ---------- */
const idb = {
  db:null, mem:new Map(),
  open(){ return new Promise(res=>{
    try{ const r=indexedDB.open('interior-estimate',1);
      r.onupgradeneeded=()=>r.result.createObjectStore('records',{keyPath:'key'});
      r.onsuccess=()=>{ this.db=r.result; res(true); }; r.onerror=()=>res(false); }catch{ res(false); } }); },
  tx(mode){ return this.db.transaction('records',mode).objectStore('records'); },
  req(r){ return new Promise((res,rej)=>{ r.onsuccess=()=>res(r.result); r.onerror=()=>rej(r.error); }); },
  async all(){ return this.db ? this.req(this.tx('readonly').getAll()) : [...this.mem.values()]; },
  async get(k){ return this.db ? this.req(this.tx('readonly').get(k)) : this.mem.get(k); },
  async put(rec){ if(!this.db){ this.mem.set(rec.key,rec); return; } return this.req(this.tx('readwrite').put(rec)); },
  async del(k){ if(!this.db){ this.mem.delete(k); return; } return this.req(this.tx('readwrite').delete(k)); },
  async clear(){ if(!this.db){ this.mem.clear(); return; } return this.req(this.tx('readwrite').clear()); },
};

/* ---------- app state ---------- */
const S = { settings:{}, materials:new Map(), estimates:new Map(), projects:new Map(), sheets:new Map(), vendors:new Map(), company:{}, curId:null, curPid:null };
const cur = () => S.estimates.get(S.curId);
const curProj = () => S.projects.get(S.curPid);
/* 현장 이름이 바뀌면 그 현장 견적 제목도 같이 바꿉니다 (직접 다른 제목을 적어둔 경우는 그대로) */
function syncEstTitle(p,prevName){
  const e=p.estimateId&&S.estimates.get(p.estimateId);
  if(!e) return;
  const t=(e.title||'').trim();
  if(t==='' || t===(prevName||'').trim() || t===(p.address||'').trim()){ e.title=siteName(p); saveEst(e); }
}
/* 현장을 고르면 그 현장에 연결된 견적도 함께 선택합니다 */
function selectSite(id){
  S.curPid=id; ls.set('curPid',id||null);
  const p=S.projects.get(id);
  if(p?.estimateId && S.estimates.has(p.estimateId)) setCur(p.estimateId);
}
function setCur(id){ S.curId=id; ls.set('cur',id||null); }
function strip(o){ const {id,...rest}=o; return rest; }

function applyRecord(col,id,data){
  if(col==='materials'){ if(data) S.materials.set(id,{...data,id}); else S.materials.delete(id); }
  else if(col==='estimates'){ if(data) S.estimates.set(id,{...data,id}); else S.estimates.delete(id); }
  else if(col==='projects'){ if(data) S.projects.set(id,{...data,id}); else S.projects.delete(id); }
  else if(col==='sheets'){ if(data) S.sheets.set(id,{...data,id}); else S.sheets.delete(id); }
  else if(col==='vendors'){ if(data) S.vendors.set(id,{...data,id}); else S.vendors.delete(id); }
  else if(col==='settings' && id==='company'){ S.company=data||{}; }
  else if(col==='settings'){ S.settings=S.settings||{}; if(data) S.settings[id]=data; else delete S.settings[id]; }
}
async function loadLocal(){
  const ok = await idb.open();
  if(!ok) toast('이 브라우저는 기기 저장을 막고 있습니다. 로그인하면 클라우드에만 저장됩니다.');
  const recs = await idb.all();
  recs.forEach(r=>{ if(!r.deleted) applyRecord(r.col,r.id,r.data); });
  S.curId = ls.get('cur');
  if(!S.estimates.has(S.curId)) S.curId=[...S.estimates.values()].sort((a,b)=>(b.updated||0)-(a.updated||0))[0]?.id||null;
  migrateVendors();
  migrateLinesV2();
  ensureTempProcess();
  S.estimates.forEach(e=>applyTempArea(e,true));
  if(!tempTpl().length){
    const src=[...S.estimates.values()].map(e=>(e.processes||[]).find(p=>p.k==='temp')).find(p=>p&&(p.lines||[]).length);
    if(src) saveTempTpl(src.lines);
  }
  S.curPid = ls.get('curPid');
  if(!S.projects.has(S.curPid)) S.curPid=[...S.projects.values()].sort((a,b)=>(b.updated||0)-(a.updated||0))[0]?.id||null;
}

/* writes: debounced per record, flushed when the app goes to background */
const pending = new Map();
function queueWrite(col,id,getData,ms=500){
  const key=col+'/'+id;
  clearTimeout(pending.get(key)?.t);
  const fn=()=>{ pending.delete(key); const d=getData(); if(d==null) return; writeRecord(col,id,d); };
  pending.set(key,{t:setTimeout(fn,ms),fn});
}
function flushWrites(){ [...pending.values()].forEach(p=>{ clearTimeout(p.t); p.fn(); }); }
/* 삭제할 때 아직 저장 대기 중인 수정이 남아 있으면 지운 항목이 되살아납니다 */
function cancelWrite(col,id){ const key=col+'/'+id, p=pending.get(key); if(p){ clearTimeout(p.t); pending.delete(key); } }
async function writeRecord(col,id,data,deleted=false){
  await idb.put({key:col+'/'+id,col,id,data,updated:Date.now(),dirty:true,deleted,deletedAt:deleted?Date.now():undefined});
  scheduleSync();
}
/* 지운 것은 내용을 남겨 두었다가 되돌릴 수 있게 합니다 */
async function trashList(){
  const rows=await idb.all();
  return rows.filter(r=>r.deleted&&r.data).sort((a,b)=>(b.deletedAt||b.updated||0)-(a.deletedAt||a.updated||0));
}
async function restoreRecord(col,id){
  const r=await idb.get(col+'/'+id);
  if(!r||!r.data) return false;
  applyRecord(col,id,r.data);
  await idb.put({...r,deleted:false,deletedAt:undefined,updated:Date.now(),dirty:true});
  scheduleSync();
  return true;
}
/* 완전히 지우기 — 되돌릴 내용까지 없애고 서버에도 같은 상태를 보냅니다 */
async function purgeRecord(col,id){
  cancelWrite(col,id);
  await idb.put({key:col+'/'+id,col,id,data:null,updated:Date.now(),dirty:true,deleted:true,deletedAt:Date.now()});
  scheduleSync();
}
/* 휴지통 화면 그리기 */
async function showTrash(){
  const box=document.getElementById('trashBox'); if(!box) return;
  const rows=await trashList();
  const label={estimates:'견적',projects:'현장',materials:'자재',vendors:'업체',sheets:'단가표 사진'};
  const nameOf=r=>{ const d=r.data||{};
    return r.col==='estimates'?(d.title||'제목 없음')
      :r.col==='projects'?(d.name||d.address||'이름 없음')
      :r.col==='materials'?(d.name||'이름 없음')
      :r.col==='vendors'?(d.name||'이름 없음'):(d.name||'사진'); };
  box.innerHTML = rows.length
    ? `<div class="row" style="margin-top:10px">
        <span class="muted small">${rows.length}개 · 그냥 두면 30일 뒤 저절로 사라집니다</span>
        <span class="spacer"></span>
        <button class="btn ghost sm danger" data-act="purgeAllTrash">전체 비우기</button>
      </div>
      <div style="display:flex;flex-direction:column;gap:8px;margin-top:8px">${rows.map(r=>`<div class="row" style="border:1px solid var(--line2);border-radius:8px;padding:8px 10px">
        <span class="badge">${label[r.col]||r.col}</span>
        <b style="flex:1;min-width:120px">${esc(nameOf(r))}</b>
        <span class="muted small">${new Date(r.deletedAt||r.updated).toLocaleString('ko-KR')}</span>
        <button class="btn sm pri" data-act="restoreTrash" data-col="${r.col}" data-id="${r.id}">되돌리기</button>
        <button class="btn ghost sm danger" data-act="purgeTrash" data-col="${r.col}" data-id="${r.id}" data-name="${esc(nameOf(r))}">완전히 지우기</button>
      </div>`).join('')}</div>`
    : '<p class="muted small" style="margin:10px 0 0">되돌릴 수 있는 항목이 없습니다.</p>';
}
const saveMat = m => queueWrite('materials',m.id,()=>S.materials.has(m.id)?strip(S.materials.get(m.id)):null);
const saveEst = e => { e.updated=Date.now(); queueWrite('estimates',e.id,()=>S.estimates.has(e.id)?strip(S.estimates.get(e.id)):null); };
const saveCo = () => queueWrite('settings','company',()=>S.company);
const saveVendor = v => { v.updated=Date.now(); queueWrite('vendors',v.id,()=>S.vendors.has(v.id)?strip(S.vendors.get(v.id)):null); };
function deleteVendor(id){ const v=S.vendors.get(id); cancelWrite('vendors',id); S.vendors.delete(id); writeRecord('vendors',id,v?strip(v):null,true); undoToast('업체',()=>restoreRecord('vendors',id)); }
const vendorName = id => S.vendors.get(id)?.name || '';
/* 공정에 맞는 업체 (전체 공정으로 등록된 업체 포함) */
const vendorsFor = k => [...S.vendors.values()]
  .filter(v=>!k||!v.process||v.process==='all'||v.process===k)
  .sort((a,b)=>String(a.name).localeCompare(String(b.name),'ko'));
/* 예전에 글자로 적어둔 업체명을 업체 목록으로 옮깁니다 */
function migrateVendors(){
  const byName=new Map([...S.vendors.values()].map(v=>[v.name.trim(),v]));
  let made=0;
  const touch=(name,process)=>{
    const t=(name||'').trim(); if(!t) return null;
    if(byName.has(t)) return byName.get(t);
    const v={id:uid(),name:t,process:process||'all',phone:'',memo:'',updated:Date.now()};
    S.vendors.set(v.id,v); byName.set(t,v); saveVendor(v); made++; return v;
  };
  S.materials.forEach(m=>{ if(m.vendor&&!m.vendorId){ const v=touch(m.vendor,m.process); if(v){ m.vendorId=v.id; saveMat(m); } } });
  S.estimates.forEach(e=>(e.processes||[]).forEach(p=>{ if(p.vendor&&!p.vendorId){ const v=touch(p.vendor,p.k); if(v){ p.vendorId=v.id; saveEst(e); } } }));
  return made;
}
const saveProj = p => { p.updated=Date.now(); queueWrite('projects',p.id,()=>S.projects.has(p.id)?strip(S.projects.get(p.id)):null); if(p.share?.on) schedulePublish(p.id); scheduleCalFeed(); };
function deleteMat(id){ const m=S.materials.get(id); cancelWrite('materials',id); S.materials.delete(id); writeRecord('materials',id,m?strip(m):null,true); undoToast('자재',()=>restoreRecord('materials',id)); }
function deleteEst(id){ const e=S.estimates.get(id); cancelWrite('estimates',id); S.estimates.delete(id); writeRecord('estimates',id,e?strip(e):null,true); undoToast('견적',()=>restoreRecord('estimates',id)); }
function deleteProj(id){ const p=S.projects.get(id); if(p?.share?.token) unpublishShare(p.share.token);
  cancelWrite('projects',id); S.projects.delete(id); writeRecord('projects',id,p?strip(p):null,true); undoToast('현장',()=>restoreRecord('projects',id)); }

/* ---------- cloud sync (Supabase) ---------- */
const CFG = window.APP_CONFIG || {};
const sbConf = () => ({ url:(CFG.SUPABASE_URL||ls.get('sb_url')||'').trim(), key:(CFG.SUPABASE_KEY||ls.get('sb_key')||'').trim() });
let sb=null, session=null, syncing=false, syncAgain=false, syncTimer=null, lastSyncAt=null, syncErr='';
let rtChannel=null, RT_OK=false, RT_SEEN=false, pushedSomething=false, rtLastAt=null;
const CLIENT_ID = Math.random().toString(36).slice(2);   // 이 기기를 구분하는 이름
/* 내가 올렸다고 다른 기기에 알려 줍니다 */
function tellOtherDevices(){
  if(!rtChannel||!RT_OK) return;
  try{ rtChannel.send({type:'broadcast',event:'changed',payload:{from:CLIENT_ID,at:Date.now()}}); }
  catch(e){ console.warn('알림 실패',e); }
}
/* 다른 기기에서 고친 내용을 곧바로 받아옵니다 (서버가 알려주는 대로) */
function startRealtime(){
  stopRealtime();
  if(!sb||!session||window.__viewerMode) return;
  try{
    rtChannel=sb.channel('records-'+session.user.id,{config:{broadcast:{self:false}}})
      /* 다른 기기가 "바꿨다"고 알려주면 바로 받아옵니다 (서버 설정이 필요 없습니다) */
      .on('broadcast',{event:'changed'}, msg=>{
        if(msg?.payload?.from===CLIENT_ID) return;
        RT_SEEN=true; rtLastAt=new Date(); scheduleSync(200);
      })
      /* 서버가 표 변경을 알려주도록 켜 두었다면 그것도 함께 듣습니다 */
      .on('postgres_changes',
          {event:'*',schema:'public',table:'records',filter:'user_id=eq.'+session.user.id},
          ()=>{ RT_SEEN=true; rtLastAt=new Date(); scheduleSync(250); })
      .subscribe(st=>{ RT_OK = st==='SUBSCRIBED'; updatePill(); });
  }catch(e){ console.warn('realtime',e); RT_OK=false; }
}
function stopRealtime(){
  if(!rtChannel) return;
  try{ sb?.removeChannel(rtChannel); }catch(e){}
  rtChannel=null; RT_OK=false;
}
/* 화면으로 돌아오거나 인터넷이 붙으면 바로 맞춰봅니다 */
/* 실시간 연결이 정말 살아 있는지 봅니다.
   아이폰·아이패드는 앱을 내려두면 연결이 끊기는데, 껍데기는 남아 있어서
   "있다"고만 보고 다시 잇지 않으면 다른 기기 변경을 못 받습니다. */
function rtAlive(){
  try{ return !!rtChannel && rtChannel.state==='joined' && sb?.realtime?.isConnected?.()!==false; }
  catch(e){ return false; }
}
function wakeSync(){
  if(window.__viewerMode||!sb||!session) return;
  if(!rtAlive()) startRealtime();     // 끊겨 있으면 새로 잇습니다
  sync();                            // 기다리지 않고 바로 맞춰봅니다
}
function initSupabase(){
  const {url,key}=sbConf();
  if(!url||!key||!window.supabase) return null;
  try{ return window.supabase.createClient(url,key,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:false}}); }catch(e){ console.warn(e); return null; }
}
function scheduleSync(ms=800){ clearTimeout(syncTimer); syncTimer=setTimeout(sync,ms); updatePill(); }
async function countDirty(){ return (await idb.all()).filter(r=>r.dirty).length; }
async function sync(){
  if(!sb||!session){ updatePill(); return; }
  if(!navigator.onLine){ updatePill(); return; }
  if(syncing){ syncAgain=true; return; }
  syncing=true; syncErr=''; updatePill();
  try{ pushedSomething=false; await push(); await pull(); lastSyncAt=new Date(); scheduleCalFeed(4000);
    republishShares();
       if(pushedSomething) tellOtherDevices(); }
  catch(e){ console.warn('sync',e); syncErr=e?.message||String(e); }
  finally{ syncing=false; updatePill(); if(syncAgain){ syncAgain=false; scheduleSync(300); } }
}
async function push(){
  const dirty=(await idb.all()).filter(r=>r.dirty);
  const userId=session.user.id;
  if(dirty.length) pushedSomething=true;         // 올린 게 있으면 다른 기기에 알려줍니다
  for(let i=0;i<dirty.length;i+=15){
    const chunk=dirty.slice(i,i+15);
    const rows=chunk.map(r=>({user_id:userId,col:r.col,id:r.id,data:r.data,deleted:!!r.deleted,client_updated:r.updated}));
    const {error}=await sb.from('records').upsert(rows,{onConflict:'user_id,col,id'});
    if(error) throw error;
    for(const r of chunk){
      const now=await idb.get(r.key);
      if(now && now.updated===r.updated){ now.dirty=false; await idb.put(now); }
    }
  }
}
async function pull(){
  const userId=session.user.id, markKey='pull:'+userId;
  let since=ls.get(markKey)||'1970-01-01T00:00:00Z';
  let changed=false;
  for(let page=0;page<50;page++){
    // first page re-reads a few seconds back (commits in flight); later pages use >= so rows sharing a timestamp aren't skipped
    let q=sb.from('records').select('col,id,data,deleted,client_updated,updated_at');
    q = page===0 ? q.gt('updated_at',new Date(new Date(since).getTime()-3000).toISOString()) : q.gte('updated_at',since);
    const {data,error}=await q.order('updated_at',{ascending:true}).limit(200);
    if(error) throw error;
    let advanced=false;
    for(const row of data){
      const key=row.col+'/'+row.id, local=await idb.get(key);
      if(row.updated_at>since){ since=row.updated_at; advanced=true; }
      if(local && local.dirty && local.updated>=Number(row.client_updated)) continue;
      if(local && !local.dirty && local.updated===Number(row.client_updated) && !row.deleted) continue;
      if(row.deleted){
        await idb.put({key,col:row.col,id:row.id,data:row.data||local?.data||null,updated:Number(row.client_updated),dirty:false,deleted:true,deletedAt:Number(row.client_updated)});
        applyRecord(row.col,row.id,null); changed=true; }
      else { await idb.put({key,col:row.col,id:row.id,data:row.data,updated:Number(row.client_updated),dirty:false,deleted:false}); applyRecord(row.col,row.id,row.data); changed=true; }
    }
    ls.set(markKey,since);
    if(data.length<200||!advanced) break;
  }
  if(changed){ if(!S.estimates.has(S.curId)) setCur([...S.estimates.values()].sort((a,b)=>(b.updated||0)-(a.updated||0))[0]?.id||null); safeRender(); }
}
async function updatePill(){
  if(window.__viewerMode) return;
  const box=$('#topSync'); if(box) box.hidden=false;
  /* 윗줄에는 버전만. 새 버전이 와 있으면 주황색으로 바뀝니다.
     동기화 상태와 오류는 설정 화면에서 봅니다. */
  const bu=$('#btnUpdate'); if(!bu) return;
  const ready=!!swReg?.waiting;
  const newer=!ready && SRV_VER && SRV_VER!==APP_VERSION;
  bu.classList.toggle('need', ready||!!newer);
  bu.textContent = ready ? 'v'+APP_VERSION+' → 새 버전 적용'
    : (newer && UPDATE_STUCK) ? 'v'+SRV_VER+' 새로 받기'
    : newer ? 'v'+SRV_VER+' 받는 중…' : 'v'+APP_VERSION;
  bu.title = ready ? '눌러서 새 버전으로 바꾸기'
    : (newer && UPDATE_STUCK) ? '눌러서 앱을 통째로 새로 받습니다 (자료는 그대로입니다)'
    : '눌러서 새 버전 확인 (지금 v'+APP_VERSION+')';
}

/* ---------- calculation ---------- */
const UNITS = ['㎡','평','식','인','롤','박스','장','포','통','말','개','m','kg','대','매','세트'];
const CUSTOM_UNIT = new Set();          // 직접 입력으로 열어둔 자재
const CUSTOM_UNIT_REV = new Set();      // 사진에서 읽은 줄 중 직접 입력으로 열어둔 것
const CUSTOM_WORKER = new Set();        // 담당을 직접 입력으로 열어둔 작업
/* 공정 일정의 담당 — 그 공정 업체 목록에서 고릅니다 */
function workerCell(t,ti){
  const list=vendorsFor(t.proc||'');
  const names=list.map(v=>v.name);
  const custom=CUSTOM_WORKER.has(t.id) || (t.worker && !names.includes(t.worker));
  return `<select class="f" id="t${ti}-wsel" data-taskworker="${ti}">
      <option value="" ${!custom&&!t.worker?'selected':''}>— 담당 고르기 —</option>
      ${list.map(v=>`<option value="${esc(v.name)}" ${!custom&&t.worker===v.name?'selected':''}>${esc(v.name)}</option>`).join('')}
      <option value="__custom" ${custom?'selected':''}>직접 입력</option>
    </select>
    ${custom?`<input class="f" id="t${ti}-w" data-bind="task:${ti}:worker" value="${esc(t.worker||'')}" placeholder="예: 김반장" style="margin-top:4px">`:''}`;
}
/* 사진에서 읽은 줄의 단위 고르기 */
function revUnitCell(it,i){
  const custom = CUSTOM_UNIT_REV.has(i) || (it.unit && !UNITS.includes(it.unit));
  return `<select class="f" id="rv-${i}-unitsel" data-revunit="${i}">
      <option value="" ${!custom&&!it.unit?'selected':''}>— 고르기 —</option>
      ${UNITS.map(u=>`<option value="${u}" ${!custom&&it.unit===u?'selected':''}>${u}</option>`).join('')}
      <option value="__custom" ${custom?'selected':''}>직접 입력</option>
    </select>
    ${custom?`<input class="f" id="rv-${i}-unit" data-bind="rev:${i}:unit" value="${esc(it.unit||'')}" placeholder="단위" style="margin-top:4px">`:''}`;
}
/* 업체 칸: 등록된 업체를 고르거나 직접 적습니다 */
function vendorCell(m){
  const custom = !m.vendorId;
  return `<select class="f" id="m-${m.id}-vendorsel" data-matvendor="${m.id}" >
      ${[...S.vendors.values()].sort((a,b)=>String(a.name).localeCompare(String(b.name),'ko'))
        .map(v=>`<option value="${v.id}" ${m.vendorId===v.id?'selected':''}>${esc(v.name||'(이름 없음)')}</option>`).join('')}
      <option value="__custom" ${custom?'selected':''}>직접 입력</option>
    </select>
    ${custom?`<input class="f" id="m-${m.id}-vendor" data-bind="mat:${m.id}:vendor" value="${esc(m.vendor||'')}" placeholder="업체명" style="margin-top:4px">`:''}`;
}
function unitCell(m){
  const custom = CUSTOM_UNIT.has(m.id) || (m.unit && !UNITS.includes(m.unit));
  return `<select class="f" id="m-${m.id}-unitsel" data-unitsel="${m.id}" >
      ${UNITS.map(u=>`<option value="${u}" ${!custom&&m.unit===u?'selected':''}>${u}</option>`).join('')}
      <option value="__custom" ${custom?'selected':''}>직접 입력</option>
    </select>
    ${custom?`<input class="f" id="m-${m.id}-unit" data-bind="mat:${m.id}:unit" value="${esc(m.unit||'')}" placeholder="단위" style="margin-top:4px">`:''}`;
}
const FRAC_UNITS = ['m','kg','L','ℓ','㎏'];
function calcLine(l){
  const qty=num(l.qty), mp=num(l.matPrice??l.unitPrice), lp=num(l.laborPrice);
  const mat=qty*mp, labor=qty*lp;
  return {qty, matPrice:mp, laborPrice:lp, mat, labor, total:mat+labor};
}
function calcProc(p, margin){
  const area=num(p.area);
  const lines=(p.lines||[]).map(calcLine);
  const mat=lines.reduce((s,x)=>s+x.mat,0);
  const matVat=Math.round(mat*0.1);                       // 자재에만 부가세
  const labor=lines.reduce((s,x)=>s+x.labor,0) + area*num(p.laborPerM2) + num(p.laborLump);
  const cost=mat+matVat+labor;
  const price=Math.round(cost*(1+margin/100)/1000)*1000;
  return {area,lines,mat,matVat,labor,cost,price,perM2: area>0?cost/area:0};
}
function calcEst(e){
  const margin=num(e.margin);
  const procs=(e.processes||[]).map(p=>calcProc(p,margin));
  const mat=procs.reduce((s,x)=>s+x.mat,0);
  const matVat=procs.reduce((s,x)=>s+x.matVat,0);
  const labor=procs.reduce((s,x)=>s+x.labor,0);
  const cost=mat+matVat+labor;
  const gross=procs.reduce((s,x)=>s+x.price,0);
  const total=Math.max(0,gross-num(e.discount));
  return {procs,mat,matVat,labor,cost,gross,supply:total,vat:0,total,profit:total-cost,margin};
}
/* ---------- model helpers ---------- */
/* 가설공사 기본 양식 (설정에 저장) */
const tempTpl = () => (S.settings?.tempTpl?.lines)||[];
function saveTempTpl(lines){
  S.settings=S.settings||{};
  S.settings.tempTpl={lines:(lines||[]).map(l=>({...l,id:undefined,qty:num(l.qty),memo:l.memo||''}))};
  queueWrite('settings','tempTpl',()=>S.settings.tempTpl,0);
}
/* 견적 면적(㎡)을 가설공사에 그대로 적용합니다 */
function estAreaM2(e){
  const {val,unit}=sizeOf(e.client||{});
  const v=num(val); if(!v) return 0;
  return unit==='py' ? Math.round(v*PY*10)/10 : v;
}
function applyTempArea(e,save){
  const p=(e.processes||[]).find(x=>x.k==='temp'); if(!p) return false;
  const a=estAreaM2(e); if(!a) return false;
  const before=JSON.stringify([p.area,(p.lines||[]).map(l=>l.qty)]);
  p.area=a; p.areaText=String(a);
  (p.lines||[]).forEach(l=>{ if(l.autoQty!==false && (l.unit==='㎡'||l.unit==='평')){
    l.qty = l.unit==='평' ? Math.round(a/PY*10)/10 : a; } });
  const changed=JSON.stringify([p.area,(p.lines||[]).map(l=>l.qty)])!==before;
  if(changed&&save) saveEst(e);
  return changed;
}
function newEstimate(){
  const n=S.estimates.size+1;
  return {id:uid(),no:today().replace(/-/g,'')+'-'+String(n).padStart(2,'0'),title:'',
    client:{name:'',phone:'',address:'',size:''},date:today(),validDays:30,margin:20,discount:0,vat:true,
    showLinePrice:false,showImages:true,notes:'· 본 견적은 현장 실측 후 변동될 수 있습니다.\n· 계약금 10% / 중도금 40% / 잔금 50%\n· 공사 기간 중 추가 요청 사항은 별도 협의합니다.',
    processes:[{id:uid(),k:'temp',area:0,laborPerM2:0,laborLump:0,
      lines:tempTpl().map(l=>({...l,id:uid()}))}],updated:Date.now()};
}
/* 견적에 직접 적은 자재를 단가표에 저장하고, 단가표를 고치면 견적도 따라오게 합니다 */
function syncLineToMaterial(e,p,l){
  if(!l || !String(l.name||'').trim()) return;
  const pi=(e.processes||[]).indexOf(p);
  const vendorId=p.vendorId||LINE_VENDOR[pi]||'';    // 자재 추가할 때 고른 업체를 물려줍니다
  const vendor=vendorName(vendorId)||(p.vendor||'').trim();
  if(l.mid && S.materials.has(l.mid)) return;   // 이미 단가표에 있는 자재는 견적에서 고쳐도 그대로 둡니다
  const m={id:uid(),name:l.name,spec:l.spec||'',process:p.k,vendor,vendorId,unit:l.unit||'',unitPrice:num(l.matPrice),laborPrice:num(l.laborPrice||0),
    coverage:1,loss:0,mode:'area',note:'',updated:Date.now()};
  S.materials.set(m.id,m); saveMat(m); l.mid=m.id; saveEst(e);
}
const linesUsing = mid => {
  const out=[];
  S.estimates.forEach(e=>(e.processes||[]).forEach(p=>(p.lines||[]).forEach(l=>{ if(l.mid===mid) out.push({e,p,l}); })));
  return out;
};
function syncMaterialToLines(m){
  let touched=0;
  S.estimates.forEach(e=>{
    let hit=false;
    (e.processes||[]).forEach(p=>(p.lines||[]).forEach(l=>{
      if(l.mid!==m.id) return;
      l.name=m.name; l.spec=m.spec||''; l.unit=m.unit||'';
      l.matPrice=num(m.unitPrice); l.laborPrice=num(m.laborPrice||0);
      hit=true; touched++;
    }));
    if(hit) saveEst(e);
  });
  return touched;
}
/* 예전 방식(면적·로스·1단위 시공㎡)으로 적어둔 줄을 수량 방식으로 옮깁니다. 금액은 그대로 유지됩니다. */
/* 모든 견적의 첫 공정을 가설공사로 둡니다 */
function ensureTempProcess(){
  S.estimates.forEach(e=>{
    if(e.tempAdded) return;
    e.processes=e.processes||[];
    const i=e.processes.findIndex(p=>p.k==='temp');
    if(i<0) e.processes.unshift({id:uid(),k:'temp',area:0,laborPerM2:0,laborLump:0,lines:[]});
    else if(i>0){ const [tp]=e.processes.splice(i,1); e.processes.unshift(tp); }
    e.tempAdded=true; saveEst(e);
  });
}
function migrateLinesV2(){
  S.estimates.forEach(e=>{
    if(e.v2) return;
    (e.processes||[]).forEach(p=>{
      const area=num(p.area);
      (p.lines||[]).forEach(l=>{
        if(l.matPrice==null){
          const cov=num(l.coverage), loss=num(l.loss), price=num(l.unitPrice);
          const la=(l.area===''||l.area==null)?area:num(l.area);
          let qty;
          if(l.mode==='qty'||cov<=0) qty=num(l.qty);
          else { const raw=la*(1+loss/100)/cov; qty=FRAC_UNITS.includes(l.unit)?Math.ceil(raw*10)/10:Math.ceil(raw-1e-9); }
          l.qty=qty; l.matPrice=price; l.laborPrice=0;
        }
      });
      const legacyLabor=area*num(p.laborPerM2)+num(p.laborLump);
      if(legacyLabor>0){
        p.lines=p.lines||[];
        p.lines.push({id:uid(),name:'시공비',spec:'',unit:'식',qty:1,matPrice:0,laborPrice:legacyLabor,memo:''});
        p.laborPerM2=0; p.laborLump=0;
      }
    });
    e.v2=true; saveEst(e);
  });
}
function lineFromMat(m){ return {mid:m.id,name:m.name,spec:m.spec||'',unit:m.unit||'㎡',qty:1,matPrice:num(m.unitPrice),laborPrice:num(m.laborPrice||0),memo:''}; }
function ensureProc(e,k){ let p=e.processes.find(x=>x.k===k); if(!p){ p={id:uid(),k,area:0,laborPerM2:0,laborLump:0,lines:[]}; e.processes.push(p); } return p; }
function lineImg(l,k){ const m=l.mid&&S.materials.get(l.mid); return m?.image || swatch((PMAP[k]||PMAP.etc).pat, m?.tone); }
function matImg(m){ return m.image || swatch((PMAP[m.process]||PMAP.etc).pat, m.tone); }
function matPerM2(m){ const c=num(m.coverage); return (m.mode!=='qty'&&c>0) ? num(m.unitPrice)/c*(1+num(m.loss)/100) : null; }
const perM2Html = v => v==null ? '<span class="muted small">수량 기준</span>' : won(v)+'원';
/* "84", "84㎡", "26평" 무엇을 넣어도 알아서 읽습니다. 평은 올림. */
const ceilPy = m2 => Math.round(m2/PY);   // 평수는 반올림
function parseArea(s){
  const txt=String(s??''), v=parseFloat(txt.replace(/,/g,'').match(/-?[\d.]+/)?.[0]||'');
  if(!isFinite(v)||v<=0) return {m2:0,py:0,typed:''};
  const inPy=/평/.test(txt);
  const m2 = inPy ? Math.round(v*PY*10)/10 : v;
  return {m2, py:ceilPy(m2), typed:inPy?'평':'㎡'};
}
/* 면적: 숫자 + 단위(㎡/평)를 따로 저장하고, 반대 단위를 같은 크기 글씨로 보여줍니다 */
function sizeOf(c){
  if(c && c.sizeVal!=null && c.sizeVal!=='') return {val:c.sizeVal, unit:c.sizeUnit==='py'?'py':'m2'};
  const a=parseArea(c?.size);                      // 예전에 글로 적어둔 값 읽기
  if(!a.m2) return {val:'', unit:'m2'};
  return a.typed==='평' ? {val:Math.round(a.m2/PY*10)/10, unit:'py'} : {val:a.m2, unit:'m2'};
}
function sizeConv(c){
  const {val,unit}=sizeOf(c); const v=num(val); if(!v) return '';
  return unit==='py' ? `= ${r1(v*PY)}㎡` : `= ${ceilPy(v)}평`;
}
function sizeText(c){
  const {val,unit}=sizeOf(c); const v=num(val); if(!v) return '';
  return unit==='py' ? `${r1(v)}평 (${r1(v*PY)}㎡)` : `${r1(v)}㎡ (${ceilPy(v)}평)`;
}
function areaHint(s){
  if(/평/.test(String(s))&&/㎡|m2/i.test(String(s))) return '';   // 이미 둘 다 적혀 있으면 그대로 둡니다
  const a=parseArea(s); if(!a.m2) return '';
  return a.typed==='평' ? `= ${r1(a.m2)}㎡` : `= ${a.py}평`;
}
const sizeHint = areaHint;

/* ---------- views ---------- */
let VIEW=ls.get('view','home');
let HOME_SEL=null, HOME_NEW=false, HUB_GALLERY=false;
let MAT_FILTER='all', VENDOR_FILTER='all';
let IMPORT={files:[],urls:[],busy:false,items:null,memo:'',err:''};
/* 사진에서 읽어낸 자재는 저장을 누르기 전까지 이 기기에 적어 둡니다.
   다른 탭에 갔다 오거나 앱이 꺼졌다 켜져도 그대로 남습니다. */
const IMPORT_KEY='importDraft';
let IMPORT_SAVE_T=null;
function saveImportDraft(now){
  clearTimeout(IMPORT_SAVE_T);
  const write=()=>{ try{
    if(IMPORT.items&&IMPORT.items.length) ls.set(IMPORT_KEY,JSON.stringify({items:IMPORT.items,memo:IMPORT.memo||'',at:IMPORT.draftAt||Date.now()}));
    else ls.set(IMPORT_KEY,null);
  }catch{} };
  now ? write() : IMPORT_SAVE_T=setTimeout(write,400);
}
function loadImportDraft(){
  try{
    const raw=ls.get(IMPORT_KEY); if(!raw) return;
    const d=JSON.parse(raw);
    if(d&&Array.isArray(d.items)&&d.items.length){ IMPORT.items=d.items; IMPORT.memo=d.memo||''; IMPORT.draftAt=d.at||Date.now(); }
  }catch{}
}
function clearImportDraft(){ IMPORT={files:[],urls:[],busy:false,items:null,memo:'',err:''}; ls.set(IMPORT_KEY,null); }
let AUTH={mode:'login',busy:false,err:'',skipped:ls.get('skipLogin')==='1'};

function needLogin(){ return sb && !session && !AUTH.skipped; }
/* 화면을 다시 그려도 보던 자리와 쓰던 칸이 그대로 있게 합니다.
   (단위를 바꾸거나 업체를 고를 때 화면이 위로 튀지 않게) */
let LAST_VIEW=null;
const SIDE_BOXES='.tbl-wrap,.xls-stage,.doc-stage,.pv-stage,.gantt-scroll';
function keepPlace(){
  const a=document.activeElement, app=$('#app');
  const inApp = !!(a && app && app.contains(a));
  let sel=null;
  if(inApp && /INPUT|TEXTAREA/.test(a.tagName)){
    try{ sel={start:a.selectionStart, end:a.selectionEnd}; }catch{}   // 날짜·숫자 칸은 못 읽는 경우가 있습니다
  }
  return { x:window.scrollX, y:window.scrollY,
    id: inApp && a.id ? a.id : '', sel,
    side: [...document.querySelectorAll(SIDE_BOXES)].map(el=>[el.scrollLeft,el.scrollTop]) };
}
function restorePlace(k){
  window.scrollTo(k.x,k.y);
  const boxes=document.querySelectorAll(SIDE_BOXES);
  k.side.forEach(([l,t],i)=>{ const el=boxes[i]; if(el){ el.scrollLeft=l; el.scrollTop=t; } });
  if(!k.id) return;
  const el=document.getElementById(k.id); if(!el) return;
  el.focus({preventScroll:true});
  if(k.sel){ try{ el.setSelectionRange(k.sel.start,k.sel.end); }catch{} }
}
function render(){
  const tabs=$('#tabs');
  if(needLogin()){ tabs.hidden=true; $('#app').innerHTML=renderAuth(); updatePill(); return; }
  const same = LAST_VIEW===VIEW;             // 같은 화면을 다시 그릴 때만 자리를 지킵니다
  const keep = same ? keepPlace() : null;
  tabs.hidden=false;
  if(VIEW==='mat'||VIEW==='doc'){ VIEW='est'; ls.set('view',VIEW); }   // 자재·고객용 화면은 견적 안으로 합쳤습니다
  ['home','est','sched','gal','vend','set'].forEach(v=>$('#tab-'+v)?.setAttribute('aria-selected',String(v===VIEW)));
  const app=$('#app');
  if(VIEW==='home') app.innerHTML=renderHome();
  else if(VIEW==='sched') app.innerHTML=renderSched();
  else if(VIEW==='gal') app.innerHTML=renderGalleryTab();
  else if(VIEW==='vend') app.innerHTML=renderAnalysis();   // 업체 자리를 분석(원가분석)으로 바꿨습니다
  else if(VIEW==='set') app.innerHTML=renderSettings();
  else app.innerHTML=renderEst();
  showImportPending();
  autoSizeAll();
  updatePill();
  LAST_VIEW=VIEW;
  if(keep) restorePlace(keep);
  const shs=document.querySelector('.sh-scroll'); if(shs&&SCHED_SX) shs.scrollLeft=SCHED_SX;
}
let renderDeferred=false;
function safeRender(){
  const a=document.activeElement;
  if(a && a.closest?.('#app') && /INPUT|TEXTAREA|SELECT/.test(a.tagName)){ renderDeferred=true; return; }
  render();
}
document.addEventListener('keydown',ev=>{
  /* 금액 칸에서 엔터 → 바로 셈하고 아래 금액 칸으로 내려갑니다 */
  if(ev.key==='Enter' && !ev.shiftKey){
    const m=ev.target;
    if(m && m.tagName==='INPUT' && m.classList.contains('won') && m.closest('.qtbl')){
      ev.preventDefault();
      const pct=/^qex:\d+:v$/.test(m.dataset.bind||'') && String((curProj()?.quote?.extras||[])[+((m.dataset.bind||'').split(':')[1])]?.mode||'').indexOf('%')>=0;
      m.value = pct ? String(num(m.value)) : won(num(m.value));
      const box=m.closest('.modal')||document;
      const all=[...box.querySelectorAll('.qtbl input.won')];
      const i=all.indexOf(m);
      const next=all[i+1];
      if(next){ next.focus(); try{ next.select(); }catch{} } else m.blur();
      return;
    }
  }
  /* 견적 줄에서 엔터 → 같은 품명으로 한 줄 더 */
  if(ev.key==='Enter' && !ev.shiftKey){
    const el=ev.target;
    const b=el?.dataset?.bind||'';
    if(b.startsWith('line:')){
      const [,pi,li]=b.split(':'); const e=cur(), p=e?.processes[+pi], l=p?.lines[+li];
      if(p&&l){
        ev.preventDefault();
        const copy={...l, id:uid(), qty:1, memo:''};
        p.lines.splice(+li+1,0,copy); saveEst(e); render();
        setTimeout(()=>{ const q=document.getElementById(`p${pi}l${+li+1}-qty`); q?.focus(); q?.select(); },60);
        return;
      }
    }
  }
  const c=ev.target.closest?.('.card'); if(!c) return;
  if(ev.key==='Enter'||ev.key===' '){ ev.preventDefault(); c.click(); }
});
/* 줄을 끌어서 순서 바꾸기 */
let DRAG=null;
document.addEventListener('pointerdown',ev=>{
  const g=ev.target.closest?.('.grip'); if(!g) return;
  const tr=g.closest('tr'), tbody=tr?.parentElement; if(!tbody) return;
  ev.preventDefault();
  const [pi]=g.dataset.grip.split(':').map(Number);
  DRAG={pi, tr, tbody, from:[...tbody.children].indexOf(tr)};
  tr.classList.add('dragging'); document.body.classList.add('dragging-row');
  try{ g.setPointerCapture?.(ev.pointerId); }catch{}
},{passive:false});
document.addEventListener('pointermove',ev=>{
  if(!DRAG) return;
  ev.preventDefault();
  const rows=[...DRAG.tbody.children].filter(r=>r!==DRAG.tr);
  const y=ev.clientY;
  let placed=false;
  for(const r of rows){
    const b=r.getBoundingClientRect();
    if(y < b.top + b.height/2){ DRAG.tbody.insertBefore(DRAG.tr, r); placed=true; break; }
  }
  if(!placed) DRAG.tbody.appendChild(DRAG.tr);
},{passive:false});
document.addEventListener('pointerup',()=>{
  if(!DRAG) return;
  const {pi, tbody, tr, from}=DRAG;
  const to=[...tbody.children].indexOf(tr);
  tr.classList.remove('dragging'); document.body.classList.remove('dragging-row');
  DRAG=null;
  if(to<0||to===from){ render(); return; }
  const e=cur(), p=e?.processes[pi]; if(!p) return;
  const [moved]=p.lines.splice(from,1); p.lines.splice(to,0,moved);
  saveEst(e); render();
});
document.addEventListener('keydown',ev=>{
  const g=ev.target.closest?.('.grip'); if(!g) return;
  if(ev.key!=='ArrowUp'&&ev.key!=='ArrowDown') return;
  ev.preventDefault();
  const [pi,li]=g.dataset.grip.split(':').map(Number), d=ev.key==='ArrowUp'?-1:1;
  const e=cur(), p=e?.processes[pi]; if(!p||li+d<0||li+d>=p.lines.length) return;
  [p.lines[li],p.lines[li+d]]=[p.lines[li+d],p.lines[li]];
  saveEst(e); render();
  setTimeout(()=>document.querySelector(`.grip[data-grip="${pi}:${li+d}"]`)?.focus(),60);
});

/* 사진을 누르면 크게 보고, 좌우로 넘길 수 있습니다 */
let LB={list:[],i:0,el:null};
function openLightbox(list,i){
  closeLightbox();
  LB={list,i,el:document.createElement('div')};
  LB.el.className='lb';
  LB.z=1;
  LB.el.innerHTML=`<button class="lb-x" data-lb="close" aria-label="닫기">✕</button>
    <button class="lb-nav prev" data-lb="prev" aria-label="이전 사진">‹</button>
    <div class="lb-stage"><img class="lb-img" alt=""></div>
    <button class="lb-nav next" data-lb="next" aria-label="다음 사진">›</button>
    <div class="lb-zoom">
      <button class="lb-zb" data-lb="out" aria-label="작게">−</button>
      <button class="lb-zl" data-lb="fit">100%</button>
      <button class="lb-zb" data-lb="in" aria-label="크게">+</button>
    </div>
    <div class="lb-cap"></div>`;
  document.body.appendChild(LB.el);
  document.body.style.overflow='hidden';
  LB.el.addEventListener('click',e=>{
    const b=e.target.closest('[data-lb]');
    if(b){ const a=b.dataset.lb;
      if(a==='close') closeLightbox();
      else if(a==='in') lbZoom((LB.z||1)+0.5);
      else if(a==='out') lbZoom((LB.z||1)-0.5);
      else if(a==='fit') lbZoom(1);
      else stepLightbox(a==='next'?1:-1);
      return; }
    if(e.target.classList.contains('lb-img')){            // 사진을 누르면 확대·되돌리기
      if(LB.dragged){ LB.dragged=false; return; }
      lbZoom((LB.z||1)>=3 ? 1 : (LB.z||1)+1, e.clientX, e.clientY); return; }
    if(e.target===LB.el || e.target.classList.contains('lb-stage')) closeLightbox();
  });
  /* 노트북: 휠을 굴리면 확대·축소 */
  LB.el.addEventListener('wheel',e=>{
    if(!LB.el) return;
    e.preventDefault();
    lbZoom((LB.z||1) + (e.deltaY<0?0.3:-0.3), e.clientX, e.clientY);
  },{passive:false});
  /* 확대했을 때 끌어서 움직이기 */
  (()=>{ const st=LB.el.querySelector('.lb-stage'); let dx=0,dy=0,sl=0,stp=0,down=false;
    st.addEventListener('pointerdown',e=>{ if((LB.z||1)<=1) return;
      down=true; LB.dragged=false; dx=e.clientX; dy=e.clientY; sl=st.scrollLeft; stp=st.scrollTop;
      try{ st.setPointerCapture?.(e.pointerId); }catch{} st.style.cursor='grabbing'; });
    st.addEventListener('pointermove',e=>{ if(!down) return;
      const mx=e.clientX-dx, my=e.clientY-dy;
      if(Math.abs(mx)>3||Math.abs(my)>3) LB.dragged=true;
      st.scrollLeft=sl-mx; st.scrollTop=stp-my; });
    const up=()=>{ down=false; st.style.cursor=''; };
    st.addEventListener('pointerup',up); st.addEventListener('pointercancel',up);
  })();
  let x0=null;
  LB.el.addEventListener('touchstart',e=>{ x0=e.touches[0].clientX; },{passive:true});
  LB.el.addEventListener('touchend',e=>{ if(x0==null) return; const dx=e.changedTouches[0].clientX-x0; x0=null;
    if(Math.abs(dx)>50) stepLightbox(dx<0?1:-1); },{passive:true});
  document.addEventListener('keydown',lbKey);
  paintLightbox();
}
function lbKey(e){
  if(!LB.el) return;
  if(e.key==='Escape') closeLightbox();
  else if(e.key==='+'||e.key==='=') lbZoom((LB.z||1)+0.5);
  else if(e.key==='-'||e.key==='_') lbZoom((LB.z||1)-0.5);
  else if(e.key==='0') lbZoom(1);
  else if(e.key==='ArrowRight') stepLightbox(1);
  else if(e.key==='ArrowLeft') stepLightbox(-1);
}
function stepLightbox(d){ if(!LB.el||!LB.list.length) return; LB.i=(LB.i+d+LB.list.length)%LB.list.length; LB.z=1; paintLightbox(); }
/* 확대 배율 바꾸기 (누른 자리를 가운데로) */
function lbZoom(nz,cx,cy){
  if(!LB.el) return;
  const st=LB.el.querySelector('.lb-stage'); if(!st) return;
  const old=LB.z||1;
  nz=Math.max(1,Math.min(6,Math.round(nz*10)/10));
  if(nz===old) return;
  const r=st.getBoundingClientRect();
  const px=(cx==null?r.width/2:cx-r.left), py=(cy==null?r.height/2:cy-r.top);
  const rx=(st.scrollLeft+px)/(st.scrollWidth||1), ry=(st.scrollTop+py)/(st.scrollHeight||1);
  LB.z=nz; lbApplyZoom();
  st.scrollLeft=rx*st.scrollWidth-px;
  st.scrollTop =ry*st.scrollHeight-py;
}
function lbApplyZoom(){
  if(!LB.el) return;
  const img=LB.el.querySelector('.lb-img'), st=LB.el.querySelector('.lb-stage'), z=LB.z||1;
  if(!img||!st) return;
  if(z>1){ img.style.width=(z*100)+'%'; img.style.maxWidth='none'; img.style.maxHeight='none'; }
  else { img.style.width=''; img.style.maxWidth=''; img.style.maxHeight=''; }
  st.classList.toggle('zoomed',z>1);
  img.style.cursor = z>=3 ? 'zoom-out' : 'zoom-in';
  const lbl=LB.el.querySelector('.lb-zl'); if(lbl) lbl.textContent=Math.round(z*100)+'%';
}
function paintLightbox(){
  const it=LB.list[LB.i]; if(!it) return;
  LB.el.querySelector('.lb-img').src=it.url;
  lbApplyZoom();
  LB.el.querySelector('.lb-cap').innerHTML=`<b>${esc(it.cap||'')}</b><span>${LB.i+1} / ${LB.list.length}</span>`;
  const one=LB.list.length<2;
  LB.el.querySelectorAll('.lb-nav').forEach(b=>b.hidden=one);
}
function closeLightbox(){
  if(LB.el){ LB.el.remove(); document.removeEventListener('keydown',lbKey); document.body.style.overflow=''; }
  LB={list:[],i:0,el:null};
}
/* 사진을 누르면 새 창 대신 크게 보기로 */
document.addEventListener('click',ev=>{
  const a=ev.target.closest('.file a[href]'); if(!a||!a.querySelector('img')) return;
  const wrap=a.closest('.stack, .panel-b, #app') || document;
  const items=[...wrap.querySelectorAll('.file a[href] img')].map(im=>{
    const fig=im.closest('.file');
    return {url:im.src, cap:fig?.querySelector('figcaption b')?.textContent || fig?.querySelector('figcaption span')?.textContent || ''};
  });
  const idx=Math.max(0,items.findIndex(x=>x.url===a.querySelector('img').src));
  if(!items.length) return;
  ev.preventDefault(); openLightbox(items,idx);
},true);
/* 칸을 누르면 이미 있는 값이 통째로 선택돼, 지우지 않고 바로 덮어쓸 수 있습니다 */
/* 엑셀 셀을 고치면 저장하고 수식을 다시 계산합니다 */
document.addEventListener('focusout',ev=>{
  const td=ev.target.closest?.('td[data-addr][contenteditable]'); if(!td) return;
  const addr=td.dataset.addr, text=td.textContent.trim();
  if(td.dataset.before===text) return;
  saveEdit(addr,text);
},true);
document.addEventListener('toggle',ev=>{
  if(ev.target&&ev.target.id==='siteBox') ls.set('siteInfoOpen', ev.target.open?'1':'0');
},true);
document.addEventListener('focusin',ev=>{
  const td=ev.target.closest?.('td[data-addr][contenteditable]'); if(!td) return;
  if(td.dataset.f){ td.textContent=td.dataset.f; }        // 수식 칸은 수식을 보여줍니다
  td.dataset.before=td.textContent.trim();
},true);
document.addEventListener('keydown',ev=>{
  if((ev.ctrlKey||ev.metaKey)&&ev.key.toLowerCase()==='z'&&XLS&&document.getElementById('xlsStage')){ ev.preventDefault(); undoExcel(); return; }
  const td=ev.target.closest?.('td[data-addr][contenteditable]'); if(!td) return;
  if(ev.key==='Enter'){
    ev.preventDefault();
    const text=td.textContent.trim(), addr=td.dataset.addr;
    if(td.dataset.before!==text) saveEdit(addr,text);
    td.dataset.before=td.textContent.trim();
    // 같은 자리에 머무르고, 아래 칸이 있으면 그 칸으로만 커서를 옮깁니다
    const m=addr.match(/^([A-Z]+)(\d+)$/);
    const next=m?document.querySelector(`#xlsStage td[data-addr="${m[1]}${+m[2]+1}"][contenteditable]`):null;
    if(next){ next.focus(); const r=document.createRange(); r.selectNodeContents(next); const s=getSelection(); s.removeAllRanges(); s.addRange(r); }
    else td.blur();
    return;
  }
  if(ev.key==='Escape'){ td.textContent=td.dataset.before||''; td.blur(); }
});
document.addEventListener('toggle',ev=>{
  if(ev.target&&ev.target.id==='siteBox') ls.set('siteInfoOpen', ev.target.open?'1':'0');
},true);
document.addEventListener('focusin',ev=>{
  const t=ev.target;
  if(t.tagName!=='INPUT'||!t.value) return;
  const numeric = t.type==='number' || t.classList.contains('num') || t.inputMode==='decimal' || t.inputMode==='numeric';
  if(!numeric) return;                       // 이름·업체 같은 글자 칸은 커서만 놓습니다
  requestAnimationFrame(()=>{ try{ t.select(); }catch{} });
});
document.addEventListener('focusout',()=>{ if(renderDeferred) setTimeout(()=>{ const a=document.activeElement; if(!(a&&a.closest?.('#app')&&/INPUT|TEXTAREA|SELECT/.test(a.tagName))){ renderDeferred=false; render(); } },50); });

function renderAuth(){
  return `<div class="auth"><section class="panel">
    <div class="panel-h"><h2>로그인</h2></div>
    <form class="panel-b" id="loginForm">
      <p class="muted small" style="margin:0">아이폰·아이패드·노트북에서 같은 계정으로 로그인하면 현장 자료가 자동으로 맞춰집니다.</p>
      <label class="fl">이메일<input class="f" type="email" id="lg-email" name="username" autocomplete="username" required value="${esc(ls.get('lastEmail')||'')}"></label>
      <label class="fl">비밀번호<input class="f" type="password" id="lg-pw" name="password" autocomplete="current-password" required></label>
      <label class="row" style="gap:8px;font-size:13px"><input type="checkbox" id="lg-auto" ${ls.get('autoLogin')!=='0'?'checked':''}> 이 기기에서 자동 로그인</label>
      ${AUTH.err?`<div class="status err">${esc(AUTH.err)}</div>`:''}
      <button class="btn pri" type="submit" ${AUTH.busy?'disabled':''}>${AUTH.busy?'<span class="spin"></span> 로그인 중':'로그인'}</button>
      <button class="btn ghost" type="button" data-act="skipLogin">로그인 없이 이 기기에서만 쓰기</button>
    </form></section></div>`;
}

function estPicker(){
  const list=[...S.estimates.values()].sort((a,b)=>(b.updated||0)-(a.updated||0));
  return `<div class="row">
    ${list.length?`<select class="f" id="estSel" data-act-change="pick" style="width:auto;max-width:280px">${list.map(x=>`<option value="${x.id}" ${x.id===S.curId?'selected':''}>${esc(x.title||'제목 없음')} · ${esc(x.client?.name||'')}</option>`).join('')}</select>`:''}
    <button class="btn" data-act="newEst">+ 새 견적</button>
    ${cur()?`<button class="btn" data-act="dupEst">복제</button><button class="btn ghost danger" data-act="delEst">삭제</button>`:''}
  </div>`;
}

let EST_MODE=ls.get('estMode','form');     // form = 직접 작성, excel = 엑셀 파일 보기
let EXCEL_SEL=null, EXCEL_HTML='', EXCEL_BUSY=false, EXCEL_ERR='';
let EST_OPEN = ls.get('estOpen','1')!=='0';   // 올린 파일을 크게 볼지, 접어둘지
function estModeBar(){
  return `<div class="chips" style="margin-bottom:2px">
    <button class="chip" data-act="estMode" data-m="form" aria-pressed="${EST_MODE==='form'}">견적 만들기</button>
    <button class="chip" data-act="estMode" data-m="excel" aria-pressed="${EST_MODE==='excel'}">견적서 엑셀 파일</button>
  </div>`;
}
/* 올린 견적 파일의 종류 (엑셀 / PDF / 사진) */
function estKind(f){
  const n=String(f?.name||''), t=String(f?.type||'');
  if(/\.xlsx?$|\.xlsm$/i.test(n)||/spreadsheet|excel/i.test(t)) return 'xlsx';
  if(/\.pdf$/i.test(n)||t==='application/pdf') return 'pdf';
  if(/^image\//.test(t)||/\.(jpe?g|png|gif|webp|heic)$/i.test(n)) return 'img';
  return 'other';
}
const EST_KIND_LABEL={xlsx:'엑셀',pdf:'PDF',img:'사진',other:'파일'};
/* 올린 파일이 견적서인지 계약서인지 */
function estDoc(f){ return f && f.doc==='contract' ? 'contract' : 'est'; }
function guessDoc(name){ return /계약/.test(name||'') ? 'contract' : 'est'; }
const EST_DOC_LABEL={est:'견적서',contract:'계약서'};
let PICK_DOC='';
let EST_TAB = ['contract','quote','extra'].includes(ls.get('estTab')) ? ls.get('estTab') : 'file';   // 파일 / 계약서 / 견적 / 추가공사
function renderExcel(){
  const p=curProj();
  if(!p) return `<div class="panel"><div class="empty">먼저 현장을 고르거나 만들어주세요.
    <div class="row" style="justify-content:center;margin-top:12px"><button class="btn pri" data-act="view" data-v="home">현장 고르기</button></div></div></div>`;
  const files=(p.excel||[]).slice().sort((a,b)=>(b.at||0)-(a.at||0));
  const sel=files.find(f=>f.id===EXCEL_SEL)||files[0];
  const k=sel?estKind(sel):'';
  return `
    <section class="panel">
      <div class="panel-b">
        ${files.length?`<div class="row esttools" id="edz">
          <select class="f sm" id="excelSel" data-act-change="excelPick" title="${esc(sel?.name||'')}">
            ${['est','contract'].map(d=>{ const g=files.filter(f=>estDoc(f)===d); return g.length?`<optgroup label="${EST_DOC_LABEL[d]}">${
              g.map(f=>`<option value="${f.id}" ${sel&&sel.id===f.id?'selected':''}>${esc(f.name)} · ${new Date(f.at).toLocaleDateString('ko-KR')}</option>`).join('')}</optgroup>`:''; }).join('')}
          </select>
          <select class="f sm estdoc" data-bind="exfile:${sel?.id||''}:doc" title="이 파일의 종류">
            <option value="est" ${estDoc(sel)==='est'?'selected':''}>견적서</option>
            <option value="contract" ${estDoc(sel)==='contract'?'selected':''}>계약서</option>
          </select>
          <label class="row small nowrap" style="gap:4px"><input type="checkbox" data-bind="exfile:${sel?.id||''}:shared" ${sel?.shared?'checked':''}> 고객에게</label>
          <button class="btn sm" data-act="estOpen">${EST_OPEN?'접기':'펴기'}</button>
          <a class="btn sm ghost" href="${esc(sel?.url||'#')}" download target="_blank" rel="noopener">내려받기</a>
          <a class="btn sm ghost" href="${esc(sel?.url||'#')}" target="_blank" rel="noopener">새 창</a>
          <button class="btn sm ghost" data-act="printEst" title="올린 견적서를 A4로 인쇄합니다">인쇄</button>
          ${k==='xlsx'?`<button class="btn sm ghost" data-act="saveXlsx">엑셀 저장</button>`:''}
          <button class="btn ghost sm danger" data-act="delExcel" data-id="${sel?.id||''}">삭제</button>
          <span class="dzin muted small">여기로 끌어다 놓아도 됩니다</span>
          <button class="btn sm" data-act="pickExcel" data-doc="est">찾아서 올리기</button>
        </div>
        ${k==='xlsx'?'<p class="muted small" style="margin:8px 0 0">셀을 눌러 값을 고칠 수 있습니다. 수식 칸(연한 초록)은 자동으로 다시 계산됩니다.</p>':''}`
        :`<div class="row esttools" id="edz">
          <span class="dzin muted small" style="flex:1">엑셀 · PDF · 사진을 여기로 끌어다 놓으세요</span>
          <button class="btn sm" data-act="pickExcel" data-doc="est">찾아서 올리기</button>
        </div>`}
        ${EXCEL_ERR?`<div class="status err" style="margin-top:10px">${esc(EXCEL_ERR)}</div>`:''}
        ${EXCEL_BUSY?'<div class="status" style="margin-top:10px"><span class="spin"></span> 파일을 여는 중입니다…</div>':''}
      </div>
    </section>
    ${!EST_OPEN?'' :k==='pdf'?`<section class="panel"><div class="panel-b"><iframe class="pdf-stage" src="${esc(sel.url)}" title="${esc(sel.name)}"></iframe>
      <p class="muted small" style="margin:8px 0 0">화면에 안 보이면 위의 “새 창에서 보기”를 누르세요.</p></div></section>`
     :k==='img'?`<section class="panel"><div class="panel-b">
        <button class="est-img-btn" data-act="estBig" data-id="${esc(sel.id)}" title="눌러서 크게 보기 · 확대">
          <img class="est-img" src="${esc(sel.url)}" alt="${esc(sel.name)}">
          <span class="est-big-hint">🔍 눌러서 크게 보기</span></button></div></section>`
     :EXCEL_HTML?`<section class="panel"><div class="panel-b xls-stage" id="xlsStage">${EXCEL_HTML}</div></section>`:''}`;
}
/* 현장 고르기 (여러 화면에서 같이 씁니다) */
function projPicker(wide){
  const list=[...S.projects.values()].sort((a,b)=>(b.updated||0)-(a.updated||0));
  const p=curProj();
  if(!list.length) return '';
  if(list.length<2 && !wide) return '';
  return `<select class="f${wide?' estsite':''}" id="projSel" data-act-change="pickProj"${wide?'':' style="width:auto;max-width:240px"'}>${
    list.map(x=>`<option value="${x.id}" ${p&&x.id===p.id?'selected':''}>${esc(siteName(x))}</option>`).join('')}</select>`;
}
function renderEst(){
  const p=curProj();
  if(!p) return `<div class="panel"><div class="empty">먼저 현장을 고르거나 만들어주세요.
    <div class="row" style="justify-content:center;margin-top:12px"><button class="btn pri" data-act="view" data-v="home">현장 고르기</button></div></div></div>`;
  const m = EST_TAB;
  const b=(k,l)=>`<button class="btn${m===k?' pri':''}" data-act="estTab" data-m="${k}">${l}</button>`;
  return `<div class="stack">
    <div class="row esthead no-print">
      ${projPicker(true)}
      <div class="seg">${b('file','파일')}${b('contract','계약서 만들기')}${b('quote','견적 만들기')}${b('extra','추가공사')}</div>
    </div>
    ${m==='contract' ? renderContract(p) : (m==='quote'||m==='extra') ? renderQuote(p) : renderExcel()+docSections(p)}
  </div>`;
}
/* 이 현장에 딸린 견적(계약서가 값을 꺼내 쓰는 자리)을 없으면 만들어 둡니다 */
function ensureEst(p){
  let e = p.estimateId ? S.estimates.get(p.estimateId) : null;
  if(!e){
    e=newEstimate();
    e.title=siteName(p);
    e.client={name:p.client||'',phone:p.phone||'',address:p.address||'',size:''};
    e.pid=p.id;
    S.estimates.set(e.id,e); saveEst(e);
    p.estimateId=e.id; saveProj(p);
  }
  if(e.pid!==p.id){ e.pid=p.id; saveEst(e); }
  if(S.curId!==e.id) setCur(e.id);
  return e;
}
/* 예전 계약서 작성 화면 그대로 */
/* 상호·대표·계좌 — 견적서와 계약서, 추가공사가 모두 이걸 씁니다 */
function coBox(where){
  const co=S.company||{};
  const f=(k,l,ph='')=>`<label class="fl">${l}<input class="f" ${k==='phone'?'type="tel"':''} id="co-${k}" data-bind="co:${k}" value="${esc(co[k]||'')}" placeholder="${ph}"></label>`;
  return `<details class="co panel no-print" ${co.name?'':'open'}><summary>우리 업체 정보 ${co.name?'· '+esc(co.name):'('+(where||'견적서·계약서')+'에 들어갑니다)'}</summary>
    <div class="panel-b co-grid">${f('name','상호','○○인테리어')}${f('ceo','대표자')}${f('bizNo','사업자등록번호','000-00-00000')}${f('phone','연락처')}${f('email','이메일')}${f('address','주소')}${f('bankName','입금 은행','국민은행')}${f('bankNo','계좌번호','000000-00-000000')}${f('bankHolder','예금주','홍길동')}
    <label class="fl">대표 도장 <span class="muted">((인) 자리에 찍힙니다)</span>
      <div class="row">${co.stamp?`<img src="${esc(co.stamp)}" alt="도장" class="stamp-prev">`:''}
        <button class="btn sm" data-act="pickStamp">${co.stamp?'바꾸기':'도장 사진 넣기'}</button>
        ${co.stamp?'<button class="btn ghost sm danger" data-act="clearStamp">지우기</button>':''}</div></label>
    </div></details>`;
}
function renderContract(p){
  const e=ensureEst(p);
  DOC_MODE='contract';
  return `
    ${coBox('계약서 시공자란')}
    ${renderContractForm(e)}
    <div class="doc-stage" id="docStage">${contractHTML(e)}</div>`;
}
function renderEstOld(){
  const e=cur();
  if(!e) return `<div class="panel"><div class="empty"><h2 style="margin-bottom:6px">아직 견적이 없습니다</h2><p>새 견적을 만들거나, 예시 견적으로 구조를 먼저 살펴보세요.</p><div class="row" style="justify-content:center;margin-top:12px"><button class="btn pri" data-act="newEst">+ 새 견적</button><button class="btn" data-act="seed">예시 데이터 넣기</button></div></div></div>`;
  const used=new Set(e.processes.map(p=>p.k));
  const sp=curProj(), owner=[...S.projects.values()].find(x=>x.estimateId===e.id);
  return `<div class="stack">
  ${estModeBar()}
  ${owner&&sp&&owner.id!==sp.id?`<div class="sitebar warn">
      <span>지금 고른 현장은 <b>${esc(siteName(sp))}</b>인데, 이 견적은 <b>${esc(siteName(owner))}</b> 현장 것입니다.</span><span class="spacer"></span>
      ${sp.estimateId&&S.estimates.has(sp.estimateId)
        ? `<button class="btn sm pri" data-act="openEst" data-id="${sp.estimateId}">“${esc(siteName(sp))}” 견적 열기</button>`
        : `<button class="btn sm pri" data-act="newEstForSite">“${esc(siteName(sp))}” 견적 만들기</button>`}
      <button class="btn sm" data-act="openSite" data-id="${owner.id}">${esc(siteName(owner))} 현장</button></div>`
   :owner?`<div class="sitebar"><span class="badge">${esc(siteName(owner))}</span> 현장의 견적입니다
      <span class="spacer"></span><button class="btn sm" data-act="openSite" data-id="${owner.id}">현장 화면</button></div>`
   :sp?`<div class="sitebar warn"><span>이 견적은 아직 어느 현장에도 연결되지 않았습니다.</span><span class="spacer"></span>
      <button class="btn sm" data-act="linkEstToSite">“${esc(siteName(sp))}” 현장에 연결</button></div>`:''}
  <div class="row"><div style="flex:1;min-width:220px"><div class="eyebrow">견적 번호 ${esc(e.no)}</div><input class="f" id="estTitle" data-bind="est:title" value="${esc(e.title)}" placeholder="견적 제목 (예: 상계동 34평 리모델링)" style="font-size:20px;font-weight:700;border-color:transparent;padding-left:0;background:transparent"></div>${estPicker()}</div>
  <div class="est-wide${(SUM_OPEN||CALC_OPEN)?'':' sum-off'}">
    <div class="stack">
      <section class="panel"><div class="panel-b client-grid">
        <label class="fl">고객명<input class="f" id="c-name" data-bind="est:client.name" value="${esc(e.client.name)}" placeholder="홍길동"></label>
        <label class="fl">연락처<input class="f" type="tel" id="c-phone" data-bind="est:client.phone" value="${esc(e.client.phone)}" placeholder="010-0000-0000"></label>
        <label class="fl span2">현장 주소<input class="f" id="c-addr" data-bind="est:client.address" value="${esc(e.client.address)}"></label>
        <label class="fl">면적<span class="sizef">
          <input class="f num" id="c-sizeval" data-size="val" inputmode="decimal" value="${esc(sizeOf(e.client).val||'')}" placeholder="84">
          <select class="f" id="c-sizeunit" data-size="unit"><option value="m2" ${sizeOf(e.client).unit!=='py'?'selected':''}>㎡</option><option value="py" ${sizeOf(e.client).unit==='py'?'selected':''}>평</option></select>
          <b id="o-size-conv" class="conv">${sizeConv(e.client)}</b></span></label>
        <label class="fl">견적일<input class="f" type="date" id="c-date" data-bind="est:date" value="${esc(e.date)}"></label>
        <label class="fl">유효기간(일)<input class="f num" type="number" inputmode="numeric" id="c-valid" data-bind="est:validDays" data-num value="${esc(e.validDays)}"></label>
      </div></section>
      ${e.processes.length>1?`<div class="row no-print" style="justify-content:flex-end;margin:-4px 0 -4px">
        <button class="btn ghost sm" data-act="toggleAllProcs">${e.processes.every(p=>isProcClosed(e,p))?'모두 펴기':'모두 접기'}</button></div>`:''}
      ${e.processes.map((p,pi)=>renderProc(e,p,pi)).join('')}
      <div class="add-proc">
        <b>공정 추가</b>
        <div class="chips">${PROCS.filter(p=>!used.has(p.k)).map(p=>`<button class="chip" data-act="addProc" data-k="${p.k}">+ ${p.n}</button>`).join('')}</div>
      </div>
    </div>
    <div class="est-side">
    <aside class="panel summary est-sum${SUM_OPEN?'':' slim'}">
      <div class="panel-h"><h3>합계</h3>${SUM_OPEN?'':`<b class="v sum-peek" id="o-total"></b>`}<span class="spacer"></span>
        ${SUM_OPEN?'<button class="btn sm" data-act="view" data-v="est">견적 보기 →</button>':''}
        <button class="btn ghost sm" data-act="toggleSum">${SUM_OPEN?'숨기기':'펼치기'}</button></div>
      ${SUM_OPEN?`<div class="panel-b">
        <div class="sum-rows">
          <div class="sum-row"><span class="muted">재료비</span><span class="v" id="o-mat"></span></div>
          <div class="sum-row"><span class="muted">재료비 부가세 10%</span><span class="v" id="o-matvat"></span></div>
          <div class="sum-row"><span class="muted">노무비</span><span class="v" id="o-labor"></span></div>
          <div class="sum-row sep"><b>총 원가</b><b class="v" id="o-cost"></b></div>
          <div class="sum-row"><span class="muted">이윤·관리비 %</span><input class="f num" type="number" inputmode="decimal" id="s-margin" data-bind="est:margin" data-num value="${esc(e.margin)}"></div>
          <div class="sum-row"><span class="muted">할인 (원)</span><input class="f num" type="number" inputmode="numeric" id="s-disc" data-bind="est:discount" data-num value="${esc(e.discount)}" step="10000"></div>
          <div class="sum-row total sep"><span>고객 견적가</span><span class="v" id="o-total"></span></div>
          <div class="sum-row"><span class="muted">예상 이익</span><span class="v" id="o-profit"></span></div>
        </div>
        <div class="eyebrow" style="margin-top:14px">공정별 원가</div>
        <div class="mini-bars" id="o-bars"></div>
        <div class="row" style="margin-top:14px"><button class="btn sm" data-act="refreshPrices" title="자재 단가표의 최신 단가로 이 견적의 자재 단가를 바꿉니다">단가표 최신가 반영</button><button class="btn sm" data-act="goImport">단가표 사진 넣기</button></div>
      </div>`:''}
    </aside>
      ${renderCalc(e)}
    </div>
  </div></div>`;
}

/* 자재 고르는 목록: 업체 전체면 이 공정 자재를 업체별로 묶어서 보여줍니다 */
function matOption(m){
  return `<option value="${m.id}">${esc(m.name)} ${esc(m.spec||'')} · 재료 ${won(m.unitPrice)}${num(m.laborPrice)?' · 노무 '+won(m.laborPrice):''}원/${esc(m.unit)}</option>`;
}
function matOptions(mats, others, groupByVendor){
  if(groupByVendor){
    const groups=new Map();
    mats.forEach(m=>{ const k=vendorName(m.vendorId)||(m.vendor||'').trim()||'업체 없음';
      if(!groups.has(k)) groups.set(k,[]); groups.get(k).push(m); });
    return [...groups.entries()]
      .sort((a,b)=>a[0]==='업체 없음'?1:b[0]==='업체 없음'?-1:a[0].localeCompare(b[0],'ko'))
      .map(([name,list])=>`<optgroup label="${esc(name)}">${list.map(matOption).join('')}</optgroup>`).join('');
  }
  return (mats.length?`<optgroup label="이 공정">${mats.map(matOption).join('')}</optgroup>`:'')
       + (others.length?`<optgroup label="다른 공정">${others.map(matOption).join('')}</optgroup>`:'');
}
/* 공정별 접기 — 어떤 공정을 접어 뒀는지 이 기기에 기억합니다 */
const PROC_CLOSED = new Set((()=>{ try{ return JSON.parse(ls.get('procClosed','[]'))||[]; }catch{ return []; } })());
const procKey = (e,p) => `${e.id}:${p.k}`;
const isProcClosed = (e,p) => PROC_CLOSED.has(procKey(e,p));
function setProcClosed(e,p,close){
  const k=procKey(e,p);
  close ? PROC_CLOSED.add(k) : PROC_CLOSED.delete(k);
  ls.set('procClosed', JSON.stringify([...PROC_CLOSED]));
}
/* ── 자재 계산하기 ──────────────────────────────────
   자재를 고르고 면적을 넣으면 몇 개를 사야 하는지와 금액을 냅니다. */
let CALC_OPEN = ls.get('calcOpen')==='1';
const CALC = { mid:'', area:'', loss:'', size:'' };
/* "900x1800"(mm) · "0.9*1.8"(m) · "1.62"(㎡) 무엇으로 적어도 1개가 덮는 면적을 냅니다 */
function parseSize(s){
  const txt=String(s??'').trim(); if(!txt) return {m2:0,how:''};
  const d=txt.match(/(\d+(?:\.\d+)?)\s*(?:mm|cm|m)?\s*[x×*X]\s*(\d+(?:\.\d+)?)/i);   // 90cm x 180cm 처럼 적어도 읽습니다
  if(d){
    let a=parseFloat(d[1]), b=parseFloat(d[2]);
    const cm=/cm/i.test(txt);
    const mm=!cm && (/mm/i.test(txt) || a>=50 || b>=50);   // 큰 숫자는 mm로 봅니다
    if(cm){ a/=100; b/=100; } else if(mm){ a/=1000; b/=1000; }
    return {m2:Math.round(a*b*10000)/10000, how:cm?'cm':(mm?'mm':'m')};
  }
  const v=parseFloat(txt.replace(/,/g,'').match(/\d+(?:\.\d+)?/)?.[0]||'');
  return isFinite(v)&&v>0 ? {m2:v, how:'㎡'} : {m2:0,how:''};
}
/* 자재에 적힌 규격에서 크기를 찾아봅니다 (900×1800 같은 표기) */
function sizeFromMat(m){
  if(!m) return '';
  if(num(m.coverage)>0 && m.mode!=='qty') return String(num(m.coverage));
  const hit=[m.spec,m.name].filter(Boolean).join(' ').match(/\d+(?:\.\d+)?\s*[x×*X]\s*\d+(?:\.\d+)?/);
  return hit ? hit[0] : '';
}
/* 면적 단위로 파는 자재는 크기를 물을 필요가 없습니다 */
const isAreaUnit = m => /^(㎡|m2|m²|평)$/i.test((m?.unit||'').trim());
const showM2 = v => (Math.round(v*10000)/10000).toLocaleString('ko-KR');
function calcMat(){
  const m=S.materials.get(CALC.mid); if(!m) return null;
  const areaUnit=isAreaUnit(m);
  const sz=parseSize(CALC.size);
  const a=parseArea(CALC.area);
  if(!(a.m2>0)) return {m,a,need:0,areaUnit,sz};
  const loss = CALC.loss===''? num(m.loss) : num(CALC.loss);
  const need = a.m2*(1+loss/100);                       // 로스를 더한 필요 면적
  const unit = m.unit||'㎡';
  let qty, whole, cov=0;
  if(areaUnit){                                         // ㎡·평으로 파는 자재
    qty = /평/.test(unit) ? Math.round(need/PY*10)/10 : Math.round(need*10)/10;
    whole=false;
  } else {
    cov = sz.m2>0 ? sz.m2 : num(m.coverage);            // 적어 넣은 크기가 우선입니다
    if(!(cov>0)) return {m,a,need,loss,areaUnit,sz,unit,noSize:true};
    qty=Math.ceil(need/cov); whole=true;                // 장·박스·롤은 낱개 올림
  }
  const mat=qty*num(m.unitPrice), labor=qty*num(m.laborPrice||0);
  return {m,a,loss,need,cov,unit,qty,whole,mat,labor,total:mat+labor,areaUnit,sz};
}
function calcOutHtml(){
  const c=calcMat();
  if(!c) return '<p class="muted small" style="margin:0">자재를 먼저 고르세요.</p>';
  if(!c.need) return '<p class="muted small" style="margin:0">면적을 넣으면 필요한 수량이 나옵니다.</p>';
  if(c.noSize) return `<p class="small calc-warn" style="margin:0">이 자재는 ${esc(c.unit||'개')} 하나가 몇 ㎡인지 몰라 수량을 낼 수 없습니다.
    위 <b>자재 크기</b> 칸에 900×1800 처럼 적어주세요.</p>`;
  const q = c.whole ? won(c.qty) : (Math.round(c.qty*10)/10).toLocaleString('ko-KR');
  const saveSize = !c.areaUnit && c.sz.m2>0 && Math.abs(c.sz.m2-num(c.m.coverage))>0.0001;
  return `<div class="calc-out">
    <div class="calc-need">필요량 <b>${(Math.round(c.need*10)/10).toLocaleString('ko-KR')}㎡</b>
      <span class="muted">(로스 ${c.loss}% 포함)</span></div>
    <div class="calc-qty"><b>${q}${esc(c.unit)}</b>${c.whole?'<span class="muted small"> · 낱개 올림</span>':''}</div>
    ${c.whole?`<div class="small muted" style="margin:-4px 0 8px">${esc(c.unit)} 하나 ${showM2(c.cov)}㎡ 기준</div>`:''}
    ${saveSize?`<button class="btn ghost sm" data-act="calcSaveSize" style="margin-bottom:8px">이 크기를 자재에 저장</button>`:''}
    <dl class="calc-kv">
      <dt>재료비</dt><dd>${won(c.mat)}원</dd>
      ${c.labor?`<dt>노무비</dt><dd>${won(c.labor)}원</dd><dt>합계</dt><dd><b>${won(c.total)}원</b></dd>`:''}
    </dl>
    <button class="btn sm pri" data-act="calcToLine">견적에 줄로 넣기</button>
  </div>`;
}
function renderCalc(e){
  const mats=[...S.materials.values()].sort((a,b)=>
    PROCS.findIndex(p=>p.k===a.process)-PROCS.findIndex(p=>p.k===b.process)||String(a.name).localeCompare(b.name,'ko'));
  const m=S.materials.get(CALC.mid);
  const a=parseArea(CALC.area);
  return `<aside class="panel summary est-calc${CALC_OPEN?'':' slim'}">
    <div class="panel-h"><h3>자재 계산하기</h3><span class="spacer"></span>
      <button class="btn ghost sm" data-act="toggleCalc">${CALC_OPEN?'숨기기':'펼치기'}</button></div>
    ${CALC_OPEN?`<div class="panel-b">
      <label class="fl">자재
        <select class="f" id="calc-mat" data-calcmat>
          <option value="">— 자재를 고르세요 —</option>
          ${mats.map(x=>`<option value="${x.id}" ${x.id===CALC.mid?'selected':''}>${esc((PMAP[x.process]||PMAP.etc).n)} · ${esc(x.name||'이름 없음')}${x.spec?' '+esc(x.spec):''}</option>`).join('')}
        </select></label>
      ${m?`<p class="muted small" style="margin:6px 0 0">${num(m.coverage)>0&&m.mode!=='qty'
          ? `${esc(m.unit||'개')} 하나로 ${num(m.coverage)}㎡` : '면적이 아니라 수량으로 파는 자재입니다'}
        · 단가 ${won(m.unitPrice)}원${num(m.laborPrice)?` · 노무비 ${won(m.laborPrice)}원`:''}</p>`:''}
      ${m&&!isAreaUnit(m)?`<label class="fl" style="margin-top:8px">자재 크기 <span class="muted small">${
          num(m.coverage)>0 ? '자재에 적힌 값' : (sizeFromMat(m)?'규격에서 찾음 · 확인하세요':'적어주세요 (예: 900×1800)')}</span>
        <input class="f" id="calc-size" data-calcfield="size" value="${esc(CALC.size)}" placeholder="900×1800 또는 1.62">
        <span class="muted small" id="calc-size-hint">${parseSize(CALC.size).m2>0?`${esc(m.unit||'개')} 하나 ${showM2(parseSize(CALC.size).m2)}㎡`:''}</span></label>`:''}
      <div class="client-grid" style="margin-top:8px">
        <label class="fl">면적 <span class="muted small">${a.m2>0?`= ${a.typed==='평'?r1(a.m2)+'㎡':a.py+'평'}`:'㎡ 또는 평'}</span>
          <input class="f" id="calc-area" data-calcfield="area" value="${esc(CALC.area)}" placeholder="${esc(estAreaM2(e)?r1(estAreaM2(e))+'':'84 또는 26평')}"></label>
        <label class="fl">로스 %
          <input class="f num" type="number" inputmode="decimal" id="calc-loss" data-calcfield="loss" value="${esc(CALC.loss)}" placeholder="${m?num(m.loss):0}"></label>
      </div>
      <div class="row" style="margin:6px 0 10px">
        <button class="btn ghost sm" data-act="calcUseSite">현장 면적 넣기</button>
      </div>
      <div id="calc-out">${calcOutHtml()}</div>
    </div>`:''}
  </aside>`;
}
/* 자재 화면 밖에서도 저장 안 한 목록이 있다는 걸 알려 줍니다 */
function showImportPending(){
  let bar=document.getElementById('importPending');
  const n=(IMPORT.items||[]).length;
  if(!n || VIEW==='mat'){ bar?.remove(); return; }
  if(!bar){ bar=document.createElement('div'); bar.id='importPending'; bar.className='pending-bar no-print'; document.body.appendChild(bar); }
  bar.innerHTML=`<span>사진에서 읽은 자재 <b>${n}개</b>가 아직 저장되지 않았습니다</span>
    <button class="btn sm pri" data-act="goReview">보러 가기</button>`;
}
function refreshCalc(){ const o=document.getElementById('calc-out'); if(o) o.innerHTML=calcOutHtml(); }
function renderProc(e,p,pi){ // e: 견적
  const P=PMAP[p.k]||PMAP.etc;
  const vf=LINE_VENDOR[pi]||'';
  const pool=[...S.materials.values()].filter(m=>!vf||m.vendorId===vf);
  const byName=(a,b)=>String(a.name||'').localeCompare(String(b.name||''),'ko',{numeric:true});
  const mats=pool.filter(m=>m.process===p.k).sort(byName);
  const others=pool.filter(m=>m.process!==p.k).sort(byName);
  const closed=isProcClosed(e,p);
  return `<section class="proc${closed?' closed':''}" data-pi="${pi}">
    <div class="proc-h">
      <button class="btn ghost sm proc-tog" data-act="toggleProc" data-pi="${pi}" aria-expanded="${!closed}"
        title="${closed?'펴기':'접기'}" aria-label="${P.n} ${closed?'펴기':'접기'}">${closed?'+':'−'}</button>
      <img class="sw" src="${procImg(p.k)}" alt="">
      <div><div class="proc-name" data-act="toggleProc" data-pi="${pi}" title="눌러서 접거나 펼 수 있습니다">${P.n}</div>
        <div class="proc-area small muted">시공면적
          <span class="unitf"><input class="f num" inputmode="decimal" id="p${pi}-area" data-area="${pi}" value="${esc(p.areaText ?? (p.area||''))}" placeholder="84 또는 26평">
            <i id="o-p${pi}-unit">${areaHint(p.areaText ?? p.area)}</i></span>
        </div></div>
      ${p.k==='temp'?`<button class="btn ghost sm" data-act="saveTempTpl" data-pi="${pi}" title="지금 내용을 새 견적의 기본 가설공사로 저장">기본값으로 저장</button>`:''}
      <div class="proc-sum"><div class="small muted">${closed?`${(p.lines||[]).length}줄 · `:''}원가 소계 · <span id="o-p${pi}-m2"></span></div><b id="o-p${pi}-cost"></b></div>
      <div class="row" style="gap:2px;flex-wrap:nowrap">
        <button class="btn ghost sm" data-act="moveProc" data-pi="${pi}" data-d="-1" title="위로" ${pi===0?'disabled':''}>▲</button>
        <button class="btn ghost sm" data-act="moveProc" data-pi="${pi}" data-d="1" title="아래로" ${pi===e.processes.length-1?'disabled':''}>▼</button>
        <button class="btn ghost sm danger" data-act="delProc" data-pi="${pi}" aria-label="${P.n} 공정 삭제">✕</button></div>
    </div>
    <div class="proc-f"><button class="btn sm" data-act="addBlank" data-pi="${pi}">+ 줄 추가</button>
      <span class="muted small">줄에서 업체와 품명을 고르세요. 엔터를 치면 같은 품명으로 한 줄 더 생깁니다.</span></div>
    <div class="tbl-wrap"><table class="t resp">
      <thead><tr><th class="w-img"></th><th></th><th>업체</th><th class="w-name">품명 · 규격</th><th>단위</th><th class="r">수량</th><th class="r">재료비 단가</th><th class="r">재료비 금액</th><th class="r">노무비 단가</th><th class="r">노무비 금액</th><th class="r">합계</th><th>비고</th><th></th></tr></thead>
      <tbody>${(p.lines||[]).map((l,li)=>renderLine(p,pi,l,li)).join('') || `<tr><td colspan="13" class="muted small c-empty" style="padding:12px 8px">위에서 업체와 품명을 고르거나 “직접 입력”을 누르세요.</td></tr>`}</tbody>
    </table></div>
    <div class="labor">
      <span>재료비 <b id="o-p${pi}-mat"></b></span>
      <span>재료비 부가세 <b id="o-p${pi}-matvat"></b></span>
      <span title="이 공정 줄들의 (수량 × 노무비 단가) 합계">노무비 <b id="o-p${pi}-labor"></b></span>
      <span class="spacer"></span>
      <span>공정 합계 <b id="o-p${pi}-sum"></b></span>
    </div>
  </section>`;
}
function renderLine(p,pi,l,li){
  const id=`p${pi}l${li}`;
  const m=l.mid&&S.materials.get(l.mid);
  const customUnit=!UNITS.includes(l.unit||'');
  const vid=l.vendorId||m?.vendorId||'';
  /* 이 공정에 등록된 업체만 보여줍니다 (전체 공정 업체 포함).
     이미 골라 둔 업체가 목록에 없으면 그것만 살려 둡니다. */
  const vend=vendorsFor(p.k);
  if(vid && !vend.some(v=>v.id===vid)){ const cur=S.vendors.get(vid); if(cur) vend.unshift(cur); }
  const pool=[...S.materials.values()].filter(x=>(!vid||x.vendorId===vid));
  const here=pool.filter(x=>x.process===p.k).sort((a,b)=>String(a.name).localeCompare(String(b.name),'ko'));
  const there=pool.filter(x=>x.process!==p.k).sort((a,b)=>String(a.name).localeCompare(String(b.name),'ko'));
  const opt=x=>`<option value="${x.id}" ${l.mid===x.id?'selected':''}>${esc(x.name)}${x.spec?' '+esc(x.spec):''} · ${won(x.unitPrice)}${num(x.laborPrice)?'+'+won(x.laborPrice):''}원/${esc(x.unit||'')}</option>`;
  return `<tr>
    <td class="c-img"><button class="thumb-btn" data-act="linePhoto" data-pi="${pi}" data-li="${li}" aria-label="사진 바꾸기"><img class="thumb" src="${lineImg(l,p.k)}" alt=""></button></td>
    <td class="c-move"><button class="grip" data-grip="${pi}:${li}" title="끌어서 순서 바꾸기 (↑↓ 키로도 이동)" aria-label="줄 순서 바꾸기">⠿</button></td>
    <td data-l="업체"><select class="f" id="${id}-vendor" data-linevendor="${pi}:${li}">
        <option value="">업체 전체</option>
        ${vend.map(v=>`<option value="${v.id}" ${vid===v.id?'selected':''}>${esc(v.name||'(이름 없음)')}</option>`).join('')}
      </select></td>
    <td class="c-name">
      <select class="f" id="${id}-matsel" data-linemat="${pi}:${li}">
        <option value="__custom" ${!l.mid?'selected':''}>직접 입력</option>
        ${here.length?`<optgroup label="${(PMAP[p.k]||PMAP.etc).n}">${here.map(opt).join('')}</optgroup>`:''}
        ${there.length?`<optgroup label="다른 공정">${there.map(opt).join('')}</optgroup>`:''}
      </select>
      <textarea class="f grow" rows="1" id="${id}-name" data-bind="line:${pi}:${li}:name" placeholder="품명" style="margin-top:3px;font-weight:500">${esc(l.name)}</textarea>
      <textarea class="f small grow" rows="1" id="${id}-spec" data-bind="line:${pi}:${li}:spec" placeholder="규격" style="margin-top:3px">${esc(l.spec)}</textarea>
      <div class="row small" style="margin-top:4px;gap:4px">
        ${m?`<button class="btn ghost sm" data-act="priceDlg" data-pi="${pi}" data-li="${li}" title="단가표와 금액 맞추기">단가표 ${won(m.unitPrice)}${num(m.laborPrice)?' / '+won(m.laborPrice):''}원</button>`
           :`<button class="btn ghost sm" data-act="saveToMat" data-pi="${pi}" data-li="${li}" title="이 줄을 자재 단가표에 저장">단가표에 저장</button>`}
      </div></td>
    <td data-l="단위">
      <select class="f" id="${id}-unitsel" data-lineunit="${pi}:${li}">
        ${UNITS.map(u=>`<option value="${u}" ${!customUnit&&l.unit===u?'selected':''}>${u}</option>`).join('')}
        <option value="__custom" ${customUnit?'selected':''}>직접 입력</option>
      </select>
      ${customUnit?`<input class="f" id="${id}-unit" data-bind="line:${pi}:${li}:unit" value="${esc(l.unit||'')}" placeholder="단위" style="margin-top:4px">`:''}</td>
    <td class="r" data-l="수량"><input class="f num" type="number" inputmode="decimal" step="1" id="${id}-qty" data-bind="line:${pi}:${li}:qty" data-num value="${esc(l.qty)}" title="화살표는 1씩, 소수점도 직접 입력할 수 있습니다"></td>
    <td class="r" data-l="재료비 단가"><input class="f num" type="number" inputmode="numeric" step="100" id="${id}-mprice" data-bind="line:${pi}:${li}:matPrice" data-num value="${esc(l.matPrice??0)}"></td>
    <td class="cell-out" data-l="재료비 금액"><span id="o-${id}-mat"></span></td>
    <td class="r" data-l="노무비 단가"><input class="f num" type="number" inputmode="numeric" step="100" id="${id}-lprice" data-bind="line:${pi}:${li}:laborPrice" data-num value="${esc(l.laborPrice??0)}"></td>
    <td class="cell-out" data-l="노무비 금액" title="수량 × 노무비 단가"><span id="o-${id}-labor"></span></td>
    <td class="cell-out" data-l="합계"><b id="o-${id}-total"></b></td>
    <td data-l="비고"><textarea class="f grow" rows="1" id="${id}-memo" data-bind="line:${pi}:${li}:memo" placeholder="비고">${esc(l.memo||'')}</textarea></td>
    <td class="c-act"><button class="btn ghost sm danger" data-act="delLine" data-pi="${pi}" data-li="${li}" aria-label="삭제">✕</button></td>
  </tr>`;
}
function setText(id,t){ const el=document.getElementById(id); if(el) el.textContent=t; }
function recalc(){
  const e=cur(); if(!e||VIEW!=='est') return;
  const c=calcEst(e);
  setText('o-mat',won(c.mat)+'원'); setText('o-matvat',won(c.matVat)+'원');
  setText('o-labor',won(c.labor)+'원'); setText('o-cost',won(c.cost)+'원'); setText('o-total',won(c.total)+'원');
  setText('o-profit',won(c.profit)+'원 ('+(c.supply>0?(c.profit/c.supply*100).toFixed(1):'0')+'%)');
  e.processes.forEach((p,pi)=>{ const pc=c.procs[pi];
    setText(`o-p${pi}-cost`,won(pc.cost)+'원');
    setText(`o-p${pi}-m2`, pc.area>0?`㎡당 ${won(pc.perM2)}원`:'면적 미입력'); setText(`o-p${pi}-labor`,won(pc.labor)+'원');
    setText(`o-p${pi}-mat`, won(pc.mat)+'원'); setText(`o-p${pi}-matvat`, won(pc.matVat)+'원'); setText(`o-p${pi}-sum`, won(pc.cost)+'원');
    (p.lines||[]).forEach((l,li)=>{ const x=pc.lines[li], id=`p${pi}l${li}`;
      setText(`o-${id}-mat`, won(x.mat)); setText(`o-${id}-labor`, won(x.labor)); setText(`o-${id}-total`, won(x.total)); });
  });
  const max=Math.max(1,...c.procs.map(x=>x.cost));
  const bars=document.getElementById('o-bars');
  if(bars) bars.innerHTML = e.processes.length ? e.processes.map((p,pi)=>`<div class="mb"><span>${(PMAP[p.k]||PMAP.etc).n}</span><div class="mb-track"><div class="mb-fill" style="width:${c.procs[pi].cost/max*100}%"></div></div><span style="text-align:right">${won(c.procs[pi].cost/10000)}만</span></div>`).join('') : '<span class="muted small">공정을 추가하세요.</span>';
}

/* ---------- materials view ---------- */
/* 방금 넣은 자재는 다 쓸 때까지 맨 위에 그대로 둡니다.
   (이름을 적는 도중에 이름순으로 끼어들어가 버리면 다시 찾아야 해서) */
const NEW_MATS = [];
function renderMat(){
  const all=[...S.materials.values()];
  const counts={}; all.forEach(m=>counts[m.process]=(counts[m.process]||0)+1);
  const vendors=[...S.vendors.values()].sort((a,b)=>String(a.name).localeCompare(String(b.name),'ko'));
  const list=all.filter(m=>(MAT_FILTER==='all'||m.process===MAT_FILTER)&&(VENDOR_FILTER==='all'
    ||(VENDOR_FILTER==='__none' ? (!m.vendorId&&!(m.vendor||'').trim())
      : VENDOR_FILTER.startsWith('txt:') ? (!m.vendorId&&(m.vendor||'').trim()===VENDOR_FILTER.slice(4))
      : m.vendorId===VENDOR_FILTER))).sort((a,b)=>PROCS.findIndex(p=>p.k===a.process)-PROCS.findIndex(p=>p.k===b.process)||String(a.name).localeCompare(b.name,'ko'));
  const isNew=m=>NEW_MATS.includes(m.id);
  const fresh=list.filter(isNew).sort((a,b)=>NEW_MATS.indexOf(a.id)-NEW_MATS.indexOf(b.id));
  const rows=[...fresh,...list.filter(m=>!isNew(m))];
  return `<div class="stack">
    <div><h2>자재 단가표</h2><p class="muted" style="margin:4px 0 0">거래명세서·단가표·카톡 캡처를 올리면 자재명·단위·단가를 뽑아 표로 정리합니다.</p></div>
    ${renderImport()}
    ${S.sheets.size?`<section class="panel">
      <div class="panel-h"><h3>가져온 단가표 사진 ${S.sheets.size}</h3><span class="muted small">원본은 그대로 보관됩니다</span>
        <span class="spacer"></span><button class="btn sm" data-act="reReadAll">모두 다시 읽기</button></div>
      <div class="panel-b"><div class="files">${[...S.sheets.values()].sort((a,b)=>b.at-a.at).map(s=>`<figure class="file">
        <a href="${esc(s.url)}" target="_blank" rel="noopener"><img src="${esc(s.url)}" alt="단가표" loading="lazy"></a>
        <figcaption><span class="muted small">${new Date(s.at).toLocaleDateString('ko-KR')}</span>
          <button class="btn sm" data-act="reReadSheet" data-id="${s.id}">다시 읽기</button>
          <button class="btn ghost sm danger" data-act="delSheet" data-id="${s.id}">삭제</button></figcaption></figure>`).join('')}</div></div>
    </section>`:''}
    <section class="panel">
      <div class="panel-h"><h3>저장된 자재 ${all.length}</h3><span class="spacer"></span><button class="btn sm" data-act="addMat">+ 자재 직접 추가</button></div>
      <div class="panel-b" style="padding-bottom:0"><div class="chips">
        <button class="chip" data-act="matFilter" data-k="all" aria-pressed="${MAT_FILTER==='all'}">전체 ${all.length}</button>
        ${PROCS.filter(p=>counts[p.k]).map(p=>`<button class="chip" data-act="matFilter" data-k="${p.k}" aria-pressed="${MAT_FILTER===p.k}">${p.n} ${counts[p.k]}</button>`).join('')}
      </div>
      ${vendors.length?`<div class="chips" style="margin-top:8px">
        <span class="small muted" style="align-self:center">업체</span>
        <button class="chip" data-act="vendorFilter" data-v="all" aria-pressed="${VENDOR_FILTER==='all'}">전체</button>
        ${vendors.map(v=>`<button class="chip" data-act="vendorFilter" data-v="${v.id}" aria-pressed="${VENDOR_FILTER===v.id}">${esc(v.name||'(이름 없음)')} ${all.filter(m=>m.vendorId===v.id).length}</button>`).join('')}
        ${[...new Set(all.filter(m=>!m.vendorId&&(m.vendor||'').trim()).map(m=>m.vendor.trim()))].sort((a,b)=>a.localeCompare(b,'ko'))
          .map(nm=>`<button class="chip" data-act="vendorFilter" data-v="txt:${esc(nm)}" aria-pressed="${VENDOR_FILTER==='txt:'+nm}">${esc(nm)} ${all.filter(m=>!m.vendorId&&(m.vendor||'').trim()===nm).length}</button>`).join('')}
        ${all.some(m=>!m.vendorId&&!(m.vendor||'').trim())?`<button class="chip" data-act="vendorFilter" data-v="__none" aria-pressed="${VENDOR_FILTER==='__none'}">업체 없음 ${all.filter(m=>!m.vendorId&&!(m.vendor||'').trim()).length}</button>`:''}
      </div>`:''}</div>
      ${fresh.length?`<div class="row newmat-bar">
        <span class="small">방금 넣은 자재 ${fresh.length}개를 맨 위에 두고 있습니다. 다 쓰시면 이름순으로 정리합니다.</span>
        <span class="spacer"></span>
        <button class="btn sm" data-act="sortMats">지금 정리하기</button></div>`:''}
      <div class="tbl-wrap" style="margin-top:10px"><table class="t resp">
        <thead><tr><th class="w-img">사진</th><th class="w-name">자재 · 규격</th><th>업체</th><th>공정</th><th>단위</th><th class="r">재료비 단가</th><th class="r">노무비 단가</th><th>메모</th><th></th></tr></thead>
        <tbody>${rows.map(m=>`<tr${isNew(m)?' class="is-new"':''}>
          <td class="c-img"><button class="thumb-btn" data-act="matPhoto" data-id="${m.id}" aria-label="사진 바꾸기"><img class="thumb" src="${matImg(m)}" alt=""></button></td>
          <td class="c-name"><input class="f" id="m-${m.id}-name" data-bind="mat:${m.id}:name" value="${esc(m.name)}" placeholder="자재명" style="font-weight:500"><input class="f small" id="m-${m.id}-spec" data-bind="mat:${m.id}:spec" value="${esc(m.spec)}" placeholder="규격" style="margin-top:3px"></td>
          <td data-l="업체">${vendorCell(m)}</td>
          <td data-l="공정"><select class="f" id="m-${m.id}-proc" data-bind="mat:${m.id}:process" >${PROCS.map(p=>`<option value="${p.k}" ${p.k===m.process?'selected':''}>${p.n}</option>`).join('')}</select></td>
          <td data-l="단위">${unitCell(m)}</td>
          <td class="r" data-l="재료비 단가"><input class="f num" type="number" inputmode="numeric" step="100" id="m-${m.id}-price" data-bind="mat:${m.id}:unitPrice" data-num value="${esc(m.unitPrice)}"></td>
          <td class="r" data-l="노무비 단가"><input class="f num" type="number" inputmode="numeric" step="100" id="m-${m.id}-lprice" data-bind="mat:${m.id}:laborPrice" data-num value="${esc(m.laborPrice||0)}"></td>
          <td data-l="메모" style="max-width:220px"><input class="f small" id="m-${m.id}-note" data-bind="mat:${m.id}:note" value="${esc(m.note||'')}" placeholder="메모 (예: 2025년 12월 기준)"></td>
          <td class="c-act"><button class="btn ghost sm danger" data-act="delMat" data-id="${m.id}" aria-label="삭제">✕ 삭제</button></td></tr>`).join('') || `<tr><td colspan="9" class="empty c-empty">자재가 없습니다. 단가표 사진을 올리거나 직접 추가하세요.</td></tr>`}</tbody>
      </table></div>
    </section>
  </div>`;
}
function renderImport(){
  const I=IMPORT;
  let body='';
  if(I.busy) body=`<div class="status"><span class="spin"></span> <span id="ocr-msg">사진에서 글자를 읽고 있습니다 <b id="ocr-prog">${Math.round((I.prog||0)*100)}%</b></span> · 처음 한 번은 한글 인식 파일을 받느라 조금 더 걸립니다. 화면을 그대로 두세요.</div>`;
  else if(I.err) body=`<div class="status err">${esc(I.err)}</div>`;
  if(I.items && !I.busy){
    const e=cur();
    body+=`<div class="panel" style="margin-top:12px">
      <div class="panel-h"><h3>읽어낸 자재 ${I.items.length}개</h3><span class="muted small">품명과 단가만 읽었습니다. 저장 전에 확인·수정하세요.</span></div>
      ${I.draftAt?`<div class="panel-b"><div class="row rev-keep"><span class="small">아직 자재함에 저장하지 않았습니다. 앱을 닫아도 이 목록은 남아 있습니다.
        <span class="muted">(${new Date(I.draftAt).toLocaleString('ko-KR')} 에 읽음)</span></span></div></div>`:''}
      ${I.memo?`<div class="panel-b memo">${esc(I.memo)}</div>`:''}
      <div class="panel-b row" style="padding-block:6px">
        <label class="row small" style="gap:6px"><input type="checkbox" id="rv-all" data-act-change="revAll" ${I.items.every(x=>x.on)?'checked':''}> 전체 선택</label>
        <span class="spacer"></span>
        <label class="row small" style="gap:6px">업체 한 번에 지정 <input class="f" id="rv-vendor-all" data-act-change="revVendor" placeholder="예: OO자재" style="width:140px"></label>
        <label class="row small" style="gap:6px">공정 한 번에 지정
          <select class="f" id="rv-proc-all" data-act-change="revProc" style="width:120px"><option value="">선택</option>${PROCS.map(p=>`<option value="${p.k}">${p.n}</option>`).join('')}</select></label>
        <label class="row small" style="gap:6px">단위 한 번에 지정
          <select class="f" id="rv-unit-all" data-act-change="revUnitAll" style="width:100px"><option value="">선택</option>${UNITS.map(u=>`<option value="${u}">${u}</option>`).join('')}</select></label>
      </div>
      <div class="tbl-wrap"><table class="t resp"><thead><tr><th></th><th class="w-name">품명 · 규격</th><th>업체</th><th>공정</th><th>단위</th><th class="r">단가</th><th></th></tr></thead>
      <tbody>${I.items.map((it,i)=>`<tr>
        <td class="c-img"><input type="checkbox" id="rv-${i}-on" data-bind="rev:${i}:on" ${it.on?'checked':''} aria-label="선택" style="width:20px;height:20px"></td>
        <td class="c-name"><input class="f" id="rv-${i}-name" data-bind="rev:${i}:name" value="${esc(it.name)}" style="font-weight:500"><input class="f small" id="rv-${i}-spec" data-bind="rev:${i}:spec" value="${esc(it.spec)}" style="margin-top:3px"></td>
        <td data-l="업체"><input class="f" id="rv-${i}-vendor" data-bind="rev:${i}:vendor" value="${esc(it.vendor||'')}" placeholder="거래처" ></td>
        <td data-l="공정"><select class="f" id="rv-${i}-proc" data-bind="rev:${i}:process" >${PROCS.map(p=>`<option value="${p.k}" ${p.k===it.process?'selected':''}>${p.n}</option>`).join('')}</select></td>
        <td data-l="단위">${revUnitCell(it,i)}</td>
        <td class="r" data-l="단가(원)"><input class="f num" type="number" inputmode="numeric" id="rv-${i}-price" data-bind="rev:${i}:unitPrice" data-num value="${esc(it.unitPrice)}">${it.vatConverted?'<div><span class="badge">VAT 제외 환산</span></div>':''}</td>
        <td><button class="btn ghost sm danger" data-act="revDel" data-i="${i}" aria-label="${esc(it.name||'이 줄')} 지우기" title="이 줄 지우기">✕</button></td></tr>`).join('')}</tbody></table></div>
      <div class="panel-b row rev-bar" id="revBar">
        <button class="btn pri" data-act="revSave">선택 항목 자재함에 저장</button>
        ${e?`<button class="btn" data-act="revSaveAdd">저장하고 “${esc(e.title)}” 견적에 추가</button>`:''}
        <span class="spacer"></span><button class="btn ghost" data-act="revCancel">취소</button>
      </div></div>`;
  }
  return `<section>
    <div class="dropzone" id="dz">
      <div class="dz-icon" aria-hidden="true"><svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" style="color:var(--accent)"><rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/></svg></div>
      <div style="flex:1;min-width:200px"><b>단가표 사진 가져오기</b>
        <div class="muted small">사진을 찍거나 고르면 글자를 읽어 표로 정리합니다. 노트북에서는 끌어다 놓거나 붙여넣기(Ctrl+V)도 됩니다.</div>
        ${IMPORT.urls.length?`<div class="previews" style="margin-top:8px">${IMPORT.urls.map(u=>`<img src="${u}" alt="올린 단가표">`).join('')}</div>`:''}</div>
      <div class="row">
        <button class="btn pri" data-act="shootSheet" ${I.busy?'disabled':''}>📷 사진 찍기</button>
        <button class="btn" data-act="pickSheet" ${I.busy?'disabled':''}>앨범에서 고르기</button>
      </div>
    </div>
    ${body?`<div style="margin-top:10px">${body}</div>`:''}
  </section>`;
}

/* ---------- AI import (Claude API, user's own key) ---------- */
function setSheetFiles(files){
  const imgs=[...files].filter(f=>f.type.startsWith('image/'));
  if(!imgs.length) return;
  IMPORT.urls.forEach(u=>URL.revokeObjectURL(u));
  IMPORT.files=imgs.slice(0,6); IMPORT.urls=IMPORT.files.map(f=>URL.createObjectURL(f)); IMPORT.err=''; IMPORT.items=null;
  VIEW='mat'; render();
  parseSheets();
}
async function loadImage(file){
  const url=URL.createObjectURL(file);
  try{ return await new Promise((res,rej)=>{ const i=new Image(); i.onload=()=>res(i); i.onerror=()=>rej(new Error('사진을 열 수 없습니다')); i.src=url; }); }
  finally{ setTimeout(()=>URL.revokeObjectURL(url),1000); }
}
async function toBase64Jpeg(file,max=1600){
  const img=await loadImage(file);
  const s=Math.min(1,max/Math.max(img.width,img.height));
  const c=document.createElement('canvas'); c.width=Math.round(img.width*s); c.height=Math.round(img.height*s);
  c.getContext('2d').drawImage(img,0,0,c.width,c.height);
  return c.toDataURL('image/jpeg',.88).split(',')[1];
}
const PARSE_PROMPT = `너는 한국 인테리어 현장의 자재 원가 정리 담당이다. 위 이미지는 자재 원가 자료(거래명세서, 단가표, 견적서, 메신저 캡처 등)다.
이미지에 적힌 자재를 한 줄씩 항목으로 뽑아라. 이미지에 없는 자재를 지어내지 마라. 인건비·운반비 같은 비자재 항목도 적혀 있으면 포함하되 mode를 "qty"로 둔다.

각 항목:
- name: 자재명 (브랜드명 포함 가능)
- spec: 규격·색상·두께 등 (없으면 "")
- process: demo(철거), plumb(설비·방수), elec(전기·조명), carp(목공), window(창호·샷시), film(필름), paint(도장), paper(도배), tile(타일), floor(바닥재), bath(욕실 도기·수전·액세서리), kitchen(주방·가구), etc(기타) 중 하나
- unit: 판매 단위 (롤, 박스, 장, 말, 통, 포, 개, m, kg, 식 등)
- unitPrice: 판매 단위 1개의 가격(원). 수량×단가로 합계만 있으면 1개 가격으로 나눠라.
- vatIncluded: 이미지에 부가세 포함가로 명시돼 있으면 true
- coverage: 판매 단위 1개로 시공 가능한 면적(㎡). 규격(예: 600×600 4장/박스, 폭1.06m×15.6m/롤, 1220×2440 합판)으로 계산되면 계산하고 coverageBasis "계산". 규격이 없으면 한국 시공 관행의 일반값으로 추정하고 coverageBasis "추정" (예: 실크벽지 1롤≈16.5㎡, 수성페인트 18L≈60㎡(1회 도장), 타일접착제 25kg≈5㎡, 석고보드 900×1800≈1.62㎡). 면적 개념이 없는 자재(조명, 수전, 도기, 문, 폐기물, 운반비 등)는 coverage 0, coverageBasis "없음", mode "qty".
- mode: "area"(면적으로 수량 산출) 또는 "qty"(개수로 산출)
- loss: 권장 로스율 % (타일 8~10, 마루 5~7, 벽지 10~15, 필름 10, 페인트 5, 보드 5, 수량형 0)
- tone: 자재 대표색 hex (알 수 있으면, 예 "#d9c7a8"), 모르면 ""
- note: 판단 근거 한 줄 (예: "600×600×4장=1.44㎡")

memo에는 이미지 전체에 대한 참고사항(VAT 여부, 읽기 어려운 부분 등)을 적고 없으면 빈 문자열로 둔다.`;
const PARSE_SCHEMA = {
  type:'object', additionalProperties:false, required:['items','memo'],
  properties:{
    memo:{type:'string'},
    items:{type:'array', items:{type:'object', additionalProperties:false,
      required:['name','spec','process','unit','unitPrice','vatIncluded','coverage','coverageBasis','mode','loss','tone','note'],
      properties:{
        name:{type:'string'}, spec:{type:'string'},
        process:{type:'string', enum:PROCS.map(p=>p.k)},
        unit:{type:'string'}, unitPrice:{type:'number'}, vatIncluded:{type:'boolean'},
        coverage:{type:'number'}, coverageBasis:{type:'string', enum:['계산','추정','없음']},
        mode:{type:'string', enum:['area','qty']}, loss:{type:'number'}, tone:{type:'string'}, note:{type:'string'} }}}
  }
};
let OCR=null;
async function ocrText(file,onProgress){
  if(!window.Tesseract) await loadScript('https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js');
  if(!OCR) OCR=await Tesseract.createWorker(['kor','eng'],1,{logger:m=>{ if(m.status==='recognizing text') onProgress?.(m.progress); }});
  const {data}=await OCR.recognize(file);
  return data.text||'';
}
/* 사진에서 읽은 글자 줄에서 품명과 단가만 뽑습니다.
   공정·단위·로스는 짐작하지 않고 비워 둡니다 (짐작이 자꾸 틀려서). */
const SKIP_LINE = /합계|소계|총계|총액|부가세|공급가|금액계|VAT|인수자|공급자|사업자|등록번호|전화|팩스|주소|성명|담당|거래명세|견적서|일자|페이지|계좌/i;
function rowsFromText(txt){
  const out=[];
  for(const raw of String(txt).split(/\r?\n/)){
    const line=raw.replace(/\s+/g,' ').trim();
    if(line.length<3 || SKIP_LINE.test(line.replace(/\s/g,''))) continue;   // '소 계'처럼 띄어 쓴 것도 걸러냅니다
    const nums=[...line.matchAll(/\d[\d,]*(?:\.\d+)?/g)].map(m=>({v:num(m[0]),at:m.index}));
    const big=nums.filter(n=>n.v>=100);
    if(!big.length) continue;
    /* 명세서는 보통 품명 규격 수량 단가 금액 순입니다.
       끝의 두 숫자가 "단가 × 수량 = 금액"으로 맞아떨어지면 앞의 것이 단가입니다. */
    let pick=big[big.length-1];
    if(big.length>=2){
      const last=big[big.length-1].v, prev=big[big.length-2].v;
      const q=prev>0 ? last/prev : 0;
      if(q>=1 && q<=999 && Math.abs(q-Math.round(q))<0.02) pick=big[big.length-2];
    }
    const price=Math.round(pick.v);
    if(price<100) continue;
    let name=line.slice(0, Math.min(big[0].at, pick.at)).trim();
    if(name.length<2) name=line.slice(0,pick.at).trim();
    name=name.replace(/[|:\-–—.,·]+$/,'').trim();
    if(!name || name.length<2) continue;
    out.push({on:true,name,spec:'',process:'etc',unit:'',unitPrice:price,vendor:'',
      coverage:0,coverageBasis:'',mode:'qty',loss:0,tone:'',note:''});
  }
  return out;
}
async function parseSheets(){
  if(IMPORT.busy||!IMPORT.files.length) return;
  IMPORT.busy=true; IMPORT.err=''; IMPORT.prog=0; render();
  try{
    let items=[];
    for(const f of IMPORT.files){
      const txt=await ocrText(f,p=>{ IMPORT.prog=p;
        const el=document.getElementById('ocr-prog'); if(el) el.textContent=Math.round(p*100)+'%';
        if(p>=1){ const m=document.getElementById('ocr-msg'); if(m) m.textContent='읽은 내용을 정리하고 있습니다'; }   // 100%에서 멈춘 것처럼 보이지 않게
      });
      items=items.concat(rowsFromText(txt));
    }
    // 같은 이름은 하나로
    const seen=new Map();
    for(const it of items){ const k=it.name+'|'+it.unitPrice; if(!seen.has(k)) seen.set(k,it); }
    items=[...seen.values()];
    if(!items.length) throw {code:'empty'};
    IMPORT.items=items;
    IMPORT.memo='사진에서 품명과 단가만 읽었습니다. 공정과 단위는 직접 골라주세요. 필요 없는 줄은 오른쪽 ✕로 지우면 됩니다.';
    IMPORT.draftAt=Date.now();
    saveImportDraft(true);        // 저장을 누르기 전에 꺼져도 남아 있게
    if(!IMPORT.reread) uploadSheetPhotos();   // 원본 사진은 따로 보관 (다시 읽기면 이미 있습니다)
  }catch(e){
    IMPORT.err = e?.code==='empty'
      ? '사진에서 금액이 있는 줄을 찾지 못했습니다. 밝은 곳에서 글자가 크게 나오도록 다시 찍어주세요.'
      : '사진을 읽지 못했습니다: '+(e?.message||e);
  }finally{ IMPORT.busy=false; render(); }
}
/* 이미 올려 둔 단가표 사진에서 다시 읽습니다 (사진을 다시 찍을 필요 없이) */
async function reReadSheets(ids){
  const list=[...S.sheets.values()].filter(s=>ids.includes(s.id)).sort((a,b)=>a.at-b.at);
  if(!list.length){ toast('읽을 사진이 없습니다'); return; }
  if(IMPORT.items&&IMPORT.items.length){
    if(!await askConfirm({title:'지금 읽어 둔 자재 목록을 덮어쓸까요?',
      lines:[`저장하지 않은 ${IMPORT.items.length}개가 사라집니다`,'사진에서 처음부터 다시 읽습니다'],
      ok:'네, 다시 읽습니다', cancel:'아니요'})) return;
  }
  IMPORT.urls.forEach(u=>URL.revokeObjectURL(u));
  IMPORT={files:[],urls:[],busy:true,items:null,memo:'',err:'',reread:true};
  VIEW='mat'; render();
  try{
    const files=[];
    for(const s of list){
      const r=await fetch(s.url);
      if(!r.ok) throw new Error('사진을 내려받지 못했습니다 ('+r.status+')');
      const b=await r.blob();
      files.push(new File([b], s.name||'sheet.jpg', {type:b.type||'image/jpeg'}));
    }
    IMPORT.files=files; IMPORT.urls=files.map(f=>URL.createObjectURL(f)); IMPORT.busy=false;
    await parseSheets();
  }catch(e){
    IMPORT.busy=false; IMPORT.err='사진을 다시 읽지 못했습니다: '+(e?.message||e); render();
  }
}
/* 원본 단가표 사진 보관 (로그인 상태에서만) */
async function uploadSheetPhotos(){
  if(!sb||!session) return;
  for(const f of IMPORT.files){
    try{
      const ext=(f.name.match(/\.[A-Za-z0-9]{1,5}$/)||['.jpg'])[0].toLowerCase();
      const path=`${session.user.id}/price-sheets/${uid()}${ext}`;
      const {error}=await sb.storage.from('plans').upload(path,f,{contentType:f.type||'image/jpeg'});
      if(error) throw error;
      const {data}=sb.storage.from('plans').getPublicUrl(path);
      const s={id:uid(),url:data.publicUrl,path,at:Date.now(),name:f.name};
      S.sheets.set(s.id,s); queueWrite('sheets',s.id,()=>S.sheets.has(s.id)?strip(S.sheets.get(s.id)):null,0);
    }catch(e){ console.warn('sheet',e); }
  }
}
function saveReviewed(addToEst){
  const sel=(IMPORT.items||[]).filter(x=>x.on&&x.name.trim());
  if(!sel.length){ toast('선택된 항목이 없습니다.'); return; }
  const e=addToEst?cur():null;
  sel.forEach(it=>{ const {on,vatConverted,...rest}=it; const m={id:uid(),...rest,note:(rest.note||'')+(vatConverted?' · VAT 포함가를 공급가로 환산':''),updated:Date.now()};
    S.materials.set(m.id,m); saveMat(m);
    if(e){ const p=ensureProc(e,m.process); p.lines.push(lineFromMat(m)); } });
  if(e) saveEst(e);
  clearImportDraft();
  toast(`${sel.length}개 자재를 저장했습니다`+(e?' · 견적에 추가됨':''));
  if(e) VIEW='est';
  render();
}

/* ---------- customer document ---------- */
const DOC_CSS = `
#doc{--d-ink:#1a1a1a;--d-mut:#5f6360;--d-line:#cfd3d0;--d-soft:#f1f4f2;
  background:#fff;color:var(--d-ink);width:794px;max-width:none;margin:0 auto;padding:56px 56px 64px;font-family:"IBM Plex Sans KR","Apple SD Gothic Neo","Malgun Gothic",sans-serif;font-size:12.5px;line-height:1.55;box-shadow:0 2px 20px rgba(0,0,0,.12);font-variant-numeric:tabular-nums}
#doc h1{font-family:"Nanum Myeongjo","AppleMyungjo","Batang",serif;font-size:34px;font-weight:800;letter-spacing:.6em;text-align:center;margin:0 0 4px;padding-left:.6em;color:var(--d-ink)}
#doc .d-no{text-align:center;color:var(--d-mut);font-size:11.5px;margin-bottom:26px}
#doc .d-parties{display:grid;grid-template-columns:1fr 1fr;gap:24px;margin-bottom:18px}
#doc .d-to .d-name{font-size:18px;font-weight:700;border-bottom:1.5px solid var(--d-ink);padding-bottom:4px;margin-bottom:8px}
#doc .d-kv{display:grid;grid-template-columns:64px 1fr;gap:3px 8px;font-size:12px;margin:0}
#doc .d-kv dt{color:var(--d-mut)}#doc .d-kv dd{margin:0}
/* 도장 — 줄 높이를 밀지 않도록 이름 옆에 겹쳐 찍습니다 */
#doc .d-seal{position:relative;display:inline-block}
#doc .d-stamp{position:absolute;left:100%;top:50%;margin-left:-3px;transform:translateY(-50%);
  width:40px;height:40px;max-width:none;object-fit:contain;mix-blend-mode:multiply;pointer-events:none}
#doc .d-from{border:1px solid var(--d-line);padding:10px 12px}
#doc .d-from .d-co{font-weight:700;font-size:14px;margin-bottom:6px}
#doc .d-total{display:flex;justify-content:space-between;align-items:baseline;gap:16px;border-top:2px solid var(--d-ink);border-bottom:1px solid var(--d-ink);padding:12px 4px;margin:6px 0 4px;flex-wrap:wrap}
#doc .d-total .lbl{font-weight:700}
#doc .d-total .words{font-family:"Nanum Myeongjo","AppleMyungjo",serif;font-weight:800;font-size:17px}
#doc .d-total .fig{font-size:20px;font-weight:700}
#doc .d-vatnote{text-align:right;font-size:11px;color:var(--d-mut);margin-bottom:22px}
#doc h2.d-sec{font-size:13px;font-weight:700;margin:22px 0 8px;padding-bottom:5px;border-bottom:1px solid var(--d-ink);letter-spacing:.02em;color:var(--d-ink)}
#doc table{width:100%;border-collapse:collapse;font-size:12px}
#doc th{background:var(--d-soft);font-weight:600;padding:7px 8px;border-top:1px solid var(--d-line);border-bottom:1px solid var(--d-line);text-align:left;color:var(--d-ink)}
#doc td{padding:7px 8px;border-bottom:1px solid var(--d-line);vertical-align:top}
#doc .r{text-align:right}#doc .c{text-align:center}
/* 인쇄할 때 쪽이 넘어가도 소계·공과잡비·합계는 맨 끝에 한 번만 나오게 합니다 */
#doc tfoot{display:table-row-group;break-inside:avoid;page-break-inside:avoid}
#doc tfoot td{border-bottom:0;padding:5px 8px}
#doc tfoot tr.g td{border-top:1.5px solid var(--d-ink);font-weight:700;font-size:13px;padding-top:8px}
#doc .d-proc{margin-top:14px;break-inside:avoid;page-break-inside:avoid}
#doc .d-proc-h{display:flex;justify-content:space-between;align-items:baseline;gap:10px;margin-bottom:8px}
#doc .d-proc-h b{font-size:13.5px}
#doc .d-mats{display:grid;grid-template-columns:repeat(4,1fr);gap:10px}
#doc .d-mat{border:1px solid var(--d-line);display:flex;flex-direction:column}
#doc .d-mat img{width:100%;aspect-ratio:4/3;object-fit:cover;display:block;border-bottom:1px solid var(--d-line)}
#doc .d-mat .t{padding:6px 7px 7px;font-size:11.5px;line-height:1.4}
#doc .d-mat .t b{display:block;font-size:12px}
#doc .d-mat .t span{color:var(--d-mut)}
#doc .d-list{font-size:11.5px;color:var(--d-mut);margin-top:6px}
#doc .d-notes{white-space:pre-wrap;font-size:12px;border:1px solid var(--d-line);padding:10px 12px;background:#fcfcfb}
#doc .d-sign{display:flex;justify-content:space-between;gap:20px;margin-top:30px;font-size:12px;flex-wrap:wrap}
#doc .d-sign .s{flex:1;min-width:200px;border-top:1px solid var(--d-ink);padding-top:6px}
#doc .d-foot{margin-top:28px;text-align:center;color:var(--d-mut);font-size:11px}
/* 빠지는 공사(마이너스) — 노란 형광펜 줄 · 금액은 빨간색 */
#doc tr.neg td+td{-webkit-print-color-adjust:exact;print-color-adjust:exact}
#doc tr.neg td+td{background-image:linear-gradient(transparent 28%,rgba(255,226,60,.3) 28%,rgba(255,226,60,.3) 76%,transparent 76%)}
#doc tr.neg td.r{color:#C0392B;font-weight:700}
#doc .d-svcnote{margin:9px 0 0;font-size:11.5px;color:var(--d-mut)}
#doc.ct{font-size:var(--ct-fs,12px);line-height:1.5}
#doc.ct h1{font-size:2.25em;letter-spacing:.32em;padding-left:.32em;margin:0 0 1.4em}
#doc.ct .ct-sub{font-weight:700;font-size:1.13em;margin:0 0 .45em}
#doc.ct table{border-collapse:collapse;width:100%;font-size:1em}
#doc.ct table td,#doc.ct table th{border:1px solid #000;padding:.5em .67em;vertical-align:middle;background:none}
#doc.ct .n{width:2.2em;text-align:center;font-weight:700}
#doc.ct .k{width:8.7em;text-align:center;font-weight:700;background:var(--d-soft)}
#doc.ct .k .sm{display:block;font-weight:400;font-size:.88em;color:var(--d-mut)}
#doc.ct .pay-cell{padding:0}
#doc.ct table.pay{border:0}
#doc.ct table.pay td{border:0;border-top:1px solid #000}
#doc.ct table.pay tr:first-child td{border-top:0}
#doc.ct table.pay td.pk{width:4.4em;text-align:center;font-weight:700;border-right:1px solid #000}
#doc.ct table.pay td.pk2{width:4.4em;text-align:center;border-right:1px solid #000}
#doc.ct table.pay td.ph{text-align:center;font-weight:700;background:var(--d-soft)}
#doc.ct .amt{display:flex;flex-wrap:wrap;gap:.33em 1.5em;align-items:baseline}
#doc.ct .amt .w{min-width:17.5em}
#doc.ct .amt .f{min-width:12.5em}
#doc.ct .terms{font-size:.96em;line-height:1.72}
#doc.ct .terms p{margin:0 0 .42em}
#doc.ct .terms .lead{margin-bottom:.75em}
#doc.ct .ct-close{margin:1.3em 0 1.6em;font-size:1em;line-height:1.8}
#doc.ct .ct-date{text-align:center;font-size:1.17em;letter-spacing:.06em;margin:1.5em 0 1.4em}
/* 날짜 아래 서명표는 조금 더 촘촘하게 */
#doc.ct table.sign td{padding:.42em .67em}
#doc.ct table.sign td.sk{width:8em;text-align:center;font-weight:700;background:var(--d-soft)}
#doc.ct table.sign td.sp{width:6.2em;text-align:center;font-weight:700;background:var(--d-soft)}
#doc.ct table.sign{margin-bottom:0}
/* 도장은 (인) 글자 위에 겹쳐 찍힙니다 */
#doc.ct .ins{position:relative;display:inline-block}
#doc.ct .ins .stamp-in{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);
  height:2.9em;width:auto;max-width:none;mix-blend-mode:multiply;pointer-events:none}
#doc.ct .blank{color:#9aa0a0}
.doc-modes{display:flex;gap:8px;margin-bottom:4px}
.doc-modes .btn[aria-pressed="true"]{background:var(--pri,#2f6f4f);color:#fff;border-color:transparent}`;
(()=>{ const st=document.createElement('style'); st.id='docCss'; st.textContent=DOC_CSS; document.head.appendChild(st); })();

function krDate(s){ const d=new Date(s||today()); return isNaN(d)?'':`${d.getFullYear()}년 ${d.getMonth()+1}월 ${d.getDate()}일`; }
function docHTML(e){
  const c=calcEst(e), co=S.company||{};
  const expD=new Date(e.date||today()); expD.setDate(expD.getDate()+num(e.validDays));
  const exp=isNaN(expD)?'':krDate(expD.toISOString().slice(0,10)), dt=krDate(e.date);
  const k=1+num(e.margin)/100;
  const procs=e.processes.map((p,pi)=>({p,pc:c.procs[pi],P:PMAP[p.k]||PMAP.etc}));
  return `<article id="doc">
    <h1>견적서</h1>
    <div class="d-no">No. ${esc(e.no)} · ${dt}</div>
    <div class="d-parties">
      <div class="d-to">
        <div class="d-name">${esc(e.client.name||'고객')} 귀하</div>
        <dl class="d-kv">
          ${e.client.address?`<dt>현장</dt><dd>${esc(e.client.address)}</dd>`:''}
          ${sizeText(e.client)||e.client.size?`<dt>면적</dt><dd>${esc(sizeText(e.client)||e.client.size)}</dd>`:''}
          ${e.client.phone?`<dt>연락처</dt><dd>${esc(e.client.phone)}</dd>`:''}
          <dt>공사명</dt><dd>${esc(e.title)}</dd>
          <dt>유효기간</dt><dd>${exp}까지</dd>
        </dl>
        <p style="margin:12px 0 0;font-size:12px">아래와 같이 견적합니다.</p>
      </div>
      <div class="d-from">
        <div class="d-co">${esc(co.name||'상호명을 입력하세요')}</div>
        <dl class="d-kv">
          ${co.ceo?`<dt>대표</dt><dd>${co.stamp?`<span class="d-seal">${esc(co.ceo)}<img src="${esc(co.stamp)}" alt="(인)" class="d-stamp"></span>`:esc(co.ceo)+' (인)'}</dd>`:''}
          ${co.bizNo?`<dt>사업자번호</dt><dd>${esc(co.bizNo)}</dd>`:''}
          ${co.address?`<dt>주소</dt><dd>${esc(co.address)}</dd>`:''}
          ${co.phone?`<dt>연락처</dt><dd>${esc(co.phone)}</dd>`:''}
          ${co.email?`<dt>이메일</dt><dd>${esc(co.email)}</dd>`:''}
        </dl>
      </div>
    </div>
    <div class="d-total"><span class="lbl">합계금액</span><span class="words">금 ${krWords(c.total)}원정</span><span class="fig">₩ ${won(c.total)}</span></div>
    <div class="d-vatnote">자재비 부가세 포함 금액</div>

    <h2 class="d-sec">공정별 금액</h2>
    <table><thead><tr><th style="width:36px" class="c">No</th><th>공정</th><th>주요 자재</th><th class="r" style="width:90px">시공면적</th><th class="r" >금액(원)</th></tr></thead>
      <tbody>${procs.map(({p,pc,P},i)=>`<tr><td class="c">${i+1}</td><td><b>${P.n}</b></td><td>${esc((p.lines||[]).map(l=>l.name).filter(Boolean).join(', ')||'—')}</td><td class="r">${pc.area>0?r1(pc.area)+'㎡<br><span style="color:var(--d-mut);font-size:11px">'+Math.round(pc.area/PY)+'평</span>':'일식'}</td><td class="r">${won(pc.price)}</td></tr>`).join('')}</tbody>
      <tfoot>
        <tr><td colspan="4" class="r">소계</td><td class="r">${won(c.gross)}</td></tr>
        ${num(e.discount)>0?`<tr><td colspan="4" class="r">할인</td><td class="r">−${won(e.discount)}</td></tr>`:''}
        <tr class="g"><td colspan="4" class="r">합계</td><td class="r">${won(c.total)}</td></tr>
      </tfoot></table>

    <h2 class="d-sec">공정별 내역</h2>
    ${procs.map(({p,pc,P})=>`<div class="d-proc">
      <div class="d-proc-h"><b>${P.n}</b><span>${won(pc.price)}원</span></div>
      ${(p.lines||[]).length?`<table><thead><tr><th>품명</th><th style="width:70px">단위</th><th class="r" style="width:70px">수량</th><th style="width:34%">비고</th></tr></thead>
        <tbody>${p.lines.map((l,li)=>{ const x=pc.lines[li]; return `<tr><td>${esc(l.name)}${l.spec?' <span style="color:var(--d-mut)">'+esc(l.spec)+'</span>':''}</td>
          <td>${esc(l.unit||'')}</td><td class="r">${r1(x.qty)}</td><td>${esc(l.memo||'')}</td></tr>`; }).join('')}</tbody></table>`:''}
      ${e.showImages!==false && (p.lines||[]).some(l=>(l.mid&&S.materials.get(l.mid)?.image))
        ? `<div class="d-mats" style="margin-top:8px">${p.lines.filter(l=>l.mid&&S.materials.get(l.mid)?.image).map(l=>`<div class="d-mat"><img src="${lineImg(l,p.k)}" alt=""><div class="t"><b>${esc(l.name)}</b><span>${esc(l.spec||'')}</span></div></div>`).join('')}</div>`:''}
    </div>`).join('')}

    ${e.notes?`<h2 class="d-sec">비고 및 계약 조건</h2><div class="d-notes">${esc(e.notes)}</div>`:''}
    ${(co.bankName||co.bankNo||co.bank)?`<p style="margin-top:12px;font-size:12px"><b>입금 계좌</b> ${esc([co.bankName,co.bankNo,co.bankHolder&&('예금주 '+co.bankHolder)].filter(Boolean).join(' ')||co.bank||'')}</p>`:''}
    <div class="d-sign"><div class="s">공급자 ${esc(e.supplier||[co.name,co.ceo].filter(Boolean).join(' '))} (서명)</div><div class="s">고객 ${esc(e.clientSign||e.client.name||'')} (서명)</div></div>
    <div class="d-foot">본 견적서의 유효기간은 ${exp}까지입니다. 본 견적서는 ${dt} 기준이며 자재 단가 변동 및 현장 실측에 따라 조정될 수 있습니다.</div>
  </article>`;
}

/* ===== 견적 만들기 — 공정별 총금액만 적습니다 ===== */
const QEX_DEF=[
  {name:'공과잡비',base:'sub',mode:'%',v:3},
  {name:'기업이윤',base:'sub',mode:'%',v:10},
  {name:'단수조정',base:'run',mode:'-won',v:0},
  {name:'부가세',base:'run',mode:'%',v:10}];
let QPASTE=false, QSHEET=0;
/* 본 견적 + 추가공사 차수들 */
function quoteSheets(p){ ensureQuote(p);
  const a=[p.quote, ...(p.extraQuotes||[])];
  /* 전에 적은 줄은 이름을 보고 서비스 표시를 한 번 달아 둡니다 */
  a.forEach(q=>((q&&q.rows)||[]).forEach(r=>{ if(Array.isArray(r)&&r[3]==null) r[3]=/서비스/.test(String(r[0]||''))?'svc':''; }));
  return a; }
function sheetAt(p){ const a=quoteSheets(p); if(QSHEET>=a.length) QSHEET=0; return a[QSHEET]; }
function newSheet(p){
  const base=p.quote||{};
  return {id:uid(), name:'추가공사 '+((p.extraQuotes||[]).length+1)+'차', date:today(), title:'', client:'', phone:'', addr:'', size:'', validDays:0,
    rows:[['','',0]], extras:(base.extras||clone(QEX_DEF)).map(x=>({...x, v:/단수/.test(x.name||'')?0:x.v}))};
}
function contractCalc(p){
  const sheets=quoteSheets(p).map(q=>({q,c:quoteCalc(q)}));
  return {sheets, total:sheets.reduce((a,x)=>a+x.c.total,0)};
}
/* 분석 기준 — 본 견적은 공정별, 추가공사는 「추가공사」 한 줄, 공과잡비(단수 포함)는 따로 한 줄 */
function analBase(p){
  const proc={}, order=[];
  const add=(n,v)=>{ if(!(n in proc)){ proc[n]=0; order.push(n); } proc[n]+=v; };
  const sheets=quoteSheets(p);
  (sheets[0]&&sheets[0].rows||[]).forEach(r=>{
    if(isSvc(r)) return;                                /* 서비스는 받는 돈이 아닙니다 */
    const n=String(r[0]||'').trim(); if(!n) return; add(n,num(r[2]));
  });
  /* 추가공사 차수는 항목을 나누지 않고 전부 한 줄로 묶습니다 */
  let ex=0; sheets.slice(1).forEach(q=>{ ex+=quoteCalc(q).sub; });
  if(ex) add(EXTRA_ROW,ex);
  let misc=0, vat=0;
  quoteSheets(p).forEach(q=>{
    const c=quoteCalc(q);
    c.lines.forEach((l,i)=>{ const x=(q.extras||[])[i]||{};
      if(/부\s*가/.test(x.name||'')) vat+=l.amt; else misc+=l.amt; });
  });
  return {proc,order,misc,vat};
}
function payCalc(p){
  const contract=contractCalc(p).total;
  const got=(p.pays||[]).reduce((a,x)=>a+num(x.amt),0);
  return {contract, got, left:contract-got, rate:contract?got/contract*100:0};
}
const PAY_KINDS=['계약금','중도금 1차','중도금 2차','중도금 3차','잔금','추가공사비','기타'];
function ensureQuote(p){
  if(!p.quote){
    p.quote={title:siteName(p),client:p.client||'',phone:p.phone||'',addr:p.address||'',size:'',
      date:today(),validDays:30,rows:[['','',0]],extras:clone(QEX_DEF)};
    saveProj(p);
  }
  const q=p.quote;
  if(!Array.isArray(q.rows)||!q.rows.length) q.rows=[['','',0]];
  if(!Array.isArray(q.extras)) q.extras=clone(QEX_DEF);
  return q;
}
/* 공정 이름에 「서비스」가 들어간 줄 — 무상이라 합계에 안 넣습니다 */
const isSvc = r => !!r && (r[3]==='svc' || (r[3]==null && /서비스/.test(String(r[0]||''))));
/* 방식: '%' 비율 더하기 · '-%' 비율 빼기 · 'won' 금액 더하기 · '-won' 금액 빼기 */
const QMODES=[['%','비율 % 더하기'],['-%','비율 % 빼기'],['won','금액 원 더하기'],['-won','금액 원 빼기']];
function quoteCalc(q){
  const rows=(q&&q.rows)||[];
  /* 서비스 줄은 합계에 안 넣고 따로 셉니다 */
  const sub=rows.filter(r=>!isSvc(r)).reduce((a,r)=>a+num(r[2]),0);
  const svc=rows.filter(isSvc).reduce((a,r)=>a+num(r[2]),0);
  let run=sub;
  const lines=(q&&q.extras||[]).map(x=>{
    const mode=String(x.mode||'%');
    const sign=mode.charAt(0)==='-'?-1:1;
    const pct=mode.indexOf('%')>=0;
    const basis = x.base==='sub' ? sub : run;
    const mag = pct ? Math.round(basis*Math.abs(num(x.v))/100) : Math.round(Math.abs(num(x.v)));
    const amt = sign*mag;
    run+=amt; return {name:x.name,amt};
  });
  return {sub,svc,lines,total:run};
}
const quoteTotal=p=>p&&p.quote?quoteCalc(p.quote).total:0;
/* 줄 표시 — 공정에 「서비스」가 들어가면 하늘색, 금액이 마이너스면 노란색 */
const rowMark = r => isSvc(r) ? 'svc' : (num(r&&r[2])<0 ? 'neg' : '');
function quoteExp(q){ const d=new Date((q.date||today())+'T00:00:00'); d.setDate(d.getDate()+num(q.validDays)); return isNaN(d)?'':krDate(dstr(d)); }

/* 견적 표의 줄 하나 — i는 q.rows 안의 원래 자리, k는 그 표에서의 번호 */
function qRowHTML(r,i,k){
  const m=rowMark(r);
  return `<tr${m?' class="'+m+'"':''}>
    <td class="qno" data-qdrag="${i}" title="끌어서 순서를 바꿉니다"><span class="qgrip">⠿</span>${k+1}</td>
    <td><input value="${esc(r[0]||'')}" data-bind="qrow:${i}:0" placeholder="${isSvc(r)?'서비스 항목 이름':'공정 이름'}"></td>
    <td><input value="${esc(r[1]||'')}" data-bind="qrow:${i}:1" placeholder="비고"></td>
    <td><input class="won" value="${won(num(r[2]))}" data-bind="qrow:${i}:2" data-money="1" inputmode="numeric"></td>
    <td><button class="qx" data-act="qDel" data-i="${i}" title="이 줄 지우기">✕</button></td>
  </tr>`;
}
function renderQuote(p){
  const isAdd = EST_TAB==='extra';
  if(isAdd){ ensureQuote(p); p.extraQuotes=p.extraQuotes||[];
    if(!p.extraQuotes.length){ p.extraQuotes.push(newSheet(p)); saveProj(p); }
    if(QSHEET<1||QSHEET>p.extraQuotes.length) QSHEET=1;
  } else QSHEET=0;
  const sheets=quoteSheets(p);
  const q=sheetAt(p), c=quoteCalc(q), K=contractCalc(p);
  /* 공정 줄과 서비스 줄을 따로 담습니다 (원래 자리 번호는 그대로 들고 갑니다) */
  const QROWS={main:[],svc:[]};
  q.rows.forEach((r,i)=>(isSvc(r)?QROWS.svc:QROWS.main).push([r,i]));
  const f=(k,l,t='text',ph='')=>`<label class="fl">${l}<input class="f"${t==='date'?' type="date"':t==='num'?' type="number"':''} data-bind="q:${k}" value="${esc(q[k]??'')}" placeholder="${ph}"></label>`;
  return `
    ${coBox('견적서·계약서')}
    <section class="panel no-print">
      <div class="panel-h"><h3>${isAdd?'추가공사':'견적 만들기'}</h3>
        ${isAdd?`<div class="seg">${sheets.slice(1).map((x,i)=>`<button class="btn sm${i+1===QSHEET?' pri':''}" data-act="qSheet" data-i="${i+1}">${esc(x.name||'추가 '+(i+1)+'차')}</button>`).join('')}
          <button class="btn sm" data-act="qAddSheet" title="추가공사 차수를 하나 더 만듭니다">+ 차수</button></div>`
          :'<span class="muted small">공정 이름과 금액만 적으면 됩니다</span>'}
        <span class="spacer"></span>
        <button class="btn pri sm" data-act="qRead">📄 견적서 읽어서 채우기</button>
        <button class="btn sm" data-act="qPaste">한 번에 채우기</button>
        <button class="btn pri sm" data-act="qSave">파일로 저장</button>
        <button class="btn sm ghost qprint" data-act="print" title="인쇄" aria-label="인쇄">🖨</button></div>
      ${isAdd?`<div class="panel-b"><div class="row">
        <label class="fl" style="flex:1 1 240px;max-width:300px">차수 이름<input class="f" data-bind="q:name" value="${esc(q.name||'')}" placeholder="추가공사 1차"></label>
        <label class="fl" style="flex:0 1 190px">견적일<input class="f" type="date" data-bind="q:date" value="${esc(q.date||today())}"></label>
        <span class="spacer"></span>
        <button class="btn ghost sm danger" data-act="qDelSheet">이 차수 지우기</button></div>
        <p class="muted small" style="margin:9px 0 0">공사명 · 고객명 · 연락처 · 현장 주소 · 면적은 <b>본 견적</b> 것을 그대로 씁니다.
          빠지는 공사는 금액 앞에 <b>−</b> 를 붙이세요 (예: -800000) ·
          서비스로 해 드리는 건 아래 <b>+ 서비스 줄 추가</b> 로 넣으세요 — 견적서 <b>맨 아래에 따로</b> 나가고 금액은 <b>합계에 안 들어갑니다</b></p></div>`
      :`<div class="panel-b"><div class="client-grid">
        ${f('title','공사명')}${f('client','고객명')}${f('phone','연락처')}
        ${f('addr','현장 주소')}${f('size','면적','text','예: 84㎡ (25.4평)')}
        ${f('date','견적일','date')}${f('validDays','유효기간(일)','num')}
      </div></div>`}
      ${QPASTE?`<div class="panel-b qpaste">
        <b class="small">여기에 붙여넣으세요</b>
        <p class="muted small" style="margin:4px 0 8px">한 줄에 <b>공정 이름 금액</b> — 예) <code>철거 2,300,000원</code></p>
        <textarea class="f qpaste-ta" id="qPasteTa" placeholder="철거 2,300,000원&#10;설비·방수 1,850,000원&#10;샤시 6,400,000원"></textarea>
        <div class="row" style="margin-top:8px">
          <button class="btn pri sm" data-act="qPasteOk">공정 표에 채우기</button>
          <button class="btn sm" data-act="qPaste">닫기</button>
          <span class="muted small">공정 줄만 바뀝니다. 아래 공과잡비·부가세는 그대로 둡니다.</span>
        </div></div>`:''}
      <div class="panel-b" style="border-top:1px solid var(--line2)">
        <div class="eyebrow" style="margin-top:0">공정별 금액</div>
        <table class="qtbl"><thead><tr>
          <th class="qno">No</th><th>공정</th><th style="width:30%">주요 내용 · 비고</th><th class="r" style="width:150px">금액(원)</th><th style="width:34px"></th>
        </tr></thead><tbody>${QROWS.main.map(([r,i],k)=>qRowHTML(r,i,k)).join('')}</tbody>
        <tfoot><tr class="qsub"><td></td><td colspan="2">공정 소계</td><td class="r qout" id="qSub">${won(c.sub)}</td><td></td></tr></tfoot></table>
        <div class="row" style="margin-top:8px"><button class="btn sm" data-act="qAdd">+ 공정 줄 추가</button>
          <span class="muted small">왼쪽 <b>번호를 끌면</b> 줄 순서가 바뀝니다</span></div>

        <div class="svc-sec">
          <div class="eyebrow" style="margin-top:0">서비스 항목 (무상) <span style="font-weight:500">— 공정과 따로입니다 · 견적서 맨 아래에 나가고 합계에는 안 들어갑니다</span></div>
          ${QROWS.svc.length?`<table class="qtbl qsvctbl"><thead><tr>
            <th class="qno">No</th><th>항목</th><th style="width:30%">주요 내용 · 비고</th><th class="r" style="width:150px">금액(원)</th><th style="width:34px"></th>
          </tr></thead><tbody>${QROWS.svc.map(([r,i],k)=>qRowHTML(r,i,k)).join('')}</tbody>
          <tfoot><tr class="qsvc"><td></td><td colspan="2">서비스 금액 합계</td><td class="r qout" id="qSvc">${won(c.svc)}</td><td></td></tr></tfoot></table>`
            :`<p class="muted small" style="margin:0">서비스로 해 드리는 항목이 있으면 아래 버튼으로 넣으세요. 이름은 아무렇게나 적으셔도 됩니다.</p>`}
          <div class="row" style="margin-top:8px"><button class="btn sm" data-act="qAddSvc" title="합계에 안 들어가는 무상 항목입니다">+ 서비스 줄 추가</button></div>
        </div>

        <div class="eyebrow">공정 소계 아래에 붙는 항목 <span style="font-weight:500">— 이름 · 기준 · 값 모두 고칠 수 있습니다</span></div>
        <table class="qtbl"><thead><tr>
          <th class="qno">No</th><th>항목 이름</th><th style="width:120px">기준</th><th style="width:150px">방식</th><th class="r" style="width:100px">값</th><th class="r" style="width:140px">금액(원)</th><th style="width:34px"></th>
        </tr></thead><tbody>${q.extras.map((x,i)=>`<tr>
          <td class="qno">${i+1}</td>
          <td><input value="${esc(x.name||'')}" data-bind="qex:${i}:name" placeholder="항목 이름"></td>
          <td><select data-bind="qex:${i}:base"><option value="sub"${x.base==='sub'?' selected':''}>공정 소계</option><option value="run"${x.base==='run'?' selected':''}>직전 누계</option></select></td>
          <td><select data-bind="qex:${i}:mode">${QMODES.map(([v,l])=>`<option value="${v}"${x.mode===v?' selected':''}>${l}</option>`).join('')}</select></td>
          <td><input class="won" value="${String(x.mode||'').indexOf('%')>=0?esc(Math.abs(num(x.v))):won(Math.abs(num(x.v)))}" data-bind="qex:${i}:v" inputmode="numeric"></td>
          <td class="r qout" data-qex="${i}">${won(c.lines[i]?.amt||0)}</td>
          <td><button class="qx" data-act="qDelEx" data-i="${i}" title="이 줄 지우기">✕</button></td>
        </tr>`).join('')}</tbody></table>
        <div class="row" style="margin-top:8px"><button class="btn sm" data-act="qAddEx">+ 항목 추가</button>
          <span class="muted small">기준 = 비율을 무엇에 곱할지 · 방식 = 더할지 뺄지 · 값은 그냥 양수로 넣으면 됩니다 (단수조정은 빼기로 되어 있습니다)</span></div>
      </div>
      <div class="qsum"><span class="muted small">${isAdd?'이 차수 합계':'합계'}</span><span class="big" id="qTotal">${won(c.total)}원</span>
        <span class="spacer"></span><span class="muted small" id="qWords">금 ${krWords(c.total)}원정</span></div>
    </section>
    ${K.sheets.length>1?`<section class="panel no-print">
      <div class="panel-h"><h3>계약 금액</h3><span class="muted small">본 견적 + 추가공사</span></div>
      <div style="overflow-x:auto"><table class="atbl">
        <thead><tr><th>차수</th><th>날짜</th><th class="r">공정 금액</th><th class="r">그 밖</th><th class="r">합계</th></tr></thead>
        <tbody>${K.sheets.map(({q:x,c:cc},i)=>{ const etc=cc.total-cc.sub;
          return `<tr><td class="l">${esc(i===0?'본 견적':(x.name||'추가 '+i+'차'))}${i>0?`<span class="tag${cc.total<0?' minus':''}">${cc.total<0?'감액':'추가'}</span>`:''}</td>
            <td class="muted">${esc(x.date||'')}</td>
            <td class="r ${cc.sub<0?'minus':''}">${cc.sub<0?'−'+won(-cc.sub):won(cc.sub)}</td>
            <td class="r">${etc<0?'−'+won(-etc):won(etc)}</td>
            <td class="r"><b>${cc.total<0?'−'+won(-cc.total):won(cc.total)}</b></td></tr>`; }).join('')}</tbody>
        <tfoot><tr class="sum"><td class="l">최종 계약금액</td><td></td><td></td><td></td><td class="r">${won(K.total)}</td></tr></tfoot></table></div>
    </section>`:''}
    <div class="doc-stage" id="docStage">${quoteDocHTML(p,q)}</div>
    ${qPickBox(p)}${qReadBox(p)}`;
}
/* 견적서 맨 아래 — 서비스(무상) 항목만 따로 모읍니다 */
function svcBlockHTML(q,c,add){
  const sv=(q.rows||[]).filter(r=>isSvc(r)&&(r[0]||num(r[2])));
  if(!sv.length) return '';
  const line=(r,i)=>{ const v=num(r[2]);
    return `<tr class="svc"><td class="c">${i+1}</td><td><b>${esc(r[0]||'')}</b></td><td>${esc(r[1]||'—')}</td>
      <td class="r">${v<0?'−'+won(-v):won(v)}</td></tr>`; };
  return `<h2 class="d-sec">서비스 항목 (무상)</h2>
    <table><thead><tr><th style="width:36px" class="c">No</th><th>공정</th><th>주요 내용</th><th class="r" style="width:130px">금액(원)</th></tr></thead>
      <tbody>${sv.map(line).join('')}</tbody>
      <tfoot><tr class="g"><td colspan="3" class="r">서비스 금액 합계</td><td class="r">${won(c.svc)}</td></tr></tfoot></table>
    <p class="d-svcnote">위 서비스 항목은 <b>무상으로 해 드리는 것</b>이며, ${add?'추가공사 금액':'합계금액'}에 포함되지 않습니다.</p>`;
}
function quoteDocHTML(p,q){
  const c=quoteCalc(q), co=S.company||{}, dt=krDate(q.date||today()), exp=quoteExp(q);
  const no=String(q.date||today()).replace(/-/g,'')+'-01';
  const add = (p.extraQuotes||[]).some(x=>x===q);
  const I = add ? (p.quote||q) : q;          // 공사명·고객·현장은 본 견적 것
  return `<article id="doc">
    <h1>${add?'추가공사 견적서':'견적서'}</h1>
    <div class="d-no">No. ${esc(no)} · ${dt}${add&&q.name?' · '+esc(q.name):''}</div>
    <div class="d-parties">
      <div class="d-to">
        <div class="d-name">${esc(I.client||'고객')} 귀하</div>
        <dl class="d-kv">
          ${I.addr?`<dt>현장</dt><dd>${esc(I.addr)}</dd>`:''}
          ${I.size?`<dt>면적</dt><dd>${esc(I.size)}</dd>`:''}
          ${I.phone?`<dt>연락처</dt><dd>${esc(I.phone)}</dd>`:''}
          <dt>공사명</dt><dd>${esc(I.title||'')}</dd>
          ${add?`<dt>구분</dt><dd>${esc(q.name||'추가공사')}</dd>`:`<dt>유효기간</dt><dd>${exp}까지</dd>`}
        </dl>
        <p style="margin:12px 0 0;font-size:12px">${add?'아래와 같이 추가공사를 견적합니다.':'아래와 같이 견적합니다.'}</p>
      </div>
      <div class="d-from">
        <div class="d-co">${esc(co.name||'상호명을 입력하세요')}</div>
        <dl class="d-kv">
          ${co.ceo?`<dt>대표</dt><dd>${co.stamp?`<span class="d-seal">${esc(co.ceo)}<img src="${esc(co.stamp)}" alt="(인)" class="d-stamp"></span>`:esc(co.ceo)+' (인)'}</dd>`:''}
          ${co.bizNo?`<dt>사업자번호</dt><dd>${esc(co.bizNo)}</dd>`:''}
          ${co.address?`<dt>주소</dt><dd>${esc(co.address)}</dd>`:''}
          ${co.phone?`<dt>연락처</dt><dd>${esc(co.phone)}</dd>`:''}
          ${co.email?`<dt>이메일</dt><dd>${esc(co.email)}</dd>`:''}
        </dl>
      </div>
    </div>
    <div class="d-total"><span class="lbl">${add?'추가공사 금액':'합계금액'}</span><span class="words">${c.total<0?'(감액) ':''}금 ${krWords(Math.abs(c.total))}원정</span><span class="fig">₩ ${c.total<0?'−'+won(-c.total):won(c.total)}</span></div>

    <h2 class="d-sec">공정별 금액</h2>
    <table><thead><tr><th style="width:36px" class="c">No</th><th>공정</th><th>주요 내용</th><th class="r" style="width:130px">금액(원)</th></tr></thead>
      <tbody>${q.rows.filter(r=>!isSvc(r)&&(r[0]||num(r[2]))).map((r,i)=>{ const v=num(r[2]), m=rowMark(r);
        return `<tr${m?' class="'+m+'"':''}><td class="c">${i+1}</td><td><b>${esc(r[0]||'')}</b></td><td>${esc(r[1]||'—')}</td>
          <td class="r">${v<0?'−'+won(-v):won(v)}</td></tr>`; }).join('')}</tbody>
      <tfoot>
        <tr><td colspan="3" class="r">공정 소계</td><td class="r">${c.sub<0?'−'+won(-c.sub):won(c.sub)}</td></tr>
        ${c.lines.filter(l=>l.name||l.amt).map(l=>`<tr><td colspan="3" class="r">${esc(l.name||'')}</td><td class="r">${l.amt<0?'−'+won(-l.amt):won(l.amt||0)}</td></tr>`).join('')}
        <tr class="g"><td colspan="3" class="r">합계</td><td class="r">${c.total<0?'−'+won(-c.total):won(c.total)}</td></tr>
      </tfoot></table>
    ${svcBlockHTML(q,c,add)}

    ${(co.bankName||co.bankNo)?`<p style="margin-top:14px;font-size:12px"><b>입금 계좌</b> ${esc([co.bankName,co.bankNo,co.bankHolder&&('예금주 '+co.bankHolder)].filter(Boolean).join(' '))}</p>`:''}
    <div class="d-sign"><div class="s">공급자 ${esc([co.name,co.ceo].filter(Boolean).join(' '))} (서명)</div><div class="s">고객 ${esc(I.client||'')} (서명)</div></div>
    <div class="d-foot">${add
      ? '본 추가공사 견적서는 '+dt+' 기준이며, 기존 계약금액에 더하거나 빼서 정산합니다.'
      : '본 견적서의 유효기간은 '+exp+'까지입니다. 본 견적서는 '+dt+' 기준이며 자재 단가 변동 및 현장 실측에 따라 조정될 수 있습니다.'}</div>
  </article>`;
}
/* 공정 줄 끌어서 순서 바꾸기 — 번호 칸을 잡고 끕니다 */
let QDRAG=null;
document.addEventListener('pointerdown',ev=>{
  const h=ev.target.closest?.('.qtbl td.qno[data-qdrag]'); if(!h) return;
  const tr=h.closest('tr'), tb=tr&&tr.parentElement; if(!tb||tb.children.length<2) return;
  ev.preventDefault();
  QDRAG={tr,tb,id:ev.pointerId};
  tr.classList.add('qdrag');
  try{ h.setPointerCapture(ev.pointerId); }catch(e){}
},{passive:false});
document.addEventListener('pointermove',ev=>{
  if(!QDRAG||ev.pointerId!==QDRAG.id) return;
  const el=document.elementFromPoint(ev.clientX,ev.clientY);
  const over=el&&el.closest&&el.closest('tr');
  if(!over||over===QDRAG.tr||over.parentElement!==QDRAG.tb) return;
  const r=over.getBoundingClientRect();
  QDRAG.tb.insertBefore(QDRAG.tr, (ev.clientY>r.top+r.height/2)?over.nextSibling:over);
});
function qDragEnd(){
  if(!QDRAG) return;
  const {tr,tb}=QDRAG; QDRAG=null; tr.classList.remove('qdrag');
  const p=curProj(); if(!p) return; const q=sheetAt(p);
  const order=[...tb.children].map(x=>+(x.querySelector('[data-qdrag]')?.dataset.qdrag ?? NaN));
  const rows=q.rows||[];
  if(!order.length || order.some(i=>!Number.isInteger(i)||i<0||i>=rows.length)){ render(); return; }
  const slots=order.slice().sort((a,b)=>a-b);
  if(slots.every((v,k)=>v===order[k])) return;          /* 안 움직였으면 그대로 둡니다 */
  const next=rows.slice();
  slots.forEach((slot,k)=>{ next[slot]=rows[order[k]]; });
  q.rows=next;
  saveProj(p); render(); toast('줄 순서를 바꿨습니다');
}
document.addEventListener('pointerup',qDragEnd);
document.addEventListener('pointercancel',qDragEnd);
/* 숫자만 다시 셈합니다 (글 쓰던 자리를 지킵니다) */
function refreshQuote(){
  const p=curProj(); if(!p||!p.quote) return;
  const q=sheetAt(p), c=quoteCalc(q);
  const s=document.getElementById('qSub'); if(s) s.textContent=won(c.sub);
  const sv=document.getElementById('qSvc'); if(sv) sv.textContent=won(c.svc);
  document.querySelectorAll('[data-qex]').forEach(el=>{ el.textContent=won(c.lines[+el.dataset.qex]?.amt||0); });
  const t=document.getElementById('qTotal'); if(t) t.textContent=won(c.total)+'원';
  const w=document.getElementById('qWords'); if(w) w.textContent='금 '+krWords(c.total)+'원정';
  const st=document.getElementById('docStage'); if(st) st.innerHTML=quoteDocHTML(p,q);
}


/* ===== 원가분석 — 견적 금액 대비 실제로 나간 돈 ===== */
let ANAL_OPEN='', ANAL_ADD=false, PLAN_SPEND='';
let ANAL_DRAFT={proc:'',date:'',who:'',amt:'',memo:''};
const MISC_ROW='공과잡비';
const EXTRA_ROW='추가공사';   /* 추가공사 차수를 묶어 담는 줄 */
function analRows(p){
  const b=analBase(p), sp=p.spend||[];
  const rows=b.order.map(n=>({name:n, amt:b.proc[n]}));
  sp.forEach(x=>{ const n=x.proc||'기타';
    if(n!==MISC_ROW && n!=='부가세' && !rows.some(r=>r.name===n)) rows.push({name:n, amt:0}); });
  rows.push({name:MISC_ROW, amt:b.misc, own:true});
  if(p.analVat && b.vat) rows.push({name:'부가세', amt:b.vat, own:true});
  return rows;
}
function analCalc(p){
  const rows=analRows(p), sp=p.spend||[];
  const list=rows.map(r=>{
    const spent=sp.filter(x=>(x.proc||'기타')===r.name).reduce((a,x)=>a+num(x.amt),0);
    return {name:r.name, amt:r.amt, own:!!r.own, spent, left:r.amt-spent,
      rate:r.amt?(r.amt-spent)/r.amt*100:0, n:sp.filter(x=>(x.proc||'기타')===r.name).length};
  });
  const total=list.reduce((a,x)=>a+x.amt,0);
  const spent=sp.reduce((a,x)=>a+num(x.amt),0);
  return {list, sub:total, total, spent, margin:total-spent, rate:total?(total-spent)/total*100:0};
}
/* 칸 하나를 고쳤을 때 — 화면을 다시 그리지 않고 숫자만 바꿉니다 */
function analRecalc(){
  const p=curProj(); if(!p) return;
  const c=analCalc(p), money=n=>(n<0?'−'+won(-n):won(n));
  const set=(id,v)=>{ const el=document.getElementById(id); if(el) el.textContent=v; };
  const tone=(el,ok)=>{ if(el){ el.classList.toggle('good',!!ok); el.classList.toggle('bad',!ok); } };
  set('an-spent',won(c.spent)); set('an-margin',money(c.margin)); set('an-rate',c.rate.toFixed(1)+'%');
  tone(document.getElementById('an-margin')?.closest('.kbox'), c.margin>=0);
  tone(document.getElementById('an-rate')?.closest('.kbox'), c.rate>=0);
  document.querySelectorAll('.atbl tbody tr[data-arow]').forEach(tr=>{
    const x=c.list.find(y=>y.name===tr.dataset.arow); if(!x) return;
    const q=k=>tr.querySelector('[data-ac="'+k+'"]');
    const minus=cell=>{ if(cell){ cell.classList.toggle('minus',x.left<0); cell.classList.toggle('plus',x.left>=0); } };
    const sp=q('spent'); if(sp) sp.textContent = x.spent?won(x.spent):'—';
    const lf=q('left'); if(lf){ lf.textContent = x.spent?money(x.left):'—'; minus(lf); }
    const rt=q('rate'); if(rt){ rt.textContent = (x.spent&&x.amt)?x.rate.toFixed(0)+'%':'—'; minus(rt); }
    const bar=q('bar');
    if(bar){ const used=x.amt>0?Math.min(100,x.spent/x.amt*100):(x.spent?100:0);
      bar.innerHTML = x.amt>0?`<span class="abar ${x.spent>x.amt?'over':''}"><i style="width:${used}%"></i></span>`:''; }
    const n=q('n'); if(n) n.textContent = x.n||'—';
  });
  set('an-tspent',won(c.spent)); set('an-tmargin',money(c.margin));
  set('an-trate',c.total?c.rate.toFixed(0)+'%':'—'); set('an-tn',(p.spend||[]).length);
  ['an-tmargin','an-trate'].forEach(id=>{ const el=document.getElementById(id);
    if(el){ el.classList.toggle('minus',c.margin<0); el.classList.toggle('plus',c.margin>=0); } });
}
/* 입금내역 — 받을 돈을 몇 차례로 나눠 받는 것 */
function payPanel(p){
  const k=payCalc(p), list=(p.pays||[]).slice().sort((a,b)=>String(a.d||'').localeCompare(String(b.d||'')));
  const money=n=>(n<0?'−'+won(-n):won(n));
  return `<section class="panel">
    <div class="panel-h"><h3>입금내역</h3><span class="muted small">받을 돈 · 받은 돈 — 원가분석과 따로 셉니다</span>
      <span class="spacer"></span><button class="btn pri sm" data-act="payAdd">+ 입금 적기</button></div>
    <div class="kpi">
      <div class="kbox"><div class="l">계약금액</div><div class="v">${won(k.contract)}</div></div>
      <div class="kbox"><div class="l">받은 돈</div><div class="v" id="payGot">${won(k.got)}</div></div>
      <div class="kbox ${k.left>0?'bad':'good'}"><div class="l">남은 미수금</div><div class="v" id="payLeft">${money(k.left)}</div></div>
      <div class="kbox"><div class="l">받은 비율</div><div class="v" id="payRate">${Math.round(k.rate)}%</div></div>
    </div>
    ${list.length?`<div style="overflow-x:auto"><table class="atbl paytbl">
      <thead><tr><th style="width:150px">날짜</th><th style="width:140px">구분</th><th class="r" style="width:140px">금액</th><th>메모</th><th style="width:34px"></th></tr></thead>
      <tbody>${list.map(x=>`<tr>
        <td><input class="f sm" type="date" data-bind="pay:${esc(x.id)}:d" value="${esc(x.d||'')}" style="width:100%"></td>
        <td><select class="f sm" data-bind="pay:${esc(x.id)}:k" style="width:100%">${PAY_KINDS.map(o=>`<option ${x.k===o?'selected':''}>${esc(o)}</option>`).join('')}</select></td>
        <td><input class="f sm won" data-bind="pay:${esc(x.id)}:amt" data-money="1" value="${won(num(x.amt))}" style="width:100%;text-align:right" inputmode="numeric"></td>
        <td><input class="f sm" data-bind="pay:${esc(x.id)}:memo" value="${esc(x.memo||'')}" placeholder="메모" style="width:100%"></td>
        <td><button class="qx" data-act="payDel" data-id="${esc(x.id)}" title="이 줄 지우기">✕</button></td></tr>`).join('')}</tbody>
      <tfoot><tr class="sum"><td class="l">받은 돈 합계</td><td></td><td class="r" id="paySum">${won(k.got)}</td>
        <td class="${k.left>0?'minus':'plus'}" id="payNote">남은 미수금 ${money(k.left)}</td><td></td></tr></tfoot></table></div>`
      :'<div class="panel-b"><p class="muted small" style="margin:0">아직 받은 돈이 없습니다. <b>+ 입금 적기</b> 로 계약금부터 적어보세요.</p></div>'}
  </section>`;
}
function payRecalc(){
  const p=curProj(); if(!p) return;
  const k=payCalc(p), money=n=>(n<0?'−'+won(-n):won(n));
  const set=(id,v)=>{ const el=document.getElementById(id); if(el) el.textContent=v; };
  set('payGot',won(k.got)); set('paySum',won(k.got));
  set('payLeft',money(k.left)); set('payRate',Math.round(k.rate)+'%');
  set('payNote','남은 미수금 '+money(k.left));
}
const spShots=(p,id)=>(p.files||[]).filter(f=>f.spendId===id);
function renderAnalysis(){
  const list=[...S.projects.values()].sort((a,b)=>(b.updated||0)-(a.updated||0));
  if(!list.length) return `<div class="stack"><h2>원가분석</h2><div class="panel"><div class="empty">
    <h3 style="margin-bottom:6px">아직 현장이 없습니다</h3><p>현장을 만들고 견적을 넣으면 공정별로 얼마 남았는지 바로 보입니다.</p>
    <div class="row" style="justify-content:center;margin-top:12px"><button class="btn pri" data-act="newProj">+ 새 현장</button></div></div></div></div>`;
  const p=curProj()||list[0];
  const c=analCalc(p);
  const money=n=>(n<0?'−'+won(-n):won(n));
  return `<div class="stack">
    <div class="row"><h2 style="flex:1">원가분석</h2>
      <select class="f" id="projSel" data-act-change="pickProj" style="width:auto;max-width:320px">${list.map(x=>`<option value="${x.id}" ${x.id===p.id?'selected':''}>${esc(siteAddr(x))}</option>`).join('')}</select>
      <button class="btn sm" data-act="analXlsx">엑셀로 내보내기</button></div>

    ${payPanel(p)}

    <section class="panel">
      <div class="panel-h"><h3>원가분석</h3><span class="muted small">입금과 상관없이 항목별로만 셉니다</span>
        <span class="spacer"></span>
        <label class="row small" style="gap:6px"><input type="checkbox" data-act-change="analVatBox" ${p.analVat?'checked':''}> 부가세도 포함</label>
        <button class="btn pri sm" data-act="spAdd">+ 나간 돈 적기</button></div>
      <div class="kpi">
        <div class="kbox"><div class="l">계약금액 (분석 기준)</div><div class="v">${won(c.total)}</div></div>
        <div class="kbox"><div class="l">나간 돈</div><div class="v" id="an-spent">${won(c.spent)}</div></div>
        <div class="kbox ${c.margin>=0?'good':'bad'}"><div class="l">남은 돈 (마진)</div><div class="v" id="an-margin">${money(c.margin)}</div></div>
        <div class="kbox ${c.rate>=0?'good':'bad'}"><div class="l">마진율</div><div class="v" id="an-rate">${c.rate.toFixed(1)}%</div></div>
      </div>
      ${ANAL_ADD?spForm(p,c.list):''}
      ${c.list.length?`<div style="overflow-x:auto"><table class="atbl">
        <thead><tr><th style="width:150px">공정</th><th class="r" style="width:120px">견적 금액</th><th class="r" style="width:120px">나간 돈</th>
          <th class="r" style="width:120px">남은 돈</th><th class="r" style="width:70px">마진율</th><th style="width:110px">쓴 비율</th><th class="r" style="width:50px">건수</th></tr></thead>
        <tbody>${c.list.map(x=>{
          const used=x.amt>0?Math.min(100,x.spent/x.amt*100):(x.spent?100:0);
          const op=ANAL_OPEN===x.name;
          return `<tr class="${op?'open':''}" data-arow="${esc(x.name)}"${x.own?' style="background:var(--surface2)"':''}>
            <td><span class="pname" data-act="spOpen" data-p="${esc(x.name)}">${esc(x.name)} ${op?'▾':'›'}</span></td>
            <td class="r"><b>${x.amt?money(x.amt):'—'}</b></td>
            <td class="r" data-ac="spent">${x.spent?won(x.spent):'—'}</td>
            <td class="r ${x.left<0?'minus':'plus'}" data-ac="left">${x.spent?money(x.left):'—'}</td>
            <td class="r ${x.left<0?'minus':'plus'}" data-ac="rate">${x.spent&&x.amt?x.rate.toFixed(0)+'%':'—'}</td>
            <td data-ac="bar">${x.amt>0?`<span class="abar ${x.spent>x.amt?'over':''}"><i style="width:${used}%"></i></span>`:''}</td>
            <td class="r" data-ac="n">${x.n||'—'}</td></tr>
            ${op?`<tr><td colspan="7" style="padding:0;background:var(--surface2)">${spList(p,x.name)}</td></tr>`:''}`;
        }).join('')}</tbody>
        <tfoot><tr class="sum"><td class="l">합계</td><td class="r">${won(c.total)}</td><td class="r" id="an-tspent">${won(c.spent)}</td>
          <td class="r ${c.margin<0?'minus':'plus'}" id="an-tmargin">${money(c.margin)}</td>
          <td class="r ${c.margin<0?'minus':'plus'}" id="an-trate">${c.total?c.rate.toFixed(0)+'%':'—'}</td>
          <td></td><td class="r" id="an-tn">${(p.spend||[]).length}</td></tr></tfoot></table></div>`
      :`<div class="empty"><p>먼저 <b>견적</b> 화면의 <b>견적 만들기</b>에서 공정별 금액을 넣어주세요.</p>
        <div class="row" style="justify-content:center;margin-top:12px"><button class="btn pri" data-act="goQuote">견적 만들러 가기</button></div></div>`}
      <p class="hint-line">적어 둔 <b>나간 돈</b>은 공정을 눌러 펼친 뒤 날짜 · 공정 · 업체 · 금액 · 메모를 <b>바로 고칠 수 있습니다</b>.
        공정 금액은 <b>본 견적</b>에 적은 그대로이고, <b>추가공사</b>는 차수·항목을 나누지 않고 <b>한 줄로 묶었습니다</b>.
        <b>공과잡비</b>는 단수조정까지 더해 한 항목으로 잡았고, 거기에도 나간 돈을 적을 수 있습니다.
        부가세는 기본으로 뺍니다 — 나라에 내는 돈이라 마진이 아니기 때문입니다.</p>
    </section>
  </div>`;
}
function spForm(p,rows){
  const d=ANAL_DRAFT;
  const opts=[...new Set([...rows.map(r=>r.name),'기타'])];
  return `<div class="spform">
    <div class="spgrid">
      <label class="fl">공정<select class="f" data-bind="sp:proc">${opts.map(o=>`<option ${d.proc===o?'selected':''}>${esc(o)}</option>`).join('')}</select></label>
      <label class="fl">업체 · 내용<input class="f" data-bind="sp:who" value="${esc(d.who)}" placeholder="예: 대한철거 / 폐기물 처리"></label>
      <label class="fl">결제일<input class="f" type="date" data-bind="sp:date" value="${esc(d.date||today())}"></label>
      <label class="fl">금액(원)<input class="f" data-bind="sp:amt" value="${esc(d.amt)}" inputmode="numeric" style="text-align:right" placeholder="0"></label>
      <label class="fl full">메모<input class="f" data-bind="sp:memo" value="${esc(d.memo)}" placeholder="예: 세금계산서 발행 / 현금 결제 / 추가 폐기물 1톤"></label>
      <div class="full row">
        <button class="btn sm" data-act="spSaveShot">📷 저장하고 사진 넣기</button>
        <span class="muted small">🔒 견적서 · 영수증을 찍어 붙일 수 있습니다 — 여기 사진은 고객·작업자에게 안 보입니다</span>
        <span class="spacer"></span>
        <button class="btn pri sm" data-act="spSave">저장</button>
        <button class="btn sm" data-act="spAdd">닫기</button>
      </div>
    </div></div>`;
}
function spList(p,proc){
  const items=(p.spend||[]).filter(s=>s.proc===proc).sort((a,b)=>String(a.date||'').localeCompare(String(b.date||'')));
  if(!items.length) return '<p class="muted small" style="margin:0;padding:11px">아직 나간 돈이 없습니다.</p>';
  const opts=[...new Set([...analRows(p).map(r=>r.name),'기타',proc])];
  return `<ul class="spend">${items.map(s=>{
    const sh=spShots(p,s.id);
    return `<li>
      <input class="f ed d" type="date" data-bind="spend:${esc(s.id)}:date" data-act-change="spEdit" value="${esc(s.date||'')}" title="결제일">
      <select class="f ed g" data-act-change="spMove" data-id="${esc(s.id)}" title="다른 공정으로 옮깁니다">${opts.map(o=>`<option ${o===proc?'selected':''}>${esc(o)}</option>`).join('')}</select>
      <input class="f ed w" data-bind="spend:${esc(s.id)}:who" value="${esc(s.who||'')}" placeholder="업체 · 내용" title="업체 · 내용">
      <span class="shots">${sh.map((f,i)=>isImg(f)
        ? `<a class="shot" href="${esc(f.url)}" target="_blank" rel="noopener"><img src="${esc(f.url)}" alt="${esc(f.name)}" loading="lazy"></a>`
        : `<a class="shot" href="${esc(f.url)}" target="_blank" rel="noopener">파일</a>`).join('')}
        <button class="btn ghost sm" data-act="spShot" data-id="${esc(s.id)}" title="사진 · 영수증 붙이기">📷</button></span>
      <input class="f ed a won" data-bind="spend:${esc(s.id)}:amt" data-money="1" data-act-change="spEdit" value="${won(num(s.amt))}" inputmode="numeric" title="금액(원)"><span class="u">원</span>
      <button class="btn ghost sm danger" data-act="spDel" data-id="${esc(s.id)}" title="이 줄 지우기">✕</button>
      <input class="f sm m" data-bind="spend:${esc(s.id)}:memo" value="${esc(s.memo||'')}" placeholder="메모">
    </li>`; }).join('')}</ul>`;
}
function spSaveDraft(){
  const p=curProj(); if(!p) return '';
  const d=ANAL_DRAFT, amt=num(d.amt);
  if(!amt){ toast('금액을 넣어주세요'); return ''; }
  const rec={id:uid(),proc:d.proc||'기타',date:d.date||today(),who:d.who||'',amt,memo:d.memo||''};
  p.spend=p.spend||[]; p.spend.push(rec); saveProj(p);
  ANAL_OPEN=rec.proc; ANAL_ADD=false;
  ANAL_DRAFT={proc:rec.proc,date:rec.date,who:'',amt:'',memo:''};
  render();
  return rec.id;
}
/* 엑셀로 내보내기 */
async function exportAnalXlsx(){
  const p=curProj(); if(!p) return;
  try{
    toast('엑셀을 만드는 중입니다…');
    if(!window.ExcelJS) await loadScript('https://cdn.jsdelivr.net/npm/exceljs@4.4.0/dist/exceljs.min.js');
    const c=analCalc(p), wb=new ExcelJS.Workbook();
    const ws=wb.addWorksheet('원가분석');
    ws.columns=[{width:22},{width:16},{width:16},{width:16},{width:11},{width:30}];
    const head=(t)=>{ const r=ws.addRow([t]); r.font={bold:true,size:13}; return r; };
    head(siteAddr(p)+' 원가분석');
    ws.addRow(['만든 날짜', krDate(today())]);
    ws.addRow([]);
    ws.addRow(['계약금액(분석 기준)',c.total]).font={bold:true};
    ws.addRow(['지금까지 나간 돈',c.spent]);
    ws.addRow(['남은 돈(마진)',c.margin]).font={bold:true};
    ws.addRow(['마진율',(c.rate/100)]);
    ws.getCell('B4').numFmt='#,##0'; ws.getCell('B5').numFmt='#,##0'; ws.getCell('B6').numFmt='#,##0'; ws.getCell('B7').numFmt='0.0%';
    ws.addRow([]);
    head('공정별 원가');
    const h1=ws.addRow(['공정','견적 금액','나간 돈','남은 돈','마진율','건수']);
    h1.font={bold:true}; h1.eachCell(cl=>{ cl.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FFEFF2EF'}}; });
    c.list.forEach(x=>{
      const r=ws.addRow([x.name+(x.own?' (따로)':''),x.amt,x.spent,x.left,x.amt?x.rate/100:null,x.n]);
      r.getCell(2).numFmt='#,##0'; r.getCell(3).numFmt='#,##0'; r.getCell(4).numFmt='#,##0'; r.getCell(5).numFmt='0%';
      if(x.left<0) r.font={color:{argb:'FFA23B2C'}};
    });
    const t1=ws.addRow(['합계',c.total,c.spent,c.margin,c.total?c.margin/c.total:null,(p.spend||[]).length]);
    t1.font={bold:true}; [2,3,4].forEach(i=>t1.getCell(i).numFmt='#,##0'); t1.getCell(5).numFmt='0%';
    ws.addRow([]);
    head('나간 돈 내역');
    const h2=ws.addRow(['결제일','공정','업체 · 내용','금액','사진','메모']);
    h2.font={bold:true}; h2.eachCell(cl=>{ cl.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FFEFF2EF'}}; });
    (p.spend||[]).slice().sort((a,b)=>String(a.date||'').localeCompare(String(b.date||''))).forEach(s=>{
      const r=ws.addRow([s.date||'',s.proc||'',s.who||'',num(s.amt),spShots(p,s.id).length+'장',s.memo||'']);
      r.getCell(4).numFmt='#,##0';
    });
    ws.addRow([]);
    head('입금내역');
    const k=payCalc(p);
    const h3=ws.addRow(['날짜','구분','금액','메모']); h3.font={bold:true};
    h3.eachCell(cl=>{ cl.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FFEFF2EF'}}; });
    (p.pays||[]).slice().sort((a,b)=>String(a.d||'').localeCompare(String(b.d||''))).forEach(x=>{
      const r=ws.addRow([x.d||'',x.k||'',num(x.amt),x.memo||'']); r.getCell(3).numFmt='#,##0';
    });
    const t3=ws.addRow(['받은 돈 합계','',k.got,'']); t3.font={bold:true}; t3.getCell(3).numFmt='#,##0';
    const t4=ws.addRow(['남은 미수금','',k.left,'']); t4.font={bold:true}; t4.getCell(3).numFmt='#,##0';
    const buf=await wb.xlsx.writeBuffer();
    const blob=new Blob([buf],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
    const a=document.createElement('a');
    a.href=URL.createObjectURL(blob);
    a.download='원가분석_'+(siteName(p).replace(/[\\/:*?"<>|]/g,'')||'현장')+'_'+today()+'.xlsx';
    document.body.appendChild(a); a.click();
    setTimeout(()=>{ URL.revokeObjectURL(a.href); a.remove(); },1500);
    toast('엑셀 파일을 내려받았습니다');
  }catch(e){ toast('엑셀을 만들지 못했습니다: '+(e.message||e)); }
}


/* ===== 견적서 파일을 읽어서 공정별 금액 채우기 ===== */
let QREAD=null;                 // {busy,msg,rows:[{on,name,amt}],gwa,dansu,vat,src}
const QR_SKIP=/합\s*계|총\s*계|총\s*액|공급가|견적서|현장|고객|연락처|일자|주소|사업자|담당|페이지|계좌|단\s*위|수\s*량|단\s*가|금\s*액|비\s*고|공사명|내\s*용/;
const qrNum=s=>{ const m=String(s).replace(/\s/g,'').match(/-?[\d,]+/g); return m?m.map(x=>num(x)):[]; };
function qrClean(name){
  return String(name||'').replace(/^[\d\s.\-)]+/,'').replace(/소\s*계/g,'').replace(/[|:·\-]+$/,'').replace(/\s+/g,' ').trim();
}
/* 한 줄(글자)에서 공정 이름과 금액 뽑기 */
function qFromText(txt){
  const rows=[], out={rows,gwa:null,dansu:null,vat:null};
  String(txt).split(/\r?\n/).forEach(raw=>{
    const line=raw.replace(/\s+/g,' ').trim();
    if(line.length<3) return;
    const flat=line.replace(/\s/g,'');
    const ns=qrNum(line).filter(n=>Math.abs(n)>=1);
    if(/공과잡비/.test(flat)){ const p=ns.find(n=>n>0&&n<=100); if(p!=null) out.gwa=p; return; }
    if(/^단\s*수|단수/.test(flat)){ const a=ns.map(Math.abs).filter(n=>n>=100).pop(); if(a!=null) out.dansu=a; return; }
    if(/부가세|부\s*가\s*세|VAT/i.test(flat)){ const p=ns.find(n=>n>0&&n<=100); if(p!=null) out.vat=p; return; }
    if(/기업이윤|이윤/.test(flat)){ const p=ns.find(n=>n>0&&n<=100); if(p!=null) out.rate=p; return; }
    if(!/소\s*계/.test(flat)) return;                       // 공정 소계 줄만 씁니다
    const amt=ns.filter(n=>n>=1000).pop();
    if(!amt) return;
    const name=qrClean(line.split(/소\s*계/)[0]);
    if(!name||QR_SKIP.test(name.replace(/\s/g,''))) return;
    rows.push({on:true,name,amt});
  });
  return out;
}
/* 엑셀은 칸이 나뉘어 있어 더 정확히 읽습니다 */
function qFromCells(lines){
  const rows=[], out={rows,gwa:null,dansu:null,vat:null};
  lines.forEach(cells=>{
    const txt=cells.join(' ').replace(/\s+/g,' ').trim();
    const flat=txt.replace(/\s/g,'');
    const nums=cells.map(c=>({t:String(c),n:qrNum(c)}));
    const lastNum=()=>{ for(let i=cells.length-1;i>=0;i--){ const v=String(cells[i]).replace(/[,\s]/g,''); if(/^-?\d+(\.\d+)?$/.test(v)) return num(v); } return null; };
    if(/공과잡비/.test(flat)){ const p=cells.map(c=>num(c)).find(n=>n>0&&n<=100); if(p!=null) out.gwa=p; return; }
    if(/^단수|단수$/.test(flat)||/^단\s*수/.test(txt)){ const a=lastNum(); if(a!=null) out.dansu=Math.abs(a); return; }
    if(/부가세/.test(flat)){ const p=cells.map(c=>num(c)).find(n=>n>0&&n<=100); if(p!=null) out.vat=p; return; }
    if(/기업이윤|이윤/.test(flat)){ const p=cells.map(c=>num(c)).find(n=>n>0&&n<=100); if(p!=null) out.rate=p; return; }
    if(!/소\s*계/.test(flat)) return;
    const amt=lastNum();
    if(!amt||Math.abs(amt)<1000) return;
    /* 소계 칸 앞쪽에서 공정 이름을 찾습니다 */
    let name='';
    for(const c of cells){
      const t=String(c).trim();
      if(!t||/^-?[\d,.\s]+$/.test(t)||/소\s*계/.test(t.replace(/\s/g,''))) continue;
      name=qrClean(t); if(name) break;
    }
    if(!name||QR_SKIP.test(name.replace(/\s/g,''))) return;
    rows.push({on:true,name,amt});
  });
  return out;
}
async function qXlsxCells(file){
  if(!window.ExcelJS) await loadScript('https://cdn.jsdelivr.net/npm/exceljs@4.4.0/dist/exceljs.min.js');
  const wb=new ExcelJS.Workbook(); await wb.xlsx.load(await file.arrayBuffer());
  const lines=[];
  wb.worksheets.forEach(ws=>ws.eachRow({includeEmpty:false},row=>{
    const cells=[]; row.eachCell({includeEmpty:true},c=>cells.push(c.text??''));
    if(cells.some(x=>String(x).trim())) lines.push(cells);
  }));
  return lines;
}
async function qPdfText(file){
  if(!window.pdfjsLib) await loadScript('https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.min.js');
  pdfjsLib.GlobalWorkerOptions.workerSrc='https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js';
  const doc=await pdfjsLib.getDocument({data:await file.arrayBuffer()}).promise;
  let out='';
  for(let i=1;i<=doc.numPages;i++){
    const pg=await doc.getPage(i), tc=await pg.getTextContent();
    const rows={};
    tc.items.forEach(it=>{ const y=Math.round(it.transform[5]); (rows[y]=rows[y]||[]).push(it.str); });
    Object.keys(rows).sort((a,b)=>b-a).forEach(y=>{ out+=rows[y].join(' ')+'\n'; });
  }
  return out;
}
/* 작은 글씨를 읽으려면 사진을 키우고 흑백·대비를 올려야 합니다 */
async function sharpenForOcr(file){
  try{
    const url=URL.createObjectURL(file);
    const img=new Image(); img.src=url; await img.decode();
    const long=Math.max(img.naturalWidth,img.naturalHeight);
    const scale=Math.max(1,Math.min(4,3000/long));
    const c=document.createElement('canvas');
    c.width=Math.round(img.naturalWidth*scale); c.height=Math.round(img.naturalHeight*scale);
    const x=c.getContext('2d');
    x.imageSmoothingEnabled=true; x.imageSmoothingQuality='high';
    x.drawImage(img,0,0,c.width,c.height);
    URL.revokeObjectURL(url);
    const d=x.getImageData(0,0,c.width,c.height), p=d.data;
    for(let i=0;i<p.length;i+=4){
      let g=p[i]*0.299+p[i+1]*0.587+p[i+2]*0.114;
      g=(g-128)*1.6+128;
      p[i]=p[i+1]=p[i+2]= g<0?0:g>255?255:g;
    }
    x.putImageData(d,0,0);
    const blob=await new Promise(r=>c.toBlob(r,'image/png'));
    return blob ? new File([blob],'sharp.png',{type:'image/png'}) : file;
  }catch(e){ return file; }
}
async function qReadFile(file,label){
  QREAD={busy:true,msg:'파일을 여는 중입니다…',rows:[],src:label||file.name};
  render();
  try{
    let res;
    const nm=file.name||'', ty=file.type||'';
    if(/\.(xlsx|xlsm)$/i.test(nm)){
      QREAD.msg='엑셀을 읽는 중입니다…'; qrMsg();
      res=qFromCells(await qXlsxCells(file));
    }else if(/pdf/i.test(ty)||/\.pdf$/i.test(nm)){
      QREAD.msg='PDF 글자를 읽는 중입니다…'; qrMsg();
      res=qFromText(await qPdfText(file));
      if(!res.rows.length) throw new Error('글자가 들어있지 않은 PDF 같습니다. 화면을 사진으로 찍어 올려주세요.');
    }else{
      QREAD.msg='사진을 또렷하게 만드는 중입니다…'; qrMsg();
      const sharp=await sharpenForOcr(file);
      QREAD.msg='사진에서 글자를 읽는 중입니다… 처음엔 조금 걸립니다'; qrMsg();
      const txt=await ocrText(sharp,p=>{ QREAD.msg='글자 읽는 중 '+Math.round(p*100)+'%'; qrMsg(); });
      res=qFromText(txt);
    }
    const wasImg = !/.(xlsx|xlsm)$/i.test(nm) && !/pdf/i.test(ty) && !/.pdf$/i.test(nm);
    QREAD={busy:false,msg:'',src:QREAD.src,photo:wasImg,rows:res.rows,gwa:res.gwa,dansu:res.dansu,vat:res.vat,rate:res.rate};
    if(!res.rows.length) QREAD.err = wasImg
      ? '사진에서는 글자를 또렷하게 읽지 못했습니다. 같은 견적서를 엑셀 파일(.xlsx)로 올리시면 한 자도 안 틀리고 읽습니다.'
      : '공정 소계 줄을 찾지 못했습니다. 금액을 직접 넣거나 「한 번에 채우기」를 써주세요.';
    render();
  }catch(e){
    QREAD={busy:false,msg:'',rows:[],err:(e.message||String(e)),src:QREAD.src};
    render();
  }
}
function qrRecalc(){
  if(!QREAD) return;
  const on=(QREAD.rows||[]).filter(r=>r.on);
  const sum=on.reduce((a,r)=>a+num(r.amt),0);
  const c=document.getElementById('qrCnt'); if(c) c.textContent='고른 '+on.length+'개 합계';
  const t=document.getElementById('qrSum'); if(t) t.textContent=won(sum)+'원';
}
function qrMsg(){ const el=document.getElementById('qrMsg'); if(el) el.textContent=QREAD?.msg||''; }
async function qReadUrl(url,label){
  try{
    QREAD={busy:true,msg:'파일을 받아오는 중입니다…',rows:[],src:label}; render();
    const r=await fetch(url); if(!r.ok) throw new Error('파일을 받지 못했습니다 ('+r.status+')');
    const b=await r.blob();
    await qReadFile(new File([b],label||'file',{type:b.type}),label);
  }catch(e){ QREAD={busy:false,msg:'',rows:[],err:(e.message||String(e)),src:label}; render(); }
}
/* 읽은 결과 확인 칸 */
function qReadBox(p){
  if(!QREAD) return '';
  if(QREAD.busy) return `<div class="modal"><div class="modal-b" style="width:min(460px,94vw)">
    <b>${esc(QREAD.src||'')}</b>
    <p class="muted small" id="qrMsg" style="margin:10px 0 0">${esc(QREAD.msg)}</p>
    <div class="row" style="margin-top:14px;justify-content:flex-end"><button class="btn sm" data-act="qReadX">그만두기</button></div>
  </div></div>`;
  const n=QREAD.rows.filter(r=>r.on).length;
  const sum=QREAD.rows.filter(r=>r.on).reduce((a,r)=>a+num(r.amt),0);
  return `<div class="modal"><div class="modal-b" style="width:min(640px,96vw);max-height:88vh;display:flex;flex-direction:column;gap:10px">
    <div class="row"><b style="flex:1">읽은 내용을 확인해주세요</b><span class="muted small">${esc(QREAD.src||'')}</span></div>
    ${QREAD.err?`<p class="status">${esc(QREAD.err)}</p>`:''}
    ${QREAD.photo&&QREAD.rows.length?'<p class="status warn-box"><b>사진에서 읽은 숫자는 자주 틀립니다.</b> 금액을 한 줄씩 꼭 확인하고 고쳐주세요. 엑셀 파일로 올리시면 한 자도 안 틀립니다.</p>':''}
    ${QREAD.rows.length?`<div style="overflow:auto;flex:1;min-height:0">
      <table class="qtbl"><thead><tr><th style="width:30px"></th><th>공정</th><th class="r" style="width:140px">금액(원)</th></tr></thead>
      <tbody>${QREAD.rows.map((r,i)=>`<tr>
        <td style="text-align:center"><input type="checkbox" data-bind="qr:${i}:on" ${r.on?'checked':''}></td>
        <td><input value="${esc(r.name)}" data-bind="qr:${i}:name"></td>
        <td><input class="won" value="${won(num(r.amt))}" data-bind="qr:${i}:amt" data-money="1" inputmode="numeric"></td>
      </tr>`).join('')}</tbody></table></div>
      <div class="row small" style="background:var(--surface2);border-radius:9px;padding:9px 11px">
        <b id="qrCnt">고른 ${n}개 합계</b><span class="spacer"></span><b id="qrSum" style="font-variant-numeric:tabular-nums">${won(sum)}원</b></div>
      <div class="row small" style="gap:10px;flex-wrap:wrap">
        <label class="row" style="gap:5px">공과잡비 %<input class="f sm" style="width:70px;text-align:right" value="${QREAD.gwa??''}" data-bind="qr:-:gwa" placeholder="없음"></label>
        <label class="row" style="gap:5px">기업이윤 %<input class="f sm" style="width:70px;text-align:right" value="${QREAD.rate??''}" data-bind="qr:-:rate" placeholder="없음"></label>
        <label class="row" style="gap:5px">단수 빼기<input class="f sm" style="width:90px;text-align:right" value="${QREAD.dansu??''}" data-bind="qr:-:dansu" placeholder="없음"></label>
        <label class="row" style="gap:5px">부가세 %<input class="f sm" style="width:70px;text-align:right" value="${QREAD.vat??''}" data-bind="qr:-:vat" placeholder="없음"></label>
      </div>`:''}
    <div class="row" style="justify-content:flex-end">
      <button class="btn sm" data-act="qReadX">취소</button>
      ${QREAD.rows.length?`<button class="btn pri sm" data-act="qReadOk">이대로 채우기</button>`:''}
    </div>
  </div></div>`;
}
/* 어느 파일을 읽을지 고르기 */
let QPICK=false, QPICK_ID='';
function qPickBox(p){
  if(!QPICK) return '';
  const ok=f=>/\.(xlsx|xlsm|csv)$/i.test(f.name||'')||/pdf/i.test(f.type||'')||/\.pdf$/i.test(f.name||'')||isImg(f)||!/\.[A-Za-z0-9]{1,5}$/.test(f.name||'');
  const all=[...(p.excel||[]).filter(ok), ...(p.files||[]).filter(ok)];
  const xl=all.filter(f=>/\.(xlsx|xlsm|csv)$/i.test(f.name||''));
  const et=all.filter(f=>!xl.includes(f));
  if(!QPICK_ID || !all.some(f=>f.id===QPICK_ID)) QPICK_ID=(xl[0]||et[0]||{}).id||'';
  const opt=f=>`<option value="${esc(f.id)}" ${QPICK_ID===f.id?'selected':''}>${esc(f.name)}</option>`;
  return `<div class="modal"><div class="modal-b" style="width:min(520px,94vw)">
    <b>어느 견적서를 읽을까요?</b>
    ${all.length?`<select class="f" data-act-change="qPickSel" style="margin-top:11px">
        ${xl.length?`<optgroup label="엑셀 — 한 자도 안 틀립니다">${xl.map(opt).join('')}</optgroup>`:''}
        ${et.length?`<optgroup label="PDF · 사진 — 숫자가 틀릴 수 있습니다">${et.map(opt).join('')}</optgroup>`:''}
      </select>
      <p class="muted small" style="margin:8px 0 0">올린 파일은 그대로 보관됩니다. 읽어도 원본은 바뀌지 않습니다.</p>`
      :'<p class="muted small" style="margin:10px 0 0">이 현장에 올려 둔 파일이 없습니다. 아래에서 고르시면 읽고 나서 여기에 보관해 둡니다.</p>'}
    <div class="row" style="margin-top:13px">
      ${all.length?`<button class="btn pri sm" data-act="qReadPick">이 파일 읽기</button>`:''}
      <button class="btn sm" data-act="qReadDevice">기기에서 고르기</button>
      <span class="spacer"></span>
      <button class="btn sm" data-act="qPickX">닫기</button></div>
  </div></div>`;
}

/* ── 계약서 ───────────────────────────────────────────────
   첨부해 주신 한글 계약서 양식을 그대로 옮긴 것입니다.
   빈칸만 현장·견적 내용으로 채워집니다. */
let DOC_MODE = 'quote';
let SUM_OPEN = ls.get('sumOpen') !== '0';   // 견적 화면 오른쪽 합계를 펼쳐 둘지                 // quote = 견적서, contract = 계약서
const PAYKEYS = [
  {k:'deposit',  label:'계약금',     pct:10},
  {k:'mid1',     label:'중도금 1차', pct:40},
  {k:'mid2',     label:'중도금 2차', pct:40},
  {k:'mid3',     label:'중도금 3차', pct:0},
  {k:'balance',  label:'잔금',       pct:10},
];
/* 공사대금을 계약금 10% · 중도금 40%+40% · 잔금 10%로 나눕니다.
   앞 금액은 만 원 단위로 맞추고, 잔금이 나머지를 받아 합이 딱 맞습니다. */
function splitPay(total){
  const t=Math.max(0,Math.round(num(total))), out={};
  let used=0;
  PAYKEYS.forEach(({k,pct})=>{ if(k==='balance') return;
    const v=pct?Math.round(t*pct/100/10000)*10000:0; out[k]=v; used+=v; });
  out.balance=Math.max(0,t-used);
  return out;
}
function ctData(e){
  const co=S.company||{}, p=S.projects.get(e.pid)||{}, c=calcEst(e);
  const x=e.contract||{};
  /* 견적 만들기에서 만든 금액이 있으면 그걸 먼저 씁니다 */
  const qt=(p.quote?contractCalc(p).total:0), base = qt>0 ? qt : c.total;
  const total = x.amount===''||x.amount===undefined ? base : num(x.amount);
  const auto = splitPay(total);
  const pay={}; PAYKEYS.forEach(({k})=>{
    const a=x.pay?.[k]?.amount;
    pay[k]={amount: (a===''||a===undefined) ? auto[k] : num(a), date:x.pay?.[k]?.date??''};
  });
  return {
    site:   x.site   ?? (p.quote?.addr || p.address || e.client.address||''),
    start:  x.start  ?? (p.startedAt||''),
    end:    x.end    ?? (p.endedAt||''),
    amount: x.amount===''||x.amount===undefined ? base : num(x.amount),
    vat:    x.vat    ?? '부가세 VAT 포함',
    pay,
    bankName:   x.bankName   ?? (co.bankName||''),
    bankNo:     x.bankNo     ?? (co.bankNo||''),
    bankHolder: x.bankHolder ?? (co.bankHolder||''),
    signDate:   x.signDate   ?? (e.date||today()),
    clBiz:   x.clBiz   ?? '',
    clPhone: x.clPhone ?? (p.quote?.phone || p.phone || e.client.phone||''),
    clName:  x.clName  ?? (p.quote?.client || p.client || e.client.name||''),
    coBiz:   x.coBiz   ?? (co.name||''),
    coAddr:  x.coAddr  ?? (co.address||''),
    coPhone: x.coPhone ?? (co.phone||''),
    coName:  x.coName  ?? [co.name,co.ceo].filter(Boolean).join(' '),
    coStaff: x.coStaff ?? (e.supplier||''),
  };
}
/* 2025-03-14 → 25년 03월 14일 */
function ymdKo(s){
  const m=String(s||'').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? `${m[1].slice(2)}년 ${m[2]}월 ${m[3]}일` : '';
}
function ymdKoFull(s){
  const m=String(s||'').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? `${m[1]}년      ${m[2]}월      ${m[3]}일` : '';
}
function blank(t,w){ return t ? esc(t) : `<span class="blank">${'　'.repeat(w||6)}</span>`; }
function ctAmountCell(v,date){
  const n=num(v);
  return `<div class="amt">
    <span class="w">금 ${n?esc(krWords(n)):'　　　　　'} 원정</span>
    <span class="f">(￦ ${n?won(n):'　　　　　'} )</span>
    ${date!==undefined?`<span>지급일( ${ymdKo(date)||'　　　　　'} )</span>`:''}
  </div>`;
}
function contractHTML(e){
  const d=ctData(e), co=S.company||{};
  return `<article id="doc" class="ct">
    <h1>인테리어 공사 계약서</h1>
    <div class="ct-sub">공사 주요 내용</div>
    <table>
      <tr><td class="n">1</td><td class="k">시공장소</td><td>${blank(d.site,20)}</td></tr>
      <tr><td class="n">2</td><td class="k">공사기간</td><td>
        <div class="amt"><span class="w">(착공예정일)　${ymdKo(d.start)||'　　년　　월　　일'}</span>
        <span class="w">(준공예정일)　${ymdKo(d.end)||'　　년　　월　　일'}</span></div></td></tr>
      <tr><td class="n">3</td><td class="k">공사대금</td><td>
        <div class="amt"><span class="w">금 ${d.amount?esc(krWords(d.amount)):'　　　　　'} 원정</span>
        <span class="f">(￦ ${d.amount?won(d.amount):'　　　　　'} )</span>
        <span>${esc(d.vat)}</span></div></td></tr>
      <tr><td class="n">4</td><td class="k">대금지급방법<span class="sm">(공란없이 기재)</span></td>
        <td class="pay-cell"><table class="pay">
          <tr><td class="ph" colspan="2">구 분</td><td class="ph">내용</td></tr>
          <tr><td class="pk" colspan="2">계약금</td><td>${ctAmountCell(d.pay.deposit.amount,d.pay.deposit.date)}</td></tr>
          <tr><td class="pk" rowspan="3">중<br>도<br>금</td><td class="pk2">1차</td><td>${ctAmountCell(d.pay.mid1.amount,d.pay.mid1.date)}</td></tr>
          <tr><td class="pk2">2차</td><td>${ctAmountCell(d.pay.mid2.amount,d.pay.mid2.date)}</td></tr>
          <tr><td class="pk2">3차</td><td>${ctAmountCell(d.pay.mid3.amount,d.pay.mid3.date)}</td></tr>
          <tr><td class="pk" colspan="2">잔금</td><td>${ctAmountCell(d.pay.balance.amount,d.pay.balance.date)}</td></tr>
          <tr><td class="pk" colspan="2">입금처</td><td>은행 : ${blank(d.bankName,5)}　　계좌번호 : ${blank(d.bankNo,9)}　　예금주 : ${blank(d.bankHolder,5)}</td></tr>
        </table></td></tr>
      <tr><td class="n">5</td><td class="k">하자보수 (A/S)</td><td class="terms">
        <p>*A/S기간은 준공후 1년으로 하되 “계약고객”의 실수에 의한 것은 실비 처리 한다.</p>
        <p>(소모성품목)은 A/S기간에서 제외된다.</p></td></tr>
      <tr><td class="n">6</td><td class="k">특약사항<span class="sm">(계약약관)</span></td><td class="terms">
        <p class="lead">계약고객(이하 “갑”이라칭함) 은 인테리어시 공사(이하“을”이라칭함)와 표시된 인테리어시공사를 통해 공급되는 모든 인테리어 상품류(이하“상품”이라 칭함)를 매매함에 있어 다음과 같이 계약을 체결한다.</p>
        <p>*인테리어,건축 모든공사는 설계도면도 및 상호 협의 된 사항대로 시공하여야 한다.</p>
        <p>*공사 진행 중 “갑”은 임의로 설계내용을 변경할 수 없으며, 변경을 원할 시는 “을”과의 협의에 의한다.</p>
        <p>*“갑”의 요구에 의한 추가공사에 따른 비용에 관한 책임은 “갑”에게 있다.</p>
        <p>*대금 결제의 지연으로 인한 공사중단 및 어떠한 문제에도 “갑”은 “을”에게 책임을 물을 수 없다.</p>
        <p>*현장 상황에 따라 발생하는 공과잡비에 대해 “을”이 “갑”에게 통보할 경우 “갑”에게 청구 할 수 있다.</p>
        <p>*본계약서 이외의 별도의 이면 내용은 인정하지 않는다.</p>
        <p>*계약내역 중 품목 내역을 기재하지 못할 경우 첨부된 견적서로 품목 내역을 대신한다.</p>
        <p>*전면 계약서의 변경 또는 수정은 “갑”과 “을”의 상호 협의하에 할 수 있다.</p>
        <p>*본계약에 포함되어 지지 않는 사항 및 계약에 관한 이의가 있을 경우 상호 간의 협의를 통해 결정토록한다.</p>
        <p>*계약체결후 “갑”이 “을”의 책임없는 사유로 인하여 계약을 해지하는 경우, “을”은 “갑”에게 계약금 반환의무를 지지 않는다.</p>
        <p>*“을”이 사전에 “갑”과 협의 없이 공사 일정에 맞춰 공사를 진행하지 않고 고의적으로 지연, 중지하는 경우 “갑”은 계약해지를 할 수 있다.</p></td></tr>
    </table>
    <p class="ct-close">“갑”과 “을”은 신의성실에 입각하여 상기 계약을 성실히 이행하며, 본계약을 증명하기 위해 계약서 2부를 작성, “갑”과 “을”이 각 1부씩을 보관한다.</p>
    <div class="ct-date">${ymdKoFull(d.signDate)||'　　　　년　　　　월　　　　일'}</div>
    <table class="sign">
      <tr><td class="sk" rowspan="3">고객<br>(발주자)</td><td class="sp">상　　호</td><td colspan="3">${blank(d.clBiz,10)}</td></tr>
      <tr><td class="sp">연  락  처</td><td colspan="3">${blank(d.clPhone,10)}</td></tr>
      <tr><td class="sp">고객명<br>(대표자명)</td><td colspan="3">${blank(d.clName,8)}　　　　(인) 또는 서명</td></tr>
      <tr><td class="sk" rowspan="4">시공자<br>(수급인)</td><td class="sp">상　　호</td><td colspan="3">${blank(d.coBiz,10)}</td></tr>
      <tr><td class="sp">주　　소</td><td colspan="3">${blank(d.coAddr,16)}</td></tr>
      <tr><td class="sp">연  락  처</td><td colspan="3">${blank(d.coPhone,10)}</td></tr>
      <tr><td class="sp">대 표 자 명</td><td>${blank(d.coName,8)}　　<span class="ins">(인)${co.stamp?`<img src="${esc(co.stamp)}" alt="도장" class="stamp-in">`:''}</span></td>
        <td class="sp">담당실장</td><td>${blank(d.coStaff,8)}　　(서명)</td></tr>
    </table>
  </article>`;
}
/* 계약서 인쇄 자리 — A4에서 사면 1cm 여백을 뺀 크기 (96dpi 기준 픽셀) */
const A4W = 718;              // A4 210mm − 여백 20mm
const A4H = 1020;             // A4 297mm − 여백 20mm에서 넉넉히 더 뺀 높이
const CT_FS_MAX = 12;
let CT_FS = CT_FS_MAX;
/* 계약서를 인쇄할 때만 종이 여백을 사면 1cm로 바꿉니다 */
function setPageMargin(ct){
  let st=document.getElementById('ctPage');
  if(!ct){ st?.remove(); return; }
  if(!st){ st=document.createElement('style'); st.id='ctPage'; document.head.appendChild(st); }
  st.textContent='@media print{@page{size:A4;margin:10mm}}';
}
/* 계약서가 A4 한 장에 들어가는 글자 크기를 찾습니다.
   배율(zoom)은 인쇄할 때 쪽 나눔에 반영되지 않아서 글자 크기를 직접 줄입니다. */
function fitContract(html){
  const box=document.createElement('div');
  box.style.cssText='position:fixed;left:-10000px;top:0;width:'+A4W+'px;visibility:hidden;pointer-events:none';
  box.innerHTML=html;
  const el=box.querySelector('article');
  if(!el){ CT_FS=CT_FS_MAX; return CT_FS; }
  el.classList.add('ct-fit');
  document.body.appendChild(box);
  const heightAt=f=>{ el.style.fontSize=f+'px'; return el.scrollHeight; };
  let fs=CT_FS_MAX, h=heightAt(fs);
  if(h>A4H){
    fs=Math.max(7, Math.floor(CT_FS_MAX*A4H/h*20)/20);   // 0.05px 단위로 어림잡고
    while(fs>7 && heightAt(fs)>A4H) fs=Math.round((fs-0.1)*20)/20;   // 들어갈 때까지 줄입니다
    while(fs<CT_FS_MAX && heightAt(Math.round((fs+0.05)*20)/20)<=A4H) fs=Math.round((fs+0.05)*20)/20;  // 너무 줄었으면 조금 되돌립니다
    heightAt(fs);
  }
  box.remove();
  CT_FS=fs;
  document.documentElement.style.setProperty('--ct-fs', fs+'px');
  return fs;
}
function prepPrint(){
  const e=cur(); if(!e) return '';
  const ct = DOC_MODE==='contract';
  const html = ct ? contractHTML(e) : docHTML(e);
  setPageMargin(ct);
  if(ct) fitContract(html);
  else document.documentElement.style.removeProperty('--ct-fs');
  return html;
}
/* ===== 견적서를 PDF · JPG 파일로 저장합니다 ===== */
const PDF_PT_W=595.28, PDF_PT_H=841.89;      /* A4 (포인트) */
const DOC_PX_W=794;                          /* #doc 폭 = A4 가로 (96dpi) */
const PAGE_PX=Math.round(DOC_PX_W*PDF_PT_H/PDF_PT_W);   /* A4 세로 (픽셀) */

/* 화면 밖에 똑같이 그려 두고, 높이와 「끊어도 되는 자리」를 재 둡니다 */
function docMeasure(html){
  const host=document.createElement('div');
  host.style.cssText='position:fixed;left:-10000px;top:0;width:'+DOC_PX_W+'px;z-index:-1;pointer-events:none';
  host.innerHTML=html;
  document.body.appendChild(host);
  try{
    const doc=host.firstElementChild;
    doc.style.boxShadow='none'; doc.style.margin='0';
    const top=doc.getBoundingClientRect().top;
    const cuts=[...doc.querySelectorAll('tr,h2,p,table,.d-sign,.d-foot,.d-total,.d-parties')]
      .map(el=>Math.round(el.getBoundingClientRect().bottom-top)).filter(v=>v>0);
    return { h:Math.ceil(doc.getBoundingClientRect().height),
             cuts:[...new Set(cuts)].sort((a,b)=>a-b),
             xml:new XMLSerializer().serializeToString(doc) };
  } finally { host.remove(); }
}

/* styles.css 에 흩어져 있는 #doc 규칙을 모읍니다 (도장 크기가 여기 있습니다) */
function docExtraCSS(){
  let out='';
  for(const sh of document.styleSheets){
    if(sh.ownerNode?.id==='docCss') continue;            /* DOC_CSS 는 이미 넣었습니다 */
    let rules; try{ rules=sh.cssRules; }catch(e){ continue; }
    if(!rules) continue;
    for(const r of rules){
      const sel=r.selectorText||'';
      if(r.type===1 && sel.includes('#doc') && !/ct-fit|a4-sheet|#doc\.ct/.test(sel)) out+=r.cssText;
    }
  }
  return out;
}

/* 그 모습 그대로 그림으로 굽습니다 (글꼴·도장까지 안에 담습니다) */
async function docToCanvas(xml,h,scale){
  const svg='<svg xmlns="http://www.w3.org/2000/svg" width="'+DOC_PX_W+'" height="'+h+'">'
    +'<foreignObject x="0" y="0" width="'+DOC_PX_W+'" height="'+h+'">'
    +'<div xmlns="http://www.w3.org/1999/xhtml" style="width:'+DOC_PX_W+'px;background:#fff">'
    +'<style>/*<![CDATA[*/*{box-sizing:border-box}img{max-width:100%}'+DOC_CSS+docExtraCSS()+'#doc{box-shadow:none;margin:0}/*]]>*/</style>'
    +xml+'</div></foreignObject></svg>';
  /* data: 주소로 넣어야 크롬이 그림을 꺼내 쓰게 해 줍니다 (blob: 은 막힙니다) */
  const url='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg);
  {
    const img=await new Promise((res,rej)=>{ const im=new Image();
      im.onload=()=>res(im); im.onerror=()=>rej(new Error('그림으로 바꾸지 못했습니다')); im.src=url; });
    await (document.fonts?.ready||Promise.resolve());
    const cv=document.createElement('canvas');
    cv.width=Math.round(DOC_PX_W*scale); cv.height=Math.round(h*scale);
    const g=cv.getContext('2d');
    g.fillStyle='#fff'; g.fillRect(0,0,cv.width,cv.height);
    g.drawImage(img,0,0,cv.width,cv.height);
    return cv;
  }
}

/* A4 한 장씩 잘라 담습니다 — 표 줄 가운데가 잘리지 않게 끊을 자리를 고릅니다 */
async function docPages(master,m,scale){
  const GAP=46, BOT=40;                       /* 이어지는 쪽의 위·아래 여백 */
  const out=[]; let y=0, guard=0;
  while(y<m.h-1 && guard++<60){
    const first=!out.length;
    const mt=first?0:GAP;
    const avail=PAGE_PX-mt-BOT;
    let end=y+avail;
    if(end>=m.h) end=m.h;
    else {
      const c=m.cuts.filter(v=>v>y+60 && v<=end).pop();
      if(c) end=c;
    }
    const sh=end-y;
    const cv=document.createElement('canvas');
    cv.width=Math.round(DOC_PX_W*scale); cv.height=Math.round(PAGE_PX*scale);
    const g=cv.getContext('2d');
    g.fillStyle='#fff'; g.fillRect(0,0,cv.width,cv.height);
    g.drawImage(master, 0, Math.round(y*scale), cv.width, Math.round(sh*scale),
                        0, Math.round(mt*scale), cv.width, Math.round(sh*scale));
    const b=await new Promise(r=>cv.toBlob(r,'image/jpeg',0.9));
    if(!b) throw new Error('쪽을 만들지 못했습니다');
    out.push({jpg:new Uint8Array(await b.arrayBuffer()), px:cv.width, py:cv.height});
    y=end;
  }
  return out;
}

/* 그림 쪽들을 PDF 한 묶음으로 엮습니다 */
function buildPDF(pages){
  const enc=new TextEncoder(); const chunks=[]; let len=0;
  const put=u=>{ const b=(typeof u==='string')?enc.encode(u):u; chunks.push(b); len+=b.length; };
  const offs=[];
  const obj=(n,body)=>{ offs[n]=len; put(n+' 0 obj\n'+body+'\nendobj\n'); };
  const N=pages.length, last=2+N*3;
  put('%PDF-1.4\n%\u00E2\u00E3\u00CF\u00D3\n');
  obj(1,'<</Type/Catalog/Pages 2 0 R>>');
  obj(2,'<</Type/Pages/Count '+N+'/Kids['+pages.map((_,i)=>(3+i*3)+' 0 R').join(' ')+']>>');
  const box='[0 0 '+PDF_PT_W.toFixed(2)+' '+PDF_PT_H.toFixed(2)+']';
  const cs='q '+PDF_PT_W.toFixed(2)+' 0 0 '+PDF_PT_H.toFixed(2)+' 0 0 cm /Im0 Do Q';
  pages.forEach((pg,i)=>{
    const pid=3+i*3, cid=4+i*3, iid=5+i*3;
    obj(pid,'<</Type/Page/Parent 2 0 R/MediaBox'+box+'/Resources<</XObject<</Im0 '+iid+' 0 R>>>>/Contents '+cid+' 0 R>>');
    obj(cid,'<</Length '+cs.length+'>>\nstream\n'+cs+'\nendstream');
    offs[iid]=len;
    put(iid+' 0 obj\n<</Type/XObject/Subtype/Image/Width '+pg.px+'/Height '+pg.py
      +'/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length '+pg.jpg.length+'>>\nstream\n');
    put(pg.jpg);
    put('\nendstream\nendobj\n');
  });
  const xref=len;
  let x='xref\n0 '+(last+1)+'\n0000000000 65535 f \n';
  for(let n=1;n<=last;n++) x+=String(offs[n]).padStart(10,'0')+' 00000 n \n';
  put(x);
  put('trailer\n<</Size '+(last+1)+'/Root 1 0 R>>\nstartxref\n'+xref+'\n%%EOF');
  const outB=new Uint8Array(len); let o=0; for(const c of chunks){ outB.set(c,o); o+=c.length; }
  return new Blob([outB],{type:'application/pdf'});
}

/* PDF냐 JPG냐 — 고르는 창 */
function askSaveKind(label){
  return new Promise(res=>{
    const box=document.createElement('div'); box.className='modal';
    box.innerHTML='<div class="modal-b ask"><h3 style="margin:0">'+esc(label)+' 저장</h3>'
      +'<p class="muted small" style="margin:0 0 4px">어떤 파일로 저장할까요?</p>'
      +'<div class="row"><button class="btn pri" data-k="pdf">PDF로 저장</button>'
      +'<button class="btn" data-k="jpg">JPG 그림으로</button>'
      +'<span class="spacer"></span><button class="btn ghost" data-k="">취소</button></div></div>';
    const done=v=>{ box.remove(); removeEventListener('keydown',key); res(v); };
    const key=ev=>{ if(ev.key==='Escape') done(''); };
    box.addEventListener('click',ev=>{ if(ev.target===box) return done('');
      const b=ev.target.closest('[data-k]'); if(b) done(b.dataset.k); });
    document.body.appendChild(box); addEventListener('keydown',key);
  });
}

/* 지금 보고 있는 차수를 파일로 저장합니다 */
async function saveQuoteFile(p,q,kind){
  const add=(p.extraQuotes||[]).some(x=>x===q);
  const I=add?(p.quote||q):q;
  const label=add?(q.name||'추가공사'):'견적서';
  const nm=(label+'_'+(I.client||p.client||'고객')+'_'+(q.date||today())).replace(/[\\/:*?"<>|\s]+/g,'_');
  toast('파일을 만드는 중입니다…');
  try{
    const m=docMeasure(quoteDocHTML(p,q));
    let scale=2;
    while(scale>1 && DOC_PX_W*(m.h+PAGE_PX)*scale*scale>14e6) scale-=0.25;
    const master=await docToCanvas(m.xml,m.h,scale);
    if(kind==='jpg'){
      const b=await new Promise(r=>master.toBlob(r,'image/jpeg',0.92));
      if(!b) throw new Error('JPG를 만들지 못했습니다');
      await shareOrDownload(nm+'.jpg',b);
      toast('JPG로 저장했습니다'); return;
    }
    const pages=await docPages(master,m,scale);
    if(!pages.length) throw new Error('빈 견적서입니다');
    await shareOrDownload(nm+'.pdf',buildPDF(pages));
    toast('PDF로 저장했습니다 · '+pages.length+'쪽');
  }catch(e){
    console.warn(e);
    toast('파일을 만들지 못했습니다 · 인쇄 창에서 “PDF로 저장”을 골라 주세요');
  }
}

/* 인쇄하기 전에 나오는 모습 그대로 보여줍니다 */
function showPrintPreview(){
  const e=cur(); if(!e) return;
  const ct = DOC_MODE==='contract';
  const html = prepPrint();
  const box=document.createElement('div'); box.className='modal pv';
  box.innerHTML=`<div class="modal-b pv-b">
    <div class="row"><b style="flex:1">인쇄 미리보기 · A4${ct?` 한 장 (글자 ${Math.round(CT_FS/CT_FS_MAX*100)}%로 맞춤)`:''}</b>
      <button class="btn pri sm" data-x="print">인쇄 / PDF</button>
      <button class="btn sm" data-x="close">닫기</button></div>
    <div class="pv-stage"><div class="pv-fit"><div class="a4-sheet${ct?' one':''}">${html}</div></div></div>
    ${ct?'':'<p class="small muted" style="margin:0">점선은 A4 한 장이 끝나는 자리입니다.</p>'}
  </div>`;
  const sheet=()=>box.querySelector('.a4-sheet');
  box.querySelector('.a4-sheet article')?.classList.add('ct-fit');
  if(ct){ const a=box.querySelector('.a4-sheet article'); a.style.fontSize=CT_FS+'px'; }
  const fit=()=>{ const st=box.querySelector('.pv-stage'), f=box.querySelector('.pv-fit'), s=sheet();
    if(!st||!f||!s) return;
    const k=Math.min(1,(st.clientWidth-16)/A4W,(st.clientHeight-16)/s.offsetHeight);
    f.style.transform=`scale(${k})`;
    f.style.height=(s.offsetHeight*k)+'px';
    f.style.width=(A4W*k)+'px';
  };
  const close=()=>{ box.remove(); removeEventListener('resize',fit); removeEventListener('keydown',key); };
  const key=ev=>{ if(ev.key==='Escape') close(); };
  box.addEventListener('click',ev=>{
    if(ev.target===box||ev.target.closest('[data-x="close"]')) return close();
    if(ev.target.closest('[data-x="print"]')){ close(); flushWrites(); setTimeout(()=>window.print(),80); }
  });
  document.body.appendChild(box);
  addEventListener('resize',fit); addEventListener('keydown',key);
  requestAnimationFrame(fit); setTimeout(fit,120);
}
function renderContractForm(e){
  const d=ctData(e);
  const t=(k,l,ph='')=>`<label class="fl">${l}<input class="f" id="ct-${k}" data-bind="est:contract.${k}" value="${esc(d[k]||'')}" placeholder="${esc(ph)}"></label>`;
  const dt=(k,l)=>`<label class="fl">${l}<input class="f" type="date" id="ct-${k}" data-bind="est:contract.${k}" value="${esc(d[k]||'')}"></label>`;
  const blankZero=v=>(v===0||v==='0'||v==null)?'':v;   // 0은 빈칸으로 둡니다
  const money=(k,l)=>`<label class="fl">${l}<input class="f num" type="number" inputmode="numeric" step="10000" id="ct-${k}" data-bind="est:contract.${k}" data-num value="${esc(blankZero(d[k]))}"></label>`;
  const payRow=({k,label,pct})=>`<div class="client-grid">
    <label class="fl">${label} 금액(원)${pct?` · ${pct}%`:''}<input class="f num" type="number" inputmode="numeric" step="10000" id="ct-${k}-a" data-bind="est:contract.pay.${k}.amount" data-num value="${esc(blankZero(d.pay[k].amount))}"></label>
    <label class="fl">${label} 지급일<input class="f" type="date" id="ct-${k}-d" data-bind="est:contract.pay.${k}.date" value="${esc(d.pay[k].date||'')}"></label>
  </div>`;
  const sum=PAYKEYS.reduce((a,{k})=>a+num(d.pay[k].amount),0);
  return `<section class="panel no-print"><div class="panel-b">
    <div class="doc-tools">
      <span class="muted small">빈칸만 채우면 됩니다. 양식·문구는 첨부해 주신 계약서 그대로입니다.</span>
      <span class="spacer"></span>
      <button class="btn" data-act="printPreview">인쇄 미리보기</button>
      <button class="btn" data-act="print">인쇄 / PDF</button>
      <button class="btn pri" data-act="download">${isTouch()?'보내기':'파일로 저장'}</button>
    </div>
    <div class="client-grid" style="margin-bottom:10px">
      ${t('clBiz','고객 상호','예: 미성빌딩')}
      ${t('clName','고객명(대표자명)')}
      ${t('clPhone','고객 연락처')}
      ${t('site','시공장소','현장 주소')}
      ${money('amount','공사대금(원)')}
      ${dt('start','착공예정일')}
      ${dt('end','준공예정일')}
      ${t('vat','부가세 표기')}
      ${dt('signDate','계약일자')}
    </div>
    <details open><summary>대금 지급 일정 · 합계 ${won(sum)}원${sum!==num(d.amount)?` <span class="warn-t">(공사대금과 ${won(Math.abs(sum-num(d.amount)))}원 차이)</span>`:''}</summary>
      <div style="padding-top:8px">
      <div class="row" style="margin-bottom:8px"><span class="muted small">공사대금을 계약금 10% · 중도금 40% + 40% · 잔금 10%로 나눠 적었습니다. 금액과 날짜는 직접 고치면 됩니다.</span>
        <span class="spacer"></span><button class="btn sm" data-act="ctSplit">10 · 40 · 40 · 10으로 다시 나누기</button></div>
      ${PAYKEYS.map(payRow).join('')}
      <div class="client-grid">${t('bankName','입금 은행')}${t('bankNo','계좌번호')}${t('bankHolder','예금주')}</div></div></details>
    <details><summary>시공자(우리 업체) 표기</summary>
      <div class="client-grid" style="padding-top:8px">
        ${t('coBiz','시공자 상호')}${t('coAddr','시공자 주소')}${t('coPhone','시공자 연락처')}${t('coName','시공자 대표자명')}${t('coStaff','담당실장','서명란에 들어갈 이름')}
      </div></details>
  </div></section>`;
}
function docSections(p){
  if(!p) return '';
  const ex=(p.excel||[]).slice().sort((a,b)=>(b.at||0)-(a.at||0));
  const fs2=(p.files||[]).filter(f=>!isCostShot(f)).sort((a,b)=>(b.at||0)-(a.at||0));
  const exOn=ex.filter(f=>f.shared).length;
  const onCnt=exOn+fs2.filter(f=>f.shared!==false).length;
  const prow=f=>{ const on=f.shared!==false, label=KIND_LABEL[fileKind(f)];
    return `<li class="cphoto ${on?'on':''}">
      <a class="cph-img" href="${esc(f.url)}" target="_blank" rel="noopener">
        ${isImg(f)?`<img src="${esc(f.url)}" alt="${esc(f.name)}" loading="lazy">`:`<span class="cph-ic">${esc(label)}</span>`}
      </a>
      <label class="cph-cap">
        <input type="checkbox" data-bind="file:${f.id}:shared" ${on?'checked':''}>
        <b>${esc(f.name)}</b>
      </label>
    </li>`; };
  const row=(f,bind,on,label)=>`<li class="cfile ${on?'on':''}">
    <label class="row" style="gap:9px;flex:1;min-width:0">
      <input type="checkbox" data-bind="${bind}" ${on?'checked':''}>
      ${isImg(f)?`<img class="cthumb" src="${esc(f.url)}" alt="" loading="lazy">`
        :`<span class="cthumb ci">${esc(label)}</span>`}
      <span style="flex:1;min-width:0">
        <b style="display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(f.name)}</b>
        <span class="muted small">${label} · ${new Date(f.at||Date.now()).toLocaleDateString('ko-KR')}</span>
      </span>
    </label>
    <a class="btn ghost sm" href="${esc(f.url)}" target="_blank" rel="noopener">보기</a>
  </li>`;
  return `
    <section class="panel">
      <div class="panel-h"><h3>고객 공유 링크</h3><span class="muted small">체크한 파일과 공정 일정만 보입니다. 원가·업체 정보는 나가지 않습니다.</span></div>
      <div class="panel-b">
        <label class="row" style="gap:8px"><input type="checkbox" id="sh-on" ${p.share?.on?'checked':''} data-act-change="shareOn"> <b>공유 링크 켜기</b></label>
        ${p.share?.on&&p.share?.token?`
          <div class="row" style="margin-top:10px"><input class="f" id="sh-url" readonly value="${esc(shareUrl(p))}" style="flex:1;min-width:220px" onclick="this.select()">
            <button class="btn pri" data-act="copyShare">이름과 함께 복사</button>
            <button class="btn" data-act="copyShare" data-only="1">주소만 복사</button>
            <a class="btn" href="${esc(shareUrl(p))}" target="_blank" rel="noopener">미리보기</a></div>
          <label class="row small" style="gap:6px;margin-top:10px"><input type="checkbox" id="sh-memo" ${p.share?.showMemo!==false?'checked':''} data-act-change="shareMemo"> 작업 메모도 함께 보여주기</label>`
        :'<p class="muted small" style="margin:8px 0 0">켜면 주소가 만들어져요. 그 주소를 아는 사람만 볼 수 있고, 아무것도 수정할 수 없어요.</p>'}
      </div>
    </section>
`;
}
function renderDocViewOld(){
  const e=cur();
  if(!e) return `<div class="panel"><div class="empty">먼저 견적을 만들어주세요. <button class="btn" data-act="view" data-v="est">견적 작성으로</button></div></div>`;
  const co=S.company||{};
  const f=(k,l,ph='')=>`<label class="fl">${l}<input class="f" ${k==='phone'?'type="tel"':''} id="co-${k}" data-bind="co:${k}" value="${esc(co[k]||'')}" placeholder="${ph}"></label>`;
  return `<div class="stack">
    <div class="row no-print"><h2 style="flex:1">고객용 ${DOC_MODE==='contract'?'계약서':'견적서'}</h2>${estPicker()}</div>
    <div class="doc-modes no-print">
      <button class="btn" data-act="docMode" data-m="quote" aria-pressed="${DOC_MODE!=='contract'}">견적서</button>
      <button class="btn" data-act="docMode" data-m="contract" aria-pressed="${DOC_MODE==='contract'}">계약서</button>
    </div>
    <details class="co panel no-print" ${co.name?'':'open'}><summary>우리 업체 정보 ${co.name?'· '+esc(co.name):'(견적서 발신란에 들어갑니다)'}</summary>
      <div class="panel-b co-grid">${f('name','상호','○○인테리어')}${f('ceo','대표자')}${f('bizNo','사업자등록번호','000-00-00000')}${f('phone','연락처')}${f('email','이메일')}${f('address','주소')}${f('bankName','입금 은행','국민은행')}${f('bankNo','계좌번호','000000-00-000000')}${f('bankHolder','예금주','홍길동')}
      <label class="fl">대표 도장 <span class="muted">(견적서 (인) 자리에 찍힙니다)</span>
        <div class="row">${co.stamp?`<img src="${esc(co.stamp)}" alt="도장" class="stamp-prev">`:''}
          <button class="btn sm" data-act="pickStamp">${co.stamp?'바꾸기':'도장 사진 넣기'}</button>
          ${co.stamp?'<button class="btn ghost sm danger" data-act="clearStamp">지우기</button>':''}</div></label>
      </div></details>
    ${DOC_MODE==='contract' ? renderContractForm(e) : `
    <section class="panel no-print"><div class="panel-b">
      <div class="doc-tools">
        <label><input type="checkbox" id="d-img" data-bind="est:showImages" ${e.showImages!==false?'checked':''}> 자재 사진 표시</label>
        <span class="spacer"></span>
        <button class="btn" data-act="printPreview">인쇄 미리보기</button>
        <button class="btn" data-act="print">인쇄 / PDF</button>
        <button class="btn pri" data-act="download">${isTouch()?'보내기':'파일로 저장'}</button>
      </div>
      <div class="client-grid" style="margin-bottom:10px">
        <label class="fl">공급자 표기 <span class="muted">(서명란)</span>
          <input class="f" id="d-supplier" data-bind="est:supplier" value="${esc(e.supplier||'')}" placeholder="${esc([S.company?.name,S.company?.ceo].filter(Boolean).join(' ')||'업체명 대표자')}"></label>
        <label class="fl">고객 표기 <span class="muted">(서명란)</span>
          <input class="f" id="d-clientsign" data-bind="est:clientSign" value="${esc(e.clientSign||'')}" placeholder="${esc(e.client.name||'고객명')}"></label>
      </div>
      <label class="fl">비고 및 계약 조건<textarea class="f" id="d-notes" rows="3" data-bind="est:notes">${esc(e.notes)}</textarea></label>
      <p class="small muted" style="margin:8px 0 0">고객용에는 단가·원가·마진이 나오지 않습니다. 공정 금액은 재료비(부가세 10% 포함)와 노무비에 이윤 ${esc(e.margin)}%를 더해 천 원 단위로 반올림한 값입니다.</p>
    </div></section>`}
    <div class="doc-stage" id="docStage">${DOC_MODE==='contract'?contractHTML(e):docHTML(e)}</div>
  </div>`;
}
function refreshDoc(){ const st=document.getElementById('docStage'); const e=cur(); if(st&&e) st.innerHTML=DOC_MODE==='contract'?contractHTML(e):docHTML(e); }
async function downloadDoc(){
  const e=cur(); if(!e) return;
  const ct=DOC_MODE==='contract';
  const fsz=ct?fitContract(contractHTML(e)):CT_FS_MAX;
  const html=`<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${ct?'계약서':'견적서'} ${esc(e.client.name||'')} ${esc(e.no)}</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+KR:wght@400;600;700&family=Nanum+Myeongjo:wght@800&display=swap">
<style>body{margin:0;background:#e9ebe9;padding:24px 0;overflow-x:auto}@media print{body{background:#fff;padding:0}#doc{box-shadow:none!important;padding:0!important}}@page{size:A4;margin:${ct?'10mm':'12mm'}}${DOC_CSS}
#doc.ct{--ct-fs:${fsz}px}@media print{#doc.ct{width:718px!important;padding:0!important}}</style></head><body>${ct?contractHTML(e):docHTML(e)}</body></html>`;
  const fname=`${ct?'계약서':'견적서'}_${(e.client.name||'고객').replace(/[\\/:*?"<>|]/g,'')}_${e.no}.html`;
  await shareOrDownload(fname,new Blob([html],{type:'text/html'}));
}

/* ---------- 첫 화면: 현장 목록 · 현장 홈 ---------- */
function renderNewSite(){
  return `<div class="stack" style="max-width:520px;margin:0 auto">
    <div class="row"><button class="btn ghost" data-act="homeBack">‹ 현장 목록</button></div>
    <section class="panel"><div class="panel-h"><h2>새 현장</h2></div>
      <form class="panel-b" id="newSiteForm" style="display:flex;flex-direction:column;gap:12px">
        <label class="fl">현장 이름
          <input class="f" id="ns-name" placeholder="예: 상계동 주공 302동 1501호"></label>
        <div class="client-grid">
          <label class="fl">고객명<input class="f" id="ns-client" placeholder="홍길동"></label>
          <label class="fl">연락처<input class="f" type="tel" id="ns-phone" placeholder="010-0000-0000"></label>
        </div>
        <label class="fl">현장 주소<input class="f" id="ns-addr"></label>
        <div class="row"><button class="btn pri" type="submit">현장 만들기</button>
          <button class="btn ghost" type="button" data-act="homeBack">취소</button></div>
      </form></section>
  </div>`;
}
function renderHome(){
  const projs=[...S.projects.values()].sort((a,b)=>(b.updated||0)-(a.updated||0));
  if(HOME_NEW) return renderNewSite();
  if(HOME_SEL && S.projects.has(HOME_SEL)) return HUB_GALLERY ? renderGallery(S.projects.get(HOME_SEL)) : renderHub(S.projects.get(HOME_SEL));
  const loose=[...S.estimates.values()].filter(e=>!projs.some(p=>p.estimateId===e.id));
  return `<div class="stack">
    <div class="row"><h2 style="flex:1">현장</h2>
      <button class="btn pri" data-act="newProj">+ 새 현장</button>
      ${!projs.length&&!loose.length?`<button class="btn" data-act="seed">예시 데이터</button>`:''}</div>
    ${projs.length?`<div class="cards">${projs.map(p=>{
      const r=projRange(p), prog=projProgress(p), e=p.estimateId&&S.estimates.get(p.estimateId);
      const imgs=(p.files||[]).filter(f=>fileKind(f)==='img' && !isCostShot(f)).length,
            docs=(p.files||[]).filter(f=>fileKind(f)!=='img' && !isCostShot(f)).length;
      const next=(p.tasks||[]).filter(t=>dnum(t.end)>=dnum(today())).sort((a,b)=>String(a.start).localeCompare(String(b.start)))[0];
      return `<div class="card" role="button" tabindex="0" data-act="openSite" data-id="${p.id}">
        <div class="row" style="gap:6px"><span class="badge${p.status==='준공'?'':' warn'}">${esc(p.status||'준비')}</span>
          ${p.share?.on?'<span class="badge">공유중</span>':''}<span class="spacer"></span>
          <span class="muted small">${r?`${dstr(r.from).slice(5)}~${dstr(r.to).slice(5)}`:'일정 없음'}</span>
          <button class="card-x" data-act="renameSite" data-id="${p.id}" title="현장 이름 고치기" aria-label="${esc(siteName(p))} 이름 고치기">✎</button>
          <button class="card-x" data-act="delSite" data-id="${p.id}" title="이 현장 삭제" aria-label="${esc(siteName(p))} 삭제">✕</button></div>
        <b class="card-t">${esc(siteName(p))}${p.name?'':' <span class="badge warn">주소</span>'}</b>
        <span class="muted small">${esc(p.client||'')}${p.address?' · '+esc(p.address):''}</span>
        <div class="prog"><span style="width:${prog}%"></span></div>
        <div class="row small muted" style="gap:10px">
          <span>진행 ${prog}%</span><span>공정 ${(p.tasks||[]).length}</span>
          <span>사진 ${imgs}</span>${docs?`<span>도면 ${docs}</span>`:''}
          ${e?`<span class="spacer"></span><span>견적 ${won(calcEst(e).total)}원</span>`:''}
        </div>
        ${next?`<span class="small" style="color:var(--accent)">다음: ${esc(next.name)} ${esc(next.start||'')}</span>`:''}
      </div>`;}).join('')}</div>`
    :`<div class="panel"><div class="empty"><h3 style="margin-bottom:6px">아직 현장이 없습니다</h3>
      <p>현장을 만들면 일정, 사진, 공유 링크, 견적이 이 화면에 모입니다.</p></div></div>`}

    ${loose.length?`<section class="panel">
      <div class="panel-h"><h3>현장에 연결되지 않은 견적 ${loose.length}</h3></div>
      <div class="panel-b" style="display:flex;flex-direction:column;gap:8px">
        ${loose.map(e=>`<div class="row" style="gap:10px;border:1px solid var(--line2);border-radius:8px;padding:8px 10px">
          <div style="flex:1;min-width:0"><b>${esc(e.title)}</b><div class="muted small">${esc(e.client?.name||'')} · ${won(calcEst(e).total)}원</div></div>
          <button class="btn sm" data-act="openEst" data-id="${e.id}">견적 열기</button>
          <button class="btn sm pri" data-act="projFromEstId" data-id="${e.id}">현장 만들기</button>
        </div>`).join('')}
      </div></section>`:''}
  </div>`;
}
/* ── 사진 폴더 ─────────────────────────────────────────
   날짜나 공정별로 폴더를 만들어 그날 작업 사진과 메모를 모읍니다. */
let GAL_FOLDER = '';                       // 열어 둔 폴더 (빈 값이면 폴더 목록)
let GAL_PICK = new Set();                  // 골라 둔 사진 (한 번에 폴더로 옮기기)
const folderOf = (p,id) => (p.folders||[]).find(f=>f.id===id);
/* 원가(영수증) 사진인지 — 이 사진은 고객·작업자에게 절대 나가지 않습니다 */
const isCostShot = f => !!(f && f.spendId);
const filesInFolder = (p,id) => (p.files||[]).filter(f=>fileKind(f)==='img' && !isCostShot(f) && (f.folderId||'')===id);
/* 공정 일정에 붙여 둔 폴더와 그 사진 */
const taskFolder = (p,tid) => tid ? (p.folders||[]).find(f=>f.taskId===tid) : null;
function taskPhotos(p,tid){
  const fd=taskFolder(p,tid);
  const a=fd?filesInFolder(p,fd.id):[];
  const b=(p.files||[]).filter(f=>fileKind(f)==='img' && !isCostShot(f) && f.taskId===tid && !(fd&&f.folderId===fd.id));
  return [...a,...b];
}
/* 공정 사진을 넣을 새 폴더 — 고른 이름으로 만듭니다 */
function makeTaskFolder(p,tid,name,link=true){
  const t=(p.tasks||[]).find(x=>x.id===tid);
  const fd={id:uid(),name:String(name||'').trim(),date:t?.start||today(),
            taskId:(link && tid && !taskFolder(p,tid))?tid:'',proc:t?.proc||'',memo:'',at:Date.now()};
  p.folders=p.folders||[]; p.folders.unshift(fd);
  return fd;
}
/* 이 공정에 올려 뒀는데 폴더가 없는 사진 */
const looseTaskShots = (p,tid) => (p.files||[]).filter(f=>f.taskId===tid && !isCostShot(f)
  && fileKind(f)==='img' && (!f.folderId || !folderOf(p,f.folderId)));
/* 공정 이름으로 폴더 이름을 먼저 적어 줍니다 */
function taskFolderName(p,tid){
  const t=(p.tasks||[]).find(x=>x.id===tid); if(!t) return '새 폴더';
  const pn=(PMAP[t.proc]||PMAP.etc).n||'';
  return (t.name&&t.name.trim()) || pn || '새 폴더';
}
/* 「✚ 새 폴더 만들기」 — 이름을 묻고 만들어서 사진을 옮깁니다 */
async function newFolderFlow(p,{tid='',link=false,files=[],sweep=false,clearPick=false}={}){
  const def = tid ? taskFolderName(p,tid) : dstr(today());
  const extra = (sweep&&tid) ? looseTaskShots(p,tid).filter(f=>!files.includes(f)).length : 0;
  const r = await askName({title:'새 사진 폴더를 만듭니다', value:def,
    hint: files.length?`고른 사진 ${files.length}장이 이 폴더로 들어갑니다`:'',
    check: extra?{label:`같은 공정에 올려 둔 폴더 없는 사진 ${extra}장도 함께 모으기`,checked:true}:null});
  if(!r) return null;
  if(link&&tid) (p.folders||[]).forEach(x=>{ if(x.taskId===tid) x.taskId=''; });
  const fd=makeTaskFolder(p,tid,r.name,link);
  const moved=new Set();
  files.forEach(f=>{ f.folderId=fd.id; moved.add(f.id); });
  if(extra&&r.checked) looseTaskShots(p,tid).forEach(f=>{ f.folderId=fd.id; moved.add(f.id); });
  if(clearPick) GAL_PICK.clear();
  saveProj(p); render();
  toast(`“${folderTitle(p,fd)}” 폴더를 만들었습니다${moved.size?` · 사진 ${moved.size}장 넣었습니다`:''}`);
  return fd;
}
/* 공정에서 사진을 올릴 때 — 어느 폴더에 넣을지 고릅니다 */
function askFolder(p,tid){
  const def=taskFolderName(p,tid);
  const mine=taskFolder(p,tid);
  const loose=looseTaskShots(p,tid).length;
  const list=[...(p.folders||[])].sort((a,b)=>String(b.date||'').localeCompare(String(a.date||''))||(b.at||0)-(a.at||0));
  return new Promise(res=>{
    const box=document.createElement('div'); box.className='modal';
    box.innerHTML=`<div class="modal-b ask fpick">
      <h3>“${esc(def)}” 사진을 어느 폴더에 넣을까요?</h3>
      <div class="fp-l">
        <label class="fp-r new"><input type="radio" name="fp" value="+" ${mine?'':'checked'}>
          <span><b>✚ 새 폴더 만들기</b>
            <input class="f fp-name" id="fp-name" value="${esc(def)}" placeholder="폴더 이름" maxlength="40">
            <i>이름은 고쳐서 쓰셔도 됩니다</i></span></label>
        ${list.map(fd=>`<label class="fp-r"><input type="radio" name="fp" value="${esc(fd.id)}" ${mine&&mine.id===fd.id?'checked':''}>
          <span><b>${esc(folderTitle(p,fd))}</b><i>사진 ${filesInFolder(p,fd.id).length}장${fd.taskId===tid?' · 지금 이 공정 폴더':''}</i></span></label>`).join('')}
        <label class="fp-r"><input type="radio" name="fp" value=""><span><b>폴더 없이 올리기</b><i>사진 탭에 낱장으로 쌓입니다</i></span></label>
      </div>
      ${loose?`<label class="fp-sw"><input type="checkbox" id="fp-sw" checked>
        이 공정에 먼저 올려 둔 <b>폴더 없는 사진 ${loose}장</b>도 이 폴더로 함께 모으기</label>`:''}
      <div class="row" style="justify-content:flex-end;margin-top:6px">
        <button class="btn" data-x="no">취소</button>
        <button class="btn pri" data-x="yes">사진 고르기</button>
      </div></div>`;
    const close=v=>{
      let out=null;
      if(v){
        const r=box.querySelector('input[name="fp"]:checked');
        const val=r?r.value:'+';
        const sweep=!!box.querySelector('#fp-sw')?.checked;
        out = val==='+' ? {id:'', newName:(box.querySelector('#fp-name')?.value||'').trim()||def, sweep}
                        : {id:val, newName:'', sweep:val?sweep:false};
      }
      box.remove(); document.removeEventListener('keydown',key); res(out);
    };
    const key=e=>{ if(e.key==='Escape') close(false);
      if(e.key==='Enter'&&e.target.id==='fp-name'){ e.preventDefault(); close(true); } };
    box.addEventListener('click',e=>{ const b=e.target.closest('[data-x]'); if(b) close(b.dataset.x==='yes'); else if(e.target===box) close(false); });
    box.querySelector('#fp-name')?.addEventListener('focus',()=>{ box.querySelector('input[name="fp"][value="+"]').checked=true; });
    document.addEventListener('keydown',key);
    document.body.appendChild(box);
    box.querySelector('[data-x="yes"]').focus();
  });
}
/* 일정 고르는 칸에 쓸 이름 */
function taskLabel(p,t){
  const row=(p.rows||[])[t.row|0]||'';
  return [row, t.name, taskDateText(t)].filter(Boolean).join(' · ');
}
/* 사진 한 장에 공정 일정을 붙이는 칸 */
function fileTaskSelect(p,f){
  if(!(p.tasks||[]).some(t=>dnum(t.start))) return '';
  return `<select class="f small" data-bind="file:${f.id}:taskId" style="padding:3px 5px" title="이 사진을 어느 공정에 붙일지">
    <option value="">공정 미지정</option>${taskOptions(p,f.taskId||'')}</select>`;
}
function taskOptions(p,sel){
  const list=(p.tasks||[]).filter(t=>dnum(t.start)).slice()
    .sort((a,b)=>String(a.start||'').localeCompare(String(b.start||'')));
  return list.map(t=>`<option value="${esc(t.id)}" ${sel===t.id?'selected':''}>${esc(taskLabel(p,t))}</option>`).join('');
}
/* 폴더의 공정 — 예전에 일정 작업으로 골라 둔 것도 공정으로 읽어줍니다 */
function folderProc(p,fd){
  if(fd.proc) return fd.proc;
  const t=(p.tasks||[]).find(x=>x.id===fd.taskId);
  return t?.proc || '';
}
const folderProcName = (p,fd) => { const k=folderProc(p,fd); return k ? (PMAP[k]||PMAP.etc).n : ''; };
/* 이 현장 견적에 들어간 공정을 먼저 보여줍니다 */
function procsForSite(p){
  const e=p.estimateId && S.estimates.get(p.estimateId);
  const used=new Set((e?.processes||[]).map(x=>x.k));
  (p.tasks||[]).forEach(t=>{ if(t.proc) used.add(t.proc); });
  return { mine:PROCS.filter(x=>used.has(x.k)), rest:PROCS.filter(x=>!used.has(x.k)) };
}
function folderTitle(p,fd){
  if(fd.name && fd.name.trim()) return fd.name.trim();
  return [fd.date?dstr(fd.date):'', folderProcName(p,fd)].filter(Boolean).join(' · ') || '이름 없는 폴더';
}
function newFolder(p){
  const fd={id:uid(),name:'',date:today(),taskId:'',memo:'',at:Date.now()};
  p.folders=p.folders||[]; p.folders.unshift(fd); saveProj(p);
  return fd;
}
/* 폴더 하나를 펼쳐 봅니다 */
function renderFolder(p,fd){
  const list=filesInFolder(p,fd.id).sort((a,b)=>(a.at||0)-(b.at||0));
  const notes=notesInFolder(p,fd.id).sort((a,b)=>(a.at||0)-(b.at||0));
  const moveOpts=f=>`<select class="f small" data-bind="file:${f.id}:folderId" style="padding:3px 5px">
      <option value="">폴더 없음</option>
      ${(p.folders||[]).map(x=>`<option value="${x.id}" ${f.folderId===x.id?'selected':''}>${esc(folderTitle(p,x))}</option>`).join('')}
      <option value="__new">✚ 새 폴더 만들기…</option>
    </select>`;
  return `<div class="stack">
    <div class="row"><button class="btn ghost" data-act="folderBack">‹ 사진</button><span class="spacer"></span>
      <span class="muted small">사진 ${list.length}장</span>
      <button class="btn pri sm" data-act="folderPhoto" data-id="${fd.id}">📷 사진 추가</button></div>
    <section class="panel"><div class="panel-b">
      <div class="client-grid">
        <label class="fl">폴더 이름<input class="f" id="fd-name" data-bind="folder:${fd.id}:name" value="${esc(fd.name||'')}" placeholder="${esc(folderTitle(p,fd))}"></label>
        <label class="fl">날짜<input class="f" type="date" id="fd-date" data-bind="folder:${fd.id}:date" value="${esc(fd.date||'')}"></label>
        <label class="fl">연결된 공정 일정<select class="f" id="fd-task" data-act-change="folderTask" data-id="${fd.id}">
          <option value="">일정에 안 붙임 (고객에게는 일정표 아래 사진으로)</option>
          ${taskOptions(p,fd.taskId||'')}
        </select>${(()=>{ const t=(p.tasks||[]).find(x=>x.id===fd.taskId);
          if(!t) return '<span class="fd-see">고객에게는 <b>일정표 아래 폴더 묶음</b>으로 보입니다</span>';
          if((t.kind||'시공')!=='시공') return '<span class="fd-see warn">이 일정은 고객에게 안 보이는 종류(' + esc(t.kind||'') + ')라, <b>폴더 묶음</b>으로 보입니다</span>';
          if(!dnum(t.start)) return '<span class="fd-see warn">이 일정에 날짜가 없어 고객 표에 안 그려집니다 — <b>폴더 묶음</b>으로 보입니다</span>';
          return '<span class="fd-see">고객이 <b>' + esc(taskLabel(p,t)) + '</b> 막대를 누르면 보입니다';
        })()}</label>
      </div>
      <label class="fl" style="margin-top:10px">그날 작업 메모
        <textarea class="f" id="fd-memo" rows="3" data-bind="folder:${fd.id}:memo" placeholder="예: 안방·작은방 석고 1차 마감. 거실 천장 보강 추가.">${esc(fd.memo||'')}</textarea></label>
      <div class="row" style="margin-top:10px"><span class="spacer"></span>
        <button class="btn ghost sm danger" data-act="delFolder" data-id="${fd.id}">폴더 삭제</button></div>
    </div></section>
    <section class="panel">
      <div class="panel-h"><h3>메모 파일 ${notes.length}</h3><span class="muted small">txt·csv 같은 글 파일을 함께 보관합니다</span>
        <span class="spacer"></span><button class="btn sm" data-act="folderNote" data-id="${fd.id}">+ 메모 파일 첨부</button></div>
      <div class="panel-b">
        ${notes.length?`<div class="notes">${notes.map(f=>`<div class="note">
          <button class="note-open" data-act="openTxt" data-fid="${f.id}"><span class="note-i">📄</span><b>${esc(f.name)}</b></button>
          <input class="f small" data-bind="file:${f.id}:memo" value="${esc(f.memo||'')}" placeholder="이 파일 설명" style="padding:3px 5px">
          <div class="row" style="gap:6px;justify-content:space-between">
            <span class="muted small">${(f.size/1024).toFixed(0)}KB</span>
            <button class="btn ghost sm danger" data-act="delPlan" data-fid="${f.id}">삭제</button></div>
        </div>`).join('')}</div>`
          :`<p class="muted small" style="margin:0">작업 내용을 적어 둔 글 파일이 있으면 여기에 함께 올려두세요.</p>`}
      </div></section>
    <section class="panel">
      <div class="panel-h"><h3>사진 ${list.length}장</h3><span class="muted small">사진마다 메모를 적을 수 있습니다</span></div>
      <div class="panel-b">
        ${list.length?`<div class="files">${list.map(f=>`<figure class="file">
          <button class="mk-open" data-act="markup" data-fid="${f.id}" title="눌러서 손으로 표시하기"><img src="${esc(f.url)}" alt="${esc(f.memo||f.name)}" loading="lazy"><span class="mk-hint">✏️ 눌러서 표시</span></button>
          ${f.marked?'<span class="mk-badge">표시함</span>':''}
          <figcaption>
            <input class="f small" data-bind="file:${f.id}:memo" value="${esc(f.memo||'')}" placeholder="사진 메모" style="padding:3px 5px">
            ${moveOpts(f)}
            ${fileTaskSelect(p,f)}
            <div class="row" style="gap:6px;justify-content:space-between">
              <button class="btn ghost sm" data-act="markup" data-fid="${f.id}">✏️ 표시</button>
              ${f.origUrl?`<button class="btn ghost sm" data-act="unmark" data-fid="${f.id}">원본</button>`:''}
              <button class="btn ghost sm danger" data-act="delPlan" data-fid="${f.id}">삭제</button></div>
            <span class="muted small">${new Date(f.at||Date.now()).toLocaleDateString('ko-KR')}</span>
          </figcaption></figure>`).join('')}</div>`
          :`<div class="empty">아직 사진이 없습니다. 위 “📷 사진 추가”로 올려주세요.</div>`}
      </div></section>
  </div>`;
}

/* ── 사진 위에 표시하기 (아이폰 마크업처럼) ──────────────
   펜·화살표·네모·글자를 얹고, 저장하면 표시한 사진으로 바뀝니다.
   원본은 따로 남겨 두어 언제든 되돌릴 수 있습니다. */
const MK_COLORS = ['#e11d48','#f59e0b','#16a34a','#2563eb','#111827','#ffffff'];
let MK = null;
function openMarkup(fileId){
  const p=curProj(); const f=(p?.files||[]).find(x=>x.id===fileId);
  if(!f || fileKind(f)!=='img'){ toast('사진만 표시할 수 있습니다'); return; }
  const box=document.createElement('div'); box.className='modal mk';
  box.innerHTML=`<div class="modal-b mk-b">
    <div class="row mk-top">
      <b style="flex:1">사진에 표시하기 <span class="muted small" style="font-weight:400">v${APP_VERSION}</span></b>
      <button class="btn sm" data-mk="undo">되돌리기</button>
      <button class="btn sm" data-mk="clear">모두 지우기</button>
      <button class="btn pri sm" data-mk="save">저장</button>
      <button class="btn sm" data-mk="close">닫기</button>
    </div>
    <div class="mk-tools">
      <div class="chips">
        ${[['pen','✏️ 펜'],['arrow','↗ 화살표'],['rect','▭ 네모'],['text','T 글자']].map(([k,n],i)=>
          `<button class="chip" data-mk="tool" data-t="${k}" aria-pressed="${i===0}">${n}</button>`).join('')}
      </div>
      <span class="spacer"></span>
      <div class="mk-colors">${MK_COLORS.map((c,i)=>
        `<button class="mk-c" data-mk="color" data-c="${c}" style="background:${c}" aria-pressed="${i===0}" aria-label="색 ${i+1}"></button>`).join('')}</div>
      <label class="row small" style="gap:6px">굵기
        <input type="range" min="2" max="18" value="5" data-mk="size" style="width:80px"></label>
      <label class="row small" style="gap:6px">메모 투명도
        <input type="range" min="15" max="100" value="95" data-mk="opacity" style="width:80px"></label>
    </div>
    <div class="mk-stage"><div class="mk-wrap" id="mkWrap"><canvas id="mkCanvas"></canvas></div></div>
    <p class="muted small mk-note" style="margin:0">사진을 불러오는 중입니다…</p>
  </div>`;
  document.body.appendChild(box);
  MK={f,box,tool:'pen',color:MK_COLORS[0],size:5,opacity:.95,sel:-1,shapes:[],img:null,cv:null,ctx:null,drawing:null,blobUrl:''};
  const cv=box.querySelector('#mkCanvas'); MK.cv=cv; MK.ctx=cv.getContext('2d');
  const note=box.querySelector('.mk-note');
  /* 무언가 잘못되면 조용히 멈추지 않고 화면에 이유를 보여줍니다 */
  MK.onerr=e=>{ const m=e?.message||e?.reason?.message||e?.reason||e;
    if(note){ note.style.color='#b45309'; note.textContent='문제가 생겼습니다: '+m; } };
  addEventListener('error',MK.onerr);
  addEventListener('unhandledrejection',MK.onerr);
  box.addEventListener('click',onMarkupClick);
  box.addEventListener('input',onNoteInput);
  box.addEventListener('input',onMarkupRange);
  box.addEventListener('pointerdown',onNoteDown);
  /* 아이폰·아이패드는 손가락으로도 그려집니다 */
  cv.addEventListener('pointerdown',mkDown);
  cv.addEventListener('pointermove',mkMove);
  cv.addEventListener('pointerup',mkUp);
  cv.addEventListener('pointercancel',mkUp);
  cv.addEventListener('touchstart',e=>e.preventDefault(),{passive:false});
  cv.addEventListener('touchmove',e=>e.preventDefault(),{passive:false});
  addEventListener('resize',fitMarkup);
  addEventListener('orientationchange',fitMarkup);
  loadMarkupImage(f,note);
}
/* 사진을 받아서 화면에 올립니다.
   주소로 바로 올리면 기기에 따라 저장이 막히므로 파일로 받아서 씁니다.
   아이폰은 큰 사진에서 캔버스가 비어 보이므로 긴 변을 2200까지 줄입니다. */
const MK_MAX = 2200;
async function loadMarkupImage(f,note){
  const show=t=>{ if(note) note.textContent=t; };
  const src=await (async()=>{
    try{
      const r=await fetch(f.url,{mode:'cors'});
      if(!r.ok) throw new Error(r.status);
      const b=await r.blob();
      MK.blobUrl=URL.createObjectURL(b);
      return MK.blobUrl;
    }catch(e){ return f.url; }          // 못 받아오면 주소로라도 띄웁니다
  })();
  if(!MK) return;
  const img=new Image();
  if(src===f.url) img.crossOrigin='anonymous';
  img.onload=()=>{
    if(!MK) return;
    const k=Math.min(1, MK_MAX/Math.max(img.naturalWidth,img.naturalHeight));
    const cv=MK.cv;
    cv.width=Math.round(img.naturalWidth*k); cv.height=Math.round(img.naturalHeight*k);
    MK.img=img; fitMarkup(); drawMarkup();
    show('손가락이나 마우스로 그으세요. 글자는 누른 자리에 적습니다.');
  };
  img.onerror=()=>{ show('사진을 열지 못했습니다. 인터넷 연결을 확인하고 다시 눌러주세요.'); };
  img.src=src;
}
function closeMarkup(){
  if(!MK) return;
  removeEventListener('resize',fitMarkup);
  removeEventListener('orientationchange',fitMarkup);
  if(MK.onerr){ removeEventListener('error',MK.onerr); removeEventListener('unhandledrejection',MK.onerr); }
  if(MK.blobUrl) URL.revokeObjectURL(MK.blobUrl);
  MK.box.remove(); MK=null;
}
function fitMarkup(){
  if(!MK?.img) return;
  const stage=MK.box.querySelector('.mk-stage');
  const k=Math.min(stage.clientWidth/MK.cv.width, stage.clientHeight/MK.cv.height, 1);
  MK.disp=k;
  const w=Math.round(MK.cv.width*k), h=Math.round(MK.cv.height*k);
  MK.cv.style.width=w+'px'; MK.cv.style.height=h+'px';
  const wrap=MK.box.querySelector('#mkWrap');
  if(wrap){ wrap.style.width=w+'px'; wrap.style.height=h+'px'; }
  placeNotes();
}
/* 메모지 글씨 크기 (굵기 막대로 조절) */
const noteFont = d => Math.round((10 + (d.w||5)*1.6) * mkScale());
const NOTE_W = 0.44;                       // 사진 너비 대비 메모지 최대 폭
/* 사진 위 메모지를 화면에 놓습니다 */
function placeNotes(){
  if(!MK) return;
  const wrap=MK.box.querySelector('#mkWrap'); if(!wrap) return;
  const k=MK.disp||1;
  MK.shapes.forEach((d,i)=>{
    if(d.t!=='text') return;
    const el=wrap.querySelector(`.mk-note-item[data-i="${i}"]`); if(!el) return;
    el.style.left=Math.round(d.x*k)+'px';
    el.style.top=Math.round(d.y*k)+'px';
    el.style.fontSize=Math.max(11,noteFont(d)*k)+'px';
    el.style.maxWidth=Math.round(MK.cv.width*NOTE_W*k)+'px';
    el.style.setProperty('--nc', d.c);
    el.style.setProperty('--no', d.o ?? .95);
    el.classList.toggle('sel', MK.sel===i);
  });
}
/* 메모지를 다시 그립니다 (글자는 화면에서 바로 고칩니다) */
function renderNotes(){
  if(!MK) return;
  const wrap=MK.box.querySelector('#mkWrap'); if(!wrap) return;
  wrap.querySelectorAll('.mk-note-item').forEach(el=>el.remove());
  MK.shapes.forEach((d,i)=>{
    if(d.t!=='text') return;
    const el=document.createElement('div');
    el.className='mk-note-item'; el.dataset.i=i;
    el.innerHTML=`<span class="mk-note-grip" data-ng="1">⠿</span>
      <span class="mk-note-txt" contenteditable="true" spellcheck="false"></span>
      <button class="mk-note-x" data-nx="1" aria-label="메모 지우기">✕</button>`;
    el.querySelector('.mk-note-txt').textContent=d.s||'';
    wrap.appendChild(el);
  });
  placeNotes();
}
/* 화면 좌표 → 사진 좌표 */
function mkPos(ev){
  const r=MK.cv.getBoundingClientRect();
  return { x:(ev.clientX-r.left)/r.width*MK.cv.width, y:(ev.clientY-r.top)/r.height*MK.cv.height };
}
const mkScale = () => Math.max(1, MK.cv.width/900);      // 큰 사진에서도 선이 보이게
function mkDown(ev){
  if(!MK?.img) return;
  ev.preventDefault();
  const pt=mkPos(ev);
  if(MK.tool==='text'){                       // 누른 자리에 메모지를 붙이고 바로 적습니다
    MK.shapes.push({t:'text',x:pt.x,y:pt.y,s:'',c:MK.color,w:MK.size,o:MK.opacity});
    MK.sel=MK.shapes.length-1;
    setMkTool('pen');                         // 한 장만 붙입니다. 또 붙이려면 T 글자를 다시 누르세요
    renderNotes();
    const el=MK.box.querySelector(`.mk-note-item[data-i="${MK.sel}"] .mk-note-txt`);
    setTimeout(()=>el?.focus(),30);
    return;
  }
  MK.sel=-1; MK.box.querySelectorAll('.mk-note-item.sel').forEach(el=>el.classList.remove('sel'));
  try{ MK.cv.setPointerCapture?.(ev.pointerId); }catch{}
  MK.drawing={t:MK.tool,c:MK.color,w:MK.size,x:pt.x,y:pt.y,x2:pt.x,y2:pt.y,pts:[[pt.x,pt.y]]};
}
function mkMove(ev){
  if(!MK?.drawing) return;
  const pt=mkPos(ev);
  if(MK.drawing.t==='pen') MK.drawing.pts.push([pt.x,pt.y]);
  MK.drawing.x2=pt.x; MK.drawing.y2=pt.y;
  drawMarkup();
}
function mkUp(){
  if(!MK?.drawing) return;
  const d=MK.drawing; MK.drawing=null;
  const moved = d.t==='pen' ? d.pts.length>1 : (Math.abs(d.x2-d.x)>3||Math.abs(d.y2-d.y)>3);
  if(moved){ MK.shapes.push(d); }
  drawMarkup();
}
function mkPath(ctx,d){
  const w=d.w*mkScale();
  ctx.strokeStyle=d.c; ctx.fillStyle=d.c; ctx.lineWidth=w; ctx.lineCap='round'; ctx.lineJoin='round';
  if(d.t==='pen'){
    ctx.beginPath(); d.pts.forEach(([x,y],i)=> i?ctx.lineTo(x,y):ctx.moveTo(x,y)); ctx.stroke();
  } else if(d.t==='rect'){
    ctx.strokeRect(Math.min(d.x,d.x2),Math.min(d.y,d.y2),Math.abs(d.x2-d.x),Math.abs(d.y2-d.y));
  } else if(d.t==='arrow'){
    ctx.beginPath(); ctx.moveTo(d.x,d.y); ctx.lineTo(d.x2,d.y2); ctx.stroke();
    const a=Math.atan2(d.y2-d.y,d.x2-d.x), h=w*4;
    ctx.beginPath(); ctx.moveTo(d.x2,d.y2);
    ctx.lineTo(d.x2-h*Math.cos(a-Math.PI/7), d.y2-h*Math.sin(a-Math.PI/7));
    ctx.lineTo(d.x2-h*Math.cos(a+Math.PI/7), d.y2-h*Math.sin(a+Math.PI/7));
    ctx.closePath(); ctx.fill();
  } else if(d.t==='text'){
    if(!String(d.s||'').trim()) return;
    const fs=noteFont(d), pad=Math.round(fs*0.55), bar=Math.max(3,Math.round(fs*0.22));
    ctx.font=`600 ${fs}px "Apple SD Gothic Neo","Malgun Gothic",sans-serif`;
    ctx.textBaseline='top';
    const maxW=MK.cv.width*NOTE_W - pad*2 - bar;
    const lines=[];
    String(d.s).split('\n').forEach(para=>{
      let cur='';
      for(const ch of para){
        if(ctx.measureText(cur+ch).width>maxW && cur){ lines.push(cur); cur=ch; }
        else cur+=ch;
      }
      lines.push(cur);
    });
    const lh=Math.round(fs*1.35);
    const boxW=Math.min(MK.cv.width*NOTE_W, Math.max(...lines.map(l=>ctx.measureText(l).width))+pad*2+bar);
    const boxH=lines.length*lh+pad*2;
    const rd=Math.round(fs*0.35);
    const op=d.o ?? .95;
    ctx.save();
    if(op>0.05){
      ctx.shadowColor=`rgba(0,0,0,${.28*op})`; ctx.shadowBlur=fs*0.5; ctx.shadowOffsetY=fs*0.15;
      ctx.fillStyle=`rgba(255,255,255,${op})`;
      ctx.beginPath(); ctx.roundRect ? ctx.roundRect(d.x,d.y,boxW,boxH,rd) : ctx.rect(d.x,d.y,boxW,boxH);
      ctx.fill();
    }
    ctx.restore();
    /* 투명도는 바탕에만 걸립니다. 색 띠와 글자는 언제나 또렷하게 */
    ctx.globalAlpha=1;
    ctx.fillStyle=d.c;                                  // 왼쪽 색 띠
    ctx.beginPath(); ctx.roundRect ? ctx.roundRect(d.x,d.y,bar,boxH,[rd,0,0,rd]) : ctx.rect(d.x,d.y,bar,boxH);
    ctx.fill();
    ctx.fillStyle=d.c;                                  // 글자 색
    lines.forEach((l,i)=>ctx.fillText(l, d.x+bar+pad, d.y+pad+i*lh));
  }
}
/* 화면에서는 메모지를 얹어서 보여주고, 저장할 때만 사진에 그려 넣습니다 */
function drawMarkup(withText){
  if(!MK?.img) return;
  const {ctx,cv}=MK;
  ctx.clearRect(0,0,cv.width,cv.height);
  ctx.drawImage(MK.img,0,0,cv.width,cv.height);
  MK.shapes.forEach(d=>{ if(d.t!=='text'||withText) mkPath(ctx,d); });
  if(MK.drawing) mkPath(ctx,MK.drawing);
}
function onMarkupClick(ev){
  if(ev.target.closest('.mk-note-item')) return;          // 메모지 안은 따로 다룹니다
  const b=ev.target.closest('[data-mk]');
  if(!b){ if(ev.target===MK.box) closeMarkup(); return; }
  const k=b.dataset.mk;
  if(k==='close') return closeMarkup();
  if(k==='tool'){ setMkTool(b.dataset.t); return; }
  if(k==='color'){ MK.color=b.dataset.c;
    MK.box.querySelectorAll('[data-mk="color"]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));
    const d=MK.shapes[MK.sel];                 // 고른 메모지가 있으면 그 글자 색을 바꿉니다
    if(d && d.t==='text'){ d.c=MK.color; placeNotes(); }
    return; }
  if(k==='undo'){ MK.shapes.pop(); renderNotes(); drawMarkup(); return; }
  if(k==='clear'){ MK.shapes=[]; renderNotes(); drawMarkup(); return; }
  if(k==='save') saveMarkup();
}
function setMkTool(t){
  if(!MK) return;
  MK.tool=t;
  MK.box.querySelectorAll('[data-mk="tool"]').forEach(x=>x.setAttribute('aria-pressed',String(x.dataset.t===t)));
}
/* 굵기·투명도 막대 — 고른 메모지가 있으면 그 메모지에 바로 적용됩니다 */
function onMarkupRange(ev){
  const r=ev.target.closest('input[type="range"][data-mk]'); if(!r||!MK) return;
  const d=MK.shapes[MK.sel];
  if(r.dataset.mk==='size'){
    MK.size=+r.value;
    if(d){ d.w=MK.size; d.t==='text' ? placeNotes() : drawMarkup(); }
  } else if(r.dataset.mk==='opacity'){
    MK.opacity=+r.value/100;
    if(d && d.t==='text'){ d.o=MK.opacity; placeNotes(); }
  }
}
/* 메모지: 글 고치기 · 끌어서 옮기기 · 지우기 */
function noteIdx(el){ return +el.closest('.mk-note-item').dataset.i; }
function onNoteInput(ev){
  const t=ev.target.closest('.mk-note-txt'); if(!t||!MK) return;
  const d=MK.shapes[noteIdx(t)]; if(d) d.s=t.textContent;
}
function onNoteDown(ev){
  if(!MK) return;
  const item=ev.target.closest('.mk-note-item'); if(!item) return;
  if(ev.target.closest('[data-nx]')){                      // 지우기
    ev.preventDefault();
    MK.shapes.splice(noteIdx(item),1); renderNotes(); drawMarkup(); return;
  }
  MK.sel=noteIdx(item); placeNotes();                        // 고른 메모지로 표시
  if(ev.target.closest('.mk-note-txt') && !ev.target.closest('[data-ng]')) return;   // 글 쓰는 중
  ev.preventDefault();
  const d=MK.shapes[noteIdx(item)]; if(!d) return;
  const k=MK.disp||1, sx=ev.clientX, sy=ev.clientY, ox=d.x, oy=d.y;
  item.classList.add('dragging');
  try{ item.setPointerCapture?.(ev.pointerId); }catch{}
  const move=e=>{
    d.x=Math.max(0,Math.min(MK.cv.width, ox+(e.clientX-sx)/k));
    d.y=Math.max(0,Math.min(MK.cv.height, oy+(e.clientY-sy)/k));
    placeNotes();
  };
  const up=()=>{ item.classList.remove('dragging');
    item.removeEventListener('pointermove',move); item.removeEventListener('pointerup',up); item.removeEventListener('pointercancel',up); };
  item.addEventListener('pointermove',move);
  item.addEventListener('pointerup',up);
  item.addEventListener('pointercancel',up);
}
async function saveMarkup(){
  if(!MK) return;
  if(!MK.shapes.length){ toast('표시한 내용이 없습니다'); return; }
  if(!sb||!session){ toast('로그인한 상태에서만 저장할 수 있습니다'); return; }
  const f=MK.f, p=curProj(); if(!p) return;
  const btn=MK.box.querySelector('[data-mk="save"]'); if(btn){ btn.disabled=true; btn.textContent='저장 중…'; }
  try{
    MK.shapes=MK.shapes.filter(d=>d.t!=='text'||String(d.s||'').trim());   // 빈 메모지는 버립니다
    drawMarkup(true);                                                      // 메모지를 사진에 그려 넣습니다
    const blob=await new Promise(res=>MK.cv.toBlob(res,'image/jpeg',0.92));
    if(!blob) throw new Error('사진을 만들지 못했습니다');
    const path=`${session.user.id}/${p.id}/${uid()}-mark.jpg`;
    const {error}=await sb.storage.from('plans').upload(path,blob,{contentType:'image/jpeg'});
    if(error) throw error;
    const {data}=sb.storage.from('plans').getPublicUrl(path);
    if(!f.origPath){ f.origPath=f.path; f.origUrl=f.url; }   // 처음 표시할 때 원본을 적어 둡니다
    f.path=path; f.url=data.publicUrl; f.size=blob.size; f.type='image/jpeg'; f.marked=true;
    saveProj(p); closeMarkup(); render(); toast('표시한 사진으로 저장했습니다');
  }catch(e){
    if(btn){ btn.disabled=false; btn.textContent='저장'; }
    toast('저장하지 못했습니다: '+(e?.message||e));
  }
}
async function revertMarkup(fileId){
  const p=curProj(); const f=(p?.files||[]).find(x=>x.id===fileId);
  if(!f?.origUrl) return;
  if(!await askConfirm({title:'표시를 지우고 원본으로 되돌릴까요?',
    lines:['사진에 그린 표시가 사라집니다','원본 사진은 그대로 남아 있습니다'],
    ok:'네, 원본으로', cancel:'아니요'})) return;
  const marked=f.path;
  f.path=f.origPath; f.url=f.origUrl; f.marked=false;
  delete f.origPath; delete f.origUrl;
  saveProj(p);
  try{ await sb?.storage.from('plans').remove([marked]); }catch(e){ console.warn(e); }
  render(); toast('원본으로 되돌렸습니다');
}

/* 사진 탭 */
function renderGalleryTab(){
  const list=[...S.projects.values()].sort((a,b)=>(b.updated||0)-(a.updated||0));
  if(!list.length) return `<div class="stack"><h2>사진</h2><div class="panel"><div class="empty">
    <h3 style="margin-bottom:6px">아직 현장이 없습니다</h3><p>현장을 만들면 폴더를 만들어 사진을 모을 수 있습니다.</p>
    <div class="row" style="justify-content:center;margin-top:12px"><button class="btn pri" data-act="newProj">+ 새 현장</button></div></div></div></div>`;
  const p=curProj()||list[0];
  return renderGallery(p,true);
}
/* 사진만 모아 보는 화면 — 폴더 목록 */
function renderGallery(p,asTab){
  const fd=GAL_FOLDER && folderOf(p,GAL_FOLDER);
  if(fd) return renderFolder(p,fd);
  const imgs=(p.files||[]).filter(f=>fileKind(f)==='img' && !isCostShot(f));
  const loose=imgs.filter(f=>!f.folderId || !folderOf(p,f.folderId));
  const folders=[...(p.folders||[])].sort((a,b)=>String(b.date||'').localeCompare(String(a.date||''))||(b.at||0)-(a.at||0));
  const card=fd=>{
    const list=filesInFolder(p,fd.id);
    const t=(p.tasks||[]).find(x=>x.id===fd.taskId);
    return `<button class="folder" data-act="openFolder" data-id="${fd.id}">
      <span class="folder-x" data-act="delFolder" data-id="${fd.id}" role="button" title="이 폴더를 지웁니다 (사진은 안 지워집니다)" aria-label="폴더 지우기">✕</span>
      <span class="folder-th">${list[0]?`<img src="${esc(list[0].url)}" alt="" loading="lazy">`:'<span class="folder-i">🗂</span>'}</span>
      <b>${esc(folderTitle(p,fd))}</b>
      <span class="muted small">사진 ${list.length}장${(()=>{ const n=list.filter(x=>x.taskId).length; return n?' · 공정 붙음 '+n:''; })()}</span>
      <span class="flink${t?'':' none'}">${t?esc(taskLabel(p,t)):'일정에 안 붙임'}</span>
      ${fd.memo?`<span class="folder-memo">${esc(fd.memo)}</span>`:''}
    </button>`;
  };
  return `<div class="stack">
    <div class="row">${asTab
      ? `<h2 style="flex:1;margin:0">사진</h2><select class="f" id="projSel" data-act-change="pickProj" style="width:auto;max-width:300px">${
          [...S.projects.values()].sort((a,b)=>(b.updated||0)-(a.updated||0)).map(x=>`<option value="${x.id}" ${x.id===p.id?'selected':''}>${esc(siteAddr(x))}</option>`).join('')}</select>`
      : `<button class="btn ghost" data-act="hubBack">‹ ${esc(siteName(p))}</button><span class="spacer"></span>`}
      <span class="muted small">폴더 ${folders.length} · 사진 ${imgs.length}장</span>
      <button class="btn pri sm" data-act="newFolder">+ 폴더 만들기</button></div>
    ${folders.length?`<div class="folders">${folders.map(card).join('')}</div>`
      :`<div class="panel"><div class="empty">폴더를 만들어 그날 작업 사진과 메모를 모아두세요.<br>
        <button class="btn pri" data-act="newFolder" style="margin-top:10px">+ 새 폴더 만들기</button></div></div>`}
    ${loose.length?(()=>{ const n=loose.filter(f=>GAL_PICK.has(f.id)).length; return `<section class="panel">
      <div class="panel-h"><h3>폴더에 없는 사진 ${loose.length}장</h3>
        <span class="spacer"></span>
        <button class="btn sm" data-act="galPickAll">${n===loose.length?'모두 해제':'모두 고르기'}</button></div>
      ${n?`<div class="pickbar">
        <b>${n}장 골랐습니다</b>
        <span class="spacer"></span>
        <label class="row small" style="gap:6px">옮길 폴더
          <select class="f sm" data-act-change="galMove" style="width:auto;max-width:200px">
            <option value="">고르세요</option>
            ${(p.folders||[]).map(x=>`<option value="${x.id}">${esc(folderTitle(p,x))}</option>`).join('')}
            <option value="__new">+ 새 폴더로 옮기기</option>
          </select></label>
        ${(p.tasks||[]).some(t=>dnum(t.start))?`<label class="row small" style="gap:6px">붙일 공정
          <select class="f sm" data-act-change="galTask" style="width:auto;max-width:210px">
            <option value="">고르세요</option><option value="__none">공정 미지정으로</option>${taskOptions(p,'')}
          </select></label>`:''}
        <button class="btn ghost sm" data-act="galPickNone">선택 해제</button>
      </div>`:'<p class="muted small" style="margin:0 14px 10px">사진 왼쪽 위 네모를 눌러 고르면 한 번에 폴더로 옮길 수 있습니다.</p>'}
      <div class="panel-b"><div class="files">${loose.map(f=>`<figure class="file${GAL_PICK.has(f.id)?' picked':''}">
        <label class="pickbox"><input type="checkbox" data-pick="${f.id}" ${GAL_PICK.has(f.id)?'checked':''}></label>
        <button class="mk-open" data-act="markup" data-fid="${f.id}" title="눌러서 손으로 표시하기"><img src="${esc(f.url)}" alt="${esc(f.memo||f.name)}" loading="lazy"><span class="mk-hint">✏️ 눌러서 표시</span></button>
        <figcaption>
          <input class="f small" data-bind="file:${f.id}:memo" value="${esc(f.memo||'')}" placeholder="사진 메모" style="padding:3px 5px">
          <select class="f small" data-bind="file:${f.id}:folderId" style="padding:3px 5px">
            <option value="">폴더 없음</option>
            ${(p.folders||[]).map(x=>`<option value="${x.id}" ${f.folderId===x.id?'selected':''}>${esc(folderTitle(p,x))}</option>`).join('')}
            <option value="__new">✚ 새 폴더 만들기…</option>
          </select>
          ${fileTaskSelect(p,f)}
          <div class="row" style="gap:6px;justify-content:space-between">
            <button class="btn ghost sm" data-act="markup" data-fid="${f.id}">✏️ 표시</button>
            ${f.origUrl?`<button class="btn ghost sm" data-act="unmark" data-fid="${f.id}">원본</button>`:''}
            <button class="btn ghost sm danger" data-act="delPlan" data-fid="${f.id}">삭제</button></div>
        </figcaption></figure>`).join('')}</div></div></section>`; })():''}
  </div>`;
}
function renderHub(p){
  const r=projRange(p), prog=projProgress(p), e=p.estimateId&&S.estimates.get(p.estimateId);
  const imgs=(p.files||[]).filter(f=>fileKind(f)==='img' && !isCostShot(f));
  const tile=(act,extra,icon,title,desc,badge)=>`<button class="tile" data-act="${act}" ${extra||''}>
    <span class="tile-i">${icon}</span><b>${title}${badge?` <span class="badge">${badge}</span>`:''}</b><span class="muted small">${desc}</span></button>`;
  return `<div class="stack">
    <div class="row"><button class="btn ghost" data-act="homeBack">‹ 현장 목록</button><span class="spacer"></span>
      <span class="badge${p.status==='준공'?'':' warn'}">${esc(p.status||'준비')}</span></div>
    <section class="panel"><div class="panel-b">
      <h2>${esc(siteName(p))}</h2>
      <div class="muted small" style="margin-top:4px">${[p.client&&p.client+' 님',p.phone,p.address].filter(Boolean).map(esc).join(' · ')||'고객 정보 없음'}</div>
      <div class="prog" style="margin:12px 0 6px"><span style="width:${prog}%"></span></div>
      <div class="row small muted" style="gap:12px">
        <span>${r?`${dstr(r.from)} ~ ${dstr(r.to)}`:'일정 없음'}</span><span>진행 ${prog}%</span>
        ${p.startedAt?`<span>착공 ${esc(p.startedAt)}</span>`:''}${p.endedAt?`<span>준공 ${esc(p.endedAt)}</span>`:''}
      </div>
    </div></section>

    <div class="tiles">
      ${tile('view','data-v="est"','🧾','견적서 · 계약서','파일 올리고 고객에게 보여주기',(p.excel||[]).length||'')}
      ${tile('openSched','','📅','공정 일정','공정 추가·날짜 수정·사진 첨부',(p.tasks||[]).length||'')}
      ${p.share?.on&&p.share?.token
        ? tile('copyShare','','🔗','링크 열기','고객·작업자에게 보낼 주소 복사','열림')
        : tile('startWork','','🔗','링크 열기','착공 처리하고 공유 주소를 만듭니다')}
      ${tile('openFiles','','🖼','사진 · 도면','공정별 사진과 도면 보기',(p.files||[]).filter(f=>!isCostShot(f)).length||'')}
      ${tile('reportPdf','','📕','공사 보고서','일정·지시사항·사진 정리본 PDF')}
      ${tile('archiveProj','','📦','자료 내려받기','ZIP으로 통째로 보관')}
      ${p.status==='착공'?tile('endWork','','✅','준공 처리','공유 링크를 닫습니다')
        :p.status==='준공'?tile('startWork','','↺','다시 열기','A/S 등으로 공유를 다시 켭니다'):''}
    </div>

    ${imgs.length?`<section class="panel"><div class="panel-h"><h3>최근 사진</h3><span class="spacer"></span>
      <button class="btn sm" data-act="siteGallery">모두 보기</button></div>
      <div class="panel-b"><div class="files">${imgs.slice(-6).reverse().map(f=>`<figure class="file">
        <a href="${esc(f.url)}" target="_blank" rel="noopener"><img src="${esc(f.url)}" alt="" loading="lazy"></a>
        <figcaption>${f.memo?`<b>${esc(f.memo)}</b>`:`<span class="muted small">${esc(f.name)}</span>`}</figcaption></figure>`).join('')}</div></div>
    </section>`:''}
  </div>`;
}

/* ---------- 현장 일정 · 공유 · 도면 ---------- */
const DAY = 86400000;
const dstr = d => { const x=new Date(d); return isNaN(x)?'':x.getFullYear()+'-'+String(x.getMonth()+1).padStart(2,'0')+'-'+String(x.getDate()).padStart(2,'0'); };
const dnum = s => { const x=new Date(s+'T00:00:00'); return isNaN(x)?null:x.getTime(); };
const addDays = (s,n) => dstr(new Date(dnum(s)+n*DAY));
const STATUS = {예정:'#8a949013',진행:'var(--accent)',완료:'var(--muted)'};
const siteAddr = p => ((p && p.address || '').trim() || siteName(p));
const siteName = p => (p && p.name || '').trim() || (p && p.address || '').trim() || ((p && p.client || '').trim() ? p.client + ' 고객님 현장' : '') || '이름 없는 현장';
function newProject(from){
  const p={id:uid(),name:from?.title||'',client:from?.client?.name||'',phone:from?.client?.phone||'',address:from?.client?.address||'',
    note:'',estimateId:from?.id||null,tasks:[],files:[],folders:[],share:{on:false,token:'',showMemo:true},updated:Date.now()};
  return p;
}
function projRange(p){
  const ds=(p.tasks||[]).flatMap(t=>[dnum(t.start),dnum(t.end)]).filter(Boolean);
  if(!ds.length) return null;
  return {from:Math.min(...ds), to:Math.max(...ds)};
}
/* 지난 날짜가 된 일정은 끝난 것으로 봅니다 (상태를 따로 고르지 않아도 됩니다) */
function projProgress(p){
  const t=(p.tasks||[]).filter(x=>dnum(x.start)); if(!t.length) return 0;
  const n=dnum(today());
  return Math.round(t.filter(x=>(dnum(x.end)||dnum(x.start))<n).length/t.length*100);
}
const fileKind = f => /^image\//.test(f.type)?'img' : f.type==='application/pdf'?'pdf'
  : (/^text\//.test(f.type)||/\.(txt|md|csv|log)$/i.test(f.name))?'txt'
  : /\.(glb|gltf)$/i.test(f.name)?'glb' : 'other';
const KIND_LABEL = {img:'사진',pdf:'PDF',txt:'메모 파일',glb:'3D 모델',other:'파일'};
const isImg = f => /^image\//.test((f&&f.type)||'') || /\.(jpe?g|png|gif|webp|heic|heif|bmp|tiff?)$/i.test((f&&f.name)||'');
const notesInFolder = (p,id) => (p.files||[]).filter(f=>fileKind(f)==='txt' && (f.folderId||'')===id);
/* 메모 파일 내용 미리 보기 */
const TXT_CACHE = new Map();
async function showTxt(fileId){
  const p=curProj(); const f=(p?.files||[]).find(x=>x.id===fileId); if(!f) return;
  let body=TXT_CACHE.get(f.id);
  if(body===undefined){
    try{ const r=await fetch(f.url); body=await r.text(); }catch(e){ body='(파일을 열지 못했습니다)'; }
    TXT_CACHE.set(f.id,body);
  }
  const box=document.createElement('div'); box.className='modal';
  box.innerHTML=`<div class="modal-b" style="width:min(760px,96vw);max-height:88vh;display:flex;flex-direction:column;gap:10px">
    <div class="row"><b style="flex:1">${esc(f.name)}</b>
      <a class="btn sm" href="${esc(f.url)}" target="_blank" rel="noopener" download>내려받기</a>
      <button class="btn sm" data-x="close">닫기</button></div>
    <pre class="txt-view">${esc(body)}</pre></div>`;
  box.addEventListener('click',ev=>{ if(ev.target.closest('[data-x]')||ev.target===box) box.remove(); });
  document.body.appendChild(box);
}

/* 공유 링크 */
/* 손님에게 보내는 주소 — 무거운 앱 대신 가벼운 한 장짜리 화면으로 엽니다.
   바깥에서 받아오는 것이 하나도 없어 카톡 같은 앱 안 브라우저에서도 잘 열립니다. */
const shareBase = () => location.origin + location.pathname.replace(/[^/]*$/,'') + 'share.html?s=';
/* 현장별 안내 파일이 만들어져 있으면 그 주소를 씁니다 (미리보기에 현장 이름이 나옵니다) */
const shareUrl = p => (typeof p==='string') ? shareBase()+p : shareBase()+(p?.share?.token||'');
function sharePayload(p){
  /* 고객에게는 파란색 “시공”만 내보냅니다 (실측·점검·발주·양중은 우리만 봅니다) */
  const vis=(p.tasks||[]).filter(t=>(t.kind||'시공')==='시공');
  const shown=vis.filter(t=>dnum(t.start));          // 고객 표에 실제로 그려지는 것
  const r=projRange({tasks:vis});

  return {v:2, updatedAt:new Date().toISOString(),
    site:{name:siteName(p),address:p.address,note:p.note,client:p.client,
      from:r?dstr(r.from):'', to:r?dstr(r.to):'', progress:projProgress({tasks:vis})},
    showMemo:p.share?.showMemo!==false,
    rows:(p.rows||[]).slice(),
    folders:(p.folders||[]).map(fd=>({id:fd.id,name:folderTitle(p,fd)})),
    taskNames:(()=>{ const o={}; vis.forEach(t=>{ o[t.id]=[(p.rows||[])[t.row|0]||'', t.name].filter(Boolean).join(' · ')||'공정'; }); return o; })(),
    schedStart:p.schedStart||'', schedDays:+p.schedDays||0,
    tasks:vis.map(t=>({id:t.id,name:t.name,proc:t.proc,row:t.row|0,kind:'시공',start:t.start,end:t.end,worker:t.worker,status:t.status||'예정',memo:p.share?.showMemo!==false?(t.memo||''):''})),
    files:(()=>{
      /* 공정 일정에 붙인 폴더 사진은 그 일정에 달아 보냅니다 */
      const own={};
      shown.forEach(t=>taskPhotos(p,t.id).forEach(f=>{ own[f.id]=t.id; }));
      return [
        ...(p.excel||[]).filter(f=>f.shared).map(f=>({name:f.name,url:f.url,type:f.type||'',size:0,taskId:'',memo:EST_DOC_LABEL[estDoc(f)]})),
        ...(p.files||[]).filter(f=>f.shared!==false && !isCostShot(f)).map(f=>({name:f.name,url:f.url,type:f.type,size:f.size,
          taskId:own[f.id]||'', folderId:own[f.id]?'':(f.folderId||''), memo:f.memo||''}))];
    })(),
    company:{name:S.company?.name||'',phone:S.company?.phone||''}};
}
const pubTimers={};
/* 앱 버전이 올라가면 켜져 있는 공유 링크를 한 번씩 새로 올려 둡니다 */
let SHARE_REFRESHED=false;
function republishShares(){
  if(SHARE_REFRESHED) return;
  let done=''; try{ done=localStorage.getItem('ie:shareV')||''; }catch{}
  if(done===APP_VERSION){ SHARE_REFRESHED=true; return; }
  SHARE_REFRESHED=true;
  let n=0;
  S.projects.forEach(p=>{ if(p.share?.on&&p.share?.token){ n++; setTimeout(()=>publishShare(p),400*n); } });
  try{ localStorage.setItem('ie:shareV',APP_VERSION); }catch{}
}
function schedulePublish(pid){ clearTimeout(pubTimers[pid]); pubTimers[pid]=setTimeout(()=>publishShare(S.projects.get(pid)),1200); }
async function publishShare(p){
  if(!p||!sb||!session||!p.share?.on||!p.share?.token) return;
  try{
    const {error}=await sb.from('shares').upsert({token:p.share.token,user_id:session.user.id,payload:sharePayload(p),updated_at:new Date().toISOString()},{onConflict:'token'});
    if(error) throw error;
    p.share.publishedAt=Date.now();
  }catch(e){ console.warn('share',e); toast('공유 링크 갱신에 실패했습니다: '+(e.message||'')); }
}
async function unpublishShare(token){ if(!sb||!session||!token) return;
  try{ await sb.from('shares').delete().eq('token',token); }catch(e){ console.warn(e); }
  try{ await sb.storage.from('plans').remove([`${session.user.id}/_share/${token}.html`]); }catch(e){ console.warn(e); } }
/* 준공: 링크는 살아 있지만 안내만 보이게 내용을 비웁니다 */
async function closeShare(p){
  if(!sb||!session||!p.share?.token) return;
  try{ await sb.from('shares').upsert({token:p.share.token,user_id:session.user.id,
    payload:{v:1,closed:true,site:{name:siteName(p)},endedAt:p.endedAt,company:{name:S.company?.name||'',phone:S.company?.phone||''}},
    updated_at:new Date().toISOString()},{onConflict:'token'}); }catch(e){ console.warn(e); }
}
async function startWork(p){
  if(!sb||!session){ toast('로그인한 상태에서만 공유 링크를 만들 수 있습니다.'); return; }
  p.status='착공'; p.startedAt=today(); p.endedAt='';
  p.share={...(p.share||{}),on:true,token:p.share?.token||(uid()+uid()),showMemo:p.share?.showMemo!==false};
  saveProj(p); await publishShare(p); render(); toast('착공했습니다. 공유 링크가 열렸어요.');
}
async function endWork(p){
  if(!confirm(`“${siteName(p)}” 준공 처리할까요?\n고객·작업자 링크는 바로 닫히고, 자료는 그대로 남습니다.`)) return;
  p.status='준공'; p.endedAt=today(); p.share={...(p.share||{}),on:false};
  saveProj(p); await closeShare(p); render(); toast('준공 처리했습니다. 공유 링크가 닫혔어요.');
}
async function toggleShare(p,on){
  if(on){
    if(!sb||!session){ toast('로그인한 상태에서만 공유 링크를 만들 수 있습니다.'); return; }
    p.share={...(p.share||{}),on:true,token:p.share?.token||(uid()+uid()),showMemo:p.share?.showMemo!==false};
    saveProj(p); await publishShare(p); toast('공유 링크를 만들었습니다');
  }else{
    const t=p.share?.token; p.share={...(p.share||{}),on:false}; saveProj(p); await unpublishShare(t); toast('공유를 껐습니다. 기존 링크는 더 이상 열리지 않습니다.');
  }
  render();
}
const shareMsg = p => `${siteName(p)} 공사 일정 안내\n${shareUrl(p)}`;
async function copyShare(p,urlOnly){
  const text = urlOnly ? shareUrl(p) : shareMsg(p);
  try{ await navigator.clipboard.writeText(text); toast(urlOnly?'주소를 복사했습니다':'현장 이름과 함께 복사했습니다'); }
  catch{ prompt('이 내용을 복사해서 보내세요',text); }
}

/* 도면 파일 */
let PLAN_FOLDER='';
let PLAN_PICK=null;        // 공정에서 고른 폴더 {tid,newName,sweep}
async function uploadPlans(files,p,taskId,spendId){
  if(!sb||!session){ toast('로그인한 상태에서만 파일을 올릴 수 있습니다.'); return; }
  let fid = spendId ? '' : (PLAN_FOLDER||'');
  const pick = (!spendId && taskId && PLAN_PICK && PLAN_PICK.tid===taskId) ? PLAN_PICK : null;
  let made = '';
  for(const f of [...files]){
    if(f.size>50*1024*1024){ toast(`${f.name}: 50MB가 넘어 올리지 못했습니다.`); continue; }
    const ext=(f.name.match(/\.[A-Za-z0-9]{1,5}$/)||[''])[0].toLowerCase();
    const safe=(f.name.replace(ext,'').replace(/[^A-Za-z0-9._-]/g,'').slice(0,24)||'photo')+(ext||'.jpg');
    const path=`${session.user.id}/${p.id}/${uid()}-${safe}`;
    try{
      const {error}=await sb.storage.from('plans').upload(path,f,{contentType:f.type||'application/octet-stream'});
      if(error) throw error;
      const {data}=sb.storage.from('plans').getPublicUrl(path);
      if(pick && !pick.done){
        if(pick.newName){ const fd=makeTaskFolder(p,taskId,pick.newName); fid=fd.id; made=folderTitle(p,fd); }
        if(fid && pick.sweep) looseTaskShots(p,taskId).forEach(x=>{ x.folderId=fid; });
        pick.done=true;
      }
      p.files=p.files||[]; p.files.push({id:uid(),name:f.name,path,url:data.publicUrl,type:f.type||'',size:f.size,shared:!spendId,at:Date.now(),taskId:spendId?'':(taskId||''),spendId:spendId||'',folderId:spendId?'':fid,memo:spendId?'영수증·견적서':''});
      saveProj(p); render();
      if(made){ toast(`“${made}” 폴더를 만들어 넣었습니다`); made=''; }
      else toast(`${f.name} 올렸습니다`);
    }catch(e){ toast(`${f.name} 올리지 못했습니다: ${e.message||e}`); }
  }
}
/* 현장 삭제: 연결된 견적을 함께 지울지 고르게 합니다 (견적은 현장과 따로 저장됩니다) */
function askSiteDelete(p,n){
  const est=p.estimateId&&S.estimates.get(p.estimateId);
  return askConfirm({
    title:`“${siteName(p)}” 현장을 삭제할까요?`,
    lines:[`일정 ${(p.tasks||[]).length}건${n?`, 사진·도면 ${n}개`:''} 모두 지워집니다`,
           p.share?.on?'고객·작업자 공유 링크도 닫힙니다':'되돌릴 수 없습니다',
           '자료를 남기려면 취소하고 “자료 내려받기”를 먼저 하세요'],
    ok:'네, 삭제합니다', cancel:'아니요, 그대로 둡니다',
    checkbox: est ? {label:`연결된 견적 “${est.title||'제목 없음'}” (${won(calcEst(est).total)}원)도 함께 삭제`, checked:false} : null,
  }).then(r=>r===true?{checked:false}:r||null);
}
async function doSiteDelete(p,n,alsoEstimate){
  if(n) try{ await sb?.storage.from('plans').remove(p.files.map(f=>f.path)); }catch(err){ console.warn(err); }
  if(alsoEstimate && p.estimateId && S.estimates.has(p.estimateId)){
    deleteEst(p.estimateId);
    if(S.curId===p.estimateId) setCur([...S.estimates.keys()][0]||null);
  }
  deleteProj(p.id);
  toast(alsoEstimate?'현장과 견적을 삭제했습니다':'현장을 삭제했습니다');
}

/* 현장 자료 내려받기(ZIP) · 정리 */
async function archiveProject(p,thenDelete){
  const files=p.files||[];
  toast('자료를 모으는 중입니다…');
  try{
    if(!window.JSZip) await loadScript('https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js');
    const zip=new JSZip();
    zip.file('현장정보.json',JSON.stringify({...strip(p),id:undefined},null,2));
    zip.file('공정일정.csv','﻿'+['작업,시작,종료,담당,상태,작업 메모',
      ...(p.tasks||[]).map(t=>[t.name,t.start,t.end,t.worker,t.status,t.memo].map(v=>`"${String(v||'').replace(/"/g,'""')}"`).join(','))].join('\r\n'));
    zip.file('보고서.html',reportHTML(p,true));
    let failed=0;
    for(const f of files){
      try{ const res=await fetch(f.url); if(!res.ok) throw new Error(res.status);
        const t=(p.tasks||[]).find(x=>x.id===f.taskId);
        const dir=isCostShot(f) ? '원가영수증(비공개)/' : fileKind(f)==='img' ? ('사진/'+(t?t.name.replace(/[\\/]/g,'_')+'/':'')) : '도면/';
        zip.file(dir+(f.memo?f.memo.replace(/[\\/:*?"<>|]/g,'_')+'_':'')+f.name.replace(/[\\/]/g,'_'),await res.blob()); }
      catch{ failed++; }
    }
    const blob=await zip.generateAsync({type:'blob'});
    await shareOrDownload(`${siteName(p).replace(/[\\/:*?"<>|]/g,'')}_자료.zip`,blob);
    if(failed) toast(`파일 ${failed}개는 내려받지 못했습니다.`);
    if(thenDelete){
      if(!confirm(`ZIP을 저장하셨나요?\n확인을 누르면 “${siteName(p)}” 현장과 올린 파일 ${files.length}개를 서버에서 지웁니다. 되돌릴 수 없습니다.`)) return;
      if(files.length) try{ await sb?.storage.from('plans').remove(files.map(f=>f.path)); }catch(e){ console.warn(e); }
      deleteProj(p.id); S.curPid=[...S.projects.keys()][0]||null; ls.set('curPid',S.curPid); render(); toast('현장을 정리했습니다.');
    }
  }catch(e){ toast('내려받지 못했습니다: '+(e.message||e)); }
}
async function removePlan(p,fid){
  const f=(p.files||[]).find(x=>x.id===fid); if(!f) return;
  if(!await askConfirm({title:`이 사진을 지울까요?`,
    lines:[f.name||'', '한 번 지우면 되돌릴 수 없습니다'].filter(Boolean),
    ok:'네, 지웁니다',cancel:'아니요'})) return;
  try{ await sb?.storage.from('plans').remove([f.path]); }catch(e){ console.warn(e); }
  p.files=p.files.filter(x=>x.id!==fid); saveProj(p); render(); toast('사진을 지웠습니다');
}

/* 일정 화면 */
let SCHED_MODE=ls.get('schedMode','site');
let MONTH=(()=>{ const d=new Date(); return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0'); })();
function renderSched(){
  const list=[...S.projects.values()].sort((a,b)=>(b.updated||0)-(a.updated||0));
  const head=`<div class="row">
    <h2 style="flex:1">현장 일정</h2>
    <div class="chips">
      <button class="chip" data-act="schedMode" data-m="site" aria-pressed="${SCHED_MODE==='site'}">현장별</button>
      <button class="chip" data-act="schedMode" data-m="month" aria-pressed="${SCHED_MODE==='month'}">전체 달력</button>
    </div></div>`;
  if(SCHED_MODE==='month') return `<div class="stack">${head}${renderMonth()}</div>`;
  if(!list.length) return `<div class="stack">${head}<div class="panel"><div class="empty">
    <h3 style="margin-bottom:6px">아직 현장이 없습니다</h3><p>현장을 만들면 공정별 일정과 도면을 고객·작업자에게 링크로 공유할 수 있어요.</p>
    <div class="row" style="justify-content:center;margin-top:12px"><button class="btn pri" data-act="newProj">+ 새 현장</button>
    </div></div></div></div>`;
  const p=curProj()||list[0];
  return `<div class="stack">${head}
    <div class="row">
      <select class="f" id="projSel" data-act-change="pickProj" style="width:auto;max-width:280px">${list.map(x=>`<option value="${x.id}" ${x.id===p.id?'selected':''}>${esc(siteName(x))}${x.share?.on?' · 공유중':''}</option>`).join('')}</select>
      <button class="btn" data-act="newProj">+ 새 현장</button>
      
      <span class="spacer"></span><button class="btn ghost danger" data-act="delProj">현장 삭제</button>
    </div>
    ${renderProject(p)}</div>`;
}
function renderProject(p){
  const r=projRange(p), prog=projProgress(p), rows=ensureRows(p);
  const openInfo = ls.get('siteInfoOpen','0')==='1';
  return `<details class="sitebox panel" id="siteBox" ${openInfo?'open':''}>
      <summary>
        <span class="sb-row"><i>📍</i><b>${p.address?esc(p.address):'<span class="sb-empty">현장 주소를 적어주세요</span>'}</b></span>
        <span class="sb-row"><i>📝</i><b>${p.note?esc(p.note):'<span class="sb-empty">안내사항을 적어주세요</span>'}</b></span>
        <span class="sb-acts"><span class="sb-more">고치기</span>
          <button class="sb-copy" data-act="copySite" title="주소와 안내사항을 복사합니다">복사</button></span>
      </summary>
      <div class="panel-b client-grid">
        <label class="fl span2">현장 이름<input class="f" id="pj-name" data-bind="proj:name" value="${esc(p.name)}" placeholder="현장 이름"></label>
        <label class="fl">고객명<input class="f" id="pj-client" data-bind="proj:client" value="${esc(p.client)}"></label>
        <label class="fl">연락처<input class="f" type="tel" id="pj-phone" data-bind="proj:phone" value="${esc(p.phone)}"></label>
        <label class="fl span2">현장 주소<input class="f" id="pj-addr" data-bind="proj:address" value="${esc(p.address)}"></label>
        <label class="fl span2">안내사항<textarea class="f grow" id="pj-note" rows="2" data-bind="proj:note" placeholder="예: 주차는 지하 2층, 자재는 엘리베이터 이용 — 보내기와 고객 링크에 함께 나갑니다">${esc(p.note)}</textarea></label>
      </div>
    </details>

    <section class="panel">
      <div class="panel-h"><h3>공정 일정표</h3><span class="muted small">${r?`${dstr(r.from)} ~ ${dstr(r.to)} · ${Math.round((r.to-r.from)/DAY)+1}일`:'아직 일정이 없습니다'}</span>
        <span class="spacer"></span><span class="badge">진행률 ${prog}%</span></div>
      ${schedTools(p)}
      <div class="sh-scroll">${schedTable(p)}</div>
      <div class="rowtools no-print">
        <button class="btn sm" data-act="schedRowAdd" data-ri="${rows.length-1}">+ 공정 줄 추가</button>
        ${SEL_ROW!=null&&rows[SEL_ROW]!==undefined?`<button class="btn ghost sm danger" data-act="schedRowDel" data-ri="${SEL_ROW}">✕ “${esc(rows[SEL_ROW]||'빈 줄')}” 줄 지우기</button>`:''}
        <span class="small muted">빈 칸을 <b>누른 뒤</b>(옆으로 끌면 여러 날) <b>위에서 색을 누르면</b> 일정이 생깁니다 · 막대 아래에 <b>업체 이름</b>을 적습니다 · 왼쪽 <b>번호를 끌면</b> 줄 순서가 바뀌고, 번호를 누르면 그 줄을 고릅니다 · 고른 일정은 <b>Del</b> 로 지웁니다</span>
      </div>
      ${schedTaskPanel(p)}
      ${SEL_DAY?`<div class="panel-b" style="padding-top:0">${dayPanel((p.tasks||[]).filter(t=>onDay(t,SEL_DAY)).map(t=>({t,p})),SEL_DAY,{send:true})}</div>`:''}
      <div class="panel-b small muted" style="border-top:1px solid var(--line2)">고객 링크에는 <b>파란색 ${esc(kindLabel("시공"))}</b>만 나갑니다. ${SKINDS.filter(x=>x.k!=="시공").map(x=>esc(kindLabel(x.k))).join(" · ")}은 우리만 봅니다.</div>
    </section>

    <section class="panel">
      <div class="panel-h"><h3>공사 상태</h3><span class="spacer"></span><span class="badge${p.status==='준공'?'':' warn'}">${esc(p.status||'준비')}</span></div>
      <div class="panel-b">
        <div class="row">
          ${p.status!=='착공'?`<button class="btn pri" data-act="startWork">착공 — 공유 링크 열기</button>`:''}
          ${p.status==='착공'?`<button class="btn" data-act="endWork">준공 — 공유 링크 닫기</button>`:''}
          ${p.status==='준공'?`<button class="btn" data-act="reportPdf">공사 보고서 PDF</button>`:''}
        </div>
        <p class="muted small" style="margin:10px 0 0">
          ${p.status==='착공'?`${esc(p.startedAt||'')} 착공 · 고객과 작업자가 링크로 일정을 보고 있습니다.`
            :p.status==='준공'?`${esc(p.endedAt||'')} 준공 · 링크를 열면 “공사가 끝났습니다” 안내만 보이고 일정·사진은 보이지 않습니다.`
            :'착공을 누르면 공유 링크가 만들어지고, 준공을 누르면 링크가 자동으로 닫힙니다.'}</p>
      </div>
    </section>

    <section class="panel">
      <div class="panel-h"><h3>보관 · 정리</h3></div>
      <div class="panel-b">
        <p class="muted small" style="margin:0">현장 자료는 계속 남아 있습니다. 정리하고 싶을 때 먼저 내려받고 지우세요.</p>
        <div class="row" style="margin-top:10px">
          <button class="btn" data-act="reportPdf">공사 보고서 PDF</button>
          <button class="btn" data-act="archiveProj">현장 자료 내려받기 (ZIP)</button>
          <span class="spacer"></span>
          <button class="btn ghost danger" data-act="purgeProj">내려받고 현장 지우기</button>
        </div>
        <p class="muted small" style="margin:10px 0 0">ZIP에는 일정·지시사항 정리본과 올린 파일 원본이 모두 들어갑니다. 사진 ${(p.files||[]).filter(f=>fileKind(f)==='img'&&!isCostShot(f)).length}장, 도면·기타 ${(p.files||[]).filter(f=>fileKind(f)!=='img'&&!isCostShot(f)).length}개. 원가 영수증은 「원가영수증(비공개)」 폴더에 따로 담기고 보고서에는 안 나옵니다.</p>
      </div>
    </section>

    <section class="panel">
      <div class="panel-h"><h3>고객·작업자 공유</h3><span class="muted small">자세한 설정은 “고객용” 탭에서 합니다.</span></div>
      <div class="panel-b">
        <label class="row" style="gap:8px"><input type="checkbox" id="sh-on" ${p.share?.on?'checked':''} data-act-change="shareOn"> <b>공유 링크 켜기</b></label>
        ${p.share?.on&&p.share?.token?`
          <div class="row" style="margin-top:10px"><input class="f" id="sh-url" readonly value="${esc(shareUrl(p))}" style="flex:1;min-width:220px" onclick="this.select()">
            <button class="btn pri" data-act="copyShare">이름과 함께 복사</button>
            <button class="btn" data-act="copyShare" data-only="1">주소만 복사</button>
            <a class="btn" href="${esc(shareUrl(p))}" target="_blank" rel="noopener">미리보기</a></div>
          <label class="row small" style="gap:6px;margin-top:10px"><input type="checkbox" id="sh-memo" ${p.share?.showMemo!==false?'checked':''} data-act-change="shareMemo"> 작업 메모도 함께 보여주기</label>
          <p class="muted small" style="margin:8px 0 0">일정을 고치면 링크 내용도 자동으로 바뀝니다. 링크를 끄면 그 주소는 바로 안 열립니다.</p>`
        :'<p class="muted small" style="margin:8px 0 0">켜면 주소가 만들어져요. 그 주소를 아는 사람만 볼 수 있고, 아무것도 수정할 수 없어요.</p>'}
      </div>
    </section>`;
}
/* ===== 공정 일정표 (엑셀 모양 · 칸을 끌어서 적습니다) ===== */
const SKINDS=[{k:'실측',c:'#F5A623'},{k:'점검',c:'#F5E400'},{k:'발주',c:'#8CC57E'},{k:'양중',c:'#E8322B'},{k:'시공',c:'#1A7AC4'}];
const SKMAP=Object.fromEntries(SKINDS.map(x=>[x.k,x.c]));
let SKIND=ls.get('skind','시공'); if(!SKMAP[SKIND]) SKIND='시공';
let SEL_ROW=null;                                 /* 번호를 눌러 고른 공정 줄 */
let SNEW=null;                                    /* 골라 둔 빈 칸 — 색을 눌러야 일정이 생깁니다 {r,s,e} */
/* 색 이름은 사장님이 고칠 수 있습니다 (바탕 이름은 그대로 두고 보이는 글자만 바꿉니다) */
const kindLabel=k=>((S.company&&S.company.kinds&&S.company.kinds[k])||k);
function kindPal(id,cur){
  return SKINDS.map(x=>`<span class="sw${cur===x.k?' on':''}">
    <button class="swdot" data-act="schedKind" data-k="${x.k}"${id?` data-id="${esc(id)}"`:''} title="이 색으로 ${esc(kindLabel(x.k))}"><i style="background:${x.c}"></i></button>
    <input class="swn" data-skn="${x.k}" value="${esc(kindLabel(x.k))}" size="${Math.max(2,kindLabel(x.k).length)}" title="눌러서 이름을 고칩니다">
  </span>`).join('');
}
const DEF_ROWS=['기초 공사','철거 공사','설비·방수','샤시공사','목공사','타일공사','도장공사','필름공사','도배공사','바닥공사','전기공사','가구공사','기타'];
const sBase=n=>String(n||'').replace(/\s*\d+\s*차$/,'').trim();
let SCHED_SX=0;                                  /* 표를 좌우로 민 자리를 지켜 둡니다 */
document.addEventListener('scroll',ev=>{ if(ev.target?.classList?.contains('sh-scroll')) SCHED_SX=ev.target.scrollLeft; },true);

/* 예전 자료를 줄(공정) + 막대(일정)로 옮깁니다 — 한 번만 */
function ensureRows(p,view){
  if(!p) return [];
  if(view) return p.rows||[];
  if(!Array.isArray(p.rows)||!p.rows.length){
    const rows=[], map={};
    (p.tasks||[]).forEach(t=>{
      const key=(t.proc&&PMAP[t.proc]?PMAP[t.proc].n:t.proc)||sBase(t.name)||'공정';
      if(!(key in map)){ map[key]=rows.length; rows.push(key); }
      t.row=map[key]; if(!t.kind) t.kind='시공';
    });
    p.rows = rows.length?rows:DEF_ROWS.slice();
    saveProj(p);
  }
  let fix=false;
  (p.tasks||[]).forEach(t=>{
    if(typeof t.row!=='number'||t.row<0||t.row>=p.rows.length){ t.row=0; fix=true; }
    if(!SKMAP[t.kind]){ t.kind='시공'; fix=true; }
  });
  if(fix) saveProj(p);
  return p.rows;
}
/* 표에 보일 기간 (시작일 · 며칠) */
function schedWin(p,view){
  const r=projRange(p);
  /* 고객 화면은 일정이 있는 칸만 — 앞뒤 빈 날짜는 안 보입니다 */
  if(view) return r ? {s:r.from, n:Math.max(1,Math.min(400,Math.round((r.to-r.from)/DAY)+1))} : {s:dnum(today()),n:1};
  let s=p.schedStart?dnum(p.schedStart):null;
  if(!s) s=(r?r.from:dnum(today()))-2*DAY;
  let n=+p.schedDays||0;
  if(!n) n=r?Math.round((r.to-s)/DAY)+3:33;
  n=Math.max(7,Math.min(150,n));
  if(!view && (p.schedStart!==dstr(s) || +p.schedDays!==n)){ p.schedStart=dstr(s); p.schedDays=n; saveProj(p); }
  return {s,n};
}
const sWd=w=>w===0?' sun':w===6?' sat':'';
/* 이름 칸 폭 — 한글·한자·가나는 두 칸으로 셉니다 */
const labSize = n => Math.max(4, Math.round([...String(n||'')].reduce((a,c)=>a+(/[ᄀ-ᇿ⺀-鿿가-힯＀-｠]/.test(c)?1.35:0.85),0))+1);
/* 이 칸에서 시작하는 막대들 */
function schedBarsAt(p,ri,ci,W,view){
  let h='';
  (p.tasks||[]).forEach(t=>{
    if((t.row|0)!==ri) return;
    const a=dnum(t.start); if(!a) return;
    const b=dnum(t.end)||a;
    const s=Math.round((a-W.s)/DAY), e=Math.round((b-W.s)/DAY);
    if(e<0||s>W.n-1) return;
    const s2=Math.max(0,s), e2=Math.min(W.n-1,e);
    if(s2!==ci) return;
    const w=e2-s2+1, col=SKMAP[t.kind]||SKMAP['시공'];
    /* 이름은 같은 줄의 다음 일정 앞까지만 — 글자가 겹치지 않게 합니다 */
    let lim=W.n;
    (p.tasks||[]).forEach(x=>{
      if(x.id===t.id||(x.row|0)!==ri) return;
      const xa=dnum(x.start); if(!xa) return;
      const xs=Math.round((xa-W.s)/DAY);
      if(xs>s2 && xs<lim) lim=xs;
    });
    const lw=Math.max(1,Math.min(lim,W.n)-s2);
    const past=b<dnum(today());
    const tip=[t.name||'일정',taskDateText(t),t.worker||'',t.memo||''].filter(Boolean).join(' · ');
    h+=`<button class="bar${SEL_TASK===t.id?' on':''}${past?' done':''}" style="width:calc(${w*100}% + ${w-1}px);background:${col}" data-act="${view?'vTask':'selTask'}" data-id="${esc(t.id)}" title="${esc(tip)}"></button>`;
    h+= view
      ? (t.name&&VSEL_TASK===t.id?`<span class="lab vlab">${esc(t.name)}</span>`:'')
      : `<input class="lab${SEL_TASK===t.id?' on':''}" style="--bw:calc(${lw*100}% + ${lw-1}px)" value="${esc(t.name||'')}" data-slab="${esc(t.id)}" size="${labSize(t.name)}" placeholder="업체" title="${esc(t.name||'업체 이름을 적습니다')}">`;
  });
  return h;
}
/* 표 전체 */
function schedTable(p,view){
  const rows=ensureRows(p,view), W=schedWin(p,view);
  const D=[...Array(W.n)].map((_,i)=>{ const d=new Date(W.s+i*DAY); return {i,d,wd:d.getDay(),key:dstr(d)}; });
  const tk=today();
  let h='<colgroup><col class="cno"><col class="cname">'+D.map(()=>'<col class="cday">').join('')+'</colgroup>';
  h+='<tr><th class="hcorner" rowspan="2" colspan="2">공 정 내 용</th>'+D.map(x=>
    `<th class="hday${sWd(x.wd)}${x.key===tk?' tdy':''}${x.key===SEL_DAY?' seld':''}" data-act="selDay" data-d="${x.key}" title="${esc(fmtDay(x.key))}">${x.i===0||x.d.getDate()===1?(x.d.getMonth()+1)+'.'+x.d.getDate():x.d.getDate()}</th>`).join('')+'</tr>';
  h+='<tr>'+D.map(x=>`<th class="hwd${sWd(x.wd)}${x.key===SEL_DAY?' seld':''}" data-act="selDay" data-d="${x.key}">${WD[x.wd]}</th>`).join('')+'</tr>';
  let n=0;
  (rows.length?rows:['']).forEach((nm,ri)=>{
    const num=String(nm||'').trim()?++n:'';
    h+=`<tr${!view&&SEL_ROW===ri?' class="rowon"':''}><td class="no${!view&&SEL_ROW===ri?' on':''}"${view?'':` data-rno="${ri}" title="끌어서 줄 순서를 바꿉니다 · 누르면 이 줄을 고릅니다"`}>${num}</td><td class="nm">${view
      ? `<span class="nmv">${esc(nm||'')}</span>`
      : `<span class="nmwrap"><input id="srow-${ri}" value="${esc(nm||'')}" data-srow="${ri}" placeholder="공정 이름"></span>`}</td>`;
    h+=D.map(x=>`<td class="cell${sWd(x.wd)}${x.key===SEL_DAY?' seld':''}" data-r="${ri}" data-c="${x.i}">${schedBarsAt(p,ri,x.i,W,view)}</td>`).join('');
    h+='</tr>';
  });
  return '<table class="sh">'+h+'</table>';
}
/* 색 고르기 · 기간 */
function schedTools(p){
  const W=schedWin(p);
  const sel=(p.tasks||[]).find(x=>x.id===SEL_TASK);
  return `<div class="panel-h sh-tools no-print">
    <span class="small muted" style="font-weight:600">${sel?'이 일정 색':'새 일정 색'}</span>
    <div class="pal">${kindPal('',sel?sel.kind:SKIND)}</div>
    <span class="spacer"></span>
    <label class="row small" style="gap:5px">시작<input class="f sm" type="date" data-act-change="schedFrom" value="${dstr(W.s)}" style="width:auto"></label>
    <label class="row small" style="gap:5px">일수<input class="f sm" type="number" min="7" max="150" data-act-change="schedDays" value="${W.n}" style="width:70px"></label>
  </div>`;
}
/* 고른 막대 고치기 (사진 · 보내기도 여기 있습니다) */
function schedTaskPanel(p){
  const t=(p.tasks||[]).find(x=>x.id===SEL_TASK); if(!t) return '';
  const ti=(p.tasks||[]).indexOf(t);
  const nph=(p.files||[]).filter(f=>f.taskId===t.id && !isCostShot(f)).length;
  const fd=taskFolder(p,t.id), shots=taskPhotos(p,t.id);
  return `<div class="panel-b sbar no-print"><div class="sbox">
      <div class="sbox-r">
        <b class="sbox-t"><i class="kd" style="background:${SKMAP[t.kind]||SKMAP['시공']}"></i>${esc((p.rows||[])[t.row|0]||'공정')}</b>
        <input class="f sm sbox-nm" data-bind="task:${ti}:name" value="${esc(t.name||'')}" placeholder="업체 이름">
        <input class="f sm sbox-d" type="date" data-bind="task:${ti}:start" value="${esc(t.start||'')}">
        <span class="muted">~</span>
        <input class="f sm sbox-d" type="date" data-bind="task:${ti}:end" value="${esc(t.end||'')}" min="${esc(t.start||'')}">
        <button class="btn ghost sm danger" data-act="delTask" data-ti="${ti}">✕ 지우기</button>
        <button class="btn ghost sm" data-act="selTask" data-id="">닫기</button>
      </div>
      <div class="sbox-r">
        <input class="f sm sbox-m" data-bind="task:${ti}:memo" value="${esc(t.memo||'')}" placeholder="메모">
        <label class="row small" style="gap:6px">사진 폴더
          <select class="f sm" data-act-change="schedFolder" data-id="${esc(t.id)}" style="width:auto;max-width:200px">
            <option value="">없음</option>
            ${(p.folders||[]).map(x=>`<option value="${x.id}" ${fd&&fd.id===x.id?'selected':''}>${esc(folderTitle(p,x))} (${filesInFolder(p,x.id).length}장)</option>`).join('')}
            <option value="__new">✚ 새 폴더 만들기…</option>
          </select></label>
        <button class="btn sm" data-act="taskPhoto" data-ti="${ti}">📷 사진 올리기</button>
        <button class="btn sm" data-act="sendTask" data-tid="${esc(t.id)}">📨 보내기</button>
      </div>
      ${shots.length?`<div class="sbox-r shots-row">${shots.map(f=>`<span class="tshot"><a href="${esc(f.url)}" target="_blank" rel="noopener"><img src="${esc(f.url)}" alt="${esc(f.name)}" loading="lazy"></a><span class="tshot-x" data-act="delPlan" data-fid="${esc(f.id)}" role="button" title="이 사진을 지웁니다" aria-label="사진 지우기">✕</span></span>`).join('')}
        <span class="muted small">${fd?esc(folderTitle(p,fd))+' · ':''}${shots.length}장</span></div>`
        :'<p class="muted small" style="margin:0">사진 폴더를 고르거나 <b>📷 사진 올리기</b>로 넣으면 여기에 보입니다.</p>'}
    </div></div>`;
}
/* 표만 다시 그립니다 (글 쓰던 자리를 지킵니다) */
function repaintSched(){
  const sc=document.querySelector('.sh-scroll'), p=curProj();
  if(!sc||!p) return;
  const x=sc.scrollLeft; sc.innerHTML=schedTable(p); sc.scrollLeft=x;
  const hd=sc.closest('.panel')?.querySelector('.panel-h'), r=projRange(p);
  if(hd){
    const bd=hd.querySelector('.badge'); if(bd) bd.textContent='진행률 '+projProgress(p)+'%';
    const rg=hd.querySelector('.muted.small'); if(rg) rg.textContent = r? dstr(r.from)+' ~ '+dstr(r.to)+' · '+(Math.round((r.to-r.from)/DAY)+1)+'일' : '아직 일정이 없습니다';
  }
}
function renumberSched(){
  const tb=document.querySelector('.sh'); if(!tb) return;
  let n=0;
  tb.querySelectorAll('tr').forEach(tr=>{
    const no=tr.querySelector('td.no'), inp=tr.querySelector('input[data-srow]');
    if(!no||!inp) return;
    no.textContent = inp.value.trim()? ++n : '';
  });
}
/* 줄 넣기 · 빼기 */
function schedRowAdd(ri){
  const p=curProj(); if(!p) return; ensureRows(p);
  p.rows.splice(ri+1,0,'');
  (p.tasks||[]).forEach(t=>{ if((t.row|0)>ri) t.row++; });
  saveProj(p); render();
  setTimeout(()=>document.querySelector('.sh input[data-srow="'+(ri+1)+'"]')?.focus(),70);
}
async function schedRowDel(ri){
  const p=curProj(); if(!p) return; ensureRows(p);
  if(p.rows.length<=1){ toast('마지막 줄은 지울 수 없습니다'); return; }
  const n=(p.tasks||[]).filter(t=>(t.row|0)===ri).length;
  if(!await askConfirm({title:`“${p.rows[ri]||'이름 없는 줄'}” 줄을 지울까요?`,
      lines:n?[`이 줄에 들어 있는 일정 ${n}개도 함께 지워집니다`]:[], ok:'네, 지웁니다', cancel:'아니요', danger:true})) return;
  p.tasks=(p.tasks||[]).filter(t=>(t.row|0)!==ri).map(t=>((t.row|0)>ri?{...t,row:t.row-1}:t));
  p.rows.splice(ri,1); SEL_TASK=''; SEL_ROW=null; saveProj(p); render();
}
/* 공정 이름 칸을 누르면 날짜처럼 그 줄에 색이 깔립니다 */
document.addEventListener('toggle',ev=>{
  if(ev.target&&ev.target.id==='siteBox') ls.set('siteInfoOpen', ev.target.open?'1':'0');
},true);
document.addEventListener('focusin',ev=>{
  if(window.__viewerMode) return;
  const el=ev.target;
  if(!el||!el.dataset||el.dataset.srow===undefined) return;
  const ri=+el.dataset.srow;
  if(SEL_ROW===ri) return;
  SEL_ROW=ri; SEL_TASK=''; SEL_DAY=null;
  render();
});
/* 표 밖을 누르면 고른 것이 풀립니다 */
document.addEventListener('click',ev=>{
  if(window.__viewerMode) return;
  if(!document.querySelector('.sh')) return;
  const t=ev.target;
  if(!t.closest) return;
  if(t.closest('.sh')||t.closest('.sbar')||t.closest('.dayp')||t.closest('.sh-tools')||t.closest('.rowtools')
     ||t.closest('.modal')||t.closest('[data-act]')||t.closest('input')||t.closest('select')||t.closest('textarea')) return;
  SNEW=null;
  if(SEL_TASK||SEL_DAY||SEL_ROW!=null){ SEL_TASK=''; SEL_DAY=null; SEL_ROW=null; render(); }
});
/* 줄 순서 바꾸기 (번호 칸을 끌어서) */
function moveRow(i,j){
  const p=curProj(); if(!p) return; ensureRows(p);
  if(i===j||i<0||j<0||i>=p.rows.length||j>=p.rows.length) return;
  const nm=p.rows.splice(i,1)[0]; p.rows.splice(j,0,nm);
  (p.tasks||[]).forEach(t=>{ let r=t.row|0;
    if(r===i) r=j;
    else if(i<j && r>i && r<=j) r--;
    else if(i>j && r>=j && r<i) r++;
    t.row=r; });
  SEL_ROW=j; saveProj(p); render();
}
let RDRAG=null;
function paintRDrag(){
  document.querySelectorAll('.sh tr.rdrag,.sh tr.rdrop').forEach(x=>x.classList.remove('rdrag','rdrop'));
  if(!RDRAG) return;
  const row=n=>document.querySelector('.sh td.no[data-rno="'+n+'"]')?.parentElement;
  row(RDRAG.from)?.classList.add('rdrag');
  if(RDRAG.to!==RDRAG.from) row(RDRAG.to)?.classList.add('rdrop');
}
document.addEventListener('pointerdown',ev=>{
  if(window.__viewerMode) return;
  const td=ev.target.closest?.('.sh td.no'); if(!td||td.dataset.rno===undefined) return;
  RDRAG={from:+td.dataset.rno,to:+td.dataset.rno,moved:false};
  paintRDrag(); ev.preventDefault();
});
document.addEventListener('pointermove',ev=>{
  if(!RDRAG) return;
  const tr=document.elementFromPoint(ev.clientX,ev.clientY)?.closest?.('.sh tr');
  const no=tr?.querySelector('td.no[data-rno]'); if(!no) return;
  const to=+no.dataset.rno;
  if(!isNaN(to)&&to!==RDRAG.to){ RDRAG.to=to; RDRAG.moved=true; paintRDrag(); }
});
document.addEventListener('pointerup',()=>{
  if(!RDRAG) return;
  const d=RDRAG; RDRAG=null; paintRDrag();
  if(d.moved&&d.to!==d.from) moveRow(d.from,d.to);
  else { SEL_ROW=(SEL_ROW===d.from)?null:d.from; if(SEL_ROW!=null){ SEL_TASK=''; SEL_DAY=null; } render(); }
});
/* 고른 일정은 Del 로 지웁니다 */
document.addEventListener('keydown',ev=>{
  if(window.__viewerMode) return;
  if(ev.key!=='Delete'&&ev.key!=='Backspace') return;
  if(!SEL_TASK||!document.querySelector('.sh')) return;
  const a=document.activeElement, inField=a&&/INPUT|TEXTAREA|SELECT/.test(a.tagName);
  const emptyLab=inField&&a.classList.contains('lab')&&a.dataset.slab===SEL_TASK&&!a.value;
  if(inField&&!emptyLab) return;
  const p=curProj(); if(!p) return;
  const i=(p.tasks||[]).findIndex(x=>x.id===SEL_TASK); if(i<0) return;
  ev.preventDefault();
  p.tasks.splice(i,1); SEL_TASK=''; saveProj(p); render(); toast('일정을 지웠습니다');
});
/* 이 칸에 이미 들어 있는 일정 */
function barCover(p,r,ci,W){
  return (p.tasks||[]).find(t=>{
    if((t.row|0)!==r) return null;
    const a=dnum(t.start); if(!a) return null;
    const b=dnum(t.end)||a;
    const s=Math.round((a-W.s)/DAY), e=Math.round((b-W.s)/DAY);
    return ci>=s&&ci<=e;
  })||null;
}
/* 칸을 끌어서 새 일정 만들기 */
let SDRAG=null, SJUST=false;
function paintSDrag(){
  document.querySelectorAll('.sh td.cell.drag').forEach(x=>x.classList.remove('drag'));
  if(!SDRAG) return;
  const s=Math.min(SDRAG.a,SDRAG.b), e=Math.max(SDRAG.a,SDRAG.b);
  for(let i=s;i<=e;i++) document.querySelector('.sh td.cell[data-r="'+SDRAG.r+'"][data-c="'+i+'"]')?.classList.add('drag');
}
/* 빈 칸을 골라만 둡니다 — 색을 눌러야 일정이 생깁니다 */
function markNew(r,s,e){
  const p=curProj(); if(!p) return;
  ensureRows(p); const W=schedWin(p);
  let a=Math.min(s,e), b=Math.max(s,e);
  /* 이미 일정이 있으면 덮어쓰지 않고 그 일정을 고릅니다 */
  const hit=barCover(p,r,a,W);
  if(hit){ SNEW=null; SEL_TASK=hit.id; SEL_DAY=null; SEL_ROW=null; render(); return; }
  for(let i=a+1;i<=b;i++){ if(barCover(p,r,i,W)){ b=i-1; break; } }
  SNEW={r,s:dstr(W.s+a*DAY),e:dstr(W.s+b*DAY)};
  /* 눌러 둔 다른 것이 있을 때만 화면을 고칩니다 */
  if(SEL_TASK||SEL_DAY||SEL_ROW!=null){ SEL_TASK=''; SEL_DAY=null; SEL_ROW=null; render(); }
}
/* 골라 둔 빈 칸에 그 색으로 일정을 만듭니다 */
function newBar(kind){
  const p=curProj(), d=SNEW; if(!p||!d) return;
  const t={id:uid(),row:d.r,proc:'',kind,name:'',start:d.s,end:d.e,worker:'',status:'예정',memo:''};
  p.tasks=p.tasks||[]; p.tasks.push(t); SNEW=null; SEL_TASK=t.id; SEL_DAY=null; SEL_ROW=null; saveProj(p); render();
  setTimeout(()=>{ const el=document.querySelector('.sh .lab[data-slab="'+t.id+'"]'); if(el){ el.focus(); el.select?.(); } },70);
}
document.addEventListener('pointerdown',ev=>{
  if(window.__viewerMode) return;
  const td=ev.target.closest?.('.sh td.cell'); if(!td) return;
  if(ev.target.closest('.bar')||ev.target.closest('.lab')) return;
  if(ev.pointerType==='touch') return;                 /* 손가락은 표를 밀 수 있게 둡니다 */
  SDRAG={r:+td.dataset.r,a:+td.dataset.c,b:+td.dataset.c};
  paintSDrag(); ev.preventDefault();
});
document.addEventListener('pointermove',ev=>{
  if(!SDRAG) return;
  const td=document.elementFromPoint(ev.clientX,ev.clientY)?.closest?.('.sh td.cell');
  if(td && +td.dataset.r===SDRAG.r && +td.dataset.c!==SDRAG.b){ SDRAG.b=+td.dataset.c; paintSDrag(); }
});
document.addEventListener('pointerup',()=>{
  if(!SDRAG) return;
  const d=SDRAG; SDRAG=null;
  document.querySelectorAll('.sh td.cell.drag').forEach(x=>x.classList.remove('drag'));
  SJUST=true; setTimeout(()=>{ SJUST=false; },400);
  markNew(d.r,d.a,d.b);
});
document.addEventListener('click',ev=>{                /* 한 번 누르면 그 칸을 골라 둡니다 */
  if(window.__viewerMode||SJUST||SDRAG) return;
  const td=ev.target.closest?.('.sh td.cell'); if(!td) return;
  if(ev.target.closest('.bar')||ev.target.closest('.lab')) return;
  markNew(+td.dataset.r,+td.dataset.c,+td.dataset.c);
});
const DAYW=34;               // 하루 한 칸의 너비(px)
/* 10월 20일(월) 처럼 읽기 쉬운 날짜 */
function fmtDay(k){ const ms=dnum(k); if(!ms) return String(k||''); const d=new Date(ms); return (d.getMonth()+1)+'월 '+d.getDate()+'일('+WD[d.getDay()]+')'; }
function taskDateText(t){ const s=fmtDay(t.start), e=(t.end&&t.end!==t.start)?fmtDay(t.end):''; return e?s+' ~ '+e:s; }
/* 작업자에게 보낼 문구 (현장 주소 · 날짜가 들어갑니다) */
function taskMsg(p,t){
  const L=['['+siteName(p)+'] '+(t.name||'작업')];
  L.push('날짜: '+taskDateText(t));
  if(p.address) L.push('현장 주소: '+p.address);
  if(t.worker) L.push('담당: '+t.worker);
  if(t.memo) L.push('메모: '+t.memo);
  if(p.note) L.push('안내사항: '+p.note);
  if(p.share?.on) L.push('일정 보기: '+shareUrl(p));
  return L.join('\n');
}
function dayMsg(p,key,items){
  const L=['['+siteName(p)+'] '+fmtDay(key)+' 작업'];
  if(p.address) L.push('현장 주소: '+p.address);
  items.forEach(t=>L.push('· '+(t.name||'')+(t.worker?' / '+t.worker:'')+(t.memo?' — '+t.memo:'')));
  if(p.note) L.push('안내사항: '+p.note);
  if(p.share?.on) L.push('일정 보기: '+shareUrl(p));
  return L.join('\n');
}
async function copyText(s,msg){
  if(!s){ toast('복사할 내용이 없습니다'); return; }
  try{ await navigator.clipboard.writeText(s); toast(msg||'복사했습니다'); }
  catch{ prompt('이 내용을 복사해서 보내세요',s); }
}
/* 보내기 창: 전체·주소만·날짜만 따로 복사하거나 바로 보낼 수 있습니다 */
function openSendMsg({title,text,addr='',date=''}){
  const box=document.createElement('div'); box.className='modal';
  box.innerHTML='<div class="modal-b ask" style="max-width:440px">'
    +'<h3>'+esc(title)+'</h3>'
    +'<textarea class="f" id="sm-t" rows="7" style="font-size:13px;line-height:1.55">'+esc(text)+'</textarea>'
    +'<div class="row" style="gap:6px;flex-wrap:wrap">'
      +(addr?'<button class="btn sm" data-c="addr">주소만 복사</button>':'')
      +(date?'<button class="btn sm" data-c="date">날짜만 복사</button>':'')
    +'</div>'
    +'<div class="row" style="justify-content:flex-end;margin-top:6px">'
      +'<button class="btn" data-x="no">닫기</button>'
      +'<button class="btn" data-c="all">전체 복사</button>'
      +(navigator.share?'<button class="btn pri" data-x="share">문자·카톡으로 보내기</button>':'')
    +'</div></div>';
  const close=()=>{ box.remove(); document.removeEventListener('keydown',key); };
  const key=e=>{ if(e.key==='Escape') close(); };
  box.addEventListener('click',async e=>{
    const c=e.target.closest('[data-c]'), x=e.target.closest('[data-x]');
    if(c){ const k=c.dataset.c, now=box.querySelector('#sm-t').value;
      await copyText(k==='addr'?addr:k==='date'?date:now, k==='addr'?'현장 주소를 복사했습니다':k==='date'?'날짜를 복사했습니다':'복사했습니다');
      return; }
    if(x){ if(x.dataset.x==='share'){ try{ await navigator.share({text:box.querySelector('#sm-t').value}); }catch{} }
      close(); return; }
    if(e.target===box) close();
  });
  document.addEventListener('keydown',key);
  document.body.appendChild(box);
}
function sendTaskById(id){
  const p=curProj(); const t=(p?.tasks||[]).find(x=>x.id===id); if(!t) return;
  openSendMsg({title:(t.name||'작업')+' 보내기',text:taskMsg(p,t),addr:p.address||'',date:taskDateText(t)});
}
function sendDayMsg(key){
  const p=curProj(); if(!p||!key) return;
  const items=(p.tasks||[]).filter(t=>onDay(t,key));
  openSendMsg({title:fmtDay(key)+' 작업 보내기',text:dayMsg(p,key,items),addr:p.address||'',date:fmtDay(key)});
}
const WD=['일','월','화','수','목','금','토'];
let SEL_DAY=null;
const LINE_VENDOR={};        // 공정별로 고른 업체 (자재 목록 좁히기)
const LINE_SYNC={}, MAT_SYNC={};            // 눌러서 펼쳐 본 날짜
const onDay=(t,key)=>{ const s=dnum(t.start),e=dnum(t.end),d=dnum(key); return s&&e&&d>=s&&d<=e; };
function ganttBars(tasks,r,sel,selKey){
  if(!r) return '';
  const span=Math.max(1,(r.to-r.from)/DAY+1), t0=dnum(today());
  /* 같은 공정은 몇 차수든 한 줄로 모읍니다 (창호·샷시 / 창호·샷시 2차 → 한 줄) */
  const baseName=n=>String(n||'').replace(/\s*\d+\s*차$/,'').trim();
  const keyOf=t=>t.proc||baseName(t.name)||t.id;
  const groups=new Map();
  tasks.filter(t=>dnum(t.start)&&dnum(t.end)).forEach(t=>{
    const k=keyOf(t);
    if(!groups.has(k)) groups.set(k,{k,name:baseName(t.name)||t.name,items:[]});
    groups.get(k).items.push(t);
  });
  /* 고른 공정의 기간 — 그 날짜들만 다른 색으로 보여줍니다 */
  const one=selKey?tasks.find(t=>t.id===selKey&&dnum(t.start)):null;
  const pick=one?{k:keyOf(one),name:baseName(one.name)||one.name,items:[one]}
    :(selKey?[...groups.values()].find(g=>g.k===selKey):null);
  const PICKACT=window.__viewerMode?'vTask':'selTask';
  const inPick=ms=>!!pick&&pick.items.some(t=>{const a=dnum(t.start),b=dnum(t.end)||a; return ms>=a&&ms<=b;});
  const days=[...Array(span)].map((_,i)=>{ const ms=r.from+i*DAY, d=new Date(ms); return {ms,key:dstr(ms),d}; });
  const head=`<div class="g-row g-head"><span class="g-name">날짜</span><span class="g-track" style="width:${span*DAYW}px">${
    days.map(x=>`<button class="g-day${x.key===today()?' today':''}${x.key===sel?' sel':''}${inPick(x.ms)?' inr':''}${x.d.getDay()===0?' sun':x.d.getDay()===6?' sat':''}" style="left:${(x.ms-r.from)/DAY*DAYW}px;width:${DAYW}px" data-act="selDay" data-d="${x.key}" title="${x.key}">
      <b>${x.d.getDate()}</b><i>${WD[x.d.getDay()]}</i></button>`).join('')}</span></div>`;
  const now=(t0>=r.from&&t0<=r.to)?`<span class="g-now" style="left:${(t0-r.from)/DAY*DAYW}px;width:${DAYW}px"></span>`:'';
  const selm=sel&&dnum(sel)>=r.from&&dnum(sel)<=r.to?`<span class="g-sel" style="left:${(dnum(sel)-r.from)/DAY*DAYW}px;width:${DAYW}px"></span>`:'';
  /* 고른 공정의 기간만큼 세로로 띠를 깔아 어느 날짜인지 한눈에 보이게 합니다 */
  let pinm='';
  if(pick&&pick.items.length){
    const a=Math.max(Math.min(...pick.items.map(t=>dnum(t.start))), r.from);
    const b=Math.min(Math.max(...pick.items.map(t=>dnum(t.end)||dnum(t.start))), r.to);
    if(b>=a) pinm=`<span class="g-pin" style="left:${(a-r.from)/DAY*DAYW}px;width:${((b-a)/DAY+1)*DAYW}px"></span>`;
  }
  const rows=[...groups.values()].map(g=>{
    const onG=!!pick&&pick.k===g.k;
    /* 한 줄 안에 차수별 막대를 나란히, 메모는 그 막대 옆에 */
    const bars=g.items.map(t=>{
      const s=(dnum(t.start)-r.from)/DAY, w=Math.max(1,(dnum(t.end)-dnum(t.start))/DAY+1), st=t.status||'예정';
      /* 막대 안에는 적어 둔 메모만 보여줍니다 */
      const inBar = t.memo || '';
      return `<button class="g-bar ${st==='완료'?'done':st==='진행'?'now':''}${one&&one.id===t.id?' pickd':''}" style="left:${s*DAYW}px;width:${w*DAYW}px" data-act="${PICKACT}" data-id="${esc(t.id)}" title="${esc(t.name)} · ${esc(t.start)} ~ ${esc(t.end)}${t.memo?' · '+esc(t.memo):''} · ${esc(t.worker||'담당 미정')} — 눌러서 날짜 보기"><b>${esc(inBar)}</b></button>`;
    }).join('');
    return `<div class="g-row${onG?' on':''}"><button class="g-name g-pick${onG?' on':''}" data-act="${PICKACT}" data-id="${esc(g.k)}" title="${esc(g.name)} — 눌러서 이 공정 기간 보기">${esc(g.name)}</button>
      <span class="g-track" style="width:${span*DAYW}px">${now}${selm}${pinm}${bars}</span></div>`;
  }).join('');
  /* 공정(막대)을 누르든 날짜를 누르든, 그 날짜를 글자로 보여줍니다 */
  const info=pick
    ? `<div class="g-info on"><b>${esc(pick.name)}</b>${pick.items.map(t=>esc(taskDateText(t))+(t.memo?' · '+esc(t.memo):'')).join(' / ')}</div>`
    : sel ? `<div class="g-info on"><b>${esc(fmtDay(sel))}</b></div>`
    : `<div class="g-info">공정 이름이나 막대, 날짜를 누르면 그 날짜가 여기에 보입니다</div>`;
  return `${info}<div class="gantt-scroll">${head}${rows}</div>`;
}
let SEL_TASK='';
function ganttHTML(p,r){ return ganttBars(p.tasks||[],r,SEL_DAY,SEL_TASK); }
let VSEL_TASK='';
/* 공유 화면: 고른 작업 하나의 사진과 안내를 보여줍니다 */
function vTaskPanel(payload){
  if(!VSEL_TASK) return '';
  const t=(payload.tasks||[]).find(x=>x.id===VSEL_TASK); if(!t) return '';
  const files=payload.files||[];
  const mine=files.filter(f=>f.taskId===t.id);
  const imgs=mine.filter(f=>fileKind(f)==='img');
  const docs=mine.filter(f=>fileKind(f)!=='img');
  const idx=new Map(files.map((f,i)=>[f,i]));
  return `<div class="vtask">
    <div class="row"><b style="flex:1">${esc(t.name)}</b>
      <span class="badge${t.status==='완료'?'':' warn'}">${esc(t.status||'예정')}</span>
      <button class="btn ghost sm" data-act="vTask" data-id="">닫기</button></div>
    <div class="muted small">${esc(t.start||'')}${t.end&&t.end!==t.start?' ~ '+esc(t.end):''}${t.worker?' · '+esc(t.worker):''}</div>
    ${t.memo&&payload.showMemo!==false?`<p class="status" style="margin:10px 0 0">${esc(t.memo)}</p>`:''}
    ${imgs.length?`<div class="files" style="margin-top:10px">${imgs.map((f,i)=>`<figure class="file">
        <button class="thumb-btn" data-act="vShot" data-tid="${esc(t.id)}" data-i="${i}" aria-label="사진 크게 보기"><img src="${esc(f.url)}" alt="${esc(f.memo||f.name)}" loading="lazy"></button>
        <figcaption>${f.memo?`<b>${esc(f.memo)}</b>`:''}<span class="muted small">${esc(f.name)}</span></figcaption></figure>`).join('')}</div>`
      :'<p class="muted small" style="margin:10px 0 0">이 작업에 올라온 사진이 아직 없습니다.</p>'}
    ${docs.length?`<div class="files" style="margin-top:10px">${docs.map(f=>{const k=fileKind(f); return `<figure class="file">
        ${k==='glb'?`<button class="fi glb" data-act="view3d" data-i="${idx.get(f)}"><span>3D 보기</span></button>`
          :`<a class="fi" href="${esc(f.url)}" target="_blank" rel="noopener"><span>${KIND_LABEL[k]}</span></a>`}
        <figcaption><span class="muted small">${esc(f.name)}</span>
          <a class="btn sm" href="${esc(f.url)}" target="_blank" rel="noopener" download>${k==='pdf'?'열기':'내려받기'}</a></figcaption></figure>`;}).join('')}</div>`:''}
  </div>`;
}
function dayPanel(items,key,opts={}){
  if(!key) return '';
  const d=new Date(dnum(key));
  return `<div class="dayp">
    <div class="row"><b>${d.getMonth()+1}월 ${d.getDate()}일 (${WD[d.getDay()]}) 작업</b>
      <span class="muted small">${items.length?items.length+'건':'작업 없음'}</span>
      <span class="spacer"></span>${opts.send?`<button class="btn sm" data-act="sendDay" data-d="${esc(key)}" title="이 날 작업을 작업자에게 보내기">📨 이 날 보내기</button>`:''}<button class="btn ghost sm" data-act="selDay" data-d="">닫기</button></div>
    ${items.length?`<ul class="dayl">${items.map(({t,p})=>`<li${opts.pick?` class="pick${VSEL_TASK===t.id?' on':''}" data-act="vTask" data-id="${esc(t.id)}" role="button" tabindex="0"`:''}>
      <b>${p&&opts.showProject?esc(siteName(p))+' · ':''}${p&&p.rows?esc(p.rows[t.row|0]||''):''}${p&&p.rows&&t.name?' · ':''}${esc(t.name)}</b>
      ${t.worker?`<span class="muted">${esc(t.worker)}</span>`:''}
      <span class="muted small">${esc(t.start)}${t.end&&t.end!==t.start?' ~ '+esc(t.end):''}</span>
      ${opts.pick?`<span class="muted small pick-go">${VSEL_TASK===t.id?'▾ 열림':'사진·안내 보기 ›'}</span>`:''}
      ${t.memo&&opts.showMemo!==false&&!opts.pick?`<span class="small" style="flex-basis:100%">${esc(t.memo)}</span>`:''}
      ${opts.send?`<button class="btn ghost sm" data-act="sendTask" data-tid="${esc(t.id)}" title="이 작업만 보내기">📨 보내기</button>`:''}
    </li>`).join('')}</ul>`:'<p class="muted small" style="margin:8px 0 0">이 날은 잡힌 작업이 없습니다.</p>'}
  </div>`;
}
let MON_SEL='';
/* 전체 달력에서 그날 작업 — 현장 색으로 묶고, 여기서 바로 고칩니다 (공정 줄 이름은 못 고칩니다) */
function monthDayPanel(items,key){
  const d=new Date(dnum(key));
  const groups=[], map={};
  items.forEach(({t,p,pi})=>{ if(!map[p.id]){ map[p.id]={p,pi,items:[]}; groups.push(map[p.id]); } map[p.id].items.push(t); });
  return `<div class="dayp">
    <div class="row"><b>${d.getMonth()+1}월 ${d.getDate()}일 (${WD[d.getDay()]}) 작업</b>
      <span class="muted small">${groups.length?`현장 ${groups.length}곳 · ${items.length}건`:'작업 없음'}</span>
      <span class="spacer"></span><button class="btn ghost sm" data-act="selDay" data-d="">닫기</button></div>
    ${groups.length?groups.map(g=>`<div class="msite">
      <div class="msite-h c${g.pi%6}"><span class="ad">${esc(siteAddr(g.p))}</span><span class="cnt">공정 ${g.items.length}개</span></div>
      <ul class="jobs">${g.items.map((t,i)=>`<li${MON_SEL===t.id?' class="on"':''}>
        <button class="jpick" data-act="monTask" data-id="${esc(t.id)}" data-pid="${esc(g.p.id)}">
          <span class="jno">${i+1}</span>
          <i class="kd" style="background:${SKMAP[t.kind]||SKMAP['시공']}"></i>
          <span class="jproc">${esc((g.p.rows||[])[t.row|0]||'공정 없음')}</span>
          <span class="jkind">${esc(kindLabel(t.kind||'시공'))}</span>
          ${t.name?`<span class="muted">${esc(t.name)}</span>`:''}
          <span class="spacer"></span>
          <span class="muted small">${esc(taskDateText(t))}</span>
          <span class="muted small">${MON_SEL===t.id?'▾':'고치기 ›'}</span>
        </button>
        ${MON_SEL===t.id?monBox(g.p,t):''}
      </li>`).join('')}</ul>
    </div>`).join(''):'<p class="muted small" style="margin:10px 0 0">이 날은 잡힌 작업이 없습니다.</p>'}
  </div>`;
}
function monBox(p,t){
  const nph=(p.files||[]).filter(f=>f.taskId===t.id && !isCostShot(f)).length;
  const b=`mtask:${esc(p.id)}:${esc(t.id)}`;
  return `<div class="sbox mbox">
    <div class="sbox-r">
      <b class="sbox-t">${esc((p.rows||[])[t.row|0]||'공정')}</b>
      <div class="pal">${kindPal(t.id,t.kind)}</div>
    </div>
    <div class="sbox-r">
      <input class="f sm sbox-nm" data-bind="${b}:name" value="${esc(t.name||'')}" placeholder="업체 이름">
      <input class="f sm sbox-d" type="date" data-bind="${b}:start" value="${esc(t.start||'')}">
      <span class="muted">~</span>
      <input class="f sm sbox-d" type="date" data-bind="${b}:end" value="${esc(t.end||'')}" min="${esc(t.start||'')}">
      <button class="btn ghost sm danger" data-act="monDel" data-id="${esc(t.id)}" data-pid="${esc(p.id)}">✕ 지우기</button>
      <button class="btn ghost sm" data-act="monTask" data-id="">닫기</button>
    </div>
    <div class="sbox-r">
      <input class="f sm sbox-m" data-bind="${b}:memo" value="${esc(t.memo||'')}" placeholder="메모">
      <button class="btn sm" data-act="taskPhoto" data-tid="${esc(t.id)}">📷 사진${nph?' '+nph:''}</button>
      <button class="btn sm" data-act="sendTask" data-tid="${esc(t.id)}">📨 보내기</button>
    </div>
  </div>`;
}
function renderMonth(){
  const [y,m]=MONTH.split('-').map(Number);
  const first=new Date(y,m-1,1), start=new Date(first); start.setDate(1-first.getDay());
  const projs=[...S.projects.values()];
  const cells=[];
  for(let i=0;i<42;i++){
    const d=new Date(start); d.setDate(start.getDate()+i);
    const key=dstr(d), t=d.getTime();
    const items=[];
    projs.forEach((p,pi)=>(p.tasks||[]).forEach(task=>{ const s=dnum(task.start),e=dnum(task.end);
      if(s&&e&&t>=s&&t<=e) items.push({p,task,pi}); }));
    cells.push({d,key,items,other:d.getMonth()!==m-1});
  }
  const todayKey=today();
  return `<section class="panel">
    <div class="panel-h"><button class="btn sm" data-act="month" data-d="-1">‹</button>
      <b>${y}년 ${m}월</b><button class="btn sm" data-act="month" data-d="1">›</button>
      <span class="spacer"></span><button class="btn sm" data-act="month" data-d="0">이번 달</button></div>
    <div class="cal">
      ${['일','월','화','수','목','금','토'].map((d,i)=>`<div class="cal-h${i===0?' sun':i===6?' sat':''}">${d}</div>`).join('')}
      ${cells.map(c=>{
        const per=[], pm={};
        c.items.forEach(({p,pi})=>{ if(!pm[p.id]){ pm[p.id]={p,pi,n:0}; per.push(pm[p.id]); } pm[p.id].n++; });
        return `<div class="cal-d${c.other?' out':''}${c.key===todayKey?' today':''}${c.key===SEL_DAY?' sel':''}" data-act="selDay" data-d="${c.key}">
        <span class="cal-n">${c.d.getDate()}</span>
        ${per.slice(0,3).map(x=>`<span class="cal-s c${x.pi%6}" title="${esc(siteAddr(x.p))} · 공정 ${x.n}개"><b>${esc(siteAddr(x.p))}</b><span class="n">+${x.n}</span></span>`).join('')}
        ${per.length>3?`<span class="cal-i more">현장 +${per.length-3}</span>`:''}
      </div>`; }).join('')}
    </div>
    ${SEL_DAY?`<div class="panel-b" style="padding-top:12px">${monthDayPanel(
      projs.flatMap((p,pi)=>(p.tasks||[]).filter(t=>onDay(t,SEL_DAY)).map(t=>({t,p,pi}))),SEL_DAY)}</div>`:''}
    ${projs.length?`<div class="panel-b row small">${projs.map((p,i)=>`<span class="legend c${i%6}">${esc(siteAddr(p))}</span>`).join('')}</div>`:'<div class="empty">현장을 먼저 만들어주세요.</div>'}
  </section>`;
}

/* 공사 보고서 (인쇄 → PDF로 저장) */
const REPORT_CSS=`
#report{--r-ink:#1a1a1a;--r-mut:#5f6360;--r-line:#cfd3d0;background:#fff;color:var(--r-ink);max-width:794px;margin:0 auto;padding:40px;
  font-family:"IBM Plex Sans KR","Apple SD Gothic Neo","Malgun Gothic",sans-serif;font-size:12.5px;line-height:1.55;font-variant-numeric:tabular-nums}
#report h1{font-size:26px;margin:0 0 4px}
#report .r-sub{color:var(--r-mut);margin-bottom:20px}
#report h2{font-size:14px;margin:26px 0 8px;padding-bottom:5px;border-bottom:1px solid var(--r-ink)}
#report dl.r-kv{display:grid;grid-template-columns:90px 1fr 90px 1fr;gap:4px 10px;margin:0 0 6px;font-size:12px}
#report dl.r-kv dt{color:var(--r-mut)}#report dl.r-kv dd{margin:0}
#report table{width:100%;border-collapse:collapse;font-size:11.5px}
#report th{background:#f1f4f2;text-align:left;padding:6px 7px;border-top:1px solid var(--r-line);border-bottom:1px solid var(--r-line)}
#report td{padding:6px 7px;border-bottom:1px solid var(--r-line);vertical-align:top}
#report .done{color:var(--r-mut)}
#report ul.r-memo{margin:0;padding-left:18px}
#report ul.r-memo li{margin-bottom:5px}
#report .r-photos{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-top:8px}
#report figure{margin:0;break-inside:avoid;page-break-inside:avoid}
#report figure img{width:100%;aspect-ratio:4/3;object-fit:cover;border:1px solid var(--r-line)}
#report figcaption{font-size:10.5px;color:var(--r-mut);margin-top:3px;word-break:break-all}
#report .r-foot{margin-top:28px;text-align:center;color:var(--r-mut);font-size:11px}
@media print{@page{size:A4;margin:12mm} #report{padding:0;max-width:none}}`;
(()=>{ const st=document.createElement('style'); st.textContent=REPORT_CSS+
  '\n#reportStage{display:none}\n@media print{body.printing > *{display:none!important} body.printing #reportStage{display:block!important}}';
  document.head.appendChild(st); })();
function reportHTML(p,forZip){
  const co=S.company||{}, r=projRange(p), tasks=(p.tasks||[]).slice().sort((a,b)=>String(a.start||'').localeCompare(String(b.start||'')));
  const imgs=(p.files||[]).filter(f=>fileKind(f)==='img' && !isCostShot(f)), others=(p.files||[]).filter(f=>fileKind(f)!=='img' && !isCostShot(f));
  const safe=s=>String(s||'').replace(/[\\/:*?"<>|]/g,'_');
  const src=f=>{ if(!forZip) return f.url;
    const t=tasks.find(x=>x.id===f.taskId);
    return '사진/'+(t?safe(t.name)+'/':'')+(f.memo?safe(f.memo)+'_':'')+safe(f.name); };
  const body=`<article id="report">
    <h1>${esc(siteName(p))} 공사 보고서</h1>
    <div class="r-sub">${esc(co.name||'')}${co.phone?' · '+esc(co.phone):''} · 출력일 ${today()}</div>
    <dl class="r-kv">
      <dt>고객</dt><dd>${esc(p.client||'-')}</dd><dt>연락처</dt><dd>${esc(p.phone||'-')}</dd>
      <dt>현장</dt><dd>${esc(p.address||'-')}</dd><dt>상태</dt><dd>${esc(p.status||'준비')}</dd>
      <dt>착공</dt><dd>${esc(p.startedAt||'-')}</dd><dt>준공</dt><dd>${esc(p.endedAt||'-')}</dd>
      <dt>공사 기간</dt><dd>${r?`${dstr(r.from)} ~ ${dstr(r.to)} (${Math.round((r.to-r.from)/DAY)+1}일)`:'-'}</dd>
      <dt>진행률</dt><dd>${projProgress(p)}% (${tasks.filter(t=>t.status==='완료').length}/${tasks.length})</dd>
    </dl>
    ${p.note?`<p>${esc(p.note)}</p>`:''}

    <h2>공정 일정</h2>
    <table><thead><tr><th style="width:26px">No</th><th>작업</th><th style="width:170px">기간</th><th style="width:80px">담당</th><th style="width:52px">상태</th></tr></thead>
      <tbody>${tasks.map((t,i)=>`<tr class="${t.status==='완료'?'done':''}"><td>${i+1}</td><td>${esc(t.name)}</td>
        <td>${esc(t.start||'')}${t.end&&t.end!==t.start?' ~ '+esc(t.end):''}${t.start&&t.end?` (${Math.round((dnum(t.end)-dnum(t.start))/DAY)+1}일)`:''}</td>
        <td>${esc(t.worker||'-')}</td><td>${esc(t.status||'예정')}</td></tr>`).join('')||'<tr><td colspan="5">등록된 일정이 없습니다.</td></tr>'}</tbody></table>

    ${tasks.some(t=>t.memo)?`<h2>작업 지시사항</h2><ul class="r-memo">${tasks.filter(t=>t.memo).map(t=>`<li><b>${esc(t.name)}</b> (${esc(t.start||'')}${t.worker?' · '+esc(t.worker):''}) — ${esc(t.memo)}</li>`).join('')}</ul>`:''}

    ${imgs.length?(()=>{
      const groups=tasks.map(t=>({t,fs:imgs.filter(f=>f.taskId===t.id)})).filter(g=>g.fs.length);
      const rest=imgs.filter(f=>!f.taskId||!tasks.some(t=>t.id===f.taskId));
      const grid=fs=>`<div class="r-photos">${fs.map(f=>`<figure><img src="${esc(src(f))}" alt=""><figcaption>${f.memo?esc(f.memo)+'<br>':''}${esc(f.name)}</figcaption></figure>`).join('')}</div>`;
      return `<h2>현장 사진 ${imgs.length}장</h2>
        ${groups.map(g=>`<h3 style="font-size:12.5px;margin:12px 0 4px">${esc(g.t.name)} <span style="color:var(--r-mut);font-weight:400">${esc(g.t.start||'')}${g.t.worker?' · '+esc(g.t.worker):''} · ${g.fs.length}장</span></h3>${grid(g.fs)}`).join('')}
        ${rest.length?`<h3 style="font-size:12.5px;margin:12px 0 4px">${groups.length?'기타':'전체'} <span style="color:var(--r-mut);font-weight:400">${rest.length}장</span></h3>${grid(rest)}`:''}`;})():''}

    ${others.length?`<h2>도면 · 첨부 파일</h2><table><thead><tr><th>파일</th><th style="width:80px">종류</th><th style="width:70px">크기</th></tr></thead>
      <tbody>${others.map(f=>`<tr><td>${esc(f.name)}</td><td>${KIND_LABEL[fileKind(f)]}</td><td>${(f.size/1024/1024).toFixed(1)}MB</td></tr>`).join('')}</tbody></table>
      ${forZip?'<p class="r-sub">원본 파일은 이 ZIP의 “도면” 폴더에 있습니다.</p>':''}`:''}

    <div class="r-foot">${esc(co.name||'')}${co.phone?' · '+esc(co.phone):''}${co.address?' · '+esc(co.address):''}</div>
  </article>`;
  if(!forZip) return body;
  return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>${esc(siteName(p))} 공사 보고서</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+KR:wght@400;600;700&display=swap">
<style>body{margin:0;background:#eef0ed;padding:20px 0}${REPORT_CSS}</style></head><body>${body}
<p style="text-align:center;font-size:12px;color:#666">PDF로 저장하려면 이 파일을 브라우저에서 열고 Ctrl+P(맥은 ⌘P) → “PDF로 저장”을 고르세요.</p></body></html>`;
}
async function reportPdf(p){
  const old=document.getElementById('reportStage'); if(old) old.remove();
  const stage=document.createElement('div'); stage.id='reportStage'; stage.innerHTML=reportHTML(p,false);
  document.body.appendChild(stage); document.body.classList.add('printing');
  const imgs=[...stage.querySelectorAll('img')];
  await Promise.all(imgs.map(im=>im.complete?Promise.resolve():new Promise(r=>{im.onload=im.onerror=r;})));
  try{ window.print(); }catch{ toast('인쇄 창을 열지 못했습니다.'); }
  setTimeout(()=>{ document.body.classList.remove('printing'); stage.remove(); },800);
}

/* 공유 링크로 열었을 때 보이는 화면 (로그인 없음, 수정 불가) */
async function renderViewer(token){
  window.__viewerMode=true;
  const app=$('#app'); $('#tabs').hidden=true; const ts=$('#topSync'); if(ts) ts.hidden=true;
  app.innerHTML=`<div class="empty"><span class="spin"></span> 불러오는 중</div>`;
  const {url,key}=sbConf();
  let payload=null, err='', netFail=false;
  try{
    if(!window.supabase) throw new Error('lib');
    const client=window.supabase.createClient(url,key,{auth:{persistSession:false}});
    const {data,error}=await client.rpc('get_share',{p_token:token});
    if(error) throw error; payload=data;
  }catch(e){
    err=e?.message||String(e);
    netFail = err==='lib' || /fetch|network|load failed|timeout|offline/i.test(err) || !navigator.onLine;
  }
  if(!payload){
    app.innerHTML=`<div class="panel" style="max-width:520px;margin:6vh auto"><div class="empty">
      ${netFail?`<h2 style="margin-bottom:8px">잠시 연결이 안 됩니다</h2>
        <p>인터넷이 잠깐 끊겼거나 화면을 다 못 받았습니다.</p>
        <p class="small">카카오톡에서 열었다면 오른쪽 위 <b>···</b> 를 눌러
          <b>다른 브라우저로 열기</b>(사파리·크롬)를 골라보세요. 그러면 잘 열립니다.</p>
        <div class="row" style="justify-content:center;margin-top:12px">
          <button class="btn pri" data-act="vRetry">다시 열기</button></div>`
      :`<h2 style="margin-bottom:8px">링크를 열 수 없습니다</h2>
        <p>주소가 바뀌었거나 공유가 꺼졌을 수 있어요. 보내주신 분께 새 링크를 요청해주세요.</p>`}
      ${err&&err!=='lib'?`<p class="small muted" style="margin-top:10px">(${esc(err)})</p>`:''}
    </div></div>`;
    return; }
  window.__viewerPayload=payload;
  paintViewer();
}
function paintViewer(){
  const app=$('#app'), payload=window.__viewerPayload; if(!payload) return;
  if(payload.closed){
    app.innerHTML=`<div class="panel" style="max-width:520px;margin:6vh auto"><div class="empty">
      <h2 style="margin-bottom:8px">공사가 끝났습니다</h2>
      <p>${esc(payload.site?.name||'')}${payload.endedAt?` · ${esc(payload.endedAt)} 준공`:''}</p>
      <p class="small">그동안 협조해주셔서 감사합니다. 문의는 ${esc(payload.company?.name||'담당자')}${payload.company?.phone?` (${esc(payload.company.phone)})`:''}에게 연락해주세요.</p>
    </div></div>`; return;
  }
  const s=payload.site||{}, tasks=payload.tasks||[], files=payload.files||[];
  const r=tasks.length?{from:Math.min(...tasks.map(t=>dnum(t.start)).filter(Boolean)),to:Math.max(...tasks.map(t=>dnum(t.end)).filter(Boolean))}:null;
  const todayT=dnum(today());
  app.innerHTML=`<div class="stack viewer">
    <section class="panel"><div class="panel-b">
      <div class="eyebrow">공사 일정 안내</div>
      <h1 style="font-size:24px;margin:4px 0 6px">${esc(s.name||'현장')}</h1>
      <div class="muted small">${[s.address,s.client?s.client+' 님':''].filter(Boolean).map(esc).join(' · ')}</div>
      <div class="row" style="margin-top:12px">
        ${s.from?`<span class="badge">${esc(s.from)} ~ ${esc(s.to)}</span>`:''}
        <span class="badge">진행률 ${s.progress||0}%</span>
        ${payload.company?.name?`<span class="spacer"></span><span class="small muted">${esc(payload.company.name)}${payload.company.phone?' · '+esc(payload.company.phone):''}</span>`:''}
      </div>
      ${s.note?`<p class="status" style="margin-top:12px">${esc(s.note)}</p>`:''}
    </div></section>

    <section class="panel"><div class="panel-h"><h3>공정 일정</h3><span class="muted small">보기 전용입니다</span></div>
      ${r?`${(payload.rows||[]).length
        ?`<div class="sh-scroll">${schedTable({rows:payload.rows,tasks:tasks,schedStart:payload.schedStart,schedDays:payload.schedDays},true)}</div>`
        :`<div class="gantt">${ganttBars(tasks,r,SEL_DAY,VSEL_TASK)}</div>`}
      ${SEL_DAY?dayPanel(tasks.filter(t=>onDay(t,SEL_DAY)).map(t=>({t})),SEL_DAY,{showMemo:payload.showMemo,pick:true}):''}
      ${vTaskPanel(payload)}`
      :'<div class="panel-b"><p class="muted small" style="margin:0">아직 등록된 일정이 없습니다.</p></div>'}
      ${r&&!SEL_DAY?'<div class="panel-b"><p class="muted small" style="margin:0">날짜를 누르면 그날 작업과 사진을 볼 수 있습니다.</p></div>':''}
    </section>

    ${files.length?(()=>{
      const card=(f,i)=>{ const k=fileKind(f); return `<figure class="file">
        ${k==='img'?`<a href="${esc(f.url)}" target="_blank" rel="noopener"><img src="${esc(f.url)}" alt="${esc(f.name)}" loading="lazy"></a>`
          :k==='glb'?`<button class="fi glb" data-act="view3d" data-i="${i}"><span>3D 보기</span></button>`
          :`<a class="fi" href="${esc(f.url)}" target="_blank" rel="noopener"><span>${KIND_LABEL[k]}</span></a>`}
        <figcaption>${f.memo?`<b>${esc(f.memo)}</b>`:''}<span class="muted small" title="${esc(f.name)}">${esc(f.name)}</span>
          <a class="btn sm" href="${esc(f.url)}" target="_blank" rel="noopener" download>${k==='pdf'||k==='img'?'열기':'내려받기'}</a></figcaption></figure>`; };
      const idx=new Map(files.map((f,i)=>[f,i]));
      const groups=tasks.map(t=>({t,fs:files.filter(f=>f.taskId&&f.taskId===t.id)})).filter(g=>g.fs.length);
      const rest=files.filter(f=>!f.taskId||!tasks.some(t=>t.id===f.taskId));
      return `<section class="panel"><div class="panel-h"><h3>공정별 사진 · 도면</h3><span class="muted small">사진을 누르면 크게 볼 수 있습니다</span></div><div class="panel-b">
        ${groups.map(g=>`<div class="fgroup"><div class="row" style="gap:8px"><b>${esc(g.t.name)}</b>
          <span class="muted small">${esc(g.t.start||'')}${g.t.end&&g.t.end!==g.t.start?' ~ '+esc(g.t.end):''}</span>
          <span class="badge${g.t.status==='완료'?'':' warn'}">${esc(g.t.status||'예정')}</span></div>
          <div class="files">${g.fs.map(f=>card(f,idx.get(f))).join('')}</div></div>`).join('')}
        ${rest.length?`<div class="fgroup"><b>${groups.length?'기타 자료':'현장 자료'}</b><div class="files">${rest.map(f=>card(f,idx.get(f))).join('')}</div></div>`:''}
        <p class="muted small" style="margin:10px 0 0">스케치업(.skp)·캐드(.dwg) 파일은 내려받아 해당 프로그램에서 열어주세요.</p>
      </div></section>`;})():''}
    <p class="muted small" style="text-align:center">${esc(payload.company?.name||'')} · 이 화면은 보기 전용입니다. 문의는 담당자에게 연락해주세요.</p>
  </div>`;
  window.__viewerFiles=files;
}
async function view3d(i){
  const f=(window.__viewerFiles||[])[i]; if(!f) return;
  const box=document.createElement('div'); box.className='modal';
  box.innerHTML=`<div class="modal-b"><div class="row"><b style="flex:1">${esc(f.name)}</b><button class="btn sm" data-act="close3d">닫기</button></div><div class="v3d" id="v3d"><div class="empty"><span class="spin"></span> 3D 모델을 여는 중</div></div></div>`;
  document.body.appendChild(box);
  try{
    if(!window.THREE){ await loadScript('https://cdn.jsdelivr.net/npm/three@0.128.0/build/three.min.js'); }
    if(!window.THREE.GLTFLoader){ await loadScript('https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/loaders/GLTFLoader.js'); }
    if(!window.THREE.OrbitControls){ await loadScript('https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/controls/OrbitControls.js'); }
    const el=$('#v3d'); el.innerHTML='';
    const W=el.clientWidth||600,H=el.clientHeight||420;
    const scene=new THREE.Scene(); scene.background=new THREE.Color(0xf2f4f2);
    const cam=new THREE.PerspectiveCamera(50,W/H,.1,5000); const rnd=new THREE.WebGLRenderer({antialias:true});
    rnd.setSize(W,H); rnd.setPixelRatio(Math.min(2,devicePixelRatio)); el.appendChild(rnd.domElement);
    scene.add(new THREE.HemisphereLight(0xffffff,0x888888,1.1));
    const dl=new THREE.DirectionalLight(0xffffff,.8); dl.position.set(5,10,7); scene.add(dl);
    const ctr=new THREE.OrbitControls(cam,rnd.domElement);
    const gltf=await new Promise((res,rej)=>new THREE.GLTFLoader().load(f.url,res,undefined,rej));
    scene.add(gltf.scene);
    const b=new THREE.Box3().setFromObject(gltf.scene), c=b.getCenter(new THREE.Vector3()), sz=b.getSize(new THREE.Vector3()).length();
    cam.position.set(c.x+sz*.7,c.y+sz*.5,c.z+sz*.7); cam.far=sz*10; cam.updateProjectionMatrix(); ctr.target.copy(c); ctr.update();
    (function loop(){ if(!document.body.contains(box)) return; ctr.update(); rnd.render(scene,cam); requestAnimationFrame(loop); })();
  }catch(e){ $('#v3d').innerHTML=`<div class="empty">3D로 열지 못했습니다. 아래 내려받기로 확인해주세요.<br><span class="small">${esc(e.message||e)}</span></div>`; }
}
/* 올린 견적서(사진·PDF·엑셀)를 A4로 인쇄합니다 */
async function printEstFile(){
  const p=curProj();
  const files=(p?.excel||[]).slice().sort((a,b)=>(b.at||0)-(a.at||0));
  const sel=files.find(f=>f.id===EXCEL_SEL)||files[0];
  if(!sel){ toast('먼저 견적서 파일을 올려주세요'); return; }
  const k=estKind(sel);
  if(k==='xlsx'){
    const st=document.getElementById('xlsStage');
    if(!st){ toast('먼저 “펴기”를 눌러 표를 띄워주세요'); return; }
    document.body.classList.add('printing-xls');
    setTimeout(()=>{ window.print(); setTimeout(()=>document.body.classList.remove('printing-xls'),600); },80);
    return;
  }
  let pages=[];
  if(k==='img'){
    try{ pages=await sliceForPrint(sel.url); }
    catch(e){ console.warn(e); pages=[sel.url]; }
  }
  else if(k==='pdf'){
    toast('PDF를 인쇄용으로 바꾸는 중입니다…');
    try{ pages=await pdfToImages(sel.url); }
    catch(e){ console.warn(e); toast('PDF를 읽지 못했습니다. “새 창”으로 열어서 인쇄해주세요'); return; }
    if(!pages.length){ toast('PDF에서 읽을 쪽이 없습니다'); return; }
  }
  else { toast('이 파일은 “새 창”으로 열어서 인쇄해주세요'); return; }
  printImages(pages);
}
/* A4 한 장(여백 8mm)의 세로÷가로 비율 */
const PRN_RATIO=(297-16)/(210-16);
/* 긴 사진은 종이 폭에 맞춰 자릅니다 — 줄이지 않으니 글씨가 그대로 큽니다 */
async function sliceForPrint(url){
  const blob=await (await fetch(url)).blob();
  const bu=URL.createObjectURL(blob);
  try{
    const im=await new Promise((res,rej)=>{ const i=new Image(); i.onload=()=>res(i); i.onerror=()=>rej(new Error('사진을 못 읽음')); i.src=bu; });
    const w=im.naturalWidth, h=im.naturalHeight;
    if(!w||!h) return [url];
    const sh=Math.round(w*PRN_RATIO);
    if(h<=sh*1.03) return [url];                 // 한 장에 들어가면 그대로
    const n=Math.min(20,Math.ceil(h/sh)), out=[];
    for(let i=0;i<n;i++){
      const y=i*sh, hh=Math.min(sh,h-y);
      const cv=document.createElement('canvas'); cv.width=w; cv.height=hh;
      cv.getContext('2d').drawImage(im,0,y,w,hh,0,0,w,hh);
      out.push(cv.toDataURL('image/jpeg',0.92));
    }
    return out;
  } finally { URL.revokeObjectURL(bu); }
}
/* PDF를 쪽마다 그림으로 바꿉니다 */
async function pdfToImages(url){
  if(!window.pdfjsLib) await loadScript('https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.min.js');
  pdfjsLib.GlobalWorkerOptions.workerSrc='https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js';
  const buf=await (await fetch(url)).arrayBuffer();
  const doc=await pdfjsLib.getDocument({data:buf}).promise;
  const out=[];
  for(let i=1;i<=doc.numPages;i++){
    const pg=await doc.getPage(i);
    const vp=pg.getViewport({scale:2});
    const cv=document.createElement('canvas');
    cv.width=Math.round(vp.width); cv.height=Math.round(vp.height);
    await pg.render({canvasContext:cv.getContext('2d'),viewport:vp}).promise;
    out.push(cv.toDataURL('image/jpeg',0.92));
  }
  return out;
}
/* 그림을 A4 한 장씩 담아 인쇄합니다 */
function printImages(list){
  document.getElementById('prnEst')?.remove();
  let st=document.getElementById('estPage');
  if(!st){ st=document.createElement('style'); st.id='estPage'; document.head.appendChild(st); }
  st.textContent='@media print{@page{size:A4;margin:8mm}}';
  const box=document.createElement('div'); box.id='prnEst'; box.className='prn-est';
  box.innerHTML=list.map(u=>'<div class="prn-pg"><img src="'+esc(u)+'" alt=""></div>').join('');
  document.body.appendChild(box);
  const imgs=[...box.querySelectorAll('img')];
  const go=()=>{
    document.body.classList.add('printing-est');
    setTimeout(()=>{ window.print();
      setTimeout(()=>{ document.body.classList.remove('printing-est'); box.remove(); st.textContent=''; },900); },150);
  };
  if(!imgs.length) return go();
  let n=0; const tick=()=>{ if(++n>=imgs.length) go(); };
  imgs.forEach(im=>{ if(im.complete) tick(); else { im.onload=tick; im.onerror=tick; } });
}
function loadScript(src){ return new Promise((res,rej)=>{ const s=document.createElement('script'); s.src=src; s.onload=res; s.onerror=()=>rej(new Error('불러오지 못함: '+src)); document.head.appendChild(s); }); }

/* ---------- 견적 파일 (엑셀·PDF·사진) ---------- */
async function uploadExcelFiles(list,docTag){
  const files=[...(list||[])];
  if(!files.length) return;
  for(const f of files) await uploadExcel(f,docTag);
  if(files.length>1) toast(files.length+'개를 올렸습니다');
}
async function uploadExcel(file,docTag){
  const p=curProj(); if(!p){ toast('현장을 먼저 고르세요.'); return; }
  if(!sb||!session){ toast('로그인한 상태에서만 파일을 올릴 수 있습니다.'); return; }
  try{
    EXCEL_BUSY=true; EXCEL_ERR=''; render();
    const ext=(file.name.match(/\.[A-Za-z0-9]{1,5}$/)||['.xlsx'])[0].toLowerCase();
    const path=`${session.user.id}/excel/${uid()}${ext}`;
    const {error}=await sb.storage.from('plans').upload(path,file,{contentType:file.type||'application/octet-stream'});
    if(error) throw error;
    const {data}=sb.storage.from('plans').getPublicUrl(path);
    p.excel=p.excel||[];
    const rec={id:uid(),name:file.name,url:data.publicUrl,path,at:Date.now(),type:file.type||'',shared:false,
      doc:docTag||PICK_DOC||guessDoc(file.name)};
    p.excel.push(rec); saveProj(p); EXCEL_SEL=rec.id;
    await showExcel(rec);
  }catch(e){ EXCEL_ERR='파일을 올리지 못했습니다: '+(e.message||e); EXCEL_BUSY=false; render(); }
}
let XLS=null;      // {rec, wb, sel, edits}
async function showExcel(rec){
  if(!rec){ EXCEL_HTML=''; XLS=null; render(); return; }
  if(estKind(rec)!=='xlsx'){ EXCEL_HTML=''; XLS=null; EXCEL_BUSY=false; EXCEL_ERR=''; render(); return; }
  EXCEL_BUSY=true; EXCEL_ERR=''; EXCEL_HTML=''; render();
  try{
    if(!window.ExcelJS) await loadScript('https://cdn.jsdelivr.net/npm/exceljs@4.4.0/dist/exceljs.min.js');
    const res=await fetch(rec.url); if(!res.ok) throw new Error('파일을 불러오지 못했습니다 ('+res.status+')');
    const wb=new ExcelJS.Workbook(); await wb.xlsx.load(await res.arrayBuffer());
    const p=curProj();
    const edits=(p?.excelEdits&&p.excelEdits[rec.id])||{};
    XLS={rec, wb, sel:0, edits};
    applyEdits();          // 저장해 둔 수정값 반영
    recalcSheet();
    paintExcel();
  }catch(e){ EXCEL_ERR='엑셀을 여는 중 문제가 생겼습니다: '+(e.message||e); EXCEL_BUSY=false; render(); }
}
function curSheet(){ return XLS?.wb.worksheets[XLS.sel]; }
function applyEdits(){
  if(!XLS) return;
  XLS.wb.worksheets.forEach(ws=>{
    const m=XLS.edits[ws.name]; if(!m) return;
    Object.entries(m).forEach(([addr,v])=>setCellText(ws,addr,v));
  });
}
/* 적은 내용이 =로 시작하면 수식으로, 숫자면 숫자로 넣습니다 */
function setCellText(ws,addr,text){
  const t=String(text??'').trim();
  if(t.startsWith('=')) ws.getCell(addr).value={formula:t.slice(1)};
  else if(t!=='' && /^-?[\d.,]+$/.test(t)) ws.getCell(addr).value=num(t);
  else ws.getCell(addr).value = t===''?null:t;
}
function saveEdit(addr,text,noUndo){
  const ws=curSheet(); if(!ws||!XLS) return;
  const p=curProj(); if(!p) return;
  XLS.orig=XLS.orig||{}; XLS.orig[ws.name]=XLS.orig[ws.name]||{};
  if(!(addr in XLS.orig[ws.name])) XLS.orig[ws.name][addr]=ws.getCell(addr).value;   // 처음 상태 보관
  const prev = XLS.edits[ws.name]?.[addr];
  if(!noUndo){ XLS.undo=XLS.undo||[]; XLS.undo.push({sheet:ws.name,addr,prev}); if(XLS.undo.length>100) XLS.undo.shift(); }
  setCellText(ws,addr,text);
  XLS.edits[ws.name]=XLS.edits[ws.name]||{};
  XLS.edits[ws.name][addr]=text;
  p.excelEdits=p.excelEdits||{}; p.excelEdits[XLS.rec.id]=XLS.edits; saveProj(p);
  recalcSheet(); refreshCells();          // 화면을 다시 그리지 않습니다
}
/* 수정 되돌리기 */
function undoExcel(){
  if(!XLS||!(XLS.undo||[]).length){ toast('되돌릴 수정이 없습니다'); return; }
  const {sheet,addr,prev}=XLS.undo.pop();
  const ws=XLS.wb.getWorksheet(sheet); if(!ws) return;
  if(prev===undefined){
    const orig=XLS.orig?.[sheet]?.[addr];
    ws.getCell(addr).value = orig===undefined?null:orig;
    if(XLS.edits[sheet]) delete XLS.edits[sheet][addr];
  } else { setCellText(ws,addr,prev); XLS.edits[sheet][addr]=prev; }
  const p=curProj(); if(p){ p.excelEdits=p.excelEdits||{}; p.excelEdits[XLS.rec.id]=XLS.edits; saveProj(p); }
  recalcSheet();
  if(XLS.wb.worksheets[XLS.sel]?.name!==sheet){ XLS.sel=XLS.wb.worksheets.findIndex(w=>w.name===sheet); paintExcel(); }
  else refreshCells();
  toast('되돌렸습니다');
}
/* ── 수식 계산 (자주 쓰는 함수만) ───────────────────────────────── */
const XL_FN={SUM:a=>a.reduce((s,x)=>s+(+x||0),0),AVERAGE:a=>a.length?a.reduce((s,x)=>s+(+x||0),0)/a.length:0,
  MIN:a=>Math.min(...a.map(Number)),MAX:a=>Math.max(...a.map(Number)),COUNT:a=>a.filter(x=>x!==''&&!isNaN(+x)).length,
  COUNTA:a=>a.filter(x=>x!==''&&x!=null).length,ROUND:(a)=>{const[v,d=0]=a;const f=Math.pow(10,d);return Math.round(v*f)/f;},
  ROUNDUP:(a)=>{const[v,d=0]=a;const f=Math.pow(10,d);return Math.ceil(v*f)/f;},
  ROUNDDOWN:(a)=>{const[v,d=0]=a;const f=Math.pow(10,d);return Math.floor(v*f)/f;},
  INT:a=>Math.floor(a[0]),ABS:a=>Math.abs(a[0]),IF:a=>a[0]?a[1]:a[2],PRODUCT:a=>a.reduce((s,x)=>s*(+x||0),1)};
function colIdx(name){ let c=0; for(const ch of String(name).toUpperCase()) c=c*26+(ch.charCodeAt(0)-64); return c; }
/* 엑셀에서 아래로 끌어 복사한 수식을 그 칸 기준으로 옮겨 씁니다 */
function shiftFormula(f,dr,dc){
  return String(f).replace(/(\$?)([A-Z]{1,3})(\$?)(\d+)/g,(m,ad,col,ar,row)=>{
    const c = ad ? col : colName(Math.max(1,colIdx(col)+dc));
    const r = ar ? row : String(Math.max(1,+row+dr));
    return ad+c+ar+r;
  });
}
function formulaOf(ws,cell,addr){
  const v=cell.value;
  if(!v||typeof v!=='object') return null;
  if(v.formula) return v.formula;
  if(v.sharedFormula){
    const master=ws.getCell(v.sharedFormula);
    const mf=master?.value?.formula; if(!mf) return null;
    const a=cellRef(v.sharedFormula), b=cellRef(addr);
    return shiftFormula(mf, b.r-a.r, b.c-a.c);
  }
  return null;
}
function colName(n){ let s=''; while(n>0){ const r=(n-1)%26; s=String.fromCharCode(65+r)+s; n=Math.floor((n-1)/26); } return s; }
function cellNum(ws,addr){
  const c=ws.getCell(addr); const v=c.value;
  if(v==null) return 0;
  if(typeof v==='number') return v;
  if(typeof v==='object'){ if('result' in v) return typeof v.result==='number'?v.result:(num(v.result)||0); if(v.richText) return num(v.richText.map(t=>t.text).join('')); }
  return num(v)||0;
}
function evalFormula(ws,src){
  let f=String(src).replace(/^=/,'');
  // 다른 시트 참조: '시트명'!A1 또는 시트명!A1:B3
  f=f.replace(/(?:'([^']+)'|([A-Za-z0-9_가-힣]+))!\$?([A-Z]{1,3})\$?(\d+)(?::\$?([A-Z]{1,3})\$?(\d+))?/g,
    (m,q,plain,c1,r1,c2,r2)=>{
      const other=XLS?.wb.getWorksheet(q||plain); if(!other) return '0';
      if(!c2) return String(cellNum(other,c1.toUpperCase()+r1));
      const a={r:+r1,c:colIdx(c1)}, b={r:+r2,c:colIdx(c2)}, out=[];
      for(let r=Math.min(a.r,b.r);r<=Math.max(a.r,b.r);r++)
        for(let c=Math.min(a.c,b.c);c<=Math.max(a.c,b.c);c++) out.push(cellNum(other,colName(c)+r));
      return '['+out.join(',')+']';
    });
  // 범위 → 값 목록
  f=f.replace(/\$?([A-Z]+)\$?(\d+):\$?([A-Z]+)\$?(\d+)/gi,(m,c1,r1,c2,r2)=>{
    const a=cellRef(c1+r1), b=cellRef(c2+r2), out=[];
    for(let r=Math.min(a.r,b.r);r<=Math.max(a.r,b.r);r++)
      for(let c=Math.min(a.c,b.c);c<=Math.max(a.c,b.c);c++) out.push(cellNum(ws,colName(c)+r));
    return '['+out.join(',')+']';
  });
  // 단일 셀 → 값
  f=f.replace(/\$?([A-Z]{1,3})\$?(\d+)/gi,(m,c,r)=>String(cellNum(ws,c.toUpperCase()+r)));
  // 함수 이름 → 계산기
  f=f.replace(/([A-Z][A-Z0-9.]*)\s*\(/gi,(m,name)=>{
    const key=name.toUpperCase();
    if(!XL_FN[key]) throw new Error('지원하지 않는 함수 '+name);
    return `__fn("${key}",`;
  });
  f=f.replace(/\^/g,'**').replace(/<>/g,'!==').replace(/([^<>!=])=([^=])/g,'$1==$2').replace(/&/g,'+');
  const fn=new Function('__fn', 'return ('+f+')');
  return fn((name,...args)=>{
    const flat=args.flat(Infinity);
    return XL_FN[name](name==='IF'||name==='ROUND'||name==='ROUNDUP'||name==='ROUNDDOWN'?args.flat(1):flat);
  });
}
function recalcSheet(){
  if(!XLS) return;
  let ok=0, fail=0;
  for(let pass=0;pass<5;pass++){
    ok=0; fail=0;
    XLS.wb.worksheets.forEach(ws=>{
      const maxR=Math.max(1,ws.rowCount||1), maxC=Math.max(1,ws.columnCount||1);
      for(let r=1;r<=maxR;r++) for(let c=1;c<=maxC;c++){
        const addr=colName(c)+r, cell=ws.getCell(addr);
        const f=formulaOf(ws,cell,addr); if(!f) continue;
        try{ const val=evalFormula(ws,f); cell.value={formula:f, result:val}; ok++; }
        catch(e){ fail++; }
      }
    });
  }
  XLS.calc={ok,fail};
}
let XLS_ZOOM=1;
function paintExcel(){
  if(!XLS){ EXCEL_HTML=''; render(); return; }
  const tabs=XLS.wb.worksheets.map((ws,i)=>`<button class="chip" data-act="xlsTab" data-i="${i}" aria-pressed="${i===XLS.sel}">${esc(ws.name)}</button>`).join('');
  const calc=XLS.calc?`<span class="muted small">수식 ${XLS.calc.ok}개 계산${XLS.calc.fail?` · ${XLS.calc.fail}개는 엑셀 저장값 사용`:''}</span>`:'';
  EXCEL_HTML=`<div class="row" style="margin-bottom:10px">
      <div class="chips">${tabs}</div>
      <span class="spacer"></span>
      ${calc}
      <div class="row" style="gap:4px">
        <button class="btn ghost sm" data-act="xlsZoom" data-z="-1" title="축소">−</button>
        <button class="btn ghost sm" data-act="xlsZoom" data-z="0" title="100%">${Math.round(XLS_ZOOM*100)}%</button>
        <button class="btn ghost sm" data-act="xlsZoom" data-z="1" title="확대">＋</button>
        <button class="btn ghost sm" data-act="xlsZoom" data-z="fit" title="화면 너비에 맞추기">맞춤</button>
      </div>
      <button class="btn sm" id="xlsUndoBtn" data-act="xlsUndo" ${(XLS.undo||[]).length?'':'hidden'}>되돌리기${(XLS.undo||[]).length>1?' ('+XLS.undo.length+')':''}</button>
    </div>
    <div class="xls-zoom" style="zoom:${XLS_ZOOM}">${sheetToHtml(curSheet())}</div>`;
  EXCEL_BUSY=false; render();
}
const argb = v => { if(!v) return ''; const s=String(v.argb||v||''); return s.length===8?'#'+s.slice(2):(s.length===6?'#'+s:''); };
function borderCss(b){
  if(!b) return '';
  const one=(side,def)=>{ if(!def||!def.style) return ''; const w=/thick|double|medium/.test(def.style)?2:1;
    const st=/dash/.test(def.style)?'dashed':/dot/.test(def.style)?'dotted':/double/.test(def.style)?'double':'solid';
    return `border-${side}:${w}px ${st} ${argb(def.color)||'#999'};`; };
  return one('top',b.top)+one('bottom',b.bottom)+one('left',b.left)+one('right',b.right);
}
/* 엑셀 시트를 서식 그대로 표로 옮깁니다. 값 칸은 눌러서 고칠 수 있고, 수식 칸은 다시 계산됩니다. */
/* 셀에 보여줄 글자 (엑셀 숫자 서식 반영) */
function cellDisplay(cell){
  const v=cell.value;
  let text=cell.text ?? '';
  if(v && typeof v==='object' && v.richText) text=v.richText.map(t=>t.text).join('');
  const raw=(v&&typeof v==='object'&&'result' in v)?v.result:v;
  if(typeof raw==='number'){
    const fmt=cell.numFmt||'';
    if(/%/.test(fmt)) text=(raw*100).toLocaleString('ko-KR',{maximumFractionDigits:2})+'%';
    else if(/[#0]/.test(fmt)){
      const dec=((fmt.split('.')[1]||'').match(/0/g)||[]).length;
      text=raw.toLocaleString('ko-KR',{minimumFractionDigits:dec,maximumFractionDigits:dec});
      if(fmt.includes('₩')||fmt.includes('\\W')) text='₩'+text;
    } else text=String(raw);
  } else if(raw instanceof Date){ text=raw.toLocaleDateString('ko-KR'); }
  return text;
}
/* 화면을 다시 그리지 않고 값만 갱신 (커서·스크롤 그대로) */
function refreshCells(){
  const ws=curSheet(); if(!ws) return;
  document.querySelectorAll('#xlsStage td[data-addr]').forEach(td=>{
    if(td===document.activeElement) return;
    const addr=td.dataset.addr, cell=ws.getCell(addr);
    const fml=formulaOf(ws,cell,addr);
    if(fml){ td.classList.add('xls-f'); td.dataset.f='='+fml; td.title='='+fml+' — 누르면 수식을 고칠 수 있습니다'; }
    else { td.classList.remove('xls-f'); delete td.dataset.f; td.removeAttribute('title'); }
    const txt=cellDisplay(cell);
    if(td.textContent!==txt) td.textContent=txt;
  });
  const u=document.getElementById('xlsUndoBtn');
  if(u){ const n=(XLS?.undo||[]).length; u.hidden=!n; u.textContent=`되돌리기${n>1?' ('+n+')':''}`; }
}
function sheetToHtml(ws){
  if(!ws) return '';
  const merges=[];
  (ws.model?.merges||[]).forEach(m=>{ const [a,b]=String(m).split(':'); if(!b) return;
    const pa=cellRef(a), pb=cellRef(b); merges.push({r1:pa.r,c1:pa.c,r2:pb.r,c2:pb.c}); });
  const skip=new Set();
  merges.forEach(m=>{ for(let r=m.r1;r<=m.r2;r++) for(let c=m.c1;c<=m.c2;c++) if(!(r===m.r1&&c===m.c1)) skip.add(r+':'+c); });
  const maxC=Math.max(1,ws.columnCount||1), maxR=Math.max(1,ws.rowCount||1);
  const cols=[]; for(let c=1;c<=maxC;c++){ const w=ws.getColumn(c).width; cols.push(`<col style="width:${Math.round((w||8.43)*7.5)}px">`); }
  let out=`<div class="xls-sheet"><table class="xls"><colgroup>${cols.join('')}</colgroup><tbody>`;
  for(let r=1;r<=maxR;r++){
    const row=ws.getRow(r);
    const h=row.height?` style="height:${Math.round(row.height*1.34)}px"`:'';
    out+=`<tr${h}>`;
    for(let c=1;c<=maxC;c++){
      if(skip.has(r+':'+c)) continue;
      const cell=row.getCell(c);
      const mg=merges.find(m=>m.r1===r&&m.c1===c);
      const span=mg?` colspan="${mg.c2-mg.c1+1}" rowspan="${mg.r2-mg.r1+1}"`:'';
      const f=cell.font||{}, al=cell.alignment||{}, fill=cell.fill;
      const bg=fill&&fill.type==='pattern'&&fill.fgColor?argb(fill.fgColor):'';
      const style=[
        f.bold?'font-weight:700':'',
        f.italic?'font-style:italic':'',
        f.size?`font-size:${Math.round(f.size*1.05)}px`:'',
        f.color&&argb(f.color)?`color:${argb(f.color)}`:'',
        f.name?`font-family:'${String(f.name).replace(/'/g,'')}',sans-serif`:'',
        bg?`background:${bg}`:'',
        al.horizontal?`text-align:${al.horizontal==='centerContinuous'?'center':al.horizontal}`:'',
        al.vertical?`vertical-align:${al.vertical==='middle'?'middle':al.vertical}`:'',
        al.wrapText?'white-space:pre-wrap':'white-space:nowrap',
      ].filter(Boolean).join(';');
      const v=cell.value;
      const text=cellDisplay(cell);
      const addr=colName(c)+r;
      const fml=formulaOf(ws,cell,addr);
      out+=`<td${span} data-addr="${addr}" style="${style};${borderCss(cell.border)}" contenteditable="true"${fml?` class="xls-f" data-f="=${esc(fml)}" title="=${esc(fml)} — 누르면 수식을 고칠 수 있습니다"`:''}>${esc(text)}</td>`;
    }
    out+='</tr>';
  }
  return out+'</tbody></table></div>';
}
function cellRef(ref){
  const m=String(ref).replace(/\$/g,'').match(/^([A-Z]+)(\d+)$/i); if(!m) return {r:1,c:1};
  let c=0; for(const ch of m[1].toUpperCase()) c=c*26+(ch.charCodeAt(0)-64);
  return {r:+m[2], c};
}

/* ---------- 업체 ---------- */
function renderVendors(){
  const list=[...S.vendors.values()].sort((a,b)=>String(a.name).localeCompare(String(b.name),'ko'));
  const doc=(v,field,label)=>{
    const f=v[field];
    return `<div class="vdoc">
      <span class="small muted">${label}</span>
      ${f?.url?`<figure class="file" style="margin:0"><a href="${esc(f.url)}" target="_blank" rel="noopener"><img src="${esc(f.url)}" alt="${label}" loading="lazy"></a>
        <figcaption><button class="btn ghost sm" data-act="vendorDoc" data-id="${v.id}" data-f="${field}">바꾸기</button>
        <button class="btn ghost sm danger" data-act="vendorDocDel" data-id="${v.id}" data-f="${field}">삭제</button></figcaption></figure>`
      :`<button class="btn sm" data-act="vendorDoc" data-id="${v.id}" data-f="${field}">📷 사진 넣기</button>`}
    </div>`;
  };
  return `<div class="stack">
    <div class="row"><h2 style="flex:1">업체</h2><button class="btn pri" data-act="addVendor">+ 업체 추가</button></div>
    <p class="muted small" style="margin:0">업체별로 연락처·계좌와 거래내역서를 모아 둡니다. 공정을 지정하면 일정의 담당 고르기에서 먼저 보입니다.</p>
    ${list.length?list.map(v=>`<section class="panel">
      <div class="panel-h">
        <input class="f" id="v-${v.id}-name" data-bind="vendor:${v.id}:name" value="${esc(v.name)}" placeholder="업체명" style="flex:1;min-width:160px;font-weight:700;font-size:16px">
        <select class="f" id="v-${v.id}-proc" data-bind="vendor:${v.id}:process" style="width:120px">
          <option value="all" ${!v.process||v.process==='all'?'selected':''}>전체 공정</option>
          ${PROCS.map(p=>`<option value="${p.k}" ${v.process===p.k?'selected':''}>${p.n}</option>`).join('')}</select>
        <button class="btn ghost sm danger" data-act="delVendor" data-id="${v.id}">✕ 삭제</button>
      </div>
      <div class="panel-b" style="display:flex;flex-direction:column;gap:14px">
        <div>
          <div class="eyebrow">연락처</div>
          <div class="client-grid" style="margin-top:6px">
            <label class="fl">휴대폰<input class="f" type="tel" id="v-${v.id}-mobile" data-bind="vendor:${v.id}:mobile" value="${esc(v.mobile||v.phone||'')}" placeholder="010-0000-0000"></label>
            <label class="fl">전화<input class="f" type="tel" id="v-${v.id}-tel" data-bind="vendor:${v.id}:tel" value="${esc(v.tel||'')}" placeholder="02-000-0000"></label>
            <label class="fl">팩스<input class="f" type="tel" id="v-${v.id}-fax" data-bind="vendor:${v.id}:fax" value="${esc(v.fax||'')}" placeholder="02-000-0000"></label>
          </div>
        </div>
        <div>
          <div class="eyebrow">결제</div>
          <div class="client-grid" style="margin-top:6px">
            <label class="fl">은행<input class="f" id="v-${v.id}-bankName" data-bind="vendor:${v.id}:bankName" value="${esc(v.bankName||'')}" placeholder="국민은행"></label>
            <label class="fl">계좌번호<input class="f" id="v-${v.id}-bankNo" data-bind="vendor:${v.id}:bankNo" value="${esc(v.bankNo||'')}" placeholder="000000-00-000000"></label>
            <label class="fl">예금주<input class="f" id="v-${v.id}-bankHolder" data-bind="vendor:${v.id}:bankHolder" value="${esc(v.bankHolder||'')}" placeholder="홍길동"></label>
          </div>
        </div>
        <div>
          <div class="eyebrow">서류 사진</div>
          <div class="vdocs">${doc(v,'bizDoc','사업자등록증')}${doc(v,'bankDoc','통장 사본')}</div>
        </div>
        <div>
          <div class="row"><span class="eyebrow" style="flex:1">거래내역서 ${(v.sheets||[]).length||''}</span>
            <button class="btn sm" data-act="vendorSheet" data-id="${v.id}">+ 거래내역서 넣기</button></div>
          ${(v.sheets||[]).length?`<div class="files" style="margin-top:8px">${v.sheets.slice().sort((a,b)=>(b.at||0)-(a.at||0)).map(s=>`<figure class="file">
            ${/\.pdf($|\?)/i.test(s.url||'')||s.kind==='pdf'
              ? `<a class="fi" href="${esc(s.url)}" target="_blank" rel="noopener"><span>PDF</span></a>`
              : `<button class="thumb-btn" data-act="vendorSheetBig" data-id="${v.id}" data-sid="${s.id}" aria-label="크게 보기"><img src="${esc(s.url)}" alt="거래내역서" loading="lazy"></button>`}
            <figcaption>
              <input class="f small" data-bind="vsheet:${v.id}:${s.id}:memo" value="${esc(s.memo||'')}" placeholder="예: 2026년 1월 거래내역" style="padding:3px 5px">
              <div class="row" style="gap:6px;justify-content:space-between">
                <span class="muted small">${new Date(s.at||Date.now()).toLocaleDateString('ko-KR')}</span>
                <button class="btn ghost sm danger" data-act="vendorSheetDel" data-id="${v.id}" data-sid="${s.id}">삭제</button></div>
            </figcaption></figure>`).join('')}</div>`
            :'<p class="muted small" style="margin:6px 0 0">업체에서 받은 거래내역서를 찍거나 PDF로 올려 두면, 업체별로 모아서 찾아볼 수 있습니다.</p>'}
        </div>
        <label class="fl">메모<input class="f" id="v-${v.id}-memo" data-bind="vendor:${v.id}:memo" value="${esc(v.memo||'')}" placeholder="결제 조건, 담당자 등"></label>
      </div>
    </section>`).join('')
    :`<div class="panel"><div class="empty">아직 등록한 업체가 없습니다. “+ 업체 추가”를 눌러주세요.</div></div>`}
  </div>`;
}

/* 업체 서류 사진: 저장소에 올리고 주소만 기록합니다 */
let VENDOR_DOC=null, VENDOR_SHEET='';
/* 업체 단가표 — 한 번에 여러 장 */
async function uploadVendorSheets(files,v){
  if(!sb||!session){ toast('로그인한 상태에서만 사진을 올릴 수 있습니다.'); return; }
  let n=0;
  for(const file of [...files]){
    const isPdf = file.type==='application/pdf' || /\.pdf$/i.test(file.name);
    if(!file.type.startsWith('image/') && !isPdf) continue;
    try{
      if(isPdf){
        const path=`${session.user.id}/vendors/${uid()}.pdf`;
        const {error}=await sb.storage.from('plans').upload(path,file,{contentType:'application/pdf'});
        if(error) throw error;
        const {data}=sb.storage.from('plans').getPublicUrl(path);
        v.sheets=v.sheets||[];
        v.sheets.push({id:uid(),url:data.publicUrl,path,at:Date.now(),memo:file.name.replace(/\.pdf$/i,''),kind:'pdf'});
        n++; continue;
      }
      const img=await loadImage(file);
      const max=1800, s=Math.min(1,max/Math.max(img.width,img.height));
      const c=document.createElement('canvas'); c.width=Math.round(img.width*s); c.height=Math.round(img.height*s);
      c.getContext('2d').drawImage(img,0,0,c.width,c.height);
      const blob=await new Promise(r=>c.toBlob(r,'image/jpeg',.85));
      const path=`${session.user.id}/vendors/${uid()}.jpg`;
      const {error}=await sb.storage.from('plans').upload(path,blob,{contentType:'image/jpeg'});
      if(error) throw error;
      const {data}=sb.storage.from('plans').getPublicUrl(path);
      v.sheets=v.sheets||[];
      v.sheets.push({id:uid(),url:data.publicUrl,path,at:Date.now(),memo:''});
      n++;
    }catch(e){ toast('사진을 올리지 못했습니다: '+(e.message||e)); }
  }
  if(n){ saveVendor(v); render(); toast(`단가표 ${n}장을 넣었습니다`); }
}
async function uploadVendorDoc(file,v,field){
  if(!sb||!session){ toast('로그인한 상태에서만 사진을 올릴 수 있습니다.'); return; }
  try{
    const img=await loadImage(file);
    const max=1800, s=Math.min(1,max/Math.max(img.width,img.height));
    const c=document.createElement('canvas'); c.width=Math.round(img.width*s); c.height=Math.round(img.height*s);
    c.getContext('2d').drawImage(img,0,0,c.width,c.height);
    const blob=await new Promise(r=>c.toBlob(r,'image/jpeg',.85));
    const path=`${session.user.id}/vendors/${uid()}.jpg`;
    const {error}=await sb.storage.from('plans').upload(path,blob,{contentType:'image/jpeg'});
    if(error) throw error;
    const {data}=sb.storage.from('plans').getPublicUrl(path);
    const old=v[field];
    v[field]={url:data.publicUrl,path,at:Date.now()};
    saveVendor(v); render(); toast('사진을 넣었습니다');
    if(old?.path) try{ await sb.storage.from('plans').remove([old.path]); }catch{}
  }catch(e){ toast('사진을 올리지 못했습니다: '+(e.message||e)); }
}

/* ---------- 구글·아이폰 캘린더 구독 ----------
   모든 현장의 공정 일정을 shares 표에 'cal_<토큰>' 이름으로 올려 두면,
   캘린더 서버(Cloudflare)가 그걸 읽어 구글 캘린더용 주소(.ics)로 내보냅니다. 견적·금액은 들어가지 않습니다. */
const CAL_ICS_BASE='https://estimate-calendar.saju-site.workers.dev/';
const calFeedUrl = () => S.company?.calToken ? CAL_ICS_BASE+S.company.calToken+'.ics' : '';
let calFeedTimer=null, calFeedLast='';
function scheduleCalFeed(ms=2500){ if(!S.company?.calToken) return; clearTimeout(calFeedTimer); calFeedTimer=setTimeout(publishCalFeed,ms); }
function calFeedPayload(){
  const events=[];
  for(const p of S.projects.values()) for(const t of (p.tasks||[])){
    if(!dnum(t.start)) continue;
    events.push({id:t.id, site:siteName(p), addr:(p.address||'').trim(), name:t.name||'', kind:t.kind||'시공',
      start:t.start, end:dnum(t.end)?t.end:t.start, worker:t.worker||'', status:t.status||'', memo:t.memo||''});
  }
  return {v:1, kind:'ics', company:S.company?.name||'', events};
}
async function publishCalFeed(force){
  if(!sb||!session||!S.company?.calToken) return false;
  const payload=calFeedPayload(), sig=JSON.stringify(payload.events)+payload.company;
  if(!force && sig===calFeedLast) return true;
  try{
    const {error}=await sb.from('shares').upsert({token:'cal_'+S.company.calToken,user_id:session.user.id,payload,updated_at:new Date().toISOString()},{onConflict:'token'});
    if(error) throw error;
    calFeedLast=sig; return true;
  }catch(e){ console.warn('calFeed',e); return false; }
}
async function calFeedOn(renew){
  if(!sb||!session) return toast('로그인한 뒤에 켤 수 있어요');
  if(renew && !confirm('주소를 새로 만들까요?\n예전 주소로 연결한 캘린더는 더 이상 갱신되지 않아요.')) return;
  const old=S.company?.calToken;
  S.company=S.company||{};
  S.company.calToken=[...crypto.getRandomValues(new Uint8Array(20))].map(b=>b.toString(16).padStart(2,'0')).join('');
  saveCo();
  calFeedLast='';
  const ok=await publishCalFeed(true);
  if(old && old!==S.company.calToken){ try{ await sb.from('shares').delete().eq('token','cal_'+old); }catch(e){} }
  render();
  toast(ok?'캘린더 연동 주소를 만들었어요':'주소는 만들었지만 아직 올리지 못했어요. 잠시 뒤 다시 시도합니다');
  if(!ok) scheduleCalFeed(5000);
}
async function calFeedOff(){
  if(!confirm('캘린더 연동을 끌까요?\n연결해 둔 구글·아이폰 캘린더에는 더 이상 일정이 들어가지 않아요.')) return;
  const old=S.company?.calToken; if(!old) return;
  delete S.company.calToken; saveCo(); calFeedLast='';
  try{ await sb?.from('shares').delete().eq('token','cal_'+old); }catch(e){}
  render(); toast('캘린더 연동을 껐어요');
}
function calFeedPanel(){
  const url=calFeedUrl();
  return `<section class="panel"><div class="panel-h"><h3>구글·아이폰 캘린더 연동</h3></div><div class="panel-b">
    <p class="muted small" style="margin:0">모든 현장의 공정 일정을 구글 캘린더(아이폰 캘린더)에서 볼 수 있게 합니다. 일정은 여기서 고치면 캘린더에 따라 들어갑니다. 견적·금액은 들어가지 않아요.</p>
    ${url?`<input class="f" readonly value="${esc(url)}" onclick="this.select()" style="font-size:12px">
      <div class="row"><button class="btn pri" data-act="calIphone">아이폰 캘린더에 바로 추가</button><button class="btn" data-act="calGoogle">구글 캘린더에 추가 (노트북)</button></div>
      <div class="row"><button class="btn ghost" data-act="calCopy">주소 복사</button>
        <button class="btn ghost" data-act="calRenew">주소 새로 만들기</button><button class="btn ghost danger" data-act="calOff">연동 끄기</button></div>
      <ol class="muted small" style="margin:0;padding-left:18px;line-height:1.7">
        <li><b>아이폰·아이패드</b>: 이 화면을 아이폰에서 열고 <b>아이폰 캘린더에 바로 추가</b> → “구독할까요?”에서 <b>구독</b> → <b>추가</b>. 바뀐 일정은 1시간 안에 들어와요.</li>
        <li><b>구글 캘린더</b>: 노트북에서 <b>구글 캘린더에 추가</b> → <b>추가</b>. 구글은 바뀐 내용을 몇 시간마다 가져와요.</li>
        <li>버튼이 안 되면 <b>주소 복사</b> 후 아이폰 <b>설정 → 캘린더 → 계정 → 계정 추가 → 기타 → 구독 캘린더 추가</b>에 붙여넣으세요.</li>
      </ol>`
     :`<div><button class="btn pri" data-act="calOn">연동 주소 만들기</button></div>`}
  </div></section>`;
}


$/* ---------- settings ---------- */
function renderSettings(){
  const {url,key}=sbConf(), fromFile=!!(CFG.SUPABASE_URL&&CFG.SUPABASE_KEY);
  return `<div class="stack"><h2>설정</h2><div class="set-grid">
    <section class="panel"><div class="panel-h"><h3>계정 · 동기화</h3></div><div class="panel-b">
      ${!sb?`<p class="muted small" style="margin:0">서버가 연결되지 않아 이 기기에만 저장되고 있습니다. 아래 “서버 연결”을 먼저 채워주세요.</p>`
        : session?`<dl class="kv"><dt>로그인</dt><dd>${esc(session.user.email)}</dd><dt>마지막 동기화</dt><dd>${lastSyncAt?lastSyncAt.toLocaleString('ko-KR'):'—'}</dd><dt>실시간</dt><dd>${RT_SEEN?`켜짐 · 마지막으로 받은 변경 ${rtLastAt?rtLastAt.toLocaleTimeString('ko-KR'):'—'}` : RT_OK?'연결됨 · 다른 기기가 고치면 바로 들어옵니다 (아직 받은 신호 없음)' : '끊김 · 12초마다 확인합니다'}</dd>${syncErr?`<dt>오류</dt><dd style="color:var(--bad)">${esc(syncErr)}</dd>`:''}</dl>
          <label class="row" style="gap:8px;font-size:13px"><input type="checkbox" id="set-auto" ${ls.get('autoLogin')!=='0'?'checked':''} data-act-change="autoLogin"> 이 기기에서 자동 로그인
            ${ls.get('autoLogin')==='0'?'' : ls.get('autoPw')?'<span class="muted small">(켜져 있습니다)</span>'
              :'<span class="muted small">(다음에 로그인할 때부터 적용됩니다)</span>'}</label>
          <div class="row"><button class="btn" data-act="syncNow">지금 동기화</button><button class="btn ghost danger" data-act="logout">로그아웃</button></div>
          <p class="muted small" style="margin:0">로그아웃하면 이 기기의 데이터는 지워지고, 다시 로그인하면 클라우드에서 받아옵니다.</p>`
        : `<p class="muted small" style="margin:0">로그인하지 않아 이 기기에만 저장되고 있습니다. 로그인하면 지금 데이터가 계정으로 올라갑니다.</p><div><button class="btn pri" data-act="showLogin">로그인</button></div>`}
    </div></section>

    <section class="panel"><div class="panel-h"><h3>휴지통</h3><span class="spacer"></span><button class="btn sm" data-act="openTrash">열기</button></div>
      <div class="panel-b"><p class="muted small" style="margin:0">지운 현장·업체를 30일 동안 보관합니다. 열어서 되돌릴 수 있어요.</p>
      <div id="trashBox"></div></div></section>

    ${calFeedPanel()}

    <section class="panel"><div class="panel-h"><h3>백업</h3></div><div class="panel-b">
      <p class="muted small" style="margin:0">현장·일정·사진·업체 정보를 파일 하나로 저장합니다. 불러오면 더 최근에 고친 내용이 남습니다.</p>
      <div class="row"><button class="btn" data-act="exportBackup">백업 파일 만들기</button><button class="btn" data-act="importBackup">백업 불러오기</button></div>
    </div></section>

    <section class="panel"><div class="panel-h"><h3>서버 연결</h3></div><div class="panel-b">
      ${fromFile?`<dl class="kv"><dt>주소</dt><dd>${esc(url)}</dd><dt>설정 위치</dt><dd>config.js</dd></dl>`
      :`<p class="muted small" style="margin:0">Supabase 프로젝트의 Project URL과 Publishable key(또는 anon key)를 넣습니다. config.js에 넣어두면 기기마다 입력하지 않아도 됩니다.</p>
        <label class="fl">Project URL<input class="f" id="set-sburl" placeholder="https://xxxx.supabase.co" value="${esc(url)}"></label>
        <label class="fl">Publishable key<input class="f" id="set-sbkey" value="${esc(key)}"></label>
        <div><button class="btn pri" data-act="saveSb">연결</button></div>`}
    </div></section>

    <section class="panel"><div class="panel-h"><h3>앱 정보</h3></div><div class="panel-b">
      <dl class="kv"><dt>버전</dt><dd>${APP_VERSION}</dd><dt>현장</dt><dd>${S.projects.size}곳</dd><dt>업체</dt><dd>${S.vendors.size}곳</dd></dl>
      <div><button class="btn" data-act="checkUpdate">업데이트 확인</button></div>
    </div></section>
  </div></div>`;
}
async function exportBackup(){
  flushWrites();
  const recs=(await idb.all()).filter(r=>!r.deleted).map(({col,id,data,updated})=>({col,id,data,updated}));
  const blob=new Blob([JSON.stringify({app:'interior-estimate',version:1,exportedAt:new Date().toISOString(),records:recs})],{type:'application/json'});
  const d=new Date(), stamp=`${d.getFullYear()}${String(d.getMonth()+1).padStart(2,'0')}${String(d.getDate()).padStart(2,'0')}`;
  await shareOrDownload(`견적앱_백업_${stamp}.json`,blob);
}
async function importBackup(file){
  try{
    const j=JSON.parse(await file.text());
    if(j.app!=='interior-estimate'||!Array.isArray(j.records)) throw new Error('견적 앱 백업 파일이 아닙니다.');
    let n=0;
    for(const r of j.records){
      const key=r.col+'/'+r.id, local=await idb.get(key);
      if(local && local.updated>=r.updated) continue;
      await idb.put({key,col:r.col,id:r.id,data:r.data,updated:r.updated,dirty:true,deleted:false});
      applyRecord(r.col,r.id,r.data); n++;
    }
    if(!S.estimates.has(S.curId)) setCur([...S.estimates.keys()][0]||null);
    render(); scheduleSync(300);
    toast(n?`${n}건을 불러왔습니다`:'새로 불러올 내용이 없습니다 (이미 최신)');
  }catch(e){ toast('불러오지 못했습니다: '+(e.message||e)); }
}

/* ---------- photo handling ---------- */
let photoTarget=null;
async function fileToThumb(file){
  const img=await loadImage(file);
  const W=480,H=360,c=document.createElement('canvas'); c.width=W;c.height=H; const g=c.getContext('2d');
  const s=Math.max(W/img.width,H/img.height), w=img.width*s, h=img.height*s; g.drawImage(img,(W-w)/2,(H-h)/2,w,h);
  return c.toDataURL('image/jpeg',.78);
}
async function applyPhoto(file){
  if(!file||!photoTarget) return;
  let data; try{ data=await fileToThumb(file); }catch(e){ toast(e.message); return; }
  const t=photoTarget; photoTarget=null;
  if(t.kind==='mat'){ const m=S.materials.get(t.id); if(m){ m.image=data; saveMat(m); } }
  else { const e=cur(); const p=e.processes[t.pi]; const l=p.lines[t.li];
    let m=l.mid&&S.materials.get(l.mid);
    if(!m){ m={id:uid(),name:l.name||'자재',spec:l.spec,process:p.k,unit:l.unit,unitPrice:num(l.matPrice),coverage:1,loss:0,mode:'area',note:'',updated:Date.now()}; S.materials.set(m.id,m); l.mid=m.id; saveEst(e); }
    m.image=data; saveMat(m); }
  render(); toast('사진을 넣었습니다');
}

/* ---------- events ---------- */
function setPath(obj,path,val){ const ks=path.split('.'); let o=obj; ks.slice(0,-1).forEach(k=>o=o[k]??=({})); o[ks.at(-1)]=val; }
/* 아이폰 사파리처럼 field-sizing을 모르는 브라우저에서도 칸이 내용만큼 늘어나게 */
const FIELD_SIZING = (()=>{ try{ return CSS.supports('field-sizing','content'); }catch{ return false; } })();
let MEASURE=null;
function autoSizeInput(el){
  if(FIELD_SIZING || !(el instanceof HTMLInputElement)) return;
  if(['checkbox','radio','date','file'].includes(el.type) || !el.closest('table.t')) return;
  if(window.innerWidth<=760){ el.style.width=''; return; }
  if(!MEASURE){ MEASURE=document.createElement('span');
    MEASURE.style.cssText='position:absolute;visibility:hidden;white-space:pre;left:-9999px;top:0'; document.body.appendChild(MEASURE); }
  const cs=getComputedStyle(el);
  MEASURE.style.font=cs.font; MEASURE.style.letterSpacing=cs.letterSpacing;
  MEASURE.textContent=el.value||el.placeholder||'';
  const min = el.classList.contains('num') ? 96 : (/-(name|spec|memo|note)$/.test(el.id) ? 150 : 64);
  el.style.width = Math.min(el.classList.contains('num')?220:680, Math.max(min, MEASURE.offsetWidth+26)) + 'px';
}
function growArea(el){ if(!el||el.tagName!=='TEXTAREA') return; el.style.height='auto'; el.style.height=(el.scrollHeight+2)+'px'; }
function autoSizeAll(){
  if(!FIELD_SIZING) document.querySelectorAll('table.t input.f').forEach(autoSizeInput);
  document.querySelectorAll('textarea.grow').forEach(growArea);
}
window.addEventListener('resize',()=>{ clearTimeout(window.__asz); window.__asz=setTimeout(autoSizeAll,150); });
document.addEventListener('input',ev=>{
  const t=ev.target;
  autoSizeInput(t); growArea(t);
  if(t.type==='tel'){                       // 연락처는 적는 대로 - 를 넣어줍니다
    const before=t.value, pos=t.selectionStart??before.length, f=formatPhone(before);
    if(f!==before){
      const atEnd=pos>=before.length; t.value=f;
      try{ const c=atEnd?f.length:Math.min(pos+(f.length-before.length),f.length); t.setSelectionRange(c,c); }catch{}
    }
  }
  if(t.dataset?.calcfield){                 // 자재 계산기: 적는 대로 결과만 고쳐 그립니다
    CALC[t.dataset.calcfield]=t.value;
    if(t.dataset.calcfield==='size'){
      const m=S.materials.get(CALC.mid), sz=parseSize(CALC.size), h=document.getElementById('calc-size-hint');
      if(h) h.textContent = sz.m2>0 ? `${m?.unit||'개'} 하나 ${showM2(sz.m2)}㎡` : '';
    }
    refreshCalc(); return;
  }
  if(t.dataset?.size){                      // 면적: 숫자 칸 + 단위 선택
    const e=cur(); if(!e) return;
    if(t.dataset.size==='val') e.client.sizeVal=t.value.replace(/[^\d.]/g,'');
    else e.client.sizeUnit=t.value;
    e.client.size=sizeText(e.client);       // 견적서에 찍히는 문구
    applyTempArea(e); saveEst(e);
    if(VIEW==='est'){ const tp=(e.processes||[]).findIndex(x=>x.k==='temp');
      if(tp>=0){ const ar=document.getElementById(`p${tp}-area`); if(ar) ar.value=e.processes[tp].area||'';
        (e.processes[tp].lines||[]).forEach((l,li)=>{ const q=document.getElementById(`p${tp}l${li}-qty`); if(q&&document.activeElement!==q) q.value=l.qty; }); recalc(); } }
    const el=document.getElementById('o-size-conv'); if(el) el.textContent=sizeConv(e.client);
    return;
  }
  if(t.dataset?.area!==undefined){          // 한 칸에서 ㎡·평 둘 다 입력 (평은 올림 표시)
    const pi=+t.dataset.area, e=cur(), p=e?.processes[pi]; if(!p) return;
    const a=parseArea(t.value);
    p.areaText=t.value; p.area=a.m2; saveEst(e);
    const hint=document.getElementById(`o-p${pi}-unit`); if(hint) hint.textContent=areaHint(t.value);
    recalc(); return;
  }
  if(t.dataset?.skn!==undefined){                   // 색 이름 (실측 · 점검 …)
    const k=t.dataset.skn;
    S.company=S.company||{}; S.company.kinds=S.company.kinds||{};
    S.company.kinds[k]=t.value; saveCo();
    t.size=Math.max(2,t.value.length);
    document.querySelectorAll('.swn[data-skn="'+k+'"]').forEach(x=>{ if(x!==t){ x.value=t.value; x.size=Math.max(2,t.value.length); } });
    return;
  }
  if(t.dataset?.srow!==undefined){                  // 공정 줄 이름
    const p=curProj(); if(p){ ensureRows(p); p.rows[+t.dataset.srow]=t.value; saveProj(p); renumberSched(); }
    return;
  }
  if(t.dataset?.slab!==undefined){                  // 막대 아래 업체 이름
    const p=curProj(); const tk=(p?.tasks||[]).find(x=>x.id===t.dataset.slab);
    if(tk){ tk.name=t.value; t.size=labSize(t.value); t.title=t.value||'업체 이름을 적습니다'; saveProj(p); }
    return;
  }
  const b=t.dataset?.bind; if(!b) return;
  let val = t.type==='checkbox' ? t.checked : t.value;
  if('num' in t.dataset) val=num(val);
  if('numEmpty' in t.dataset) val = t.value===''?'':num(t.value);
  const [kind,...rest]=b.split(':');
  if(kind==='est'){ const e=cur(); setPath(e,rest[0],val); saveEst(e);
    if(rest[0]==='client.size'){ const el=document.getElementById('o-size-conv'); if(el) el.textContent=sizeHint(val); }
    if(VIEW==='doc'||(VIEW==='est'&&EST_TAB==='contract')) refreshDoc(); else { recalc(); if(rest[0]==='title'){ const o=document.querySelector(`#estSel option[value="${e.id}"]`); if(o) o.textContent=`${e.title} · ${e.client.name||''}`; } } }
  else if(kind==='proc'){ const e=cur(); e.processes[+rest[0]][rest[1]]=val; saveEst(e); recalc(); }
  else if(kind==='line'){ const e=cur(), p=e.processes[+rest[0]], l=p.lines[+rest[1]];
    l[rest[2]]=val; if(rest[2]==='qty') l.autoQty=false; saveEst(e); recalc();
    clearTimeout(LINE_SYNC[l.mid||('n'+rest[0]+'_'+rest[1])]);
    LINE_SYNC[l.mid||('n'+rest[0]+'_'+rest[1])]=setTimeout(()=>syncLineToMaterial(e,p,l),1200); }
  else if(kind==='mat'){ const m=S.materials.get(rest[0]); if(!m) return; m[rest[1]]=val;
    if(rest[1]==='coverage'){ m.mode=val>0?'area':'qty'; m.coverageBasis=''; }
    m.updated=Date.now(); saveMat(m);
    if(['name','spec','unit','unitPrice','laborPrice'].includes(rest[1])){
      clearTimeout(MAT_SYNC[m.id]);
      MAT_SYNC[m.id]=setTimeout(async ()=>{
        const used=linesUsing(m.id);
        if(!used.length) return;
        const ok=await askConfirm({title:`“${m.name||'이 자재'}”를 쓰는 견적 ${used.length}곳도 바꿀까요?`,
          lines:[`단가표: ${won(m.unitPrice)}원 / ${esc(m.unit||'')}`,'바꾸지 않으면 기존 견적 금액은 그대로 남습니다'],
          ok:'네, 견적도 바꿉니다', cancel:'아니요, 단가표만', danger:false});
        if(ok){ const n=syncMaterialToLines(m); toast(`견적 ${n}곳을 함께 고쳤습니다`); render(); }
      },1500);
    }
    const o=document.getElementById('o-m-'+m.id); if(o) o.innerHTML=perM2Html(matPerM2(m)); }
  else if(kind==='rev'){ const it=IMPORT.items[+rest[0]]; it[rest[1]]=val; if(rest[1]==='coverage') it.mode=val>0?'area':'qty'; saveImportDraft();
    const o=document.getElementById('o-rv-'+rest[0]); if(o) o.innerHTML=perM2Html(matPerM2(it)); }
  else if(kind==='vsheet'){ const v=S.vendors.get(rest[0]); const s=(v?.sheets||[]).find(x=>x.id===rest[1]);
    if(!v||!s) return; s[rest[2]]=val; saveVendor(v); }
  else if(kind==='vendor'){ const v=S.vendors.get(rest[0]); if(!v) return; v[rest[1]]=val; saveVendor(v);
    if(rest[1]==='name'){ S.materials.forEach(m=>{ if(m.vendorId===v.id&&m.vendor!==val){ m.vendor=val; saveMat(m); } });
      S.estimates.forEach(e=>{ let hit=false; (e.processes||[]).forEach(p=>{ if(p.vendorId===v.id&&p.vendor!==val){ p.vendor=val; hit=true; } }); if(hit) saveEst(e); }); } }
  else if(kind==='co'){ S.company[rest[0]]=val; saveCo();
    if(VIEW==='est'&&(EST_TAB==='quote'||EST_TAB==='extra')) refreshQuote(); else refreshDoc();
    const sm=document.querySelector('details.co > summary');
    if(sm && rest[0]==='name') sm.textContent='우리 업체 정보 '+(val?'· '+val:'(견적서·계약서에 들어갑니다)'); }
  else if(kind==='qr'){ if(!QREAD) return;
    if(rest[0]==='-'){ QREAD[rest[1]]=val; return; }
    const r=QREAD.rows[+rest[0]]; if(!r) return;
    r[rest[1]] = rest[1]==='amt' ? num(val) : val;
    if(rest[1]==='on'||rest[1]==='amt') qrRecalc();
    return; }
  else if(kind==='sp'){ ANAL_DRAFT[rest[0]]=val; return; }
  else if(kind==='spend'){ const p=curProj(); const s=(p?.spend||[]).find(x=>x.id===rest[0]); if(!s) return;
    s[rest[1]] = rest[1]==='amt' ? num(val) : val; saveProj(p); }
  else if(kind==='q'){ const p=curProj(); if(!p) return; const q=sheetAt(p); q[rest[0]]=val; saveProj(p); refreshQuote(); }
  else if(kind==='pay'){ const p=curProj(); const x=(p?.pays||[]).find(y=>y.id===rest[0]); if(!x) return;
    x[rest[1]] = rest[1]==='amt' ? num(val) : val;
    saveProj(p);
    if(rest[1]==='amt'||rest[1]==='d') payRecalc(); }
  else if(kind==='qrow'){ const p=curProj(); if(!p) return; const q=sheetAt(p); const i=+rest[0], f=+rest[1];
    if(!q.rows[i]) return;
    q.rows[i][f] = f===2 ? num(val) : val;
    /* 적는 즉시 그 줄에 형광펜 표시를 답니다 */
    const tr=t.closest('tr');
    if(tr){ const m=rowMark(q.rows[i]); tr.classList.toggle('svc',m==='svc'); tr.classList.toggle('neg',m==='neg'); }
    saveProj(p); refreshQuote(); }
  else if(kind==='qex'){ const p=curProj(); if(!p) return; const q=sheetAt(p); const x=q.extras[+rest[0]]; if(!x) return;
    x[rest[1]] = rest[1]==='v' ? num(val) : val;
    saveProj(p);
    if(rest[1]==='base'||rest[1]==='mode') render(); else refreshQuote(); }
  else if(kind==='proj'){ const p=curProj(); if(!p) return; p[rest[0]]=val; saveProj(p);
    if(rest[0]==='address'||rest[0]==='note'){
      const box=document.getElementById('siteBox');
      const row=box&&box.querySelectorAll('summary .sb-row b')[rest[0]==='address'?0:1];
      if(row) row.innerHTML = val ? esc(val) : '<span class="sb-empty">'+(rest[0]==='address'?'현장 주소를 적어주세요':'안내사항을 적어주세요')+'</span>';
    }
    if(rest[0]==='name'){ const o=document.querySelector(`#projSel option[value="${p.id}"]`); if(o) o.textContent=val+(p.share?.on?' · 공유중':''); } }
  else if(kind==='task'){ const p=curProj(); const ti=+rest[0], t=p?.tasks?.[ti]; if(!t) return; t[rest[1]]=val;
    const endEl=document.getElementById('t'+ti+'-e');
    if(rest[1]==='start'){
      if(val) t.end=val;                                   // 시작일을 바꾸면 종료일도 그 날로 맞춥니다
      if(endEl){ endEl.min=val||''; if(endEl.value!==t.end) endEl.value=t.end||''; }
    }
    if(rest[1]==='end' && t.start && val && dnum(val)<dnum(t.start)){
      t.end=t.start;                                        // 시작일보다 앞선 날은 못 넣습니다
      if(endEl) endEl.value=t.end;
      toast('종료일은 시작일보다 앞설 수 없습니다');
    }
    saveProj(p);
    const g=document.querySelector('.gantt'); if(g) g.innerHTML=ganttHTML(p,projRange(p));
    if(rest[1]==='name'){ const lb=document.querySelector('.sh .lab[data-slab="'+t.id+'"]'); if(lb&&lb!==ev.target) lb.value=val; }
    else if(['start','end'].includes(rest[1])) repaintSched(); }
  else if(kind==='mtask'){                              // 전체 달력에서 고치기
    const p=S.projects.get(rest[0]); const tk=(p?.tasks||[]).find(x=>x.id===rest[1]); if(!tk) return;
    tk[rest[2]]=val;
    if(rest[2]==='start' && val) tk.end=val;
    if(rest[2]==='end' && tk.start && val && dnum(val)<dnum(tk.start)){ tk.end=tk.start; toast('종료일은 시작일보다 앞설 수 없습니다'); }
    saveProj(p); }
  else if(kind==='file'){ const p=curProj(); const f=(p?.files||[]).find(x=>x.id===rest[0]); if(!f) return;
    if(rest[1]==='folderId' && val==='__new'){ t.value=f.folderId||'';
      newFolderFlow(p,{tid:f.taskId||'',link:!!(f.taskId&&!taskFolder(p,f.taskId)),files:[f],sweep:!!f.taskId}); return; }
    f[rest[1]]=val; saveProj(p);
    if(rest[1]==='folderId' || rest[1]==='shared' || rest[1]==='taskId') render(); }
  else if(kind==='exfile'){ const p=curProj(); const f=(p?.excel||[]).find(x=>x.id===rest[0]); if(!f) return; f[rest[1]]=val; saveProj(p);
    if(rest[1]==='shared'||rest[1]==='doc') render(); }
  else if(kind==='folder'){ const p=curProj(); const fd=folderOf(p,rest[0]); if(!fd) return; fd[rest[1]]=val; saveProj(p); }
});
function handleSelectChange(t){
  if(t.dataset.unitsel){
    const m=S.materials.get(t.dataset.unitsel); if(!m) return;
    if(t.value==='__custom'){ CUSTOM_UNIT.add(m.id); m.unit=''; }
    else { CUSTOM_UNIT.delete(m.id); m.unit=t.value; }
    m.updated=Date.now(); saveMat(m); syncMaterialToLines(m); render();
    if(t.value==='__custom') setTimeout(()=>document.getElementById('m-'+m.id+'-unit')?.focus(),60);
    return;
  }
  if(t.dataset.vendorpick!==undefined){ LINE_VENDOR[+t.dataset.vendorpick]=t.value; render(); return; }
  if(t.dataset.linevendor){
    const [pi,li]=t.dataset.linevendor.split(':').map(Number), e=cur(), l=e?.processes[pi]?.lines[li]; if(!l) return;
    l.vendorId=t.value||''; l.vendor=vendorName(t.value);
    if(l.mid){ const m=S.materials.get(l.mid); if(m && l.vendorId && m.vendorId!==l.vendorId) l.mid=''; }
    saveEst(e); render(); return;
  }
  if(t.dataset.linemat){
    const [pi,li]=t.dataset.linemat.split(':').map(Number), e=cur(), p=e?.processes[pi], l=p?.lines[li]; if(!l) return;
    if(t.value==='__custom'){ l.mid=''; }
    else{
      const m=S.materials.get(t.value); if(!m) return;
      l.mid=m.id; l.name=m.name; l.spec=m.spec||''; l.unit=m.unit||l.unit||'㎡';
      l.matPrice=num(m.unitPrice); l.laborPrice=num(m.laborPrice||0);
      if(m.vendorId){ l.vendorId=m.vendorId; l.vendor=vendorName(m.vendorId); }
    }
    saveEst(e); render();
    if(t.value==='__custom') setTimeout(()=>document.getElementById(`p${pi}l${li}-name`)?.focus(),60);
    return;
  }
  if(t.dataset.lineunit){
    const [pi,li]=t.dataset.lineunit.split(':').map(Number), e=cur(), l=e?.processes[pi]?.lines[li]; if(!l) return;
    l.unit = t.value==='__custom' ? '' : t.value;
    saveEst(e); render();
    if(t.value==='__custom') setTimeout(()=>document.getElementById(`p${pi}l${li}-unit`)?.focus(),60);
    return;
  }
  if(t.dataset.matvendor){                       // 자재의 업체 선택
    const m=S.materials.get(t.dataset.matvendor); if(!m) return;
    if(t.value==='__custom'){ m.vendorId=''; }
    else { m.vendorId=t.value; m.vendor=vendorName(t.value); }
    m.updated=Date.now(); saveMat(m); render();
    if(t.value==='__custom') setTimeout(()=>document.getElementById('m-'+m.id+'-vendor')?.focus(),60);
    return;
  }
  if(t.dataset.procvendor!==undefined){          // 견적 공정의 업체 선택
    const e=cur(), p=e?.processes[+t.dataset.procvendor]; if(!p) return;
    p.vendorId=t.value||''; p.vendor=vendorName(t.value); saveEst(e); render(); return;
  }
}
document.addEventListener('change',ev=>{
  const t=ev.target, a=t.dataset?.actChange;
  if(t.dataset?.pick!==undefined){ const id=t.dataset.pick;
    if(t.checked) GAL_PICK.add(id); else GAL_PICK.delete(id);
    render(); return; }
  if(t.dataset?.money){ t.value=won(num(t.value)); }
  if(t.dataset?.calcmat!==undefined){ CALC.mid=t.value; CALC.loss='';
    CALC.size=sizeFromMat(S.materials.get(t.value));    // 자재에 적힌 크기가 있으면 그대로 가져옵니다
    render(); return; }
  if(t.dataset?.taskworker!==undefined){       // 공정 일정의 담당 고르기
    const ti=+t.dataset.taskworker, p=curProj(), tk=p?.tasks?.[ti]; if(!tk) return;
    if(t.value==='__custom'){ CUSTOM_WORKER.add(tk.id); tk.worker=''; }
    else { CUSTOM_WORKER.delete(tk.id); tk.worker=t.value; }
    saveProj(p); render();
    if(t.value==='__custom') setTimeout(()=>document.getElementById('t'+ti+'-w')?.focus(),60);
    return;
  }
  if(t.dataset?.revunit!==undefined){          // 사진에서 읽은 줄의 단위 고르기
    const i=+t.dataset.revunit, it=IMPORT.items?.[i]; if(!it) return;
    if(t.value==='__custom'){ CUSTOM_UNIT_REV.add(i); it.unit=''; }
    else { CUSTOM_UNIT_REV.delete(i); it.unit=t.value; }
    saveImportDraft(true); render();
    if(t.value==='__custom') setTimeout(()=>document.getElementById('rv-'+i+'-unit')?.focus(),60);
    return;
  }
  if(t.dataset?.unitsel||t.dataset?.vendorpick!==undefined||t.dataset?.matvendor||t.dataset?.procvendor!==undefined||t.dataset?.lineunit||t.dataset?.linevendor||t.dataset?.linemat){ handleSelectChange(t); return; }
  if((t.dataset?.bind||'').startsWith('mtask:')){ if(/:(start|end)$/.test(t.dataset.bind)) render(); return; }
  if(!a) return;
  if(a==='pick'){ setCur(t.value); render(); }
  if(a==='addLine'&&t.value){ const e=cur(), p=e.processes[+t.dataset.pi], m=S.materials.get(t.value); if(m){ p.lines.push(lineFromMat(m)); saveEst(e); render(); } }
  if(a==='revAll'){ IMPORT.items.forEach(x=>x.on=t.checked); saveImportDraft(true); render(); }
  if(a==='revVendor'){ const v=t.value.trim(); IMPORT.items.forEach(x=>{ if(x.on) x.vendor=v; }); saveImportDraft(true); render(); }
  if(a==='revProc'&&t.value){ IMPORT.items.forEach(x=>{ if(x.on) x.process=t.value; }); saveImportDraft(true); render(); }
  if(a==='revUnitAll'&&t.value){ IMPORT.items.forEach((x,i)=>{ if(x.on){ x.unit=t.value; CUSTOM_UNIT_REV.delete(i); } }); saveImportDraft(true); render(); }
  if(t.id==='ct-amount'){ render(); return; }   // 공사대금을 고치면 지급 일정도 다시 나눠 보여줍니다
  if(a==='galTask'){ const p=curProj(); const v=t.value; if(!p||!v) return;
    const tid = v==='__none' ? '' : v;
    let n=0; (p.files||[]).forEach(f=>{ if(GAL_PICK.has(f.id)){ f.taskId=tid; n++; } });
    const tk=(p.tasks||[]).find(x=>x.id===tid);
    GAL_PICK.clear(); saveProj(p); render();
    toast(n+'장을 '+(tk?'“'+taskLabel(p,tk)+'”에 붙였습니다':'공정 미지정으로 바꿨습니다'));
    return; }
  if(a==='galMove'){ const p=curProj(); const v=t.value; if(!p||!v) return;
    let fid=v;
    if(v==='__new'){ t.value='';
      const picked=(p.files||[]).filter(f=>GAL_PICK.has(f.id));
      newFolderFlow(p,{tid:picked[0]?.taskId||'',files:picked,clearPick:true}); return; }
    let n=0;
    (p.files||[]).forEach(f=>{ if(GAL_PICK.has(f.id)){ f.folderId=fid; n++; } });
    GAL_PICK.clear(); saveProj(p); render();
    toast(n+'장을 “'+folderTitle(p,folderOf(p,fid))+'” 폴더로 옮겼습니다');
    return; }
  if(a==='folderTask'){ const p=curProj(); const fd=folderOf(p,t.dataset.id); if(!fd) return;
    (p.folders||[]).forEach(x=>{ if(x!==fd && x.taskId===t.value) x.taskId=''; });
    fd.taskId=t.value; saveProj(p); render(); return; }
  if(a==='schedFolder'){ const p=curProj(); const tid=t.dataset.id;
    if(t.value==='__new'){ render(); newFolderFlow(p,{tid,link:true,sweep:true}); return; }
    (p.folders||[]).forEach(x=>{ if(x.taskId===tid) x.taskId=''; });
    const fd=folderOf(p,t.value); if(fd) fd.taskId=tid;
    saveProj(p); render(); return; }
  if(a==='spEdit'){ analRecalc(); return; }
  if(a==='spMove'){ const p=curProj(); const sp=(p?.spend||[]).find(x=>x.id===t.dataset.id); if(!sp) return;
    if(!t.value||t.value===sp.proc) return;
    sp.proc=t.value; saveProj(p); ANAL_OPEN=t.value; render(); toast('“'+t.value+'”(으)로 옮겼습니다'); return; }
  if(a==='analVatBox'){ const p=curProj(); if(p){ p.analVat=t.checked; saveProj(p); render(); } return; }
  if(a==='qPickSel'){ QPICK_ID=t.value; return; }
  if(a==='schedFrom'){ const p=curProj(); if(p&&t.value){ p.schedStart=t.value; saveProj(p); render(); } return; }
  if(a==='schedDays'){ const p=curProj(); if(p){ p.schedDays=Math.max(7,Math.min(150,+t.value||33)); saveProj(p); render(); } return; }
  if(a==='pickProj'){ selectSite(t.value); render(); }
  if(a==='excelPick'){ const p=curProj(); const f=(p?.excel||[]).find(x=>x.id===t.value); EXCEL_SEL=t.value; showExcel(f); }
  if(a==='autoLogin'){ ls.set('autoLogin',t.checked?'1':'0'); if(!t.checked) ls.set('autoPw',null);
    toast(!t.checked?'자동 로그인을 껐습니다' : ls.get('autoPw')?'이 기기에서 자동으로 로그인합니다':'다음에 로그인할 때부터 자동으로 들어갑니다'); render(); }
  if(a==='shareOn'){ toggleShare(curProj(),t.checked); }
  if(a==='shareMemo'){ const p=curProj(); p.share={...(p.share||{}),showMemo:t.checked}; saveProj(p); publishShare(p); }
});
document.addEventListener('submit',async ev=>{
  if(ev.target.id==='newSiteForm'){
    ev.preventDefault();
    const name=$('#ns-name').value.trim(), addr0=$('#ns-addr').value.trim();
    if(!name && !addr0){ toast('현장 이름이나 주소 중 하나는 적어주세요'); $('#ns-name').focus(); return; }
    const n=newProject();
    n.name=name;                                   // 사용자가 쓴 이름을 현장 제목으로
    n.client=$('#ns-client').value.trim()||n.client;
    n.phone=$('#ns-phone').value.trim()||n.phone;
    n.address=$('#ns-addr').value.trim()||n.address;
    S.projects.set(n.id,n); S.curPid=n.id; ls.set('curPid',n.id); saveProj(n);
    HOME_NEW=false; HOME_SEL=n.id; render(); window.scrollTo(0,0);
    toast(`“${siteName(n)}” 현장을 만들었습니다`);
    return;
  }
  if(ev.target.id!=='loginForm') return;
  ev.preventDefault();
  const email=$('#lg-email').value.trim(), password=$('#lg-pw').value, auto=$('#lg-auto')?.checked!==false;
  AUTH.busy=true; AUTH.err=''; render();
  const {data,error}=await sb.auth.signInWithPassword({email,password});
  AUTH.busy=false;
  if(error){
    AUTH.err = /invalid/i.test(error.message) ? '이메일 또는 비밀번호가 맞지 않습니다.'
      : !navigator.onLine ? '인터넷에 연결된 상태에서 처음 로그인해주세요.'
      : isServerAsleep(error) ? SERVER_ASLEEP_MSG
      : error.message;
    render(); return; }
  ls.set('lastEmail',email); session=data.session; AUTH.skipped=false; ls.set('skipLogin',null);
  ls.set('autoLogin',auto?'1':'0');
  ls.set('autoPw',auto?btoa(unescape(encodeURIComponent(password))):null);
  render(); sync();
});
/* ✕ 를 누르면 물어볼 것들 — 글귀가 곧 물음입니다 */
const ASK_DEL={
  delLine:'이 자재 줄을 지울까요?',
  delTask:'이 공정을 지울까요?',
  monDel:'이 일정을 지울까요?',
  payDel:'이 입금 줄을 지울까요?',
  qDel:'이 견적 줄을 지울까요?',
  qDelEx:'이 항목을 지울까요?',
  revDel:'이 줄을 지울까요?',
  clearStamp:'도장을 지울까요?'
};
document.addEventListener('click',async ev=>{
  const t=ev.target.closest('[data-act]'); if(!t) return;
  if(t.tagName==='A') ev.preventDefault();
  const a=t.dataset.act, e=cur();
  /* ✕ 를 누르면 한 번 더 물어봅니다 (이미 따로 묻는 것은 여기 없습니다) */
  if(ASK_DEL[a] && !await askConfirm({title:ASK_DEL[a],ok:'네, 지웁니다',cancel:'아니요'})) return;
  switch(a){
    case 'view': VIEW=t.dataset.v; ls.set('view',VIEW);
      if(VIEW==='home'){ HOME_NEW=false; HOME_SEL=(S.curPid&&S.projects.has(S.curPid))?S.curPid:null; }   // 아래 “현장” 탭 = 지금 현장 메뉴
      render(); window.scrollTo(0,0); break;
    case 'renameSite': { ev.stopPropagation(); const p=S.projects.get(t.dataset.id); if(p && await editSiteBox(p)) render(); break; }
    case 'homeList': VIEW='home'; ls.set('view',VIEW); HOME_SEL=null; HOME_NEW=false; render(); window.scrollTo(0,0); break;  // 위 배너 = 전체 현장 목록
    case 'newEst': { const n=newEstimate(); S.estimates.set(n.id,n); setCur(n.id); saveEst(n); VIEW='est'; render(); break; }
    case 'dupEst': { const n=clone(e); n.id=uid(); n.title=e.title+' (복사)'; n.no=newEstimate().no; S.estimates.set(n.id,n); setCur(n.id); saveEst(n); render(); toast('복제했습니다'); break; }
    case 'delEst': if(await askConfirm({title:`“${e.title||'제목 없는 견적'}” 견적을 삭제할까요?`,lines:['되돌릴 수 없습니다'],ok:'네, 삭제합니다',cancel:'아니요'})){ deleteEst(e.id); setCur([...S.estimates.keys()][0]||null); render(); } break;
    case 'seed': seedExample(); break;
    case 'addProc': ensureProc(e,t.dataset.k); saveEst(e); render(); break;
    case 'delProc': { const p=e.processes[+t.dataset.pi]; if(!p) break;
      if(!await askConfirm({title:`${PMAP[p.k].n} 공정을 지울까요?`,
        lines:p.lines.length?[`이 공정에 적은 자재 ${p.lines.length}줄도 함께 지워집니다`]:[],
        ok:'네, 지웁니다',cancel:'아니요'})) break;
      e.processes.splice(+t.dataset.pi,1); saveEst(e); render(); break; }
    case 'addBlank': { const p=e.processes[+t.dataset.pi];
      p.lines.push({id:uid(),name:'',spec:'',unit:'㎡',qty:1,matPrice:0,laborPrice:0,memo:'',vendorId:LINE_VENDOR[+t.dataset.pi]||''}); saveEst(e); render(); }
      setTimeout(()=>{ const p=e.processes[+t.dataset.pi]; document.getElementById(`p${t.dataset.pi}l${p.lines.length-1}-name`)?.focus(); },60); break;
    case 'priceDlg': { const p=e.processes[+t.dataset.pi], l=p.lines[+t.dataset.li], m=l.mid&&S.materials.get(l.mid);
      if(!m) break;
      const others=linesUsing(m.id).filter(x=>x.l!==l).length;
      const same=num(m.unitPrice)===num(l.matPrice)&&num(m.laborPrice)===num(l.laborPrice);
      const pick=await priceBox({
        title:`“${m.name||'자재'}” 단가`,
        lines:[`단가표 — 재료비 ${won(m.unitPrice)}원 · 노무비 ${won(m.laborPrice||0)}원 / ${esc(m.unit||'')}`,
               `이 견적 줄 — 재료비 ${won(l.matPrice)}원 · 노무비 ${won(l.laborPrice||0)}원`,
               same?'두 금액이 같습니다':(others?`이 자재를 쓰는 다른 견적 줄 ${others}곳이 있습니다`:'다른 견적에는 쓰이지 않았습니다')],
        buttons:[
          {k:'pull', label:'단가표 금액 가져오기', disabled:same},
          {k:'push', label:'단가표를 이 금액으로 수정', disabled:same, danger:false},
        ]});
      if(pick==='pull'){ l.matPrice=num(m.unitPrice); l.laborPrice=num(m.laborPrice||0); l.name=m.name; l.spec=m.spec||''; l.unit=m.unit||l.unit; saveEst(e); render(); toast('단가표 금액을 가져왔습니다'); }
      else if(pick==='push'){
        let alsoLines=false;
        if(others){
          const r=await askConfirm({title:`다른 견적 ${others}곳도 바꿀까요?`,
            lines:[`${won(m.unitPrice)}원 → ${won(l.matPrice)}원`,'아니요를 고르면 단가표만 바뀝니다'],
            ok:'네, 함께 바꿉니다', cancel:'아니요, 단가표만', danger:false});
          alsoLines=!!r;
        }
        m.unitPrice=num(l.matPrice); m.laborPrice=num(l.laborPrice||0); m.updated=Date.now(); saveMat(m);
        if(alsoLines){ const n=syncMaterialToLines(m); toast(`단가표와 견적 ${n}곳을 바꿨습니다`); }
        else toast('단가표 금액을 바꿨습니다');
        render();
      }
      break; }
    case 'saveToMat': { const p=e.processes[+t.dataset.pi], l=p.lines[+t.dataset.li];
      if(!String(l.name||'').trim()){ toast('품명을 먼저 적어주세요'); break; }
      const ok=await askConfirm({title:`“${l.name}”을(를) 자재 단가표에 저장할까요?`,
        lines:[`재료비 ${won(l.matPrice||0)}원 · 노무비 ${won(l.laborPrice||0)}원 / ${esc(l.unit||'')}`,
               '앞으로 다른 견적에서도 골라 쓸 수 있습니다'],
        ok:'네, 저장합니다', cancel:'아니요', danger:false});
      if(!ok) break;
      syncLineToMaterial(e,p,l);
      const m2=l.mid&&S.materials.get(l.mid);
      if(m2){ m2.laborPrice=num(l.laborPrice||0); saveMat(m2); }
      render(); toast('자재 단가표에 저장했습니다'); break; }
    case 'pullPrice': { const l=e.processes[+t.dataset.pi].lines[+t.dataset.li], m=S.materials.get(l.mid);
      if(m){ l.matPrice=num(m.unitPrice); l.name=m.name; l.spec=m.spec||''; l.unit=m.unit||l.unit; saveEst(e); render(); toast('단가표 금액을 가져왔습니다'); } break; }
    case 'pushPrice': { const l=e.processes[+t.dataset.pi].lines[+t.dataset.li], m=S.materials.get(l.mid);
      if(!m) break;
      const others=linesUsing(m.id).filter(x=>x.l!==l).length;
      const res=await askConfirm({title:`단가표의 “${m.name||'자재'}” 금액을 바꿀까요?`,
        lines:[`${won(m.unitPrice)}원 → ${won(l.matPrice)}원`, others?`이 자재를 쓰는 다른 견적 줄 ${others}곳이 있습니다`:'다른 견적에는 쓰이지 않았습니다'],
        ok:'네, 단가표를 바꿉니다', cancel:'아니요', danger:false,
        checkbox: others?{label:`다른 견적 ${others}곳의 금액도 함께 바꾸기`,checked:false}:null});
      if(!res) break;
      m.unitPrice=num(l.matPrice); m.updated=Date.now(); saveMat(m);
      if(res&&res.checked){ const n=syncMaterialToLines(m); toast(`단가표와 견적 ${n}곳을 바꿨습니다`); }
      else toast('단가표 금액을 바꿨습니다');
      render(); break; }
    case 'moveLine': { const p=e.processes[+t.dataset.pi], li=+t.dataset.li, d=+t.dataset.d;
      if(li+d<0||li+d>=p.lines.length) break;
      [p.lines[li],p.lines[li+d]]=[p.lines[li+d],p.lines[li]]; saveEst(e); render();
      setTimeout(()=>document.querySelector(`[data-act="moveLine"][data-pi="${t.dataset.pi}"][data-li="${li+d}"][data-d="${d}"]`)?.focus(),60);
      break; }
    case 'delLine': e.processes[+t.dataset.pi].lines.splice(+t.dataset.li,1); saveEst(e); render(); break;
    case 'refreshPrices': { let n=0; e.processes.forEach(p=>p.lines.forEach(l=>{ const m=l.mid&&S.materials.get(l.mid); if(m&&num(m.unitPrice)!==num(l.matPrice)){ l.matPrice=num(m.unitPrice); n++; } })); saveEst(e); render(); toast(n?`${n}개 자재 단가를 바꿨습니다`:'바뀐 단가가 없습니다'); break; }
    case 'goImport': VIEW='mat'; render(); $('#fileSheet').click(); break;
    case 'pickSheet': $('#fileSheet').removeAttribute('capture'); $('#fileSheet').click(); break;
    case 'shootSheet': $('#fileSheet').setAttribute('capture','environment'); $('#fileSheet').click(); break;
    case 'parse': parseSheets(); break;
    case 'reReadSheet': await reReadSheets([t.dataset.id]); break;
    case 'reReadAll': await reReadSheets([...S.sheets.keys()]); break;
    case 'revDel': { const i=+t.dataset.i; if(!IMPORT.items?.[i]) break;
      IMPORT.items.splice(i,1);
      { const keep=[...CUSTOM_UNIT_REV].filter(n=>n!==i).map(n=>n>i?n-1:n);
        CUSTOM_UNIT_REV.clear(); keep.forEach(n=>CUSTOM_UNIT_REV.add(n)); }
      if(!IMPORT.items.length){ clearImportDraft(); toast('읽어낸 목록을 모두 지웠습니다'); }
      else saveImportDraft(true);
      render(); break; }
    case 'revSave': saveReviewed(false); break;
    case 'revSaveAdd': saveReviewed(true); break;
    case 'revCancel': {
      const n=(IMPORT.items||[]).length;
      if(n && !await askConfirm({title:`읽어낸 자재 ${n}개를 버릴까요?`,
        lines:['저장하지 않은 목록이 사라집니다','올려 둔 사진은 그대로 남습니다'],
        ok:'네, 버립니다', cancel:'아니요, 계속 씁니다'})) break;
      clearImportDraft(); render(); break; }
    case 'goReview': VIEW='mat'; render(); setTimeout(()=>document.getElementById('revBar')?.scrollIntoView({block:'center'}),80); break;
    case 'matFilter': MAT_FILTER=t.dataset.k; render(); break;
    case 'vendorDoc': VENDOR_DOC={id:t.dataset.id,field:t.dataset.f}; $('#filePhoto').click(); break;
    case 'vendorSheet': VENDOR_SHEET=t.dataset.id; $('#fileVendorSheet').click(); break;
    case 'vendorSheetDel': { const v=S.vendors.get(t.dataset.id); const s=(v?.sheets||[]).find(x=>x.id===t.dataset.sid);
      if(!v||!s) break;
      if(!await askConfirm({title:'이 단가표 사진을 지울까요?',lines:['업체 정보는 그대로 남습니다'],ok:'네, 지웁니다',cancel:'아니요'})) break;
      try{ await sb?.storage.from('plans').remove([s.path]); }catch(err){ console.warn(err); }
      v.sheets=(v.sheets||[]).filter(x=>x.id!==s.id); saveVendor(v); render(); break; }
    case 'vendorSheetBig': { const v=S.vendors.get(t.dataset.id); const list=(v?.sheets||[]);
      const i=list.findIndex(x=>x.id===t.dataset.sid);
      if(list.length) openLightbox(list.map(s=>({url:s.url,name:v.name||'단가표',memo:s.memo||''})), Math.max(0,i));
      break; }
    case 'vendorDocDel': { const v=S.vendors.get(t.dataset.id); const f=v?.[t.dataset.f]; if(!v||!f) break;
      if(await askConfirm({title:'이 사진을 지울까요?',lines:['업체 정보는 그대로 남습니다'],ok:'네, 지웁니다',cancel:'아니요'})){
        try{ await sb?.storage.from('plans').remove([f.path]); }catch(err){ console.warn(err); }
        v[t.dataset.f]=null; saveVendor(v); render(); } break; }
    case 'addVendor': { const v={id:uid(),name:'',process:'all',mobile:'',tel:'',fax:'',bankName:'',bankNo:'',bankHolder:'',memo:'',updated:Date.now()};
      S.vendors.set(v.id,v); saveVendor(v); render(); setTimeout(()=>document.getElementById('v-'+v.id+'-name')?.focus(),60); break; }
    case 'delVendor': { const v=S.vendors.get(t.dataset.id); if(!v) break;
      const used=[...S.materials.values()].filter(m=>m.vendorId===v.id).length;
      if(await askConfirm({title:`“${v.name||'이름 없는 업체'}”를 지울까요?`,
        lines:[used?`이 업체로 등록된 자재 ${used}개는 “업체 없음”이 됩니다`:'등록된 자재가 없습니다','자재와 견적 금액은 그대로 남습니다'],
        ok:'네, 지웁니다',cancel:'아니요'})){
        S.materials.forEach(m=>{ if(m.vendorId===v.id){ m.vendorId=''; m.vendor=''; saveMat(m); } });
        deleteVendor(v.id); render(); } break; }
    case 'vendorMats': VENDOR_FILTER=t.dataset.id; MAT_FILTER='all'; VIEW='mat'; ls.set('view',VIEW); render(); window.scrollTo(0,0); break;
    case 'vendorFilter': VENDOR_FILTER=t.dataset.v; render(); break;
    case 'delSheet': { const s=S.sheets.get(t.dataset.id); if(!s) break;
      if(await askConfirm({title:'이 단가표 사진을 지울까요?',lines:['사진에서 만든 자재는 그대로 남습니다'],ok:'네, 지웁니다',cancel:'아니요'})){
        try{ await sb?.storage.from('plans').remove([s.path]); }catch(err){ console.warn(err); }
        S.sheets.delete(s.id); writeRecord('sheets',s.id,null,true); render(); } break; }
    case 'addMat': { const m={id:uid(),name:'',spec:'',process:MAT_FILTER==='all'?'etc':MAT_FILTER,unit:'㎡',unitPrice:0,laborPrice:0,coverage:1,loss:0,mode:'area',note:'',updated:Date.now()}; S.materials.set(m.id,m); NEW_MATS.push(m.id); saveMat(m); render();
      const el=document.getElementById('m-'+m.id+'-name');
      el?.scrollIntoView({block:'center'}); el?.select(); break; }
    case 'delMat': { const m=S.materials.get(t.dataset.id);
      if(await askConfirm({title:`“${m.name||'이름 없는 자재'}”을(를) 단가표에서 지울까요?`,lines:['이미 만든 견적의 금액은 그대로 유지됩니다'],ok:'네, 지웁니다',cancel:'아니요'})){ deleteMat(m.id); render(); } break; }
    case 'sortMats': NEW_MATS.length=0; render(); toast('자재를 공정·이름순으로 정리했습니다'); break;
    case 'matPhoto': photoTarget={kind:'mat',id:t.dataset.id}; $('#filePhoto').click(); break;
    case 'linePhoto': photoTarget={kind:'line',pi:+t.dataset.pi,li:+t.dataset.li}; $('#filePhoto').click(); break;
    case 'docMode': DOC_MODE = t.dataset.m==='contract'?'contract':'quote'; render(); break;
    case 'ctSplit': { const e=cur(); if(!e) break;
      const d=ctData(e), auto=splitPay(d.amount);
      e.contract=e.contract||{}; e.contract.pay=e.contract.pay||{};
      PAYKEYS.forEach(({k})=>{ e.contract.pay[k]={...(e.contract.pay[k]||{}), amount:auto[k]}; });
      saveEst(e); render(); toast('공사대금을 다시 나눴습니다'); break; }
    case 'toggleSum': SUM_OPEN=!SUM_OPEN; ls.set('sumOpen',SUM_OPEN?null:'0'); render(); break;
    case 'toggleCalc': CALC_OPEN=!CALC_OPEN; ls.set('calcOpen',CALC_OPEN?'1':null); render(); break;
    case 'calcUseSite': { const e=cur(); const m2=estAreaM2(e); if(!m2){ toast('현장 면적이 아직 없습니다'); break; }
      CALC.area=String(r1(m2)); render(); break; }
    case 'calcSaveSize': { const m=S.materials.get(CALC.mid), sz=parseSize(CALC.size);
      if(!m||!(sz.m2>0)) break;
      if(!await askConfirm({title:`“${m.name||'이 자재'}”의 크기를 ${showM2(sz.m2)}㎡로 저장할까요?`,
        lines:[`${m.unit||'개'} 하나가 덮는 면적으로 자재 단가표에 적어 둡니다`,'다음부터는 이 자재를 고르면 바로 계산됩니다','이미 만든 견적의 금액은 그대로입니다'],
        ok:'네, 저장합니다', cancel:'아니요', danger:false})) break;
      m.coverage=sz.m2; m.mode='area'; m.coverageBasis=''; m.updated=Date.now(); saveMat(m);
      render(); toast('자재에 크기를 적어 두었습니다'); break; }
    case 'calcToLine': { const e=cur(); const c=calcMat();
      if(!e||!c||!c.qty){ toast('자재와 면적을 먼저 넣어주세요'); break; }
      const p=ensureProc(e,c.m.process);
      const l=lineFromMat(c.m); l.qty=c.qty; l.autoQty=false;
      l.memo=`${r1(c.a.m2)}㎡ · 로스 ${c.loss}%`;
      p.lines.push(l); saveEst(e); render();
      toast(`${(PMAP[c.m.process]||PMAP.etc).n}에 줄을 넣었습니다`); break; }
    case 'toggleProc': { const e=cur(), p=e?.processes[+t.dataset.pi]; if(!p) break;
      setProcClosed(e,p,!isProcClosed(e,p)); render(); break; }
    case 'toggleAllProcs': { const e=cur(); if(!e) break;
      const close=!e.processes.every(p=>isProcClosed(e,p));
      e.processes.forEach(p=>setProcClosed(e,p,close)); render(); break; }
    case 'print': if(VIEW==='doc'||(VIEW==='est'&&['contract','quote','extra'].includes(EST_TAB))) prepPrint(); flushWrites(); window.print(); break;
    case 'printPreview': showPrintPreview(); break;
    case 'download': downloadDoc(); break;
    case 'syncNow': if(!sb||!session){ VIEW='set'; render(); } else sync(); break;
    case 'skipLogin': AUTH.skipped=true; ls.set('skipLogin','1'); render(); break;
    case 'showLogin': AUTH.skipped=false; ls.set('skipLogin',null); render(); break;
    case 'logout': if(confirm('로그아웃할까요? 올리지 못한 변경사항이 있으면 먼저 올린 뒤 이 기기의 데이터를 지웁니다.')) logout(); break;
    case 'saveSb': { ls.set('sb_url',$('#set-sburl').value.trim()||null); ls.set('sb_key',$('#set-sbkey').value.trim()||null); await connectSupabase(); render(); toast(sb?'서버에 연결했습니다':'연결 정보를 확인해주세요'); break; }
    case 'estMode': EST_MODE=t.dataset.m; ls.set('estMode',EST_MODE); VIEW='est'; ls.set('view',VIEW); render();
      if(EST_MODE==='excel'){ const p=curProj(); const f=(p?.excel||[]).slice().sort((a,b)=>(b.at||0)-(a.at||0))[0]; if(f&&!EXCEL_HTML) showExcel(f); }
      break;
    case 'pickExcel': PICK_DOC=t.dataset.doc||''; $('#fileExcel').click(); break;
    case 'xlsTab': { if(!XLS) break; XLS.sel=+t.dataset.i; paintExcel(); break; }
    case 'xlsUndo': undoExcel(); break;
    case 'xlsZoom': { const z=t.dataset.z;
      if(z==='0') XLS_ZOOM=1;
      else if(z==='fit'){
        const stage=document.querySelector('.xls-stage'), tb=document.querySelector('table.xls');
        if(stage&&tb){ const cur=XLS_ZOOM||1; const need=(tb.offsetWidth||tb.scrollWidth)*cur; XLS_ZOOM=Math.min(1,Math.max(0.1,(stage.clientWidth-10)/need)); }
      }
      else XLS_ZOOM=Math.min(3,Math.max(0.1,XLS_ZOOM+(+z)*(XLS_ZOOM<0.5?0.05:0.1)));
      XLS_ZOOM=Math.round(XLS_ZOOM*100)/100; paintExcel(); break; }
    case 'officeView': { const p=curProj(); const f=(p?.excel||[]).find(x=>x.id===(t.dataset.id||EXCEL_SEL))||(p?.excel||[])[0];
      if(!f) break;
      if(!await askConfirm({title:'엑셀 원본 그대로 보기',
        lines:['마이크로소프트 오피스 미리보기로 파일을 엽니다','이 방식은 파일 주소를 마이크로소프트 서버에 보내 화면을 받아옵니다','보기만 가능하고 수정은 안 됩니다'],
        ok:'네, 열겠습니다', cancel:'아니요', danger:false})) break;
      const box=document.createElement('div'); box.className='modal';
      box.innerHTML=`<div class="modal-b" style="width:min(1400px,98vw);height:92vh;display:flex;flex-direction:column;gap:8px">
        <div class="row"><b style="flex:1;min-width:120px">${esc(f.name)}</b>
          <div class="row" style="gap:4px">
            <button class="btn ghost sm" data-oz="-1" title="축소">−</button>
            <button class="btn ghost sm" data-oz="0" id="ozLabel">100%</button>
            <button class="btn ghost sm" data-oz="1" title="확대">＋</button>
          </div>
          <button class="btn sm" data-x="edit">앱에서 편집</button>
          <a class="btn sm" href="${esc(f.url)}" target="_blank" rel="noopener" download>엑셀로 열기</a>
          <button class="btn sm" data-x="close">닫기</button></div>
        <div style="flex:1;overflow:auto"><iframe id="ozFrame" src="https://view.officeapps.live.com/op/embed.aspx?src=${encodeURIComponent(f.url)}" style="width:100%;height:100%;min-height:600px;border:0;border-radius:8px;background:#fff"></iframe></div>
        <p class="muted small" style="margin:0">이 화면은 마이크로소프트 미리보기라 보기만 됩니다. 값을 고치려면 <b>앱에서 편집</b>을 누르세요.</p></div>`;
      let oz=1;
      box.addEventListener('click',ev=>{
        const z=ev.target.closest('[data-oz]');
        if(z){ const d=z.dataset.oz;
          oz = d==='0' ? 1 : Math.min(3,Math.max(0.3, oz + (+d)*0.1));
          oz=Math.round(oz*100)/100;
          const fr=box.querySelector('#ozFrame'); if(fr){ fr.style.zoom=oz; fr.style.width=(100/oz)+'%'; fr.style.height=(100/oz)+'%'; }
          const lb=box.querySelector('#ozLabel'); if(lb) lb.textContent=Math.round(oz*100)+'%';
          return; }
        const x=ev.target.closest('[data-x]');
        if(x&&x.dataset.x==='edit'){ box.remove(); EXCEL_SEL=f.id; showExcel(f); return; }
        if(x||ev.target===box) box.remove();
      });
      document.body.appendChild(box); break; }
    case 'saveXlsx': { if(!XLS) break;
      try{ const buf=await XLS.wb.xlsx.writeBuffer();
        await shareOrDownload((XLS.rec.name||'견적서').replace(/\.xlsx$/i,'')+'_수정.xlsx',
          new Blob([buf],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
      }catch(e){ toast('내려받지 못했습니다: '+(e.message||e)); } break; }
    case 'copySite': { ev.preventDefault(); ev.stopPropagation();
      const p=curProj(); if(!p) break;
      const txt=[p.address||'', p.note||''].filter(Boolean).join('\n');
      if(!txt){ toast('적어 둔 주소나 안내사항이 없습니다'); break; }
      copyText(txt, p.note ? '주소와 안내사항을 복사했습니다' : '주소를 복사했습니다'); break; }
    case 'estBig': { const p=curProj(); const f=(p?.excel||[]).find(x=>x.id===t.dataset.id); if(!f) break;
      openLightbox([{url:f.url,cap:f.name}],0); break; }
    case 'printEst': printEstFile(); break;
    case 'printExcel': { const st=document.getElementById('xlsStage'); if(!st){ toast('먼저 파일을 고르세요.'); break; }
      document.body.classList.add('printing-xls'); setTimeout(()=>{ window.print(); setTimeout(()=>document.body.classList.remove('printing-xls'),600); },80); break; }
    case 'estOpen': EST_OPEN=!EST_OPEN; ls.set('estOpen',EST_OPEN?'1':'0'); render(); break;
    case 'estTab': { EST_TAB = ['contract','quote','extra'].includes(t.dataset.m)?t.dataset.m:'file'; ls.set('estTab',EST_TAB); QPASTE=false;
      const p=curProj();
      if(EST_TAB==='quote') QSHEET=0;
      if(EST_TAB==='extra'&&p){ ensureQuote(p); p.extraQuotes=p.extraQuotes||[];
        if(!p.extraQuotes.length){ p.extraQuotes.push(newSheet(p)); saveProj(p); }
        if(QSHEET<1||QSHEET>p.extraQuotes.length) QSHEET=1; }
      render(); window.scrollTo(0,0); break; }
    case 'qSave': { const p=curProj(); if(!p) break; const q=sheetAt(p);
      const add=(p.extraQuotes||[]).some(x=>x===q);
      const kind=await askSaveKind(add?(q.name||'추가공사'):'견적서');
      if(kind) await saveQuoteFile(p,q,kind);
      break; }
    case 'qAdd': { const p=curProj(); const q=sheetAt(p); q.rows.push(['','',0,'']); saveProj(p); render();
      setTimeout(()=>document.querySelector('.qtbl tbody tr:last-child input')?.focus(),60); break; }
    case 'qAddSvc': { const p=curProj(); const q=sheetAt(p); q.rows.push(['','',0,'svc']); saveProj(p); render();
      setTimeout(()=>document.querySelector('.qsvctbl tbody tr:last-child input')?.focus(),60);
      toast('서비스 줄을 넣었습니다 · 합계에는 안 들어갑니다'); break; }
    case 'qDel': { const p=curProj(); const q=sheetAt(p); const i=+t.dataset.i;
      const gone=clone(q.rows[i]); if(!gone) break;
      q.rows.splice(i,1); if(!q.rows.length) q.rows=[['','',0,'']];
      saveProj(p); render();
      undoToast('견적 줄',()=>{ const p2=curProj(); if(!p2) return false; const q2=sheetAt(p2);
        if(q2.rows.length===1 && !q2.rows[0][0] && !num(q2.rows[0][2])) q2.rows=[];
        q2.rows.splice(Math.min(i,q2.rows.length),0,gone); saveProj(p2); return true; });
      break; }
    case 'qAddEx': { const p=curProj(); const q=sheetAt(p); q.extras.push({name:'',base:'run',mode:'%',v:0}); saveProj(p); render(); break; }
    case 'qDelEx': { const p=curProj(); const q=sheetAt(p); q.extras.splice(+t.dataset.i,1); saveProj(p); render(); break; }
    case 'qRead': QPICK=true; render(); break;
    case 'qPickX': QPICK=false; render(); break;
    case 'qReadX': QREAD=null; render(); break;
    case 'qReadDevice': QPICK=false; render(); $('#fileRead').click(); break;
    case 'qReadPick': { const p=curProj(); const f=[...(p?.excel||[]),...(p?.files||[])].find(x=>x.id===(t.dataset.id||QPICK_ID)); if(!f){ toast('파일을 고르세요'); break; }
      QPICK=false; qReadUrl(f.url,f.name); break; }
    case 'qReadOk': { const p=curProj(); const q=sheetAt(p);
      const picked=(QREAD?.rows||[]).filter(r=>r.on&&(r.name||num(r.amt)));
      if(!picked.length){ toast('고른 줄이 없습니다'); break; }
      q.rows=picked.map(r=>[r.name,'',num(r.amt)]);
      const ex=[];
      if(QREAD.gwa!=null&&QREAD.gwa!=='') ex.push({name:'공과잡비',base:'sub',mode:'%',v:num(QREAD.gwa)});
      if(QREAD.rate!=null&&QREAD.rate!=='') ex.push({name:'기업이윤',base:'sub',mode:'%',v:num(QREAD.rate)});
      if(QREAD.dansu!=null&&QREAD.dansu!=='') ex.push({name:'단수조정',base:'run',mode:'-won',v:Math.abs(num(QREAD.dansu))});
      if(QREAD.vat!=null&&QREAD.vat!=='') ex.push({name:'부가세',base:'run',mode:'%',v:num(QREAD.vat)});
      if(ex.length) q.extras=ex;
      saveProj(p); QREAD=null; render();
      toast('공정 '+picked.length+'개를 넣었습니다. 틀린 곳은 바로 고치세요'); break; }
    case 'qSheet': QSHEET=+t.dataset.i||0; QPASTE=false; render(); window.scrollTo(0,0); break;
    case 'qAddSheet': { const p=curProj(); ensureQuote(p); p.extraQuotes=p.extraQuotes||[]; p.extraQuotes.push(newSheet(p));
      QSHEET=p.extraQuotes.length; EST_TAB='extra'; ls.set('estTab',EST_TAB); saveProj(p); render(); toast('추가공사 차수를 만들었습니다'); break; }
    case 'qDelSheet': { const p=curProj(); const i=QSHEET-1; if(i<0) break;
      const nm=(p.extraQuotes||[])[i]?.name||'이 차수';
      if(!await askConfirm({title:'“'+nm+'”를 지울까요?',lines:['이 차수에 적은 금액이 모두 없어집니다'],ok:'네, 지웁니다',cancel:'아니요',danger:true})) break;
      p.extraQuotes.splice(i,1);
      if(!p.extraQuotes.length){ EST_TAB='quote'; ls.set('estTab',EST_TAB); QSHEET=0; }
      else QSHEET=1;
      saveProj(p); render(); break; }
    case 'payAdd': { const p=curProj(); if(!p) break; p.pays=p.pays||[];
      p.pays.push({id:uid(),d:today(),k:p.pays.length?PAY_KINDS[Math.min(p.pays.length,4)]:'계약금',amt:0,memo:''});
      saveProj(p); render(); setTimeout(()=>document.querySelector('.paytbl tr:last-child input.won')?.focus(),60); break; }
    case 'payDel': { const p=curProj(); if(!p) break;
      const i=(p.pays||[]).findIndex(x=>x.id===t.dataset.id); if(i<0) break;
      const gone=clone(p.pays[i]);
      p.pays.splice(i,1); saveProj(p); render();
      undoToast('입금 줄',()=>{ const q=curProj(); if(!q) return false;
        q.pays=q.pays||[]; q.pays.splice(Math.min(i,q.pays.length),0,gone); saveProj(q); return true; });
      break; }
    case 'analVat': { const p=curProj(); p.analVat=!p.analVat; saveProj(p); render(); break; }
    case 'qPaste': QPASTE=!QPASTE; render(); if(QPASTE) setTimeout(()=>document.getElementById('qPasteTa')?.focus(),60); break;
    case 'qPasteOk': { const ta=document.getElementById('qPasteTa'); if(!ta) break;
      const out=[];
      ta.value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean).forEach(L=>{
        const m2=L.match(/^(.*?)[\s\t:|,]+([\-\d,\.]+)\s*원?$/);
        if(m2) out.push([m2[1].trim(),'',num(m2[2])]);
      });
      if(!out.length){ toast('읽을 수 있는 줄이 없습니다. 「공정이름 금액」 모양으로 넣어주세요'); break; }
      const p=curProj(); const q=sheetAt(p); q.rows=out; saveProj(p); QPASTE=false; render();
      toast(out.length+'개 공정을 넣었습니다'); break; }
    case 'delExcel': { const p=curProj(); const f=(p?.excel||[]).find(x=>x.id===t.dataset.id); if(!f) break;
      if(await askConfirm({title:`“${f.name}”을(를) 지울까요?`,lines:['이 현장에서 사라집니다'],ok:'네, 지웁니다',cancel:'아니요'})){
        try{ await sb?.storage.from('plans').remove([f.path]); }catch(err){ console.warn(err); }
        p.excel=(p.excel||[]).filter(x=>x.id!==f.id); saveProj(p); EXCEL_HTML=''; EXCEL_SEL=null; render(); } break; }
    case 'openTrash': await showTrash(); break;
    case 'restoreTrash': { if(await restoreRecord(t.dataset.col,t.dataset.id)){ toast('되돌렸습니다'); render(); await showTrash(); } else toast('내용이 남아 있지 않아 되돌릴 수 없습니다.'); break; }
    case 'purgeTrash': {
      const nm=t.dataset.name||'이 항목';
      if(!await askConfirm({title:`“${nm}”을(를) 완전히 지울까요?`,
        lines:['휴지통에서도 사라집니다','다시는 되돌릴 수 없습니다','서버와 다른 기기에서도 함께 사라집니다'],
        ok:'네, 완전히 지웁니다', cancel:'아니요, 그대로 둡니다'})) break;
      await purgeRecord(t.dataset.col,t.dataset.id);
      await showTrash(); toast('완전히 지웠습니다'); break; }
    case 'purgeAllTrash': {
      const rows=await trashList(); if(!rows.length){ toast('휴지통이 비어 있습니다'); break; }
      if(!await askConfirm({title:`휴지통에 있는 ${rows.length}개를 모두 완전히 지울까요?`,
        lines:['하나도 남기지 않고 지웁니다','다시는 되돌릴 수 없습니다','서버와 다른 기기에서도 함께 사라집니다'],
        ok:`네, ${rows.length}개를 모두 지웁니다`, cancel:'아니요, 그대로 둡니다'})) break;
      for(const r of rows) await purgeRecord(r.col,r.id);
      await showTrash(); toast(`${rows.length}개를 완전히 지웠습니다`); break; }
    case 'exportBackup': exportBackup(); break;
    case 'calOn': calFeedOn(false); break;
    case 'calRenew': calFeedOn(true); break;
    case 'calOff': calFeedOff(); break;
    case 'calCopy': copyText(calFeedUrl(),'캘린더 주소를 복사했습니다'); break;
    case 'calIphone': location.href=calFeedUrl().replace(/^https:/,'webcal:'); break; // 아이폰이 “구독할까요?”를 바로 띄움
    case 'calGoogle': window.open('https://calendar.google.com/calendar/r?cid='+encodeURIComponent(calFeedUrl().replace(/^https:/,'webcal:')),'_blank'); break;
    case 'importBackup': $('#fileBackup').click(); break;
    case 'checkUpdate': checkUpdate(true); break;
    case 'topUpdate': (swReg?.waiting ? applyUpdate() : UPDATE_STUCK ? hardReload() : checkUpdate(true)); break;
    case 'applyUpdate': applyUpdate(); break;
    case 'schedMode': SCHED_MODE=t.dataset.m; ls.set('schedMode',SCHED_MODE); render(); break;
    case 'newProj': {
      if(VIEW==='home'){ HOME_NEW=true; HOME_SEL=null; render(); setTimeout(()=>document.getElementById('ns-name')?.focus(),60); break; }
      const n=newProject(); S.projects.set(n.id,n); S.curPid=n.id; ls.set('curPid',n.id); saveProj(n); SCHED_MODE='site';
      render(); setTimeout(()=>document.getElementById('pj-name')?.select(),80); break; }
    case 'projFromEst': { const n=newProject(e); e.processes.forEach((pr,i)=>{ const P=PMAP[pr.k]||PMAP.etc; const st=addDays(today(),i);
        n.tasks.push({id:uid(),proc:pr.k,name:P.n,start:st,end:st,worker:'',status:'예정',memo:''}); });
      S.projects.set(n.id,n); S.curPid=n.id; ls.set('curPid',n.id); saveProj(n); VIEW='sched'; SCHED_MODE='site'; ls.set('view',VIEW); render(); toast('견적의 공정으로 일정을 만들었습니다. 날짜를 고쳐주세요.'); break; }
    case 'delProj': { const p=curProj(); if(!p) break;
      const n=(p.files||[]).length;
      { const res=await askSiteDelete(p,n);
        if(!res) break;
        await doSiteDelete(p,n,res.checked);
        S.curPid=[...S.projects.keys()][0]||null; ls.set('curPid',S.curPid); HOME_SEL=null; render(); } break; }
    case 'addTask': { const p=curProj(); const k=t.dataset.k; const P=PMAP[k];
      const last=(p.tasks||[]).map(x=>x.end).filter(Boolean).sort().pop();
      const st=last?addDays(last,1):today();
      p.tasks=p.tasks||[];
      const same=k?p.tasks.filter(x=>x.proc===k).length:0;
      p.tasks.push({id:uid(),proc:k||'',name:P?(same?`${P.n} ${same+1}차`:P.n):'',start:st,end:st,worker:'',status:'예정',memo:''});
      saveProj(p); render(); if(!P) setTimeout(()=>document.getElementById(`t${p.tasks.length-1}-name`)?.focus(),60); break; }
    case 'dupTask': { const p=curProj(); const src=p.tasks[+t.dataset.ti];
      /* 바로 아래에 넣고 날짜는 원래 작업 다음 날부터 (일정표에서는 같은 줄에 모입니다) */
      const st=src.end?addDays(src.end,1):today(), len=Math.max(0,(dnum(src.end)-dnum(src.start))/DAY||0);
      const same=p.tasks.filter(x=>x.proc?x.proc===src.proc:x.name.replace(/ \d+차$/,'')===src.name.replace(/ \d+차$/,'')).length;
      const ti=+t.dataset.ti;
      p.tasks.splice(ti+1,0,{...src,id:uid(),name:src.name.replace(/ \d+차$/,'')+` ${same+1}차`,start:st,end:addDays(st,len),status:'예정',memo:''});
      saveProj(p); render(); toast('바로 아래에 한 차수 더 넣었습니다. 날짜와 메모를 적어주세요.');
      setTimeout(()=>document.getElementById('t'+(ti+1)+'-s')?.focus(),80); break; }
    case 'moveTask': { const p=curProj(); const i=+t.dataset.ti, d=+t.dataset.d, j=i+d;
      if(!p?.tasks||j<0||j>=p.tasks.length) break;
      const [row]=p.tasks.splice(i,1); p.tasks.splice(j,0,row);
      saveProj(p); render();
      setTimeout(()=>document.querySelector('[data-act="moveTask"][data-ti="'+j+'"][data-d="'+d+'"]')?.focus(),60);
      break; }
    case 'schedRowAdd': schedRowAdd(SEL_ROW!=null?SEL_ROW:+t.dataset.ri); break;
    case 'schedRowDel': await schedRowDel(+t.dataset.ri); break;
    case 'schedKind': { const id=t.dataset.id||'', k=t.dataset.k;
      { const p=curProj(); const tk=(p?.tasks||[]).find(x=>x.id===(id||SEL_TASK));
        if(tk){ tk.kind=(tk.kind===k&&k!=='시공')?'시공':k; saveProj(p); render(); }
        else if(SNEW){ SKIND=k; ls.set('skind',SKIND); newBar(k); }
        else { SKIND=(SKIND===k&&k!=='시공')?'시공':k; ls.set('skind',SKIND); render(); } }
      break; }
    case 'sortTasks': { const p=curProj(); p.tasks.sort((a,b)=>String(a.start||'').localeCompare(String(b.start||''))); saveProj(p); render(); break; }
    case 'openSite': HUB_GALLERY=false; HOME_SEL=t.dataset.id; selectSite(t.dataset.id); VIEW='home'; ls.set('view',VIEW); render(); window.scrollTo(0,0); break;
    case 'saveTempTpl': { const p=e.processes[+t.dataset.pi];
      if(await askConfirm({title:'지금 가설공사 내용을 기본값으로 저장할까요?',
        lines:[`품목 ${(p.lines||[]).length}개`,'앞으로 새로 만드는 견적에 이 내용이 그대로 들어갑니다'],
        ok:'네, 저장합니다', cancel:'아니요', danger:false})){
        saveTempTpl(p.lines); toast('가설공사 기본값을 저장했습니다'); } break; }
    case 'moveProc': { const pi=+t.dataset.pi, d=+t.dataset.d, arr=e.processes;
      if(pi+d<0||pi+d>=arr.length) break;
      [arr[pi],arr[pi+d]]=[arr[pi+d],arr[pi]]; saveEst(e); render(); break; }
    case 'pickStamp': STAMP_PICK=true; $('#filePhoto').click(); break;
    case 'clearStamp': S.company.stamp=''; saveCo(); render(); toast('도장을 지웠습니다'); break;
    case 'linkEstToSite': { const p=curProj(); if(!p||!e) break; p.estimateId=e.id; saveProj(p); render(); toast(`“${siteName(p)}” 현장에 연결했습니다`); break; }
    case 'delSite': { ev.stopPropagation(); const p=S.projects.get(t.dataset.id); if(!p) break;
      const n=(p.files||[]).length;
      const res=await askSiteDelete(p,n);
      if(!res) break;
      await doSiteDelete(p,n,res.checked);
      if(S.curPid===p.id){ S.curPid=[...S.projects.keys()][0]||null; ls.set('curPid',S.curPid); }
      if(HOME_SEL===p.id) HOME_SEL=null;
      render(); break; }
    case 'homeBack': HOME_SEL=null; HOME_NEW=false; HUB_GALLERY=false; render(); break;
    case 'siteGallery': VIEW='gal'; ls.set('view',VIEW); HUB_GALLERY=false; GAL_FOLDER=''; render(); window.scrollTo(0,0); break;
    case 'hubBack': HUB_GALLERY=false; GAL_FOLDER=''; render(); window.scrollTo(0,0); break;
    case 'taskPhotoAny': PLAN_TASK=''; PLAN_FOLDER=''; $('#filePlan').setAttribute('accept','image/*'); $('#filePlan').click(); break;
    case 'folderTask': break;
    case 'galPickAll': { const p=curProj();
      const loose=(p.files||[]).filter(f=>fileKind(f)==='img' && !isCostShot(f) && (!f.folderId || !folderOf(p,f.folderId)));
      if(loose.every(f=>GAL_PICK.has(f.id))) GAL_PICK.clear();
      else loose.forEach(f=>GAL_PICK.add(f.id));
      render(); break; }
    case 'galPickNone': GAL_PICK.clear(); render(); break;
    case 'newFolder': { const p=curProj(); if(!p) break;
      const fd=newFolder(p); GAL_FOLDER=fd.id; HUB_GALLERY=false; VIEW='gal'; ls.set('view',VIEW); render();
      setTimeout(()=>document.getElementById('fd-name')?.focus(),80); break; }
    case 'openFolder': GAL_FOLDER=t.dataset.id; render(); window.scrollTo(0,0); break;
    case 'markup': openMarkup(t.dataset.fid); break;
    case 'unmark': await revertMarkup(t.dataset.fid); break;
    case 'openTxt': await showTxt(t.dataset.fid); break;
    case 'folderNote': { const p=curProj(); const fd=folderOf(p,t.dataset.id); if(!fd) break;
      PLAN_FOLDER=fd.id; PLAN_TASK='';
      $('#filePlan').setAttribute('accept','.txt,.md,.csv,.log,text/plain'); $('#filePlan').click(); break; }
    case 'folderBack': GAL_FOLDER=''; render(); window.scrollTo(0,0); break;
    case 'folderPhoto': { const p=curProj(); const fd=folderOf(p,t.dataset.id); if(!fd) break;
      PLAN_FOLDER=fd.id;
      { const k=folderProc(p,fd); PLAN_TASK = fd.taskId || (k ? ((p.tasks||[]).find(t=>t.proc===k)?.id||'') : ''); }
      $('#filePlan').setAttribute('accept','image/*'); $('#filePlan').click(); break; }
    case 'delFolder': { const p=curProj(); const fd=folderOf(p,t.dataset.id); if(!fd) break;
      const n=filesInFolder(p,fd.id).length;
      if(!await askConfirm({title:`“${folderTitle(p,fd)}” 폴더를 지울까요?`,
        lines:[n?`안에 있는 사진 ${n}장은 “폴더에 없는 사진”으로 남습니다`:'빈 폴더입니다','사진이 지워지지는 않습니다'],
        ok:'네, 폴더만 지웁니다', cancel:'아니요'})) break;
      (p.files||[]).forEach(f=>{ if(f.folderId===fd.id) f.folderId=''; });
      p.folders=(p.folders||[]).filter(x=>x.id!==fd.id); saveProj(p);
      GAL_FOLDER=''; render();
      toast(n?`폴더를 지웠습니다 · 사진 ${n}장은 그대로 있습니다`:'빈 폴더를 지웠습니다'); break; }
    case 'openSched': VIEW='sched'; SCHED_MODE='site'; ls.set('view',VIEW); render(); window.scrollTo(0,0); break;
    case 'openFiles': VIEW='sched'; SCHED_MODE='site'; ls.set('view',VIEW); render();
      setTimeout(()=>document.querySelector('.files')?.scrollIntoView({block:'center',behavior:'smooth'})||document.getElementById('pdz')?.scrollIntoView({block:'center'}),80); break;
    case 'openEst': if(t.dataset.id){ setCur(t.dataset.id); } VIEW='est'; ls.set('view',VIEW); render(); window.scrollTo(0,0); break;
    case 'openDoc': if(t.dataset.id){ setCur(t.dataset.id); } VIEW='est'; ls.set('view',VIEW); render(); window.scrollTo(0,0); break;
    case 'newEstForSite': { const p=curProj(); const n=newEstimate();
      n.title=siteName(p); n.client={name:p.client||'',phone:p.phone||'',address:p.address||'',size:''};
      S.estimates.set(n.id,n); setCur(n.id); saveEst(n); p.estimateId=n.id; saveProj(p);
      VIEW='est'; ls.set('view',VIEW); render(); toast('이 현장의 견적을 만들었습니다'); break; }
    case 'projFromEstId': { const src=S.estimates.get(t.dataset.id); if(!src) break;
      const n=newProject(src); src.processes.forEach((pr,i)=>{ const P=PMAP[pr.k]||PMAP.etc; const st=addDays(today(),i);
        n.tasks.push({id:uid(),proc:pr.k,name:P.n,start:st,end:st,worker:'',status:'예정',memo:''}); });
      S.projects.set(n.id,n); S.curPid=n.id; ls.set('curPid',n.id); saveProj(n); HOME_SEL=n.id; render(); toast('견적의 공정으로 현장을 만들었습니다'); break; }
    case 'spAdd': ANAL_ADD=!ANAL_ADD; if(ANAL_ADD){ const p=curProj(); ANAL_DRAFT={proc:ANAL_OPEN||(analRows(p)[0]?.name||'기타'),date:today(),who:'',amt:'',memo:''}; } render(); break;
    case 'analVatBox': break;
    case 'spOpen': { const n=t.dataset.p||''; ANAL_OPEN = (!n||n===ANAL_OPEN)?'':n; render(); break; }
    case 'spSave': { if(spSaveDraft()) toast('적었습니다'); break; }
    case 'spSaveShot': { const id=spSaveDraft(); if(id){ PLAN_SPEND=id; PLAN_TASK=''; PLAN_FOLDER=''; $('#filePlan').setAttribute('accept','image/*,application/pdf'); $('#filePlan').click(); } break; }
    case 'spShot': { PLAN_SPEND=t.dataset.id||''; PLAN_TASK=''; PLAN_FOLDER=''; $('#filePlan').setAttribute('accept','image/*,application/pdf'); $('#filePlan').click(); break; }
    case 'spDel': { const p=curProj(); const id=t.dataset.id;
      const sh=spShots(p,id).length;
      if(!await askConfirm({title:'이 나간 돈을 지울까요?',
        lines:sh?['붙여 둔 사진 '+sh+'장은 사진 탭으로 옮겨 둡니다 (고객에게는 그대로 안 보입니다)']:[],
        ok:'네, 지웁니다',cancel:'아니요',danger:true})) break;
      const si=(p.spend||[]).findIndex(x=>x.id===id); if(si<0) break;
      const gone=clone(p.spend[si]);
      (p.files||[]).forEach(f=>{ if(f.spendId===id){ f.spendId=''; f.shared=false; } });
      p.spend.splice(si,1); saveProj(p); render();
      undoToast('나간 돈',()=>{ const q=curProj(); if(!q) return false;
        q.spend=q.spend||[]; q.spend.splice(Math.min(si,q.spend.length),0,gone); saveProj(q); return true; });
      break; }
    case 'analXlsx': exportAnalXlsx(); break;
    case 'goQuote': VIEW='est'; EST_TAB='quote'; QSHEET=0; ls.set('view',VIEW); ls.set('estTab',EST_TAB); render(); window.scrollTo(0,0); break;
    case 'startWork': startWork(curProj()); break;
    case 'endWork': endWork(curProj()); break;
    case 'reportPdf': reportPdf(curProj()); break;
    case 'archiveProj': archiveProject(curProj(),false); break;
    case 'purgeProj': archiveProject(curProj(),true); break;
    case 'delTask': { const p=curProj(); p.tasks.splice(+t.dataset.ti,1); saveProj(p); render(); break; }
    case 'pickPlan': PLAN_TASK=''; $('#filePlan').click(); break;
    case 'taskPhoto': { const p=curProj(); const tid=t.dataset.tid||p.tasks[+t.dataset.ti]?.id||'';
      PLAN_TASK=tid; PLAN_FOLDER=''; PLAN_PICK=null;
      if(tid){ const r=await askFolder(p,tid); if(!r) break; PLAN_FOLDER=r.id; PLAN_PICK={tid,newName:r.newName,sweep:r.sweep}; }
      $('#filePlan').setAttribute('accept','image/*'); $('#filePlan').click(); break; }
    case 'delPlan': removePlan(curProj(),t.dataset.fid); break;
    case 'copyShare': copyShare(curProj(), t.dataset.only==='1'); break;
    case 'sendTask': sendTaskById(t.dataset.tid||''); break;
    case 'sendDay': sendDayMsg(t.dataset.d||SEL_DAY||''); break;
    case 'month': { if(t.dataset.d==='0'){ const d=new Date(); MONTH=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0'); }
      else { const [y,m]=MONTH.split('-').map(Number); const d=new Date(y,m-1+ +t.dataset.d,1); MONTH=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0'); }
      render(); break; }
    case 'selTask': { const id=t.dataset.id||'';
      SEL_TASK = (!id||id===SEL_TASK) ? '' : id;
      SNEW=null;
      if(SEL_TASK){ SEL_DAY=null; SEL_ROW=null; }
      const g=document.querySelector('.gantt'), p=curProj();
      if(g&&p){ const keep=g.querySelector('.gantt-scroll')?.scrollLeft||0;
        g.innerHTML=ganttHTML(p,projRange(p));
        const s=g.querySelector('.gantt-scroll'); if(s) s.scrollLeft=keep; }
      else render();
      break; }
    case 'monTask': { const id=t.dataset.id||'';
      MON_SEL = (!id||id===MON_SEL) ? '' : id;
      if(MON_SEL && t.dataset.pid) selectSite(t.dataset.pid);
      render();
      if(MON_SEL) setTimeout(()=>document.querySelector('.mbox')?.scrollIntoView({block:'nearest'}),60);
      break; }
    case 'monDel': { const p=S.projects.get(t.dataset.pid)||curProj(); if(!p) break;
      const i=(p.tasks||[]).findIndex(x=>x.id===t.dataset.id); if(i<0) break;
      p.tasks.splice(i,1); MON_SEL=''; saveProj(p); render(); toast('일정을 지웠습니다'); break; }
    case 'selDay': { const d=t.dataset.d||''; SEL_DAY = (!d||d===SEL_DAY) ? null : d; VSEL_TASK=''; SEL_TASK=''; SEL_ROW=null; SNEW=null; MON_SEL='';
      if(window.__viewerMode) paintViewer(); else render();
      if(SEL_DAY) setTimeout(()=>document.querySelector('.dayp')?.scrollIntoView({block:'nearest',behavior:'smooth'}),60);
      break; }
    case 'vTask': { const id=t.dataset.id||'';
      VSEL_TASK = (!id||id===VSEL_TASK) ? '' : id;
      paintViewer();
      if(VSEL_TASK) setTimeout(()=>document.querySelector('.vtask')?.scrollIntoView({block:'nearest'}),60);
      break; }
    case 'vRetry': location.reload(); break;
    case 'vShot': {                              // 공유 화면에서 사진 크게 보기 (좌우로 넘기고 ✕로 닫습니다)
      const p=window.__viewerPayload; if(!p) break;
      const list=(p.files||[]).filter(f=>f.taskId===t.dataset.tid && fileKind(f)==='img' && !isCostShot(f))
        .map(f=>({url:f.url, name:f.name, memo:f.memo||''}));
      if(list.length) openLightbox(list, +t.dataset.i||0);
      break; }
    case 'view3d': view3d(+t.dataset.i); break;
    case 'close3d': document.querySelector('.modal')?.remove(); break;
  }
});
let STAMP_PICK=false;
$('#filePhoto').addEventListener('change',async ev=>{
  const f=ev.target.files[0]; ev.target.value='';
  if(VENDOR_DOC){ const {id,field}=VENDOR_DOC; VENDOR_DOC=null; const v=S.vendors.get(id); if(f&&v) await uploadVendorDoc(f,v,field); return; }
  if(STAMP_PICK){ STAMP_PICK=false; if(f){ try{ S.company.stamp=await fileToStamp(f); saveCo(); render(); toast('도장을 넣었습니다 · 견적서 발신란과 서명란에 바로 찍힙니다'); }catch(err){ toast('사진을 읽지 못했습니다'); } } return; }
  applyPhoto(f);
});
/* 도장: 배경을 지우지 않고 정사각형으로 줄여 저장합니다 */
async function fileToStamp(file){
  const img=await loadImage(file);
  const S2=240, c=document.createElement('canvas'); c.width=S2; c.height=S2;
  const g=c.getContext('2d');   // 배경은 투명하게 둡니다 (PNG 도장이면 그대로 비칩니다)
  const s=Math.min(S2/img.width,S2/img.height), w=img.width*s, h=img.height*s;
  g.drawImage(img,(S2-w)/2,(S2-h)/2,w,h);
  return c.toDataURL('image/png');
}
$('#fileSheet').addEventListener('change',ev=>{ setSheetFiles(ev.target.files); ev.target.value=''; });
$('#fileVendorSheet').addEventListener('change',async ev=>{
  const v=S.vendors.get(VENDOR_SHEET); VENDOR_SHEET='';
  if(ev.target.files.length && v) await uploadVendorSheets(ev.target.files,v);
  ev.target.value='';
});
$('#fileBackup').addEventListener('change',ev=>{ if(ev.target.files[0]) importBackup(ev.target.files[0]); ev.target.value=''; });
$('#fileRead')?.addEventListener('change',async ev=>{ const f=ev.target.files[0]; ev.target.value=''; if(!f) return;
  /* 읽기만 하고 버리지 않습니다 — 올린 그대로 현장에 보관해 둡니다 */
  if(sb&&session&&curProj()){ try{ await uploadExcel(f); }catch(e){ console.warn(e); } }
  qReadFile(f,f.name); });
$('#fileExcel').addEventListener('change',ev=>{ const d=PICK_DOC; PICK_DOC=''; uploadExcelFiles(ev.target.files,d); ev.target.value=''; });
let PLAN_TASK='';
$('#filePlan').addEventListener('change',async ev=>{ const fs=ev.target.files;
  if(fs.length) await uploadPlans(fs,curProj(),PLAN_TASK,PLAN_SPEND);
  ev.target.value=''; ev.target.removeAttribute('accept'); PLAN_TASK=''; PLAN_FOLDER=''; PLAN_SPEND=''; PLAN_PICK=null; });
document.addEventListener('dragover',ev=>{ const dz=ev.target.closest?.('#dz'); if(dz){ ev.preventDefault(); dz.classList.add('drag'); } });
document.addEventListener('dragleave',ev=>{ ev.target.closest?.('#dz')?.classList.remove('drag'); });
document.addEventListener('drop',ev=>{ const dz=ev.target.closest?.('#dz'); if(dz){ ev.preventDefault(); dz.classList.remove('drag'); setSheetFiles(ev.dataTransfer.files); }
  const pdz=ev.target.closest?.('#pdz'); if(pdz){ ev.preventDefault(); pdz.classList.remove('drag'); uploadPlans(ev.dataTransfer.files,curProj()); } });
document.addEventListener('dragover',ev=>{ const pdz=ev.target.closest?.('#pdz'); if(pdz){ ev.preventDefault(); pdz.classList.add('drag'); } });
/* 견적 파일: 칸에 끌어다 놓기 */
document.addEventListener('dragover',ev=>{ const z=ev.target.closest?.('#edz'); if(z){ ev.preventDefault(); z.classList.add('drag'); } });
document.addEventListener('dragleave',ev=>{ ev.target.closest?.('#edz')?.classList.remove('drag'); });
document.addEventListener('drop',ev=>{ const z=ev.target.closest?.('#edz'); if(!z) return;
  ev.preventDefault(); z.classList.remove('drag'); uploadExcelFiles(ev.dataTransfer.files); });
document.addEventListener('paste',ev=>{ if(VIEW!=='mat') return; const fs=[...(ev.clipboardData?.files||[])]; if(fs.length){ ev.preventDefault(); setSheetFiles(fs); } });
document.addEventListener('visibilitychange',()=>{ if(window.__viewerMode) return; if(document.visibilityState==='hidden') flushWrites(); else { wakeSync(); checkUpdate(false); } });
/* 아이폰·아이패드는 앱을 내렸다 올릴 때 알려주는 신호가 제각각이라 여러 개를 다 듣습니다 */
window.addEventListener('pageshow',wakeSync);
window.addEventListener('focus',wakeSync);
window.addEventListener('resume',wakeSync);
window.addEventListener('pagehide',flushWrites);
window.addEventListener('online',()=>scheduleSync(200));
window.addEventListener('offline',updatePill);
/* 서버가 알려주면 바로 받지만, 그게 안 될 때를 대비해 짧게 확인도 합니다 */
setInterval(()=>{
  if(document.visibilityState!=='visible') return;
  if(sb&&session&&!rtAlive()) startRealtime();   // 끊겨 있으면 다시 잇습니다
  sync();
}, 12000);

async function logout(){
  flushWrites();
  try{ await push(); }catch(e){ if(!confirm('변경사항을 올리지 못했습니다. 그래도 로그아웃하면 이 기기에만 있던 변경사항이 사라집니다. 계속할까요?')) return; }
  stopRealtime();
  ls.set('autoPw',null); ls.set('autoLogin','0');
  await sb.auth.signOut();
  await idb.clear(); S.materials.clear(); S.estimates.clear(); S.company={}; setCur(null);
  session=null; lastSyncAt=null; render();
}

/* ---------- example data (only on request) ---------- */
function seedExample(){
  const mk=(process,name,spec,unit,unitPrice,coverage,loss,tone,note)=>({id:uid(),process,name,spec,unit,unitPrice,coverage,loss,tone,note:'예시 단가 · '+note,mode:coverage>0?'area':'qty',coverageBasis:'',updated:Date.now()});
  const ms=[
    mk('paper','실크벽지','폭 1.06m × 15.6m','롤',38000,16.5,12,'#ece8e1','1.06×15.6≈16.5㎡'),
    mk('paper','초배지·풀','부자재 세트','롤',15000,50,5,'#f3f1ec','1롤 약 50㎡'),
    mk('floor','강마루','8×95×800mm 내추럴 오크','박스',48000,1.6,6,'#b98a5c','박스당 약 1.6㎡'),
    mk('tile','포세린 타일','600×600 무광 그레이, 4장/박스','박스',32000,1.44,10,'#cfccc5','0.6×0.6×4=1.44㎡'),
    mk('tile','타일 접착제','드라이픽스 25kg','포',12000,5,5,'#d9d6d0','25kg 약 5㎡'),
    mk('tile','줄눈 (에폭시)','2kg','통',28000,10,5,'#e7e5e0','2kg 약 10㎡'),
    mk('paint','수성 페인트','친환경 18L 화이트','통',85000,60,5,'#f1efe9','18L 1회 약 60㎡'),
    mk('carp','석고보드','9.5T 900×1800','장',4200,1.62,5,'#e6e3dd','0.9×1.8=1.62㎡'),
    mk('plumb','액체 방수제','18kg (2회 도포)','통',45000,10,5,'#8a9aa3','2회 도포 약 10㎡'),
    mk('elec','LED 다운라이트','3인치 8W 주광색','개',12000,0,0,'#f2f2f0','수량 기준'),
    mk('demo','폐기물 처리','1톤 차량','대',350000,0,0,'#9a9892','수량 기준'),
  ];
  ms.forEach(m=>{ S.materials.set(m.id,m); saveMat(m); });
  const by=n=>ms.find(m=>m.name===n);
  const e=newEstimate(); e.title='84㎡ 아파트 부분 리모델링 (예시)'; e.client={name:'김예시',phone:'010-1234-5678',address:'서울시 ○○구 ○○아파트 101동 1203호',size:'32평 (전용 84㎡)'};
  const P=(k,area,lab,lump,names,qtys={})=>{ const p=ensureProc(e,k); p.area=area; p.laborPerM2=lab; p.laborLump=lump; names.forEach(n=>{ const l=lineFromMat(by(n)); if(qtys[n]!=null) l.qty=qtys[n]; p.lines.push(l); }); };
  P('demo',0,0,600000,['폐기물 처리'],{'폐기물 처리':2});
  P('plumb',8,25000,0,['액체 방수제']);
  P('tile',32,38000,0,['포세린 타일','타일 접착제','줄눈 (에폭시)']);
  P('floor',84,15000,0,['강마루']);
  P('paper',230,7000,0,['실크벽지','초배지·풀']);
  P('elec',0,0,450000,['LED 다운라이트'],{'LED 다운라이트':18});
  S.estimates.set(e.id,e); setCur(e.id); saveEst(e); render(); toast('예시 데이터를 넣었습니다');
}

/* 서버(Supabase)가 멈춰 있을 때 — 무료 요금제는 한동안 안 쓰면 잠듭니다 */
const SERVER_ASLEEP_MSG = '서버가 잠자고 있습니다. supabase.com 에 로그인해서 이 프로젝트의 Restore(다시 시작)를 눌러주세요. 몇 분 뒤 다시 로그인하면 됩니다.';
function isServerAsleep(e){
  const m=String(e?.message||e||'');
  return navigator.onLine && /failed to fetch|load failed|networkerror|network request failed|ERR_NAME|getaddrinfo|fetch failed/i.test(m);
}

/* 자재 기능을 없애면서, 저장돼 있던 자재 자료를 한 번만 지웁니다 */
function purgeMaterialsOnce(){
  if(!S.company || S.company.matPurged) return;
  const mats=[...S.materials.keys()], shs=[...(S.sheets?.keys?.()||[])];
  mats.forEach(id=>{ cancelWrite('materials',id); S.materials.delete(id); writeRecord('materials',id,null,true); });
  shs.forEach(id=>{ cancelWrite('sheets',id); S.sheets.delete(id); writeRecord('sheets',id,null,true); });
  S.company.matPurged=true; saveCo();
  if(mats.length||shs.length) console.log('자재 자료 정리', mats.length, shs.length);
}

/* ---------- service worker (offline + updates) ---------- */
let swReg=null;
let UPD_TIMER=null, RELOADED=false, CHECKING=false, UPD_WAIT=false;
function reloadOnce(){ if(RELOADED) return; RELOADED=true; location.reload(); }
async function registerSW(){
  if(!('serviceWorker' in navigator) || location.protocol==='file:') return;
  // 내 컴퓨터에서 고치며 확인할 때는 저장본 때문에 헷갈리지 않도록 끔 (?sw=1 로 켤 수 있음)
  if(location.hostname==='localhost' && !location.search.includes('sw=1')) return;
  try{
    swReg=await navigator.serviceWorker.register('sw.js',{updateViaCache:'none'});
    const showIfWaiting=()=>{ if(swReg.waiting && navigator.serviceWorker.controller) $('#updateBar').hidden=false; updatePill(); autoApplyUpdate(); };
    showIfWaiting();
    swReg.addEventListener('updatefound',()=>{ const w=swReg.installing; w?.addEventListener('statechange',()=>{ if(w.state==='installed') showIfWaiting(); }); });
    navigator.serviceWorker.addEventListener('controllerchange',reloadOnce);
    checkUpdate(false);                                  // 열자마자 한 번 확인
    window.addEventListener('focus',()=>checkUpdate(false));
    clearInterval(UPD_TIMER);                            // 보고 있는 동안에만 20초마다
    UPD_TIMER=setInterval(()=>{ if(document.visibilityState==='visible') checkUpdate(false); }, 20*1000);
  }catch(e){ console.warn('sw',e); }
}
/* 서버(인터넷)에 올라가 있는 앱 번호 — sw.js에서 바로 읽습니다 */
let SRV_VER='', UPDATE_STUCK=false;
async function serverVersion(){
  try{
    const r=await fetch('sw.js?ts='+Date.now(),{cache:'no-store'});
    if(!r.ok) return '';
    const m=(await r.text()).match(/APP_V\s*=\s*'([^']+)'/);
    return m?m[1]:'';
  }catch{ return ''; }
}
async function checkUpdate(manual){
  if(!swReg){ if(manual) toast('이 화면에서는 업데이트 확인을 쓸 수 없습니다.'); return; }
  if(swReg.waiting){ applyUpdate(); return; }            // 이미 받아 뒀으면 바로 바꿉니다
  if(CHECKING && !manual) return;                        // 겹쳐서 확인하지 않습니다
  CHECKING=true;
  try{
    const v=await serverVersion(); if(v) SRV_VER=v;
    try{ await swReg.update(); }
    catch(e){ if(manual) toast('지금은 확인이 안 됩니다. 잠시 뒤 다시 해보세요.'); return; }
    updatePill();
    if(swReg.waiting){ applyUpdate(); return; }
    if(SRV_VER && SRV_VER!==APP_VERSION){
      UPDATE_STUCK=false; updatePill();
      /* 직접 누르셨으면 기다리지 않고 바로 통째로 새로 받습니다 */
      if(manual){ hardReload(); return; }
      if(!UPD_WAIT) waitNewVersion(1);
      return;
    }
    UPDATE_STUCK=false; updatePill();
    if(manual) toast('최신 버전입니다 (v'+APP_VERSION+')');
  } finally { CHECKING=false; }
}
/* 새 버전이 설치될 때까지 간격을 늘려가며 2분쯤 기다립니다.
   그래도 안 되면 오류를 띄우지 않고, 조용히 앱을 통째로 새로 받아 스스로 고칩니다. */
function waitNewVersion(step){
  UPD_WAIT=true;
  /* 새 서비스워커가 켜졌는데도 앱 번호가 그대로면 저장본이 상한 것입니다 */
  if(step===1 && SRV_VER && SRV_VER!==APP_VERSION && navigator.serviceWorker?.controller){
    const k='ie:stale:'+SRV_VER;
    let done=false; try{ done=!!sessionStorage.getItem(k); }catch{}
    if(!done && !swReg?.waiting && !swReg?.installing){
      try{ sessionStorage.setItem(k,'1'); }catch{}
      UPD_WAIT=false; hardReload(); return;
    }
  }
  if(swReg?.waiting){ UPD_WAIT=false; applyUpdate(); return; }
  if(step>14){
    UPD_WAIT=false;
    const key='ie:self-fix:'+SRV_VER;
    let done=false; try{ done=!!sessionStorage.getItem(key); }catch{}
    if(SRV_VER && SRV_VER!==APP_VERSION && !done){
      try{ sessionStorage.setItem(key,'1'); }catch{}
      hardReload();                                      // 말없이 스스로 다시 받습니다
    }else{ UPDATE_STUCK=true; updatePill(); }             // 한 번 더 시도했는데도 안 되면 버튼으로만 알립니다
    return;
  }
  const delay = step<5 ? 2000 : step<9 ? 6000 : 15000;
  setTimeout(async()=>{
    if(swReg?.waiting){ UPD_WAIT=false; applyUpdate(); return; }
    try{ await swReg.update(); }catch{}
    const v=await serverVersion(); if(v) SRV_VER=v;
    if(SRV_VER===APP_VERSION){ UPD_WAIT=false; UPDATE_STUCK=false; updatePill(); return; }
    waitNewVersion(step+1);
  }, delay);
}
/* 마지막 수단: 저장본을 전부 지우고 앱을 통째로 새로 받습니다.
   현장·견적 자료는 따로 보관되어 있어 지워지지 않습니다. */
async function hardReload(){
  flushWrites();
  toast('새 버전을 다시 받는 중입니다…');
  try{ const rs=await navigator.serviceWorker.getRegistrations(); for(const r of rs) await r.unregister(); }catch{}
  try{ for(const k of await caches.keys()) await caches.delete(k); }catch{}
  RELOADED=true;
  location.replace(location.pathname+'?v='+Date.now());
}
/* 새 버전이 준비되면 알아서 적용합니다. 글을 쓰는 중이거나 창이 떠 있으면 끝날 때까지 기다립니다. */
let autoTimer=null;
function autoApplyUpdate(){
  if(window.__viewerMode) return;
  if(!swReg?.waiting || !navigator.serviceWorker.controller) return;
  const el=document.activeElement, tag=el?el.tagName:'';
  const busy = tag==='INPUT'||tag==='TEXTAREA'||tag==='SELECT'||(el&&el.isContentEditable)
    || !!document.querySelector('.modal') || document.visibilityState!=='visible';
  clearTimeout(autoTimer);
  if(busy){ autoTimer=setTimeout(autoApplyUpdate, 3000); return; }
  toast('새 버전을 바로 적용합니다…');
  autoTimer=setTimeout(applyUpdate, 400);
}
function applyUpdate(){
  flushWrites();
  UPD_WAIT=false;
  const w=swReg?.waiting;
  if(!w){ reloadOnce(); return; }
  w.postMessage('skipWaiting');
  toast('새 버전으로 바꾸는 중입니다…');
  /* 기기에 따라 바뀌었다는 신호가 안 올 때가 있어 직접 다시 엽니다 (한 번만) */
  setTimeout(reloadOnce, 1500);
}

/* ---------- boot ---------- */
async function autoLogin(){
  // 세션이 만료됐을 때, 이 기기에 저장해둔 정보로 조용히 다시 로그인
  if(session||!sb||!navigator.onLine) return;
  const email=ls.get('lastEmail'), pw=ls.get('autoPw');
  if(!email||!pw||ls.get('autoLogin')==='0') return;
  try{
    const {data,error}=await sb.auth.signInWithPassword({email,password:decodeURIComponent(escape(atob(pw)))});
    if(error) throw error;
    session=data.session;
  }catch(e){ if(/invalid/i.test(e?.message||'')) ls.set('autoPw',null); }
}
async function connectSupabase(){
  sb=initSupabase(); session=null;
  if(!sb) return;
  try{ const {data}=await sb.auth.getSession(); session=data.session; }catch{}
  await autoLogin();
  if(session) startRealtime();
  sb.auth.onAuthStateChange(async (_ev,s)=>{
    session=s; updatePill();
    if(s) startRealtime(); else stopRealtime();
    if(!s && !window.__viewerMode){ await autoLogin(); if(session){ updatePill(); startRealtime(); sync(); } else safeRender(); }
  });
}
(async()=>{
  const shareToken=new URLSearchParams(location.search).get('s');
  if(shareToken){ await renderViewer(shareToken); registerSW(); return; }
  await loadLocal();
  await connectSupabase();
  purgeMaterialsOnce();         // 자재 기능을 없애면서 남은 자재 자료를 한 번만 정리합니다
  render();
  registerSW();
  if(session) sync();
})();
















