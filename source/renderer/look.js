(()=>{
const KEY='kolopa_look_v1',R=document.documentElement;
const DEF={cur:'system',curSize:32,accent:'',accent2:'',text:'',font:'manrope',customFont:'',rad:14,blur:16,zoom:100,anim:true,mac:false,hide:{}};
const FONTS={manrope:"'Manrope',system-ui,sans-serif",system:"system-ui,'Segoe UI',sans-serif",mac:"-apple-system,'SF Pro Text','Helvetica Neue',Arial,sans-serif",serif:"Georgia,'Times New Roman',serif",mono:"Consolas,'Courier New',monospace",rounded:"'Segoe UI Variable Display','Trebuchet MS',sans-serif"};
const CURS={system:['Systemowy','Domyślny kursor Windowsa'],normal:['Normal.cur','Twój oryginalny kursor','img/cur-normal.png',[2,1]],adapt:['Adaptacyjny','Zmienia kolor do tła (styl macOS)','img/cur-normal.png',[2,1]],sword:['Diamentowy miecz','01 Normal Select','img/cur-sword.png',[0,0]]};
const WIDGETS={stage:['Postać i nick','#stage'],tiles:['Statystyki','.tiles'],log:['Dziennik gry','#log'],xbanner:['Baner świąteczny','#xbanner'],advent:['Kalendarz adwentowy','.advent']};
let S;try{S={...DEF,...JSON.parse(localStorage.getItem(KEY)||'{}')}}catch{S={...DEF}}
const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(S))}catch{alert('Za duży plik czcionki do zapisania.')}};
const st=document.createElement('style');st.id='kwid';document.head.appendChild(st);
let fontEl=document.createElement('style');document.head.appendChild(fontEl);
let cur=document.createElement('div');cur.id='kcur';document.body.appendChild(cur);
let hot=[0,0];
document.addEventListener('mousemove',e=>{cur.style.transform=`translate(${e.clientX-hot[0]}px,${e.clientY-hot[1]}px)`},{passive:true});
document.addEventListener('mouseleave',()=>cur.style.display='none');document.addEventListener('mouseenter',()=>{if(S.cur!=='system')cur.style.display='block'});
function apply(){
 const r=R.style;
 for(const [k,v] of [['--accent',S.accent],['--accent2',S.accent2],['--text',S.text]]) v?r.setProperty(k,v):r.removeProperty(k);
 r.setProperty('--k-rad',S.rad+'px');r.setProperty('--k-blur',S.blur+'px');
 R.classList.toggle('k-mac',!!S.mac);R.classList.toggle('k-noanim',!S.anim);
 document.body.style.zoom=S.zoom/100;
 let ff=FONTS[S.font]||FONTS.manrope;
 if(S.font==='custom'&&S.customFont){fontEl.textContent=`@font-face{font-family:KCustom;src:url(${S.customFont})}`;ff="KCustom,system-ui,sans-serif"}else fontEl.textContent='';
 if(S.mac&&S.font==='manrope')ff=FONTS.mac;
 st.textContent=`body,button,input,select,textarea{font-family:${ff}}`;
 for(const [k,[,sel]] of Object.entries(WIDGETS))document.querySelectorAll(sel).forEach(e=>e.style.display=S.hide[k]?'none':'');
 const c=CURS[S.cur];
 if(!c||S.cur==='system'){cur.style.display='none';R.classList.remove('k-nocur')}
 else{R.classList.add('k-nocur');hot=c[3].map(v=>v*S.curSize/32);cur.style.width=cur.style.height=S.curSize+'px';
  cur.className=S.cur==='adapt'?'adapt':'';
  if(S.cur==='adapt'){cur.style.setProperty('--m',`url(${c[2]})`);cur.style.backgroundImage=''}else{cur.style.backgroundImage=`url(${c[2]})`}
  cur.style.imageRendering='pixelated';cur.style.display='block'}
}
function ui(){
 const v=document.getElementById('view-look');if(!v)return;
 const row=(l,i)=>`<div class="lk-row"><span>${l}</span>${i}</div>`;
 v.innerHTML=`<div class="glass wide"><h2>Wygląd</h2>
 <div class="lk-h">Kursor</div><div class="lk-grid">${Object.entries(CURS).map(([k,c])=>`<button class="lk-opt${S.cur===k?' on':''}" data-cur="${k}">${c[2]?`<img src="${c[2]}">`:''}<b>${c[0]}</b><small>${c[1]}</small></button>`).join('')}</div>
 ${row('Rozmiar kursora',`<input type="range" min="20" max="64" value="${S.curSize}" data-k="curSize">`)}
 <div class="lk-h">Motyw</div>
 ${row('Styl macOS (szkło, zaokrąglenia, czcionka systemowa)',`<input type="checkbox" class="sw" ${S.mac?'checked':''} data-k="mac">`)}
 ${row('Kolor główny',`<input type="color" value="${S.accent||'#ff9f43'}" data-k="accent">`)}
 ${row('Kolor dodatkowy',`<input type="color" value="${S.accent2||'#ff4d8d'}" data-k="accent2">`)}
 ${row('Kolor tekstu',`<input type="color" value="${S.text||'#f3efff'}" data-k="text">`)}
 <div class="lk-h">Czcionka</div>
 ${row('Czcionka interfejsu',`<select data-k="font">${[['manrope','Manrope (domyślna)'],['system','Systemowa'],['mac','San Francisco / macOS'],['rounded','Zaokrąglona'],['serif','Szeryfowa'],['mono','Monospace'],['custom','Własna (plik)']].map(([k,n])=>`<option value="${k}"${S.font===k?' selected':''}>${n}</option>`).join('')}</select>`)}
 ${row('Własna czcionka (.ttf .otf .woff2, do 2 MB)',`<input type="file" id="lkFont" accept=".ttf,.otf,.woff,.woff2">`)}
 <div class="lk-h">Układ</div>
 ${row('Zaokrąglenie ('+S.rad+' px)',`<input type="range" min="0" max="28" value="${S.rad}" data-k="rad">`)}
 ${row('Rozmycie szkła ('+S.blur+' px)',`<input type="range" min="0" max="50" value="${S.blur}" data-k="blur">`)}
 ${row('Skala interfejsu ('+S.zoom+'%)',`<input type="range" min="80" max="130" step="5" value="${S.zoom}" data-k="zoom">`)}
 ${row('Animacje',`<input type="checkbox" class="sw" ${S.anim?'checked':''} data-k="anim">`)}
 <div class="lk-h">Widgety na stronie głównej</div>
 ${Object.entries(WIDGETS).map(([k,[n]])=>row(n,`<input type="checkbox" class="sw" ${S.hide[k]?'':'checked'} data-w="${k}">`)).join('')}
 <div class="lk-btns"><button class="btn ghost" id="lkExp">Eksportuj ustawienia</button><button class="btn ghost" id="lkImp">Importuj</button><button class="btn ghost" id="lkRst">Przywróć domyślne</button></div></div>`;
}
function bind(){
 const v=document.getElementById('view-look');
 v.addEventListener('click',e=>{
  const o=e.target.closest('[data-cur]');if(o){S.cur=o.dataset.cur;save();apply();ui();return}
  if(e.target.id==='lkRst'){S={...DEF,hide:{}};save();apply();ui()}
  if(e.target.id==='lkExp'){const a=document.createElement('a');a.href='data:application/json,'+encodeURIComponent(JSON.stringify({...S,customFont:''}));a.download='kolopa-wyglad.json';a.click()}
  if(e.target.id==='lkImp'){const f=document.createElement('input');f.type='file';f.accept='.json';f.onchange=async()=>{try{S={...DEF,...JSON.parse(await f.files[0].text())};save();apply();ui()}catch{alert('Zły plik.')}};f.click()}
 });
 v.addEventListener('input',e=>{
  const t=e.target;
  if(t.dataset.w){S.hide[t.dataset.w]=!t.checked;save();apply();return}
  if(t.id==='lkFont'){const f=t.files[0];if(!f)return;if(f.size>2e6){alert('Plik większy niż 2 MB.');return}const r=new FileReader();r.onload=()=>{S.customFont=r.result;S.font='custom';save();apply();ui()};r.readAsDataURL(f);return}
  const k=t.dataset.k;if(!k)return;
  S[k]=t.type==='checkbox'?t.checked:t.type==='range'?+t.value:t.value;save();apply();
  if(t.type==='range'||k==='mac')ui();
 });
}
// widok + przycisk
const sec=document.createElement('section');sec.className='view';sec.id='view-look';
document.getElementById('view-settings').after(sec);
const pill=document.createElement('button');pill.className='pill';pill.dataset.view='look';pill.textContent='Wygląd';
document.querySelector('[data-view="settings"]').after(pill);
pill.onclick=()=>{document.querySelectorAll('.pill').forEach(p=>p.classList.toggle('on',p===pill));document.querySelectorAll('.view').forEach(x=>x.classList.toggle('on',x===sec))};
ui();bind();apply();
})();
(async()=>{try{const i=await api.setupInfo(),v=document.getElementById('view-settings'),f=document.createElement('div');
f.style.cssText='text-align:center;padding:18px 0 6px;color:var(--mute);font-size:13px;letter-spacing:.04em';
f.innerHTML='KOLOPA LAUNCHER <b style="color:var(--accent)">v'+i.version+'</b> · Święta Edition';v.appendChild(f)}catch{}})();
