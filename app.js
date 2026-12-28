(()=>{
'use strict';
const KEY='school-planner-v2';
const OLD={calendar:'school-planner-calendar',tasks:'school-planner-tasks',notes:'school-planner-notes'};
const $=(s,r=document)=>r.querySelector(s), $$=(s,r=document)=>[...r.querySelectorAll(s)];
const state={view:'dashboard',calendar:{events:[],showTasks:true},tasks:{tasks:[],meta:{subjects:[]}},notes:{notes:[],subjects:{}},study:{decks:[]},settings:{theme:'light',subjects:[],accent:''},calCursor:new Date(),calMode:'month',selectedSubject:null,selectedNote:null};
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid=p=>p+Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const iso=d=>{d=new Date(d);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`};
const parse=s=>new Date(s+'T00:00:00');
const TASK_TYPES=['Activity','Quiz','Assignment','Laboratory','Exam','Project','Presentation','Other'];
const PRIORITIES=['High','Medium','Low'];
const STATUSES=['Not Started','In Progress','Done'];
const SUBMISSION_TYPES=['Google Forms','G-Drive','G-Classroom','E-mabini Portal','Padlet'];
const SUBJECT_COLORS=['#367e83','#5d7cc5','#c77b30','#9a609b','#3b9270','#c45b64','#71829b','#aa8b32'];
function subjectColor(id){const i=state.settings.subjects.findIndex(s=>s.id===id);if(i<0)return NO_SUBJECT_COLOR;const c=state.settings.subjects[i].tagColor;return isHex(c)?c:SUBJECT_COLORS[i%8]}
const today=()=>iso(new Date());
const fmtDate=s=>s?parse(s).toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'}):'No date';
const fmtLong=(s,withYear)=>s?parse(s).toLocaleDateString(undefined,{weekday:'long',month:'long',day:'numeric',...(withYear?{year:'numeric'}:{})}):'';
const fmtTime=t=>{if(!t)return '';const [H,M]=t.split(':').map(Number);if(isNaN(H))return '';const ap=H>=12?'PM':'AM';let h=H%12;if(h===0)h=12;return h+':'+String(M).padStart(2,'0')+' '+ap};
// The accent is always the user's choice (Settings). Until one is chosen the app uses JASync teal; it is
// never written into the user's settings. Keep it in step with --accent in theme.css.
const FALLBACK_ACCENT='#1c6b6f';
// Tasks and decks without a subject keep a neutral grey, so they never look like a teal subject.
const NO_SUBJECT_COLOR='#5f6672';
const isHex=v=>/^#[0-9a-fA-F]{6}$/.test(v||'');
const userAccent=()=>isHex(state.settings?.accent)?state.settings.accent:FALLBACK_ACCENT;
// Pastel themes offered in Settings. A theme is saved as the accent color, so it syncs and backs up the same way.
const PASTEL_THEMES=[['Blush','#f3bfcb'],['Peach','#f7c9ae'],['Butter','#f3dd98'],['Pistachio','#cfe0ab'],['Mint','#afdfcb'],['Sky','#b3d7ee'],['Periwinkle','#c0c9f2'],['Lavender','#d8c4ec']];
const VIVID_THEMES=[['JASync teal',FALLBACK_ACCENT],['Coral','#d0453a'],['Tangerine','#bd560f'],['Amber','#96680a'],['Emerald','#1d7c50'],['Ocean','#0d75a8'],['Blue','#2f62d9'],['Indigo','#5d4cd6'],['Orchid','#8b42c4'],['Pink','#c4347a'],['Slate','#55657a']];
// Light accents need dark text on them (WCAG relative luminance; white text would fall under about 2.3:1).
function isLightColor(hex,min=.4){const n=parseInt(hex.slice(1),16),l=v=>{v/=255;return v<=.03928?v/12.92:((v+.055)/1.055)**2.4};return .2126*l(n>>16&255)+.7152*l(n>>8&255)+.0722*l(n&255)>min}
// Turns any color into a pastel by mixing in white until it is soft enough; already soft colors stay as they are.
function pastelColor(hex){const n=parseInt(hex.slice(1),16),rgb=[n>>16&255,n>>8&255,n&255];let out=hex;for(let w=.05;w<1&&!isLightColor(out,.58);w+=.05)out='#'+rgb.map(v=>Math.round(v+(255-v)*w).toString(16).padStart(2,'0')).join('');return out}
function tintColor(hex,a){const h=(isHex(hex)?hex:FALLBACK_ACCENT).replace('#','');const n=parseInt(h,16),r=(n>>16)&255,g=(n>>8)&255,b=n&255;return `rgba(${r},${g},${b},${a})`}
// The planner's loading screen shows this device's last chosen accent (accent.js), so remember it once the planner
// is open with the user's own settings (not the default applied while the page is still loading).
const ACCENT_KEY='school-planner-accent';
function applyAccentColor(hex){hex=isHex(hex)?hex:FALLBACK_ACCENT;document.body.style.setProperty('--accent',hex);const light=isLightColor(hex);document.documentElement.classList.toggle('accent-pastel',light);document.body.style.setProperty('--accent-soft',tintColor(hex,light?.36:.14));document.querySelector('meta[name="theme-color"]')?.setAttribute('content',hex);if(appOpen)try{isHex(state.settings.accent)?localStorage.setItem(ACCENT_KEY,state.settings.accent):localStorage.removeItem(ACCENT_KEY)}catch{}}
function to12(t){if(!t)return {h:'',m:'',ap:'AM'};const [H,M]=t.split(':').map(Number);const ap=H>=12?'PM':'AM';let h=H%12;if(h===0)h=12;return {h:String(h),m:String(M).padStart(2,'0'),ap}}
function to24(h,m,ap){h=parseInt(h||'12',10);if(isNaN(h)||h<1)h=12;if(h>12)h=12;m=parseInt(m||'0',10);if(isNaN(m)||m<0)m=0;if(m>59)m=59;if(ap==='PM'&&h<12)h+=12;if(ap==='AM'&&h===12)h=0;return String(h).padStart(2,'0')+':'+String(m).padStart(2,'0')}
/* ---- Clock time picker: one reusable component for the event form's Start time and End time ----
   Only the UI changes. Values are still stored as the same "HH:MM" 24-hour strings ('' = no time),
   converted with to12()/to24() exactly like the old hh:mm AM/PM inputs. */
const CLOCK_ICON='<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>';
const fmtClock=v=>{if(!v)return '';const p=to12(v);return `${p.h}:${p.m} ${p.ap}`};
const shiftTime=(v,mins)=>{const [H,M]=v.split(':').map(Number);const t=((H*60+M+mins)%1440+1440)%1440;return String(Math.floor(t/60)).padStart(2,'0')+':'+String(t%60).padStart(2,'0')};
const nextFullHour=()=>String((new Date().getHours()+1)%24).padStart(2,'0')+':00';
function clockFieldHtml(id,value,label,tooltip=''){
  return `<button type="button" class="clock-field ${value?'':'is-empty'}" id="${id}" data-value="${esc(value||'')}" data-label="${esc(label)}"${tooltip?` title="${esc(tooltip)}"`:''} aria-haspopup="dialog" aria-expanded="false" aria-label="${esc(label)}: ${value?fmtClock(value):'not set'}">${CLOCK_ICON}<span class="clock-field-text">${value?fmtClock(value):'Set time'}</span><svg class="clock-field-caret" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></button>`;
}
function readClockField(id){return $('#'+id)?.dataset.value||''}
function setClockField(el,value){
  el.dataset.value=value||'';el.classList.toggle('is-empty',!value);
  el.querySelector('.clock-field-text').textContent=value?fmtClock(value):'Set time';
  el.setAttribute('aria-label',`${el.dataset.label}: ${value?fmtClock(value):'not set'}`);
}
// suggest(): the time to start from when the field is empty (e.g. End time = Start time + 1 hour).
function bindClockField(el,{suggest}={}){el.addEventListener('click',()=>openTimePicker(el,{suggest}))}
let closeTimePicker=()=>{};
function openTimePicker(field,{suggest}={}){
  closeTimePicker();
  const label=field.dataset.label||'Time',had=field.dataset.value;
  const p=to12(had||(suggest&&suggest())||'09:00');
  let hour=+p.h,minute=+p.m,ap=p.ap,mode='hour',angle=null,drag=null;
  const layer=document.createElement('div');layer.className='tp-layer';
  layer.innerHTML=`<div class="tp" role="dialog" aria-modal="true" aria-label="Choose ${esc(label.toLowerCase())}">
    <div class="tp-display"><button type="button" class="tp-step" data-step="-1">−</button><button type="button" class="tp-part" data-part="hour"></button><span class="tp-colon" aria-hidden="true">:</span><button type="button" class="tp-part" data-part="minute"></button><span class="tp-period" aria-hidden="true"></span><button type="button" class="tp-step" data-step="1">+</button></div>
    <p class="tp-hint" id="tpHint"></p>
    <div class="tp-clock" tabindex="0" role="slider" aria-describedby="tpHint"><div class="tp-ticks" aria-hidden="true">${Array.from({length:60},(_,i)=>i%5?`<i style="--a:${i*6}deg"></i>`:'').join('')}</div><div class="tp-nums" aria-hidden="true"></div><div class="tp-hand" aria-hidden="true"><i></i></div><div class="tp-center" aria-hidden="true"></div></div>
    <div class="seg tp-ampm" role="radiogroup" aria-label="AM or PM"><button type="button" role="radio" data-ap="AM">AM</button><button type="button" role="radio" data-ap="PM">PM</button></div>
    <div class="tp-foot">${had?'<button type="button" class="tp-clear" data-tp-clear>Clear time</button>':''}<span class="grow"></span><button type="button" class="ghost" data-tp-cancel>Cancel</button><button type="button" class="primary" data-tp-done>Done</button></div>
  </div>`;
  document.body.appendChild(layer);
  const tp=layer.querySelector('.tp'),clock=tp.querySelector('.tp-clock'),nums=tp.querySelector('.tp-nums'),hand=tp.querySelector('.tp-hand');
  const pad=n=>String(n).padStart(2,'0');
  function update(){
    const hp=tp.querySelector('[data-part="hour"]'),mp=tp.querySelector('[data-part="minute"]');
    hp.textContent=hour;mp.textContent=pad(minute);tp.querySelector('.tp-period').textContent=ap;
    hp.classList.toggle('is-active',mode==='hour');mp.classList.toggle('is-active',mode==='minute');
    hp.setAttribute('aria-pressed',String(mode==='hour'));mp.setAttribute('aria-pressed',String(mode==='minute'));
    hp.setAttribute('aria-label',`Hour, ${hour}. Change hour`);mp.setAttribute('aria-label',`Minutes, ${pad(minute)}. Change minutes`);
    nums.querySelectorAll('.tp-num').forEach(n=>n.classList.toggle('is-selected',mode==='hour'?+n.dataset.v===hour:+n.dataset.v===minute));
    // Rotate the hand the short way round (e.g. 55 → 00 moves forward, not all the way back).
    const target=mode==='hour'?(hour%12)*30:minute*6;
    angle=angle==null?target:target+360*Math.round((angle-target)/360);
    hand.style.setProperty('--angle',angle+'deg');
    hand.classList.toggle('off-number',mode==='minute'&&minute%5!==0);
    clock.setAttribute('aria-label',mode==='hour'?'Hour':'Minutes');
    clock.setAttribute('aria-valuemin',mode==='hour'?'1':'0');clock.setAttribute('aria-valuemax',mode==='hour'?'12':'59');
    clock.setAttribute('aria-valuenow',String(mode==='hour'?hour:minute));
    clock.setAttribute('aria-valuetext',`${hour}:${pad(minute)} ${ap}`);
    tp.querySelector('#tpHint').textContent=mode==='hour'?'Tap the hour, or type it':'Tap between numbers for exact minutes';
    clock.classList.toggle('is-minute',mode==='minute');
    const unit=mode==='hour'?'hour':'minute';
    tp.querySelector('[data-step="-1"]').setAttribute('aria-label',`One ${unit} earlier`);tp.querySelector('[data-step="1"]').setAttribute('aria-label',`One ${unit} later`);
    tp.querySelectorAll('.tp-ampm button').forEach(b=>{const on=b.dataset.ap===ap;b.classList.toggle('active',on);b.setAttribute('aria-checked',String(on))});
  }
  function setMode(m){
    mode=m;
    const vals=mode==='hour'?[12,1,2,3,4,5,6,7,8,9,10,11]:[0,5,10,15,20,25,30,35,40,45,50,55];
    nums.innerHTML=vals.map((v,i)=>`<span class="tp-num" data-v="${v}" style="--a:${i*30}deg">${mode==='hour'?v:pad(v)}</span>`).join('');
    nums.classList.remove('is-entering');void nums.offsetWidth;nums.classList.add('is-entering');
    update();
  }
  function pick(e,snap){
    const r=clock.getBoundingClientRect(),dx=e.clientX-(r.left+r.width/2),dy=e.clientY-(r.top+r.height/2);
    const deg=(Math.atan2(dx,-dy)*180/Math.PI+360)%360;
    if(mode==='hour')hour=Math.round(deg/30)%12||12;
    else{
      let m=Math.round(deg/6)%60;
      // A tap on a number (00, 05 … 55) picks that number; a tap anywhere else picks the exact minute.
      if(snap){const near=Math.round(m/5)*5%60,a=near*6*Math.PI/180,R=r.width/2-26;
        if(Math.hypot(dx-R*Math.sin(a),dy+R*Math.cos(a))<=14)m=near}
      minute=m;
    }
    update();
  }
  function step(n){if(mode==='hour')hour=((hour-1+n)%12+12)%12+1;else minute=((minute+n)%60+60)%60;update()}
  // Typing: hour "6" or "1","1"; minutes "2","3" → :23. Digits typed within ~1s of each other combine.
  let typed='',typedAt=0;
  function typeDigit(d){
    if(Date.now()-typedAt>1200)typed='';typedAt=Date.now();typed+=d;
    if(mode==='hour'){
      if(typed.length===1){if(d==='0'){typed='';return}hour=+d;update();if(d!=='1'){typed='';setMode('minute')}return}
      const n=+typed;hour=n>=10&&n<=12?n:(+d||hour);typed='';update();setMode('minute');
    }else{
      if(typed.length===1){minute=+d;update();return}
      const n=+typed;minute=n<=59?n:+d;typed='';update();
    }
  }
  tp.addEventListener('keydown',e=>{if(/^[0-9]$/.test(e.key)&&!e.ctrlKey&&!e.metaKey&&!e.altKey){e.preventDefault();typeDigit(e.key)}});
  tp.querySelectorAll('.tp-step').forEach(b=>b.onclick=()=>step(+b.dataset.step));
  // Tap a number to pick it, tap between numbers for an exact minute, or drag round the face.
  clock.addEventListener('pointerdown',e=>{e.preventDefault();clock.focus();try{clock.setPointerCapture(e.pointerId)}catch{}drag={x:e.clientX,y:e.clientY,moved:false};clock.classList.add('is-dragging');pick(e,false)});
  clock.addEventListener('pointermove',e=>{if(!drag)return;if(Math.hypot(e.clientX-drag.x,e.clientY-drag.y)>6)drag.moved=true;pick(e,false)});
  const endDrag=(e,apply)=>{if(!drag)return;if(apply)pick(e,!drag.moved);drag=null;clock.classList.remove('is-dragging');if(apply&&mode==='hour')setTimeout(()=>{if(layer.isConnected)setMode('minute')},180)};
  clock.addEventListener('pointerup',e=>endDrag(e,true));
  clock.addEventListener('pointercancel',e=>endDrag(e,false));
  clock.addEventListener('keydown',e=>{
    const by={ArrowUp:1,ArrowRight:1,ArrowDown:-1,ArrowLeft:-1,PageUp:5,PageDown:-5}[e.key];
    if(by){e.preventDefault();step(mode==='hour'?Math.sign(by):by);return}
    if(e.key==='Enter'||e.key===' '){e.preventDefault();if(mode==='hour')setMode('minute');else tp.querySelector('[data-tp-done]').focus()}
  });
  tp.querySelectorAll('.tp-part').forEach(b=>b.onclick=()=>{setMode(b.dataset.part);clock.focus()});
  tp.querySelectorAll('.tp-ampm button').forEach(b=>b.onclick=()=>{ap=b.dataset.ap;update()});
  function close(value){
    // value undefined = cancel (leave the field unchanged); '' = cleared; 'HH:MM' = confirmed.
    if(value!==undefined){setClockField(field,value);field.dispatchEvent(new Event('change',{bubbles:true}))}
    layer.remove();field.setAttribute('aria-expanded','false');
    removeEventListener('resize',place);document.removeEventListener('keydown',onKey,true);
    closeTimePicker=()=>{};field.focus();
  }
  closeTimePicker=()=>close();
  tp.querySelector('[data-tp-done]').onclick=()=>close(to24(hour,minute,ap));
  tp.querySelector('[data-tp-cancel]').onclick=()=>close();
  tp.querySelector('[data-tp-clear]')?.addEventListener('click',()=>close(''));
  // Clicking outside only cancels the unconfirmed choice; nothing is saved until Done.
  layer.addEventListener('click',e=>{if(e.target===layer)close()});
  function onKey(e){
    if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close();return}
    if(e.key==='Tab'){const f=[...tp.querySelectorAll('button,[tabindex="0"]')];const i=f.indexOf(document.activeElement);if(e.shiftKey&&i<=0){e.preventDefault();f[f.length-1].focus()}else if(!e.shiftKey&&i===f.length-1){e.preventDefault();f[0].focus()}}
  }
  document.addEventListener('keydown',onKey,true);
  // Desktop: a compact popover next to the field. Phones: a centred sheet.
  function place(){
    const small=innerWidth<600;layer.classList.toggle('is-sheet',small);
    if(small){tp.style.left=tp.style.top='';return}
    const r=field.getBoundingClientRect(),w=tp.offsetWidth,h=tp.offsetHeight;
    let top=r.bottom+8;if(top+h>innerHeight-12)top=r.top-h-8;if(top<12)top=Math.max(12,(innerHeight-h)/2);
    tp.style.left=Math.min(Math.max(12,r.left),innerWidth-w-12)+'px';tp.style.top=top+'px';
  }
  addEventListener('resize',place);
  field.setAttribute('aria-expanded','true');
  setMode('hour');place();clock.focus();
}
function autoGrow(el){if(!el)return;el.style.height='auto';el.style.height=el.scrollHeight+'px'}
/* ---- Notebook: rich text editor + local file attachments (IndexedDB) ---- */
const FILES_DB='school-planner-files',FILES_STORE='attachments';
let currentGeneralNote=null;
function openFilesDB(){return new Promise((res,rej)=>{if(!('indexedDB' in window))return rej(new Error('no indexeddb'));const r=indexedDB.open(FILES_DB,1);r.onupgradeneeded=()=>{if(!r.result.objectStoreNames.contains(FILES_STORE))r.result.createObjectStore(FILES_STORE,{keyPath:'id'})};r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)})}
async function putFileBlob(id,blob,name,type){const db=await openFilesDB();return new Promise((res,rej)=>{const tx=db.transaction(FILES_STORE,'readwrite');tx.objectStore(FILES_STORE).put({id,blob,name,type});tx.oncomplete=()=>res();tx.onerror=()=>rej(tx.error)})}
async function getFileBlob(id){const db=await openFilesDB();return new Promise((res,rej)=>{const tx=db.transaction(FILES_STORE,'readonly');const rq=tx.objectStore(FILES_STORE).get(id);rq.onsuccess=()=>res(rq.result);rq.onerror=()=>rej(rq.error)})}
async function deleteFileBlob(id){try{const db=await openFilesDB();await new Promise((res,rej)=>{const tx=db.transaction(FILES_STORE,'readwrite');tx.objectStore(FILES_STORE).delete(id);tx.oncomplete=()=>res();tx.onerror=()=>rej(tx.error)})}catch{}}
function humanSize(n){if(!n&&n!==0)return '';if(n<1024)return n+' B';if(n<1048576)return (n/1024).toFixed(0)+' KB';return (n/1048576).toFixed(1)+' MB'}
function fileKind(type,name){type=type||'';name=(name||'').toLowerCase();if(type.startsWith('image/'))return 'image';if(type==='application/pdf'||name.endsWith('.pdf'))return 'pdf';if(/\.(docx?|rtf)$/.test(name)||type.includes('word'))return 'doc';if(/\.(pptx?|key)$/.test(name)||type.includes('presentation'))return 'ppt';if(/\.(xlsx?|csv)$/.test(name)||type.includes('sheet'))return 'sheet';if(/\.(zip|rar|7z)$/.test(name))return 'zip';return 'file'}
const FILE_ICONS={image:'🖼️',pdf:'📕',doc:'📄',ppt:'📊',sheet:'📈',zip:'🗜️',file:'📎'};
function stripHtml(html){const d=document.createElement('div');d.innerHTML=html||'';return d.textContent||''}function relTime(ts){if(!ts)return '';const s=Math.round((Date.now()-ts)/1000);if(s<45)return 'just now';if(s<3600)return Math.round(s/60)+'m ago';if(s<86400)return Math.round(s/3600)+'h ago';if(s<604800)return Math.round(s/86400)+'d ago';return new Date(ts).toLocaleDateString(undefined,{month:'short',day:'numeric'})}
const tbIco=d=>`<svg class="tb-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
const ALIGNS=[['justifyLeft','Align left','M4 6h16M4 10h10M4 14h16M4 18h10'],['justifyCenter','Align center','M4 6h16M7 10h10M4 14h16M7 18h10'],['justifyRight','Align right','M4 6h16M10 10h10M4 14h16M10 18h10'],['justifyFull','Justify','M4 6h16M4 10h16M4 14h16M4 18h16']];
const TABLE_GRID=6,TABLE_MAX_ROWS=50,TABLE_MAX_COLS=20;
function alignMenuHtml(){return `<span class="tb-pop"><button type="button" data-menu-toggle title="Text alignment" aria-label="Text alignment" aria-haspopup="true" aria-expanded="false">${tbIco(ALIGNS[0][2])}</button><div class="tb-menu align-menu" role="group" aria-label="Text alignment" hidden>${ALIGNS.map(([cmd,label,d])=>`<button type="button" data-cmd="${cmd}" title="${label}" aria-label="${label}">${tbIco(d)}</button>`).join('')}</div></span>`}
// Table: pick a size on the grid, or type the rows and columns, to insert one; the row/column buttons work on the table the caret is in.
function tableMenuHtml(){
 let cells='';for(let r=1;r<=TABLE_GRID;r++)for(let c=1;c<=TABLE_GRID;c++)cells+=`<button type="button" data-cmd="insertTable" data-val="${r}x${c}" data-r="${r}" data-c="${c}" aria-label="Insert ${r} by ${c} table"></button>`;
 const act=(v,label,cls='')=>`<button type="button" class="${cls}" data-cmd="tableAction" data-val="${v}">${label}</button>`;
 return `<span class="tb-pop"><button type="button" data-menu-toggle title="Table" aria-label="Table" aria-haspopup="true" aria-expanded="false">${tbIco('M3 6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM3 10h18M3 15h18M9 4v16M15 4v16')}</button><div class="tb-menu table-menu" role="group" aria-label="Table" hidden><div class="tbl-grid">${cells}</div><div class="tbl-size">Insert table</div><div class="tbl-custom"><label>Rows<input type="number" class="tbl-rows" min="1" max="${TABLE_MAX_ROWS}" value="3" inputmode="numeric"></label><span aria-hidden="true">×</span><label>Columns<input type="number" class="tbl-cols" min="1" max="${TABLE_MAX_COLS}" value="3" inputmode="numeric"></label><button type="button" data-cmd="insertTable" data-val="custom">Insert</button></div><div class="tbl-actions">${act('rowAbove','+ Row above')}${act('rowBelow','+ Row below')}${act('colLeft','+ Column left')}${act('colRight','+ Column right')}${act('delRow','− Delete row')}${act('delCol','− Delete column')}${act('delTable','Delete table','tbl-del')}</div></div></span>`;
}
function editorToolbarHtml(idp){return `<div class="editor-toolbar" data-target="${idp}Body">${resolveNote(idp)?.page?`<button type="button" class="tb-draw" data-draw title="Draw or write by hand, with a finger, pen or mouse">${tbIco('M4 20l1-4L16 5l3 3L8 19zM14 7l3 3')}Draw</button><span class="tb-sep"></span>`:''}<button type="button" data-cmd="undo" title="Undo (Ctrl+Z)" aria-label="Undo">${tbIco('M9 14 4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11')}</button><button type="button" data-cmd="redo" title="Redo (Ctrl+Y)" aria-label="Redo">${tbIco('m15 14 5-5-5-5M20 9H9.5a5.5 5.5 0 0 0 0 11H13')}</button><span class="tb-sep"></span><button type="button" data-cmd="bold" title="Bold"><b>B</b></button><button type="button" data-cmd="italic" title="Italic"><i>I</i></button><button type="button" data-cmd="underline" title="Underline"><u>U</u></button><button type="button" data-cmd="strikeThrough" title="Strikethrough"><s>S</s></button>${highlightMenuHtml()}<span class="tb-sep"></span><button type="button" data-cmd="formatBlock" data-val="H2" data-block="h2" title="Heading" aria-pressed="false">H2</button><button type="button" data-cmd="formatBlock" data-val="H3" data-block="h3" title="Subheading" aria-pressed="false">H3</button><button type="button" data-cmd="formatBlock" data-val="DIV" data-block="normal" title="Normal text — back from a heading or quote" aria-label="Normal text" aria-pressed="false">T</button>${alignMenuHtml()}<span class="tb-sep"></span><button type="button" data-cmd="insertUnorderedList" title="Bullet list">☰</button><button type="button" data-cmd="insertOrderedList" title="Numbered list">1.</button><button type="button" data-cmd="formatBlock" data-val="BLOCKQUOTE" title="Quote">❝</button>${tableMenuHtml()}<span class="tb-sep"></span><button type="button" data-cmd="createLink" title="Add link">🔗</button><button type="button" data-cmd="removeFormat" title="Clear formatting">Tx</button></div>`}
// Highlighter: light colours only, so dark text stays readable on them (in dark mode too, see styles.css).
const HIGHLIGHTS=[['Yellow','#fff3a3'],['Green','#d4f5d0'],['Blue','#d6ebff'],['Pink','#ffd9e8'],['Orange','#ffe2c4'],['Purple','#e9dcff']];
function highlightMenuHtml(){return `<span class="tb-sep"></span><span class="tb-pop"><button type="button" data-menu-toggle title="Highlight" aria-label="Highlight" aria-haspopup="true" aria-expanded="false"><span class="hl-icon">ab</span></button><div class="tb-menu hl-menu" role="group" aria-label="Highlight colours" hidden>${HIGHLIGHTS.map(([name,c])=>`<button type="button" class="hl-swatch" data-cmd="hiliteColor" data-val="${c}" style="background:${c}" title="${name}" aria-label="${name} highlight"></button>`).join('')}<button type="button" class="hl-swatch hl-none" data-cmd="hiliteColor" data-val="transparent" title="No highlight" aria-label="Remove highlight"></button></div></span>`}
let tableCaret=null;
function toggleToolbarMenu(btn,open){
 closeToolbarMenus();if(!open)return;
 const menu=btn.nextElementSibling;btn.setAttribute('aria-expanded','true');menu.hidden=false;
 // Row/column buttons only make sense with the caret inside a table.
 const acts=menu.querySelectorAll('[data-cmd="tableAction"]');
 if(acts.length){
  const ed=document.getElementById(btn.closest('.editor-toolbar').dataset.target);const inTable=!!(ed&&cellAtCaret(ed));acts.forEach(a=>a.disabled=!inTable);
  // Typing in the Rows/Columns boxes takes the caret out of the note, so remember where it was.
  const s=getSelection();tableCaret=ed&&s.rangeCount&&ed.contains(s.getRangeAt(0).startContainer)?s.getRangeAt(0).cloneRange():null;
 }
}
// Table grid: light up the cells up to the hovered one, like a word processor's size picker.
document.addEventListener('mouseover',e=>{
 const cell=e.target.closest?.('.tbl-grid button');if(!cell)return;
 const grid=cell.parentElement,r=+cell.dataset.r,c=+cell.dataset.c;
 grid.querySelectorAll('button').forEach(b=>b.classList.toggle('on',+b.dataset.r<=r&&+b.dataset.c<=c));
 grid.nextElementSibling.textContent=`${r} × ${c} table`;
});
// Light up H2 / H3 / Normal for the line the caret is on, so it is clear which style you are typing in.
document.addEventListener('selectionchange',()=>{
 const s=getSelection(),n=s.rangeCount?s.getRangeAt(0).startContainer:null;
 const editor=(n?.nodeType===1?n:n?.parentElement)?.closest('.note-editor');if(!editor)return;
 const toolbar=document.querySelector(`.editor-toolbar[data-target="${editor.id}"]`);if(!toolbar)return;
 const v=String(document.queryCommandValue('formatBlock')||'').toLowerCase();
 const block=v==='h2'||v==='h3'?v:(v===''||v==='div'||v==='p'?'normal':'');
 toolbar.querySelectorAll('[data-block]').forEach(b=>{const on=b.dataset.block===block;b.classList.toggle('is-active',on);b.setAttribute('aria-pressed',String(on))});
});
function cellAtCaret(editor){
 const s=getSelection();if(!s.rangeCount)return null;
 const n=s.getRangeAt(0).startContainer,el=n.nodeType===1?n:n.parentElement,cell=el?.closest('td,th');
 return cell&&editor.contains(cell)?cell:null;
}
function placeCaret(el){const r=document.createRange();r.selectNodeContents(el);r.collapse(true);const s=getSelection();s.removeAllRanges();s.addRange(r)}
function insertTable(editor,rows,cols){
 const row=`<tr>${'<td><br></td>'.repeat(cols)}</tr>`;
 document.execCommand('insertHTML',false,`<table class="note-table" data-new-table><tbody>${row.repeat(rows)}</tbody></table><p><br></p>`);
 const t=editor.querySelector('table[data-new-table]');
 if(t){t.removeAttribute('data-new-table');placeCaret(t.rows[0].cells[0])}
}
// Row and column changes edit the table directly, so Ctrl+Z / Undo does not step back through them.
function tableAction(editor,action){
 const cell=cellAtCaret(editor);if(!cell)return;
 const row=cell.parentElement,table=cell.closest('table'),col=cell.cellIndex;
 const blank=()=>{const td=document.createElement('td');td.innerHTML='<br>';return td};
 const removeTable=()=>{const p=document.createElement('p');p.innerHTML='<br>';table.replaceWith(p);placeCaret(p)};
 if(action==='rowBelow'||action==='rowAbove'){const tr=document.createElement('tr');for(let i=0;i<row.cells.length;i++)tr.appendChild(blank());action==='rowBelow'?row.after(tr):row.before(tr);placeCaret(tr.cells[Math.min(col,tr.cells.length-1)])}
 // A resized table keeps its column widths in a <colgroup>: a new column takes half of the one beside it,
 // a deleted column's width goes to its neighbour.
 const cols=table.querySelector(':scope>colgroup')?.children;
 const addCol=after=>{if(!cols?.[col])return;const ref=cols[col],c=document.createElement('col'),w=parseFloat(ref.style.width);if(w){ref.style.width=c.style.width=w/2+'%'}after?ref.after(c):ref.before(c)};
 if(action==='colRight'){[...table.rows].forEach(r=>{const ref=r.cells[col],td=blank();ref?ref.after(td):r.appendChild(td)});addCol(true);placeCaret(row.cells[col+1])}
 else if(action==='colLeft'){[...table.rows].forEach(r=>{const ref=r.cells[col],td=blank();ref?ref.before(td):r.appendChild(td)});addCol(false);placeCaret(row.cells[col])}
 else if(action==='delRow'){if(table.rows.length<=1)return removeTable();const next=row.nextElementSibling||row.previousElementSibling;row.remove();placeCaret(next.cells[Math.min(col,next.cells.length-1)])}
 else if(action==='delCol'){
  if(row.cells.length<=1)return removeTable();[...table.rows].forEach(r=>r.cells[col]?.remove());
  if(cols?.[col]){const gone=cols[col],next=gone.previousElementSibling||gone.nextElementSibling,w=parseFloat(gone.style.width),nw=parseFloat(next?.style.width);if(w&&nw)next.style.width=w+nw+'%';gone.remove()}
  placeCaret(row.cells[Math.max(0,col-1)]);
 }
 else if(action==='delTable')removeTable();
}
// Resize tables like a word processor: drag a column border, a row border, the table's right edge (last
// column only) or the bottom-right corner (whole table). Widths are saved as percentages so the table fits
// both the note popup and the notebook; row heights in px. Like row/column changes, Undo does not step back.
const TBL_GRIP=5,TBL_MIN=24;
let tblDrag=null;
const widestRow=table=>[...table.rows].reduce((a,r)=>r.cells.length>a.cells.length?r:a);
function tableZone(e){
 const x=e.clientX,y=e.clientY,near=b=>x>=b.left-TBL_GRIP-3&&x<=b.right+TBL_GRIP+3&&y>=b.top-TBL_GRIP-3&&y<=b.bottom+TBL_GRIP+3;
 // Just outside a table's edge the pointer is over the note itself, so look for a table close by.
 let table=e.target.closest?.('.note-editor table');
 if(!table){const ed=e.target.closest?.('.note-editor');table=ed&&[...ed.querySelectorAll('table')].find(t=>near(t.getBoundingClientRect()))}
 if(!table||!table.isContentEditable||!table.rows.length)return null;
 const box=table.getBoundingClientRect();
 if(Math.abs(x-box.right)<=TBL_GRIP+3&&Math.abs(y-box.bottom)<=TBL_GRIP+3)return{table,type:'corner'};
 const i=[...widestRow(table).cells].findIndex(c=>Math.abs(x-c.getBoundingClientRect().right)<=TBL_GRIP);
 if(i>=0)return{table,type:'col',i};
 const r=[...table.rows].findIndex(r=>Math.abs(y-r.getBoundingClientRect().bottom)<=TBL_GRIP);
 return r>=0?{table,type:'row',i:r}:null;
}
function tableColEls(table){
 const n=widestRow(table).cells.length;
 let cg=table.querySelector(':scope>colgroup');if(!cg){cg=document.createElement('colgroup');table.prepend(cg)}
 while(cg.children.length<n)cg.appendChild(document.createElement('col'));
 while(cg.children.length>n)cg.lastElementChild.remove();
 return [...cg.children];
}
function setTableWidths(d,w){
 const W=w.reduce((a,b)=>a+b,0);
 d.table.style.width=Math.min(100,W/d.avail*100).toFixed(2)+'%';
 d.cols.forEach((c,k)=>c.style.width=(w[k]/W*100).toFixed(2)+'%');
}
document.addEventListener('pointermove',e=>{
 if(tblDrag){
  const d=tblDrag,dx=e.clientX-d.x,dy=e.clientY-d.y,w=[...d.px],i=d.i;
  if(d.type==='row')d.rows[i].style.height=Math.max(TBL_MIN,d.h[i]+dy)+'px';
  else if(d.type==='col'){
   if(i<w.length-1){const t=w[i]+w[i+1];w[i]=Math.min(t-TBL_MIN,Math.max(TBL_MIN,w[i]+dx));w[i+1]=t-w[i]}
   else w[i]=Math.max(TBL_MIN,Math.min(d.avail-(d.W-w[i]),w[i]+dx));
   setTableWidths(d,w);
  }else{
   const W=Math.max(TBL_MIN*w.length,Math.min(d.avail,d.W+dx));setTableWidths(d,w.map(p=>p*W/d.W));
   const k=Math.max(.2,(d.H+dy)/d.H);d.rows.forEach((r,j)=>r.style.height=Math.max(TBL_MIN,Math.round(d.h[j]*k))+'px');
  }
  return;
 }
 const ed=e.target.closest?.('.note-editor');if(!ed)return;
 const t=tableZone(e)?.type||'';if((ed.dataset.tblResize||'')!==t){if(t)ed.dataset.tblResize=t;else delete ed.dataset.tblResize}
});
document.addEventListener('pointerdown',e=>{
 if(e.button!==0)return;const z=tableZone(e);if(!z)return;
 e.preventDefault();
 const {table}=z,parent=table.parentElement,cs=getComputedStyle(parent);
 const px=[...widestRow(table).cells].map(c=>c.getBoundingClientRect().width),rows=[...table.rows];
 tblDrag={...z,x:e.clientX,y:e.clientY,cols:tableColEls(table),px,W:px.reduce((a,b)=>a+b,0),
  avail:parent.clientWidth-parseFloat(cs.paddingLeft)-parseFloat(cs.paddingRight),
  rows,h:rows.map(r=>r.getBoundingClientRect().height),H:table.getBoundingClientRect().height};
 document.body.dataset.tblResizing=z.type;
});
// Stop the press from also starting a text selection while dragging.
document.addEventListener('mousedown',e=>{if(tblDrag)e.preventDefault()},true);
const endTableDrag=()=>{
 if(!tblDrag)return;const ed=tblDrag.table.closest('.note-editor');tblDrag=null;delete document.body.dataset.tblResizing;
 ed?.dispatchEvent(new Event('input',{bubbles:true}));
};
document.addEventListener('pointerup',endTableDrag);document.addEventListener('pointercancel',endTableDrag);
// Tab / Shift+Tab move between table cells; Tab in the last cell adds a row.
document.addEventListener('keydown',e=>{
 if(e.key!=='Tab'||e.altKey||e.ctrlKey||e.metaKey)return;
 const editor=e.target.closest?.('.note-editor');if(!editor)return;
 const cell=cellAtCaret(editor);if(!cell)return;
 e.preventDefault();
 const cells=[...cell.closest('table').querySelectorAll('td,th')],i=cells.indexOf(cell);
 if(e.shiftKey){if(i>0)placeCaret(cells[i-1]);return}
 if(i<cells.length-1)placeCaret(cells[i+1]);
 else{tableAction(editor,'rowBelow');editor.dispatchEvent(new Event('input',{bubbles:true}))}
});
function closeToolbarMenus(){document.querySelectorAll('.tb-menu:not([hidden])').forEach(m=>{m.hidden=true;m.previousElementSibling.setAttribute('aria-expanded','false')})}
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&document.querySelector('.tb-menu:not([hidden])')){e.stopPropagation();closeToolbarMenus()}},true);
// Enter in the table's Rows/Columns boxes inserts the table.
document.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.closest?.('.tbl-custom input')){e.preventDefault();e.target.closest('.tbl-custom').querySelector('button').click()}});
const pdfButtonHtml=prefix=>`${resolveNote(prefix)?.page?'':`<button type="button" class="lesson-action lesson-pdf to-page" data-to-page="${prefix}" title="Enable drawing on this note" aria-label="Enable drawing on this note">${tbIco('M6 3h12v18H6zM9 16l1-3 5-5 2 2-5 5z')}<span>Enable drawing</span></button>`}<button type="button" class="lesson-action lesson-pdf lesson-preview" data-note-preview title="See the note without tools"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM9 12a3 3 0 1 0 6 0 3 3 0 1 0-6 0"/></svg><span>Preview</span></button><button type="button" class="lesson-action lesson-pdf" data-note-pdf="${prefix}" title="Save as PDF" aria-label="Save as PDF"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M12 11v6M9.5 14.5 12 17l2.5-2.5"/></svg>PDF</button>`;
// Save as PDF: print only this note (title, subject, date, text and pictures) from a hidden frame. The print
// dialog's "Save as PDF" destination makes the file; the frame's title becomes the suggested file name.
const PRINT_CSS=()=>`@page{margin:18mm}*{-webkit-print-color-adjust:exact;print-color-adjust:exact}body{margin:0;font:12pt/1.6 Inter,ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif;color:#17212b}h1{font-size:22pt;line-height:1.2;margin:0 0 4pt}.meta{color:#6c7785;font-size:10pt;margin:0 0 16pt;padding-bottom:10pt;border-bottom:1px solid #e4e9ed}h2{font-size:15pt;margin:14pt 0 4pt}h3{font-size:13pt;margin:12pt 0 4pt}p{margin:0 0 8pt}ul,ol{margin:0 0 8pt;padding-left:18pt}blockquote{margin:8pt 0;padding:6pt 12pt;border-left:3px solid ${userAccent()};background:${tintColor(userAccent(),.08)};color:#4a5560}a{color:${isLightColor(userAccent())?'#33505c':userAccent()}}img{max-width:100%;max-height:230mm;border-radius:6px;margin:4pt 0;break-inside:avoid}h1,h2,h3{break-after:avoid}table{width:100%;border-collapse:collapse;table-layout:fixed;margin:6pt 0 10pt;break-inside:auto}tr{break-inside:avoid}td,th{border:1px solid #cfd7dd;padding:5pt 7pt;vertical-align:top;overflow-wrap:anywhere}th{background:#f3f6f8}`;
const PAGE_PRINT_CSS='html,body{background:#fff!important;height:auto!important;overflow:visible!important}main{display:block}.note-sheet{all:unset;display:block}.page-sheet{zoom:.82;box-shadow:none!important;border-radius:0!important}.page-sheet .note-editor{min-height:0!important;padding-bottom:0!important}.page-cover{display:none}.page-sheet{isolation:isolate}.print-paper{position:absolute;left:0;top:0;width:800px;height:100%;overflow:hidden;z-index:-1}.page-sheet.is-design{zoom:.724;margin:0 auto}.page-sheet:not([data-border=none]) .print-paper{clip-path:inset(4px)}';
const PAGE_PRINT_H=990;// fits under the title on A4 and Letter
async function saveNoteAsPdf(prefix){
 const n=resolveNote(prefix),body=$('#'+prefix+'Body');if(!n||!body)return;
 const title=($('#'+prefix+'Title')?.value||n.title||'').trim()||'Untitled note';
 const subject=prefix==='lesson'?state.settings.subjects.find(s=>s.id===state.selectedSubject)?.name:'';
 const meta=[subject,new Date(n.updated||Date.now()).toLocaleDateString(undefined,{year:'numeric',month:'long',day:'numeric'})].filter(Boolean).join(' · ');
 // Pictures not yet shown in the editor are fetched; one that can't be found is left out.
 // A page note prints as its sheet, ink included, with the app's own styles so the text wraps the same.
 const sheet=body.closest('.page-sheet'),c=(sheet||body).cloneNode(true);
 if(sheet){c.style.transform='';c.style.minHeight=Math.max(0,parseFloat(c.style.minHeight)>PAGE_MIN_H?parseFloat(c.style.minHeight)-200:0)+'px';c.classList.remove('is-writing','is-empty');
  // Colored or lined paper fills at least one printed page, also when there is little or no text.
  const {paper,tint,border}=c.dataset,h=Math.ceil(sheet.offsetHeight*PAGE_UNIT);
  if(isDesign(paper)){c.style.minHeight=sheet.style.minHeight;c.classList.add('is-design')}
  else if(paper!=='blank'||tint!=='white'||border!=='none')c.style.minHeight=Math.max(PAGE_PRINT_H,parseFloat(c.style.minHeight))+'px';
  c.style.backgroundImage='none';c.insertAdjacentHTML('afterbegin',inkPaperPrint(inkLook(paper,border),h))}
 const styles=sheet?[...document.querySelectorAll('link[rel="stylesheet"]')].map(l=>`<link rel="stylesheet" href="${esc(l.href)}">`).join(''):'';
 await Promise.all([...c.querySelectorAll('img[data-img]')].map(async i=>{if(!i.getAttribute('src')){const s=await loadImageSrc(i.dataset.img);if(s)i.src=s;else i.remove()}}));
 c.querySelectorAll('img[data-drawing]').forEach(i=>{i.src=inkPrintSrc(i.src)});
 document.querySelectorAll('iframe.print-frame').forEach(f=>f.remove());
 const f=document.createElement('iframe');f.className='print-frame';f.setAttribute('aria-hidden','true');f.tabIndex=-1;
 document.body.appendChild(f);
 const d=f.contentDocument;
 d.open();d.write(`<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title>${styles}<style>${PRINT_CSS()}${sheet?PAGE_PRINT_CSS:''}</style></head><body><h1>${esc(title)}</h1>${meta?`<p class="meta">${esc(meta)}</p>`:''}<main>${sheet?`<div class="note-sheet">${c.outerHTML}</div>`:c.innerHTML}</main></body></html>`);d.close();
 await Promise.all([...d.querySelectorAll('link')].map(l=>l.sheet?0:new Promise(r=>{l.onload=l.onerror=r;setTimeout(r,4000)})));if(sheet)await d.fonts?.ready;
 await Promise.all([...d.images].map(i=>i.complete?0:new Promise(r=>{i.onload=i.onerror=r})));
 // The border goes around the page as it is now, printed.
 const ps=d.querySelector('.page-sheet');if(ps){const r=ps.getBoundingClientRect();drawDecor(ps.querySelector('.page-decor'),ps.dataset,Math.round(r.height/r.width*PAGE_W))}
 f.contentWindow.addEventListener('afterprint',()=>setTimeout(()=>f.remove(),500));
 f.contentWindow.focus();f.contentWindow.print();
}
function attachmentsHtml(note,prefix){const list=note.attachments||[];return `<div class="attach-panel" data-attach-owner="${prefix}"><div class="attach-head"><span>📎 Attachments${list.length?' ('+list.length+')':''}</span><label class="ghost attach-add">+ Add file<input type="file" multiple hidden class="attach-input" data-attach-target="${prefix}"></label></div><div class="attach-list">${list.map(a=>`<div class="attach-chip" data-attach-id="${a.id}"><span class="attach-icon">${FILE_ICONS[fileKind(a.type,a.name)]}</span><span class="attach-name" title="${esc(a.name)}">${esc(a.name)}</span><span class="attach-size">${humanSize(a.size)}</span>${a.tooBig?'<span class="attach-local" title="Too big for the cloud (about 1 MB) — saved only on the device it was added from">device only</span>':''}<button type="button" class="attach-open" data-attach-open="${a.id}" title="Open">↗</button><button type="button" class="attach-remove" data-attach-remove="${a.id}" title="Remove">✕</button></div>`).join('')||'<div class="attach-empty">No files attached yet. Files up to about 1 MB are also saved to your account; bigger pictures are shrunk for it, other bigger files stay on this device.</div>'}</div></div>`}
function refreshAttachPanel(prefix,note){const panel=document.querySelector(`.attach-panel[data-attach-owner="${prefix}"]`);if(panel)panel.outerHTML=attachmentsHtml(note,prefix)}
function resolveNote(prefix){if(prefix==='lesson'){const s=state.notes.subjects[state.selectedSubject];return (s&&s.notes&&s.notes.find(x=>x.id===state.selectedNote))||null}if(prefix==='gn')return currentGeneralNote;return null}
let cloudUser=null;
let cloudLoaded=false;
let cloudSaveTimer=null;
let authSeq=0;
const firebaseServices=window.schoolPlannerFirebase||{};
const auth=firebaseServices.auth||null;
const db=firebaseServices.db||null;
// Planner data created before per-account storage belongs to this account only.
const LEGACY_OWNER_EMAIL='jsmntmsqt@gmail.com';
const THEME_KEY='school-planner-theme';
const GUEST_KEY=KEY+':guest';
const isLegacyOwner=user=>(user?.email||'').toLowerCase()===LEGACY_OWNER_EMAIL;
const localKey=()=>cloudUser?KEY+':'+cloudUser.uid:GUEST_KEY;
const cloudRef=()=>cloudUser&&db?db.collection('users').doc(cloudUser.uid).collection('planner').doc('main'):null;
const plannerPayload=()=>({owner:cloudUser.uid,calendar:state.calendar,tasks:state.tasks,notes:state.notes,study:state.study,settings:state.settings,savedAt:state.savedAt||0,updatedAt:firebase.firestore.FieldValue.serverTimestamp()});
// Set on every edit and cleared once the cloud has it. If the page is refreshed or closed before the upload
// finishes, the next load sees this and keeps this device's newer copy instead of the older cloud one.
const unsyncedKey=()=>localKey()+':unsynced';
function markUnsynced(on){try{on?localStorage.setItem(unsyncedKey(),'1'):localStorage.removeItem(unsyncedKey())}catch{}}
function hasUnsynced(){try{return localStorage.getItem(unsyncedKey())==='1'}catch{return false}}
// The sidebar indicator, mirrored next to "Last edited" in whichever lesson or note editor is open.
// Sync problems don't pop up: the indicator turns amber and clicking it explains (openSyncHelp).
let syncProblem=null;// null | 'too-big' | 'failed'
function setSaveStatus(text,problem=null){
  syncProblem=problem;
  const e=$('#saveIndicator');
  if(e){
    e.innerHTML=`<i></i><span>${esc(text)}</span>`;e.classList.toggle('warn',!!problem);
    if(problem){e.setAttribute('role','button');e.tabIndex=0;e.title='Not syncing to the cloud — click for details'}
    else{e.removeAttribute('role');e.removeAttribute('tabindex');e.removeAttribute('title')}
  }
  document.querySelectorAll('.note-save-status').forEach(x=>{x.textContent=text;x.classList.toggle('warn',!!problem)});
}
function readLocal(key){try{return JSON.parse(localStorage.getItem(key)||'null')}catch{return null}}
function writeLocal(){
  try{localStorage.setItem(localKey(),JSON.stringify({calendar:state.calendar,tasks:state.tasks,notes:state.notes,study:state.study,settings:state.settings,savedAt:state.savedAt||0}));localStorage.setItem(THEME_KEY,state.settings.theme||'light')}
  catch{if(!writeLocal.warned){writeLocal.warned=true;toast('This browser’s storage is full, so recent edits may not be kept here. Remove large pictures from your notes.')}}
}
function save(){
  state.savedAt=Date.now();
  if(cloudUser)markUnsynced(true);
  writeLocal();
  if(cloudUser&&cloudLoaded&&db){
    // Offline, the upload waits until the connection is back; the local copy is already written.
    setSaveStatus(navigator.onLine?'Saving…':'Offline · saved on this device');
    clearTimeout(cloudSaveTimer);
    cloudSaveTimer=setTimeout(()=>{cloudSaveTimer=null;saveToCloud()},500);
  }else setSaveStatus('Saved on this device');
}
let cloudSavesInFlight=0;
async function saveToCloud(){
  const ref=cloudRef();
  if(!ref||!cloudLoaded)return false;
  cloudSavesInFlight++;
  try{
    await ref.set(plannerPayload());
    // Only say "Saved" once no newer edit is still waiting or uploading.
    if(cloudSavesInFlight===1&&!cloudSaveTimer){markUnsynced(false);setSaveStatus('Saved to cloud')}
    return true;
  }catch(err){
    console.error('Cloud save failed:',err);
    // The whole planner is one cloud record, capped at 1 MB. Either way the next edit tries again.
    const tooBig=err?.code==='invalid-argument'&&/size|bytes/i.test(err.message||'');
    setSaveStatus(tooBig?'Not synced · planner too big':'Not synced · saved on this device',tooBig?'too-big':'failed');
    return false;
  }finally{cloudSavesInFlight--}
}
// Explicit Save buttons: write locally and upload right away instead of waiting for the autosave debounce.
// Resolves true when the cloud copy is up to date (or there is no cloud to save to).
async function saveNow(){
  save();
  if(!(cloudUser&&cloudLoaded&&db))return true;
  clearTimeout(cloudSaveTimer);cloudSaveTimer=null;
  return saveToCloud();
}
// Hiding or closing the tab: upload a pending autosave now instead of waiting out the typing pause,
// so the last few keystrokes still reach the cloud.
function flushCloudSave(){if(cloudSaveTimer){clearTimeout(cloudSaveTimer);cloudSaveTimer=null;saveToCloud()}}
document.addEventListener('visibilitychange',()=>{if(document.hidden)flushCloudSave()});
addEventListener('pagehide',flushCloudSave);
/* ---- Pictures in notes ----
 The planner syncs to the cloud as one record capped at 1 MB, which a few pictures fill. So each picture gets
 its own record (users/{uid}/planner/img-<id>, which the existing Firestore rules already allow) and a copy
 in this browser's IndexedDB. A note's stored text keeps only <img data-img="<id>">; the picture is filled
 in when the note is shown (hydrateImages). */
const IMG_MAX_SIDE=1200,IMG_QUALITY=.82,IMG_TARGET=700*1024,IMG_CLOUD_MAX=1000*1000,IMG_PREFIX='img-';
const imgCache=new Map();// id -> data URL, for this page
const imgRef=id=>cloudUser&&db?db.collection('users').doc(cloudUser.uid).collection('planner').doc(IMG_PREFIX+id):null;
// Gives up after 15 s so a clipboard picture the browser never hands over shows a message instead of nothing.
const readDataUrl=f=>new Promise((res,rej)=>{const r=new FileReader();const t=setTimeout(()=>{r.abort();rej(new Error('read timed out'))},15000);r.onload=()=>{clearTimeout(t);res(r.result)};r.onerror=()=>{clearTimeout(t);rej(r.error)};r.readAsDataURL(f)});
// At most 1200px on the longest side, as JPEG, stepping down until it is comfortably under the cloud limit.
async function shrinkDataUrl(src){
 const type=src.slice(5,src.indexOf(';'));
 // Small GIFs and SVGs stay as they are so animations and sharp vector lines survive.
 if((type==='image/gif'||type==='image/svg+xml')&&src.length<400*1024)return src;
 const img=await new Promise((res,rej)=>{const i=new Image();i.onload=()=>res(i);i.onerror=()=>rej(new Error('unreadable image'));i.src=src});
 let small='';
 for(const [side,q] of [[IMG_MAX_SIDE,IMG_QUALITY],[1000,.7],[800,.6]]){
  const scale=Math.min(1,side/Math.max(img.naturalWidth,img.naturalHeight));
  const w=Math.max(1,Math.round(img.naturalWidth*scale)),h=Math.max(1,Math.round(img.naturalHeight*scale));
  const c=document.createElement('canvas');c.width=w;c.height=h;
  const ctx=c.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,w,h);// JPEG has no transparency
  ctx.drawImage(img,0,0,w,h);
  small=c.toDataURL('image/jpeg',q);
  // A picture that was already small can come out bigger as JPEG; keep the original then.
  if(scale===1&&src.length<=small.length&&src.length<=IMG_TARGET)return src;
  if(small.length<=IMG_TARGET)break;
 }
 return small;
}
const pendingKey=()=>localKey()+':pending-images';
function pendingImages(){try{return JSON.parse(localStorage.getItem(pendingKey())||'[]')}catch{return[]}}
function setPending(id,on){const ids=new Set(pendingImages());on?ids.add(id):ids.delete(id);try{ids.size?localStorage.setItem(pendingKey(),JSON.stringify([...ids])):localStorage.removeItem(pendingKey())}catch{}}
async function uploadImage(id,src){
 if(!cloudUser)return;
 if(src.length>IMG_CLOUD_MAX){setPending(id,false);return console.warn('Picture too big to sync; it stays on this device only:',id)}
 const ref=imgRef(id);
 if(!ref||!cloudLoaded)return setPending(id,true);// uploaded once the cloud is ready (flushPendingImages)
 setPending(id,true);
 try{await ref.set({owner:cloudUser.uid,kind:'image',data:src,createdAt:firebase.firestore.FieldValue.serverTimestamp()});setPending(id,false)}
 catch(err){console.error('Picture upload failed:',err)}
}
async function flushPendingImages(){for(const id of pendingImages()){const src=await loadImageSrc(id,false);if(src)await uploadImage(id,src);else if(src===null)setPending(id,false)}}
addEventListener('online',()=>{if(cloudLoaded){flushPendingImages();syncAttachments()}});
/* ---- Attachments in the cloud ----
 Attached files are kept in this browser's IndexedDB. Each one up to ATT_CLOUD_MAX also gets its own cloud
 record (users/{uid}/planner/att-<id>), so it opens on other devices and survives this browser's data being
 lost. Bigger pictures are shrunk for the cloud copy; other bigger files stay on this device only (tooBig).
 The note's attachment entry gets cloud:true once its copy is up. */
const ATT_CLOUD_MAX=950*1000,ATT_PREFIX='att-';
const attRef=id=>cloudUser&&db?db.collection('users').doc(cloudUser.uid).collection('planner').doc(ATT_PREFIX+id):null;
const withTimeout=(p,ms)=>Promise.race([p,new Promise((_,rej)=>setTimeout(()=>rej(new Error('timed out')),ms))]);
const dataUrlBytes=src=>Uint8Array.from(atob(src.slice(src.indexOf(',')+1)),c=>c.charCodeAt(0));
function bytesDataUrl(bytes,type){let s='';for(let i=0;i<bytes.length;i+=0x8000)s+=String.fromCharCode(...bytes.subarray(i,i+0x8000));return `data:${type||'application/octet-stream'};base64,${btoa(s)}`}
function allAttachments(){
 const notes=[...(state.notes.general||[]),...Object.values(state.notes.subjects||{}).flatMap(s=>s.notes||[])];
 return notes.flatMap(n=>n.attachments||[]);
}
// The file as it goes to the cloud, or null when it is too big (and not a picture that can be shrunk).
async function cloudCopy(blob,type){
 if(blob.size<=ATT_CLOUD_MAX)return {type,bytes:new Uint8Array(await withTimeout(blob.arrayBuffer(),15000))};
 if(!type.startsWith('image/'))return null;
 const small=await shrinkDataUrl(await readDataUrl(blob));
 return small.length*.75<=ATT_CLOUD_MAX?{type:small.slice(5,small.indexOf(';')),bytes:dataUrlBytes(small)}:null;
}
// Returns true when the attachment's entry changed (and the planner needs saving).
async function uploadAttachment(a,blob){
 const ref=attRef(a.id);if(!ref||!cloudLoaded||a.cloud||a.tooBig)return false;
 const copy=await cloudCopy(blob,a.type||'');
 if(!copy){a.tooBig=true;return true}
 await ref.set({owner:cloudUser.uid,kind:'attachment',name:a.name||'',type:copy.type,data:firebase.firestore.Blob.fromUint8Array(copy.bytes),createdAt:firebase.firestore.FieldValue.serverTimestamp()});
 a.cloud=true;return true;
}
// Puts up every attachment that has no cloud copy yet (older ones, or ones added while offline).
let syncingAttachments=false;
async function syncAttachments(){
 if(syncingAttachments||!cloudLoaded)return;syncingAttachments=true;let changed=false;
 try{
  for(const a of allAttachments().filter(a=>!a.cloud&&!a.tooBig)){
   try{const rec=await withTimeout(getFileBlob(a.id),5000);if(rec?.blob&&await uploadAttachment(a,rec.blob))changed=true}
   catch(err){console.warn('Attachment not synced yet:',a.name,err?.message)}
  }
 }finally{syncingAttachments=false}
 if(changed){save();if(state.view==='subjects'&&state.selectedNote)refreshAttachPanel('lesson',resolveNote('lesson'));if(currentGeneralNote)refreshAttachPanel('gn',currentGeneralNote)}
}
function deleteAttachmentCopies(id){deleteFileBlob(id);attRef(id)?.delete().catch(()=>{})}
// Opens an attachment from this device, or from the cloud when this device doesn't have it (or can't read it).
async function openAttachment(id){
 const a=allAttachments().find(x=>x.id===id);
 let rec=null;try{rec=await withTimeout(getFileBlob(id),3000)}catch{}
 if(rec?.blob){const url=URL.createObjectURL(rec.blob);window.open(url,'_blank');setTimeout(()=>URL.revokeObjectURL(url),60000);return}
 const ref=attRef(id);
 if(!ref)return toast(a?.tooBig?'This file is saved only on the device it was added from.':'File not found on this device.',5000);
 let snap;try{snap=await ref.get()}catch{return toast('Couldn’t reach the cloud — check your connection.',5000)}
 if(!snap.exists)return toast(a?.tooBig?'This file is saved only on the device it was added from.':'This file isn’t in the cloud yet — open it on the device it was added from.',5000);
 const d=snap.data(),bytes=d.data.toUint8Array(),name=d.name||a?.name||'file';
 putFileBlob(id,new Blob([bytes],{type:d.type}),name,d.type).catch(()=>{});
 // A data: link needs no file read, so it also works where the browser can't read stored files.
 const src=bytesDataUrl(bytes,d.type);
 if((d.type||'').startsWith('image/'))return openImageViewer(src,name);
 const link=document.createElement('a');link.href=src;link.download=name;document.body.append(link);link.click();link.remove();
}
// Gives a picture its id right away (so the note's text never has to hold it) and saves it in the background:
// on this device first, then shrunk if it wasn't already, then to the cloud. onSmall gets the shrunk version.
function adoptImage(src,alreadyShrunk=false,onSmall){
 const id=uid('');imgCache.set(id,src);
 putFileBlob(IMG_PREFIX+id,src,'','image').catch(()=>{});
 (alreadyShrunk?Promise.resolve(src):shrinkDataUrl(src)).then(small=>{
  if(small!==src){imgCache.set(id,small);putFileBlob(IMG_PREFIX+id,small,'','image').catch(()=>{});onSmall?.(small)}
  uploadImage(id,small);
 }).catch(()=>uploadImage(id,src));
 return id;
}
async function loadImageSrc(id,fromCloud=true){
 if(imgCache.has(id))return imgCache.get(id);
 // Big pictures sit in their own file inside the browser's storage, and some browsers never finish reading
 // those back; after 3 s, go to the cloud copy instead of leaving the picture blank.
 const STALLED={};let stalled=false;
 try{const rec=await Promise.race([getFileBlob(IMG_PREFIX+id),new Promise(r=>setTimeout(()=>r(STALLED),3000))]);stalled=rec===STALLED;if(rec?.blob){imgCache.set(id,rec.blob);return rec.blob}}catch{}
 // undefined: the copy on this device couldn't be read (it may still be there); null: there is no picture.
 const ref=fromCloud&&imgRef(id);if(!ref)return stalled?undefined:null;
 try{
  const snap=await ref.get(),src=snap.exists?snap.data().data:null;
  if(src){imgCache.set(id,src);putFileBlob(IMG_PREFIX+id,src,'','image').catch(()=>{})}
  return src;
 }catch{return null}
}
function hydrateImages(root){
 root?.querySelectorAll('img[data-img]:not([src])').forEach(async img=>{
  const src=await loadImageSrc(img.dataset.img);
  if(src)img.src=src;else{img.alt='Picture not available on this device yet';img.classList.add('img-missing')}
 });
}
// A note's text as stored: pictures keep only their id. A picture still held in the text itself (pasted as
// part of a larger block, or added before pictures had their own records) is given one here.
function editorBodyHtml(editor){
 editor.querySelectorAll('img[src^="data:"]:not([data-img]):not([data-ink-blank])').forEach(img=>{img.dataset.img=adoptImage(img.src,false,small=>{if(img.isConnected)img.src=small})});
 // Other ways pasted content can carry a whole file inside the text: responsive-image sources,
 // inline-style backgrounds and data: links. The picture itself (src) is kept above.
 editor.querySelectorAll('img[srcset]').forEach(i=>i.removeAttribute('srcset'));
 editor.querySelectorAll('source[srcset*="data:"]').forEach(x=>x.remove());
 editor.querySelectorAll('[style*="data:"]').forEach(x=>x.removeAttribute('style'));
 editor.querySelectorAll('a[href^="data:"]').forEach(a=>a.removeAttribute('href'));
 const c=editor.cloneNode(true);c.querySelectorAll('img[data-ink-blank]').forEach(i=>i.remove());c.querySelectorAll('img[data-img]').forEach(i=>i.removeAttribute('src'));return c.innerHTML;
}
// Moves embedded pictures and files out of everything saved in the planner — lesson and general notes, older
// note formats, event and task notes. Returns true if anything changed.
function moveInlineImages(){
 let changed=false;
 const embedded=/<img|<source|url\(\s*['"]?data:|href=["']?data:/i;
 const walk=o=>{
  if(!o||typeof o!=='object')return;
  for(const k of Object.keys(o)){
   const v=o[k];
   if(typeof v==='string'){
    if(!v.includes('data:')||!embedded.test(v))continue;
    const d=document.createElement('div');d.innerHTML=v;const out=editorBodyHtml(d);
    if(out!==v){o[k]=out;changed=true}
   }else walk(v);
  }
 };
 walk(state.notes);walk(state.tasks);walk(state.calendar);
 return changed;
}
// When the planner is still too big to sync: what is taking the room, biggest first.
function plannerSizeReport(){
 const kb=x=>Math.max(1,Math.round(JSON.stringify(x??'').length/1024));
 const items=[];
 Object.values(state.notes.subjects||{}).forEach(s=>{
  (s.notes||[]).forEach(n=>items.push({label:`Lesson “${n.title||'Untitled lesson'}” · ${s.name||'Subject'}`,kb:kb(n)}));
  if(s.body)items.push({label:`Older notebook page · ${s.name||'Subject'}`,kb:kb(s.body)});
 });
 (state.notes.general||[]).forEach(n=>items.push({label:`Note “${n.title||'Untitled'}”`,kb:kb(n)}));
 (state.notes.notes||[]).forEach(n=>items.push({label:`Older note “${n.title||'Untitled'}”`,kb:kb(n)}));
 items.push({label:'All tasks',kb:kb(state.tasks)},{label:'All calendar events',kb:kb(state.calendar)});
 return {total:kb({calendar:state.calendar,tasks:state.tasks,notes:state.notes,study:state.study,settings:state.settings}),items:items.sort((a,b)=>b.kb-a.kb).slice(0,5)};
}
function openSyncHelp(){
 if(!syncProblem)return;
 const ok='<button type="button" class="primary" data-close>OK</button>';
 if(syncProblem!=='too-big')return openModal('Not syncing to the cloud','<p class="sync-help">Everything is saved on this device, but the last upload didn’t go through — usually a connection problem. It tries again with your next edit.</p>',ok);
 const r=plannerSizeReport();
 openModal('Not syncing to the cloud',`<p class="sync-help">Everything is saved on this device, but your planner is about <b>${r.total} KB</b> and the cloud takes up to about 1,000 KB, so it can’t upload yet. Pictures are stored separately and don’t count toward this.</p><p class="sync-help">Taking up the most room:</p><ul class="size-list">${r.items.map(i=>`<li><span>${esc(i.label)}</span><b>${i.kb} KB</b></li>`).join('')}</ul><p class="sync-help muted">Shortening the biggest one — for example a long block pasted from a website — lets syncing start again on your next edit.</p>`,ok);
}
document.addEventListener('click',e=>{if(e.target.closest('#saveIndicator.warn'))openSyncHelp()});
document.addEventListener('keydown',e=>{if((e.key==='Enter'||e.key===' ')&&e.target.closest?.('#saveIndicator.warn')){e.preventDefault();openSyncHelp()}});
// Replace the whole planner with `data` (or a blank planner when data is empty).
function applyData(data){
  const theme=state.settings?.theme||readLocal(THEME_KEY)||'light';
  state.calendar={events:[],showTasks:true};
  state.tasks={tasks:[],meta:{subjects:[]}};
  state.notes={notes:[],subjects:{}};
  state.study={decks:[]};
  state.settings={theme,subjects:[],accent:''};
  state.selectedSubject=null;state.selectedNote=null;
  state.savedAt=data?.savedAt||0;
  if(data){
    if(data.calendar)state.calendar=data.calendar;
    if(data.tasks)state.tasks=data.tasks;
    if(data.notes)state.notes=data.notes;
    if(data.settings)state.settings=data.settings;
    if(data.study)state.study=data.study;
  }
  if(!Array.isArray(state.study?.decks))state.study={decks:[]};
  state.calendar.events??=[];state.tasks.tasks??=[];state.notes.subjects??={};
  if(!Array.isArray(state.settings.subjects))state.settings.subjects=[];
  if(!state.settings.subjects.length)state.settings.subjects=Array.from({length:8},(_,i)=>({id:'s'+(i+1),name:`Subject ${i+1}`}));
  syncSubjects();
}
function refreshUI(){
  applyTheme(state.settings.theme||'light');
  applyAccentColor(state.settings.accent);
  render();
}
// Data saved on this device before accounts had separate storage (only ever offered to the legacy owner).
function legacyLocalData(){
  const x=readLocal(KEY);
  if(x)return x;
  applyData(null);migrate();
  return {calendar:state.calendar,tasks:state.tasks,notes:state.notes,settings:state.settings};
}
async function loadCloudForUser(user){
  const seq=++authSeq;
  cloudUser=user; cloudLoaded=false;
  updateAuthUI(user);
  applyData(readLocal(localKey()));
  refreshUI();
  setSaveStatus('Loading cloud data…');
  try{
    const snap=await cloudRef().get();
    if(seq!==authSeq)return;
    const owner=isLegacyOwner(user);
    let needsWrite=false,keptLocal=false;
    if(snap.exists){
      const x=snap.data()||{};
      if(x.owner===user.uid||(!x.owner&&owner)){
        // Edits made on this device that never reached the cloud (the page was refreshed or closed
        // mid-upload, or the upload failed) are newer than the cloud copy: keep them and upload them.
        const local=readLocal(localKey());
        keptLocal=!!local&&hasUnsynced()&&(local.savedAt||0)>(x.savedAt||0);
        applyData(keptLocal?local:x);
        needsWrite=!x.owner||keptLocal;
        if(!keptLocal)markUnsynced(false);
      }else{
        // Old bug copied another account's planner into this one. Start this account fresh.
        applyData(null);
        needsWrite=true;
      }
    }else{
      if(owner)applyData(readLocal(localKey())||legacyLocalData());
      needsWrite=true;
    }
    cloudLoaded=true;
    // Pictures still inside notes' text are what pushes the planner over the cloud limit: move them out.
    if(moveInlineImages()){state.savedAt=Date.now();markUnsynced(true);needsWrite=true}
    writeLocal();
    const uploaded=needsWrite?await saveToCloud():true;
    flushPendingImages();syncAttachments();
    if(seq!==authSeq)return;
    if(owner)try{localStorage.removeItem(KEY)}catch{}
    // A failed upload has already set the amber "Not synced" status; leave it showing.
    if(uploaded)setSaveStatus(snap.exists&&!keptLocal?'Synced from cloud':'Saved to cloud');
    refreshUI();
  }catch(err){
    if(seq!==authSeq)return;
    console.error('Cloud load failed:',err);
    cloudLoaded=false;
    setSaveStatus('Saved on this device');
    toast('Firebase is connected, but Firestore access needs its security rules.');
    refreshUI();
  }
}
/* ---- Auth gate: the planner is only rendered for a signed-in user ---- */
const SESSION_HINT='jasync-session';
const VIEWS=['dashboard','calendar','tasks','subjects','notes','study','settings'];
let appOpen=false, leaving=false;
function openApp(){
  if(appOpen)return;
  appOpen=true;
  try{localStorage.setItem(SESSION_HINT,'1');isHex(state.settings.accent)?localStorage.setItem(ACCENT_KEY,state.settings.accent):localStorage.removeItem(ACCENT_KEY)}catch{}
  const v=location.hash.slice(1);
  setView(VIEWS.includes(v)?v:'dashboard');
  document.body.classList.remove('auth-pending');
}
// Hide and wipe the planner, then send the visitor to the public landing page.
// keepDestination remembers the page they tried to open so login can return them there.
function leaveApp(keepDestination,page='index.html'){
  if(leaving)return;
  leaving=true;appOpen=false;
  ++authSeq;
  cloudUser=null;cloudLoaded=false;
  clearTimeout(cloudSaveTimer);cloudSaveTimer=null;
  document.body.classList.add('auth-pending');
  applyData(null);
  $$('.view').forEach(v=>v.innerHTML='');
  $('#modalRoot').innerHTML='';
  try{localStorage.removeItem(SESSION_HINT)}catch{}
  const dest=VIEWS.includes(location.hash.slice(1))?'app.html'+location.hash:'app.html';
  location.replace(keepDestination?page+(page.includes('?')?'&':'?')+'next='+encodeURIComponent(dest):page);
}
// 30 days after signing in on this browser (see session.js): save anything pending, sign out,
// and send the user to the login page with a short explanation.
let expiring=false;
async function expireSession(user){
  if(expiring)return;
  expiring=true;
  if(cloudSaveTimer){clearTimeout(cloudSaveTimer);cloudSaveTimer=null;await saveToCloud();}
  await window.jasyncSession.endIfExpired(auth,user);
  leaveApp(true,'login.html?expired=1');
}
function updateAuthUI(user){
  const btn=$('#authButton'), name=$('#workspaceName'), email=$('#workspaceEmail'), avatar=$('#userAvatar');
  if(!btn)return;
  if(user){
    const display=user.displayName||user.email?.split('@')[0]||'My Workspace';
    name.textContent=display;
    email.textContent=user.email||'Signed in';
    avatar.textContent=(display.trim()[0]||'J').toUpperCase();
    btn.textContent='Sign out';
    btn.title='Sign out';
    btn.setAttribute('aria-label','Sign out');
  }else{
    name.textContent='My Workspace';
    email.textContent='Sign in to sync';
    avatar.textContent='J';
    btn.textContent='Sign in';
    btn.title='Sign in';
    btn.setAttribute('aria-label','Sign in');
  }
}
async function handleAuthClick(){
  if(!auth){toast('Firebase could not be initialized.');return;}
  if(auth.currentUser){
    try{
      if(cloudSaveTimer){clearTimeout(cloudSaveTimer);cloudSaveTimer=null;await saveToCloud();}
      const uid=auth.currentUser.uid;
      await auth.signOut();
      window.jasyncSession?.clear(uid);
      leaveApp(false);
    }catch(err){console.error(err);toast('Could not sign out.');}
    return;
  }
  location.href='login.html';
}
function setupFirebaseAuth(){
  updateAuthUI(auth?.currentUser||null);
  $('#authButton')?.addEventListener('click',handleAuthClick);
  if(!auth){leaveApp(true);return;}
  setSaveStatus('Loading…');
  auth.onAuthStateChanged(user=>{
    if(!user){if(expiring)return;return leaveApp(true);}
    // Check the 30-day limit before loading or showing anything.
    if(window.jasyncSession?.isExpired(user))return expireSession(user);
    if(user.uid!==cloudUser?.uid){loadCloudForUser(user);openApp();}
  });
  // A tab left open can cross the 30-day mark; check again whenever the user comes back to it.
  document.addEventListener('visibilitychange',()=>{const u=auth.currentUser;if(!document.hidden&&u&&window.jasyncSession?.isExpired(u))expireSession(u)});
  // Back/Forward can restore this page from the browser's page cache; re-check who is signed in.
  addEventListener('pageshow',e=>{if(e.persisted&&!auth.currentUser){leaving=false;leaveApp(false);}});
}
function migrate(){let old={}; try{for(const [k,v] of Object.entries(OLD)){const x=JSON.parse(localStorage.getItem(v)||'null'); if(x)old[k]=x}}catch{}; if(old.calendar)state.calendar=old.calendar; if(old.tasks){state.tasks=old.tasks;state.settings.subjects=(old.tasks.meta?.subjects||[]).map(x=>({id:x.id,name:x.name||''}))}; if(old.notes){state.notes={notes:old.notes.notes||[],subjects:{}}; (old.notes.folders||[]).forEach(f=>{state.notes.subjects[f.id]={id:f.id,name:f.name,body:''}})}; if(!state.settings.subjects?.length){state.settings.subjects=Array.from({length:8},(_,i)=>({id:'s'+(i+1),name:`Subject ${i+1}`}))}}
// Startup shows a blank planner, then loads the signed-in account's own data (or the guest planner when signed out).
// School terms (a year + semester, both named by the user). Each subject notebook belongs to one term, so a new
// school year gets fresh notebooks while older terms and their lessons stay on the shelf.
// The "current" term decides which subjects Tasks, Calendar, Flashcards, Settings and the Dashboard offer.
function ensureTerms(){
 const st=state.settings;
 if(!Array.isArray(st.terms))st.terms=[];
 if(!st.terms.length)st.terms.push({id:'t1',year:'This school year',sem:'Current semester',sticker:'🌷',created:Date.now()});
 const ids=new Set(st.terms.map(t=>t.id));
 if(!ids.has(st.activeTerm))st.activeTerm=st.terms[st.terms.length-1].id;
 (st.subjects||[]).forEach(s=>{if(!ids.has(s.term))s.term=st.activeTerm});
}
const termById=id=>(state.settings.terms||[]).find(t=>t.id===id);
const activeTerm=()=>termById(state.settings.activeTerm)||state.settings.terms?.[0];
const termLabel=t=>t?(t.year||'School year')+(t.sem?' · '+t.sem:''):'';
const termSubjects=id=>state.settings.subjects.filter(s=>s.term===id);
// The current term's subjects; keep (optional) is a subject id already chosen elsewhere (an older task or event), kept in the list.
function termSubjectsKeep(id,keep){const list=termSubjects(id);const k=keep&&!list.some(s=>s.id===keep)&&state.settings.subjects.find(s=>s.id===keep);return k?[...list,k]:list}
function currentSubjects(keep){const list=termSubjects(state.settings.activeTerm);const k=keep&&!list.some(s=>s.id===keep)&&state.settings.subjects.find(s=>s.id===keep);return k?[...list,k]:list}
// A task belongs to its subject's term; a task without a (still existing) subject counts as the current term's.
const taskTerm=t=>state.settings.subjects.find(s=>s.id===t.subject)?.term||state.settings.activeTerm;
// The term the Tasks page shows: the one picked there, or the current term.
const tasksTermId=()=>{const v=$('#view-tasks')?.dataset.term;return termById(v)?v:state.settings.activeTerm};
// Calendars: separate calendars for school, work or anything else (a working student can keep both).
// Every event belongs to one; each calendar can be shown or hidden. kind 'school' offers subjects in the event form.
const CAL_KINDS=[['school','🎒','School'],['work','💼','Work'],['personal','🌿','Personal']];
const CAL_COLORS=['#367e83','#5d7cc5','#c77b30','#9a609b','#3b9270','#c45b64','#71829b','#aa8b32'];
function ensureCalendars(){
 const c=state.calendar;
 if(!Array.isArray(c.calendars)||!c.calendars.length)c.calendars=[{id:'cal-school',name:'School',emoji:'🎒',color:'#367e83',kind:'school'}];
 const ids=new Set(c.calendars.map(x=>x.id));
 (c.events||[]).forEach(e=>{if(!ids.has(e.calendar))e.calendar=c.calendars[0].id});
}
const calById=id=>(state.calendar.calendars||[]).find(c=>c.id===id);
const eventCal=e=>calById(e.calendar)||state.calendar.calendars?.[0];
const calVisible=e=>!eventCal(e)?.hidden;
// The calendar a new event starts in: the last one used, if it is still there and shown.
function defaultCal(){const c=state.calendar,last=calById(c.lastCal);return last&&!last.hidden?last:(c.calendars.find(x=>!x.hidden)||c.calendars[0])}
function syncSubjects(){ensureTerms();ensureCalendars();state.tasks.meta=state.tasks.meta||{};state.tasks.meta.subjects=state.settings.subjects.map(s=>({id:s.id,name:s.name}));state.notes.subjects=state.notes.subjects||{};state.settings.subjects.forEach(s=>{if(!state.notes.subjects[s.id])state.notes.subjects[s.id]={id:s.id,name:s.name,body:'',notes:[]};state.notes.subjects[s.id].name=s.name});}
function toast(t,ms=1800){const e=$('#toast');e.textContent=t;e.classList.add('show');clearTimeout(toast.t);toast.t=setTimeout(()=>e.classList.remove('show'),ms)}
function openModal(title,body,actions=''){const root=$('#modalRoot');root.innerHTML=`<div class="modal-backdrop" id="backdrop"><div class="modal"><div class="modal-head"><h2>${title}</h2><button class="icon-btn" data-close>×</button></div><div class="modal-body">${body}</div>${actions?`<div class="modal-foot">${actions}</div>`:''}</div></div>`;$('#backdrop').addEventListener('click',e=>{if(e.target.id==='backdrop'||e.target.closest('[data-close]'))root.innerHTML=''})}
function setView(v){state.view=v; $$('.nav-item[data-view]').forEach(b=>b.classList.toggle('active',b.dataset.view===v)); $$('.view').forEach(x=>x.classList.toggle('active',x.id==='view-'+v));const meta={dashboard:['Overview','Dashboard'],calendar:['Plan','Calendar'],tasks:['Stay on top','Tasks'],subjects:['Study space','My Subjects'],notes:['Write & remember','Notes'],study:['Practice','Flashcards & Quiz'],settings:['Personalize','Settings']}[v];$('#eyebrow').textContent=meta[0];$('#pageTitle').textContent=meta[1]; if(innerWidth<761)closeMobile(); render();}
function render(){renderBadge();({dashboard:renderDashboard,calendar:renderCalendar,tasks:renderTasks,subjects:renderSubjects,notes:renderNotes,study:renderStudy,settings:renderSettings}[state.view])()}
function renderBadge(){const n=state.tasks.tasks.filter(t=>t.status!=='Done'&&t.due&&t.due<today()).length;const b=$('#overdueBadge');[b,$('#overdueBadgeTab')].forEach(x=>{if(x){x.hidden=!n;x.textContent=n}})}
function taskSubject(id){return state.settings.subjects.find(s=>s.id===id)?.name||'No subject'}
function taskDays(t){if(t.status==='Done')return['Completed','success'];if(!t.due)return['No due date',''];let d=Math.round((parse(t.due)-parse(today()))/86400000);if(d<0)return[`Overdue ${-d}d`,'danger'];if(d===0){if(t.time){const due=new Date(t.due+'T'+t.time);if(due<new Date())return['Past deadline','danger'];return[`Due today · ${fmtTime(t.time)}`,'warn']}return['Due today','warn']}if(d<=3)return[`Due in ${d}d`,'warn'];return[`Due in ${d}d`,'']}
// Dashboard › calendars. Each calendar chooses (in its ✎ window) how it shows here: with the others in
// "Next on your calendar", as its own card, or not at all. The Calendar page's show/hide is separate.
const DASH_MODES=[['together','With the others'],['own','Own card'],['off',"Don't show"]];
const calDash=c=>c?.dash==='own'||c?.dash==='off'?c.dash:'together';
function dashEventRow(e,tag){return `<div class="list-row"><i class="dot" style="background:${esc(e.color||'var(--accent)')}"></i><div class="row-main"><b>${esc((tag?calTag(e):'')+e.title)}</b><span>${fmtDate(e.date)}${e.start&&e.end?' · '+fmtTime(e.start)+' – '+fmtTime(e.end):e.start?' · '+fmtTime(e.start):e.end?' · until '+fmtTime(e.end):''}</span></div></div>`}
function dashboardCalendarCards(){
 const c=state.calendar,upcoming=c.events.filter(e=>e.date>=today()).sort((a,b)=>(a.date+(a.start||'')).localeCompare(b.date+(b.start||'')));
 const card=(title,rows,empty,cal)=>`<div class="card${cal?' dash-cal-card':''}"${cal?` style="--cal:${esc(cal.color)}"`:''}><div class="card-head"><h2>${title}</h2><button class="ghost" data-go="calendar">Open calendar</button></div><div class="card-body"><div class="mini-list">${rows||`<div class="empty">${empty}</div>`}</div></div></div>`;
 const own=c.calendars.filter(x=>calDash(x)==='own').map(x=>card(`<span aria-hidden="true">${x.emoji}</span> ${esc(x.name)}`,upcoming.filter(e=>eventCal(e)===x).slice(0,5).map(e=>dashEventRow(e,false)).join(''),`Nothing coming up in ${esc(x.name)}.`,x));
 const together=c.calendars.filter(x=>calDash(x)==='together');
 let main;
 if(together.length)main=card('Next on your calendar',upcoming.filter(e=>calDash(eventCal(e))==='together').slice(0,5).map(e=>dashEventRow(e,true)).join(''),'No events yet. Add your first class or study plan.');
 else if(own.length)main=own.shift();
 else main=card('Next on your calendar','','Your calendars are set not to show here. Choose one in Calendar › ✎ › On the Dashboard.');
 return {main,more:own.length?`<div class="grid dash-cal-grid">${own.join('')}</div>`:''};
}
function renderDashboard(){const root=$('#view-dashboard'), now=new Date(), open=state.tasks.tasks.filter(t=>t.status!=='Done'), due=open.filter(t=>t.due).sort((a,b)=>(a.due+(a.time||'24:00')).localeCompare(b.due+(b.time||'24:00'))), dashCals=dashboardCalendarCards(), done=state.tasks.tasks.filter(t=>t.status==='Done').length;root.innerHTML=`<div class="hero"><div><div class="eyebrow">${fmtLong(today(),true)}</div><h2>Your acads. All synced. ✨</h2><p>Your school life in one calm place — schedules, deadlines, subjects and lesson notes.</p></div><div class="hero-date">${now.toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit'})}</div></div><div class="grid stats-grid section-gap"><div class="stat"><span class="label">Open tasks</span><div class="num">${open.length}</div><div class="sub">${done} completed overall</div></div><div class="stat"><span class="label">Due this week</span><div class="num">${due.filter(t=>(parse(t.due)-parse(today()))/86400000<=7).length}</div><div class="sub">Keep the next 7 days visible</div></div><div class="stat"><span class="label">Subjects</span><div class="num">${currentSubjects().filter(s=>s.name.trim()).length}</div><div class="sub">${esc(termLabel(activeTerm()))}</div></div><div class="stat"><span class="label">Upcoming events</span><div class="num">${state.calendar.events.filter(e=>e.date>=today()).length}</div><div class="sub">Classes, exams and plans</div></div></div><div class="dash-cols"><div class="dash-main"><div class="card"><div class="card-head"><h2>Upcoming deadlines</h2><button class="ghost" data-go="tasks">View tasks</button></div><div class="card-body"><div class="mini-list">${due.slice(0,6).map(t=>{const [x,c]=taskDays(t);return `<div class="list-row is-link" data-go-task="${t.id}" role="button" tabindex="0" title="Open in Task tracker" aria-label="Open ${esc(t.task||'Untitled task')} in Task tracker"><i class="dot"></i><div class="row-main"><b>${esc(t.task||'Untitled task')}</b><span><em class="dl-subject" style="--sc:${subjectColor(t.subject)}">${esc(taskSubject(t.subject))}</em> · ${fmtDate(t.due)}${t.time?' · '+fmtTime(t.time):''}</span></div><span class="pill ${c}">${x}</span></div>`}).join('')||'<div class="empty">No upcoming deadlines. Enjoy the breathing room! 🌿</div>'}</div></div></div><div class="card"><div class="card-head"><div class="dash-shelf-title"><h2>Your subjects</h2><small>${esc(termLabel(activeTerm()))}</small></div><button class="ghost" data-go="subjects">Manage subjects</button></div><div class="card-body"><div class="nb-shelf dash-shelf">${currentSubjects().map(s=>notebookCoverCard(s,state.settings.subjects.indexOf(s),subjectInfo(s))).join('')||'<div class="empty">No notebooks yet. Add some in My Subjects.</div>'}</div></div></div></div><div class="dash-side">${dashCals.main}${dashCals.more}</div></div>`}
// info (optional, from subjectInfo) swaps the generic line for the lesson count and last edit (My Subjects overview).
// Each subject's professor (optional): a small line under the subject name, set in the notebook or Settings.
const profLineHtml=s=>s.prof?`<div class="subject-prof" title="Professor">👤 ${esc(s.prof)}</div>`:'';
document.addEventListener('input',e=>{if(e.target.id!=='nbProf')return;const s=state.settings.subjects.find(x=>x.id===e.target.dataset.profFor);if(s){s.prof=e.target.value.trim();save()}});
// Subject icons: the emoji picked in My Subjects › Edit term, or one guessed from the subject's name until then.
// Icon picker, laid out like a phone emoji keyboard: category tabs on top, one category's icons below.
const EMOJI_SETS=[
 {id:'school',tab:'📚',name:'School',list:['📘','📗','📙','📕','📓','📔','📒','📚','📖','✏️','✒️','🖊️','🖍️','📝','📎','📌','📏','📐','🎒','🏫','🎓','🗂️','📋','🗒️','🔖','🗓️','⏰','💡']},
 {id:'science',tab:'🔬',name:'Science & Health',list:['🧬','🧪','🔬','🔭','⚗️','⚛️','🧫','🦠','🌱','🌿','🍃','🌍','🌋','☄️','🪐','🧲','💊','🩺','🫀','🧠','🦴','🩻','🩹','🐾','🐞','🌡️','💉','🧯']},
 {id:'math',tab:'📊',name:'Math & Business',list:['➗','➕','✖️','➖','🧮','📊','📈','📉','💹','💰','💵','🪙','🏦','🧾','💼','🏢','📦','🛒','🗃️','📇','🧷','⚖️','🏷️','📑']},
 {id:'tech',tab:'💻',name:'Tech',list:['💻','🖥️','⌨️','🖱️','📱','🌐','🤖','⚙️','🔧','🛠️','🔌','💾','🗄️','📡','🛰️','🔐','🕹️','🏗️','🔋','🧑‍💻','📶','🖨️','🧰','🚀']},
 {id:'social',tab:'🗣️',name:'Languages & Society',list:['🗣️','✍️','📜','🏛️','⚖️','🌏','🗺️','🧭','📰','📣','🤝','👥','🏯','🗽','🕰️','📮','💬','🔤','🈴','🙏','🧑‍🏫','👩‍⚖️','🏘️','🚸']},
 {id:'arts',tab:'🎨',name:'Arts & Music',list:['🎨','🖌️','🎭','🎬','🎤','🎧','🎵','🎶','🎹','🎸','🥁','🎻','🎺','📷','📸','🎞️','🧵','🪡','✂️','🖼️','🩰','💃','🎙️','📽️']},
 {id:'sports',tab:'⚽',name:'Sports & Wellness',list:['⚽','🏀','🏐','🏈','⚾','🎾','🏸','🏓','🏊','🏃','🚴','🧘','🏋️','🥋','🏆','🥇','🥗','🍎','🥤','❤️','😴','🌞','🚶','⛹️']},
 {id:'faces',tab:'😊',name:'Faces',list:['😀','😃','😄','😁','😆','😅','😂','🤣','😊','😇','🙂','😉','😍','🥰','😘','😋','😛','😜','🤪','😎','🤓','🧐','🥳','🤩','😏','😌','😴','🤔','🤗','🤭','🫡','😮','😲','😳','🥺','😢','😭','😤','😡','🤯','😱','😬','🙄','😐','😶','🫠','😵','🤒','🥱','🤠','😺','😸','👻','🤖','👽','💀']},
 {id:'life',tab:'🏠',name:'Work & Life',list:['🎒','💼','🏢','☕','🧾','🛒','🏠','🌿','❤️','🎉','🙏','✈️','🚗','🚌','🏥','🍽️','🍳','🛍️','👨‍👩‍👧','🐶','💪','🎮','📅','⏰','🎂','💤','🧹','💸','⛪','🏖️']},
 {id:'fun',tab:'⭐',name:'Fun & Cute',list:['🧸','🐣','☁️','🍑','⭐','🌟','✨','🌈','☀️','🌙','🔥','💎','🎯','🧩','🎲','🍀','🌸','🌷','🌻','🦋','🐱','🐶','🐰','🐻','☕','🍰','🎀','🍓']}
];
const emojiSetOf=icon=>Math.max(0,EMOJI_SETS.findIndex(c=>c.list.includes(icon)));
const emojiGridHtml=ci=>EMOJI_SETS[ci].list.map(x=>`<button type="button" data-pick-icon="${x}" aria-label="${x}">${x}</button>`).join('');
function emojiPopHtml(icon,auto=true,label='Subject icons'){const ci=emojiSetOf(icon);return `<span class="emoji-pop emoji-kb" role="group" aria-label="${label}" hidden><span class="ekb-tabs" role="tablist" aria-label="Icon categories">${EMOJI_SETS.map((c,i)=>`<button type="button" class="ekb-tab ${i===ci?'active':''}" data-ekb-tab="${i}" role="tab" aria-selected="${i===ci}" title="${c.name}" aria-label="${c.name}">${c.tab}</button>`).join('')}</span><span class="ekb-title">${EMOJI_SETS[ci].name}</span><span class="ekb-grid">${emojiGridHtml(ci)}</span>${auto?'<button type="button" class="emoji-auto" data-pick-icon="" title="Pick automatically from the subject name">✨ Auto · from the name</button>':''}</span>`}
// Checked in order, so the more specific names (Physical Education, Political Science) come first.
const SUBJECT_EMOJI_GUESS=[[/\bpe\b|physical ed|sport|pathfit/,'⚽'],[/histor|social|politic|civic|rizal/,'🏛️'],[/psych/,'🧠'],[/bio|anatom|zoo|botan|genetic/,'🧬'],[/chem/,'🧪'],[/physic/,'⚛️'],[/nurs|medic|health/,'🩺'],[/calc|geomet|trigo|algebra|math|statist/,'📐'],[/account|financ|econ|business|market/,'📊'],[/web|program|comput|software|coding|\bit\b|data/,'💻'],[/system|network|architect|integrat|infrastructure|cyber|security/,'🖥️'],[/multimedia|video|film|animation|photo/,'🎬'],[/research|thesis|capstone/,'🔎'],[/engineer|mechan|drafting/,'⚙️'],[/geograph|earth|environment/,'🌏'],[/scien|\blab/,'🔬'],[/liter|english|reading|novel|poet/,'📖'],[/writ|compos/,'✍️'],[/filipino|spanish|french|japanese|korean|language|speech|\boral/,'🗣️'],[/\blaw|ethic|philosoph/,'⚖️'],[/\bart|design|draw/,'🎨'],[/music/,'🎵'],[/theat|drama/,'🎭']];
function subjectIcon(s){if(s?.icon)return s.icon;const n=(s?.name||'').toLowerCase();return (SUBJECT_EMOJI_GUESS.find(([re])=>re.test(n))||[])[1]||'📘'}
// Icon picker (My Subjects › Edit term): opens and closes the emoji pop beside each notebook name.
function closeEmojiPops(){$$('.emoji-pop:not([hidden])').forEach(p=>{p.hidden=true;p.previousElementSibling.setAttribute('aria-expanded','false')})}
document.addEventListener('click',e=>{
 const pick=e.target.closest('[data-pick-icon]');
 if(pick){const btn=pick.closest('.emoji-pick').querySelector('.emoji-btn'),name=$(`[data-subedit="${btn.dataset.iconedit}"]`)?.value;btn.dataset.icon=pick.dataset.pickIcon;btn.textContent=pick.dataset.pickIcon||subjectIcon({name});closeEmojiPops();btn.focus();return}
 const btn=e.target.closest('.emoji-btn');
 if(btn){const pop=btn.nextElementSibling,open=pop.hidden;closeEmojiPops();pop.hidden=!open;btn.setAttribute('aria-expanded',String(open));if(open)(pop.querySelector('.ekb-tab.active')||pop.querySelector('button'))?.focus();return}
 if(!e.target.closest('.emoji-pop'))closeEmojiPops();
});
document.addEventListener('keydown',e=>{if(e.key!=='Escape')return;const pop=e.target.closest?.('.emoji-pick')?.querySelector('.emoji-pop:not([hidden])');if(pop){e.stopPropagation();closeEmojiPops();pop.previousElementSibling.focus()}},true);
// My Subjects: each notebook drawn as a book cover (five cover designs, coloured by the subject), name and details below.
// Phones: the 🎨 buttons only show while "Edit covers" is on.
let editingCovers=false;
const COVER_STYLES=['band','marble','elastic','dots','split'];
// Designs the user can choose (the first five are also the defaults, in turn). Names are shown in the picker.
const COVER_DESIGNS=[['band','Stripes'],['marble','Composition'],['elastic','Elastic band'],['dots','Dotted'],['split','Two-tone'],['grid','Grid paper'],['pinstripe','Pinstripe'],['plain','Plain'],['hearts','Hearts'],['stars','Stars']];
const isCover=v=>COVER_DESIGNS.some(([k])=>k===v);
// A notebook's cover: its chosen design and colour, or the default for its place on the shelf.
function coverOf(s,i){return {style:isCover(s?.cover)?s.cover:COVER_STYLES[i%COVER_STYLES.length],color:isHex(s?.coverColor)?s.coverColor:SUBJECT_COLORS[i%8]}}
function notebookCoverCard(s,i,info){const name=s.name||'Unnamed subject',{style,color}=coverOf(s,i);return `<div class="nb-cover-card" data-subject="${s.id}" role="button" tabindex="0" aria-label="Open ${esc(name)} notebook" style="--subject-color:${color}"><div class="nb-cover cover-${style}" aria-hidden="true"><span class="nb-cover-label"><span class="nb-cover-icon">${subjectIcon(s)}</span><b>${esc(name)}</b></span></div><button type="button" class="nb-cover-change" data-change-cover="${s.id}" aria-label="Change cover of ${esc(name)}" title="Change cover">🎨</button><button type="button" class="nb-cover-delete" data-delete-notebook="${s.id}" aria-label="Delete ${esc(name)} notebook" title="Delete notebook">🗑</button><div class="nb-cover-meta"><h3>${esc(name)}</h3>${info.termTag?`<span class="term-tag">${esc(info.termTag)}</span>`:''}<small>${info.lessons?`${info.lessons} lesson${info.lessons===1?'':'s'} · ${esc(fmtStamp(info.edited))}`:'No lessons yet'}</small>${s.prof?`<small class="nb-cover-prof">👤 ${esc(s.prof)}</small>`:''}${info.openTasks?`<span class="nb-cover-tasks">${info.openTasks} open task${info.openTasks===1?'':'s'}</span>`:''}</div></div>`}
// Change one notebook's cover from the shelf: pick a design and colour, see it on a big preview, save.
function coverModal(id){const s=state.settings.subjects.find(x=>x.id===id);if(!s)return;const idx=state.settings.subjects.indexOf(s);
 let cover=isCover(s.cover)?s.cover:'',color=isHex(s.coverColor)?s.coverColor:'';
 const cur=()=>coverOf({cover,coverColor:color},idx);
 const body=()=>{const c=cur();return `<div class="cover-modal"><div class="cover-modal-preview"><div class="nb-cover cover-${c.style}" style="--c:${c.color}" aria-hidden="true"><span class="nb-cover-label"><span class="nb-cover-icon">${subjectIcon(s)}</span><b>${esc(s.name||'Unnamed subject')}</b></span></div></div><div class="cover-modal-choices"><span class="cover-pop-title">Cover design</span><span class="cover-designs">${COVER_DESIGNS.map(([k,n])=>`<button type="button" class="cover-design cover-${k} ${k===c.style?'active':''}" data-cover-design="${k}" style="--c:${c.color}" aria-pressed="${k===c.style}" title="${n}" aria-label="${n} cover"></button>`).join('')}</span><span class="cover-pop-title">Cover color</span><span class="cover-colors">${SUBJECT_COLORS.map(x=>`<button type="button" class="cover-color ${x===c.color?'active':''}" data-cover-color="${x}" style="background:${x}" aria-pressed="${x===c.color}" aria-label="Cover color ${x}"></button>`).join('')}<label class="cover-color cover-custom" title="Any color"><input type="color" data-cover-custom value="${c.color}" aria-label="Custom cover color"></label></span><small class="cover-modal-note">Only the cover changes. The subject's color in Tasks and Calendar stays the same.</small></div></div>`};
 openModal('🎨 Change cover',body(),'<button type="button" class="ghost" id="coverDefault" style="margin-right:auto">Use default</button><button type="button" class="ghost" data-close>Cancel</button><button type="button" class="primary" id="saveCover">Save cover</button>');
 const modal=$('#modalRoot .modal');modal.classList.add('cover-modal-wrap');
 const redraw=()=>{$('.modal-body',modal).innerHTML=body()};
 modal.addEventListener('click',e=>{const d=e.target.closest('[data-cover-design]'),k=e.target.closest('[data-cover-color]');if(d){cover=d.dataset.coverDesign;redraw();$(`[data-cover-design="${cover}"]`,modal)?.focus()}else if(k){color=k.dataset.coverColor;redraw();$(`[data-cover-color="${color}"]`,modal)?.focus()}});
 modal.addEventListener('input',e=>{if(!e.target.matches('[data-cover-custom]'))return;color=e.target.value;const c=cur();$('.cover-modal-preview .nb-cover',modal).style.setProperty('--c',c.color);$$('.cover-design',modal).forEach(b=>b.style.setProperty('--c',c.color));$$('.cover-color.active',modal).forEach(b=>b.classList.remove('active'))});
 $('#coverDefault').onclick=()=>{cover='';color='';redraw()};
 $('#saveCover').onclick=()=>{if(cover)s.cover=cover;else delete s.cover;if(color)s.coverColor=color;else delete s.coverColor;save();$('#modalRoot').innerHTML='';render();toast('Cover updated 🎨')};
}
const fmtStamp=ms=>{if(!ms)return '';const d=new Date(ms);return d.toLocaleDateString(undefined,{day:'2-digit',month:'2-digit',year:'2-digit'})+', '+d.toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit'})};
function eventOccursOn(e, key){
 const r=e.repeat||'none';
 if(!e.date || key<e.date) return false;
 if(r==='none') return key===e.date;
 const a=parse(e.date), b=parse(key), diff=Math.round((b-a)/86400000);
 if(diff<0) return false;
 if(r==='daily') return true;
 if(r==='weekly') return diff%7===0;
 if(r==='biweekly') return diff%14===0;
 if(r==='monthly') return a.getDate()===b.getDate();
 if(r==='yearly') return a.getMonth()===b.getMonth() && a.getDate()===b.getDate();
 return false;
}
function calendarItems(key){
 const out=[];
 state.calendar.events.forEach(e=>{if(calVisible(e)&&eventOccursOn(e,key))out.push({kind:'event',e})});
 if(state.calendar.showTasks!==false){
   state.tasks.tasks.forEach(t=>{if(t.due===key&&t.status!=='Done')out.push({kind:'task',t})});
 }
 return out;
}
const calTag=e=>state.calendar.calendars?.length>1?(eventCal(e)?.emoji||'')+' ':'';
function eventLabel(e){return `${calTag(e)}${e.start?fmtTime(e.start)+' ':''}${e.repeat&&e.repeat!=='none'?'↻ ':''}${e.title}`}
// Same text as eventLabel, as HTML for the month/week chip: the time and repeat mark sit in their own span so narrow (phone) cells can hide them and show the title.
function eventChipHtml(e){const when=`${e.start?fmtTime(e.start)+' ':''}${e.repeat&&e.repeat!=='none'?'↻ ':''}`;return `${esc(calTag(e))}${when?`<span class="event-when">${esc(when)}</span>`:''}${esc(e.title)}`}
// Phones show fewer events per month cell, so re-render the calendar when crossing that width.
const CAL_PHONE=matchMedia('(max-width:760px)');
CAL_PHONE.addEventListener('change',()=>{if(state.view==='calendar')renderCalendar()});
function renderCalendar(){
 const root=$('#view-calendar'), mode=state.calMode||'month';
 const cursor=new Date(state.calCursor); cursor.setHours(0,0,0,0);
 let start, count=0, title='';
 if(mode==='week'){
   start=new Date(cursor); start.setDate(start.getDate()-start.getDay()); count=7;
   const end=new Date(start); end.setDate(end.getDate()+6);
   title=`${start.toLocaleDateString(undefined,{month:'short',day:'numeric'})} – ${end.toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'})}`;
 }else if(mode==='agenda'){
   start=new Date(cursor); count=30; title='Next 30 days';
 }else{
   const first=new Date(cursor.getFullYear(),cursor.getMonth(),1);
   start=new Date(first); start.setDate(1-first.getDay());
   const last=new Date(cursor.getFullYear(),cursor.getMonth()+1,0);
   count=Math.ceil((first.getDay()+last.getDate())/7)*7;
   title=first.toLocaleDateString(undefined,{month:'long',year:'numeric'});
 }
 const q=(root.dataset.q||'').toLowerCase().trim();
 const matches=it=>!q||((it.kind==='task'?`${it.t.task} ${taskSubject(it.t.subject)} ${it.t.notes||''}`:`${it.e.title} ${it.e.notes||''}`).toLowerCase().includes(q));
 const modes=['month','week','agenda'];
 let body='';
 if(mode==='agenda'){
   let rows='';
   for(let i=0;i<count;i++){
     const d=new Date(start); d.setDate(start.getDate()+i); const k=iso(d);
     const items=calendarItems(k).filter(matches); if(!items.length) continue;
     rows+=`<div class="agenda-day"><div class="agenda-date ${k===today()?'today':''}">${d.toLocaleDateString(undefined,{weekday:'short',month:'short',day:'numeric',year:'numeric'})}</div>${items.map(it=>it.kind==='task'?`<div class="list-row calendar-item" data-calendar-task="${it.t.id}"><i class="dot" style="background:transparent;border:2px dashed var(--muted)"></i><div class="row-main"><b>📌 ${esc(it.t.task||'Untitled task')}</b><span>Task deadline${it.t.time?' · '+esc(fmtTime(it.t.time)):''}</span></div></div>`:`<div class="list-row calendar-item" data-event="${it.e.id}" data-event-date="${k}"><i class="dot" style="background:${esc(it.e.color||'var(--accent)')}"></i><div class="row-main"><b>${esc(calTag(it.e)+it.e.title)}</b><span>${state.calendar.calendars.length>1?esc(eventCal(it.e)?.name||'')+' · ':''}${it.e.start?esc(fmtTime(it.e.start))+(it.e.end?' – '+esc(fmtTime(it.e.end)):''):'All day'}${it.e.subject?' · '+esc(taskSubject(it.e.subject)):''}${it.e.repeat&&it.e.repeat!=='none'?' · repeats':''}${it.e.notes?' · '+esc(it.e.notes):''}</span></div><button class="ghost" data-event="${it.e.id}">Edit</button></div>`).join('')}</div>`;
   }
   body=`<div class="agenda">${rows||'<div class="empty">Nothing scheduled in this range.</div>'}</div>`;
 }else{
   const cells=[], max=mode==='week'?8:(CAL_PHONE.matches?2:4);
   for(let i=0;i<count;i++){
     const d=new Date(start); d.setDate(start.getDate()+i); const k=iso(d), items=calendarItems(k).filter(matches), muted=mode==='month'&&d.getMonth()!==cursor.getMonth();
     cells.push(`<div class="day ${muted?'muted':''} ${k===today()?'today':''}" data-day="${k}" tabindex="0" role="button"><div class="day-num"><small class="day-dow">${d.toLocaleDateString(undefined,{weekday:'short'})}</small>${d.getDate()}</div>${items.slice(0,max).map(it=>it.kind==='task'?`<button class="event task-event" data-calendar-task="${it.t.id}">📌 ${esc(it.t.task||'Untitled')}</button>`:`<button class="event" data-event="${it.e.id}" data-event-date="${k}" style="background:${it.e.color?tintColor(it.e.color,.22):'var(--accent-soft)'};border-left-color:${esc(it.e.color||'var(--accent)')}" title="${esc(eventLabel(it.e))}${it.e.subject?' • '+esc(taskSubject(it.e.subject)):''}">${eventChipHtml(it.e)}</button>`).join('')}${items.length>max?`<span class="pill">+${items.length-max} more</span>`:''}</div>`);
   }
   body=`<div class="calendar-wrap is-${mode}"><div class="calendar-head">${['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map(x=>`<div class="dow">${x}</div>`).join('')}</div><div class="calendar-grid ${mode==='week'?'week-grid':''}">${cells.join('')}</div></div>`;
 }
 root.innerHTML=`<div class="toolbar calendar-toolbar"><div class="seg">${modes.map(x=>`<button class="${mode===x?'active':''}" data-cal="${x}">${x[0].toUpperCase()+x.slice(1)}</button>`).join('')}</div><button class="ghost" data-calstep="-1">‹</button><button class="ghost" data-caltoday>Today</button><button class="ghost" data-calstep="1">›</button><div class="calendar-title"><b>${esc(title)}</b></div><input class="input calendar-search" id="calendarSearch" value="${esc(q)}" placeholder="Search events…"><button class="ghost" data-export-cal title="Add your schedule to Google, Apple or Outlook calendar">⇩ Export</button><button class="primary" data-add-event>+ Add event</button></div>${calendarsBarHtml()}<div class="card calendar-card">${body}</div>`;
}
// Calendar page › "My calendars": tap a calendar to show or hide it, ✎ to edit it, ＋ to add one (e.g. Work).
function calendarsBarHtml(){
 const c=state.calendar,showTasks=c.showTasks!==false;
 const chips=c.calendars.map(x=>{const n=c.events.filter(e=>eventCal(e)===x).length,on=!x.hidden;return `<div class="cal-chip ${on?'':'off'}" style="--cal:${esc(x.color)}"><button type="button" class="cal-chip-main" data-cal-toggle="${x.id}" aria-pressed="${on}" title="${on?'Hide':'Show'} ${esc(x.name)}"><span class="cal-check" aria-hidden="true">✓</span><span class="cal-emoji" aria-hidden="true">${x.emoji}</span><b>${esc(x.name)}</b><small>${n}</small></button><button type="button" class="cal-chip-edit" data-cal-edit="${x.id}" aria-label="Edit ${esc(x.name)} calendar" title="Edit calendar">✎</button></div>`}).join('');
 const allHidden=c.calendars.every(x=>x.hidden);
 return `<div class="cal-bar"><span class="cal-bar-label">My calendars</span><div class="cal-chips">${chips}<div class="cal-chip task-chip ${showTasks?'':'off'}" style="--cal:#71829b"><button type="button" class="cal-chip-main" data-cal-tasks aria-pressed="${showTasks}" title="${showTasks?'Hide':'Show'} task deadlines"><span class="cal-check" aria-hidden="true">✓</span><span class="cal-emoji" aria-hidden="true">📌</span><b>Task deadlines</b></button></div><button type="button" class="cal-add" data-cal-new>＋ New calendar</button></div>${allHidden?'<span class="cal-bar-hint">All calendars are hidden. Tap one to show it again.</span>':''}</div>`;
}
const CAL_NAME_IDEAS=['School','Work','Part-time job','Personal','Org / Club','Family'];
function calendarModal(cal=null){
 const editing=!!cal,c=state.calendar;
 let kind=cal?.kind||(c.calendars.some(x=>x.kind==='work')?'personal':'work');
 let emoji=cal?.emoji||(CAL_KINDS.find(k=>k[0]===kind)||[])[1]||'📅';
 let color=cal?.color||CAL_COLORS[c.calendars.length%CAL_COLORS.length];
 let dash=calDash(cal);
 const n=editing?c.events.filter(e=>eventCal(e)===cal).length:0;
 openModal(editing?'✎ Edit calendar':'📅 New calendar',`<div class="cal-preview" id="calPreview"></div><div class="form-grid">
  <div class="field full"><label>What is this calendar for?</label><div class="cal-kind-row" role="group" aria-label="Calendar type">${CAL_KINDS.map(([k,e,l])=>`<button type="button" class="cal-kind ${k===kind?'active':''}" data-cal-kind="${k}" data-kind-emoji="${e}" aria-pressed="${k===kind}"><span aria-hidden="true">${e}</span>${l}</button>`).join('')}</div><small class="cal-kind-note" id="calKindNote"></small></div>
  <div class="field full"><label for="calName">Calendar name</label><input class="input" id="calName" maxlength="40" value="${esc(cal?.name||'')}" placeholder="e.g. Work, Part-time job" autocomplete="off"><div class="idea-chips">${CAL_NAME_IDEAS.map(x=>`<button type="button" class="idea-chip" data-cal-idea="${esc(x)}">${esc(x)}</button>`).join('')}</div></div>
  <div class="field full"><label id="calIconLabel">Icon</label><div class="sticker-pick-row"><span class="emoji-pick"><button type="button" class="emoji-btn sticker-btn" data-cal-icon aria-haspopup="true" aria-expanded="false" aria-labelledby="calIconLabel" title="Choose an icon">${emoji}</button>${emojiPopHtml(emoji,false,'Calendar icons')}</span><small class="sticker-hint">Tap to choose from all the emojis</small></div></div>
  <div class="field full"><label id="calDashLabel">On the Dashboard</label><div class="seg cal-dash-seg" role="group" aria-labelledby="calDashLabel">${DASH_MODES.map(([k,l])=>`<button type="button" class="${k===dash?'active':''}" data-cal-dash="${k}" aria-pressed="${k===dash}">${l}</button>`).join('')}</div><small class="cal-kind-note" id="calDashNote"></small></div>
  <div class="field full"><label>Color</label><div class="color-swatches cal-colors">${CAL_COLORS.map(x=>`<button type="button" class="swatch ${x===color?'active':''}" data-cal-color="${x}" style="background:${x}" aria-label="Use color ${x}" title="${x}"></button>`).join('')}<label class="swatch cal-custom-color ${CAL_COLORS.includes(color)?'':'active'}" title="Pick any color" style="--picked:${color}"><input type="color" data-cal-custom value="${color}" aria-label="Pick any color for this calendar"></label></div><small class="cal-kind-note">Tap 🌈 to pick any color you like.</small></div>
 </div>`,`${editing&&c.calendars.length>1?'<button type="button" class="danger" id="deleteCal" style="margin-right:auto">Delete calendar</button>':''}<button type="button" class="ghost" data-close>Cancel</button><button type="button" class="primary" id="saveCal">${editing?'Save changes':'Create calendar'}</button>`);
 const modal=$('#modalRoot .modal');modal.classList.add('term-modal');
 const draw=()=>{const nm=$('#calName').value.trim()||'Calendar name',kl=(CAL_KINDS.find(k=>k[0]===kind)||[])[2]||'';$('#calPreview').style.setProperty('--cal',color);$('#calPreview').innerHTML=`<span class="cal-preview-icon" aria-hidden="true">${emoji}</span><div><b>${esc(nm)}</b><small>${kl} calendar${editing?` · ${n} event${n===1?'':'s'}`:''}</small></div>`;$('#calDashNote').textContent={together:'Shown with your other calendars in “Next on your calendar”.',own:'Gets its own card on the Dashboard.',off:'Not shown on the Dashboard. It still shows here in Calendar.'}[dash];$('#calKindNote').textContent=kind==='school'?'School calendars let you pick a subject as the event title.':'Events here use a title you type (shifts, meetings, errands…).'};
 const pick=(attr,val)=>modal.querySelectorAll(`[${attr}]`).forEach(b=>{const on=b.getAttribute(attr)===val;b.classList.toggle('active',on);if(b.hasAttribute('aria-pressed'))b.setAttribute('aria-pressed',String(on))});
 modal.addEventListener('input',e=>{if(e.target.id==='calName')draw();if(e.target.matches('[data-cal-custom]')){color=e.target.value;pick('data-cal-color',color);const l=e.target.closest('.cal-custom-color');l.classList.add('active');l.style.setProperty('--picked',color);draw()}});
 modal.addEventListener('click',e=>{
  const k=e.target.closest('[data-cal-kind]');if(k){kind=k.dataset.calKind;pick('data-cal-kind',kind);if(!editing){emoji=k.dataset.kindEmoji;$('[data-cal-icon]',modal).textContent=emoji;if(!$('#calName').value.trim()||CAL_KINDS.some(x=>x[2]===$('#calName').value.trim()))$('#calName').value=(CAL_KINDS.find(x=>x[0]===kind)||[])[2]||''}draw();return}
  const i=e.target.closest('[data-cal-idea]');if(i){$('#calName').value=i.dataset.calIdea;draw();return}
  const ib=e.target.closest('[data-cal-icon]');if(ib)setTimeout(()=>{const pop=ib.nextElementSibling;if(!pop||pop.hidden)return;pop.classList.remove('ekb-up');let box=pop.parentElement;while(box&&box!==document.body&&!/(auto|scroll)/.test(getComputedStyle(box).overflowY))box=box.parentElement;const bx=box&&box!==document.body?box.getBoundingClientRect():{top:0,bottom:innerHeight},r=pop.getBoundingClientRect();if(r.bottom>bx.bottom&&ib.getBoundingClientRect().top-r.height>bx.top)pop.classList.add('ekb-up')},0);
  const tab=e.target.closest('[data-ekb-tab]');if(tab){const pop=tab.closest('.emoji-kb'),ci=+tab.dataset.ekbTab;$$('.ekb-tab',pop).forEach(b=>{const on=b===tab;b.classList.toggle('active',on);b.setAttribute('aria-selected',String(on))});$('.ekb-title',pop).textContent=EMOJI_SETS[ci].name;const g=$('.ekb-grid',pop);g.innerHTML=emojiGridHtml(ci);g.scrollTop=0;return}
  const pk=e.target.closest('[data-pick-icon]');if(pk){emoji=pk.dataset.pickIcon||emoji;const b=$('[data-cal-icon]',modal);b.textContent=emoji;closeEmojiPops();b.focus();draw();e.stopPropagation();return}
  const dm=e.target.closest('[data-cal-dash]');if(dm){dash=dm.dataset.calDash;pick('data-cal-dash',dash);draw();return}
  const co=e.target.closest('[data-cal-color]');if(co){color=co.dataset.calColor;pick('data-cal-color',color);$('.cal-custom-color',modal)?.classList.remove('active');draw();return}
 });
 if(!editing)$('#calName').value=(CAL_KINDS.find(x=>x[0]===kind)||[])[2]||'';
 draw();setTimeout(()=>$('#calName')?.select(),0);
 $('#saveCal').onclick=()=>{
  const name=$('#calName').value.trim();if(!name){$('#calName').focus();return toast('Give your calendar a name.')}
  const x=cal||{id:uid('cal')};Object.assign(x,{name,emoji,color,kind});if(dash==='together')delete x.dash;else x.dash=dash;
  if(!editing){c.calendars.push(x);c.lastCal=x.id}
  save();$('#modalRoot').innerHTML='';render();toast(editing?'Calendar updated':`${emoji} ${name} calendar added`);
 };
 const del=$('#deleteCal');
 if(del)del.onclick=()=>confirmDelete({title:'Delete this calendar?',detail:`<b>${esc(cal.emoji+' '+cal.name)}</b> and its ${n} event${n===1?'':'s'} will be deleted. Your other calendars and your tasks stay.`,confirmLabel:'Delete calendar',onCancel:()=>calendarModal(cal),onConfirm:()=>{
  c.events=c.events.filter(e=>eventCal(e)!==cal);c.calendars=c.calendars.filter(x=>x!==cal);if(c.lastCal===cal.id)c.lastCal='';
  ensureCalendars();save();render();toast('Calendar deleted');
 }});
}
document.addEventListener('click',e=>{
 if(!e.target.closest('#view-calendar .cal-bar'))return;
 const t=e.target.closest('[data-cal-toggle]');if(t){const x=calById(t.dataset.calToggle);if(x){x.hidden=!x.hidden;save();renderCalendar();if(!e.detail)$(`[data-cal-toggle="${x.id}"]`)?.focus()}return}
 if(e.target.closest('[data-cal-tasks]')){state.calendar.showTasks=state.calendar.showTasks===false;save();renderCalendar();if(!e.detail)$('[data-cal-tasks]')?.focus();return}
 const ed=e.target.closest('[data-cal-edit]');if(ed){const x=calById(ed.dataset.calEdit);if(x)calendarModal(x);return}
 if(e.target.closest('[data-cal-new]'))return calendarModal();
});
function renderAgenda(){
 state.calMode='agenda'; renderCalendar(); }
// Tapping a date lists that day's schedule first; each event has its own Edit button. On desktop, clicking an event chip still edits it directly.
function dayModal(key){
 const items=calendarItems(key).sort((a,b)=>a.kind===b.kind?(a.kind==='event'?(a.e.start||'').localeCompare(b.e.start||''):(a.t.time||'').localeCompare(b.t.time||'')):a.kind==='event'?-1:1);
 const rows=items.map(it=>it.kind==='task'
   ?`<div class="day-item" data-calendar-task="${it.t.id}" data-close role="button" tabindex="0"><i class="dot" style="background:transparent;border:2px dashed var(--muted)"></i><div class="row-main"><b>📌 ${esc(it.t.task||'Untitled task')}</b><span>Task deadline${it.t.time?' · '+esc(fmtTime(it.t.time)):''}${it.t.subject?' · '+esc(taskSubject(it.t.subject)):''}</span></div><span class="day-item-go">Tasks ›</span></div>`
   :`<div class="day-item" style="border-left-color:${esc(it.e.color||'var(--accent)')}"><div class="row-main"><b>${esc(calTag(it.e)+it.e.title)}</b><span>${state.calendar.calendars.length>1?esc(eventCal(it.e)?.name||'')+' · ':''}${it.e.start?esc(fmtTime(it.e.start))+(it.e.end?' – '+esc(fmtTime(it.e.end)):''):'All day'}${it.e.subject&&taskSubject(it.e.subject)!==it.e.title?' · '+esc(taskSubject(it.e.subject)):''}${it.e.repeat&&it.e.repeat!=='none'?' · ↻ repeats':''}</span>${it.e.notes?`<p class="day-item-notes">${esc(it.e.notes)}</p>`:''}</div><button class="ghost day-item-edit" data-event="${it.e.id}">Edit</button></div>`).join('');
 openModal(esc(fmtLong(key)),`<div class="day-list">${rows||'<div class="empty">Nothing scheduled this day.</div>'}</div>`,`<span style="flex:1"></span><button class="ghost" data-close>Close</button><button class="primary" data-add-event-day="${key}">+ Add event</button>`);
}
const EVENT_COLORS=[['Coral','#f0625d'],['Tangerine','#f58a3c'],['Amber','#eab02e'],['Lime','#8dbb3c'],['Emerald','#2fae78'],['Teal','#14a39a'],['Sky','#36a3e0'],['Blue','#4c74f0'],['Indigo','#7560ea'],['Orchid','#b45fdb'],['Pink','#ea5c9f'],['Slate','#6b7a90']];
function eventModal(ev=null,date=today()){
 const initialMode=ev&&ev.subject&&taskSubject(ev.subject)===ev.title?'subject':'custom';
 let calId=(ev&&calById(ev.calendar)?.id)||defaultCal().id;
 const cals=state.calendar.calendars;
 openModal(ev?'Edit event':'Add event',`<div class="form-grid">${cals.length>1?`<div class="field full"><label>Calendar</label><div class="cal-pick-row" role="group" aria-label="Calendar">${cals.map(c=>`<button type="button" class="cal-pick ${c.id===calId?'active':''}" data-pick-cal="${c.id}" aria-pressed="${c.id===calId}" style="--cal:${esc(c.color)}"><span aria-hidden="true">${c.emoji}</span>${esc(c.name)}</button>`).join('')}</div></div>`:''}<div class="field full"><label>Event title</label><div class="seg title-mode-seg" style="margin-bottom:8px"><button type="button" class="${initialMode==='subject'?'active':''}" data-title-mode="subject">Choose a subject</button><button type="button" class="${initialMode==='custom'?'active':''}" data-title-mode="custom">Customize</button></div><select class="select" id="fTitleSubject" ${initialMode==='subject'?'':'hidden'}><option value="">Choose subject…</option>${currentSubjects(ev?.subject).map(s=>`<option value="${s.id}" ${s.id===ev?.subject?'selected':''}>${esc(s.name||'Unnamed subject')}</option>`).join('')}</select><input class="input" id="fTitle" ${initialMode==='custom'?'':'hidden'} value="${esc(ev?.title||'')}" placeholder="e.g. HCI class, Study session"></div><div class="field full"><label>Date</label><input class="input" id="fDate" type="date" value="${ev?.date||date}"></div><div class="field full ev-color"><div class="ev-color-head"><label>Color</label><span id="fColorName" aria-live="polite"></span></div><div class="ev-colors" role="group" aria-label="Event color">${EVENT_COLORS.map(([n,c])=>`<button type="button" class="ev-dot" data-color="${c}" style="--c:${c}" aria-label="${n}" title="${n}"></button>`).join('')}<label class="ev-dot ev-dot-custom" title="Any color"><input type="color" id="fColor" aria-label="Any color" value="${ev?.color||(ev?.subject?subjectColor(ev.subject):userAccent())}"></label></div><div class="ev-preview" id="fColorPreview"></div></div><div class="field"><label for="fStart">Start time</label>${clockFieldHtml('fStart',ev?.start||'','Start time')}</div><div class="field"><label for="fEnd">End time</label>${clockFieldHtml('fEnd',ev?.end||'','End time')}</div><div class="field full"><label>Repeat</label><select class="select" id="fRepeat"><option value="none" ${!ev?.repeat||ev?.repeat==='none'?'selected':''}>Does not repeat</option><option value="daily" ${ev?.repeat==='daily'?'selected':''}>Every day</option><option value="weekly" ${ev?.repeat==='weekly'?'selected':''}>Every week</option><option value="biweekly" ${ev?.repeat==='biweekly'?'selected':''}>Every other week</option><option value="monthly" ${ev?.repeat==='monthly'?'selected':''}>Every month</option><option value="yearly" ${ev?.repeat==='yearly'?'selected':''}>Every year</option></select></div><div class="field full"><label>Notes</label><textarea class="textarea" id="fNotes" rows="4" placeholder="Room, reminders, links…">${esc(ev?.notes||'')}</textarea></div></div>`,`${ev?'<button class="danger" id="deleteEvent">Delete</button><button class="ghost" id="icsEvent" title="Download this event for your phone or computer calendar">Add to my calendar</button>':''}<span style="flex:1"></span><button class="ghost" data-close>Cancel</button><button class="primary" id="saveEvent">${ev?'Save changes':'Save event'}</button>`);
 // Empty Start time opens at the next full hour; empty End time opens one hour after the start.
 bindClockField($('#fStart'),{suggest:nextFullHour});
 bindClockField($('#fEnd'),{suggest:()=>shiftTime(readClockField('fStart')||nextFullHour(),60)});
 let titleMode=initialMode;
 // Marks the chosen color and shows the event the way the calendar will.
 const syncColor=()=>{
   const v=$('#fColor').value.toLowerCase(),hit=EVENT_COLORS.find(([,c])=>c===v),custom=$('.ev-dot-custom');
   $$('.ev-dot[data-color]').forEach(x=>{const on=x.dataset.color===v;x.classList.toggle('active',on);x.setAttribute('aria-pressed',String(on))});
   custom.classList.toggle('active',!hit);custom.style.setProperty('--c',v);
   $('#fColorName').textContent=hit?hit[0]:'Custom';
   const p=$('#fColorPreview'),sub=$('#fTitleSubject').value;
   p.style.background=tintColor(v,.22);p.style.borderLeftColor=v;
   p.textContent=(titleMode==='subject'?(sub&&taskSubject(sub)):$('#fTitle').value.trim())||'Your event';
 };
 // Subjects only belong to school calendars: other calendars just type a title.
 const applyCal=(fromClick)=>{
   const c=calById(calId),school=(c?.kind||'school')==='school';
   $('.title-mode-seg').hidden=!school;
   if(!school&&titleMode==='subject'){titleMode='custom';$$('.title-mode-seg button').forEach(x=>x.classList.toggle('active',x.dataset.titleMode==='custom'));$('#fTitleSubject').hidden=true;$('#fTitle').hidden=false}
   if(fromClick&&!ev&&!(titleMode==='subject'&&$('#fTitleSubject').value)){$('#fColor').value=c.color;syncColor()}
 };
 $$('[data-pick-cal]').forEach(b=>b.onclick=()=>{calId=b.dataset.pickCal;$$('[data-pick-cal]').forEach(x=>{const on=x===b;x.classList.toggle('active',on);x.setAttribute('aria-pressed',String(on))});applyCal(true)});
 $$('.title-mode-seg button').forEach(b=>b.onclick=()=>{
   titleMode=b.dataset.titleMode;
   $$('.title-mode-seg button').forEach(x=>x.classList.toggle('active',x===b));
   $('#fTitleSubject').hidden=titleMode!=='subject';
   $('#fTitle').hidden=titleMode!=='custom';
   syncColor();
   (titleMode==='subject'?$('#fTitleSubject'):$('#fTitle')).focus();
 });
 $('#fTitleSubject').onchange=()=>{const id=$('#fTitleSubject').value;if(id)$('#fColor').value=subjectColor(id);syncColor()};
 $('#fTitle').oninput=syncColor;$('#fColor').oninput=syncColor;
 if(!ev&&(calById(calId)?.kind||'school')!=='school')$('#fColor').value=calById(calId).color;
 applyCal(false);
 $$('.ev-dot[data-color]').forEach(b=>b.onclick=()=>{$('#fColor').value=b.dataset.color;syncColor()});
 syncColor();
 $('#saveEvent').onclick=()=>{
   let title,subject;
   if(titleMode==='subject'){
     subject=$('#fTitleSubject').value;
     if(!subject)return toast('Choose a subject first.');
     title=taskSubject(subject);
   }else{
     title=$('#fTitle').value.trim();
     subject=ev?.subject||'';
   }
   const st=readClockField('fStart'), en=readClockField('fEnd');
   if(st&&en&&en<st)return toast('End time must be after the start time.');
   const x={id:ev?.id||uid('e'),title,subject,date:$('#fDate').value,start:st,end:en,repeat:$('#fRepeat').value,notes:$('#fNotes').value.trim(),color:$('#fColor').value,calendar:calId};state.calendar.lastCal=calId;
   if(!x.title||!x.date)return toast('Add a title and date first.');
   if(ev)Object.assign(ev,x);else state.calendar.events.push(x);
   save();$('#modalRoot').innerHTML='';render();
 };
 if(ev)$('#deleteEvent').onclick=()=>{state.calendar.events=state.calendar.events.filter(x=>x.id!==ev.id);save();$('#modalRoot').innerHTML='';render();toast('Event deleted')};
 if(ev)$('#icsEvent').onclick=()=>{downloadIcs([icsEvent(ev)],icsFileName(ev.title));toast('Calendar file downloaded')};
}
/* ---- Export to the device calendar (.ics, works with Google, Apple and Outlook calendars) ----
   Times are written as "floating" local times, so a 9:00 AM class stays 9:00 AM in the device's time zone.
   Each item keeps a stable UID, so apps that support it update an event on re-import instead of duplicating it. */
const ICS_REPEAT={daily:'FREQ=DAILY',weekly:'FREQ=WEEKLY',biweekly:'FREQ=WEEKLY;INTERVAL=2',monthly:'FREQ=MONTHLY',yearly:'FREQ=YEARLY'};
const icsText=s=>String(s||'').replace(/\\/g,'\\\\').replace(/;/g,'\\;').replace(/,/g,'\\,').replace(/\r?\n/g,'\\n');
const icsDate=d=>d.replace(/-/g,'');
const icsDateTime=(d,t)=>icsDate(d)+'T'+t.replace(':','')+'00';
function icsNextDay(d){const x=parse(d);x.setDate(x.getDate()+1);return iso(x)}
// Lines longer than 75 bytes must be folded; count UTF-8 bytes so emoji and accented letters are never split.
function icsFold(line){
 const enc=new TextEncoder();let out='',cur='',size=0;
 for(const ch of line){const n=enc.encode(ch).length;if(size+n>(out?74:75)){out+=(out?'\r\n ':'')+cur;cur='';size=0}cur+=ch;size+=n}
 return out+(out?'\r\n ':'')+cur;
}
function icsEvent(e){
 const lines=[`UID:${e.id}@jasync`,`SUMMARY:${icsText(e.title)}`];
 if(e.start){
   lines.push(`DTSTART:${icsDateTime(e.date,e.start)}`);
   // No usable end time: default to one hour, like the calendar's own time picker.
   const end=e.end&&e.end>e.start?e.end:shiftTime(e.start,60);
   lines.push(end>e.start?`DTEND:${icsDateTime(e.date,end)}`:`DTEND:${icsDateTime(icsNextDay(e.date),end)}`);
 }else lines.push(`DTSTART;VALUE=DATE:${icsDate(e.date)}`,`DTEND;VALUE=DATE:${icsDate(icsNextDay(e.date))}`);
 if(ICS_REPEAT[e.repeat])lines.push('RRULE:'+ICS_REPEAT[e.repeat]);
 const desc=[e.subject&&taskSubject(e.subject)!==e.title?'Subject: '+taskSubject(e.subject):'',e.notes].filter(Boolean).join('\n');
 if(desc)lines.push('DESCRIPTION:'+icsText(desc));
 return lines;
}
function icsTask(t){
 const lines=[`UID:${t.id}@jasync-task`,`SUMMARY:${icsText('📌 '+(t.task||'Untitled task')+(t.subject?' – '+taskSubject(t.subject):''))}`];
 // A deadline is a moment, not a block of time: timed deadlines get no end.
 if(t.time)lines.push(`DTSTART:${icsDateTime(t.due,t.time)}`);
 else lines.push(`DTSTART;VALUE=DATE:${icsDate(t.due)}`,`DTEND;VALUE=DATE:${icsDate(icsNextDay(t.due))}`);
 lines.push('DESCRIPTION:'+icsText(['Task deadline from JASync',t.priority?'Priority: '+t.priority:'',t.notes].filter(Boolean).join('\n')));
 return lines;
}
function icsFileName(title){return (String(title||'event').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')||'event')+'.ics'}
function downloadIcs(items,name){
 const stamp=new Date().toISOString().replace(/[-:]/g,'').replace(/\.\d+/,'');
 const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//JASync//School Planner//EN','CALSCALE:GREGORIAN','METHOD:PUBLISH','X-WR-CALNAME:JASync',
   ...items.flatMap(x=>['BEGIN:VEVENT','DTSTAMP:'+stamp,...x,'END:VEVENT']),'END:VCALENDAR'];
 const blob=new Blob([lines.map(icsFold).join('\r\n')+'\r\n'],{type:'text/calendar;charset=utf-8'}),a=document.createElement('a');
 a.href=URL.createObjectURL(blob);a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
}
function exportCalendarModal(){
 const events=state.calendar.events.filter(e=>e.title&&e.date&&calVisible(e));
 const tasks=state.tasks.tasks.filter(t=>t.due&&t.status!=='Done');
 openModal('Export to your device calendar',`<p class="export-lead">Download your schedule as a calendar file, then open it on your phone or computer to add it to Google Calendar, Apple Calendar or Outlook.</p><div class="export-summary"><div><b>${events.length}</b><span>event${events.length===1?'':'s'}</span></div><div><b>${tasks.length}</b><span>open task deadline${tasks.length===1?'':'s'}</span></div></div><label class="calendar-check export-check"><input type="checkbox" id="icsTasks" ${tasks.length?'checked':'disabled'}> Include task deadlines</label><details class="export-help"><summary>How do I add it to my calendar?</summary><ul><li><b>iPhone / iPad:</b> open the downloaded file and tap <i>Add All</i>.</li><li><b>Android / Google Calendar:</b> on a computer, open Google Calendar → Settings → Import &amp; export, then choose the file.</li><li><b>Outlook:</b> open the file, or go to Add calendar → Upload from file.</li></ul><p>This is a one-time copy. After changing your schedule, export again to update it; Apple Calendar and Outlook update existing events, Google Calendar may add a second copy.</p></details>`,`<span style="flex:1"></span><button class="ghost" data-close>Cancel</button><button class="primary" id="icsDownload" ${events.length||tasks.length?'':'disabled'}>Download .ics file</button>`);
 $('#icsDownload').onclick=()=>{
   const items=[...events.map(icsEvent),...($('#icsTasks').checked?tasks.map(icsTask):[])];
   if(!items.length)return toast('Nothing to export yet.');
   downloadIcs(items,'jasync-calendar.ics');
   $('#modalRoot').innerHTML='';toast(`Exported ${items.length} item${items.length===1?'':'s'}`);
 };
}
// ---- Tasks page: "My Tasks" — filters, status summary cards, a clean table (or cards) and pages ----
const STATUS_LABEL={'Not Started':'To Do','In Progress':'In Progress','Done':'Completed'};
const statusClass=s=>({'In Progress':'progress','Done':'done'}[s]||'todo');
// Table or Cards is a per-browser-session choice; phones start on Cards.
const TASKS_VIEW_KEY='jasync-tasks-view';
function tasksView(){let v='';try{v=sessionStorage.getItem(TASKS_VIEW_KEY)||''}catch{}return v==='cards'||v==='table'?v:(innerWidth<761?'cards':'table')}
const isOverdue=t=>t.status!=='Done'&&!!t.due&&(t.due<today()||(t.due===today()&&!!t.time&&new Date(t.due+'T'+t.time)<new Date()));
const WHEN_OPTS=[['','All time'],['overdue','Overdue'],['today','Due today'],['week','Next 7 days'],['month','Next 30 days'],['none','No due date']];
function matchesWhen(t,w){
 if(!w)return true;if(w==='none')return !t.due;if(!t.due)return false;if(w==='overdue')return isOverdue(t);
 const d=Math.round((parse(t.due)-parse(today()))/86400000);
 return w==='today'?d===0:w==='week'?d>=0&&d<=7:w==='month'?d>=0&&d<=30:true;
}
// Tasks whose Details panel is open; kept across re-renders.
const openTaskDetails=new Set();
const TK_TABLE_ICON='<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><path d="M3.5 9.5h17M9.5 9.5v10"/></svg>';
const TK_CARDS_ICON='<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="4" width="7.5" height="7.5" rx="2"/><rect x="13" y="4" width="7.5" height="7.5" rx="2"/><rect x="3.5" y="13" width="7.5" height="7.5" rx="2"/><rect x="13" y="13" width="7.5" height="7.5" rx="2"/></svg>';
const TK_SEARCH_ICON='<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/></svg>';
function renderTasks(){
 const root=$('#view-tasks');
 const q=(root.dataset.q||'').toLowerCase().trim(),status=root.dataset.status||'',pri=root.dataset.pri||'',when=root.dataset.when||'';
 const termId=tasksTermId(),term=termById(termId),cur=state.settings.activeTerm,subs=termSubjects(termId);
 root.dataset.term=termId;
 const termTasks=state.tasks.tasks.filter(t=>taskTerm(t)===termId);
 const active=subs.some(s=>s.id===root.dataset.sheet)?root.dataset.sheet:'all';
 root.dataset.sheet=active;
 const scoped=termTasks.filter(t=>(active==='all'||t.subject===active)&&(!q||`${t.task} ${taskSubject(t.subject)} ${t.type||''} ${t.notes||''} ${t.resources||''} ${t.submission||''}`.toLowerCase().includes(q)));
 const counts={todo:scoped.filter(t=>(t.status||'Not Started')==='Not Started').length,progress:scoped.filter(t=>t.status==='In Progress').length,done:scoped.filter(t=>t.status==='Done').length,overdue:scoped.filter(isOverdue).length};
 const list=scoped.filter(t=>(!status||(t.status||'Not Started')===status)&&(!pri||(t.priority||'Medium')===pri)&&matchesWhen(t,when))
  .sort((a,b)=>(a.due||'9999').localeCompare(b.due||'9999')||(a.time||'24:00').localeCompare(b.time||'24:00'));
 const size=[10,20,50].includes(+root.dataset.size)?+root.dataset.size:10;
 const pages=Math.max(1,Math.ceil(list.length/size));
 let page=Math.min(Math.max(1,+root.dataset.page||1),pages);
 // jump: show the page holding this task (a new task, or one opened from the calendar).
 const jump=root.dataset.jump;if(jump){const i=list.findIndex(t=>t.id===jump);if(i>-1)page=Math.floor(i/size)+1;delete root.dataset.jump}
 root.dataset.page=page;
 const shown=list.slice((page-1)*size,page*size),view=tasksView();
 const sel=(id,label,opts,val)=>`<select class="tk-select" id="${id}" aria-label="${label}">${opts.map(([v,l])=>`<option value="${esc(v)}" ${v===val?'selected':''}>${esc(l)}</option>`).join('')}</select>`;
 const termOpts=[...state.settings.terms].reverse().map(t=>[t.id,`${t.sticker||'📚'} ${termLabel(t)}${t.id===cur?' ⭐':''}`]).concat([['__new','＋ New term…']]);
 const subjOpts=[['all','All subjects'],...subs.map(s=>[s.id,`${subjectIcon(s)} ${s.name||'Unnamed subject'}`])];
 const stat=(key,label,n,on)=>`<button type="button" class="tk-stat tk-${key} ${on?'active':''}" data-tk-stat="${key}" aria-pressed="${on}" title="${on?'Show all again':'Show only '+label.toLowerCase()}"><span>${label}</span><b>${n}</b></button>`;
 const filtered=!!(q||status||pri||when||active!=='all');
 let body;
 if(!shown.length)body=`<div class="card tk-empty"><div class="tk-empty-icon" aria-hidden="true">${subs.length?(filtered?'🔎':'📝'):'📓'}</div><h3>${subs.length?(filtered?'No tasks match':'No tasks yet'):'No subjects in this term yet'}</h3><p>${subs.length?(filtered?'Try another filter or search word.':'Click <b>＋ Create New Task</b> to add your first one.'):'Add notebooks for this term in <b>My Subjects</b> first.'}</p>${filtered?'<button type="button" class="ghost" data-tk-clear-filters>Clear filters</button>':''}</div>`;
 else if(view==='cards')body=`<div class="tk-cards">${shown.map(taskCardHtml).join('')}</div>`;
 else body=`<div class="card tk-table-card"><div class="sheet-scroll-wrap"><div class="sheet-scroll" tabindex="0" aria-label="Tasks table"><table class="tk-table"><thead><tr><th class="tk-check-col"><span class="sr-only">Done</span></th><th>Task title</th><th>Subject</th><th>Deadline</th><th>Status</th><th>Priority</th><th class="tk-act-col"><span class="sr-only">Actions</span></th></tr></thead><tbody>${shown.map(taskRow).join('')}</tbody></table></div></div></div>`;
 const nums=[];for(let i=1;i<=pages;i++){if(pages<=7||i===1||i===pages||Math.abs(i-page)<=1)nums.push(i);else if(nums[nums.length-1]!=='…')nums.push('…')}
 const foot=list.length?`<div class="tk-foot"><div class="tk-pages" role="group" aria-label="Pages"><button type="button" class="tk-page" data-tk-page="${page-1}" ${page<=1?'disabled':''} aria-label="Previous page">‹</button>${nums.map(n=>n==='…'?'<span class="tk-gap">…</span>':`<button type="button" class="tk-page ${n===page?'active':''}" data-tk-page="${n}" ${n===page?'aria-current="page"':''}>${n}</button>`).join('')}<button type="button" class="tk-page" data-tk-page="${page+1}" ${page>=pages?'disabled':''} aria-label="Next page">›</button></div><span class="grow"></span><span class="tk-total">Total ${list.length} task${list.length===1?'':'s'}</span>${sel('tkSize','Tasks per page',[10,20,50].map(n=>[String(n),'Show '+n]),String(size))}</div>`:'';
 root.innerHTML=`<div class="tk-head"><div><span class="eyebrow">My tasks</span><h2>Task tracker</h2></div><div class="tk-create"><button type="button" class="primary tk-create-main" data-add-task ${subs.length?'':'disabled'}>＋ Create New Task</button><button type="button" class="primary tk-create-more" data-tk-menu aria-haspopup="true" aria-expanded="false" aria-label="More task actions">▾</button><div class="tk-menu" role="menu" hidden><button type="button" role="menuitem" data-clear-done>🧹 Clear completed in this term</button><button type="button" role="menuitem" data-tk-goto-subjects>📓 Manage subjects &amp; terms</button></div></div></div>
 <div class="tk-toolbar"><div class="seg tk-view" role="group" aria-label="Tasks view"><button type="button" class="${view==='table'?'active':''}" data-tk-view="table" aria-pressed="${view==='table'}" title="Table view" aria-label="Table view">${TK_TABLE_ICON}</button><button type="button" class="${view==='cards'?'active':''}" data-tk-view="cards" aria-pressed="${view==='cards'}" title="Cards view" aria-label="Cards view">${TK_CARDS_ICON}</button></div>${sel('tkTerm','School term',termOpts,termId)}${sel('tkSubject','Subject',subjOpts,active)}${sel('tkWhen','Due date',WHEN_OPTS,when)}${sel('tkStatus','Status',[['','All status'],...STATUSES.map(s=>[s,STATUS_LABEL[s]])],status)}${sel('tkPriority','Priority',[['','All priority'],...PRIORITIES.map(p=>[p,p])],pri)}<label class="tk-search">${TK_SEARCH_ICON}<input id="taskSearch" value="${esc(root.dataset.q||'')}" placeholder="Search task / subject" aria-label="Search tasks" autocomplete="off"></label></div>
 ${termId!==cur?`<div class="term-tip task-term-note"><span>📦 You're looking at <b>${esc(termLabel(term))}</b>, a past term. Its tasks are kept safe here.</span><button type="button" class="link-btn" data-task-make-current>⭐ Make it my current term</button></div>`:''}
 <div class="tk-stats">${stat('todo','To Do',counts.todo,status==='Not Started')}${stat('progress','In Progress',counts.progress,status==='In Progress')}${stat('done','Completed',counts.done,status==='Done')}${stat('overdue','Overdue',counts.overdue,when==='overdue')}</div>
 ${body}${foot}`;
 root.querySelectorAll('.task-name').forEach(autoGrow);
 setupSheetScroll(root);
}
// Pieces shared by the table row and the card. Every editable control has data-field and sits inside
// an element with data-task-id, so the existing input/change handlers save it.
function taskSubjectHtml(t){
 const list=termSubjectsKeep(taskTerm(t),t.subject),s=state.settings.subjects.find(x=>x.id===t.subject);
 return `<div class="tk-subject" style="--subject-color:${subjectColor(t.subject)}"><span class="tk-subject-icon" aria-hidden="true">${s?subjectIcon(s):'📁'}</span><select class="cell-select tk-subject-select" data-field="subject" aria-label="Subject">${s?'':'<option value="" selected>No subject</option>'}${list.map(x=>`<option value="${x.id}" ${x.id===t.subject?'selected':''}>${esc(x.name||'Unnamed subject')}</option>`).join('')}</select></div>`;
}
const taskStatusHtml=t=>`<span class="tk-pill-wrap st-${statusClass(t.status)}"><select class="tk-pill tk-status" data-field="status" aria-label="Status">${STATUSES.map(x=>`<option value="${x}" ${x===(t.status||'Not Started')?'selected':''}>${STATUS_LABEL[x]}</option>`).join('')}</select></span>`;
const taskPriorityHtml=t=>`<select class="tk-pill tk-pri pri-${String(t.priority||'Medium').toLowerCase()}" data-field="priority" aria-label="Priority">${PRIORITIES.map(x=>`<option ${x===(t.priority||'Medium')?'selected':''}>${x}</option>`).join('')}</select>`;
// Due date with the deadline time and how long is left underneath (one column, like the sample).
const taskDueHtml=t=>{const [days,dc]=taskDays(t);return `<div class="tk-due"><input class="cell-input tk-date" type="date" data-field="due" value="${esc(t.due||'')}" aria-label="Deadline date"><div class="tk-due-sub">${clockFieldHtml('tf-'+t.id,t.time||'','Deadline time','Edit deadline time')}${t.status==='Done'||!t.due?'':`<span class="tk-days ${dc}">${days.replace(/ · .*$/,'')}</span>`}</div></div>`};
// The link a task opens: the first web address in "Link or note", else in its resources or instructions. Works with or
// without https:// and inside a sentence; only http(s) addresses are ever opened, and email addresses are skipped.
const FULL_LINK=/https?:\/\/[^\s<>"']+/i;
const BARE_LINK=/(?:^|[\s(])((?:www\.[a-z0-9-]+(?:\.[a-z0-9-]+)+|(?:[a-z0-9-]+\.)+(?:com|org|net|edu|gov|info|io|co|ph|app|dev|me|ai|tv|ly|gl|gle|be|link|site|xyz))(?::\d+)?(?:[/?#][^\s<>"']*)?)(?=$|[\s),.;:!?])/i;
function findLink(text){
 const v=String(text||''),full=v.match(FULL_LINK),bare=full?null:v.match(BARE_LINK);
 let u=full?full[0]:bare?'https://'+bare[1]:'';if(!u)return '';
 u=u.replace(/[.,;:!?]+$/,'');if(u.endsWith(')')&&!u.includes('('))u=u.slice(0,-1);
 try{const p=new URL(u);return p.protocol==='http:'||p.protocol==='https:'?p.href:''}catch{return ''}
}
const taskLink=t=>findLink(t.link)||findLink(t.resources)||findLink(t.notes);
const linkHost=u=>new URL(u).hostname.replace(/^www\./,'');
const TASK_LINK_PARTS={
 chip:u=>`<a class="tk-link" href="${esc(u)}" target="_blank" rel="noopener noreferrer" title="Open ${esc(u)}" aria-label="Open link: ${esc(linkHost(u))} (new tab)"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 13.5a4.5 4.5 0 0 0 6.6.4l3-3a4.5 4.5 0 0 0-6.4-6.4l-1.6 1.6M14 10.5a4.5 4.5 0 0 0-6.6-.4l-3 3a4.5 4.5 0 0 0 6.4 6.4l1.6-1.6"/></svg></a>`,
 menu:u=>`<a role="menuitem" href="${esc(u)}" target="_blank" rel="noopener noreferrer">↗ Open link</a>`,
 field:u=>`<a class="sheet-link-btn" href="${esc(u)}" target="_blank" rel="noopener noreferrer" title="Open link" aria-label="Open link">↗</a>`
};
const partUrl=(t,part)=>part==='field'?findLink(t.link):taskLink(t);
const taskLinkSlot=(t,part)=>{const u=partUrl(t,part);return `<span class="tk-link-slot" data-link-slot="${part}">${u?TASK_LINK_PARTS[part](u):''}</span>`};
// While a link is typed or pasted, update only the link buttons so the cursor stays where it is.
function refreshTaskLinks(t){$$('#view-tasks [data-task-id]').forEach(row=>{if(row.dataset.taskId===t.id){row.querySelectorAll('[data-link-slot]').forEach(x=>{const u=partUrl(t,x.dataset.linkSlot);x.innerHTML=u?TASK_LINK_PARTS[x.dataset.linkSlot](u):''});const n=row.querySelector('.task-name');if(n)autoGrow(n)}})}
function taskMenuHtml(t){
 const open=openTaskDetails.has(t.id);
 return `<div class="tk-more"><button type="button" class="tk-dots" data-tk-more aria-haspopup="true" aria-expanded="false" aria-label="More for this task" title="More">⋮</button><div class="tk-menu" role="menu" hidden><button type="button" role="menuitem" data-tk-details="${t.id}">📝 ${open?'Hide details':'Details &amp; notes'}</button>${taskLinkSlot(t,'menu')}<button type="button" role="menuitem" class="tk-menu-danger" data-del-task="${t.id}">🗑 Delete task</button></div></div>`;
}
function taskDetailsHtml(t){
 return `<div class="tk-details"><div class="tk-field"><span>Type</span><select class="cell-select" data-field="type">${TASK_TYPES.map(x=>`<option ${x===(t.type||'Activity')?'selected':''}>${x}</option>`).join('')}</select></div><div class="tk-field"><span>Deadline</span><div class="tk-deadline-field"><input class="cell-input" type="date" data-field="due" value="${esc(t.due||'')}" aria-label="Deadline date">${clockFieldHtml('tfd-'+t.id,t.time||'','Deadline time','Edit deadline time')}</div></div><div class="tk-field"><span>Date assigned</span><input class="cell-input" type="date" data-field="assigned" value="${esc(t.assigned||'')}"></div><div class="tk-field"><span>Type of submission</span>${submissionCellHtml(t)}</div><div class="tk-field"><span>Link or note</span><div class="link-cell"><input class="cell-input" data-field="link" value="${esc(t.link||'')}" placeholder="Paste a link or a short note">${taskLinkSlot(t,'field')}</div></div><div class="tk-field wide"><span>Teacher instructions / notes</span><textarea class="cell-textarea" data-field="notes" rows="3" placeholder="Instructions, reminders, requirements…">${esc(t.notes||'')}</textarea></div><div class="tk-field wide"><span>Notes and resources</span><input class="cell-input" data-field="resources" value="${esc(t.resources||'')}" placeholder="Books, sites, reminders"></div></div>`;
}
const taskCheckHtml=t=>`<input class="task-check" type="checkbox" data-taskdone="${t.id}" ${t.status==='Done'?'checked':''} aria-label="Mark as done">`;
const taskTitleHtml=t=>`<div class="tk-title-line"><textarea class="cell-input task-name" data-field="task" rows="1" placeholder="Task or requirement" aria-label="Task title">${esc(t.task||'')}</textarea>${taskLinkSlot(t,'chip')}</div>`;
function taskRow(t){
 const done=t.status==='Done';
 return `<tr class="tk-row ${done?'row-done':''} ${isOverdue(t)?'is-overdue':''}" data-task-id="${t.id}"><td class="tk-check-col">${taskCheckHtml(t)}</td><td class="tk-title-cell">${taskTitleHtml(t)}<span class="tk-type">${esc(t.type||'Activity')}</span></td><td>${taskSubjectHtml(t)}</td><td>${taskDueHtml(t)}</td><td>${taskStatusHtml(t)}</td><td>${taskPriorityHtml(t)}</td><td class="tk-act-col">${taskMenuHtml(t)}</td></tr>${openTaskDetails.has(t.id)?`<tr class="tk-details-row" data-task-id="${t.id}"><td></td><td colspan="6">${taskDetailsHtml(t)}</td></tr>`:''}`;
}
function taskCardHtml(t){
 const done=t.status==='Done';
 return `<article class="tk-card ${done?'row-done':''} ${isOverdue(t)?'is-overdue':''}" data-task-id="${t.id}" style="--subject-color:${subjectColor(t.subject)}"><div class="tk-card-top">${taskCheckHtml(t)}<div class="tk-card-title">${taskTitleHtml(t)}<span class="tk-type">${esc(t.type||'Activity')}</span></div>${taskMenuHtml(t)}</div>${taskSubjectHtml(t)}<div class="tk-card-row">${taskDueHtml(t)}</div><div class="tk-card-row">${taskStatusHtml(t)}${taskPriorityHtml(t)}</div>${openTaskDetails.has(t.id)?taskDetailsHtml(t):''}</article>`;
}
// A task's ⋮ menu floats above the page so the table's scroll area can't cut it off; it opens upward near the bottom.
function placeTaskMenu(btn,m){
 if(!btn.matches('[data-tk-more]'))return;
 const r=btn.getBoundingClientRect();
 Object.assign(m.style,{position:'fixed',right:'auto',left:'0px',top:'0px'});
 const w=m.offsetWidth,h=m.offsetHeight;
 m.style.left=Math.max(8,Math.min(r.right-w,innerWidth-w-8))+'px';
 m.style.top=(r.bottom+6+h>innerHeight-8?Math.max(8,r.top-6-h):r.bottom+6)+'px';
}
// An open menu follows its ⋮ button while the page scrolls (a small nudge of the wheel or a finger used to
// close it before an item could be clicked); it closes only once the button has scrolled out of sight.
function followTaskMenu(){
 const m=$('#view-tasks .tk-more .tk-menu:not([hidden])');if(!m)return;
 const btn=m.parentElement.querySelector('[data-tk-more]'),r=btn.getBoundingClientRect();
 if(!r.width||r.bottom<0||r.top>innerHeight)closeTaskMenus();else placeTaskMenu(btn,m);
}
addEventListener('scroll',followTaskMenu,true);
// Phones resize the window when their address bar slides in or out: only a change of width closes the menu.
let taskMenuW=innerWidth;
addEventListener('resize',()=>{if(innerWidth!==taskMenuW){taskMenuW=innerWidth;closeTaskMenus()}else followTaskMenu()});
function closeTaskMenus(except){$$('#view-tasks .tk-menu:not([hidden])').forEach(m=>{if(m===except)return;m.hidden=true;m.parentElement.querySelector('[aria-expanded]')?.setAttribute('aria-expanded','false')})}
document.addEventListener('click',e=>{
 const root=$('#view-tasks');
 const tog=e.target.closest('#view-tasks [data-tk-menu],#view-tasks [data-tk-more]');
 if(tog){const m=tog.parentElement.querySelector('.tk-menu'),open=m.hidden;closeTaskMenus(m);m.hidden=!open;tog.setAttribute('aria-expanded',String(open));if(open){placeTaskMenu(tog,m);m.querySelector('button,a')?.focus()}return}
 closeTaskMenus();
 if(!e.target.closest('#view-tasks'))return;
 const v=e.target.closest('[data-tk-view]');if(v){try{sessionStorage.setItem(TASKS_VIEW_KEY,v.dataset.tkView)}catch{}renderTasks();return}
 const st=e.target.closest('[data-tk-stat]');
 if(st){const k=st.dataset.tkStat;if(k==='overdue'){root.dataset.when=root.dataset.when==='overdue'?'':'overdue';root.dataset.status=''}else{const val={todo:'Not Started',progress:'In Progress',done:'Done'}[k];root.dataset.status=root.dataset.status===val?'':val;if(root.dataset.when==='overdue')root.dataset.when=''}root.dataset.page=1;renderTasks();if(!e.detail)$(`[data-tk-stat="${k}"]`)?.focus();return}
 const pg=e.target.closest('[data-tk-page]');if(pg){root.dataset.page=pg.dataset.tkPage;renderTasks();root.querySelector('.tk-stats')?.scrollIntoView({block:'nearest'});return}
 const det=e.target.closest('[data-tk-details]');if(det){const id=det.dataset.tkDetails;if(openTaskDetails.has(id))openTaskDetails.delete(id);else openTaskDetails.add(id);renderTasks();return}
 if(e.target.closest('[data-tk-clear-filters]')){root.dataset.q='';root.dataset.status='';root.dataset.pri='';root.dataset.when='';root.dataset.sheet='all';root.dataset.page=1;renderTasks();return}
 if(e.target.closest('[data-tk-goto-subjects]'))return setView('subjects');
 if(e.target.closest('[data-task-make-current]')){const t=termById(tasksTermId());if(t){state.settings.activeTerm=t.id;save();renderTasks();toast(`⭐ ${termLabel(t)} is now your current term`)}}
});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&$('#view-tasks .tk-menu:not([hidden])')){const m=$('#view-tasks .tk-menu:not([hidden])');closeTaskMenus();m.parentElement.querySelector('[aria-expanded]')?.focus()}});
document.addEventListener('change',e=>{
 const id=e.target.id,root=$('#view-tasks');
 const key={tkSubject:'sheet',tkWhen:'when',tkStatus:'status',tkPriority:'pri',tkSize:'size'}[id];
 if(id==='tkTerm'){if(e.target.value==='__new'){e.target.value=root.dataset.term;return termModal()}root.dataset.term=e.target.value;root.dataset.sheet='all'}
 else if(key)root.dataset[key]=e.target.value;
 else return;
 root.dataset.page=1;renderTasks();$('#'+id)?.focus();
});
// Tasks table scrolls sideways inside its own container (styled scrollbar in styles.css). Edge fades show
// while more columns are hidden in that direction; the left one starts after the sticky first column.
let sheetResizeObserver=null;
function setupSheetScroll(root){
 const wrap=root.querySelector('.sheet-scroll-wrap'),sc=wrap?.querySelector('.sheet-scroll');if(!sc)return;
 const update=()=>{
  const first=sc.querySelector('th:first-child');
  wrap.style.setProperty('--fade-left',(first&&getComputedStyle(first).position==='sticky'?first.offsetWidth:0)+'px');
  wrap.style.setProperty('--fade-bottom',(sc.offsetHeight-sc.clientHeight)+'px');// keep the fades off the scrollbar
  const max=sc.scrollWidth-sc.clientWidth;
  wrap.classList.toggle('more-left',sc.scrollLeft>1);
  wrap.classList.toggle('more-right',sc.scrollLeft<max-1);
 };
 sc.addEventListener('scroll',update,{passive:true});
 // Also re-checks when the window resizes or the Tasks view is shown again.
 sheetResizeObserver?.disconnect();
 if('ResizeObserver' in window){sheetResizeObserver=new ResizeObserver(update);sheetResizeObserver.observe(sc)}
 update();
}
function submissionCellHtml(t,forceOther){
 const known=SUBMISSION_TYPES.includes(t.submission);
 const showOther=!!forceOther||(!!t.submission&&!known);
 const selVal=showOther?'Other':(known?t.submission:'');
 return `<div class="submission-cell"><select class="cell-select" data-field="submission"><option value="" ${selVal===''?'selected':''}>Choose…</option>${SUBMISSION_TYPES.map(x=>`<option ${selVal===x?'selected':''}>${x}</option>`).join('')}<option value="Other" ${selVal==='Other'?'selected':''}>Other</option></select>${showOther?`<input class="cell-input" data-field="submissionOther" value="${esc(t.submission)}" placeholder="Type submission method">`:''}</div>`;
}
function addTaskRow(){
 setView('tasks');
 const root=$('#view-tasks');
 const sheet=root.dataset.sheet||'all';
 const subject=termSubjects(tasksTermId()).some(s=>s.id===sheet)?sheet:(termSubjects(tasksTermId())[0]?.id||currentSubjects()[0]?.id||'');
 const t={id:uid('t'),subject,task:'',type:'Activity',assigned:today(),due:'',time:'',priority:'Medium',status:'Not Started',link:'',submission:'',notes:'',resources:''};
 state.tasks.tasks.push(t);
 root.dataset.q='';root.dataset.status='';root.dataset.pri='';root.dataset.when='';root.dataset.jump=t.id;
 save();
 renderTasks();
 const input=document.querySelector(`[data-task-id="${t.id}"] [data-field="task"]`);
 if(input){input.scrollIntoView({block:'center'});input.focus()}
}
// Opens Tasks on the row for task id (from a calendar click): keeps the current sheet if the task is on it,
// otherwise switches to All tasks, clears filters that would hide it, then scrolls to the row and flashes it.
function goToTask(id){
 const t=state.tasks.tasks.find(x=>x.id===id);
 const root=$('#view-tasks');
 if(t){
  if(root.dataset.sheet&&root.dataset.sheet!=='all'&&root.dataset.sheet!==t.subject)root.dataset.sheet='all';
  root.dataset.q='';root.dataset.status='';root.dataset.pri='';root.dataset.when='';root.dataset.term=taskTerm(t);root.dataset.jump=id;
 }
 setView('tasks');
 const row=t&&(root.querySelector(`tr.tk-row[data-task-id="${id}"]`)||root.querySelector(`.tk-card[data-task-id="${id}"]`)||root.querySelector(`tr[data-task-id="${id}"]`));if(!row)return;
 row.scrollIntoView({block:'center'});
 row.classList.remove('row-flash');void row.offsetWidth;row.classList.add('row-flash');
 setTimeout(()=>row.classList.remove('row-flash'),2200);
}
function taskCard(t){const [due,dc]=taskDays(t);return `<article class="task-card"><div class="task-top"><input class="task-check" type="checkbox" data-taskdone="${t.id}" ${t.status==='Done'?'checked':''}><div class="task-title ${t.status==='Done'?'done':''}">${esc(t.task||'Untitled task')}</div><button class="more-btn" data-edit-task="${t.id}">•••</button></div><div class="task-meta"><span class="pill">${esc(taskSubject(t.subject))}</span><span class="pill">${esc(t.type||'Task')}</span><span class="pill ${dc}">${due}</span><span class="pill">${esc(t.priority||'Medium')}</span></div><div class="task-foot"><span>${t.due?fmtDate(t.due):'No deadline'}</span><span>${t.status||'Not Started'}</span></div></article>`}
// Shared List | Grid switcher (Notes and My Subjects). attr is the data attribute the click handler listens for.
function viewSwitchHtml(attr,current,label,covers=false){
 const btn=(v,icon,name)=>`<button type="button" class="${current===v?'active':''}" ${attr}="${v}" aria-pressed="${current===v}" title="${name} view" aria-label="${name} view"><span aria-hidden="true">${icon}</span><b>${name}</b></button>`;
 // My Subjects shows notebook covers: Large, Small (the grid) or a List.
 if(covers)return `<div class="seg view-seg" role="group" aria-label="${label}">${btn('large','⊞','Large')}${btn('grid','▦','Small')}${btn('list','☷','List')}</div>`;
 return `<div class="seg view-seg" role="group" aria-label="${label}">${btn('list','☷','List')}${btn('grid','▦','Grid')}</div>`;
}
// My Subjects overview: the same subjects shown as a Grid (default, the familiar cards) or a List,
// with search and sort. The view is remembered for this browser session.
const SUBJECTS_VIEW_KEY='jasync-subjects-view';
function subjectsView(){let v='';try{v=sessionStorage.getItem(SUBJECTS_VIEW_KEY)||''}catch{}return v==='list'||v==='large'?v:'grid'}
function subjectInfo(s){
 const lessons=state.notes.subjects[s.id]?.notes||[];
 const edited=lessons.reduce((m,n)=>Math.max(m,n.updated||0),0);
 const openTasks=state.tasks.tasks.filter(t=>t.subject===s.id&&t.status!=='Done').length;
 const text=lessons.length?`${lessons.length} lesson${lessons.length===1?'':'s'} · Edited ${relTime(edited)}`:'No lessons yet';
 return {lessons:lessons.length,edited,openTasks,text};
}
function renderSubjects(){
 const root=$('#view-subjects');if(state.selectedSubject){renderNotebook();return}
 ensureTerms();
 const cur=state.settings.activeTerm;
 if(!termById(root.dataset.term))root.dataset.term=cur;
 const selId=root.dataset.term,sel=termById(selId);
 const view=subjectsView(),sort=root.dataset.ssort||'order',q=(root.dataset.sq||'').toLowerCase().trim();
 // Searching looks through every term, so notes from older years are easy to find again.
 const all=state.settings.subjects.map((s,i)=>({s,i,info:subjectInfo(s)})).filter(x=>q||x.s.term===selId);
 all.forEach(x=>{if(x.s.term!==selId)x.info.termTag=termLabel(termById(x.s.term))});
 const name=x=>x.s.name||'Unnamed subject';
 const visible=all.filter(x=>!q||(name(x)+' '+(x.s.prof||'')).toLowerCase().includes(q));
 const order={order:(a,b)=>a.i-b.i,az:(a,b)=>name(a).localeCompare(name(b),undefined,{sensitivity:'base'}),za:(a,b)=>name(b).localeCompare(name(a),undefined,{sensitivity:'base'}),recent:(a,b)=>b.info.edited-a.info.edited||a.i-b.i}[sort]||((a,b)=>a.i-b.i);
 const list=visible.sort(order);
 const selSubs=termSubjects(selId),selLessons=selSubs.reduce((n,s)=>n+(state.notes.subjects[s.id]?.notes||[]).length,0);
 let body;
 if(!selSubs.length&&!q)body=`<div class="notes-empty"><div class="notes-empty-icon" aria-hidden="true">📓</div><h3>No notebooks in this term yet</h3><p>Add one for each subject you're taking.</p><button class="primary" data-add-notebook>+ Add notebook</button></div>`;
 else if(!list.length)body=`<div class="notes-empty"><div class="notes-empty-icon" aria-hidden="true">🔎</div><h3>No notebooks found</h3><p>Nothing in any term matches that. Try a different word.</p></div>`;
 else if(view==='list')body=`<div class="note-list subject-list notes-view">${list.map(({s,i,info})=>`<div class="note-row subject-row" data-subject="${s.id}" role="button" tabindex="0" aria-label="Open ${esc(name({s}))} notebook" style="--subject-color:${subjectColor(s.id)}"><span class="subject-row-badge" aria-hidden="true">${subjectIcon(s)}</span><div class="note-row-main"><div class="note-row-title">${esc(name({s}))}${info.termTag?` <span class="term-tag">${esc(info.termTag)}</span>`:''}</div>${profLineHtml(s)}<div class="note-row-meta"><small>${info.text}</small></div></div><span class="pill">${info.openTasks} open task${info.openTasks===1?'':'s'}</span><button type="button" class="subject-row-delete" data-delete-notebook="${s.id}" aria-label="Delete ${esc(name({s}))} notebook" title="Delete notebook">🗑</button><span class="subject-row-go" aria-hidden="true">›</span></div>`).join('')}</div>`;
 else body=`${editingCovers?'<p class="edit-covers-hint">🎨 Tap a notebook to change its cover, or 🗑 to delete it.</p>':''}<div class="nb-shelf notes-view ${view==='large'?'is-large':''} ${editingCovers?'editing-covers':''}">${list.map(({s,i,info})=>notebookCoverCard(s,i,info)).join('')}</div>`;
 // Newest term first in the term picker.
 const termPick=`<select class="tk-select term-select" id="subjectsTerm" aria-label="School term">${[...state.settings.terms].reverse().map(t=>{const n=termSubjects(t.id).length;return `<option value="${esc(t.id)}" ${t.id===selId?'selected':''}>${esc(`${t.sticker||'📚'} ${termLabel(t)}${t.id===cur?' ⭐':''} · ${n} notebook${n===1?'':'s'}`)}</option>`}).join('')}<option value="__new">＋ New term…</option></select>`;
 const unnamed=sel.year==='This school year'&&sel.sem==='Current semester';
 root.innerHTML=`<div class="term-hero"><div class="term-hero-text"><span class="eyebrow">My notebooks</span><h2>Your school years, one <span class="nowrap">cozy shelf 📚</span></h2><p>Start a fresh set of notebooks every year or semester. Your older notes stay right here, safe and searchable.</p></div><button type="button" class="primary term-new-btn" data-new-term>✨ New school term</button><span class="term-hero-deco" aria-hidden="true">🌷 ✏️ 📒</span></div>
 <div class="term-pick-row"><label class="term-pick-label" for="subjectsTerm">School term</label>${termPick}<span class="term-pick-count">${state.settings.terms.length} term${state.settings.terms.length===1?"":"s"}</span></div>
 <div class="term-bar" style="--term-color:${termTint(sel)}"><span class="term-bar-sticker" aria-hidden="true">${sel.sticker||'📚'}</span><div class="term-bar-text"><span class="eyebrow">${selId===cur?'⭐ Current term':'📦 Past term · notes kept safe'}</span><h2>${esc(termLabel(sel))}</h2><small>${selSubs.length} notebook${selSubs.length===1?'':'s'} · ${selLessons} lesson${selLessons===1?'':'s'}</small></div><span class="grow"></span><div class="term-bar-actions">${selId!==cur?'<button type="button" class="ghost" data-make-current title="Tasks, Calendar and Flashcards will offer this term’s subjects">⭐ Make current</button>':''}<button type="button" class="ghost" data-edit-term>✏️ Edit term</button><button type="button" class="primary" data-add-notebook>+ Add notebook</button></div></div>
 ${unnamed?`<div class="term-tip">💡 Give this term a real name, like <b>3rd Year · 1st Sem</b>. Click <b>✏️ Edit term</b>.</div>`:''}
 <div class="toolbar subjects-controls"><input class="input" id="subjectsSearch" value="${esc(q)}" placeholder="Search notebooks in every term…" aria-label="Search notebooks"><select class="select" id="subjectsSort" aria-label="Sort notebooks"><option value="order" ${sort==='order'?'selected':''}>Your order</option><option value="az" ${sort==='az'?'selected':''}>A–Z</option><option value="za" ${sort==='za'?'selected':''}>Z–A</option><option value="recent" ${sort==='recent'?'selected':''}>Recently edited</option></select>${viewSwitchHtml('data-subjects-view',view,'Subjects view',true)}${view!=='list'?`<button type="button" class="ghost edit-covers-btn ${editingCovers?'active':''}" data-edit-covers aria-pressed="${editingCovers}" title="${editingCovers?'Done editing covers':'Edit notebook covers'}">${editingCovers?'✓ Done':'🎨 Edit covers'}</button>`:''}<span class="grow"></span><span class="pill">${q?`${list.length} found in all terms`:`${list.length} notebook${list.length===1?'':'s'}`}</span></div>${body}`;
}
// New / Edit school term: name the year and semester, pick a sticker, choose how many notebooks and name each one.
const TERM_STICKERS=['🌷','🌸','🍓','🧸','🐣','🌈','⭐','🍀','🦋','🐰','🍰','☁️','🌻','🐱','🎀','🍑','🐻','🌙'];
const TERM_TINTS=['#f2a3bd','#93c1ec','#f3c173','#b7a0e6','#86cdb0','#f1a283'];
const YEAR_IDEAS=['1st Year','2nd Year','3rd Year','4th Year','5th Year','Grade 11','Grade 12'];
const SEM_IDEAS=['1st Sem','2nd Sem','Summer','Midyear','1st Term','2nd Term','3rd Term'];
const MAX_TERM_NOTEBOOKS=20;
const termTint=t=>TERM_TINTS[Math.max(0,state.settings.terms.indexOf(t))%TERM_TINTS.length];
// A notebook with lessons, tasks, events or flashcards can be renamed but not removed from the term editor.
const subjectInUse=s=>!!((state.notes.subjects[s.id]?.notes||[]).length||stripHtml(state.notes.subjects[s.id]?.body).trim()||state.tasks.tasks.some(t=>t.subject===s.id)||state.calendar.events.some(e=>e.subject===s.id)||state.study.decks.some(d=>d.subjectId===s.id));
function termModal(term=null,{addOne=false}={}){
 const editing=!!term,base=editing?termSubjects(term.id):[],prev=activeTerm(),prevSubs=prev?termSubjects(prev.id):[];
 let sticker=term?.sticker||TERM_STICKERS[state.settings.terms.length%TERM_STICKERS.length];
 let rows=editing?base.map(s=>({id:s.id,name:s.name,icon:s.icon||'',prof:s.prof||'',cover:s.cover||'',coverColor:s.coverColor||'',locked:subjectInUse(s)})):Array.from({length:Math.min(12,prevSubs.length||6)},()=>({name:'',icon:'',prof:'',cover:'',coverColor:''}));
 if(addOne)rows.push({name:'',icon:'',prof:'',cover:'',coverColor:''});
 // The cover a row shows: its chosen one, else the default for where the notebook sits on the shelf.
 const rowCover=(r,i)=>{const at=r.id?state.settings.subjects.findIndex(x=>x.id===r.id):-1,idx=at>-1?at:state.settings.subjects.length+i;return coverOf({cover:r.cover,coverColor:r.coverColor},idx)};
 const coverPopHtml=(r,i)=>{const c=rowCover(r,i);return `<span class="cover-pop" role="group" aria-label="Notebook cover" hidden><span class="cover-pop-title">Cover design</span><span class="cover-designs">${COVER_DESIGNS.map(([k,n])=>`<button type="button" class="cover-design cover-${k} ${k===c.style?'active':''}" data-cover-design="${k}" style="--c:${c.color}" aria-pressed="${k===c.style}" title="${n}" aria-label="${n} cover"></button>`).join('')}</span><span class="cover-pop-title">Cover color</span><span class="cover-colors">${SUBJECT_COLORS.map(x=>`<button type="button" class="cover-color ${x===c.color?'active':''}" data-cover-color="${x}" style="background:${x}" aria-pressed="${x===c.color}" aria-label="Cover color ${x}"></button>`).join('')}<label class="cover-color cover-custom" title="Any color"><input type="color" data-cover-custom value="${c.color}" aria-label="Custom cover color"></label></span></span>`};
 const chips=(list,target)=>`<div class="idea-chips">${list.map(x=>`<button type="button" class="idea-chip" data-idea-for="${target}" data-idea="${esc(x)}">${esc(x)}</button>`).join('')}</div>`;
 openModal(editing?'✏️ Edit school term':'✨ New school term',`<div class="term-preview" id="termPreview"></div><div class="form-grid">
  <div class="field"><label for="tYear">Year name</label><input class="input" id="tYear" maxlength="40" value="${esc(term?.year||'')}" placeholder="e.g. 3rd Year" autocomplete="off">${chips(YEAR_IDEAS,'tYear')}</div>
  <div class="field"><label for="tSem">Semester name</label><input class="input" id="tSem" maxlength="40" value="${esc(term?.sem||'')}" placeholder="e.g. 1st Sem" autocomplete="off">${chips(SEM_IDEAS,'tSem')}</div>
  <div class="field full"><label id="tStickerLabel">Pick a sticker</label><div class="sticker-pick-row"><span class="emoji-pick"><button type="button" class="emoji-btn sticker-btn" data-term-sticker aria-haspopup="true" aria-expanded="false" aria-labelledby="tStickerLabel" title="Choose a sticker">${sticker}</button>${emojiPopHtml(sticker,false)}</span><small class="sticker-hint">Tap to choose from all the stickers and emojis</small></div></div>
  <div class="field full"><div class="nb-count-head"><label>How many notebooks?</label><div class="stepper"><button type="button" data-nb-step="-1" aria-label="One fewer notebook">−</button><output id="tCount" aria-live="polite"></output><button type="button" data-nb-step="1" aria-label="One more notebook">+</button></div></div><div class="nb-rows" id="nbRows"></div>${!editing&&prevSubs.length?`<button type="button" class="link-btn" id="reuseNames">↺ Reuse subject names from ${esc(termLabel(prev))}</button>`:''}</div>
  ${editing?'':`<label class="check-row"><input type="checkbox" id="tCurrent" checked><span>Make this my current term<small>Tasks, Calendar and Flashcards will offer these subjects. Older terms stay in My Subjects.</small></span></label>`}
 </div>`,`${editing&&state.settings.terms.length>1?'<button type="button" class="danger" id="deleteTerm" style="margin-right:auto">Delete term</button>':''}<button type="button" class="ghost" data-close>Cancel</button><button type="button" class="primary" id="saveTerm">${editing?'Save changes':'Create term 🎉'}</button>`);
 const modal=$('#modalRoot .modal');modal.classList.add('term-modal');
 const drawPreview=()=>{const y=$('#tYear').value.trim()||'Year name',se=$('#tSem').value.trim();$('#termPreview').innerHTML=`<span class="term-preview-sticker" aria-hidden="true">${sticker}</span><div class="term-preview-text"><b>${esc(y)}</b><small>${se?esc(se)+' · ':''}${rows.length} notebook${rows.length===1?'':'s'}</small></div><div class="term-preview-books" aria-hidden="true">${rows.slice(0,MAX_TERM_NOTEBOOKS).map((r,i)=>`<i style="--nb-color:${rowCover(r,i).color}"></i>`).join('')}</div>`};
 const drawRows=()=>{$('#tCount').textContent=rows.length;$('#nbRows').innerHTML=rows.map((r,i)=>`<div class="nb-row" style="--nb-color:${rowCover(r,i).color}"><span class="cover-pick"><button type="button" class="nb-mini-cover cover-${rowCover(r,i).style}" data-nb-cover="${i}" style="--c:${rowCover(r,i).color}" aria-haspopup="true" aria-expanded="false" aria-label="Choose a cover for notebook ${i+1}" title="Choose cover"><span>${i+1}</span></button>${coverPopHtml(r,i)}</span><span class="emoji-pick"><button type="button" class="emoji-btn" data-nb-icon="${i}" aria-haspopup="true" aria-expanded="false" aria-label="Choose an icon for notebook ${i+1}" title="Choose icon">${r.icon||subjectIcon({name:r.name})}</button>${emojiPopHtml(r.icon)}</span><input class="input nb-name" data-nb-row="${i}" value="${esc(r.name)}" placeholder="Subject ${i+1}" maxlength="60" aria-label="Notebook ${i+1} name"><input class="input nb-prof-input" data-nb-prof="${i}" value="${esc(r.prof)}" placeholder="Professor (optional)" maxlength="80" aria-label="Notebook ${i+1} professor" autocomplete="off">${r.locked?'<span class="nb-lock" title="Has notes or tasks, so it stays">🔒</span>':''}</div>`).join('');drawPreview()};
 // Redraw one row's cover button and picker after a choice (keeps the picker open).
 const refreshCover=(i,keepOpen)=>{const pick=$$('.cover-pick',modal)[i];if(!pick)return;const c=rowCover(rows[i],i),b=pick.querySelector('[data-nb-cover]');b.className=`nb-mini-cover cover-${c.style}`;b.style.setProperty('--c',c.color);pick.closest('.nb-row').style.setProperty('--nb-color',c.color);const wasUp=pick.querySelector('.cover-pop').classList.contains('ekb-up');pick.querySelector('.cover-pop').outerHTML=coverPopHtml(rows[i],i);const np=pick.querySelector('.cover-pop');if(keepOpen){np.hidden=false;np.classList.toggle('ekb-up',wasUp)}drawPreview()};
 modal.addEventListener('keydown',e=>{if(e.key!=='Escape')return;const open=$('.cover-pop:not([hidden])',modal);if(open){e.stopPropagation();e.preventDefault();open.hidden=true;open.previousElementSibling.setAttribute('aria-expanded','false');open.previousElementSibling.focus()}},true);
 modal.addEventListener('input',e=>{if(e.target.matches('[data-cover-custom]')){const i=+e.target.closest('.cover-pick').querySelector('[data-nb-cover]').dataset.nbCover;rows[i].coverColor=e.target.value;const c=rowCover(rows[i],i),pick=e.target.closest('.cover-pick'),b=pick.querySelector('[data-nb-cover]');b.style.setProperty('--c',c.color);pick.closest('.nb-row').style.setProperty('--nb-color',c.color);$$('.cover-design',pick).forEach(d=>d.style.setProperty('--c',c.color));$$('.cover-color',pick).forEach(d=>d.classList.remove('active'));drawPreview();return}
 const i=e.target.dataset.nbRow,p=e.target.dataset.nbProf;if(p!=null){rows[+p].prof=e.target.value;return}if(i!=null){rows[+i].name=e.target.value;if(!rows[+i].icon){const b=$(`[data-nb-icon="${i}"]`,modal);if(b)b.textContent=subjectIcon({name:rows[+i].name})}}else if(e.target.id==='tYear'||e.target.id==='tSem')drawPreview()});
 modal.addEventListener('click',e=>{
  // The shared picker code opens the pop; if it would be cut off at the bottom of the window, open it upward instead.
  const icBtn=e.target.closest('[data-nb-icon],[data-term-sticker]');if(icBtn)setTimeout(()=>{const pop=icBtn.nextElementSibling;if(!pop||pop.hidden)return;pop.classList.remove('ekb-up');let box=pop.parentElement;while(box&&box!==document.body&&!/(auto|scroll)/.test(getComputedStyle(box).overflowY))box=box.parentElement;const lim=(box&&box!==document.body?box.getBoundingClientRect().bottom:innerHeight),r=pop.getBoundingClientRect(),b=icBtn.getBoundingClientRect();if(r.bottom>lim&&b.top-r.height>(box&&box!==document.body?box.getBoundingClientRect().top:0))pop.classList.add('ekb-up')},0);
  const closeCovers=()=>$$('.cover-pop:not([hidden])',modal).forEach(p=>{p.hidden=true;p.previousElementSibling.setAttribute('aria-expanded','false')});
  const cvBtn=e.target.closest('[data-nb-cover]');
  if(cvBtn){const pop=cvBtn.nextElementSibling,open=pop.hidden;closeCovers();closeEmojiPops();pop.hidden=!open;cvBtn.setAttribute('aria-expanded',String(open));if(open){pop.classList.remove('ekb-up');let box=pop.parentElement;while(box&&box!==document.body&&!/(auto|scroll)/.test(getComputedStyle(box).overflowY))box=box.parentElement;const r2=pop.getBoundingClientRect(),bx=box&&box!==document.body?box.getBoundingClientRect():{top:0,bottom:innerHeight};if(r2.bottom>bx.bottom&&cvBtn.getBoundingClientRect().top-r2.height>bx.top)pop.classList.add('ekb-up');pop.querySelector('.cover-design.active')?.focus()}return}
  const cvDesign=e.target.closest('[data-cover-design]'),cvColor=e.target.closest('[data-cover-color]');
  if(cvDesign||cvColor){const pick=(cvDesign||cvColor).closest('.cover-pick'),i=+pick.querySelector('[data-nb-cover]').dataset.nbCover;if(cvDesign)rows[i].cover=cvDesign.dataset.coverDesign;else rows[i].coverColor=cvColor.dataset.coverColor;refreshCover(i,true);return}
  if(!e.target.closest('.cover-pop'))closeCovers();
  const tab=e.target.closest('[data-ekb-tab]');if(tab){const pop=tab.closest('.emoji-kb'),ci=+tab.dataset.ekbTab;$$('.ekb-tab',pop).forEach(b=>{const on=b===tab;b.classList.toggle('active',on);b.setAttribute('aria-selected',String(on))});$('.ekb-title',pop).textContent=EMOJI_SETS[ci].name;const g=$('.ekb-grid',pop);g.innerHTML=emojiGridHtml(ci);g.scrollTop=0;return}
  const pickIc=e.target.closest('[data-pick-icon]');if(pickIc&&pickIc.closest('.emoji-pick').querySelector('[data-term-sticker]')){const b=pickIc.closest('.emoji-pick').querySelector('[data-term-sticker]');sticker=pickIc.dataset.pickIcon||sticker;b.textContent=sticker;closeEmojiPops();b.focus();drawPreview();e.stopPropagation();return}
  if(pickIc){const b=pickIc.closest('.emoji-pick').querySelector('[data-nb-icon]'),r=rows[+b.dataset.nbIcon];r.icon=pickIc.dataset.pickIcon;b.textContent=r.icon||subjectIcon({name:r.name});closeEmojiPops();b.focus();e.stopPropagation();return}
  const idea=e.target.closest('[data-idea]');if(idea){$('#'+idea.dataset.ideaFor).value=idea.dataset.idea;drawPreview();return}
  const st=e.target.closest('[data-sticker]');if(st){sticker=st.dataset.sticker;$$('.sticker',modal).forEach(b=>{const on=b===st;b.classList.toggle('active',on);b.setAttribute('aria-pressed',String(on))});drawPreview();return}
  const step=e.target.closest('[data-nb-step]');
  if(step&&+step.dataset.nbStep>0){if(rows.length>=MAX_TERM_NOTEBOOKS)return toast(`Up to ${MAX_TERM_NOTEBOOKS} notebooks per term.`);rows.push({name:'',icon:'',prof:'',cover:'',coverColor:''});drawRows();$(`[data-nb-row="${rows.length-1}"]`,modal)?.focus();return}
  if(step){if(rows.length<=1)return toast('A term needs at least one notebook.');const i=rows.map(r=>!r.locked).lastIndexOf(true);if(i<0)return toast('These notebooks have notes or tasks, so they stay.');rows.splice(i,1);drawRows();return}
  if(e.target.id==='reuseNames'){rows=prevSubs.map(s=>({name:s.name,icon:s.icon||'',prof:'',cover:s.cover||'',coverColor:s.coverColor||''}));drawRows();return}
 });
 drawRows();
 setTimeout(()=>(addOne?$(`[data-nb-row="${rows.length-1}"]`,modal):$('#tYear'))?.focus(),0);
 $('#saveTerm').onclick=()=>{
  const year=$('#tYear').value.trim(),sem=$('#tSem').value.trim();
  if(!year){$('#tYear').focus();return toast('Give your year a name first.')}
  const makeCurrent=!editing&&$('#tCurrent').checked;
  const t=term||{id:uid('t'),created:Date.now()};
  Object.assign(t,{year,sem,sticker});
  if(!editing)state.settings.terms.push(t);
  const keep=new Set();
  const setExtras=(x,r)=>{if(r.icon)x.icon=r.icon;else delete x.icon;if(isCover(r.cover))x.cover=r.cover;else delete x.cover;if(isHex(r.coverColor))x.coverColor=r.coverColor;else delete x.coverColor;const pr=(r.prof||'').trim();if(pr)x.prof=pr;else delete x.prof};
  rows.forEach((r,i)=>{const nm=r.name.trim()||`Subject ${i+1}`,s=r.id&&state.settings.subjects.find(x=>x.id===r.id);if(s){s.name=nm;setExtras(s,r);keep.add(s.id)}else{const x={id:uid('s'),name:nm,term:t.id};setExtras(x,r);state.settings.subjects.push(x);keep.add(x.id)}});
  const gone=base.filter(s=>!keep.has(s.id));
  gone.forEach(s=>delete state.notes.subjects[s.id]);
  if(gone.length)state.settings.subjects=state.settings.subjects.filter(s=>!gone.includes(s));
  if(makeCurrent)state.settings.activeTerm=t.id;
  $('#view-subjects').dataset.term=t.id;$('#view-tasks').dataset.term=t.id;$('#view-tasks').dataset.sheet='all';
  syncSubjects();save();$('#modalRoot').innerHTML='';render();
  toast(editing?'Term updated ✨':`🎉 ${termLabel(t)} is ready!`);
 };
 const del=$('#deleteTerm');
 if(del)del.onclick=()=>{
  const subs=termSubjects(term.id),lessons=subs.reduce((n,s)=>n+(state.notes.subjects[s.id]?.notes||[]).length,0);
  confirmDelete({title:'Delete this term?',detail:`<b>${esc(termLabel(term))}</b> and its ${subs.length} notebook${subs.length===1?'':'s'} (${lessons} lesson${lessons===1?'':'s'}) will be deleted. Tasks and events stay, but lose their subject.`,confirmLabel:'Delete term',onCancel:()=>termModal(term),onConfirm:()=>{
   const ids=new Set(subs.map(s=>s.id));
   ids.forEach(id=>delete state.notes.subjects[id]);
   state.settings.subjects=state.settings.subjects.filter(s=>!ids.has(s.id));
   state.settings.terms=state.settings.terms.filter(x=>x!==term);
   if(state.settings.activeTerm===term.id)state.settings.activeTerm=null;// ensureTerms picks the newest
   $('#view-subjects').dataset.term='';
   syncSubjects();save();render();toast('Term deleted');
  }});
 };
}
document.addEventListener('click',e=>{
 if(!e.target.closest('#view-subjects'))return;
 const root=$('#view-subjects');
 const chip=e.target.closest('[data-term-chip]');if(chip){root.dataset.term=chip.dataset.termChip;root.dataset.sq='';renderSubjects();return}
 if(e.target.closest('[data-new-term]'))return termModal();
 if(e.target.closest('[data-edit-term]'))return termModal(termById(root.dataset.term));
 if(e.target.closest('[data-add-notebook]'))return termModal(termById(root.dataset.term),{addOne:true});
 if(e.target.closest('[data-make-current]')){const t=termById(root.dataset.term);if(t){state.settings.activeTerm=t.id;save();renderSubjects();toast(`⭐ ${termLabel(t)} is now your current term`)}}
});
function renderNotebook(){
 const s=state.settings.subjects.find(x=>x.id===state.selectedSubject);
 if(!s){state.selectedSubject=null;return renderSubjects()}
 const nb=state.notes.subjects[s.id]||{id:s.id,name:s.name,body:'',notes:[]};
 state.notes.subjects[s.id]=nb;
 const allNotes=nb.notes||[];
 // null = nothing chosen yet, so open the first lesson; '' = the lesson was closed on purpose (Close button).
 if(state.selectedNote==null&&allNotes.length)state.selectedNote=allNotes[0].id;
 const n=allNotes.find(x=>x.id===state.selectedNote);
 const root=$('#view-subjects');
 const lsort=root.dataset.lsort||'newest';
 const q=(root.dataset.lquery||'').toLowerCase().trim();
 const visible=allNotes.filter(x=>!q||((x.title||'')+' '+stripHtml(x.body)).toLowerCase().includes(q));
 const sorted=[...visible].sort((a,b)=>(b.pinned?1:0)-(a.pinned?1:0)||(lsort==='oldest'?1:-1)*((a.updated||0)-(b.updated||0)));
 const pinnedCount=sorted.filter(x=>x.pinned).length;
 const listHtml=sorted.length?sorted.map((x,i)=>`${i===0&&x.pinned?'<div class="list-divider">Pinned</div>':''}${pinnedCount>0&&i===pinnedCount&&!x.pinned?'<div class="list-divider">Other lessons</div>':''}<div class="note-item ${x.id===state.selectedNote?'active':''}" data-lesson="${x.id}" tabindex="0" role="button"><div class="note-item-row"><b>${esc(x.title||'Untitled lesson')}</b><button type="button" class="pin-btn ${x.pinned?'active':''}" data-pin-lesson="${x.id}" title="${x.pinned?'Unpin':'Pin note'}">${x.pinned?'★':'☆'}</button></div><small>${relTime(x.updated)}${x.page?' · Handwriting':''}${(x.attachments||[]).length?' · 📎 '+x.attachments.length:''}</small></div>`).join(''):`<div class="empty">${q?'No lessons match your search.':'No lessons yet.'}</div>`;
 root.innerHTML=`<div class="toolbar"><button class="ghost" data-back-subjects>← All subjects</button><span class="grow"></span><button type="button" class="danger nb-delete-btn" data-delete-notebook="${s.id}" aria-label="Delete notebook" title="Delete notebook"><span aria-hidden="true">🗑</span><span class="nb-delete-label"> Delete notebook</span></button><button class="primary" data-new-lesson>+ New lesson</button></div><div class="card notebook" style="--subject-color:${subjectColor(s.id)}"><aside class="notebook-side"><div class="eyebrow">Notebook · ${esc(termLabel(termById(s.term)))}</div><h2 style="margin:4px 0 4px;font-size:18px"><span class="nb-emoji" aria-hidden="true">${subjectIcon(s)}</span>${esc(s.name)}</h2><label class="nb-prof"><span aria-hidden="true">👤</span><input id="nbProf" data-prof-for="${s.id}" value="${esc(s.prof||'')}" placeholder="Add professor's name" aria-label="Professor for ${esc(s.name)}" autocomplete="off"></label><input class="input" id="lessonSearch" value="${esc(q)}" placeholder="Search this notebook…"><select class="select" id="lessonSort" style="margin-top:8px;width:100%"><option value="newest" ${lsort==='newest'?'selected':''}>Newest first</option><option value="oldest" ${lsort==='oldest'?'selected':''}>Oldest first</option></select><div id="lessonList">${listHtml}</div></aside><div class="notebook-main">${n?`<div class="notebook-top"><span class="pill">Lesson note</span><span class="grow"></span></div><div class="note-sheet"><div class="lesson-head"><input class="note-editor-title" id="lessonTitle" value="${esc(n.title||'')}" placeholder="Lesson title" aria-label="Lesson title"><div class="lesson-meta"><span class="note-edited">${n.updated?'Last edited '+relTime(n.updated):''}</span><span class="note-save-status" role="status"></span></div><div class="lesson-actions"><button type="button" class="lesson-action lesson-cards" data-make-cards title="${state.study.decks.some(d=>d.lessonId===n.id)?'Open this lesson’s flashcards (adds cards for anything new)':'Make flashcards and a quiz from this lesson'}"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="7" width="14" height="12" rx="2"/><path d="M7 7V6a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-2"/></svg><span>Flashcards</span></button>${pdfButtonHtml('lesson')}<button type="button" class="lesson-action lesson-pin ${n.pinned?'active':''}" id="lessonPin" aria-pressed="${n.pinned?'true':'false'}" title="${n.pinned?'Unpin lesson':'Pin lesson'}">${pinLabelHtml(n.pinned)}</button><button type="button" class="lesson-action lesson-delete" data-delete-lesson aria-label="Delete lesson" title="Delete lesson">${TRASH_ICON}</button></div></div>${editorToolbarHtml('lesson')}<div class="note-editor" id="lessonBody" contenteditable="true" data-placeholder="Write your lesson discussion here… key concepts, examples, questions, formulas and reminders.">${n.body||''}</div>${attachmentsHtml(n,'lesson')}</div><div class="lesson-foot"><button type="button" class="ghost" data-close-lesson>Close</button><button type="button" class="primary save-note-btn" data-save-lesson title="Save (Ctrl+S)">Save</button></div>`:`<div class="empty" style="margin-top:120px">${allNotes.length?'Choose a lesson from the list to read or edit it.':'Click <b>+ New lesson</b> to start taking notes.'}</div>`}</div></div>`;
 hydrateImages($('#lessonBody'));setupPage('lesson');
}
function newLesson(page=false){const s=state.settings.subjects.find(x=>x.id===state.selectedSubject);const nb=state.notes.subjects[s.id]||{id:s.id,name:s.name,notes:[]};nb.notes??=[];const n={id:uid('n'),title:'New lesson',body:'',...(page?{page:true}:{}),pinned:false,attachments:[],created:Date.now(),updated:Date.now()};nb.notes.unshift(n);state.notes.subjects[s.id]=nb;state.selectedNote=n.id;const root=$('#view-subjects');if(root)root.dataset.lquery='';save();renderNotebook();if(!page)setTimeout(()=>$('#lessonTitle')?.focus(),0)}
function markEditedNow(){document.querySelectorAll('.note-edited').forEach(x=>x.textContent='Last edited just now')}
async function saveLesson(){
  const s=state.notes.subjects[state.selectedSubject],n=s?.notes?.find(x=>x.id===state.selectedNote);
  const btn=$('[data-save-lesson]');if(!n||!btn||btn.disabled)return;
  // Take the editor's current contents in case the last keystroke has not fired an input event yet.
  const title=$('#lessonTitle'),body=$('#lessonBody');if(title)n.title=title.value;if(body)n.body=editorBodyHtml(body);
  n.updated=Date.now();
  btn.disabled=true;btn.textContent='Saving…';
  const ok=await saveNow();
  renderNotebook();
  const again=$('[data-save-lesson]');
  if(again&&ok){again.textContent='✓ Saved';again.classList.add('is-saved');setTimeout(()=>{if(again.isConnected){again.textContent='Save';again.classList.remove('is-saved')}},1600)}
  if(ok)toast('Lesson saved');
}
/* ---- Shared Pin / Delete pieces for lesson notes and general notes ---- */
const TRASH_ICON='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3"/></svg>';
const pinLabelHtml=pinned=>`<span aria-hidden="true">${pinned?'★':'☆'}</span>${pinned?'Pinned':'Pin'}`;
const deleteDetail=(n,fallback)=>{const files=(n.attachments||[]).length;return `“${esc(n.title||fallback)}”${files?` and its ${files} attached file${files>1?'s':''}`:''} will be permanently removed.`};
// Deleting is permanent, so ask first. Focus starts on Cancel; Escape, × and the backdrop also cancel.
function confirmDelete({title,detail,confirmLabel,onConfirm,onCancel}){
  openModal(title,
    `<p class="confirm-text">This action cannot be undone.</p><p class="confirm-detail">${detail}</p>`,
    `<button type="button" class="ghost" data-close>Cancel</button><button type="button" class="danger-solid" id="confirmDelete">${confirmLabel}</button>`);
  const root=$('#modalRoot'),modal=root.querySelector('.modal'),backdrop=$('#backdrop');
  modal.classList.add('modal-confirm');modal.setAttribute('role','alertdialog');modal.setAttribute('aria-modal','true');
  modal.querySelector('.modal-head h2').id='confirmDeleteTitle';modal.setAttribute('aria-labelledby','confirmDeleteTitle');
  modal.querySelector('.modal-head [data-close]').setAttribute('aria-label','Cancel');
  let settled=false;
  const finish=()=>{settled=true;document.removeEventListener('keydown',onKey)};
  const onKey=e=>{if(!modal.isConnected)return finish();if(e.key==='Escape'){e.preventDefault();finish();root.innerHTML='';onCancel?.()}};
  document.addEventListener('keydown',onKey);
  // openModal already clears the dialog for Cancel, × and the backdrop; this adds the cancel callback.
  backdrop.addEventListener('click',e=>{if(!settled&&(e.target===backdrop||e.target.closest('[data-close]'))){finish();setTimeout(()=>onCancel?.(),0)}});
  $('#confirmDelete').onclick=()=>{finish();root.innerHTML='';onConfirm()};
  setTimeout(()=>modal.querySelector('.modal-foot [data-close]')?.focus(),0);
}
// Delete one notebook (from its cover, its list row or inside it): its lessons and attachments go;
// tasks, events and flashcard decks stay but lose the subject, as when a whole term is deleted.
function confirmDeleteNotebook(id,opener){
  const s=state.settings.subjects.find(x=>x.id===id);if(!s)return;
  if(termSubjects(s.term).length<=1)return toast('A term needs at least one notebook. To remove it, delete the term instead.');
  const nb=state.notes.subjects[id],lessons=(nb?.notes||[]).length;
  const tasks=state.tasks.tasks.filter(t=>t.subject===id).length,events=state.calendar.events.filter(e=>e.subject===id).length,decks=state.study.decks.filter(d=>d.subjectId===id).length;
  const plural=(n,w)=>`${n} ${w}${n===1?'':'s'}`;
  const kept=[tasks&&plural(tasks,'task'),events&&plural(events,'event'),decks&&plural(decks,'flashcard deck')].filter(Boolean);
  confirmDelete({
    title:'Delete this notebook?',
    detail:`<b>${esc(s.name||'Unnamed subject')}</b>${lessons?` and its ${plural(lessons,'lesson')}`:''} will be deleted.${kept.length?` Its ${kept.join(', ')} will stay, but without a subject.`:''}`,
    confirmLabel:'Delete notebook',
    onCancel:()=>opener?.isConnected&&opener.focus(),
    onConfirm:()=>{
      // Default covers and colours go by place in the list: keep every later notebook looking as it does now.
      const at=state.settings.subjects.indexOf(s);
      state.settings.subjects.slice(at+1).forEach((x,k)=>{const i=at+1+k,c=coverOf(x,i);if(!isCover(x.cover))x.cover=c.style;if(!isHex(x.coverColor))x.coverColor=c.color;if(!isHex(x.tagColor))x.tagColor=SUBJECT_COLORS[i%8]});
      (nb?.notes||[]).forEach(n=>(n.attachments||[]).forEach(a=>deleteAttachmentCopies(a.id)));
      delete state.notes.subjects[id];
      state.settings.subjects=state.settings.subjects.filter(x=>x.id!==id);
      state.tasks.tasks.forEach(t=>{if(t.subject===id)t.subject=''});
      state.calendar.events.forEach(e=>{if(e.subject===id)e.subject=''});
      state.study.decks.forEach(d=>{if(d.subjectId===id)d.subjectId=''});
      if(state.selectedSubject===id){state.selectedSubject=null;state.selectedNote=null}
      syncSubjects();save();render();toast('Notebook deleted');
    }
  });
}
function confirmDeleteLesson(){
  const s=state.notes.subjects[state.selectedSubject],n=s?.notes?.find(x=>x.id===state.selectedNote);if(!n)return;
  const opener=$('[data-delete-lesson]');
  confirmDelete({
    title:'Delete this lesson?',detail:deleteDetail(n,'Untitled lesson'),confirmLabel:'Delete lesson',
    onCancel:()=>opener?.focus(),
    onConfirm:()=>{
      s.notes=s.notes.filter(x=>x.id!==n.id);
      if(state.selectedNote===n.id)state.selectedNote=s.notes[0]?.id||null;
      (n.attachments||[]).forEach(a=>deleteAttachmentCopies(a.id));
      save();renderNotebook();toast('Lesson deleted');
    }
  });
}
// Notes can be shown as a List (default) or a Grid. Both views draw the same general notes after the same
// search and sort; only the layout differs. The chosen view is remembered for this browser session.
const NOTES_VIEW_KEY='jasync-notes-view';
function notesView(){let v='';try{v=sessionStorage.getItem(NOTES_VIEW_KEY)||''}catch{}return v==='grid'?'grid':'list'}
function renderNotes(){
 const root=$('#view-notes');
 const sort=root.dataset.sort||'newest';
 const q=(root.dataset.q||'').toLowerCase().trim();
 const view=notesView();
 const all=[...(state.notes.general||[])];
 const visible=all.filter(n=>!q||((n.title||'')+' '+stripHtml(n.body)).toLowerCase().includes(q));
 const byTitle=(a,b)=>(a.title||'Untitled').localeCompare(b.title||'Untitled',undefined,{sensitivity:'base'});
 const order={newest:(a,b)=>(b.updated||0)-(a.updated||0),oldest:(a,b)=>(a.updated||0)-(b.updated||0),az:byTitle,za:(a,b)=>byTitle(b,a)}[sort]||((a,b)=>(b.updated||0)-(a.updated||0));
 // Pinned notes always come first, in every view and sort order.
 const list=visible.sort((a,b)=>(b.pinned?1:0)-(a.pinned?1:0)||order(a,b));
 const docIcon='<svg class="note-doc-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/></svg>';
 const pinBtn=n=>`<button type="button" class="pin-btn ${n.pinned?'active':''}" data-pin-general="${n.id}" title="${n.pinned?'Unpin note':'Pin note'}" aria-label="${n.pinned?'Unpin':'Pin'} ${esc(n.title||'Untitled')}" aria-pressed="${n.pinned?'true':'false'}">${n.pinned?'★':'☆'}</button>`;
 const meta=n=>`<small>Edited ${relTime(n.updated)}</small>${n.page?'<small>Handwriting</small>':''}${n.pinned?'<span class="note-pinned-badge">📌 Pinned</span>':''}${(n.attachments||[]).length?`<small>📎 ${n.attachments.length}</small>`:''}`;
 const open=n=>`data-general="${n.id}" role="button" tabindex="0" aria-label="Open note ${esc(n.title||'Untitled')}"`; let body;
 if(!all.length)body=`<div class="notes-empty"><div class="notes-empty-icon" aria-hidden="true">📝</div><h3>No notes yet</h3><p>Start capturing your lessons, ideas, and study notes here.</p><button type="button" class="primary" data-new-general>Create your first note</button></div>`;
 else if(!list.length)body=`<div class="notes-empty"><div class="notes-empty-icon" aria-hidden="true">🔎</div><h3>No notes found</h3><p>Try a different search term.</p></div>`;
 else if(view==='grid')body=`<div class="note-board notes-view">${list.map(n=>`<div class="note-card ${n.pinned?'pinned':''}" ${open(n)}><div class="note-card-top"><div class="note-card-title">${docIcon}${esc(n.title||'Untitled')}</div>${pinBtn(n)}</div><div class="note-card-foot">${meta(n)}</div></div>`).join('')}</div>`;
 else body=`<div class="note-list notes-view">${list.map(n=>`<div class="note-row ${n.pinned?'pinned':''}" ${open(n)}><span class="note-row-icon">${docIcon}</span><div class="note-row-main"><div class="note-row-title">${esc(n.title||'Untitled')}</div><div class="note-row-meta">${meta(n)}</div></div>${pinBtn(n)}</div>`).join('')}</div>`;
 root.innerHTML=`<div class="notes-top"><div class="notes-top-title"><h2>General notes</h2><span class="pill">${list.length} note${list.length===1?'':'s'}</span></div><div class="notes-controls"><input class="input" id="notesSearch" value="${esc(q)}" placeholder="Search notes…" aria-label="Search notes"><select class="select" id="notesSort" aria-label="Sort notes"><option value="newest" ${sort==='newest'?'selected':''}>Newest first</option><option value="oldest" ${sort==='oldest'?'selected':''}>Oldest first</option><option value="az" ${sort==='az'?'selected':''}>A–Z</option><option value="za" ${sort==='za'?'selected':''}>Z–A</option></select>${viewSwitchHtml('data-notes-view',view,'Notes view')}<button class="primary" data-new-general>+ New note</button></div></div>${body}`;
}
function finalizeGeneralNote(){
 const n=currentGeneralNote; if(!n)return;
 const empty=!(n.title||'').trim()&&!stripHtml(n.body||'').trim()&&!/<img/i.test(n.body||'')&&!(n.attachments||[]).length&&!n.ink;
 if(empty){state.notes.general=(state.notes.general||[]).filter(x=>x.id!==n.id);save()}
 currentGeneralNote=null;
 render();
}
function generalModal(n=null,page=false){
 const isNew=!n;
 if(isNew){state.notes.general??=[];n={id:uid('g'),title:'',body:'',...(page?{page:true}:{}),pinned:false,attachments:[],created:Date.now(),updated:Date.now()};state.notes.general.push(n);save()}
 currentGeneralNote=n;
 openModal(isNew?'New note':'Edit note',
  `<div class="field note-sheet"><div class="lesson-head"><input class="note-editor-title" id="gnTitle" value="${esc(n.title||'')}" placeholder="Note title" aria-label="Note title"><div class="lesson-meta"><span class="note-edited">${n.updated?'Last edited '+relTime(n.updated):''}</span><span class="note-save-status" role="status"></span></div><div class="lesson-actions">${pdfButtonHtml('gn')}<button type="button" class="lesson-action lesson-pin ${n.pinned?'active':''}" id="gnPin" aria-pressed="${n.pinned?'true':'false'}" title="${n.pinned?'Unpin note':'Pin note'}">${pinLabelHtml(n.pinned)}</button><button type="button" class="lesson-action lesson-delete" id="deleteGeneral" aria-label="Delete note" title="Delete note">${TRASH_ICON}</button></div></div>${editorToolbarHtml('gn')}<div class="note-editor" id="gnBody" contenteditable="true" data-placeholder="Write anything… reminders, checklists, ideas.">${n.body||''}</div>${attachmentsHtml(n,'gn')}</div>`,
  `<button class="ghost" data-close>Close</button><button class="primary save-note-btn" id="saveGeneral" title="Save (Ctrl+S)">Save</button>`
 );
 $('#saveGeneral').onclick=async e=>{
  const btn=e.currentTarget,title=$('#gnTitle'),body=$('#gnBody');
  if(title)n.title=title.value;if(body)n.body=editorBodyHtml(body);
  const empty=!(n.title||'').trim()&&!stripHtml(n.body||'').trim()&&!/<img/i.test(n.body||'')&&!(n.attachments||[]).length&&!n.ink;
  btn.disabled=true;btn.textContent='Saving…';
  n.updated=Date.now();
  finalizeGeneralNote();
  const ok=await saveNow();
  $('#modalRoot').innerHTML='';
  if(empty)toast('Empty note discarded');else if(ok)toast('Note saved');
 };
 const pinBtn=$('#gnPin');
 pinBtn.onclick=()=>{n.pinned=!n.pinned;n.updated=Date.now();save();pinBtn.classList.toggle('active',n.pinned);pinBtn.title=n.pinned?'Unpin note':'Pin note';pinBtn.setAttribute('aria-pressed',String(n.pinned));pinBtn.innerHTML=pinLabelHtml(n.pinned)};
 // The confirmation replaces this popup; Cancel reopens the note (it is autosaved, so nothing is lost).
 $('#deleteGeneral').onclick=()=>confirmDelete({
  title:'Delete this note?',detail:deleteDetail(n,'Untitled note'),confirmLabel:'Delete note',
  onCancel:()=>{generalModal(n);setTimeout(()=>$('#deleteGeneral')?.focus(),0)},
  onConfirm:()=>{
   state.notes.general=(state.notes.general||[]).filter(x=>x.id!==n.id);
   (n.attachments||[]).forEach(a=>deleteAttachmentCopies(a.id));
   save();
   currentGeneralNote=null;
   render();
   toast('Note deleted');
  }
 });
 $('#modalRoot .modal').classList.add('note-modal');
 hydrateImages($('#gnBody'));setupPage('gn');
 $('#backdrop').addEventListener('click',e=>{if(e.target.id==='backdrop'||e.target.closest('[data-close]'))finalizeGeneralNote()});
 setTimeout(()=>$('#gnTitle')?.focus(),0);
}
/* ---- Study: flashcard decks made from lessons, flip-card practice and multiple-choice quizzes ----
   state.study.decks: [{id,subjectId,lessonId,title,created,updated,cards:[{id,q,a,kind,box,right,wrong,seen}]}]
   kind: 'def' (term → meaning), 'cloze' (fill in the blank), 'list' (points under a heading), 'manual'.
   Progress: "Got it" or a right quiz answer moves a card up a box (0–5); "Again" or a wrong answer sends it back
   to 0. Practice and quizzes start with the lowest boxes, so missed cards keep coming back until they stick. */
const MASTERED_BOX=3;
const CARD_KIND={def:'Define',cloze:'Fill in the blank',list:'List',manual:'Question'};
let studySession=null;// {deckId,mode:'cards'|'quiz',...} while practising
const shuffle=a=>{a=[...a];for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
const cleanText=t=>String(t||'').replace(/\s+/g,' ').trim();
const deckById=id=>state.study.decks.find(d=>d.id===id);
const deckLesson=d=>state.notes.subjects[d.subjectId]?.notes?.find(n=>n.id===d.lessonId)||null;
const deckStats=d=>{const c=d.cards||[];return {total:c.length,mastered:c.filter(x=>(x.box||0)>=MASTERED_BOX).length,review:c.filter(x=>(x.seen||0)>0&&!(x.box||0)).length}};
// Weakest cards first; cards in the same box come in a random order.
const weakFirst=cards=>shuffle(cards).sort((a,b)=>(a.box||0)-(b.box||0));

// Reads a lesson and turns it into cards: bold terms and "Term – definition" / "Term: definition" lines,
// sentences with a bold word (fill in the blank), lists under a heading or a line ending in ":", and
// two-column tables. Handles notes typed straight into the editor (bare text, <div> lines, <br> breaks).
// Quote boxes usually hold reminders, so only their bold words (fill in the blank) are used.
function cardsFromLesson(html,lessonTitle=''){
 const root=document.createElement('div');root.innerHTML=html||'';
 root.querySelectorAll('img,script,style,.attach-panel').forEach(x=>x.remove());
 const BLOCK=new Set(['P','DIV','LI','UL','OL','TABLE','BLOCKQUOTE','H1','H2','H3','H4','H5','H6','PRE']);
 // Wrap loose text at the top level (the editor's first line) so it is read like any other line.
 let run=null;[...root.childNodes].forEach(n=>{if(n.nodeType===1&&BLOCK.has(n.tagName)){run=null;return}if(!run){run=document.createElement('p');root.insertBefore(run,n)}run.appendChild(n)});
 const out=[],seen=new Set();
 const add=(q,a,kind)=>{q=cleanText(q);a=kind==='list'?String(a).trim():cleanText(a);if(q.length<2||a.length<2||q.length>300||a.length>700)return;const k=q.toLowerCase();if(seen.has(k))return;seen.add(k);out.push({q,a,kind})};
 const DEF=/^(.{2,80}?)\s*(?::|：|\s[–—-]\s|\s=\s)\s*(.{3,})$/;
 const LEAD=/^\s*(?:[:：=–—-]|is\b|are\b|refers to\b|means\b)?\s*/i;
 const line=(html,quote)=>{
  const d=document.createElement('div');d.innerHTML=html;d.querySelectorAll('ul,ol').forEach(x=>x.remove());
  const text=cleanText(d.textContent);if(text.length<4)return;
  const bolds=[...d.querySelectorAll('b,strong')].map(b=>cleanText(b.textContent)).filter(t=>t.length>=2&&t.length<=60);
  const first=bolds[0];
  if(!quote&&first&&text.startsWith(first)){const rest=text.slice(first.length).replace(LEAD,'');if(rest.length>=3&&!/[?？]$/.test(rest)){add(first.replace(/[:：]$/,''),rest,'def');return}}
  const m=DEF.exec(text);
  if(!quote&&m&&m[1].split(' ').length<=8&&!/[.?!]$/.test(m[1])&&!/[?？]$/.test(m[2])){add(m[1],m[2],'def');return}
  if(text.length>=25)bolds.forEach(b=>{const i=text.indexOf(b);if(i>-1)add(text.slice(0,i)+'_____'+text.slice(i+b.length),b,'cloze')});
 };
 // Lines: every block with no blocks inside it, split at <br>.
 [...root.querySelectorAll('p,div,li,blockquote')].filter(el=>!el.closest('table')&&!el.querySelector('p,div,blockquote,table')).forEach(el=>{
  const c=el.cloneNode(true);c.querySelectorAll('ul,ol').forEach(x=>x.remove());
  const quote=!!el.closest('blockquote');c.innerHTML.split(/<br\s*\/?>/i).forEach(h=>line(h,quote));
 });
 // Lists under a heading, a line ending in ":", or a parent list item.
 root.querySelectorAll('ul,ol').forEach(list=>{
  const items=[...list.children].filter(li=>li.tagName==='LI').map(li=>{const c=li.cloneNode(true);c.querySelectorAll('ul,ol').forEach(x=>x.remove());return cleanText(c.textContent)}).filter(Boolean);
  if(items.length<2)return;
  let head='',prev=list.previousElementSibling;
  while(prev&&!cleanText(prev.textContent))prev=prev.previousElementSibling;
  if(list.parentElement?.tagName==='LI'){const c=list.parentElement.cloneNode(true);c.querySelectorAll('ul,ol').forEach(x=>x.remove());head=cleanText(c.textContent)}
  else if(prev&&/^H[1-6]$/.test(prev.tagName))head=cleanText(prev.textContent);
  else if(prev){const d=document.createElement('div');d.innerHTML=prev.innerHTML.split(/<br\s*\/?>/i).filter(x=>cleanText(x.replace(/<[^>]*>/g,''))).pop()||'';const t=cleanText(d.textContent);if(/[:：]$/.test(t))head=t}
  head=head.replace(/[:：]\s*$/,'');
  // A short heading like "Steps" gets the lesson's name so the card makes sense on its own.
  if(head&&head.split(' ').length<=2&&cleanText(lessonTitle))head+=` (${cleanText(lessonTitle)})`;
  if(head)add(head,items.map((t,i)=>(list.tagName==='OL'?`${i+1}. `:'• ')+t).join('\n'),'list');
 });
 // Two-column tables: first column → second column.
 root.querySelectorAll('tr').forEach(tr=>{const cells=[...tr.children];if(cells.length===2&&!cells.every(c=>c.tagName==='TH'))add(cells[0].textContent,cells[1].textContent,'def')});
 return out.slice(0,80);
}
const newCard=(q,a,kind='manual')=>({id:uid('c'),q,a,kind,box:0,right:0,wrong:0,seen:0});
// Creates the lesson's deck, or adds only the cards it doesn't have yet (edits and progress are kept).
function syncDeckFromLesson(subjectId,lesson,html){
 let deck=state.study.decks.find(d=>d.lessonId===lesson.id);
 const made=cardsFromLesson(html??lesson.body,lesson.title);
 if(!deck){deck={id:uid('d'),subjectId,lessonId:lesson.id,title:cleanText(lesson.title)||'Untitled lesson',created:Date.now(),updated:Date.now(),cards:[]};state.study.decks.unshift(deck)}
 const have=new Set(deck.cards.map(c=>cleanText(c.q).toLowerCase()));
 const fresh=made.filter(c=>!have.has(c.q.toLowerCase())).map(c=>newCard(c.q,c.a,c.kind));
 deck.cards.push(...fresh);deck.updated=Date.now();
 return {deck,added:fresh.length};
}
function openDeck(id){studySession=null;$('#view-study').dataset.deck=id||'';if(state.view==='study')renderStudy();else setView('study')}
// How to turn a lesson into a deck and which ways of writing notes become cards (matches cardsFromLesson).
const studyGuideHtml=open=>`<details class="card study-guide" data-study-guide ${open?'open':''}><summary>📥 How to import a lesson from your notebooks</summary><div class="study-guide-body">
 <ol class="study-guide-steps"><li>Go to <b>My Subjects</b>, open the subject’s notebook, then open (or write) the lesson.</li><li>Write the parts you want to study in one of the formats below.</li><li>Click <b>Flashcards</b> at the top of the lesson. A deck is made and opens here in <b>Study</b>.</li><li>Added more to the lesson later? Open its deck and click <b>↻ Update from lesson</b>. Only the new cards are added, and your progress is kept.</li></ol>
 <h4>Formats that become cards</h4>
 <div class="study-guide-grid">
  <div><b>Term – meaning</b><p>One per line. Put a dash with a space on both sides, a colon, or an equals sign between them.</p><code>Photosynthesis – how plants make food from sunlight<br>Osmosis: water moving through a membrane<br>H2O = water</code><span>Front: the term · Back: the meaning</span></div>
  <div><b>Bold term at the start</b><p>Make the term <b>bold</b> and write its meaning after it on the same line.</p><code><b>Mitochondria</b> is the powerhouse of the cell</code><span>Front: Mitochondria · Back: the powerhouse of the cell</span></div>
  <div><b>Bold word in a sentence</b><p>Bold the key word in a full sentence to make a fill-in-the-blank card.</p><code>The capital of France is <b>Paris</b>.</code><span>Front: The capital of France is _____. · Back: Paris</span></div>
  <div><b>Heading + bullet or numbered list</b><p>Put a list (2 or more items) under a heading, or under a line that ends with “:”.</p><code>Parts of a cell:<br>• Nucleus<br>• Cytoplasm<br>• Cell membrane</code><span>Front: Parts of a cell · Back: the whole list</span></div>
  <div><b>Two-column table</b><p>Insert a table with 2 columns: the term on the left, the meaning on the right.</p><code>Nucleus | Holds the cell’s DNA<br>Ribosome | Makes proteins</code><span>One card per row</span></div>
 </div>
 <p class="study-guide-note"><b>Tips:</b> keep the term short (8 words or fewer) and don’t end it with a period. Lines that end with “?” aren’t turned into definitions. Pictures and attachments are skipped, and inside quote boxes only bold words are used. After importing you can still edit, delete or add cards yourself.</p>
</div></details>`;
const noCardsTip='Tip: make key terms <b>bold</b>, or write lines like “Term – meaning”, then update the deck.';

// Quiz: up to 10 questions, weakest cards first. Wrong options come from the deck's other answers of the
// same sort (meanings with meanings, terms with terms, lists with lists).
function buildQuiz(deck){
 const cards=deck.cards.filter(c=>cleanText(c.q)&&cleanText(c.a));
 const meanings=cards.filter(c=>c.kind==='def'||c.kind==='manual').map(c=>c.a);
 const terms=[...cards.filter(c=>c.kind==='def').map(c=>c.q),...cards.filter(c=>c.kind==='cloze').map(c=>c.a)];
 const lists=cards.filter(c=>c.kind==='list').map(c=>c.a);
 const pickWrong=(pool,right)=>shuffle([...new Set(pool.map(cleanText))].filter(x=>x&&x.toLowerCase()!==cleanText(right).toLowerCase())).slice(0,3);
 const qs=[];
 for(const c of weakFirst(cards)){
  if(qs.length>=10)break;
  let q=null;
  if(c.kind==='cloze')q={label:'Fill in the blank',prompt:c.q,right:c.a,wrong:pickWrong(terms,c.a)};
  else if(c.kind==='list')q={label:'Which list is it?',prompt:c.q,right:c.a,wrong:pickWrong(lists,c.a)};
  else if(c.kind==='def'&&Math.random()<.4&&terms.length>2)q={label:'Which term matches?',prompt:c.a,right:c.q,wrong:pickWrong(terms,c.q)};
  else q={label:c.kind==='def'?'What does it mean?':'Question',prompt:c.q,right:c.a,wrong:pickWrong(meanings,c.a)};
  if(!q.wrong.length)continue;
  qs.push({cardId:c.id,label:q.label,prompt:q.prompt,right:q.right,options:shuffle([q.right,...q.wrong])});
 }
 return qs;
}
function startCards(deckId,onlyIds){
 const d=deckById(deckId);if(!d)return;
 const pool=onlyIds?d.cards.filter(c=>onlyIds.includes(c.id)):d.cards;
 if(!pool.length){toast('Add some cards to this deck first');return}
 studySession={deckId,mode:'cards',queue:weakFirst(pool).map(c=>c.id),pos:0,flipped:false,got:0,missed:[],tries:{}};
 openStudySession();
}
function startQuiz(deckId){
 const d=deckById(deckId);if(!d)return;
 const qs=buildQuiz(d);
 if(!qs.length){toast('A quiz needs at least 2 cards of the same kind');return}
 studySession={deckId,mode:'quiz',qs,pos:0,picked:null,score:0,missed:[]};
 openStudySession();
}
function openStudySession(){if(state.view==='study')renderStudy();else setView('study');setTimeout(()=>$('#view-study .study-focus')?.focus(),0)}
const flipActionsHtml=flipped=>flipped?`<button type="button" class="again-btn" data-card-again><b>Again</b><small>1 · ←</small></button><button type="button" class="got-btn" data-card-got><b>Got it</b><small>2 · →</small></button>`:`<button type="button" class="primary" data-flip>Show answer <small>Space</small></button>`;
// Turns the card over in place (not a re-render) so the flip animation plays.
function flipCard(){
 const s=studySession;if(!s||s.mode!=='cards')return;
 s.flipped=!s.flipped;
 const fc=$('#view-study .flipcard'),acts=$('#view-study .flip-actions');
 if(!fc||!acts)return renderStudy();
 fc.classList.toggle('flipped',s.flipped);fc.setAttribute('aria-pressed',String(s.flipped));
 fc.setAttribute('aria-label',s.flipped?'Answer shown. Press Space to see the front.':'Press Space to show the answer.');
 acts.innerHTML=flipActionsHtml(s.flipped);fc.focus();
}
function answerCard(got){
 const s=studySession,d=deckById(s?.deckId);if(!s||s.mode!=='cards'||!d)return;
 const c=d.cards.find(x=>x.id===s.queue[s.pos]);
 if(c){
  c.seen=(c.seen||0)+1;
  const first=!s.tries[c.id];s.tries[c.id]=(s.tries[c.id]||0)+1;
  if(got){c.box=Math.min((c.box||0)+1,5);c.right=(c.right||0)+1;if(first)s.got++}
  else{c.box=0;c.wrong=(c.wrong||0)+1;if(!s.missed.includes(c.id))s.missed.push(c.id);if(s.tries[c.id]<3)s.queue.splice(Math.min(s.pos+4,s.queue.length),0,c.id)}
  d.updated=Date.now();save();
 }
 s.pos++;s.flipped=false;renderStudy();$('#view-study .study-focus')?.focus();
}
function answerQuiz(i){
 const s=studySession,d=deckById(s?.deckId);if(!s||s.mode!=='quiz'||s.picked!=null||!d)return;
 const q=s.qs[s.pos],opt=q?.options[i];if(opt==null)return;
 s.picked=i;
 const ok=opt===q.right,c=d.cards.find(x=>x.id===q.cardId);
 if(ok)s.score++;else s.missed.push(s.pos);
 if(c){c.seen=(c.seen||0)+1;if(ok){c.box=Math.min((c.box||0)+1,5);c.right=(c.right||0)+1}else{c.box=0;c.wrong=(c.wrong||0)+1}d.updated=Date.now();save()}
 renderStudy();$('#view-study [data-quiz-next]')?.focus();
}
function nextQuiz(){const s=studySession;if(!s||s.mode!=='quiz'||s.picked==null)return;s.pos++;s.picked=null;renderStudy();$('#view-study .study-focus')?.focus()}

function renderStudy(){
 const root=$('#view-study');
 if(studySession&&deckById(studySession.deckId))return renderStudySession(root);
 studySession=null;
 const deck=deckById(root.dataset.deck||'');
 if(deck)return renderDeck(root,deck);
 root.dataset.deck='';
 const subj=root.dataset.subj||'';
 const decks=state.study.decks.filter(d=>!subj||d.subjectId===subj).sort((a,b)=>(b.updated||0)-(a.updated||0));
 const total=state.study.decks.length;
 const subjOpts=`<option value="">All subjects</option>${state.settings.subjects.map(s=>`<option value="${s.id}" ${subj===s.id?'selected':''}>${esc(subjectIcon(s)+' '+(s.name||'Unnamed subject'))}</option>`).join('')}`;
 let body;
 if(!total)body=`<div class="notes-empty study-empty"><div class="notes-empty-icon" aria-hidden="true">🎴</div><h3>No flashcards yet</h3><p>Import a lesson from your notebooks (see the steps above), or start an empty deck and write your own cards.</p><div class="study-empty-actions"><button type="button" class="primary" data-go-subjects>Go to My Subjects</button><button type="button" class="ghost" data-new-deck>+ New deck</button></div></div>`;
 else if(!decks.length)body=`<div class="notes-empty"><div class="notes-empty-icon" aria-hidden="true">🔎</div><h3>No decks for this subject</h3><p>Pick another subject, or make flashcards from one of its lessons.</p></div>`;
 else body=`<div class="deck-grid notes-view">${decks.map(d=>{
  const s=state.settings.subjects.find(x=>x.id===d.subjectId),st=deckStats(d),pct=st.total?Math.round(st.mastered/st.total*100):0;
  return `<article class="deck-card" style="--subject-color:${subjectColor(d.subjectId)}"><button type="button" class="deck-open" data-open-deck="${d.id}" aria-label="Open deck ${esc(d.title)}"><span class="deck-subject"><span class="deck-emoji" aria-hidden="true">${s?subjectIcon(s):'🎴'}</span>${esc(s?.name||'No subject')}</span><b class="deck-title">${esc(d.title||'Untitled deck')}</b><span class="deck-meta">${st.total} card${st.total===1?'':'s'} · ${st.mastered} mastered${st.review?` · <em>${st.review} to review</em>`:''}</span><span class="deck-bar" role="img" aria-label="${pct}% mastered"><i style="width:${pct}%"></i></span></button><div class="deck-actions"><button type="button" class="primary small" data-study-cards="${d.id}" ${st.total?'':'disabled'}>Practice</button><button type="button" class="ghost small" data-study-quiz="${d.id}" ${st.total>1?'':'disabled'}>Quiz</button></div></article>`}).join('')}</div>`;
 root.innerHTML=`<div class="notes-top"><div class="notes-top-title"><h2>Your decks</h2><span class="pill">${total} deck${total===1?'':'s'}</span></div><div class="notes-controls">${total?`<select class="select" id="studySubject" aria-label="Show decks for">${subjOpts}</select>`:''}<button type="button" class="primary" data-new-deck>+ New deck</button></div></div>${studyGuideHtml(root.dataset.help?root.dataset.help==='open':!total)}${body}`;
 // Open at first while there are no decks; after that it stays the way the user left it.
 root.querySelector('[data-study-guide]').addEventListener('toggle',e=>{root.dataset.help=e.target.open?'open':'closed'});
}
function renderDeck(root,d){
 const s=state.settings.subjects.find(x=>x.id===d.subjectId),st=deckStats(d),pct=st.total?Math.round(st.mastered/st.total*100):0,lesson=deckLesson(d);
 const dots=c=>`<span class="fc-dots" title="${(c.box||0)>=MASTERED_BOX?'Mastered':'Learning'} · right ${c.right||0}, missed ${c.wrong||0}" aria-label="Progress ${c.box||0} of 5">${[1,2,3,4,5].map(i=>`<i class="${i<=(c.box||0)?'on':''}"></i>`).join('')}</span>`;
 root.innerHTML=`<div class="toolbar"><button type="button" class="ghost" data-close-deck>← All decks</button><span class="grow"></span><button type="button" class="ghost" data-study-quiz="${d.id}" ${st.total>1?'':'disabled'}>Quiz</button><button type="button" class="primary" data-study-cards="${d.id}" ${st.total?'':'disabled'}>Practice cards</button></div>
 <div class="card deck-page" style="--subject-color:${subjectColor(d.subjectId)}"><div class="deck-head"><span class="deck-subject"><span class="deck-emoji" aria-hidden="true">${s?subjectIcon(s):'🎴'}</span>${esc(s?.name||'No subject')}</span><input class="deck-title-input" id="deckTitle" data-deck-title="${d.id}" value="${esc(d.title||'')}" placeholder="Deck name" aria-label="Deck name"><div class="deck-meta">${st.total} card${st.total===1?'':'s'} · ${st.mastered} mastered${st.review?` · <em>${st.review} to review</em>`:''}</div><span class="deck-bar" role="img" aria-label="${pct}% mastered"><i style="width:${pct}%"></i></span><div class="deck-source">${lesson?`From lesson <b>${esc(lesson.title||'Untitled lesson')}</b><button type="button" class="ghost small" data-deck-sync="${d.id}" title="Add cards for anything new in the lesson">↻ Update from lesson</button>`:d.lessonId?'The lesson this deck came from was deleted; your cards are kept.':'Your own deck'}<span class="grow"></span><button type="button" class="lesson-action lesson-delete" data-delete-deck="${d.id}" aria-label="Delete deck" title="Delete deck">${TRASH_ICON}</button></div></div>
 <div class="fc-list">${d.cards.length?d.cards.map((c,i)=>`<div class="fc-row" data-card-row="${c.id}"><span class="fc-num">${i+1}</span><div class="fc-fields"><label><span>${esc(CARD_KIND[c.kind]||'Question')}</span><textarea class="input" rows="1" data-card-q="${c.id}" placeholder="Front — term or question">${esc(c.q)}</textarea></label><label><span>Answer</span><textarea class="input" rows="1" data-card-a="${c.id}" placeholder="Back — meaning or answer">${esc(c.a)}</textarea></label></div><div class="fc-side">${dots(c)}<button type="button" class="icon-btn fc-del" data-card-del="${c.id}" aria-label="Delete card ${i+1}" title="Delete card">×</button></div></div>`).join(''):`<div class="empty fc-empty">No cards yet. Add your own below${lesson?`, or ${noCardsTip.charAt(0).toLowerCase()+noCardsTip.slice(1)}`:'.'}</div>`}</div>
 <div class="fc-add"><button type="button" class="ghost" data-card-add="${d.id}">+ Add card</button></div></div>`;
 root.querySelectorAll('.fc-row textarea').forEach(autoGrow);
}
function renderStudySession(root){
 const s=studySession,d=deckById(s.deckId),sub=state.settings.subjects.find(x=>x.id===d.subjectId);
 const head=(pos,len)=>`<div class="toolbar study-bar"><button type="button" class="ghost" data-end-session>← ${esc(d.title||'Deck')}</button><span class="grow"></span><span class="pill">${sub?subjectIcon(sub)+' ':''}${s.mode==='quiz'?'Quiz':'Practice'} · ${Math.min(pos+1,len)} / ${len}</span></div><div class="study-progress" role="progressbar" aria-valuemin="0" aria-valuemax="${len}" aria-valuenow="${pos}"><i style="width:${len?pos/len*100:0}%"></i></div>`;
 const color=`style="--subject-color:${subjectColor(d.subjectId)}"`;
 if(s.mode==='cards'){
  if(s.pos>=s.queue.length){
   const seen=Object.keys(s.tries).length;
   root.innerHTML=`${head(s.queue.length,s.queue.length)}<div class="study-done card" ${color}><div class="study-done-icon" aria-hidden="true">${s.missed.length?'💪':'🎉'}</div><h2>${s.missed.length?'Nice work — keep going':'Perfect round!'}</h2><p>You knew <b>${s.got}</b> of <b>${seen}</b> card${seen===1?'':'s'} on the first try.${s.missed.length?` ${s.missed.length} card${s.missed.length===1?'':'s'} will come up first next time.`:''}</p><div class="study-done-actions">${s.missed.length?`<button type="button" class="primary study-focus" data-practice-missed>Practice the ${s.missed.length} missed</button>`:''}<button type="button" class="${s.missed.length?'ghost':'primary study-focus'}" data-study-quiz="${d.id}" ${d.cards.length>1?'':'disabled'}>Take the quiz</button><button type="button" class="ghost" data-end-session>Back to deck</button></div></div>`;
   return;
  }
  const c=d.cards.find(x=>x.id===s.queue[s.pos]);
  if(!c){s.pos++;return renderStudySession(root)}
  root.innerHTML=`${head(s.pos,s.queue.length)}<div class="flip-wrap" ${color}><div class="flipcard study-focus ${s.flipped?'flipped':''}" data-flip role="button" tabindex="0" aria-pressed="${s.flipped}" aria-label="${s.flipped?'Answer shown. Press Space to see the front.':'Press Space to show the answer.'}"><div class="flip-inner"><div class="flip-face flip-front"><span class="fc-kind">${esc(CARD_KIND[c.kind]||'Question')}</span><div class="fc-text">${esc(c.q)}</div><small>Click or press Space to flip</small></div><div class="flip-face flip-back"><span class="fc-kind">Answer</span><div class="fc-text">${esc(c.a)}</div></div></div></div>
  <div class="flip-actions">${flipActionsHtml(s.flipped)}</div></div>`;
  return;
 }
 // quiz
 if(s.pos>=s.qs.length){
  const pct=Math.round(s.score/s.qs.length*100);
  root.innerHTML=`${head(s.qs.length,s.qs.length)}<div class="study-done card" ${color}><div class="quiz-score" style="--pct:${pct}"><b>${pct}%</b><small>${s.score} / ${s.qs.length}</small></div><h2>${pct>=90?'Excellent!':pct>=70?'Good job!':pct>=50?'Getting there':'Keep practising'}</h2>${s.missed.length?`<div class="quiz-review"><h3>Review your mistakes</h3>${s.missed.map(i=>{const q=s.qs[i];return `<div class="quiz-review-item"><small>${esc(q.label)}</small><p>${esc(q.prompt)}</p><b>${esc(q.right)}</b></div>`}).join('')}</div>`:'<p>You answered every question correctly.</p>'}<div class="study-done-actions"><button type="button" class="primary study-focus" data-study-quiz="${d.id}">Retake quiz</button><button type="button" class="ghost" data-study-cards="${d.id}">Practice cards</button><button type="button" class="ghost" data-end-session>Back to deck</button></div></div>`;
  return;
 }
 const q=s.qs[s.pos],done=s.picked!=null;
 root.innerHTML=`${head(s.pos,s.qs.length)}<div class="quiz-card card" ${color}><span class="fc-kind">${esc(q.label)}</span><div class="quiz-prompt">${esc(q.prompt)}</div><div class="quiz-options" role="group" aria-label="Answers">${q.options.map((o,i)=>{const cls=done?(o===q.right?'right':i===s.picked?'wrong':'dim'):'';return `<button type="button" class="quiz-opt ${cls} ${i===0&&!done?'study-focus':''}" data-quiz-pick="${i}" ${done?'disabled':''}><span class="quiz-key">${i+1}</span><span class="quiz-text">${esc(o)}</span></button>`}).join('')}</div>${done?`<div class="quiz-feedback ${q.options[s.picked]===q.right?'ok':'bad'}" role="status">${q.options[s.picked]===q.right?'✓ Correct!':'✗ Not quite — the right answer is highlighted.'}<button type="button" class="primary" data-quiz-next>${s.pos+1<s.qs.length?'Next question':'See results'} <small>Enter</small></button></div>`:''}</div>`;
}
function newDeckModal(){
 const subj=$('#view-study')?.dataset.subj||currentSubjects()[0]?.id||state.settings.subjects[0]?.id||'';
 openModal('New deck',`<div class="field"><label for="ndTitle">Deck name</label><input class="input" id="ndTitle" placeholder="e.g. Midterm reviewer" autocomplete="off"></div><div class="field" style="margin-top:12px"><label for="ndSubject">Subject</label><select class="select" id="ndSubject">${currentSubjects(subj).map(s=>`<option value="${s.id}" ${s.id===subj?'selected':''}>${esc(subjectIcon(s)+' '+(s.name||'Unnamed subject'))}</option>`).join('')}</select></div>`,`<button type="button" class="ghost" data-close>Cancel</button><button type="button" class="primary" id="ndCreate">Create deck</button>`);
 const create=()=>{const d={id:uid('d'),subjectId:$('#ndSubject').value,lessonId:'',title:cleanText($('#ndTitle').value)||'New deck',created:Date.now(),updated:Date.now(),cards:[newCard('','')]};state.study.decks.unshift(d);save();$('#modalRoot').innerHTML='';openDeck(d.id);setTimeout(()=>$('[data-card-q]')?.focus(),0)};
 $('#ndCreate').onclick=create;
 $('#ndTitle').addEventListener('keydown',e=>{if(e.key==='Enter')create()});
 setTimeout(()=>$('#ndTitle')?.focus(),0);
}
document.addEventListener('click',e=>{
 const t=e.target;let el;
 if((el=t.closest('[data-make-cards]'))){
  const nb=state.notes.subjects[state.selectedSubject],n=nb?.notes?.find(x=>x.id===state.selectedNote);if(!n)return;
  // Keep what is in the editor right now (the lesson is left for the Study page).
  const title=$('#lessonTitle'),body=$('#lessonBody');if(title&&cleanText(title.value))n.title=title.value;if(body)n.body=editorBodyHtml(body);
  const existed=state.study.decks.some(d=>d.lessonId===n.id);
  const {deck,added}=syncDeckFromLesson(state.selectedSubject,n);
  save();openDeck(deck.id);
  toast(added?`${added} card${added===1?'':'s'} ${existed?'added':'made'} from this lesson`:existed?'No new cards found in the lesson':'No cards found yet — bold key terms or write “Term – meaning” lines');
  return;
 }
 if(!t.closest('#view-study'))return;
 if((el=t.closest('[data-go-subjects]'))){state.selectedSubject=null;setView('subjects');return}
 if((el=t.closest('[data-new-deck]')))return newDeckModal();
 if((el=t.closest('[data-open-deck]')))return openDeck(el.dataset.openDeck);
 if((el=t.closest('[data-close-deck]')))return openDeck('');
 if((el=t.closest('[data-study-cards]')))return startCards(el.dataset.studyCards);
 if((el=t.closest('[data-study-quiz]')))return startQuiz(el.dataset.studyQuiz);
 if((el=t.closest('[data-practice-missed]')))return startCards(studySession.deckId,[...studySession.missed]);
 if((el=t.closest('[data-end-session]'))){const id=studySession?.deckId;studySession=null;return openDeck(id)}
 if((el=t.closest('[data-flip]')))return flipCard();
 if((el=t.closest('[data-card-again]')))return answerCard(false);
 if((el=t.closest('[data-card-got]')))return answerCard(true);
 if((el=t.closest('[data-quiz-pick]')))return answerQuiz(+el.dataset.quizPick);
 if((el=t.closest('[data-quiz-next]')))return nextQuiz();
 if((el=t.closest('[data-deck-sync]'))){const d=deckById(el.dataset.deckSync),n=d&&deckLesson(d);if(!n)return;const {added}=syncDeckFromLesson(d.subjectId,n);save();renderStudy();toast(added?`${added} new card${added===1?'':'s'} added`:'No new cards found in the lesson');return}
 if((el=t.closest('[data-card-add]'))){const d=deckById(el.dataset.cardAdd);if(!d)return;d.cards.push(newCard('',''));d.updated=Date.now();save();renderStudy();const qs=$$('#view-study [data-card-q]');qs[qs.length-1]?.focus();return}
 if((el=t.closest('[data-card-del]'))){const d=deckById($('#view-study').dataset.deck);if(!d)return;d.cards=d.cards.filter(c=>c.id!==el.dataset.cardDel);d.updated=Date.now();save();renderStudy();toast('Card deleted');return}
 if((el=t.closest('[data-delete-deck]'))){const d=deckById(el.dataset.deleteDeck);if(!d)return;confirmDelete({title:'Delete this deck?',detail:`“${esc(d.title||'Untitled deck')}” and its ${d.cards.length} card${d.cards.length===1?'':'s'} will be permanently removed. The lesson itself is not affected.`,confirmLabel:'Delete deck',onCancel:()=>$('[data-delete-deck]')?.focus(),onConfirm:()=>{state.study.decks=state.study.decks.filter(x=>x.id!==d.id);save();openDeck('');toast('Deck deleted')}});return}
});
document.addEventListener('input',e=>{
 const t=e.target;if(!t.closest?.('#view-study'))return;
 const d=deckById($('#view-study').dataset.deck);if(!d)return;
 if(t.dataset.deckTitle){d.title=t.value;d.updated=Date.now();save();return}
 const id=t.dataset.cardQ||t.dataset.cardA,c=id&&d.cards.find(x=>x.id===id);
 if(c){if(t.dataset.cardQ)c.q=t.value;else c.a=t.value;d.updated=Date.now();autoGrow(t);save()}
});
document.addEventListener('change',e=>{if(e.target.id==='studySubject'){$('#view-study').dataset.subj=e.target.value;renderStudy()}});
// Keyboard: Space/Enter flips, 1/← = Again, 2/→ = Got it; in a quiz 1–4 pick an answer and Enter goes on.
addEventListener('keydown',e=>{
 const s=studySession;
 if(!s||state.view!=='study'||e.ctrlKey||e.metaKey||e.altKey||$('#modalRoot').children.length)return;
 if(e.target.closest?.('input,textarea,select,[contenteditable="true"]'))return;
 if(s.mode==='cards'&&s.pos<s.queue.length){
  if((e.key===' '||e.key==='Enter')&&!e.target.closest('button:not([data-flip])')){e.preventDefault();flipCard();return}
  if(s.flipped&&(e.key==='1'||e.key==='ArrowLeft')){e.preventDefault();answerCard(false);return}
  if(s.flipped&&(e.key==='2'||e.key==='ArrowRight')){e.preventDefault();answerCard(true);return}
 }
 if(s.mode==='quiz'&&s.pos<s.qs.length){
  if(s.picked==null&&/^[1-4]$/.test(e.key)){e.preventDefault();answerQuiz(+e.key-1);return}
  if(s.picked!=null&&e.key==='Enter'){e.preventDefault();nextQuiz();return}
 }
});
// Settings › Colors: one choice (the accent) in three groups. A color that is in neither list counts as the user's own.
function renderSettings(){
 const root=$('#view-settings'),accent=userAccent().toLowerCase(),mode=state.settings.theme||'light';
 const current=[...VIVID_THEMES,...PASTEL_THEMES].find(([,c])=>c===accent);
 const modeBtn=(v,label)=>`<button type="button" class="${mode===v?'active':''}" data-theme="${v}" aria-pressed="${mode===v}">${label}</button>`;
 const dots=list=>list.map(([name,c])=>`<button type="button" class="tone ${c===accent?'active':''} ${isLightColor(c)?'is-pastel':''}" data-accent-swatch="${c}" aria-pressed="${c===accent}" style="--c:${c}"><i aria-hidden="true"></i><span>${name}</span></button>`).join('');
 const group=(id,title,list,extra='')=>`<h3 class="settings-sub" id="${id}">${title}</h3><div class="tones" role="group" aria-labelledby="${id}">${dots(list)}${extra}</div>`;
 // A color of the user's own is marked in the group it belongs to: soft ones under Pastel, the rest under Vivid.
 const soft=isLightColor(accent);
 const own=(id,label,on,start)=>`<label class="tone tone-own ${on?'active':''} ${on&&soft?'is-pastel':''}" style="--c:${on?accent:start}"><i aria-hidden="true"></i><span>Your own</span><input type="color" id="${id}" value="${on?accent:start}" aria-label="${label}"></label>`;
 root.innerHTML=`<div class="settings-grid"><div class="card settings-card"><h2>Appearance</h2><p>Choose a comfortable look for long study sessions.</p><div class="seg" role="group" aria-label="Appearance">${modeBtn('light','☀ Light')}${modeBtn('dark','☾ Dark')}${modeBtn('system','◐ System')}</div></div><div class="card settings-card"><h2>Backup</h2><p>Download your planner, with its pictures and handwriting, or restore it on another device.</p><div class="backup-actions"><button class="primary" data-backup>Download backup</button><label class="ghost">Restore<input id="restoreFile" type="file" accept="application/json" hidden></label><button type="button" class="ghost" id="undoRestore" hidden>Undo last restore</button></div></div><div class="card settings-card settings-colors"><div class="colors-head"><div><h2>Colors</h2><p>Pick the color used for the sidebar, buttons and highlights across the app.</p></div><span class="colors-now"><i style="background:${accent}" aria-hidden="true"></i>Using <b>${current?current[0]:'Your own color'}</b></span></div>${group('vividLabel','Vivid',VIVID_THEMES,own('accentColor','Your own color',!current&&!soft,'#1c6b6f'))}${group('pastelLabel','Pastel',PASTEL_THEMES,own('accentPastel','Your own pastel color',!current&&soft,'#c9d6f5'))}</div></div>`;
 showUndoRestore();
}
// Notes only hold the ids of their pictures and handwriting; a backup carries the pictures themselves as well.
function pictureIds(root){
 const ids=new Set();
 (function walk(o){
  if(typeof o==='string'){for(const m of o.matchAll(/data-img="(\w+)"/g))ids.add(m[1])}
  else if(o&&typeof o==='object'){if(o.page&&/^\w+$/.test(o.ink||''))ids.add(o.ink);Object.values(o).forEach(walk)}
 })(root);
 return [...ids];
}
// Loads pictures by id from this device or the account, a few at a time; returns the ones found.
async function loadPictures(ids){
 const found={};let next=0;
 await Promise.all(Array.from({length:6},async()=>{while(next<ids.length){const id=ids[next++],src=await loadImageSrc(id).catch(()=>null);if(src)found[id]=src}}));
 return found;
}
async function downloadBackup(){
 const btn=$('[data-backup]'),label=btn?.textContent;if(btn?.disabled)return;
 if(btn){btn.disabled=true;btn.textContent='Preparing…'}
 try{
  const data={calendar:state.calendar,tasks:state.tasks,notes:state.notes,study:state.study,settings:state.settings},ids=pictureIds(data),pictures=await loadPictures(ids);
  const missing=ids.length-Object.keys(pictures).length;
  const url=URL.createObjectURL(new Blob([JSON.stringify({...data,pictures,savedOn:new Date().toISOString()},null,2)],{type:'application/json'})),a=document.createElement('a');
  a.href=url;a.download='school-planner-backup.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),60000);
  if(missing)toast(`Backup downloaded without ${missing} picture${missing>1?'s':''} that couldn’t be loaded. Go online and try again to include ${missing>1?'them':'it'}.`,7000);
  else toast('Backup downloaded');
 }catch(err){console.error('Backup failed:',err);toast('The backup could not be made. Please try again.',5000)}
 finally{if(btn){btn.disabled=false;btn.textContent=label}}
}
const PLANNER_PARTS=['calendar','tasks','notes','study','settings'];
// The planner as it was before the last restore, kept on this device so a restore can be undone.
const undoRestoreKey=()=>'before-restore:'+localKey();
const plannerCounts=x=>{
 const notes=(x.notes?.general||[]).length+Object.values(x.notes?.subjects||{}).reduce((n,s)=>n+(s?.notes||[]).length,0),tasks=(x.tasks?.tasks||[]).length,events=(x.calendar?.events||[]).length;
 return [[notes,'note'],[tasks,'task'],[events,'event']].map(([n,w])=>n+' '+w+(n===1?'':'s')).join(', ');
};
async function restoreBackup(file){
 let x;try{x=JSON.parse(await file.text())}catch{}
 const isObj=o=>!!o&&typeof o==='object'&&!Array.isArray(o);
 if(!isObj(x)||!PLANNER_PARTS.some(k=>isObj(x[k]))||PLANNER_PARTS.some(k=>k in x&&!isObj(x[k])))return toast('That backup file is not valid.');
 // Only pictures the backed-up notes use. Older files have none: look for those on this device and in the account.
 const user=cloudUser?.uid,ids=pictureIds(x),inFile=isObj(x.pictures)?x.pictures:{},pictures={};
 for(const id of ids)if(typeof inFile[id]==='string'&&/^data:image\//.test(inFile[id]))pictures[id]=inFile[id];
 const others=ids.filter(id=>!pictures[id]);
 if(others.length)toast('Looking for the pictures in this backup…',15000);
 Object.assign(pictures,await loadPictures(others));
 const lost=ids.length-Object.keys(pictures).length;
 if(others.length)toast('Backup checked');
 if(state.view!=='settings'||cloudUser?.uid!==user)return;
 const when=x.savedOn&&!isNaN(new Date(x.savedOn))?new Date(x.savedOn).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'}):'';
 const pics=!ids.length?'':lost?`<p class="restore-warn">Pictures and drawings that can’t be found: <b>${lost} of ${ids.length}</b>. ${navigator.onLine?'They aren’t in this file, on this device or in your account.':'You are offline: connect and try again to look in your account.'}</p>`:`<p>Pictures and drawings: all found (${ids.length}).</p>`;
 openModal('Restore this backup?',`<div class="restore-info"><dl><dt>In the backup${when?'<br><small>'+esc(when)+'</small>':''}</dt><dd>${plannerCounts(x)}</dd><dt>In your planner now</dt><dd>${plannerCounts(state)}</dd></dl>${pics}<p>The backup <b>replaces</b> everything in your planner. You can undo this afterwards in Settings, on this device.</p></div>`,'<button type="button" class="ghost" data-close>Cancel</button><button type="button" class="primary" id="confirmRestore">Replace my planner</button>');
 $('#confirmRestore').onclick=e=>{e.currentTarget.disabled=true;replacePlanner(x,pictures,'Backup restored')};
 $('#confirmRestore').focus();
}
// Keeps the current planner first, so nothing is lost, then swaps the other one in.
async function replacePlanner(x,pictures,done){
 const now=JSON.stringify(Object.fromEntries(PLANNER_PARTS.map(k=>[k,state[k]])));
 try{await putFileBlob(undoRestoreKey(),now,'','planner')}
 catch(err){console.error('Could not keep the current planner:',err);$('#modalRoot').innerHTML='';return toast('Nothing was changed: this device has no room to keep your current planner. Free up some space and try again.',7000)}
 let unsaved=0;
 for(const [id,src] of Object.entries(pictures)){imgCache.set(id,src);setPending(id,true);await putFileBlob(IMG_PREFIX+id,src,'','image').catch(()=>{unsaved++})}
 for(const k of PLANNER_PARTS)if(x[k])state[k]=x[k];
 $('#modalRoot').innerHTML='';
 syncSubjects();applyTheme(state.settings.theme||'light');applyAccentColor(state.settings.accent);save();render();
 if(cloudLoaded)flushPendingImages();
 toast(unsaved?`${done}, but this device had no room for ${unsaved} picture${unsaved>1?'s':''}.`:done,unsaved?7000:2500);
}
// Settings shows "Undo last restore" while there is a planner to go back to.
async function showUndoRestore(){
 const rec=await getFileBlob(undoRestoreKey()).catch(()=>null),btn=$('#undoRestore');if(!btn||!rec?.blob)return;
 btn.hidden=false;
 btn.onclick=()=>{
  let x;try{x=JSON.parse(rec.blob)}catch{return toast('The earlier planner could not be read.')}
  openModal('Undo the last restore?',`<div class="restore-info"><dl><dt>Before the restore</dt><dd>${plannerCounts(x)}</dd><dt>In your planner now</dt><dd>${plannerCounts(state)}</dd></dl><p>Your planner goes back to how it was before the restore. If you change your mind, use the same button again.</p></div>`,'<button type="button" class="ghost" data-close>Cancel</button><button type="button" class="primary" id="confirmRestore">Go back</button>');
  $('#confirmRestore').onclick=e=>{e.currentTarget.disabled=true;replacePlanner(x,{},'Your earlier planner is back')};
  $('#confirmRestore').focus();
 };
}
function applyTheme(t){if(t==='system')t=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';document.body.classList.toggle('dark',t==='dark');state.settings.theme=state.settings.theme==='system'?'system':state.settings.theme;}
function closeMobile(){$('#sidebar').classList.remove('mobile-open');$('#scrim').classList.remove('show')}
// Collapsed/expanded is a per-device preference, so it lives in localStorage rather than the synced planner.
const SIDEBAR_KEY='jasync-sidebar-collapsed';
function setSidebarCollapsed(collapsed){$('#sidebar').classList.toggle('collapsed',collapsed);const btn=$('#sideCollapse'),label=collapsed?'Expand sidebar':'Collapse sidebar';btn.setAttribute('aria-label',label);btn.classList.toggle('is-collapsed',collapsed);btn.setAttribute('aria-expanded',String(!collapsed))}
function toggleSidebar(){const collapsed=!$('#sidebar').classList.contains('collapsed');setSidebarCollapsed(collapsed);try{localStorage.setItem(SIDEBAR_KEY,collapsed?'1':'0')}catch{}}
function restoreSidebar(){let saved=null;try{saved=localStorage.getItem(SIDEBAR_KEY)}catch{}if(saved==='1')setSidebarCollapsed(true)}
// Tooltips: the toggle always shows its action; nav items, and sign out, show their name only while the sidebar is an icon rail.
function sidebarTooltips(){
  const tip=document.createElement('div');tip.className='side-tip';tip.setAttribute('aria-hidden','true');document.body.appendChild(tip);
  const sidebar=$('#sidebar'),toggle=$('#sideCollapse');
  const label=el=>el.matches('.nav-item')?el.querySelector('b').textContent:el.getAttribute('aria-label');
  const show=el=>{if(innerWidth<761||(el!==toggle&&!sidebar.classList.contains('collapsed')))return;tip.textContent=label(el);const r=el.getBoundingClientRect();tip.style.left=(r.right+10)+'px';tip.style.top=(r.top+r.height/2)+'px';tip.classList.add('show')};
  const hide=()=>tip.classList.remove('show');
  [toggle,...sidebar.querySelectorAll('.nav-item,#authButton')].forEach(el=>{el.addEventListener('mouseenter',()=>show(el));el.addEventListener('mouseleave',hide);el.addEventListener('focus',()=>{if(el.matches(':focus-visible'))show(el)});el.addEventListener('blur',hide);el.addEventListener('click',hide)});
  // After toggling, re-show the tooltip with the new action once the button has moved into place.
  toggle.addEventListener('click',()=>setTimeout(()=>{if(toggle.matches(':hover,:focus-visible'))show(toggle)},240));
  document.addEventListener('keydown',e=>{if(e.key==='Escape')hide()});
}
function wire(){ $$('.nav-item[data-view]').forEach(b=>b.onclick=()=>{
  // Already inside a notebook: My Subjects goes back to the list of all subjects.
  if(b.dataset.view==='subjects'&&state.view==='subjects'&&state.selectedSubject){state.selectedSubject=null;state.selectedNote=null}
  setView(b.dataset.view);
 });$('#sideCollapse').onclick=toggleSidebar;restoreSidebar();sidebarTooltips();$('#mobileMenu').onclick=()=>{$('#sidebar').classList.add('mobile-open');$('#scrim').classList.add('show')};$('#scrim').onclick=closeMobile;$('#quickAdd').onclick=()=>quickAdd();$('#globalSearchBtn').onclick=()=>quickSearch();$('#themeToggle').onclick=()=>{state.settings.theme=document.body.classList.contains('dark')?'light':'dark';document.body.classList.toggle('dark',state.settings.theme==='dark');save();if(state.view==='settings')renderSettings()};document.addEventListener('keydown',e=>{if((e.key==='Enter'||e.key===' ')&&e.target.matches?.('[data-general][role="button"],[data-subject][role="button"],[data-go-task][role="button"],[data-day][role="button"],.day-item[role="button"]')){e.preventDefault();e.target.click();return}if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();quickSearch()}else if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='s'){const b=$('#saveGeneral')||$('#view-subjects.active [data-save-lesson]');if(b){e.preventDefault();b.click()}}});}
function quickAdd(){openModal('What do you want to add?','<div class="grid" style="grid-template-columns:1fr 1fr"><button class="card" style="padding:25px;border:1px solid var(--line)" id="qaTask"><b>✓ Task</b><div style="color:var(--muted);font-size:11px;margin-top:5px">Add a deadline or school requirement</div></button><button class="card" style="padding:25px;border:1px solid var(--line)" id="qaEvent"><b>▦ Event</b><div style="color:var(--muted);font-size:11px;margin-top:5px">Add a class, exam or plan</div></button></div>');$('#qaTask').onclick=()=>{$('#modalRoot').innerHTML='';addTaskRow()};$('#qaEvent').onclick=()=>eventModal()}
function quickSearch(){openModal('Search your planner','<input class="input" id="globalQ" style="width:100%" placeholder="Search tasks, events and notes…"><div id="globalResults" style="margin-top:12px"></div>');const q=$('#globalQ');q.focus();q.oninput=()=>{const x=q.value.toLowerCase().trim();const r=[];state.tasks.tasks.forEach(t=>{if((t.task+' '+taskSubject(t.subject)+' '+(t.notes||'')).toLowerCase().includes(x))r.push(`<div class="list-row"><div class="row-main"><b>${esc(t.task)}</b><span>Task · ${esc(taskSubject(t.subject))}</span></div></div>`)});state.calendar.events.forEach(e=>{if((e.title+' '+(e.notes||'')).toLowerCase().includes(x))r.push(`<div class="list-row"><div class="row-main"><b>${esc(e.title)}</b><span>Event · ${fmtDate(e.date)}</span></div></div>`)});$('#globalResults').innerHTML=r.slice(0,12).join('')||'<div class="empty">No matches.</div>'}}

document.addEventListener('mousedown',e=>{if(e.target.closest('.editor-toolbar button[data-cmd],.editor-toolbar [data-menu-toggle]'))e.preventDefault()});
// Images pasted or dropped into a lesson or note show as small thumbnails; clicking one opens it full size
// on top of everything (including the note popup). Escape, × or a click outside the image closes it.
function openImageViewer(src,alt,returnFocus){
 const v=document.createElement('div');v.className='image-viewer';
 v.setAttribute('role','dialog');v.setAttribute('aria-modal','true');v.setAttribute('aria-label','Image preview');
 v.innerHTML='<button type="button" class="image-viewer-close" aria-label="Close image">×</button><img alt="">';
 const img=v.querySelector('img');img.src=src;img.alt=alt||'';
 const close=()=>{document.removeEventListener('keydown',onKey,true);v.remove();returnFocus?.focus({preventScroll:true})};
 // Capture Escape first so it closes only the preview, not the note underneath.
 const onKey=e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close()}};
 document.addEventListener('keydown',onKey,true);
 v.addEventListener('click',e=>{if(e.target!==img)close()});
 document.body.appendChild(v);v.querySelector('.image-viewer-close').focus();
}
document.addEventListener('click',e=>{const img=e.target.closest('.note-editor img');if(!img||!img.src)return;if(img.dataset.drawing&&!img.closest('.is-preview'))return showDrawing(img);openImageViewer(img.src,img.alt,img.closest('.note-editor'))});
/* ---- Handwriting in notes (✎ Write) ----
 Handwriting is an SVG picture kept like any other picture in a note (adoptImage), marked with data-drawing. The
 SVG is also the editable copy: each pen stroke is one <g>, so touching it reads the strokes back.
 The page is INK_W units wide on every screen; coordinates are whole numbers to keep the file small. */
const INK_W=10000,INK_H=5000,INK_ROOM=3000,INK_MAX_H=42000;
const INK_COLORS=[['Black','#1f2933'],['Blue','#2f62d9'],['Red','#d0453a'],['Green','#1d7c50'],['Purple','#8b42c4'],['Orange','#e07b1f']];
// Three sizes on the bar for each tool, then the slider's range.
const INK_SIZES={pen:[['Fine',24],['Medium',42],['Thick',80]],hl:[['Fine',180],['Medium',280],['Thick',420]],fancy:[['Fine',40],['Medium',70],['Thick',120]],shape:[['Fine',24],['Medium',42],['Thick',80]],erase:[['Small',45],['Medium',90],['Large',240]]};
const INK_RANGE={pen:[12,200],hl:[100,700],fancy:[24,260],shape:[12,200],erase:[25,500]};
const INK_STYLES={
 pen:[['pen','Ballpoint pen'],['fountain','Fountain pen'],['brush','Calligraphy pen'],['pencil','Pencil']],
 hl:[['hl','Highlighter'],['flat','Flat highlighter'],['line','Straight highlighter']],
 fancy:[['hearts','Hearts'],['stars','Stars'],['flowers','Flowers'],['paws','Paw prints'],['bears','Bears'],['bows','Bows'],['cherries','Cherries'],['clouds','Clouds'],['bubbles','Bubbles'],['leaves','Leaves'],['rainbow','Rainbow'],['sunset','Sunset'],['ocean','Ocean'],['neon','Neon'],['glitter','Glitter'],['spray','Spray'],['dots','Dots'],['dashes','Dashes']],
 shape:[['line','Straight line'],['arrow','Arrow'],['box','Rectangle'],['oval','Circle']],
 erase:[['whole','Erase the whole line'],['part','Erase only what you touch']]};
const INK_GRADIENTS={
 rainbow:['#e5484d','#f0762b','#f2b01e','#8cc63f','#2fae66','#1fb5b0','#2f8fe5','#5a63e6','#9a4fdb','#e0559f'],
 sunset:['#f9b233','#f58a3c','#ef6350','#e0457b','#a945a8','#6b4bc0'],
 ocean:['#7ad3c4','#3fbfc4','#2a9fd8','#2f73d9','#3b4fb8','#2a8fb0']};
const INK_PALETTES={
 pen:[['Classic',['#1f2933','#2f62d9','#d0453a','#1d7c50','#8b42c4','#e07b1f','#0f8a8a','#8a5a2b']],['Vivid',['#e5484d','#f0762b','#eab020','#5cb338','#14a39a','#2f8fe5','#6d5ce7','#e0559f']],['Pastel',['#f2a7a7','#f6c391','#ecd57a','#b5d79a','#93d3c4','#9cc8ee','#bdb2f0','#efb0d2']],['Muted',['#8c4a4a','#a8744a','#97873f','#5d7a52','#477a78','#4a6a8c','#6a5a8c','#8c5a78']],['Gray',['#000000','#3b4650','#5f6c79','#8a96a1','#b4bdc5','#d5dbe0']]],
 hl:[['Soft',['#fff3a3','#d4f5d0','#d6ebff','#ffd9e8','#ffe2c4','#e9dcff','#cdf3ee','#e8ebee']],['Bright',['#fff04d','#b8f56b','#8fe3ff','#ffa8d2','#ffc266','#d0b0ff','#7ff0d0','#ffb3a7']]]};
const INK_PAPERS=[['blank','Blank'],['lined','Lined'],['wide','Wide lines'],['margin','Notebook'],['grid','Grid'],['small','Small grid'],['graph','Graph'],['dots','Dotted'],['iso','Triangles'],['cornell','Cornell'],['check','Checklist'],['music','Music']];
const INK_TINTS=[['white','White','#ffffff'],['cream','Cream','#fdf6e3'],['yellow','Yellow','#fff8c9'],['peach','Peach','#ffeadb'],['pink','Pink','#ffe9f0'],['lavender','Lavender','#f1ebff'],['blue','Blue','#e7f2fd'],['mint','Mint','#e6f6ec']];
const inkIn=(list,k)=>list.some(x=>x[0]===k)?k:list[0][0],inkTint=k=>(INK_TINTS.find(x=>x[0]===k)||INK_TINTS[0])[2];
/* One repeating tile per paper: its size and its lines [path, width, opacity, color], in page units. Lines are 400
   apart, like typed text. Drawings in typed notes keep the 300 squares they always had (small). */
function inkTile(paper,small=false){
 const every=(n,step,f)=>Array.from({length:n},(_,i)=>f(i*step)).join(''),g=small?300:400,W=INK_W,rule=['M0 394h'+W,12,.24];
 switch(paper){
  case 'lined':return {w:W,h:400,p:[rule]};
  case 'wide':return {w:W,h:800,p:[['M0 794h'+W,12,.28]]};
  case 'margin':return {w:W,h:400,p:[rule,['M480 0v400',14,.5,'#d9534f']]};
  case 'grid':return {w:g,h:g,p:[[`M0 ${g-6}h${g}M${g-6} 0v${g}`,12,.21]]};
  case 'small':return {w:200,h:200,p:[['M0 194h200M194 0v200',10,.2]]};
  case 'graph':return {w:1000,h:1000,p:[[every(4,200,i=>`M0 ${i+194}h1000M${i+194} 0v1000`),9,.17],['M0 994h1000M994 0v1000',14,.42]]};
  case 'dots':return {w:g,h:g,p:[[`M${g/2} ${g/2}h.1`,32,.42]]};
  case 'iso':return {w:400,h:693,p:[['M0 0L400 693M400 0L0 693M0 346.5h400M0 0h400M0 693h400',10,.2]]};
  case 'cornell':return {w:W,h:400,p:[rule,['M2700 0v400',16,.5,'#d9534f']]};
  case 'check':return {w:W,h:400,p:[rule,['M190 120h190v190h-190z',14,.5]]};
  case 'checkin':return {w:W,h:400,p:[rule,['M500 120h190v190h-190z',14,.5]]};
  case 'music':return {w:W,h:1200,p:[[every(5,125,i=>`M0 ${i+350}h${W}`),11,.42]]};
 }
 return null;
}
const inkTileHtml=(t,strong=1)=>t.p.map(([d,w,o,c='#4a6b82'])=>`<path d='${d}' stroke='${c}' stroke-opacity='${Math.min(1,o*strong)}' stroke-width='${w*strong}' stroke-linecap='round' fill='none'/>`).join('');
/* The paper of a printed page, height in page units. Browsers print backgrounds and patterns as blurry pictures, so here
   every line is drawn for real, and a little darker, as thin pale lines hardly show in print. */
function inkPrintLines(paper,height,small=false){
 const t=inkTile(paper,small);if(!t)return '';
 const all=d=>{let s='';for(let y=0;y<height;y+=t.h)for(let x=0;x<INK_W;x+=t.w)s+=d.replace(/M(-?[\d.]+) (-?[\d.]+)/g,(_,a,b)=>`M${+a+x} ${+b+y}`).replace(/L(-?[\d.]+) (-?[\d.]+)/g,(_,a,b)=>`L${+a+x} ${+b+y}`);return s};
 return inkTileHtml({p:t.p.map(([d,w,o,c])=>[all(d.replace('M0 0h400','')),w,Math.min(1,o*1.7),c])});
}
const inkPaperPrint=(paper,height)=>`<svg class="print-paper" viewBox="0 0 ${INK_W} ${height}" preserveAspectRatio="xMinYMin slice" aria-hidden="true">${inkPrintLines(paper,height)}</svg>`;
// A drawing from a typed note, for print.
const inkPrintSrc=src=>{const d=readInk(src);return d?.strokes.length&&d.paper!=='blank'?inkSvg(d.strokes,d.paper,d.tint,INK_MAX_H,true):src};
// The same tile as a CSS background; px is how many page units make one CSS pixel.
const inkPaperCss=(paper,tint,px,strong=1)=>{const t=inkTile(paper);return {backgroundColor:inkTint(tint),backgroundImage:t?`url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='${t.w/px}' height='${t.h/px}' viewBox='0 0 ${t.w} ${t.h}'>${inkTileHtml(t,strong)}</svg>`).replace(/'/g,'%27')}")`:'none',backgroundSize:t?`${t.w/px}px ${t.h/px}px`:'auto'}};
const INK_PEN_KEY='jasync-pen-only';
// Points [x,y,width,color] to smooth curves. Neighbouring pieces of the same width and color share one path.
function inkParts(pts){
 const parts=[],r=Math.round;
 if(pts.length<2){const [x,y,w,c]=pts[0];parts.push({w:r(w),...(c?{c}:{}),d:`M${r(x)} ${r(y)}h1`})}
 else{
  let cx=r(pts[0][0]),cy=r(pts[0][1]),cur=null;
  for(let i=1;i<pts.length;i++){
   const [x,y,w,c]=pts[i],last=i===pts.length-1,ex=r(last?x:(x+pts[i+1][0])/2),ey=r(last?y:(y+pts[i+1][1])/2);
   if(!cur||cur.w!==r(w)||cur.c!==c){cur={w:r(w),...(c?{c}:{}),d:`M${cx} ${cy}`};parts.push(cur)}
   cur.d+=last?`l${ex-cx} ${ey-cy}`:`q${r(x)-cx} ${r(y)-cy} ${ex-cx} ${ey-cy}`;
   cx=ex;cy=ey;
  }
 }
 return parts;
}
// Adds what drawing and erasing need: ready-made paths and the box the stroke fits in.
function inkStroke(color,hl,parts){
 let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;
 for(const p of parts){
  p.path=new Path2D(p.d);let x=0,y=0;const m=p.w/2;
  for(const [,c,args] of p.d.matchAll(/([Mqlh])([^Mqlh]*)/g)){
   const n=args.trim().split(/ +/).map(Number),pt=(a,b)=>{x0=Math.min(x0,a-m);y0=Math.min(y0,b-m);x1=Math.max(x1,a+m);y1=Math.max(y1,b+m)};
   if(c==='M'){x=n[0];y=n[1]}else if(c==='q'){pt(x+n[0],y+n[1]);x+=n[2];y+=n[3]}else if(c==='l'){x+=n[0];y+=n[1]}
   pt(x,y);
  }
 }
 return {color,hl,parts,box:[x0,y0,x1,y1]};
}
const INK_STAMPS=['hearts','stars','flowers','paws','bears','bows','cherries','clouds','bubbles','leaves'];
/* The cute pens leave a row of little pictures along the line, evenly spaced; a tap leaves one. Sizes below are in
   parts of R, half a picture's width. Each part is drawn in order z; pieces with a fill (f) always have a color. */
const INK_MIX=['#f28bab','#f6ab6b','#efc93f','#86cb8c','#74bbeb','#b097e6'];
const inkShade=(hex,k)=>'#'+[1,3,5].map(i=>Math.round(parseInt(hex.slice(i,i+2),16)*k).toString(16).padStart(2,'0')).join('');
function inkStamps(style,pts,S,color,mix){
 const R=S*1.75,r=Math.round,parts=new Map(),spots=[],gap=R*(style==='leaves'?1.25:2.5);
 const rnd=i=>{const v=Math.sin(i*91.7+pts[0][0]*.13+pts[0][1]*.29)*24634.6345;return v-Math.floor(v)};
 let run=0,next=gap,dir=0;const p0=pts[0],p1=pts[Math.min(3,pts.length-1)];if(p1!==p0)dir=Math.atan2(p1[1]-p0[1],p1[0]-p0[0]);
 spots.push([p0[0],p0[1],dir]);
 for(let i=1;i<pts.length;i++){const [ax,ay]=pts[i-1],[bx,by]=pts[i],len=Math.hypot(bx-ax,by-ay);for(;next<=run+len&&spots.length<400;next+=gap){const f=(next-run)/len;spots.push([ax+(bx-ax)*f,ay+(by-ay)*f,Math.atan2(by-ay,bx-ax)])}run+=len}
 const add=(z,w,c,d,f)=>{const k=[z,w,c,f?1:0].join(),p=parts.get(k);if(p)p.d+=d;else parts.set(k,{z,w:Math.max(3,r(w*R)),c,...(f?{f:1}:{}),d})};
 spots.forEach(([x,y,way],n)=>{
  const c=mix?INK_MIX[n%INK_MIX.length]:color,tilt=style==='leaves'?way:(rnd(n)-.5)*(['bears','clouds','bubbles'].includes(style)?.25:.6),cs=Math.cos(tilt),sn=Math.sin(tilt),dark='#4a3b36';
  const at=(a,b)=>[r(x+(a*cs-b*sn)*R),r(y+(a*sn+b*cs)*R)],dot=(z,w,col,...l)=>add(z,w,col,l.map(([a,b])=>`M${at(a,b).join(' ')}h1`).join(''));
  // [x,y] goes straight there, [cx,cy,x,y] in a curve.
  const path=l=>{let [px,py]=at(...l[0]),d=`M${px} ${py}`;for(const q of l.slice(1)){const [ex,ey]=at(...q.slice(-2));if(q.length===4){const [cx,cy]=at(q[0],q[1]);d+=`q${cx-px} ${cy-py} ${ex-px} ${ey-py}`}else d+=`l${ex-px} ${ey-py}`;px=ex;py=ey}return d};
  if(style==='hearts')add(0,.14,c,path([[0,-.38],[-.2,-.88,-.62,-.72],[-1.02,-.5,-.82,0],[-.6,.42,0,.86],[.6,.42,.82,0],[1.02,-.5,.62,-.72],[.2,-.88,0,-.38]]),1);
  else if(style==='stars')add(0,.24,c,path(Array.from({length:11},(_,i)=>{const a=i*Math.PI/5-Math.PI/2,q=i%2?.42:.86;return [q*Math.cos(a),q*Math.sin(a)]})),1);
  else if(style==='flowers'){dot(0,.82,c,...Array.from({length:5},(_,i)=>[.52*Math.sin(i*1.2566),-.52*Math.cos(i*1.2566)]));dot(1,.56,c==='#efc93f'||c==='#eab020'?'#f58a3c':'#f7cf47',[0,0])}
  else if(style==='paws'){dot(0,.95,c,[-.12,.36],[.12,.36]);dot(0,.44,c,[-.76,-.08],[-.29,-.56],[.29,-.56],[.76,-.08])}
  else if(style==='bears'){dot(0,.66,c,[-.62,-.58],[.62,-.58]);dot(1,.3,inkShade(c,.8),[-.62,-.58],[.62,-.58]);dot(2,1.6,c,[-.12,.1],[.12,.1]);dot(3,.62,'#fff4ea',[-.06,.38],[.06,.38]);dot(4,.17,dark,[-.4,.02],[.4,.02]);dot(4,.22,dark,[0,.26])}
  else if(style==='bubbles'){const q=.45+.45*rnd(n+7),oy=(rnd(n+3)-.5)*.9,t=.4142*q,k=.7071*q,ring=[[q,oy],[q,oy+t,k,oy+k],[t,oy+q,0,oy+q],[-t,oy+q,-k,oy+k],[-q,oy+t,-q,oy],[-q,oy-t,-k,oy-k],[-t,oy-q,0,oy-q],[t,oy-q,k,oy-k],[q,oy-t,q,oy]];add(0,.12,c,path(ring));add(0,.12,c,path([[-.6*q,oy-.1*q],[-.55*q,oy-.5*q,-.15*q,oy-.6*q]]))}
  else if(style==='clouds'){dot(0,.8,c,[-.62,.2],[.62,.2]);dot(0,1.15,c,[-.1,-.08]);dot(0,.8,c,[.38,-.08]);add(0,.62,c,path([[-.6,.3],[.6,.3]]));dot(1,.15,dark,[-.26,.08],[.26,.08]);add(1,.09,dark,path([[-.1,.2],[0,.32,.1,.2]]))}
  else if(style==='cherries'){add(0,.12,'#5d9b4c',path([[-.42,.35],[-.3,-.4,.15,-.85]])+path([[.46,.4],[.5,-.3,.15,-.85]]));add(0,.08,'#5d9b4c',path([[.15,-.85],[.5,-1.1,.85,-.75],[.45,-.55,.15,-.85]]),1);dot(1,.8,c,[-.45,.48],[.46,.52]);dot(2,.18,'#ffffff',[-.6,.32],[.31,.36])}
  else if(style==='bows'){add(0,.16,inkShade(c,.85),path([[0,.05],[-.42,.8]])+path([[0,.05],[.42,.8]]));add(1,.16,c,path([[0,0],[-.5,-.72,-.9,-.5],[-1.02,0,-.9,.42],[-.5,.5,0,0]])+path([[0,0],[.5,-.72,.9,-.5],[1.02,0,.9,.42],[.5,.5,0,0]]),1);dot(2,.42,inkShade(c,.85),[0,0])}
  else if(style==='leaves'){const s=n%2?1:-1;add(1,.08,mix?c:color,path([[0,0],[.25,s*.75,.85,s*.8],[.75,s*.15,0,0]]),1)}
 });
 const list=[...parts.values()].sort((a,b)=>a.z-b.z).map(({z,...p})=>p);
 if(style==='leaves'&&pts.length>1)list.unshift({w:Math.max(3,r(R*.13)),...(mix?{c:'#7fb77e'}:{}),d:inkParts(pts.map(([x,y])=>[x,y,9])).map(p=>p.d).join('')});
 // at: where each picture is, so the eraser can take them one at a time.
 return {...inkStroke(color,false,list),...(style==='leaves'?{}:{at:spots.map(([x,y])=>[r(x),r(y)])})};
}
/* What a stroke looks like in each pen. A part may have its own color (c), opacity (o), dashes (dash) and be filled in (f); versions of
   the app that don't know those still show the stroke, in its plain color. */
function inkMake({pts,style,size:S,color,hl,mix}){
 const even=pts.map(([x,y])=>[x,y,S]),one=()=>inkParts(even).map(p=>p.d).join(''),plain=()=>inkStroke(color,hl,inkParts(pts));
 if((hl&&style!=='flat')||!style||style==='pen')return plain();
 if(INK_STAMPS.includes(style))return inkStamps(style,pts,S,color,mix);
 if(style==='flat'){
  let w=S*.7;return inkStroke(color,hl,inkParts(pts.map(([x,y],i)=>{const a=pts[Math.max(0,i-1)],b=pts[Math.min(pts.length-1,i+1)];if(a!==b)w=w*.6+S*(.35+.75*Math.abs(Math.cos(Math.atan2(b[1]-a[1],b[0]-a[0]))))*.4;return [x,y,Math.max(9,Math.round(w/(S/8))*S/8)]})));
 }
 if(style==='fountain'){
  // Thinner where the pen moves fast, and at both ends.
  const st=Math.max(3,S/9),n=pts.length;let w=S*.8;
  return inkStroke(color,false,inkParts(pts.map(([x,y,pw],i)=>{
   const a=pts[Math.max(0,i-1)],far=Math.hypot(x-a[0],y-a[1]),end=n>6?Math.min(1,.4+.2*Math.min(i,n-1-i)):1;
   w=w*.65+S*(1.2-Math.min(.75,far/260))*(pw/S)*.35;return [x,y,Math.max(st,Math.round(w*end/st)*st)];
  })));
 }
 if(style==='brush'){
  // A flat nib held at 45 degrees: wide one way, thin the other.
  let w=S;return inkStroke(color,false,inkParts(pts.map(([x,y],i)=>{
   const a=pts[Math.max(0,i-1)],b=pts[Math.min(pts.length-1,i+1)],st=Math.max(3,S/8);
   if(a!==b)w=w*.6+S*(.3+1.5*Math.abs(Math.sin(Math.atan2(b[1]-a[1],b[0]-a[0])+Math.PI/4)))*.4;
   return [x,y,Math.max(st,Math.round(w/st)*st)]})));
 }
 if(INK_GRADIENTS[style]){
  const g=INK_GRADIENTS[style],turn=[...g,...(style==='rainbow'?[]:g.slice(1,-1).reverse())],step=Math.max(160,S*3);let run=0;
  return inkStroke(g[0],false,inkParts(even.map((p,i)=>{if(i)run+=Math.hypot(p[0]-even[i-1][0],p[1]-even[i-1][1]);return [...p,turn[Math.floor(run/step)%turn.length]]})));
 }
 const d=one(),R=Math.round,layer=(w,x={})=>({w:R(w),...x,d});
 if(style==='neon')return inkStroke(color,false,[layer(S*3,{o:.16}),layer(S*1.9,{o:.3}),layer(S),layer(S*.36,{c:'#ffffff'})]);
 if(style==='dots')return inkStroke(color,false,[layer(S,{dash:'1 '+R(S*2)})]);
 if(style==='dashes')return inkStroke(color,false,[layer(S*.7,{dash:R(S*2.4)+' '+R(S*2)})]);
 // Specks around the line, always in the same places for the same stroke.
 const specks=(every,n,spread)=>{
  let s='',k=0;const rnd=i=>{const v=Math.sin(i*127.1+pts[0][0]*.37+pts[0][1]*.71)*43758.5453;return v-Math.floor(v)};
  const put=(x,y)=>{for(let j=0;j<n;j++,k++){const a=rnd(k*2)*6.283,q=spread*Math.sqrt(rnd(k*2+1));s+=`M${R(x+q*Math.cos(a))} ${R(y+q*Math.sin(a))}h1`}};
  put(...even[0]);let run=0,next=every;
  for(let i=1;i<even.length;i++){const [px,py]=even[i-1],[x,y]=even[i],len=Math.hypot(x-px,y-py);for(;next<=run+len&&k<1500;next+=every){const f=(next-run)/len;put(px+(x-px)*f,py+(y-py)*f)}run+=len}
  return s;
 };
 if(style==='pencil')return inkStroke(color,false,[layer(S*.9,{o:.35}),layer(S*.4,{o:.3}),{w:R(Math.max(7,S*.24)),o:.75,d:specks(Math.max(30,S*.7),1,S*.55)}]);
 if(style==='spray')return inkStroke(color,false,[layer(S*2.4,{o:.14}),layer(S*1.3,{o:.3}),{w:R(Math.max(10,S*.26)),d:specks(S,3,S*1.6)}]);
 if(style==='glitter')return inkStroke(color,false,[layer(S*1.1,{o:.5}),{w:R(Math.max(10,S*.42)),d:specks(S*.9,1,S*.9)},{w:R(Math.max(8,S*.3)),c:'#ffffff',d:specks(S*1.2,1,S*.4)}]);
 return plain();
}
/* ---- Erasing only where the eraser passes ----
   The eraser is a round tip of radius R moving from a to b. A stroke stays one stroke, with a gap in it. */
const inkGap=(x,y,[ax,ay],[bx,by])=>{const dx=bx-ax,dy=by-ay,n=dx*dx+dy*dy,t=n?Math.max(0,Math.min(1,((x-ax)*dx+(y-ay)*dy)/n)):0;return Math.hypot(x-ax-dx*t,y-ay-dy*t)};
// A part's pieces (one for each M), with their straight and curved bits.
function inkPieces(p){
 return p.pieces??=p.d.split(/(?=M)/).map(d=>{
  let x=0,y=0;const bits=[],box=[1e9,1e9,-1e9,-1e9],see=(a,b)=>{box[0]=Math.min(box[0],a);box[1]=Math.min(box[1],b);box[2]=Math.max(box[2],a);box[3]=Math.max(box[3],b)};
  for(const [,c,args] of d.matchAll(/([Mqlh])([^Mqlh]*)/g)){
   const n=args.trim().split(/ +/).map(Number);
   if(c==='M'){[x,y]=n;see(x,y);continue}
   const a=[x,y],m=c==='q'?[x+n[0],y+n[1]]:null;x+=c==='q'?n[2]:n[0];y+=c==='q'?n[3]:c==='h'?0:n[1];if(m)see(...m);see(x,y);bits.push({a,m,b:[x,y]});
  }
  return {d,box,bits,dot:bits.length===1&&!bits[0].m&&Math.hypot(bits[0].b[0]-bits[0].a[0],bits[0].b[1]-bits[0].a[1])<=1};
 });
}
const inkOn=({a,m,b},t)=>{const u=1-t;return m?[u*u*a[0]+2*u*t*m[0]+t*t*b[0],u*u*a[1]+2*u*t*m[1]+t*t*b[1]]:[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]};
// Walks along a piece in short steps and keeps the steps that keep(from,to,distance so far) allows.
function inkKeep(piece,step,keep){
 let d='',run=0,open=false,cx=0,cy=0;const r=Math.round;
 const add=(bit,t0,t1)=>{
  const [sx,sy]=inkOn(bit,t0),[ex,ey]=inkOn(bit,t1).map(r);if(!open){cx=r(sx);cy=r(sy);d+=`M${cx} ${cy}`;open=true}
  if(bit.m){const {a,m}=bit,b=bit.b,u=1-t0,q=[0,1].map(i=>r(u*(1-t1)*a[i]+(u*t1+t0*(1-t1))*m[i]+t0*t1*b[i]));d+=`q${q[0]-cx} ${q[1]-cy} ${ex-cx} ${ey-cy}`}
  else d+=`l${ex-cx} ${ey-cy}`;
  cx=ex;cy=ey;
 };
 for(const bit of piece.bits){
  const {a,m,b}=bit,len=m?Math.hypot(m[0]-a[0],m[1]-a[1])+Math.hypot(b[0]-m[0],b[1]-m[1]):Math.hypot(b[0]-a[0],b[1]-a[1]),n=Math.max(1,Math.ceil(len/step));let from=-1,p=a;
  for(let i=0;i<n;i++){
   const next=inkOn(bit,(i+1)/n),yes=keep(p,next,run);run+=Math.hypot(next[0]-p[0],next[1]-p[1]);p=next;
   if(yes&&from<0)from=i;
   if(!yes){if(from>=0)add(bit,from/n,i/n);from=-1;open=false}
  }
  if(from>=0)add(bit,from/n,1);
 }
 return d;
}
// Dashes and dots written out one by one, so that erasing some doesn't move the rest.
function inkUndash(p){
 if(!p.dash)return p;if(p.undashed)return p.undashed;
 const [on,off]=p.dash.split(' ').map(Number);let d='';
 for(const x of inkPieces(p)){
  if(x.dot){d+=x.d;continue}
  if(on>1){d+=inkKeep(x,12,(a,b,run)=>run%(on+off)<on);continue}
  let next=0;inkKeep(x,12,(a,b,run)=>{if(run>=next){d+=`M${Math.round(a[0])} ${Math.round(a[1])}h1`;next+=on+off}return false});
 }
 const {dash,path,pieces,...rest}=p;return p.undashed=d?{...rest,d}:p;
}
const inkInside=(at,piece)=>inkInPoly(at,piece.bits.flatMap(b=>b.m?[b.a,inkOn(b,.5)]:[b.a]));
function inkInPoly([x,y],pts){
 let yes=false;
 pts.forEach(([ax,ay],i)=>{const [bx,by]=pts[(i+1)%pts.length];if((ay>y)!==(by>y)&&x<(bx-ax)*(y-ay)/(by-ay)+ax)yes=!yes});return yes;
}
// The stroke without what the eraser touched: the same stroke if it touched nothing, null if nothing is left.
function inkCut(s,a,b,R){
 const near=(box,D)=>Math.max(a[0],b[0])>box[0]-D&&Math.min(a[0],b[0])<box[2]+D&&Math.max(a[1],b[1])>box[1]-D&&Math.min(a[1],b[1])<box[3]+D;
 if(!near(s.box,R))return s;
 // Whether the tip touches a piece at all.
 const touches=(p,x)=>{const D=R+p.w/2;if(!near(x.box,D))return false;let hit=false;inkKeep(x,20,(m,n)=>{hit||=inkGap(...m,a,b)<D-2||inkGap(...n,a,b)<D-2;return false});return hit||(!!p.f&&(inkInside(a,x)||inkInside(b,x)))};
 let parts,at=s.at;
 if(at){
  // Little pictures go one at a time, whole.
  const spot=x=>{const cx=(x.box[0]+x.box[2])/2,cy=(x.box[1]+x.box[3])/2;let best=0,bd=1e18;at.forEach(([m,n],i)=>{const d=(m-cx)**2+(n-cy)**2;if(d<bd){bd=d;best=i}});return best},gone=new Set();
  for(const p of s.parts)for(const x of inkPieces(p)){if(touches(p,x))gone.add(x.spot??=spot(x))}
  if(!gone.size)return s;
  parts=s.parts.map(p=>({...p,d:inkPieces(p).filter(x=>!gone.has(x.spot??=spot(x))).map(x=>x.d).join('')}));at=at.filter((_,i)=>!gone.has(i));
 }else{
  let any=false;
  parts=s.parts.map(p0=>{
   const p=inkUndash(p0),D=R+p.w/2;let cut=false;
   const d=inkPieces(p).map(x=>{if(!touches(p,x))return x.d;cut=true;return x.dot||p.f?'':inkKeep(x,15,(m,n)=>inkGap(...m,a,b)>=D-2&&inkGap(...n,a,b)>=D-2)}).join('');
   if(!cut)return p0;any=true;return {...p,d};
  });
  if(!any)return s;
 }
 parts=parts.filter(p=>p.d).map(({pieces,path,undashed,...p})=>p);
 if(!parts.length)return null;
 return {...inkStroke(s.color,s.hl,parts),...(at?{at}:{}),...(s.x||s.y?{x:s.x,y:s.y}:{})};
}
// How much of a stroke lies inside an outline, from 0 to 1.
function inkWithin(s,poly,[dx,dy]=[0,0]){
 let n=0,yes=0;
 for(const p of s.parts)for(const x of inkPieces(p))for(const b of x.bits){n++;if(inkInPoly([(b.a[0]+b.b[0])/2+dx,(b.a[1]+b.b[1])/2+dy],poly))yes++}
 return n?yes/n:0;
}
/* Back and forth at least five times is a scribble: gives the outline of what it covers, else null.
   Going round and round isn't one, so circling something never erases it. */
function inkScribble(raw){
 const pts=raw.filter((p,i)=>!i||i===raw.length-1||Math.hypot(p[0]-raw[i-1][0],p[1]-raw[i-1][1])>0);if(pts.length<8)return null;
 const n=pts.length,mx=pts.reduce((a,p)=>a+p[0],0)/n,my=pts.reduce((a,p)=>a+p[1],0)/n;let xx=0,yy=0,xy=0,len=0;
 pts.forEach(([x,y],i)=>{xx+=(x-mx)**2;yy+=(y-my)**2;xy+=(x-mx)*(y-my);if(i)len+=Math.hypot(x-pts[i-1][0],y-pts[i-1][1])});
 const a=Math.atan2(2*xy,xx-yy)/2,cos=Math.cos(a),sin=Math.sin(a),along=pts.map(([x,y])=>(x-mx)*cos+(y-my)*sin),across=pts.map(([x,y])=>(y-my)*cos-(x-mx)*sin);
 const range=v=>Math.max(...v)-Math.min(...v),L=range(along),W=range(across);if(L<150||len<2.5*Math.hypot(L,W))return null;
 // Turns that go back at least a third of the way.
 const turns=(v,r)=>{let k=0,dir=0,far=v[0];for(const x of v){if(!dir){if(Math.abs(x-far)>r/3){dir=Math.sign(x-far);far=x}}else if((x-far)*dir>0)far=x;else if((far-x)*dir>r/3){k++;dir=-dir;far=x}}return k};
 if(Math.max(turns(along,L),W>80?turns(across,W):0)<4)return null;
 let sum=0,all=0,last=null,from=pts[0];
 for(const p of pts){const d=Math.hypot(p[0]-from[0],p[1]-from[1]);if(d<40)continue;const h=Math.atan2(p[1]-from[1],p[0]-from[0]);if(last!==null){const t=Math.atan2(Math.sin(h-last),Math.cos(h-last));if(Math.abs(t)<2.8){sum+=t;all+=Math.abs(t)}}last=h;from=p}
 if(W>L*.35&&all>1&&Math.abs(sum)>all*.7)return null;
 // The outline around it, with a little room.
 const m=120,q=pts.flatMap(([x,y])=>[[x-m,y-m],[x+m,y-m],[x-m,y+m],[x+m,y+m]]).sort((a,b)=>a[0]-b[0]||a[1]-b[1]),half=l=>{const h=[];for(const p of l){while(h.length>1){const [a,b]=h.slice(-2);if((b[0]-a[0])*(p[1]-a[1])-(b[1]-a[1])*(p[0]-a[0])>0)break;h.pop()}h.push(p)}h.pop();return h};
 return [...half(q),...half(q.reverse())];
}
// The same stroke somewhere else, or in another color. Rainbow-like strokes become plain.
function inkMoved(s,dx,dy){
 return {...inkStroke(s.color,s.hl,s.parts.map(({pieces,path,undashed,...p})=>({...p,d:p.d.replace(/M(-?\d+) (-?\d+)/g,(_,x,y)=>`M${+x+dx} ${+y+dy}`)}))),...(s.at?{at:s.at.map(([x,y])=>[x+dx,y+dy])}:{}),...(s.x||s.y?{x:s.x,y:s.y}:{})};
}
function inkRecolor(s,color){
 const was=new Map([1,.8,.85].map(k=>[inkShade(s.color,k),inkShade(color,k)])),own=!s.at&&s.parts.every(p=>p.c);
 const parts=s.parts.map(({pieces,path,undashed,...p})=>{if(!p.c)return p;if(s.at&&INK_MIX.includes(p.c)&&p.c!==s.color)return {...p,c:color};if(own&&!p.f){const {c,...r}=p;return r}return {...p,c:was.get(p.c)||p.c}});
 return {...inkStroke(color,s.hl,parts),...(s.at?{at:s.at}:{}),...(s.x||s.y?{x:s.x,y:s.y}:{})};
}
// A shape between two points, as points for the pen. Lines close to straight or 45 degrees snap to it.
function inkShape(kind,[x0,y0],[x1,y1],w){
 const pts=[],add=(x,y)=>pts.push([Math.min(INK_W,Math.max(0,x)),Math.max(0,y),w]),to=(ax,ay,bx,by)=>{const n=Math.max(1,Math.ceil(Math.hypot(bx-ax,by-ay)/200));for(let i=0;i<=n;i++)add(ax+(bx-ax)*i/n,ay+(by-ay)*i/n);add(bx,by)};
 if(Math.hypot(x1-x0,y1-y0)<60)return null;
 if(kind==='box'){to(x0,y0,x1,y0);to(x1,y0,x1,y1);to(x1,y1,x0,y1);to(x0,y1,x0,y0);return pts}
 if(kind==='oval'){const cx=(x0+x1)/2,cy=(y0+y1)/2;for(let i=0;i<=48;i++)add(cx+(x1-x0)/2*Math.cos(i*Math.PI/24),cy+(y1-y0)/2*Math.sin(i*Math.PI/24));return pts}
 const a=Math.atan2(y1-y0,x1-x0),near=Math.round(a/(Math.PI/4))*Math.PI/4,len=Math.hypot(x1-x0,y1-y0),b=Math.abs(a-near)<.07?near:a;x1=x0+len*Math.cos(b);y1=y0+len*Math.sin(b);
 to(x0,y0,x1,y1);
 if(kind==='arrow'){const h=Math.min(len*.4,Math.max(260,w*5));for(const s of [2.6,-2.6]){const hx=x1+h*Math.cos(b+s),hy=y1+h*Math.sin(b+s);to(x1,y1,hx,hy);to(hx,hy,x1,y1)}}
 return pts;
}
const inkAttrs=p=>({'stroke-width':p.w,...(p.c?{stroke:p.c}:{}),...(p.f?{fill:p.c}:{}),...(p.o?{'stroke-opacity':p.o}:{}),...(p.dash?{'stroke-dasharray':p.dash}:{}),d:p.d});
const inkPartsHtml=parts=>parts.map(p=>`<path ${Object.entries(inkAttrs(p)).map(([k,v])=>`${k}='${v}'`).join(' ')}/>`).join('');
function inkSvg(strokes,paper,tint='white',maxH=INK_MAX_H,print=false){
 const h=Math.min(maxH,Math.max(2400,Math.ceil(Math.max(...strokes.map(s=>s.box[3]+(s.y||0)))+400)));
 const tile=inkTile(paper,true),bg=print?inkPrintLines(paper,h,true):tile?`<defs><pattern id='p' width='${tile.w}' height='${tile.h}' patternUnits='userSpaceOnUse'>${inkTileHtml(tile)}</pattern></defs><rect width='${INK_W}' height='${h}' fill='url(#p)'/>`:'';
 const svg=`<svg xmlns='http://www.w3.org/2000/svg' width='1000' height='${Math.round(h/10)}' viewBox='0 0 ${INK_W} ${h}' data-paper='${paper}' data-tint='${tint}'><rect width='${INK_W}' height='${h}' fill='${inkTint(tint)}'/>${bg}<g fill='none' stroke-linecap='round' stroke-linejoin='round'>${strokes.map(s=>`<g stroke='${s.color}'${s.x||s.y?` transform='translate(${s.x||0} ${s.y||0})'`:''}${s.hl?` class='hl' style='mix-blend-mode:multiply'`:''}${s.at?` data-at='${s.at.join(' ').replace(/,/g,' ')}'`:''}>${inkPartsHtml(s.parts)}</g>`).join('')}</g></svg>`;
 return 'data:image/svg+xml,'+svg.replace(/[%#<>"]/g,encodeURIComponent);
}
// Reads a saved drawing back. Anything that isn't a plain stroke is ignored; null when it isn't a drawing.
function readInk(src){
 try{
  const doc=new DOMParser().parseFromString(decodeURIComponent(src.slice(src.indexOf(',')+1)),'image/svg+xml'),root=doc.documentElement;
  if(root.nodeName!=='svg'||!root.dataset.paper)return null;
  const strokes=[...root.querySelectorAll('g[stroke]')].filter(g=>isHex(g.getAttribute('stroke'))).map(g=>{
   const parts=[...g.querySelectorAll('path')].map(p=>{const c=p.getAttribute('stroke'),o=+p.getAttribute('stroke-opacity'),dash=p.getAttribute('stroke-dasharray')||'';return {w:+p.getAttribute('stroke-width'),...(isHex(c)?{c,...(p.getAttribute('fill')===c?{f:1}:{})}:{}),...(o>0&&o<1?{o}:{}),...(/^\d+ \d+$/.test(dash)?{dash}:{}),d:p.getAttribute('d')||''}}).filter(p=>p.w>0&&/^M[-\d Mqlh]+$/.test(p.d));
   if(!parts.length)return null;
   const s=inkStroke(g.getAttribute('stroke'),g.classList.contains('hl'),parts),m=/^translate\((-?\d+) (-?\d+)\)$/.exec(g.getAttribute('transform')||'');
   if(m){s.x=+m[1];s.y=+m[2]}
   const at=g.dataset.at;if(/^-?\d+( -?\d+)*$/.test(at||'')){const n=at.split(' ').map(Number);if(n.length%2===0)s.at=Array.from({length:n.length/2},(_,i)=>[n[i*2],n[i*2+1]])}
   return s;
  }).filter(Boolean);
  return {strokes,paper:inkIn(INK_PAPERS,root.dataset.paper),tint:inkIn(INK_TINTS,root.dataset.tint)};
 }catch{return null}
}
/* ---- Page designs and borders ----
 Only for page notes. They are drawn in one picture behind the text and the ink, in CSS pixels of the 800 wide sheet.
 A design (note.paper) is PAGE_TILE high and repeats down a long page; a border (note.border) goes around the whole page. */
const INK_DESIGNS=[['summary','Lesson summary'],['todo','To-do and notes'],['week','Weekly plan'],['vocab','Vocabulary'],['qa','Q and A'],['mind','Mind map']];
const INK_BORDERS=[['none','No border'],['frame','Classic frame'],['stitch','Stitched'],['flowers','Flower corners'],['vine','Leafy vine'],['lace','Scalloped lace'],['hearts','Hearts and stars'],['bow','Ribbon bow'],['clouds','Clouds'],['cat','Peeking cat'],['checker','Checkered'],['spiral','Spiral notebook'],['washi','Washi tape']];
const PAGE_TILE=1120,isDesign=k=>INK_DESIGNS.some(x=>x[0]===k);
// Inside a border the boxes of the checklist move in, so the border doesn't cover them.
const inkLook=(paper,border)=>paper==='check'&&border!=='none'?'checkin':paper;
const dLine=(x,y,X,Y,c='#a3b8c4',w=1.2)=>`<path d="M${x} ${y}L${X} ${Y}" stroke="${c}" stroke-width="${w}" fill="none"/>`;
const dRows=(x,X,y,n,step=32)=>{let d='';for(let i=0;i<n;i++)d+=`M${x} ${y+i*step}H${X}`;return `<path d="${d}" stroke="#a3b8c4" stroke-width="1.2" fill="none"/>`};
const dBox=(x,y,w,h,r,fill,stroke='none',sw=1.2,more='')=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" ${more}/>`;
const dText=(x,y,t,size=17,mid=false)=>`<text x="${x}" y="${y}" font-size="${size}" font-weight="650" fill="#4f6875"${mid?' text-anchor="middle"':''}>${t}</text>`;
const dAt=(x,y,s,r,g)=>`<g transform="translate(${x} ${y}) rotate(${r}) scale(${s})">${g}</g>`;
// first, last: which of its repeats on a long page this is.
function pageDesign(k,first=true,last=true){
 const colors=['#fbd5dc','#fde3c8','#fcf1c2','#d8efd6','#d3e8f8','#e4dbf7'];
 switch(k){
  case 'summary':return dText(48,57,'Topic')+dLine(102,63.5,520,63.5)+dText(548,57,'Date')+dLine(594,63.5,752,63.5)+dBox(44,74,712,30,8,'#dcebf5')+dText(58,95,'Main ideas')+dRows(48,752,141.5,12)+dBox(44,520,712,30,8,'#fde7c9')+dText(58,541,'Important words')+dRows(48,752,587.5,7)+dBox(44,808,712,264,14,'#e6f4ea')+dText(62,836,'Summary');
  case 'todo':{const n=last?31:35;let s='';// the list goes on without a gap, so typed tasks keep their boxes
   for(let i=0;i<n;i++)s+=dBox(48,83+i*32,17,17,4,'none','#6f8c9a',1.6);return (first?dText(48,59,'To do',23):'')+s+dRows(78,376,107.5,n)+dBox(400,32,356,1040,16,'#fff3c4')+dText(422,61,'Notes',20)+dRows(422,734,107.5,30)}
  case 'week':return dText(48,59,'My week',23)+['Monday','Tuesday','Wednesday','Thursday','Friday','Weekend'].map((d,i)=>{const x=44+i%2*362,y=76+(i>>1)*336;return `<path d="M${x} ${y+38}v-24a14 14 0 0 1 14-14h322a14 14 0 0 1 14 14v24z" fill="${colors[i]}"/>`+dBox(x,y,350,324,14,'none','#a3b8c4',1.4)+dText(x+175,y+25,d,17,true)}).join('');
  case 'vocab':return dBox(44,42,712,40,10,'#e4dbf7')+dText(58,68,'Word')+dText(290,68,'Meaning')+dRows(44,756,143.5,15,64)+dLine(272,42,272,1039.5);
  case 'qa':{let s='';for(let i=0;i<5;i++){const y=48+i*192,tag=(cy,c,t)=>`<circle cx="64" cy="${cy}" r="15" fill="${c}"/>`+dText(64,cy+6,t,17,true);s+=tag(y+16,'#cfe6f7','Q')+tag(y+48,'#d3ecd2','A')+dRows(92,752,y+31.5,5)}return s}
  case 'mind':return [[166,250],[634,250],[150,576],[650,576],[166,902],[634,902]].map(([x,y],i)=>dLine(400,576,x,y,'#b3c4cd',4)+`<ellipse cx="${x}" cy="${y}" rx="112" ry="76" fill="${colors[[0,1,3,4,5,2][i]]}"/>`).join('')+'<ellipse cx="400" cy="576" rx="124" ry="86" fill="#fff" stroke="#50707f" stroke-width="3"/>';
 }
 return '';
}
const dFlower=c=>[0,72,144,216,288].map(r=>`<ellipse cy="-7" rx="4.6" ry="6.5" fill="${c}" transform="rotate(${r})"/>`).join('')+'<circle r="3.6" fill="#f3c64e"/>',dLeaf=(c='#8dbb8a')=>`<path d="M0 0C5-6 5-14 0-20C-5-14-5-6 0 0Z" fill="${c}"/>`;
const dHeart='<path d="M0 7C-12-2-7-10 0-4C7-10 12-2 0 7Z" fill="#f29bb0"/>',dStar='<path d="M0-8 2.3-2.6 8-2.3 3.6 1.5 5 7.2 0 4-5 7.2-3.6 1.5-8-2.3-2.3-2.6Z" fill="#f4c653"/>';
const dPaw='<g fill="#d8a47f"><ellipse cy="3" rx="6" ry="5"/><circle cx="-7" cy="-3" r="2.6"/><circle cx="-2.5" cy="-6.5" r="2.6"/><circle cx="2.5" cy="-6.5" r="2.6"/><circle cx="7" cy="-3" r="2.6"/></g>';
const dCat='<path d="M-30 0C-32-22-28-30-24-44L-10-34H10L24-44C28-30 32-22 30 0Z" fill="#f2c9a1"/><path d="M-22-36-12-31-21-26ZM22-36 12-31 21-26Z" fill="#eea9a0"/><circle cx="-11" cy="-17" r="2.7" fill="#4a3a33"/><circle cx="11" cy="-17" r="2.7" fill="#4a3a33"/><path d="M-4-11Q-2-8 0-11Q2-8 4-11" fill="none" stroke="#4a3a33" stroke-width="1.6" stroke-linecap="round"/><circle cx="-18" cy="-10" r="3.5" fill="#f3b3ab"/><circle cx="18" cy="-10" r="3.5" fill="#f3b3ab"/>';
const dBow='<path d="M0 0C-10-14-26-14-25 0C-26 14-10 13 0 0C10-14 26-14 25 0C26 14 10 13 0 0Z" fill="#f3a7bb"/><path d="M-2 3-11 25-4 21 0 27 4 21 11 25 2 3Z" fill="#f3a7bb"/><circle r="5" fill="#d9718d"/>';
const dCloud='<path d="M-20 8a8 8 0 0 1 1-16 12 12 0 0 1 22-4 10 10 0 0 1 15 8 6.5 6.5 0 0 1 1 12Z" fill="#e8f4fd" stroke="#9cc6e3" stroke-width="1.4"/>';
// The border k around a page of W by H. The paper's lines stop at it: its edge is filled with the paper's color first.
function pageBorder(k,W,H,fill){
 const edge=(t,r,b,l)=>`<path d="M0 0H${W}V${H}H0ZM${l} ${t}V${H-b}H${W-r}V${t}Z" fill="${fill}"/>`,frame=(m,c,w,r=0,more='')=>dBox(m,m,W-2*m,H-2*m,r,'none',c,w,more);
 const spread=(a,b,step)=>{const n=Math.max(1,Math.round((b-a)/step));return Array.from({length:n+1},(_,i)=>+(a+(b-a)*i/n).toFixed(2))};
 // Points around the page, m from the edge: [x, y, side]
 const around=(m,step)=>[...spread(m,W-m,step).flatMap(x=>[[x,m,0],[x,H-m,2]]),...spread(m,H-m,step).slice(1,-1).flatMap(y=>[[m,y,3],[W-m,y,1]])];
 const corners=(m,g)=>[[m,m,0],[W-m,m,90],[W-m,H-m,180],[m,H-m,270]].map(([x,y,r])=>dAt(x,y,1,r,g)).join('');
 switch(k){
  case 'frame':return edge(40,30,36,30)+frame(12,'#50707f',3)+frame(20,'#50707f',1.3);
  case 'stitch':return edge(40,30,36,30)+frame(16,'#d98a7b',3,20,'stroke-dasharray="13 9" stroke-linecap="round"');
  case 'flowers':return edge(40,30,36,30)+frame(18,'#c4d6bf',1.6)+corners(22,dAt(12,-3,1,95,dLeaf())+dAt(-3,12,1,175,dLeaf())+dAt(42,-3,.9,95,dLeaf('#a9cfa2'))+dAt(-3,42,.9,175,dLeaf('#a9cfa2'))+dAt(0,0,1.3,0,dFlower('#f3a3b8'))+dAt(34,-3,.85,0,dFlower('#f7c3a1'))+dAt(-3,34,.85,0,dFlower('#c3b1ea')));
  case 'vine':return edge(40,30,36,30)+frame(17,'#7fae7c',2.2,12)+around(17,34).map(([x,y,s],i)=>dAt(x,y,.75,s*90+(i%4<2?50:130),dLeaf(i%3?'#8dbb8a':'#b3d5a4'))).join('');
  case 'lace':{const n=Math.round(W/20),s=W/n,a=spread(16,H-16,20);let d='';for(let i=0;i<n;i++)d+=`M${s*i} 14a${s/2} ${s/2} 0 0 0 ${s} 0ZM${s*i} ${H-14}a${s/2} ${s/2} 0 0 1 ${s} 0Z`;const h=a[1]-a[0];for(const y of a.slice(0,-1))d+=`M14 ${y}a${h/2} ${h/2} 0 0 1 0 ${h}ZM${W-14} ${y}a${h/2} ${h/2} 0 0 0 0 ${h}Z`;
   return edge(40,33,36,33)+`<path d="M0 0H${W}V${H}H0ZM15 15V${H-15}H${W-15}V15Z" fill="#f7c9d6"/><path d="${d}" fill="#f7c9d6"/>`+frame(29,'#ee9fb6',2.4,0,'stroke-dasharray="0 6" stroke-linecap="round"')}
  case 'hearts':return edge(40,32,36,32)+around(18,30).map(([x,y],i)=>dAt(x,y,1,0,i%4===0||i%4===3?dHeart:dStar)).join('');
  case 'bow':return edge(46,30,36,30)+frame(18,'#efabbd',2.6,16)+dAt(W/2,19,.95,0,dBow);
  case 'clouds':return edge(46,0,42,0)+spread(36,W-36,104).map((x,i)=>dAt(x,i%2?20:27,i%2?.9:1.1,0,dCloud)+dAt(x,H-(i%2?22:14),i%2?1.1:.9,0,dCloud)).join('')+spread(88,W-88,208).map((x,i)=>dAt(x,i%2?34:12,.7,0,dStar)+dAt(x,H-(i%2?12:30),.7,0,dStar)).join('');
  case 'cat':return edge(40,30,36,30)+frame(16,'#d8a47f',2.4,14)+dAt(34,33,.8,-20,dPaw)+dAt(W-34,33,.8,20,dPaw)+dAt(34,H-32,.8,10,dPaw)+dAt(W-80,H-15,1.35,0,dCat);
  case 'checker':{const n=2*Math.round(W/25),s=W/n,p=['','',''],cell=(x,y,h,c)=>{p[c]+=`M${+x.toFixed(2)} ${+y.toFixed(2)}h${s}v${+h.toFixed(2)}h${-s}z`};for(let i=0;i<n;i++)for(const j of [0,1]){cell(i*s,j*s,s,i%2+j);cell(i*s,H-(j+1)*s,s,i%2+j)}
   for(let y=2*s,j=0;y<H-2*s-.01;y+=s,j++){const h=Math.min(s,H-2*s-y);for(const i of [0,1]){cell(i*s,y,h,i+j%2);cell(W-(i+1)*s,y,h,i+j%2)}}
   return edge(40,32,36,32)+p.map((d,i)=>`<path d="${d}" fill="${['#e2f0e6','#b5d8c0','#86bd98'][i]}"/>`).join('')+frame(2*s,'#86bd98',1.4)}
  case 'spiral':return edge(0,0,0,36)+spread(26,H-26,38).map(y=>`<circle cx="22" cy="${y}" r="6.5" fill="#d9d3c6"/><path d="M-2 ${y-5}Q12 ${y-16} 22 ${y-1}" fill="none" stroke="#7c8890" stroke-width="3.4" stroke-linecap="round"/>`).join('');
  case 'washi':return edge(40,30,36,30)+frame(18,'#d5cdbb',1.4)+dAt(34,27,1,-38,'<rect x="-44" y="-12" width="88" height="24" fill="#f7b7c5"/><g fill="#fff"><circle cx="-32" r="3.4"/><circle cx="-16" r="3.4"/><circle r="3.4"/><circle cx="16" r="3.4"/><circle cx="32" r="3.4"/></g>')+dAt(W-34,27,1,38,'<rect x="-44" y="-12" width="88" height="24" fill="#a9d8cf"/><path d="M-38-12-26 12M-20-12-8 12M-2-12 10 12M16-12 28 12" stroke="#fff" stroke-width="5"/>');
 }
 return '';
}
const pageDecor=(paper,border,tint,h)=>{let s='';if(isDesign(paper)){for(let y=0;y<h-20;y+=PAGE_TILE)s+=`<g transform="translate(0 ${y})">${pageDesign(paper,!y,y+PAGE_TILE>=h-20)}</g>`}return s+pageBorder(border,800,h,inkTint(tint))};
// Fills the picture behind a sheet; h is the sheet's height.
const drawDecor=(svg,{paper,border='none',tint},h)=>{const key=[paper,border,tint,h].join();if(svg.dataset.key===key)return;svg.dataset.key=key;svg.setAttribute('viewBox',`0 0 800 ${h}`);svg.innerHTML=pageDecor(paper,border,tint,h)};
let writing=null;// the open writing session: {editor,finish,penBelow}
const inkPref=(k,v)=>{try{if(v===undefined)return localStorage.getItem(k);localStorage.setItem(k,v)}catch{return null}};
/* The drawing tools: one slim row. What belongs to a tool (its kinds, thickness, smoothing) is in a small window
   that opens under the tool when it is tapped, and closes by itself when the pen touches the page. */
// The pens as pictures. --c is the ink, --pc the body: gray until the pen is chosen.
function penArt(k){
 const body=(y,w=17)=>`<path d="M${20-w/2} ${y}h${w}V96h-${w}z" fill="var(--pc)"/><path d="M${20-w/2} ${y}h${w*.28}V96h-${w*.28}z" fill="#fff" opacity=".28"/><path d="M${20+w*.26} ${y}h${w*.24}V96h-${w*.24}z" fill="#000" opacity=".12"/>`;
 const art={
  pen:`<path d="M18.6 14h2.8l1 7h-4.8z" fill="var(--c)"/><path d="M17.6 21h4.8L28 50H12z" fill="#e3e7ea"/><path d="M17.6 21h1.6L16 50h-4z" fill="#fff"/><path d="M12 50h16v4H12z" fill="#b9c1c8"/>${body(54,16)}`,
  fountain:`<path d="M20 6c5 9 8 17 8 25l-4 14h-8l-4-14c0-8 3-16 8-25z" fill="#dde2e6" stroke="#b9c1c8" stroke-width=".8"/><path d="M20 6c-5 9-8 17-8 25l4 14h1c-2-14 0-28 3-39z" fill="#fff"/><path d="M20 8v22" stroke="var(--c)" stroke-width="1.7"/><circle cx="20" cy="31" r="2.6" fill="var(--c)"/><path d="M14 45h12l2 7H12z" fill="#aeb7bf"/>${body(52,16)}`,
  brush:`<path d="M14 9l12 6-1 14H15z" fill="var(--c)"/><path d="M15 27h10l3 20H12z" fill="#e3e7ea"/><path d="M15 27h2.500l-2 20H12z" fill="#fff"/><path d="M11 47h18v5H11z" fill="#aeb7bf"/>${body(52,18)}`,
  pencil:`<path d="M20 9l9 32H11z" fill="#f1ddc1"/><path d="M20 9l3 32h-7z" fill="#e6cba6"/><path d="M20 9l3.4 12h-6.800z" fill="var(--c)"/><path d="M11 41q3-4 6 0 3-4 6 0 3-4 6 0v6H11z" fill="var(--pc)"/>${body(43,18)}`,
  hl:`<path d="M15 15q5-6 10 0v13H15z" fill="var(--c)"/><path d="M13 27h14l3 17H10z" fill="#e3e7ea"/><path d="M13 27h3l-2 17h-4z" fill="#fff"/><path d="M9 44h22v52H9z" fill="#dfe4e8"/><path d="M9 54h22v14H9z" fill="var(--pc)"/><path d="M26 44h5v52h-5z" fill="#000" opacity=".08"/>`,
  flat:`<path d="M14 17l12-8v19H14z" fill="var(--c)"/><path d="M12 27h16l2 17H10z" fill="#e3e7ea"/><path d="M12 27h3l-1 17h-4z" fill="#fff"/><path d="M9 44h22v52H9z" fill="#dfe4e8"/><path d="M9 54h22v14H9z" fill="var(--pc)"/><path d="M26 44h5v52h-5z" fill="#000" opacity=".08"/>`,
  can:`<path d="M17 14h6v6h-6z" fill="var(--c)"/><path d="M13 26q0-6 7-6t7 6z" fill="#c9d0d6"/><path d="M9 28q0-3 3-3h16q3 0 3 3v68H9z" fill="var(--pc)"/><path d="M9 28q0-3 3-3h3v71H9z" fill="#fff" opacity=".28"/><path d="M9 50h22v22H9z" fill="#fff" opacity=".75"/><g fill="var(--c)"><circle cx="8" cy="12" r="1.5"/><circle cx="4" cy="17" r="1.2"/><circle cx="10" cy="18" r="1.2"/><circle cx="4" cy="8" r="1"/></g>`};
 art.line=art.hl.replace('M15 15q5-6 10 0v13H15z','M14 12h12v16H14z')+'<path d="M3 5h34" stroke="var(--c)" stroke-width="5" stroke-linecap="round"/>';
 return `<svg viewBox="0 0 40 96" aria-hidden="true">${art[k]||art.can}</svg>`;
}
const INK_BOX_KEY='jasync-pen-box',INK_BOX_MAX=10,INK_BOX_FIRST=[{tool:'pen',style:'pen',color:'#1f2933',size:42},{tool:'pen',style:'fountain',color:'#2f62d9',size:60},{tool:'hl',style:'hl',color:'#fff3a3',size:280},{tool:'fancy',style:'hearts',color:'#e0559f',size:70}];
/* Undo steps of handwriting: the strokes before each change, and in marks what the note's text was at that moment. */
const INK_UNDO_MAX=200,inkHistory=()=>({undo:[],redo:[],marks:[],mark:''});
/* The writing tools, and what pens, fingers and the mouse do; shared by handwriting inside typed notes and by page
   notes. view does the drawing: live(stroke), wipe(), add(stroke), redraw(),
   shift(stroke) for how far it was moved, pan(dx,dy), and optionally tap(e) and pinch. */
function inkPad({bar,el,view,steady,strokes,paper,tint='white',border='',maxH,changed,onPaper,done,history=inkHistory()}){
 const btn=(attr,label,ico)=>`<button type="button" class="ink-btn" ${attr} title="${label}" aria-label="${label}">${tbIco(ico)}</button>`;
 const tools=document.createElement('div');tools.className='ink-bar';
 tools.innerHTML=`<button type="button" class="ink-type" data-ink-done title="Back to typing" aria-label="Back to typing"><b>T</b> <span>Type</span></button><span class="ink-group ink-steps">${btn('data-ink-undo','Undo','M9 14 4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11')}${btn('data-ink-redo','Redo','m15 14 5-5-5-5M20 9H9.5a5.5 5.5 0 0 0 0 11H13')}</span><span class="ink-group ink-tools" role="group" aria-label="Tool">${btn('data-ink-tool="pen"','Pens','M12 2.500l5.5 9-3 7h-5l-3-7zM12 3v8M9 21.500h6')}<button type="button" class="ink-btn" data-ink-tool="fancy" title="Graffiti pens" aria-label="Graffiti pens"><svg class="tb-ico ink-can" viewBox="0 0 24 24" aria-hidden="true"><defs><linearGradient id="inkCan" gradientUnits="userSpaceOnUse" x1="5" y1="9" x2="15" y2="22"><stop offset=".08" stop-color="#e5484d"/><stop offset=".26" stop-color="#f58a2b"/><stop offset=".42" stop-color="#efc02e"/><stop offset=".58" stop-color="#4fb548"/><stop offset=".76" stop-color="#2f8fe5"/><stop offset=".94" stop-color="#8a55dc"/></linearGradient></defs><path d="M5 10.5h10V20a1.5 1.5 0 0 1-1.5 1.5h-7A1.5 1.5 0 0 1 5 20z" fill="url(#inkCan)" stroke="url(#inkCan)"/><path d="M7 10V7.5h6V10M8.8 7V4.5h2.4V7"/><g stroke-width="2.6"><path stroke="#e5484d" d="M15.5 5h.01"/><path stroke="#efb02e" d="M19 2.8h.01"/><path stroke="#2f8fe5" d="M19 7.2h.01"/><path stroke="#8a55dc" d="M22 5h.01"/></g></svg></button>${btn('data-ink-tool="hl"','Highlighters','M9 14l-3 3v2h4l2-2M9 14l7-9 4 3-7 9zM3 22h12')}${btn('data-ink-tool="erase"','Eraser','M8 20l-5-5L13 5l6 6-9 9zM8 10l6 6M8 20h12')}${btn('data-ink-tool="lasso"','Select: move, copy, color or delete','M7.5 16.500C4.5 15.5 3 13.3 3 10.8 3 7 7 4 12 4s9 3 9 6.8-4 6.7-9 6.700c-.8 0-1.5 0-2.2-.2M7.5 16.500a2 2 0 1 0 2.3.8M8 19.500c0 1-.5 2-1.5 2.5')}${btn('data-ink-tool="shape"','Lines and shapes','M4 4h9v9H4zM15.5 21a5.5 5.5 0 1 0 0-11')}</span><span class="ink-group ink-colors" role="group" aria-label="Color" data-ink-colors></span><span class="ink-group ink-sizes" role="group" aria-label="Thickness" data-ink-sizes></span><span class="ink-group ink-picked" hidden><span></span>${btn('data-ink-copysel','Copy','M9 9h11v11H9zM5 15H4V4h11v1')}${btn('data-ink-delsel','Delete','M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13')}</span><span class="ink-group ink-end">${btn('data-ink-open="box"','My pens','M3 9h18v11H3zM7 9V4l1.5-2L10 4v5M14 9V4l1.5-2L17 4v5M9 14h6')}${btn('data-ink-open="more"','More','M5 12h.01M12 12h.01M19 12h.01')}</span><div class="ink-panel" data-panel="tool" hidden></div><div class="ink-panel ink-palette" data-panel="color" hidden></div><div class="ink-panel" data-panel="box" hidden></div><div class="ink-panel" data-panel="paper" hidden></div><div class="ink-panel" data-panel="more" hidden><h4>More</h4><button type="button" class="ink-row" data-ink-open="paper"><i class="ink-sheet"></i>Paper<small></small></button><button type="button" class="ink-row" data-ink-finger title="When off, only the pen writes and a finger scrolls.">Finger writing<i class="ink-switch"></i></button><button type="button" class="ink-row" data-note-preview>${tbIco('M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM9 12a3 3 0 1 0 6 0 3 3 0 1 0-6 0')}<span>Preview the note</span></button></div><span class="ink-status" role="status"></span>`;
 // Each tool's color, size and style, and the quick colors, as last used on this device.
 const q=s=>tools.querySelector(s),pick={pen:{color:INK_COLORS[0][1],size:42,style:'pen',smooth:0},fancy:{color:'#e0559f',size:70,style:'hearts',mix:false,smooth:0},hl:{color:HIGHLIGHTS[0][1],size:280,style:'hl',smooth:0},shape:{color:INK_COLORS[0][1],size:42,style:'line'},erase:{size:90,style:'whole',only:false,back:false,scribble:false},lasso:{}};
 const quick={pen:INK_COLORS.map(x=>x[1]),hl:HIGHLIGHTS.map(x=>x[1])},recent={pen:[],hl:[]};
 let tool='pen',lastPen='pen',open='',box=INK_BOX_FIRST,boxEdit=false;
 const okPen=o=>['pen','fancy','hl'].includes(o?.tool)&&INK_STYLES[o.tool].some(([s])=>s===o.style)&&isHex(o.color)&&o.size>=INK_RANGE[o.tool][0]&&o.size<=INK_RANGE[o.tool][1];
 try{
  const old=JSON.parse(inkPref('jasync-ink-tools')||'{}');
  for(const k in pick){const o=old[k]||{},[lo,hi]=INK_RANGE[k]||[1,0];if(isHex(o.color)&&pick[k].color)pick[k].color=o.color;if(o.size>=lo&&o.size<=hi)pick[k].size=o.size;if(INK_STYLES[k]?.some(([s])=>s===o.style))pick[k].style=o.style;if('smooth' in pick[k]&&o.smooth>=0&&o.smooth<=100)pick[k].smooth=o.smooth;for(const x of ['mix','only','back','scribble'])if(x in pick[k])pick[k][x]=o[x]===true}
  for(const k in quick)if(old.quick?.[k]?.length===6&&old.quick[k].every(isHex))quick[k]=old.quick[k];
 }catch{}
 try{const b=JSON.parse(inkPref(INK_BOX_KEY)||'null');if(Array.isArray(b))box=b.filter(okPen).slice(0,INK_BOX_MAX)}catch{}
 const keepPick=()=>inkPref('jasync-ink-tools',JSON.stringify({...pick,quick})),keepBox=()=>inkPref(INK_BOX_KEY,JSON.stringify(box));
 const kind=()=>tool==='hl'?'hl':'pen',hasColor=()=>tool==='lasso'?picked.size>0:!!pick[tool].color&&!INK_GRADIENTS[pick[tool].style];
 // A color that isn't on the bar takes the place of the one used longest ago; the others stay where they are.
 const useColor=c=>{
  if(tool==='lasso')return colorPicked(c);
  const list=quick[kind()],used=recent[kind()];pick[tool].color=c;if(tool==='fancy')pick.fancy.mix=false;
  if(!list.includes(c)){const i=list.map((x,i)=>[used.lastIndexOf(x),-i]).reduce((b,x,i,a)=>x[0]<a[b][0]||(x[0]===a[b][0]&&x[1]<a[b][1])?i:b,0);list[i]=c}
  used.push(c);keepPick();
 };
 const canMix=()=>tool==='fancy'&&INK_STAMPS.includes(pick.fancy.style),mixed=()=>canMix()&&pick.fancy.mix;
 const nameOf=c=>[...INK_COLORS,...HIGHLIGHTS].find(x=>x[1]===c)?.[0]||c;
 const dot=c=>`<button type="button" class="ink-color" data-ink-color="${c}" style="--c:${c}" title="${nameOf(c)}" aria-label="${nameOf(c)}" aria-pressed="${c===pick[tool].color&&!mixed()}"></button>`;
 const mixDot=()=>canMix()?`<button type="button" class="ink-color ink-mix" data-ink-mix title="Mixed colors" aria-label="Mixed colors" aria-pressed="${mixed()}"></button>`:'';
 // A little sample of each style, drawn with the pen itself.
 const sample=(t,style,p=pick[t])=>{
  if(t==='erase'){
   // The whole line fading away, or a line with a gap where the eraser is.
   const rub=(x,y)=>`<g transform="translate(${x} ${y}) rotate(-35)"><rect x="-7" y="-4.5" width="14" height="9" rx="2.2" fill="#f28bab" stroke="currentColor" stroke-width="1.5"/><path d="M-1.5-4.5v9" stroke="currentColor" stroke-width="1.5"/></g>`;
   return `<svg viewBox="0 0 48 26" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-linecap="round">${style==='whole'?`<path d="M4 19h31" stroke-width="2.6" stroke-dasharray=".1 5" opacity=".6"/>${rub(39,13)}`:`<path d="M4 19h10M34 19h10" stroke-width="3.2"/>${rub(24,13)}`}</g></svg>`;
  }
  if(INK_STAMPS.includes(style)){
   const leaf=style==='leaves',s=inkMake({pts:leaf?Array.from({length:20},(_,i)=>[60+i*42,270+60*Math.sin(i/3),9]):[[475,265]],style,size:leaf?105:128,color:p.color,mix:p.mix});
   return `<svg viewBox="0 0 950 520" aria-hidden="true"><g fill="none" stroke="${s.color}" stroke-linecap="round" stroke-linejoin="round">${inkPartsHtml(s.parts)}</g></svg>`;
  }
  const wave=Array.from({length:25},(_,i)=>[90+i*32,260+130*Math.sin(i/3.8),90]),shape=t==='shape'&&inkShape(style,style==='line'||style==='arrow'?[120,440]:[150,90],[style==='box'||style==='oval'?800:850,style==='box'||style==='oval'?430:80],60);
  const s=inkMake({pts:shape||wave,style:t==='shape'?'pen':style,size:t==='shape'?60:90,color:p.color,hl:false});
  return `<svg viewBox="0 0 950 520" aria-hidden="true"><g fill="none" stroke="${t==='shape'?'currentColor':s.color}" stroke-linecap="round" stroke-linejoin="round">${inkPartsHtml(s.parts)}</g></svg>`;
 };
 // One line drawn with the tool as it is set now, about as big as on the page.
 const tryOut=()=>{
  const p=pick[tool],W=3700,H=620,straight=tool==='shape'||(tool==='hl'&&p.style==='line'),pts=straight?inkShape(tool==='shape'?p.style:'line',[W*(p.style==='line'?.1:.32),H*(p.style==='box'||p.style==='oval'?.15:.5)],[W*(p.style==='line'?.9:.68),H*(p.style==='box'||p.style==='oval'?.85:.5)],p.size):Array.from({length:60},(_,i)=>[W*.08+i*W*.84/59,H/2+H*.2*Math.sin(i/6),p.size]);
  const s=inkMake({pts,style:straight?'pen':p.style,size:p.size,color:p.color,hl:tool==='hl',mix:mixed()});
  return `<svg viewBox="0 0 ${W} ${H}" aria-hidden="true"><g fill="none" stroke="${s.color}" stroke-linecap="round" stroke-linejoin="round">${inkPartsHtml(s.parts)}</g></svg>`;
 };
 const mm=(n,d=1)=>(n*.021).toFixed(d)+' mm',nameOfStyle=(t,k)=>INK_STYLES[t].find(([x])=>x===k)?.[1]||'';
 const {undo,redo,marks}=history;let penOnly=inkPref(INK_PEN_KEY)==='1',penSeen=penOnly,act=null,pan=null,queued=false,told=false,copying=false;const fingers=new Set();
 const show=k=>{open=k;if(k!=='box')boxEdit=false;paint()},closePanel=()=>{if(open)show('')};
 // "Copy a color from the page": the next touch takes the color of the ink under it.
 const setCopying=on=>{if(on===copying)return;copying=on;el.classList.toggle('is-copying',on);if(on)toast('Tap a line on the page to use its color.',4000)};
 // The stroke under a point, the top one first, and the part of it that was hit.
 const under=(x,y,skipWhite=false)=>{
  for(const s of [...pad.strokes].reverse()){
   const [dx,dy]=view.shift?.(s)||[0,0],p=[...s.parts].reverse().find(p=>{hit.lineWidth=p.w+60;return !(skipWhite&&p.c==='#ffffff')&&(hit.isPointInStroke(p.path,x-dx,y-dy)||(p.f&&hit.isPointInPath(p.path,x-dx,y-dy)))});
   if(p)return {s,p};
  }
  return null;
 };
 const copyColor=e=>{
  const f=under(...at(e),true);setCopying(false);
  if(!f)return toast('There is no line there. The color stays the same.',3000);
  const c=f.p.c||f.s.color;useColor(tool==='hl'?pastelColor(c):c);paint();toast('Color copied');
 };
 /* Select: circle strokes (or tap one) to move, copy, color or delete them. */
 const picked=new Set();let lay=null;
 const boxOf=list=>{let b=[1e9,1e9,-1e9,-1e9];for(const s of list){const [dx,dy]=view.shift?.(s)||[0,0];b=[Math.min(b[0],s.box[0]+dx),Math.min(b[1],s.box[1]+dy),Math.max(b[2],s.box[2]+dx),Math.max(b[3],s.box[3]+dy)]}return b};
 const drawLasso=()=>{
  const line=act?.loop;if(!picked.size&&!line){lay?.remove();lay=null;return}
  if(!lay){lay=document.createElementNS('http://www.w3.org/2000/svg','svg');lay.setAttribute('class','ink-lasso');el.append(lay)}
  const r=el.getBoundingClientRect();lay.setAttribute('viewBox',`0 0 ${INK_W} ${r.height/r.width*INK_W}`);
  const b=picked.size&&boxOf(picked);
  lay.innerHTML=line?`<path d="M${line.map(p=>p.map(Math.round).join(' ')).join('L')}z"/>`:`<rect x="${b[0]-60}" y="${b[1]-60}" width="${b[2]-b[0]+120}" height="${b[3]-b[1]+120}" rx="60"/>`;
 };
 const setPicked=list=>{const had=picked.size;picked.clear();for(const s of list)picked.add(s);drawLasso();if(had||picked.size)paint()};
 const swap=(list,f)=>{const m=new Map([...list].map(s=>[s,f(s)]));return [pad.strokes.map(s=>m.get(s)||s),[...m.values()]]};
 const colorPicked=c=>{const [next,now]=swap(picked,s=>inkRecolor(s,s.hl?pastelColor(c):c));change(next,now);view.redraw()};
 const copyPicked=()=>{
  const b=boxOf(picked),dx=b[2]+300<INK_W?250:-Math.min(250,Math.round(b[0])),dy=b[3]+300<maxH?250:0,now=pad.strokes.filter(s=>picked.has(s)).map(s=>inkMoved(s,dx,dy));
  change([...pad.strokes,...now],now);view.redraw();toast('Copied. Drag it where you want it.');
 };
 const deletePicked=()=>{change(pad.strokes.filter(s=>!picked.has(s)));view.redraw()};
 const pickIn=loop=>{
  if(loop.length<4||loop.every(([x,y])=>Math.hypot(x-loop[0][0],y-loop[0][1])<80)){const f=under(...loop[0]);return setPicked(f?[f.s]:[])}
  setPicked(pad.strokes.filter(s=>inkWithin(s,loop,view.shift?.(s))>.5));
  if(!picked.size)toast('Nothing is inside. Draw a circle around your handwriting.',3000);
 };
 // A paper as a small picture; the ones with something at the left are shown smaller, so it can be seen.
 const sheetCss=(k,tint,px)=>{const s=inkPaperCss(k,tint,px,1.8);return `background-color:${s.backgroundColor};background-image:${s.backgroundImage.replace(/"/g,'&quot;')};background-size:${s.backgroundSize}`};
 // Page notes (they have a border, even if it is 'none') also get page designs and borders, each on its own tab.
 let paperTab='lines';
 const small=(w,h,html)=>`<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMin slice" aria-hidden="true">${html}</svg>`;
 const PANEL={
  paper(){
   const pick=(kind,k,n,on,css,art='')=>`<button type="button" data-ink-${kind}="${k}" aria-pressed="${on}"><i style="${css}">${art}</i>${n}</button>`,plain='background-color:'+inkTint(pad.tint);
   const tab=border?paperTab:'lines',list={
    lines:()=>INK_PAPERS.map(([k,n])=>pick('paper',k,n,k===pad.paper,sheetCss(k,pad.tint,k==='cornell'?90:k==='check'||k==='margin'?45:k==='music'?48:36))),
    designs:()=>INK_DESIGNS.map(([k,n])=>pick('paper',k,n,k===pad.paper,plain,small(800,PAGE_TILE,pageDesign(k)))),
    borders:()=>INK_BORDERS.map(([k,n])=>pick('border',k,n,k===pad.border,plain,small(200,240,pageBorder(k,200,240,inkTint(pad.tint)))))}[tab]();
   return `<h4>Paper</h4>${border?`<div class="ink-tabs" role="group" aria-label="Kind of paper">${[['lines','Lines'],['designs','Designs'],['borders','Borders']].map(([k,n])=>`<button type="button" data-ink-tab="${k}" aria-pressed="${k===tab}">${n}</button>`).join('')}</div>`:''}<b>Color</b><div class="ink-tints" role="group" aria-label="Paper color">${INK_TINTS.map(([k,n,c])=>`<button type="button" data-ink-tint="${k}" title="${n}" aria-label="${n}" aria-pressed="${k===pad.tint}" style="--c:${c}"></button>`).join('')}</div><b>${{lines:'Style',designs:'Page design',borders:'Border'}[tab]}</b><div class="ink-papers${tab==='lines'?'':' is-'+tab}">${list.join('')}</div>`;
  },
  tool(){
   const p=pick[tool],art=tool==='pen'||tool==='hl',list=INK_STYLES[tool],style=([k,n])=>`<button type="button" class="${art?'ink-pen':'ink-style'}" data-ink-style="${k}" title="${n}" aria-label="${n}" aria-pressed="${k===p.style}">${art?penArt(k):sample(tool,k)}</button>`;
   const kinds=tool==='fancy'?`<b>Cute</b><div class="ink-kinds is-fancy">${list.slice(0,10).map(style).join('')}</div><b>Colorful</b><div class="ink-kinds is-fancy">${list.slice(10).map(style).join('')}</div>`:`<div class="ink-kinds ${art?'is-pens':'is-'+tool}">${list.map(style).join('')}</div>`;
   const [lo,hi]=INK_RANGE[tool],slide=(label,attr,min,max,v)=>`<label class="ink-range"><span>${label}<output></output></span><input type="range" ${attr} min="${min}" max="${max}" value="${v}"></label>`,flag=(k,label)=>`<button type="button" class="ink-row" data-ink-flag="${k}" aria-pressed="${p[k]}">${label}<i class="ink-switch"></i></button>`;
   return `<h4>${tool==='erase'?'Eraser':nameOfStyle(tool,p.style)}</h4>${kinds}${tool==='erase'?'':'<div class="ink-try"></div>'}${slide(tool==='erase'?'Eraser size':'Thickness','data-ink-range',lo,hi,p.size)}${'smooth' in p?slide('Smoothing','data-ink-smooth',0,100,p.smooth):''}${tool==='erase'?flag('scribble','Scribble to erase')+flag('only','Erase highlighter only')+flag('back','Go back to the pen after erasing')+`<button type="button" class="ink-row is-danger" data-ink-clear>${tbIco('M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13')}<span>Clear page</span></button>`:`${hasColor()?`<b>Color</b><div class="ink-swatches">${quick[kind()].map(dot).join('')}${mixDot()}<button type="button" class="ink-color ink-all" data-ink-panel title="More colors" aria-label="More colors"></button></div>`:'<p>This pen brings its own colors.</p>'}${tool==='shape'?'':'<button type="button" class="ink-add" data-ink-keep>Add to My pens</button>'}`}`;
  },
  color(){
   const p=pick[tool];if(!p.color&&tool!=='lasso')return '';
   return `<h4>Colors</h4>${INK_PALETTES[kind()].map(([n,l])=>`<b>${n}</b><div class="ink-swatches" role="group" aria-label="${n}">${l.map(dot).join('')}</div>`).join('')}<div class="ink-more"><label class="ink-own"><i></i>Your own color<input type="color" data-ink-own value="${p.color||'#1f2933'}" aria-label="Your own color"></label>${tool==='lasso'?'':`<button type="button" class="ink-own" data-ink-copy>${tbIco('M4 20l1-4 8-8 3 3-8 8zM12 6l6 6M15 9l3-3a2 2 0 0 0-3-3l-3 3')}Copy from page</button>`}</div>`;
  },
  box(){
   return `<h4>My pens${box.length?`<button type="button" class="ink-edit" data-ink-boxedit>${boxEdit?'Done':'Edit'}</button>`:''}</h4>${box.length?`<div class="ink-box${boxEdit?' is-edit':''}">${box.map((p,i)=>`<button type="button" class="ink-pen" data-ink-box="${i}" style="--c:${p.color};--pc:${p.color}" title="${boxEdit?'Remove: ':''}${nameOfStyle(p.tool,p.style)}" aria-label="${boxEdit?'Remove: ':''}${nameOfStyle(p.tool,p.style)}">${penArt(p.tool==='fancy'?'can':p.style)}${p.tool==='fancy'?`<span class="ink-label">${sample('fancy',p.style,p)}</span>`:''}<small>${mm(p.size)}</small></button>`).join('')}</div>`:'<p>Save the pens you use most, with their color and thickness. Tap a pen, then “Add to My pens”.</p>'}`;
  }};
 const paint=()=>{
  const p=pick[tool],lasso=tool==='lasso';
  tools.querySelectorAll('[data-ink-tool]').forEach(b=>{b.setAttribute('aria-pressed',String(b.dataset.inkTool===tool));if(pick[b.dataset.inkTool].color)b.style.setProperty('--c',pick[b.dataset.inkTool].color)});
  q('[data-ink-colors]').hidden=!hasColor();q('[data-ink-colors]').classList.toggle('is-hl',tool==='hl');
  if(hasColor())q('[data-ink-colors]').innerHTML=quick[kind()].map(dot).join('')+mixDot();
  q('[data-ink-sizes]').hidden=lasso;
  if(!lasso)q('[data-ink-sizes]').innerHTML=INK_SIZES[tool].map(([n,w],i)=>`<button type="button" class="ink-btn" data-ink-size="${w}" title="${n}" aria-label="${n}" aria-pressed="${w===p.size}"><i class="${tool==='erase'?'is-ring':''}" style="--d:${[5,9,14][i]}px"></i></button>`).join('');
  q('.ink-picked').hidden=!lasso;q('.ink-picked>span').textContent=picked.size?'':'Circle what you want to select';q('[data-ink-copysel]').hidden=q('[data-ink-delsel]').hidden=!picked.size;
  // The tool's own window is kept ready; the others are filled when they open.
  const keys={tool:lasso?'':tool+p.color+p.style+p.mix+p.only+p.back+p.scribble+quick[kind()].join(),color:open==='color'||!lasso?tool+p.color+p.mix+quick[kind()].join():'',box:open==='box'?JSON.stringify(box)+boxEdit:'',paper:open==='paper'?[pad.paper,pad.tint,pad.border,paperTab].join():''};
  q('[data-ink-open="paper"] small').textContent=[...INK_PAPERS,...INK_DESIGNS].find(x=>x[0]===pad.paper)[1]+(border&&pad.border!=='none'?' + border':'');q('.ink-sheet').style.backgroundColor=inkTint(pad.tint);
  for(const w of tools.querySelectorAll('.ink-panel')){
   const k=w.dataset.panel;if(keys[k]&&w.dataset.for!==keys[k]){w.dataset.for=keys[k];w.innerHTML=PANEL[k]()}
   w.hidden=k!==open;
  }
  const w=q('[data-panel="tool"]');
  if(!lasso){
   w.style.setProperty('--c',p.color||'#3b4650');
   const out=(s,v,t)=>{const i=w.querySelector(s);if(!i)return;if(+i.value!==v)i.value=v;i.parentElement.querySelector('output').textContent=t};
   out('[data-ink-range]',p.size,mm(p.size));out('[data-ink-smooth]',p.smooth,p.smooth?p.smooth+'%':'Off');
   const t=w.querySelector('.ink-try');if(t&&open==='tool')t.innerHTML=tryOut();
  }
  tools.querySelectorAll('[data-ink-open]').forEach(b=>b.setAttribute('aria-expanded',String(b.dataset.inkOpen===open)));q(`[data-ink-tool="${tool}"]`).setAttribute('aria-expanded',String(open==='tool'));
  if(open){
   // Under the button it belongs to, inside the bar.
   const to=open==='tool'?q(`[data-ink-tool="${tool}"]`):open==='color'?q('[data-ink-colors]'):q(`[data-ink-open="${open==='paper'?'more':open}"]`),win=q(`[data-panel="${open}"]`),b=tools.getBoundingClientRect(),t=to.getBoundingClientRect();
   win.style.left=Math.max(0,Math.min(b.width-win.offsetWidth,t.left-b.left+t.width/2-win.offsetWidth/2))+'px';
   // Never past the bottom of the note's window or the screen; what doesn't fit scrolls inside.
   const end=Math.min(innerHeight,tools.closest('.modal')?.getBoundingClientRect().bottom??1e9);win.style.maxHeight=Math.max(230,end-b.bottom-26)+'px';
  }
  q('[data-ink-undo]').disabled=!undo.length;q('[data-ink-redo]').disabled=!redo.length;{const b=q('[data-ink-clear]');if(b)b.disabled=!pad.strokes.length}
  q('[data-ink-finger]').hidden=!penOnly&&!penSeen;q('[data-ink-finger]').setAttribute('aria-pressed',String(!penOnly));
 };
 // The tools' height can change: keep the note in place and the writing layer right on top of it.
 const repaint=()=>{steady(paint);view.settle?.()};
 const setPenOnly=on=>{penOnly=on;inkPref(INK_PEN_KEY,on?'1':'0');repaint()};
 const change=(next,now=[])=>{undo.push(pad.strokes);redo.length=0;marks.length=undo.length-1;marks.push(history.mark);if(undo.length>INK_UNDO_MAX){undo.shift();marks.shift()}pad.strokes=next;picked.clear();for(const s of now)picked.add(s);drawLasso();paint();changed()};
 const step=(from,to)=>{if(act||!from.length)return;to.push(pad.strokes);pad.strokes=from.pop();picked.clear();drawLasso();view.redraw();paint();changed()};
 const at=e=>{const r=el.getBoundingClientRect();return [Math.min(INK_W,Math.max(0,(e.clientX-r.left)/r.width*INK_W)),Math.min(maxH,Math.max(0,(e.clientY-r.top)/r.width*INK_W))]};
 const drawLive=()=>{queued=false;const s=act?.pts&&drawn();if(s)view.live(s);else if(act?.pts)view.wipe()};
 // The stroke so far; null while a shape is still too small.
 const drawn=()=>{if(!act.shape)return inkMake(act);const p=act.pts,pts=inkShape(act.shape,p[0],p[p.length-1],act.size);return pts&&inkMake({...act,style:'pen',pts})};
 const addPoint=e=>{
  let [x,y]=at(e);if(act.scrib)act.scrib.push([x,y]);const l=act.pts[act.pts.length-1];
  // Smoothing: the line follows the pen a little behind, so a shaky hand doesn't show. up() adds the real end.
  if(act.smooth&&l&&!act.shape){act.tail=[x,y];const k=1-act.smooth*.0085,m=act.soft||l;x=m[0]+(x-m[0])*k;y=m[1]+(y-m[1])*k;act.soft=[x,y]}
  if(act.shape&&l){act.pts[1]=[x,y,act.size];return}if(l&&Math.hypot(x-l[0],y-l[1])<18)return;
  let w=act.size;
  if(!act.hl&&(act.style==='pen'||act.style==='fountain')&&!act.shape&&e.pointerType==='pen'&&e.pressure>0){act.press=act.press==null?e.pressure:act.press*.65+e.pressure*.35;const st=Math.max(4,act.size/8);w=Math.max(st,Math.round(act.size*(.45+1.1*act.press)/st)*st)}
  act.pts.push([x,y,w]);
 };
 const hit=document.createElement('canvas').getContext('2d');hit.lineCap=hit.lineJoin='round';
 // A circle as big as the eraser, while it is down.
 let tip=null,tipDraw=0;
 const showTip=(e,R)=>{if(!tip){tip=document.createElement('i');tip.className='ink-tip';document.body.append(tip)}const d=Math.max(6,R*2/INK_W*el.getBoundingClientRect().width);tip.style.cssText=`width:${d}px;height:${d}px;left:${e.clientX-d/2}px;top:${e.clientY-d/2}px`};
 const endTip=()=>{tip?.remove();tip=null;if(tipDraw){cancelAnimationFrame(tipDraw);tipDraw=0;return true}return false};
 const eraseTo=e=>{
  const only=pick.erase.only,R=pick.erase.size,[x,y]=at(e),[px,py]=act.from;showTip(e,R);
  if(pick.erase.style==='part'){
   act.from=[x,y];let cut=false;const next=[];
   for(const s of pad.strokes){if(only&&!s.hl){next.push(s);continue}const [dx,dy]=view.shift?.(s)||[0,0],k=inkCut(s,[px-dx,py-dy],[x-dx,y-dy],R);if(k!==s)cut=true;if(k)next.push(k)}
   if(cut){pad.strokes=next;if(!tipDraw)tipDraw=requestAnimationFrame(()=>{tipDraw=0;view.redraw()})}
   return;
  }
  const n=Math.max(1,Math.ceil(Math.hypot(x-px,y-py)/R));act.from=[x,y];
  const pts=Array.from({length:n},(_,i)=>[px+(x-px)*(i+1)/n,py+(y-py)*(i+1)/n]);
  const left=pad.strokes.filter(s=>{if(only&&!s.hl)return true;const [dx,dy]=view.shift?.(s)||[0,0];return !pts.some(([c,d])=>{const a=c-dx,b=d-dy;return a>s.box[0]-R&&a<s.box[2]+R&&b>s.box[1]-R&&b<s.box[3]+R&&s.parts.some(p=>{hit.lineWidth=p.w+R*2;return hit.isPointInStroke(p.path,a,b)||(p.f&&hit.isPointInPath(p.path,a,b))})})});
  if(left.length!==pad.strokes.length){pad.strokes=left;view.redraw()}
 };
 const cancel=()=>{if(!act)return;endTip();if((act.erase||act.drag)&&pad.strokes!==act.before){pad.strokes=act.before;view.redraw()}if(act.drag){picked.clear();for(const s of act.list)picked.add(s)}view.wipe();act=null;drawLasso()};
 /* The first touch of a pen turns finger writing off, so a resting hand leaves no marks; a finger then scrolls.
    Without a pen, one finger writes and two fingers scroll. */
 const down=e=>{
  e.preventDefault();
  if(e.pointerType==='pen'){
   pad.lastPen=Date.now();pan=null;if(act&&act.type!=='pen')cancel();
   if(!penSeen){penSeen=true;setPenOnly(true);document.documentElement.classList.add('has-pen');view.settle?.()}
  }else if(e.pointerType==='touch'){
   fingers.add(e.pointerId);
   if(act?.type==='pen'||(penOnly&&Date.now()-pad.lastPen<500))return;
   if(penOnly||fingers.size>1){cancel();pan={id:e.pointerId,x:e.clientX,y:e.clientY,x0:e.clientX,y0:e.clientY,t:Date.now(),many:fingers.size>1};try{el.setPointerCapture(e.pointerId)}catch{}return}
  }else if(e.button!==0)return;
  if(act)return;
  closePanel();
  if(copying)return copyColor(e);
  try{el.setPointerCapture(e.pointerId)}catch{}
  // The pen's own eraser end or side button erases too.
  const erase=tool==='erase'||(e.pointerType==='pen'&&(e.buttons&34)>0);
  act={id:e.pointerId,type:e.pointerType,erase,before:pad.strokes};
  if(erase){setPicked([]);act.from=at(e);eraseTo(e)}
  else if(tool==='lasso'){
   const [x,y]=at(e),b=picked.size?boxOf(picked):null;
   if(b&&x>b[0]-90&&x<b[2]+90&&y>b[1]-90&&y<b[3]+90)Object.assign(act,{drag:[x,y],list:[...picked],box:b});else{setPicked([]);act.loop=[[x,y]]}
  }
  else{const p=pick[tool];Object.assign(act,{hl:tool==='hl',color:p.color,size:p.size,style:tool==='shape'?'pen':p.style,mix:mixed(),smooth:p.smooth||0,shape:tool==='shape'?p.style:tool==='hl'&&p.style==='line'?'line':'',pts:[],scrib:tool==='pen'&&pick.erase.scribble?[]:null});addPoint(e);drawLive()}
 };
 const dragTo=()=>{const m=new Map(act.list.map(s=>[s,inkMoved(s,...act.moved)]));pad.strokes=act.before.map(s=>m.get(s)||s);picked.clear();for(const s of m.values())picked.add(s);view.redraw();drawLasso()};
 const move=e=>{
  if(pan&&e.pointerId===pan.id){
   const dx=e.clientX-pan.x,dy=e.clientY-pan.y;pan.x=e.clientX;pan.y=e.clientY;
   if(!(view.pinch&&fingers.size>1))view.pan(dx,dy);
   return;
  }
  if(!act||e.pointerId!==act.id)return;
  if(act.type==='pen')pad.lastPen=Date.now();
  const all=e.getCoalescedEvents?.()||[];
  if(act.loop){act.loop.push(at(e));return drawLasso()}
  if(act.drag){
   const [x,y]=at(e),b=act.box,dx=Math.round(Math.max(-b[0],Math.min(INK_W-b[2],x-act.drag[0]))),dy=Math.round(Math.max(-b[1],Math.min(maxH-b[3],y-act.drag[1])));
   if(act.moved||Math.hypot(dx,dy)>40){act.moved=[dx,dy];if(!tipDraw)tipDraw=requestAnimationFrame(()=>{tipDraw=0;if(act?.moved)dragTo()})}
   return;
  }
  for(const c of all.length?all:[e])act.erase?eraseTo(c):addPoint(c);
  if(!act.erase&&!queued){queued=true;requestAnimationFrame(drawLive)}
 };
 const up=e=>{
  fingers.delete(e.pointerId);
  if(pan?.id===e.pointerId){
   const p=pan;pan=null;
   // Someone who used a pen before and now tries a finger would only see the page scroll: say how to change that.
   if(!pad.lastPen&&!p.many&&!told&&Math.hypot(e.clientX-p.x0,e.clientY-p.y0)>30){told=true;toast('Only the pen writes now. To use your finger, tap “Finger writing”.',5000)}
   if(e.type==='pointerup'&&!p.many&&Date.now()-p.t<300&&Math.hypot(e.clientX-p.x0,e.clientY-p.y0)<8&&Date.now()-pad.lastPen>1000)view.tap?.(e);
  }
  if(!act||e.pointerId!==act.id)return;
  if(act.type==='pen')pad.lastPen=Date.now();
  if(e.type==='pointercancel'&&act.type==='touch')return cancel();
  if(act.loop){const l=act.loop;act=null;return pickIn(l)}
  if(act.drag){if(tipDraw){cancelAnimationFrame(tipDraw);tipDraw=0}if(act.moved){dragTo();const now=pad.strokes,list=[...picked];pad.strokes=act.before;act=null;change(now,list)}else act=null;return}
  if(act.erase){const now=pad.strokes,before=act.before,back=pick.erase.back&&tool==='erase'&&now!==before;act=null;if(endTip())view.redraw();if(now!==before){pad.strokes=before;change(now)}if(back){tool=lastPen;repaint()}return}
  if(act.tail){const [x,y]=act.tail,l=act.pts[act.pts.length-1];if(Math.hypot(x-l[0],y-l[1])>18)act.pts.push([x,y,l[2]])}
  // Scribbling over something with the pen erases it, if that is on in the eraser's window.
  const area=act.scrib&&inkScribble(act.scrib);
  if(area){const left=pad.strokes.filter(s=>(pick.erase.only&&!s.hl)||inkWithin(s,area,view.shift?.(s))<.6);if(left.length<pad.strokes.length){view.wipe();act=null;change(left);return view.redraw()}}
  const s=drawn();view.wipe();act=null;if(s){change([...pad.strokes,s]);view.add(s)}
 };
 el.addEventListener('pointerdown',down);el.addEventListener('pointermove',move);el.addEventListener('pointerup',up);el.addEventListener('pointercancel',up);
 el.addEventListener('contextmenu',e=>e.preventDefault());
 ['touchstart','touchmove'].forEach(t=>el.addEventListener(t,e=>e.preventDefault(),{passive:false}));// no handwriting-to-text, zoom or page drag on iPad
 tools.addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b)return;const d=b.dataset;
  if('inkTool' in d){
   // Tapping a tool opens its window; tapping it again closes it.
   const same=tool===d.inkTool;tool=d.inkTool;if(['pen','fancy','hl'].includes(tool))lastPen=tool;setCopying(false);if(!same)setPicked([]);
   open=tool==='lasso'||(same&&open==='tool')?'':'tool';return repaint();
  }
  // Opens on the tab of the paper in use.
  if(d.inkOpen==='paper')paperTab=isDesign(pad.paper)?'designs':'lines';
  if('inkOpen' in d)return show(open===d.inkOpen?'':d.inkOpen);
  if('inkFlag' in d){pick[tool][d.inkFlag]=!pick[tool][d.inkFlag];keepPick();if(d.inkFlag==='scribble'&&pick.erase.scribble)toast('Scribble over your writing with the pen to erase it.',2600);return paint()}
  if('inkTab' in d){paperTab=d.inkTab;paint();q('[data-panel="paper"]').scrollTop=0;return q(`[data-ink-tab="${paperTab}"]`).focus({preventScroll:true})}
  if('inkPaper' in d||'inkTint' in d||'inkBorder' in d){
   // The window stays open, so papers can be tried one after another.
   if('inkPaper' in d)pad.paper=d.inkPaper;else if('inkBorder' in d)pad.border=d.inkBorder;else pad.tint=d.inkTint;
   setPicked([]);onPaper();const y=q('[data-panel="paper"]').scrollTop;paint();q('[data-panel="paper"]').scrollTop=y;return q(`[data-ink-${'inkPaper' in d?'paper':'inkBorder' in d?'border':'tint'}="${d.inkPaper||d.inkBorder||d.inkTint}"]`).focus({preventScroll:true});
  }
  if('inkKeep' in d){
   const p=pick[tool],n={tool,style:p.style,color:p.color,size:p.size,mix:mixed(),smooth:p.smooth},id=x=>[x.tool,x.style,x.color,x.size,!!x.mix].join();
   if(box.some(x=>id(x)===id(n)))return toast('This pen is already in My pens.');
   if(box.length>=INK_BOX_MAX)return toast('My pens is full. Remove one first.',3000);
   box=[...box,n];keepBox();return show('box');
  }
  if('inkBoxedit' in d){boxEdit=!boxEdit;return paint()}
  if('inkBox' in d){
   const p=box[+d.inkBox];if(boxEdit){box=box.filter(x=>x!==p);if(!box.length)boxEdit=false;keepBox();return paint()}
   tool=lastPen=p.tool;setPicked([]);Object.assign(pick[tool],{style:p.style,size:p.size,...(p.smooth>=0?{smooth:p.smooth}:{})});useColor(p.color);if(tool==='fancy')pick.fancy.mix=!!p.mix;keepPick();open='';return repaint();
  }
  if('inkCopysel' in d)return copyPicked();if('inkDelsel' in d)return deletePicked();
  if('inkStyle' in d){pick[tool].style=d.inkStyle;keepPick();return repaint()}
  if('inkPanel' in d)return show('color');
  if('inkCopy' in d){closePanel();setCopying(true);return}
  if('inkMix' in d){pick.fancy.mix=!pick.fancy.mix;keepPick();return paint()}
  // The chosen color again: all colors.
  if('inkColor' in d&&b.parentElement.matches('[data-ink-colors]')&&b.getAttribute('aria-pressed')==='true')return show(open==='color'?'':'color');
  if('inkColor' in d)useColor(d.inkColor);else if('inkSize' in d){pick[tool].size=+d.inkSize;keepPick()}
  else if('inkUndo' in d)return step(undo,redo);else if('inkRedo' in d)return step(redo,undo);
  else if('inkClear' in d){closePanel();change([]);view.redraw();return toast('Erased. Tap Undo to bring it back.',3000)}
  else if('inkFinger' in d)return setPenOnly(!penOnly);
  else if('inkDone' in d)return done(true);
  paint();
 });
 tools.addEventListener('input',e=>{const k=e.target.matches('[data-ink-range]')?'size':e.target.matches('[data-ink-smooth]')?'smooth':'';if(k){pick[tool][k]=+e.target.value;keepPick();paint()}});
 tools.addEventListener('change',e=>{if(e.target.matches('[data-ink-own]')&&isHex(e.target.value)){useColor(tool==='hl'?pastelColor(e.target.value):e.target.value);paint()}});
 const pad={strokes,paper,tint,border,lastPen:0,down,cancel,paint,undo:()=>step(undo,redo),redo:()=>step(redo,undo),
  // Escape closes the open window first, then lets go of what is selected.
  escape(){if(open){show('');return true}if(picked.size){setPicked([]);return true}return false},
  remove(){if(!picked.size)return false;deletePicked();return true},
  penBusy:()=>act?.type==='pen'||Date.now()-pad.lastPen<500,
  status:t=>{q('.ink-status').textContent=t},
  endStroke(){if(act?.pts)up({pointerId:act.id,type:'end'});cancel()},
  show(){closeToolbarMenus();steady(()=>{paint();bar.append(tools);bar.classList.add('is-writing')});if(document.activeElement&&document.activeElement!==document.body)document.activeElement.blur()},// also puts the on-screen keyboard away
  hide(){open='';picked.clear();drawLasso();steady(()=>{tools.remove();bar.classList.remove('is-writing')})}};
 return pad;
}
// Taps outside, keys, and leaving the app while writing. Returns a function that stops listening.
function inkSession({pad,inside,host,finish,hide}){
 const onClick=e=>{
  if(inside.some(x=>x.contains(e.target))||e.target.closest?.('.note-jump,#toast'))return;
  // A resting hand can tap the note just as the pen lifts; buttons and everything outside the note always count.
  if(Date.now()-pad.lastPen<300&&host.contains(e.target)&&!e.target.closest('button,a,input,select,label'))return;
  finish();
 };
 const onKey=e=>{
  const key=e.key.toLowerCase(),mod=e.ctrlKey||e.metaKey;
  if(mod&&(key==='s'||key==='k')){finish();return}
  if(key==='escape'){if(!pad.escape())finish(true)}
  else if((key==='delete'||key==='backspace')&&!e.target.matches?.('input,select')&&pad.remove());
  else if(mod&&key==='z')e.shiftKey?pad.redo():pad.undo();
  else if(mod&&key==='y')pad.redo();
  else return;
  e.preventDefault();e.stopPropagation();
 };
 document.addEventListener('visibilitychange',hide);addEventListener('pagehide',hide);document.addEventListener('keydown',onKey,true);document.addEventListener('click',onClick,true);
 return ()=>{document.removeEventListener('visibilitychange',hide);removeEventListener('pagehide',hide);document.removeEventListener('keydown',onKey,true);document.removeEventListener('click',onClick,true)};
}
/* Autosave: the first change gives the handwriting a draft id (setId puts it in the note); later ones update that
   picture on this device. It goes to the cloud when writing ends or the app is left (or, after a crash, the next
   time it opens, because it is marked pending). A draft that was uploaded gets a new id at the end: devices keep
   the first copy they get of a picture, so an id must never change its content once others may have seen it. */
function inkSaver({src,dirty,setId,status}){
 let draft=null,timer=null,uploaded=false;
 const put=(id,s)=>{imgCache.set(id,s);return putFileBlob(IMG_PREFIX+id,s,'','image')};
 const keep=()=>{
  clearTimeout(timer);timer=null;if(!draft&&!dirty())return null;
  const s=src(),first=!draft;draft??=uid('');const id=draft;setPending(id,true);
  put(id,s).then(()=>{if(draft===id&&!timer)status('Saved')}).catch(()=>status('Not saved yet'));
  if(first)setId(id);
  return s;
 };
 return {keep,waiting:()=>!!timer,started:()=>!!draft,
  soon(){status('Saving…');timer??=setTimeout(keep,1000)},
  stop(){clearTimeout(timer);timer=null},
  // Leaving the app or switching tabs: save now, and send this version to the cloud.
  hide(){if(!document.hidden&&!timer)return;const s=(timer||draft)&&keep();if(s){uploaded=true;uploadImage(draft,s)}},
  drop(){if(!draft)return;const id=draft;draft=null;setPending(id,false);imgCache.delete(id);deleteFileBlob(IMG_PREFIX+id);if(uploaded)imgRef(id)?.delete().catch(()=>{})},
  end(){
   // The draft may have been sent from another moment (back online), so check the pending list as well.
   if(draft&&!pendingImages().includes(draft))uploaded=true;
   const s=src();
   if(!draft||uploaded){setId(adoptImage(s,true));this.drop()}else{put(draft,s).catch(()=>{});uploadImage(draft,s);setId(draft)}
   if(s.length>IMG_CLOUD_MAX)toast('This handwriting is too big to sync, so it stays on this device only. Start a new note or part to carry on.',7000);
   return s;
  }};
}
// The writing and typing tools differ in height: scroll by the difference, so the note stays put under the pen.
const inkSteady=(editor,scroller)=>fn=>{const y=editor.getBoundingClientRect().top;fn();const d=editor.getBoundingClientRect().top-y;if(d)scroller.scrollTo({top:scroller.scrollTop+d,behavior:'instant'})};
const isBlankNode=n=>n.nodeType===3?!n.textContent.trim():n.nodeType!==1||(!n.textContent.trim()&&!n.matches('img,table,hr')&&!n.querySelector('img,table,hr,li'));
/* ---- Handwriting inside a typed note ----
 Typed notes are for typing: new drawings are made in page notes. Drawings that are already in a typed note stay,
 and can be edited or deleted by tapping them (showDrawing). */
const lastContent=ed=>[...ed.childNodes].reverse().find(n=>!isBlankNode(n))||null;
/* The handwriting is a picture inside the text; while writing, a canvas lies exactly over that picture, so the
   note's text never holds anything unfinished. */
function startWriting(editor,img){
 if(writing)writing.finish();
 const host=editor.closest('.note-sheet'),bar=document.querySelector(`.editor-toolbar[data-target="${editor.id}"]`);if(!host||!bar)return false;
 const scroller=editor.closest('.modal')||document.scrollingElement;
 const editId=img.dataset.img||'';let firstStrokes=[],firstSrc='',firstPaper='blank',firstTint='white';
 if(editId){
  firstSrc=imgCache.get(editId)||img.getAttribute('src')||'';const saved=readInk(firstSrc);
  if(!saved)return false;
  firstStrokes=saved.strokes;firstPaper=saved.paper;firstTint=saved.tint;
 }
 const page=document.createElement('div');page.className='ink-page';page.innerHTML='<canvas></canvas><canvas class="ink-live"></canvas>';host.append(page);
 const [base,live]=page.querySelectorAll('canvas'),bx=base.getContext('2d'),lx=live.getContext('2d');
 let pageH=INK_H,k=1,shown=null,shownW=0;// k: canvas pixels per page unit
 const draw=(ctx,s)=>{ctx.strokeStyle=s.color;ctx.lineCap=ctx.lineJoin='round';ctx.globalCompositeOperation=s.hl&&ctx===bx?'multiply':'source-over';for(const p of s.parts){ctx.lineWidth=p.w;ctx.strokeStyle=p.c||s.color;ctx.globalAlpha=p.o||1;ctx.setLineDash(p.dash?p.dash.split(' ').map(Number):[]);if(p.f){ctx.fillStyle=p.c;ctx.fill(p.path)}ctx.stroke(p.path)}ctx.globalAlpha=1;ctx.setLineDash([]);ctx.globalCompositeOperation='source-over'};
 // The paper's lines over the whole page, kept until the paper or the height changes.
 let lines={};
 const paperLines=()=>{
  const t=inkTile(pad.paper,true);if(!t)return [];
  return t.p.map(([d,w,o,c='#4a6b82'])=>{const one=new Path2D(d),path=new Path2D();for(let y=0;y<pageH;y+=t.h)for(let x=0;x<INK_W;x+=t.w)path.addPath(one,new DOMMatrix([1,0,0,1,x,y]));return {path,w,o,c}});
 };
 const redraw=()=>{
  bx.setTransform(k,0,0,k,0,0);bx.fillStyle=inkTint(pad.tint);bx.fillRect(0,0,INK_W,pageH);
  const key=pad.paper+pageH;if(lines.key!==key)lines={key,list:paperLines()};
  bx.lineCap='round';for(const l of lines.list){bx.globalAlpha=l.o;bx.strokeStyle=l.c;bx.lineWidth=l.w;bx.stroke(l.path)}bx.globalAlpha=1;
  pad.strokes.forEach(s=>draw(bx,s));
 };
 // Keeps the canvas over the picture, wherever the text around it moves it.
 const follow=()=>{const r=img.getBoundingClientRect(),h=host.getBoundingClientRect();page.style.left=r.left-h.left-host.clientLeft+'px';page.style.top=r.top-h.top-host.clientTop+'px';page.style.width=r.width+'px';page.style.height=r.width*pageH/INK_W+'px';return r.width};
 const layout=()=>{
  // The picture is swapped for an empty one of the page's size, so the text below makes room.
  img.src=`data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='1000' height='${Math.round(pageH/10)}'/%3E`;
  const w=shownW=follow();if(!w)return;
  k=w*Math.min(3,devicePixelRatio||1)/INK_W;k=Math.min(k,Math.sqrt(14e6/(INK_W*pageH)));// tablets refuse very large canvases
  for(const c of [base,live]){c.width=Math.round(INK_W*k);c.height=Math.round(pageH*k)}
  lx.setTransform(k,0,0,k,0,0);redraw();
 };
 // The page always keeps empty space under the last line.
 const roomFor=y=>{const h=Math.min(INK_MAX_H,Math.ceil(y)+INK_ROOM);if(h>pageH){pageH=h;return true}return false};
 const bottom=()=>Math.max(0,...pad.strokes.map(s=>s.box[3]));
 const wipe=()=>{lx.save();lx.setTransform(1,0,0,1,0,0);const b=shown;b?lx.clearRect(b[0]*k-4,b[1]*k-4,(b[2]-b[0])*k+8,(b[3]-b[1])*k+8):lx.clearRect(0,0,live.width,live.height);lx.restore();shown=null};
 const view={wipe,settle:follow,
  live(s){if(shown)wipe();live.classList.toggle('is-hl',s.hl);draw(lx,s);shown=s.box},
  add(s){if(s.box[3]>pageH-INK_ROOM/2&&roomFor(s.box[3]))layout();else draw(bx,s)},
  redraw(){roomFor(bottom())?layout():redraw()},
  pan(dx,dy){scroller.scrollTop-=dy}};
 const steady=inkSteady(editor,scroller),dirty=()=>pad.strokes!==firstStrokes||((pad.paper!==firstPaper||pad.tint!==firstTint)&&pad.strokes.length>0);
 const noteChanged=()=>editor.dispatchEvent(new Event('input',{bubbles:true}));
 const changed=()=>{if(img.isConnected)saver.soon();else{saver.keep();stop()}};// disconnected: the note was redrawn underneath
 const pad=inkPad({bar,el:page,view,steady,strokes:firstStrokes,paper:firstPaper,tint:firstTint,maxH:INK_MAX_H,changed,onPaper(){redraw();if(pad.strokes.length)changed()},done:t=>finish(t)});
 const saver=inkSaver({src:()=>inkSvg(pad.strokes,pad.paper,pad.tint),dirty,status:pad.status,setId(id){const isNew=img.dataset.img!==id;img.dataset.img=id;delete img.dataset.inkBlank;if(isNew)noteChanged()}});
 const stop=()=>{off();saver.stop();sizes.disconnect();page.remove();pad.hide();writing=null};
 const finish=(type=false)=>{
  pad.endStroke();
  if(!img.isConnected){if(saver.waiting())saver.keep();if(writing)stop();return}
  stop();const had=saver.started();const next=img.nextSibling;
  if(!dirty()||!pad.strokes.length){
   if(!dirty()&&editId){img.src=firstSrc;img.dataset.img=editId}
   else img.remove();
   saver.drop();if(had||(editId&&!pad.strokes.length))noteChanged();
  }else{img.src=saver.end();noteChanged()}
  if(type){editor.focus({preventScroll:true});if(next?.nodeType===1&&next.isConnected)placeCaret(next)}
 };
 const off=inkSession({pad,inside:[page,bar],host,finish,hide:()=>saver.hide()});
 const sizes=new ResizeObserver(()=>{if(Math.abs(follow()-shownW)>.5){pad.cancel();layout()}});
 // A pen touching the empty space under the page: make the page reach there and write.
 const penBelow=e=>{const r=page.getBoundingClientRect();if(e.clientY<r.bottom||lastContent(editor)!==img)return false;if(roomFor((e.clientY-r.top)/r.width*INK_W))layout();pad.down(e);return true};
 writing={editor,finish,penBelow};
 pad.show();roomFor(bottom());
 layout();sizes.observe(editor);sizes.observe(host);
 page.scrollIntoView({block:'nearest'});
 return true;
}
/* A tapped drawing gets a frame with what can be done with it. In a page note, where the pen writes on top of
   everything, a drawing that came from a typed note can be viewed or deleted. */
let closeDrawing=()=>{};
function showDrawing(img){
 closeDrawing();
 const editor=img.closest('.note-editor'),host=editor.closest('.note-sheet'),page=!!pageOf(img),frame=document.createElement('div');frame.className='draw-frame';
 const btn=(k,label,ico,cls='')=>`<button type="button" class="${cls}" data-draw-${k}>${tbIco(ico)}${label}</button>`;
 frame.innerHTML=`<div role="group" aria-label="Drawing">${page?btn('view','View','M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM9 12a3 3 0 1 0 6 0 3 3 0 1 0-6 0'):btn('edit','Edit','M4 20l1-4L16 5l3 3L8 19zM14 7l3 3')}${btn('delete','Delete','M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13','is-danger')}</div>`;
 const place=()=>{if(!img.isConnected)return closeDrawing();const r=img.getBoundingClientRect(),h=host.getBoundingClientRect();frame.style.cssText=`left:${r.left-h.left-host.clientLeft}px;top:${r.top-h.top-host.clientTop}px;width:${r.width}px;height:${r.height}px`};
 host.append(frame);place();
 const sizes=new ResizeObserver(place);sizes.observe(editor);sizes.observe(img);
 const outside=e=>{if(!frame.contains(e.target))closeDrawing()},key=e=>{if(e.key!=='Escape')return;e.preventDefault();e.stopPropagation();closeDrawing()};
 document.addEventListener('pointerdown',outside,true);document.addEventListener('keydown',key,true);
 closeDrawing=()=>{closeDrawing=()=>{};sizes.disconnect();document.removeEventListener('pointerdown',outside,true);document.removeEventListener('keydown',key,true);frame.remove()};
 frame.addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b)return closeDrawing();
  closeDrawing();
  if('drawEdit' in b.dataset){if(!startWriting(editor,img))toast('This drawing isn’t on this device yet. Go online and open the note again.',4000)}
  else if('drawView' in b.dataset)openImageViewer(img.src,img.alt,editor);
  else{
   // Deleted the way typing deletes, so the note's own Undo brings it back.
   editor.focus({preventScroll:true});const r=document.createRange(),s=getSelection();r.selectNode(img);s.removeAllRanges();s.addRange(r);document.execCommand('delete');
   if(img.isConnected)img.remove();
   editor.dispatchEvent(new Event('input',{bubbles:true}));toast('Drawing deleted. Tap Undo to bring it back.',3500);
  }
 });
 frame.querySelector('button').focus({preventScroll:true});
}
/* Typed note -> page note: the text stays and can be written on. Asked first, because it can't be turned back. */
function askForPage(prefix){
 const note=resolveNote(prefix),editor=document.getElementById(prefix+'Body'),host=editor?.closest('.note-sheet'),actions=host?.querySelector('.lesson-actions');if(!note||note.page||!actions)return;
 closeDrawing();
 const old=host.querySelector('.to-page-ask');if(old)return old.remove();
 const box=document.createElement('div');box.className='to-page-ask';box.setAttribute('role','group');
 box.innerHTML='<b>Enable drawing on this note?</b><p>Your text stays, and you can write and draw on top of it. This makes it a handwriting note, and it can’t be changed back.</p><div><button type="button" class="ghost">Cancel</button><button type="button" class="primary">Enable</button></div>';
 actions.after(box);
 const [no,yes]=box.querySelectorAll('button');no.onclick=()=>box.remove();yes.focus({preventScroll:true});
 yes.onclick=()=>{
  if(writing)writing.finish();closeDrawing();
  const title=document.getElementById(prefix+'Title');if(title)note.title=title.value;
  note.body=editorBodyHtml(editor);note.page=true;note.updated=Date.now();save();writeNewPage=true;
  prefix==='gn'?generalModal(note):renderNotebook();
 };
}
document.addEventListener('click',e=>{const b=e.target.closest('[data-to-page]');if(b)askForPage(b.dataset.toPage)});
/* ---- Page notes ----
 A page note (note.page) is a sheet of paper: always PAGE_W wide inside, on every device, and only zoomed to fit,
 so its text wraps the same everywhere and ink can lie on top of words. note.ink is the id of its handwriting,
 kept like a picture. While the text is edited, each group of strokes moves with the word it lies on (s.x, s.y). */
const PAGE_W=800,PAGE_MIN_H=1132,PAGE_UNIT=INK_W/PAGE_W,PAGE_MAX_INK=400000,PAGE_MAX_ZOOM=2.5;
const PAGE_WRITE_ZOOM=.75;// small screens zoom in this far when writing starts
let writeNewPage=false;// a new page opens ready to write on
const pageSheets=new WeakMap();// .page-sheet -> its controls
const svgEl=(name,attrs={})=>{const x=document.createElementNS('http://www.w3.org/2000/svg',name);for(const k in attrs)x.setAttribute(k,attrs[k]);return x};
const pageOf=node=>pageSheets.get(node?.closest?.('.page-sheet'));
async function setupPage(prefix){
 const note=resolveNote(prefix),editor=document.getElementById(prefix+'Body');if(!note?.page||!editor)return;
 const host=editor.closest('.note-sheet'),bar=document.querySelector(`.editor-toolbar[data-target="${editor.id}"]`),scroller=editor.closest('.modal')||document.scrollingElement;
 const box=document.createElement('div');box.className='page-box';
 box.innerHTML='<div class="page-zoom" role="group" aria-label="Zoom"><button type="button" data-zoom="out" title="Zoom out" aria-label="Zoom out">−</button><button type="button" data-zoom="fit" title="Fit the page"></button><button type="button" data-zoom="in" title="Zoom in" aria-label="Zoom in">+</button></div><div class="page-view"><div class="page-size"><div class="page-sheet"></div></div></div>';
 editor.before(box);
 const viewEl=box.querySelector('.page-view'),size=box.querySelector('.page-size'),sheet=box.querySelector('.page-sheet');let cover=document.createElement('div');cover.className='page-cover';
 // Highlights are a layer of their own, so words stay readable through them.
 const layer=cls=>{const s=svgEl('svg',{class:'page-ink '+cls,'aria-hidden':'true'}),g=svgEl('g',{transform:`scale(${1/PAGE_UNIT})`});s.append(g);sheet.append(s);return g};
 sheet.append(editor);const hlLayer=layer('is-hl'),penLayer=layer('is-pen'),liveHl=layer('is-hl'),livePen=layer('is-pen');sheet.append(cover);
 if(!editor.childNodes.length)editor.innerHTML='<p><br></p>';
 let strokes=[],locked=!!note.ink,loading=locked,startSoon=false,zoom=1,fit=true;
 const decor=svgEl('svg',{class:'page-decor','aria-hidden':'true'});sheet.prepend(decor);
 const setPaper=(p,c,b)=>{const d=sheet.dataset;d.paper=isDesign(p)?p:inkIn(INK_PAPERS,p);d.tint=inkIn(INK_TINTS,c);d.border=inkIn(INK_BORDERS,b);Object.assign(sheet.style,inkPaperCss(inkLook(d.paper,d.border),d.tint,PAGE_UNIT))};setPaper(note.paper,note.tint,note.border);
 /* Zoom */
 const fitZoom=()=>Math.min(1.25,((viewEl.clientWidth||PAGE_W+6)-6)/PAGE_W);
 const sizeUp=()=>{size.style.width=PAGE_W*zoom+'px';size.style.height=sheet.offsetHeight*zoom+'px';drawDecor(decor,sheet.dataset,sheet.offsetHeight)};
 const setZoom=(z,x,y)=>{
  const r=size.getBoundingClientRect(),v=viewEl.getBoundingClientRect();x??=v.left+v.width/2;y??=innerHeight/2;
  const px=(x-r.left)/zoom,py=(y-r.top)/zoom;zoom=Math.min(PAGE_MAX_ZOOM,Math.max(Math.min(fitZoom(),1),z));fit=Math.abs(zoom-fitZoom())<.01;
  sheet.style.transform=`scale(${zoom})`;sizeUp();
  const n=size.getBoundingClientRect();viewEl.scrollLeft+=n.left+px*zoom-x;scroller.scrollTo({top:scroller.scrollTop+n.top+py*zoom-y,behavior:'instant'});
  label();
 };
 const label=()=>{const b=box.querySelector('[data-zoom="fit"]');b.textContent=Math.round(zoom*100)+'%'};
 const toFit=()=>{zoom=fitZoom();fit=true;sheet.style.transform=`scale(${zoom})`;sizeUp();label()};
 box.querySelector('.page-zoom').addEventListener('click',e=>{const z=e.target.closest('button')?.dataset.zoom;if(z==='fit')toFit();else if(z)setZoom(zoom*(z==='in'?1.25:.8))});
 let pinch=null;const gap=t=>Math.hypot(t[0].clientX-t[1].clientX,t[0].clientY-t[1].clientY),mid=t=>[(t[0].clientX+t[1].clientX)/2,(t[0].clientY+t[1].clientY)/2];
 viewEl.addEventListener('touchstart',e=>{pinch=e.touches.length===2&&![...e.touches].some(t=>t.touchType==='stylus')&&!(writing?.pad?.penBusy())?{gap:gap(e.touches),zoom,mid:mid(e.touches)}:null},{passive:true});
 viewEl.addEventListener('touchmove',e=>{
  if(!pinch||e.touches.length!==2)return;if(e.cancelable)e.preventDefault();
  const [x,y]=mid(e.touches);viewEl.scrollLeft-=x-pinch.mid[0];scroller.scrollTop-=y-pinch.mid[1];pinch.mid=[x,y];
  setZoom(pinch.zoom*gap(e.touches)/pinch.gap,x,y);
 },{passive:false});
 ['touchend','touchcancel'].forEach(t=>viewEl.addEventListener(t,()=>{pinch=null}));
 const nodes=new Map();// stroke -> <g>
 const move=(g,s)=>g.setAttribute('transform',`translate(${s.x||0} ${s.y||0})`);
 const room=()=>{
  const low=Math.max(0,...strokes.map(s=>s.box[3]+(s.y||0)))/PAGE_UNIT;
  // A design is always whole: the page grows by one of it at a time.
  const last=editor.lastElementChild,text=last?last.offsetTop+last.offsetHeight:0;
  sheet.style.minHeight=(isDesign(sheet.dataset.paper)?Math.max(1,Math.ceil((Math.max(low,text)+50)/PAGE_TILE))*PAGE_TILE:Math.max(PAGE_MIN_H,Math.ceil(low)+240))+'px';sheet.classList.toggle('is-empty',!strokes.length&&!editor.textContent.trim()&&!editor.querySelector('img,table,li'));sizeUp();
 };
 const group=s=>{const g=svgEl('g',{stroke:s.color});for(const p of s.parts)g.append(svgEl('path',inkAttrs(p)));return g};
 const show=()=>{
  const now=new Set(strokes);for(const [s,g] of nodes)if(!now.has(s)){g.remove();nodes.delete(s)}
  // From the top one down, so a line that comes back (undo) goes in its old place between the others.
  let hlNext=null,penNext=null;
  for(let i=strokes.length-1;i>=0;i--){
   const s=strokes[i];let g=nodes.get(s);
   if(!g){g=group(s);move(g,s);nodes.set(s,g);s.hl?hlLayer.insertBefore(g,hlNext):penLayer.insertBefore(g,penNext)}
   if(s.hl)hlNext=g;else penNext=g;
  }
  room();
 };
 /* Ink follows words. Strokes close to each other move as one group, so handwriting never falls apart. A group
    lying on text follows the letter under its middle; one in empty space only moves down or up with the text above.
    seen is the text as it was laid out after the last change: the letter is found again by comparing texts. */
 let seen=null;
 const textNodes=()=>{const w=document.createTreeWalker(editor,NodeFilter.SHOW_TEXT),l=[];let n,at=0;while(n=w.nextNode()){l.push({n,at});at+=n.length}return l};
 const letter=(list,i)=>{
  let e=null;for(const x of list)if(x.n.length&&x.at<=i)e=x;if(!e)return null;
  const o=Math.min(i-e.at,e.n.length-1),r=document.createRange();r.setStart(e.n,o);r.setEnd(e.n,o+1);
  const b=r.getClientRects()[0],s=sheet.getBoundingClientRect(),k=INK_W/s.width;return b?{x:(b.left-s.left)*k,y:(b.top-s.top)*k,r:(b.right-s.left)*k,b:(b.bottom-s.top)*k}:null;
 };
 const groups=()=>{
  const box=strokes.map(s=>[s.box[0]+(s.x||0),s.box[1]+(s.y||0),s.box[2]+(s.x||0),s.box[3]+(s.y||0)]),of=strokes.map((_,i)=>i);
  const root=i=>{while(of[i]!==i)i=of[i]=of[of[i]];return i};
  box.forEach((a,i)=>{for(let j=0;j<i;j++){const b=box[j];if(a[0]<b[2]+450&&b[0]<a[2]+450&&a[1]<b[3]+150&&b[1]<a[3]+150)of[root(i)]=root(j)}});
  const m=new Map();box.forEach((b,i)=>{const r=root(i),g=m.get(r);if(!g)m.set(r,{of:[i],box:[...b]});else{g.of.push(i);g.box=[Math.min(g.box[0],b[0]),Math.min(g.box[1],b[1]),Math.max(g.box[2],b[2]),Math.max(g.box[3],b[3])]}});
  return [...m.values()];
 };
 const look=()=>{
  if(!strokes.length){seen=null;return}
  const list=textNodes(),sr=sheet.getBoundingClientRect(),k=INK_W/sr.width,r=document.createRange();
  const areas=list.filter(x=>x.n.data.trim()).map(x=>{r.selectNodeContents(x.n);const b=r.getBoundingClientRect();return {...x,y:(b.top-sr.top)*k,b:(b.bottom-sr.top)*k}});
  const gs=seen&&seen.strokes===strokes?seen.groups:groups();
  for(const g of gs){
   const x=(g.box[0]+g.box[2])/2,y=(g.box[1]+g.box[3])/2;let best=null,above=null;
   for(const a of areas){
    if(a.y>y+100)continue;
    if(a.b<y-100){if(!above||a.b>=above.b)above={i:a.at+a.n.length-1,b:a.b};continue}
    for(let o=0;o<a.n.length;o++){
     const l=letter([a],a.at+o);if(!l)continue;
     if(y>l.y-80&&y<l.b+80){const d=x<l.x?l.x-x:x>l.r?x-l.r:0,v=Math.abs((l.y+l.b)/2-y);if(d<500&&(!best||v+d<best.d))best={i:a.at+o,d:v+d}}
     if(l.b<=y&&(!above||l.b>=above.b))above={i:a.at+o,b:l.b};
    }
   }
   g.word=!!best;g.i=(best||above)?.i??null;g.at=g.i==null?null:letter(list,g.i);
  }
  seen={text:list.map(x=>x.n.data).join(''),groups:gs,strokes};
 };
 // After an edit: find each group's letter again and move the group as far as the letter moved.
 const follow=()=>{
  if(!strokes.length)return room();
  if(!seen||seen.strokes!==strokes)return look();
  const list=textNodes(),now=list.map(x=>x.n.data).join(''),was=seen.text,max=Math.min(now.length,was.length);
  let a=0;while(a<max&&now[a]===was[a])a++;let z=0;while(z<max-a&&now[now.length-1-z]===was[was.length-1-z])z++;
  const next=strokes.slice();let moved=false;
  for(const g of seen.groups){
   if(g.i==null||!g.at)continue;
   const gone=g.i>=a&&g.i<was.length-z,i=g.i<a?g.i:gone?Math.max(0,a-1):g.i+now.length-was.length,l=letter(list,i);if(!l)continue;
   let dx=g.word&&!gone?l.x-g.at.x:0,dy=l.y-g.at.y;
   dx=Math.round(Math.max(-g.box[0],Math.min(INK_W-g.box[2],dx)));dy=Math.round(Math.max(-g.box[1],dy));
   g.i=i;g.at=l;if(Math.abs(dx)<4&&Math.abs(dy)<4)continue;
   moved=true;g.box=[g.box[0]+dx,g.box[1]+dy,g.box[2]+dx,g.box[3]+dy];
   for(const n of g.of){const o=strokes[n],s={...o,x:(o.x||0)+dx,y:(o.y||0)+dy},el=nodes.get(o);nodes.delete(o);nodes.set(s,el);move(el,s);next[n]=s}
  }
  if(moved){
   // Undo steps know the strokes where they are now.
   const now=new Map(strokes.map((s,i)=>[s,next[i]]));for(const l of [history.undo,history.redo])l.forEach((a,i)=>{l[i]=a.map(s=>now.get(s)||s)});
   strokes=next;keeper().soon();
  }
  seen.strokes=strokes;seen.text=now;room();
 };
 const saveNote=()=>{const n=resolveNote(prefix);if(!n||n.id!==note.id)return;n.body=editorBodyHtml(editor);n.updated=Date.now();markEditedNow();save()};
 /* One saver per stretch of changes, whether from writing or from ink following edited text. settle() ends it. */
 let saver=null,savedStrokes=strokes,savedId=note.ink||'',status=()=>{};
 const keeper=()=>saver??=inkSaver({dirty:()=>strokes!==savedStrokes,status:t=>status(t),src:()=>inkSvg(strokes,sheet.dataset.paper,sheet.dataset.tint,PAGE_MAX_INK),setId(id){if(note.ink!==id){note.ink=id;saveNote()}}});
 const settle=()=>{
  if(!saver)return;const s=saver;saver=null;s.stop();
  if(strokes===savedStrokes||!strokes.length){
   const id=strokes.length?savedId:'';s.drop();if((note.ink||'')!==id){id?note.ink=id:delete note.ink;saveNote()}
  }else s.end();
  savedStrokes=strokes;savedId=note.ink||'';
 };
 /* One Undo for the page: typing and handwriting go back in the order they were made. A handwriting step is next
    when the text is again what it was when the line was drawn, or when the text has nothing left to undo. */
 const history=inkHistory(),textNow=()=>editorBodyHtml(editor);
 const step=back=>{
  const [from,to]=back?[history.undo,history.redo]:[history.redo,history.undo],i=history.undo.length-(back?1:0);
  if(!from.length||history.marks[i]!==textNow()){const was=textNow();document.execCommand(back?'undo':'redo');if(!from.length||textNow()!==was)return}
  to.push(strokes);strokes=from.pop();show();look();keeper().soon();if(!strokes.length)settle();
 };
 // New text ends what could be redone.
 editor.addEventListener('input',e=>{if(e.inputType&&!e.inputType.startsWith('history')&&history.redo.length){history.redo.length=0;history.marks.length=history.undo.length}});
 editor.addEventListener('keydown',e=>{
  const key=e.key.toLowerCase();if(!(e.ctrlKey||e.metaKey)||e.altKey||(key!=='z'&&key!=='y'))return;
  e.preventDefault();step(key==='z'&&!e.shiftKey);
 });
 const start=(penEvent=null)=>{
  if(loading){startSoon=true;return false}// starts by itself once the handwriting is here
  if(locked){toast('This page’s handwriting isn’t on this device yet. Go online and open the note again before writing.',5000);return false}
  if(writing)writing.finish();
  settle();
  // A fresh cover each time: the one before still has the listeners of the last writing session.
  const fresh=cover.cloneNode();cover.replaceWith(fresh);cover=fresh;
  const view={pinch:true,shift:s=>[s.x||0,s.y||0],
   live(s){const l=s.hl?liveHl:livePen;l.replaceChildren(group(s))},
   wipe(){liveHl.replaceChildren();livePen.replaceChildren()},
   add(){},// change() has already shown it
   redraw(){strokes=pad.strokes;show()},
   pan(dx,dy){viewEl.scrollLeft-=dx;scroller.scrollTop-=dy},
   // Pen writers tap with a finger to type there.
   tap(e){
    finish();const x=e.clientX,y=e.clientY;let r=document.caretRangeFromPoint?.(x,y);
    if(!r&&document.caretPositionFromPoint){const p=document.caretPositionFromPoint(x,y);if(p){r=document.createRange();r.setStart(p.offsetNode,p.offset)}}
    editor.focus({preventScroll:true});if(r&&editor.contains(r.startContainer)){const s=getSelection();s.removeAllRanges();s.addRange(r)}
   }};
  const changed=()=>{strokes=pad.strokes;show();keeper().soon();if(!sheet.isConnected){stop();settle()}};
  history.mark=textNow();
  const pad=inkPad({bar,history,el:cover,view,steady:inkSteady(editor,scroller),strokes,paper:sheet.dataset.paper,tint:sheet.dataset.tint,border:sheet.dataset.border,maxH:PAGE_MAX_INK,changed,
   // Some papers move the typed text aside; the ink on it goes along.
   onPaper(){look();setPaper(pad.paper,pad.tint,pad.border);follow();pad.strokes=strokes;note.paper=pad.paper;pad.tint==='white'?delete note.tint:note.tint=pad.tint;pad.border==='none'?delete note.border:note.border=pad.border;saveNote()},done:t=>finish(t)});
  const stop=()=>{off();status=()=>{};sheet.classList.remove('is-writing');pad.hide();writing=null};
  const finish=(type=false)=>{
   pad.endStroke();strokes=pad.strokes;stop();settle();look();
   if(type)editor.focus({preventScroll:true});
  };
  const off=inkSession({pad,inside:[viewEl,bar,box.querySelector('.page-zoom')],host,finish,hide:()=>{}});
  status=pad.status;
  writing={editor,finish,pad};sheet.classList.add('is-writing');pad.show();
  if(penEvent)pad.down(penEvent);
  else{
   if(zoom<.6)setZoom(PAGE_WRITE_ZOOM,viewEl.getBoundingClientRect().left,Math.max(viewEl.getBoundingClientRect().top,bar.getBoundingClientRect().bottom));
   if(matchMedia('(pointer:coarse)').matches&&inkPref(INK_PEN_KEY)!=='1'&&!inkPref('jasync-ink-hint')){inkPref('jasync-ink-hint','1');toast('Write with one finger. Move or zoom the page with two.',5000)}
  }
  return true;
 };
 pageSheets.set(sheet,{start,editor,step});
 // Runs before the note itself is saved. Pictures and fonts that load late change the layout without an edit.
 editor.addEventListener('input',follow);editor.addEventListener('load',()=>{if(!writing)look()},true);
 editor.addEventListener('focusin',()=>{if(!saver)look()});editor.addEventListener('focusout',()=>{if(!writing)settle()});
 const hide=()=>{if(!sheet.isConnected){removeEventListener('pagehide',hide);document.removeEventListener('visibilitychange',hide);return}saver?.hide()};
 addEventListener('pagehide',hide);document.addEventListener('visibilitychange',hide);
 const sizes=new ResizeObserver(()=>{if(!sheet.isConnected)return sizes.disconnect();if(fit&&Math.abs(zoom-fitZoom())>.001)toFit();else sizeUp()});
 toFit();room();sizes.observe(viewEl);sizes.observe(editor);
 const writeNow=writeNewPage;writeNewPage=false;
 if(!note.ink){if(writeNow)start();return}
 const src=await loadImageSrc(note.ink).catch(()=>null),saved=src&&readInk(src);
 if(!sheet.isConnected)return;
 if(!saved){loading=false;box.insertAdjacentHTML('afterbegin','<p class="page-missing" role="status">The handwriting on this page isn’t on this device yet. Go online and open the note again.</p>');return}
 await document.fonts?.ready;
 if(!sheet.isConnected)return;
 locked=loading=false;strokes=savedStrokes=saved.strokes;show();look();
 if(startSoon&&!sheet.closest('.is-preview')&&!sheet.classList.contains('is-preview'))start();
}
// New note or lesson: typed, or a page to write on.
function chooseNoteKind(title,pick){
 const card=(kind,ico,name,text)=>`<button type="button" class="card note-kind" data-note-kind="${kind}">${tbIco(ico)}<b>${name}</b><span>${text}</span></button>`;
 openModal(title,`<div class="note-kinds">${card('typed','M5 4h14M5 9h14M5 14h9M5 19h6','For typing','Typing only. Best for long notes, lists and tables. Text fits any screen.')}${card('page','M6 3h12v18H6zM9 16l1-3 5-5 2 2-5 5z','For handwriting','Write, draw and type on a sheet of paper, with a finger, pen or mouse.')}</div>`);
 $$('[data-note-kind]').forEach(b=>b.onclick=()=>{$('#modalRoot').innerHTML='';writeNewPage=b.dataset.noteKind==='page';pick(writeNewPage)});
 $('[data-note-kind]').focus();
}
/* A pen writes as soon as it touches a page. In a typed note it only does while a drawing there is being edited.
   Cancelling the touch that comes with it stops the tablet from scrolling or turning ink into text. */
let penTouch=false;
document.addEventListener('pointerdown',e=>{
 penTouch=false;if(e.pointerType!=='pen')return;
 const page=pageOf(e.target),ed=page?.editor||e.target.closest?.('.note-editor');if(!ed||ed.closest('.is-preview'))return;
 const ok=page?writing?.editor!==ed&&page.start(e):writing?.editor===ed&&writing.penBelow(e);
 if(ok){penTouch=true;e.preventDefault();e.stopPropagation()}
},true);
['touchstart','touchmove'].forEach(t=>document.addEventListener(t,e=>{if(penTouch&&e.cancelable&&e.target.closest?.('.note-editor,.page-sheet'))e.preventDefault()},{passive:false,capture:true}));
try{if(localStorage.getItem(INK_PEN_KEY)==='1')document.documentElement.classList.add('has-pen')}catch{}
document.addEventListener('mousedown',e=>{if(e.target.closest('[data-draw],.ink-bar button:not([data-ink-range]),.page-zoom button'))e.preventDefault()});
document.addEventListener('click',e=>{const b=e.target.closest('[data-draw]');if(b)pageOf(document.getElementById(b.closest('.editor-toolbar').dataset.target))?.start()});
/* ---- Preview ---- The note as a reader sees it: no tools, and nothing can be changed by accident. */
function setPreview(editor,on){
 const host=editor?.closest('.note-sheet'),bar=host?.querySelector('.editor-toolbar');if(!bar||host.classList.contains('is-preview')===on)return;
 if(on&&writing)writing.finish();
 closeToolbarMenus();
 if(on&&document.activeElement&&host.contains(document.activeElement))document.activeElement.blur();
 const scroller=editor.closest('.modal')||document.scrollingElement;
 inkSteady(editor,scroller)(()=>{
  host.classList.toggle('is-preview',on);editor.contentEditable=String(!on);
  const title=host.querySelector('.note-editor-title');if(title)title.readOnly=on;
  if(on){const b=document.createElement('div');b.className='preview-bar';b.innerHTML='<span>Preview</span><button type="button" class="primary" data-note-preview>Back to editing</button>';bar.after(b)}
  else host.querySelector('.preview-bar')?.remove();
 });
 host.querySelector('.lesson-preview span').textContent=on?'Edit':'Preview';
}
document.addEventListener('click',e=>{const b=e.target.closest('[data-note-preview]');if(!b)return;const host=b.closest('.note-sheet'),ed=host?.querySelector('.note-editor');if(ed)setPreview(ed,!host.classList.contains('is-preview'))});
// One arrow that jumps to the end of a long lesson (scrolls the page) or general note (scrolls the popup) while you are
// in its top half, and flips to jump back to the top once you are past the middle.
(()=>{
 const jump=document.createElement('div');jump.className='note-jump';jump.hidden=true;
 jump.innerHTML='<button type="button"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></button>';
 const btn=jump.firstChild;
 document.body.appendChild(jump);
 const target=()=>{
  const gn=document.getElementById('gnBody');if(gn)return{ed:gn,sc:gn.closest('.modal'),box:gn.closest('.modal')};
  const ls=document.getElementById('lessonBody');if(ls&&ls.closest('.view.active')&&!document.querySelector('#modalRoot .modal'))return{ed:ls,sc:document.scrollingElement,box:null};
  return null;
 };
 let queued=false;
 const update=()=>{
  queued=false;const t=target();
  // Only worth showing once the note runs well past one screen.
  if(!t||!t.sc||t.sc.scrollHeight-t.sc.clientHeight<200){jump.hidden=true;return}
  const top=t.sc.scrollTop,max=t.sc.scrollHeight-t.sc.clientHeight;
  const dir=top<max/2?'down':'up';
  if(btn.dataset.jump!==dir){btn.dataset.jump=dir;btn.title=dir==='up'?'Jump to the top of the note':'Jump to the end of the note';btn.setAttribute('aria-label',btn.title)}
  if(t.box){const r=t.box.getBoundingClientRect();jump.style.right=Math.max(12,innerWidth-r.right+14)+'px';jump.style.bottom=Math.max(12,innerHeight-r.bottom+80)+'px';jump.classList.add('in-modal')}
  else{jump.style.right='';jump.style.bottom='';jump.classList.remove('in-modal')}
  jump.hidden=false;
 };
 const schedule=()=>{if(!queued){queued=true;requestAnimationFrame(update)}};
 btn.addEventListener('click',()=>{
  const t=target();if(!t)return;
  t.sc.scrollTo({top:btn.dataset.jump==='up'?0:t.sc.scrollHeight,behavior:'smooth'});
 });
 // Keep focus (and the caret) in the note when the arrow is clicked.
 jump.addEventListener('mousedown',e=>e.preventDefault());
 addEventListener('scroll',schedule,{capture:true,passive:true});
 addEventListener('resize',schedule);
 ['input','click','keyup'].forEach(ev=>document.addEventListener(ev,schedule,true));
 new MutationObserver(schedule).observe(document.getElementById('modalRoot'),{childList:true});
 new MutationObserver(schedule).observe(document.getElementById('content'),{childList:true,subtree:true,attributes:true,attributeFilter:['class']});
})();
// Pasted and dropped pictures are shrunk, given their own record (see adoptImage) and put in at the caret.
async function insertImages(editor,files){
 for(const f of files){
  try{
   const src=await shrinkDataUrl(await readDataUrl(f));
   const id=adoptImage(src,true);
   editor.focus();
   document.execCommand('insertHTML',false,`<img data-img="${id}" src="${src}" alt="${esc(f.name||'')}">`);
  }catch(err){toast(/timed out/.test(err?.message)?'The browser didn’t hand over the picture — try again, or restart the browser.':`Couldn't add “${f.name||'image'}” — try a JPG or PNG.`,5000)}
 }
 editor.dispatchEvent(new Event('input',{bubbles:true}));
}
const editorOf=e=>(e.target.nodeType===1?e.target:e.target.parentElement)?.closest('.note-editor');
const imageFiles=list=>[...(list||[])].filter(f=>f.type.startsWith('image/'));
// Pasting a picture on its own (a screenshot, "Copy image"). Pastes that also carry text, like a block
// copied from Word, keep the browser's normal behaviour.
document.addEventListener('paste',e=>{
 const editor=editorOf(e);if(!editor)return;
 const cd=e.clipboardData;if(!cd)return;
 const files=imageFiles(cd.files.length?cd.files:[...cd.items].filter(i=>i.kind==='file').map(i=>i.getAsFile()).filter(Boolean));
 if(!files.length)return;
 // Chrome and Firefox paste a lone picture themselves, straight into the text (editorBodyHtml then shrinks and
 // stores it). That skips reading the clipboard file, which can stall in Chrome. Only browsers that put nothing
 // in fall back to reading the file here.
 if(!cd.getData('text/plain').trim()){
  const before=new Set(editor.querySelectorAll('img'));
  setTimeout(()=>{if(![...editor.querySelectorAll('img')].some(i=>!before.has(i)))insertImages(editor,files)});
  return;
 }
 // Word, PowerPoint and Outlook point their pictures at files on the computer (file:///…), which a web page
 // can't open, so they paste as broken pictures. Let the text paste, then swap those for the copied pictures.
 if(/<img[^>]+src=["']?file:/i.test(cd.getData('text/html')))setTimeout(()=>fixLocalImages(editor,files));
});
async function fixLocalImages(editor,files){
 const broken=[...editor.querySelectorAll('img[src^="file:"]')];
 for(const [i,img] of broken.entries()){
  const f=files[i];if(!f){img.remove();continue}
  try{const src=await shrinkDataUrl(await readDataUrl(f));img.src=src;img.dataset.img=adoptImage(src,true);img.removeAttribute('width');img.removeAttribute('height')}
  catch{img.remove();toast('Couldn’t bring in a picture from that paste — copy the picture on its own and paste again.',5000)}
 }
 editor.dispatchEvent(new Event('input',{bubbles:true}));
}
// Dropping files: pictures go in where they were dropped. Other files would make the browser leave the
// planner to open them, so point to the attachments instead.
document.addEventListener('dragover',e=>{if(editorOf(e)&&e.dataTransfer?.types.includes('Files'))e.preventDefault()});
document.addEventListener('drop',e=>{
 const editor=editorOf(e);if(!editor||!e.dataTransfer?.files.length)return;
 e.preventDefault();
 const files=imageFiles(e.dataTransfer.files);
 if(!files.length)return toast('Only pictures can go in the text — use “+ Add file” below for other files.');
 let r=document.caretRangeFromPoint?.(e.clientX,e.clientY);
 if(!r&&document.caretPositionFromPoint){const p=document.caretPositionFromPoint(e.clientX,e.clientY);if(p){r=document.createRange();r.setStart(p.offsetNode,p.offset)}}
 editor.focus();
 if(r&&editor.contains(r.startContainer)){const s=getSelection();s.removeAllRanges();s.addRange(r)}
 insertImages(editor,files);
});
document.addEventListener('click',e=>{
const pinLesson=e.target.closest('[data-pin-lesson]');
if(pinLesson){const s=state.notes.subjects[state.selectedSubject];const n=s&&s.notes&&s.notes.find(x=>x.id===pinLesson.dataset.pinLesson);if(n){n.pinned=!n.pinned;save();renderNotebook()}return}
const pinGeneral=e.target.closest('[data-pin-general]');
if(pinGeneral){const n=(state.notes.general||[]).find(x=>x.id===pinGeneral.dataset.pinGeneral);if(n){n.pinned=!n.pinned;save();renderNotes()}return}
const lessonPinBtn=e.target.closest('#lessonPin');
if(lessonPinBtn){const s=state.notes.subjects[state.selectedSubject];const n=s&&s.notes&&s.notes.find(x=>x.id===state.selectedNote);if(n){n.pinned=!n.pinned;save();renderNotebook()}return}
const menuToggle=e.target.closest('[data-menu-toggle]');
if(menuToggle){toggleToolbarMenu(menuToggle,menuToggle.getAttribute('aria-expanded')!=='true');return}
if(!e.target.closest('.tb-pop'))closeToolbarMenus();
const pdfBtn=e.target.closest('[data-note-pdf]');
if(pdfBtn){saveNoteAsPdf(pdfBtn.dataset.notePdf);return}
const tbBtn=e.target.closest('.editor-toolbar button[data-cmd]');
if(tbBtn){
 const toolbar=tbBtn.closest('.editor-toolbar');
 const editor=document.getElementById(toolbar.dataset.target);
 if(editor){
  editor.focus();
  const cmd=tbBtn.dataset.cmd;
  if(cmd==='createLink'){const url=prompt('Link URL (include https://)','https://');if(url)document.execCommand('createLink',false,url)}
  else if(cmd==='formatBlock')document.execCommand('formatBlock',false,'<'+tbBtn.dataset.val+'>');
  else if(cmd==='hiliteColor'){
   // CSS mode makes a <span style="background-color"> in every browser (Firefox needs it for hiliteColor).
   document.execCommand('styleWithCSS',false,true);
   document.execCommand('hiliteColor',false,tbBtn.dataset.val);
   document.execCommand('styleWithCSS',false,false);
  }
  else if(cmd==='insertTable'){
   let r,c;
   if(tbBtn.dataset.val==='custom'){
    const box=tbBtn.closest('.tbl-custom'),num=(sel,max)=>Math.min(max,Math.max(1,Math.round(+box.querySelector(sel).value)||1));
    r=num('.tbl-rows',TABLE_MAX_ROWS);c=num('.tbl-cols',TABLE_MAX_COLS);
    if(tableCaret&&editor.contains(tableCaret.startContainer)){const s=getSelection();s.removeAllRanges();s.addRange(tableCaret)}
   }else[r,c]=tbBtn.dataset.val.split('x').map(Number);
   tableCaret=null;insertTable(editor,r,c);
  }
  else if(cmd==='tableAction')tableAction(editor,tbBtn.dataset.val);
  else if((cmd==='undo'||cmd==='redo')&&pageOf(editor))pageOf(editor).step(cmd==='undo');
  else document.execCommand(cmd,false,null);
  closeToolbarMenus();
  editor.dispatchEvent(new Event('input',{bubbles:true}));
 }
 return;
}
const attOpen=e.target.closest('[data-attach-open]');
if(attOpen){openAttachment(attOpen.dataset.attachOpen);return}
const attRemove=e.target.closest('[data-attach-remove]');
if(attRemove){
 const panel=attRemove.closest('.attach-panel');
 const prefix=panel&&panel.dataset.attachOwner;
 const note=resolveNote(prefix);
 const id=attRemove.dataset.attachRemove;
 if(note){
  note.attachments=(note.attachments||[]).filter(a=>a.id!==id);
  note.updated=Date.now();
  save();
  deleteAttachmentCopies(id);
  refreshAttachPanel(prefix,note);
 }
 return;
}
// Task deadline time: the same clock picker as the event form (rows re-render, so this is delegated).
const taskTime=e.target.closest('[data-task-id] .clock-field');
if(taskTime){openTimePicker(taskTime,{suggest:()=>'23:59'});return}
const accSwatch=e.target.closest('[data-accent-swatch]');
if(accSwatch){state.settings.accent=accSwatch.dataset.accentSwatch;applyAccentColor(state.settings.accent);save();renderSettings();$(`[data-accent-swatch="${accSwatch.dataset.accentSwatch}"]`)?.focus();return}
const sheet=e.target.closest('[data-task-sheet]');if(sheet){$('#view-tasks').dataset.sheet=sheet.dataset.taskSheet;renderTasks();return}const detail=e.target.closest('[data-row-details]');if(detail){const d=$('#details-'+detail.dataset.rowDetails);if(d)d.classList.toggle('show');return}const go=e.target.closest('[data-go]');if(go)return setView(go.dataset.go);if(e.target.closest('[data-edit-covers]')){editingCovers=!editingCovers;renderSubjects();$('[data-edit-covers]')?.focus();return}const dn=e.target.closest('[data-delete-notebook]');if(dn)return confirmDeleteNotebook(dn.dataset.deleteNotebook,dn);const cc=e.target.closest('[data-change-cover]');if(cc)return coverModal(cc.dataset.changeCover);{const ec=e.target.closest('.nb-shelf.editing-covers .nb-cover-card');if(ec&&matchMedia('(max-width:760px)').matches)return coverModal(ec.dataset.subject)}const sub=e.target.closest('[data-subject]');if(sub){state.selectedSubject=sub.dataset.subject;state.selectedNote=null;setView('subjects');renderNotebook();return}const calDay=e.target.closest('.calendar-grid [data-day]');if(calDay&&(CAL_PHONE.matches||!e.target.closest('[data-event],[data-calendar-task]')))return dayModal(calDay.dataset.day);const addDay=e.target.closest('[data-add-event-day]');if(addDay)return eventModal(null,addDay.dataset.addEventDay);{const calTask=e.target.closest('[data-calendar-task]');if(calTask)return goToTask(calTask.dataset.calendarTask)}{const dashTask=e.target.closest('[data-go-task]');if(dashTask)return goToTask(dashTask.dataset.goTask)}if(e.target.closest('[data-add-event]'))return eventModal();if(e.target.closest('[data-export-cal]'))return exportCalendarModal();const day=e.target.closest('[data-day]');if(day&&!e.target.closest('[data-event]'))return eventModal(null,day.dataset.day);const ev=e.target.closest('[data-event]');if(ev){const x=state.calendar.events.find(a=>a.id===ev.dataset.event);if(x)eventModal(x);return}const cs=e.target.closest('[data-cal]');if(cs){state.calMode=cs.dataset.cal;renderCalendar();return}if(e.target.closest('[data-calstep]')){const n=+e.target.closest('[data-calstep]').dataset.calstep;if(state.calMode==='week')state.calCursor.setDate(state.calCursor.getDate()+n*7);else if(state.calMode==='agenda')state.calCursor.setDate(state.calCursor.getDate()+n*30);else state.calCursor=new Date(state.calCursor.getFullYear(),state.calCursor.getMonth()+n,1);renderCalendar();return}if(e.target.closest('[data-caltoday]')){state.calCursor=new Date();renderCalendar();return}if(e.target.closest('[data-add-task]'))return addTaskRow();const delTask=e.target.closest('[data-del-task]');if(delTask){const id=delTask.dataset.delTask,t=state.tasks.tasks.find(x=>x.id===id);if(!t)return;confirmDelete({title:'Delete this task?',detail:`“${esc(t.task||'Untitled task')}” will be permanently removed.`,confirmLabel:'Delete task',onCancel:()=>$(`[data-del-task="${id}"]`)?.focus(),onConfirm:()=>{state.tasks.tasks=state.tasks.tasks.filter(x=>x.id!==id);save();renderTasks();toast((t.task?`"${t.task}"`:'Task')+' deleted')}});return}const done=e.target.closest('[data-taskdone]');if(done){const t=state.tasks.tasks.find(x=>x.id===done.dataset.taskdone);if(t){t.status=done.checked?'Done':'Not Started';save();render()};return}if(e.target.closest('[data-clear-done]')){const tid=tasksTermId();state.tasks.tasks=state.tasks.tasks.filter(t=>t.status!=='Done'||taskTerm(t)!==tid);save();render();toast('Completed tasks cleared');return}if(e.target.closest('[data-manage-subjects]'))return setView('settings');if(e.target.closest('[data-back-subjects]')){state.selectedSubject=null;setView('subjects');return}if(e.target.closest('[data-new-lesson]'))return chooseNoteKind('New lesson',newLesson);const lesson=e.target.closest('[data-lesson]');if(lesson){state.selectedNote=lesson.dataset.lesson;renderNotebook();return}if(e.target.closest('[data-save-lesson]'))return saveLesson();if(e.target.closest('[data-close-lesson]')){state.selectedNote='';renderNotebook();return}if(e.target.closest('[data-delete-lesson]'))return confirmDeleteLesson();const subjectsViewBtn=e.target.closest('[data-subjects-view]');if(subjectsViewBtn){try{sessionStorage.setItem(SUBJECTS_VIEW_KEY,subjectsViewBtn.dataset.subjectsView)}catch{}renderSubjects();$(`[data-subjects-view="${subjectsViewBtn.dataset.subjectsView}"]`)?.focus();return}const notesViewBtn=e.target.closest('[data-notes-view]');if(notesViewBtn){try{sessionStorage.setItem(NOTES_VIEW_KEY,notesViewBtn.dataset.notesView)}catch{}renderNotes();$(`[data-notes-view="${notesViewBtn.dataset.notesView}"]`)?.focus();return}if(e.target.closest('[data-new-general]'))return chooseNoteKind('New note',p=>generalModal(null,p));const gen=e.target.closest('[data-general]');if(gen){const n=(state.notes.general||[]).find(x=>x.id===gen.dataset.general);if(n)generalModal(n);return}const th=e.target.closest('[data-theme]');if(th){state.settings.theme=th.dataset.theme;document.body.classList.toggle('dark',th.dataset.theme==='dark'||(th.dataset.theme==='system'&&matchMedia('(prefers-color-scheme: dark)').matches));save();renderSettings();$(`[data-theme="${th.dataset.theme}"]`)?.focus();return}if(e.target.closest('[data-backup]'))return downloadBackup()});
document.addEventListener('input',e=>{if((e.target.tagName==='INPUT'||e.target.tagName==='TEXTAREA')&&e.target.dataset.field){const tr=e.target.closest('[data-task-id]');if(tr){const t=state.tasks.tasks.find(x=>x.id===tr.dataset.taskId);if(t){const f=e.target.dataset.field;if(f==='submissionOther')t.submission=e.target.value;else t[f]=e.target.value;save();if(f==='link'||f==='resources'||f==='notes')refreshTaskLinks(t)}if(e.target.classList.contains('task-name'))autoGrow(e.target)}return}if(e.target.id==='calendarSearch'){const r=$('#view-calendar');r.dataset.q=e.target.value;renderCalendar();return}if(e.target.id==='taskSearch'){const r=$('#view-tasks');r.dataset.q=e.target.value;r.dataset.page=1;renderTasks();const si=$('#taskSearch');if(si){si.focus();si.setSelectionRange(si.value.length,si.value.length)}return}if(e.target.id==='lessonSearch'){$('#view-subjects').dataset.lquery=e.target.value;renderNotebook();const si=$('#lessonSearch');if(si){si.focus();si.setSelectionRange(si.value.length,si.value.length)}return}if(e.target.id==='subjectsSearch'){$('#view-subjects').dataset.sq=e.target.value;renderSubjects();const si=$('#subjectsSearch');if(si){si.focus();si.setSelectionRange(si.value.length,si.value.length)}return}if(e.target.id==='notesSearch'){$('#view-notes').dataset.q=e.target.value;renderNotes();const ni=$('#notesSearch');if(ni){ni.focus();ni.setSelectionRange(ni.value.length,ni.value.length)}return}if(e.target.id==='lessonTitle'||e.target.id==='lessonBody'){const s=state.notes.subjects[state.selectedSubject],n=s?.notes?.find(x=>x.id===state.selectedNote);if(n){if(e.target.id==='lessonTitle')n.title=e.target.value;else n.body=editorBodyHtml(e.target);n.updated=Date.now();markEditedNow();save();}return}if(e.target.id==='gnTitle'||e.target.id==='gnBody'){const n=currentGeneralNote;if(n){if(e.target.id==='gnTitle')n.title=e.target.value;else n.body=editorBodyHtml(e.target);n.updated=Date.now();markEditedNow();save();}return}});
document.addEventListener('change',e=>{
// Deadline time chosen in the clock picker: store it ("HH:MM") and refresh the row's deadline status.
const taskTimeField=e.target.closest?.('[data-task-id] .clock-field');
if(taskTimeField){const id=taskTimeField.closest('[data-task-id]').dataset.taskId,t=state.tasks.tasks.find(x=>x.id===id);if(t){t.time=taskTimeField.dataset.value;save();setTimeout(()=>{renderTasks();$('#tf-'+id)?.focus()},0)}return}
const attachInput=e.target.closest('.attach-input');
if(attachInput){
 const prefix=attachInput.dataset.attachTarget;
 const note=resolveNote(prefix);
 const files=note&&attachInput.files?[...attachInput.files]:[];
 attachInput.value='';
 if(note&&files.length){
  // Saving a file means the browser reading it; if that stalls, say so after 20 s instead of doing nothing.
  const stalled=new Promise((_,rej)=>setTimeout(()=>rej(new Error('timed out')),20000));
  Promise.race([Promise.all(files.map(f=>{const id=uid('att');return putFileBlob(id,f,f.name,f.type).then(()=>({id,name:f.name,type:f.type,size:f.size,addedAt:Date.now()}))})),stalled])
  .then(metas=>{
   note.attachments=note.attachments||[];
   metas.forEach(m=>note.attachments.push(m));
   note.updated=Date.now();
   save();
   refreshAttachPanel(prefix,note);
   // Cloud copies go up from the files in hand; anything that fails is retried by syncAttachments.
   Promise.all(metas.map((m,i)=>uploadAttachment(m,files[i]).catch(err=>{console.warn('Attachment upload failed:',m.name,err?.message);return false})))
    .then(changed=>{if(changed.some(Boolean)){save();if(resolveNote(prefix)===note)refreshAttachPanel(prefix,note)}});
  })
  .catch(err=>toast(/timed out/.test(err?.message)?'The browser didn’t hand over the file — restart the browser and try again.':'Could not save the attached file on this device.',5000));
 }
 return;
}
if(e.target.id==='accentColor'||e.target.id==='accentPastel'){state.settings.accent=e.target.id==='accentPastel'?pastelColor(e.target.value):e.target.value;applyAccentColor(state.settings.accent);save();renderSettings();return}if(e.target.id==='subjectsTerm'){const r=$('#view-subjects');if(e.target.value==='__new'){e.target.value=r.dataset.term;return termModal()}r.dataset.term=e.target.value;r.dataset.sq='';renderSubjects();return}if(e.target.id==='subjectsSort'){$('#view-subjects').dataset.ssort=e.target.value;renderSubjects();return}if(e.target.id==='notesSort'){$('#view-notes').dataset.sort=e.target.value;renderNotes();return}if(e.target.id==='lessonSort'){$('#view-subjects').dataset.lsort=e.target.value;renderNotebook();return}if(e.target.id==='calendarShowTasks'){state.calendar.showTasks=e.target.checked;save();renderCalendar();return}const fieldCell=e.target.closest('[data-field]');if(fieldCell&&(fieldCell.tagName==='SELECT'||fieldCell.type==='date')){const tr=fieldCell.closest('[data-task-id]');if(tr){const t=state.tasks.tasks.find(x=>x.id===tr.dataset.taskId);if(t){const f=fieldCell.dataset.field;if(f==='submission'){const val=fieldCell.value;if(val==='Other')t.submission=t.submission&&!SUBMISSION_TYPES.includes(t.submission)?t.submission:'';else t.submission=val;save();const cell=tr.querySelector('.submission-cell');if(cell){cell.outerHTML=submissionCellHtml(t,val==='Other');if(val==='Other'){const oi=tr.querySelector('[data-field="submissionOther"]');if(oi)oi.focus()}}return}t[f]=fieldCell.value;save();renderTasks()}}return}if(e.target.id==='taskStatus'){const r=$('#view-tasks');r.dataset.status=e.target.value;renderTasks()}if(e.target.id==='taskPriority'){const r=$('#view-tasks');r.dataset.pri=e.target.value;renderTasks()}if(e.target.id==='restoreFile'&&e.target.files[0]){restoreBackup(e.target.files[0]);e.target.value=''}});
applyData(null);wire();const theme=state.settings.theme==='dark'||(state.settings.theme==='system'&&matchMedia('(prefers-color-scheme: dark)').matches);document.body.classList.toggle('dark',theme);applyAccentColor(state.settings.accent);setupFirebaseAuth();
})();
