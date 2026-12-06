(()=>{
const API='http://de3.bot-hosting.cloud:25882',LS='kolopa_cos_v1',$=s=>document.querySelector(s);
let st;try{st=JSON.parse(localStorage.getItem(LS)||'{}')}catch{st={}}
const sv=()=>{try{localStorage.setItem(LS,JSON.stringify(st))}catch{}};
let tab='ai',items=[],err='',sel=null,selImg=null;
const W=10,H=16,PAL=['#000000','#ffffff','#e0204a','#ff9a1f','#ffd23f','#27e08a','#2b8bff','#9b5cff','#ff7ac8','#8b5a2b','#444444','#bbbbbb','#0b1d3a','#1c7a3a','#7a0f24','#37d6e8'];
let grid=Array.from({length:H},()=>Array(W).fill(null)),col='#e0204a',tool='pen',mirror=false,hist=[];
const wv=document.getElementById('view-wardrobe');
const sec=document.createElement('div');sec.className='glass wide';sec.id='view-cos';(wv.querySelector('.wardrobe')||wv).appendChild(sec);
const sw=document.createElement('div');sw.className='wd-sw cs-tabs';sw.innerHTML='<button class="on" data-m="skin">Skiny</button><button data-m="cos">Ubrania</button>';wv.prepend(sw);
function mode(m){sw.querySelectorAll('button').forEach(b=>b.classList.toggle('on',b.dataset.m===m));wv.classList.toggle('m-cos',m==='cos');if(m==='cos'&&!items.length)load();else if(m==='skin')requestAnimationFrame(()=>window.dispatchEvent(new Event('resize')))}
sw.onclick=e=>{const b=e.target.closest('button');if(b)mode(b.dataset.m)};
const nick=()=>st.nick||($('#nameplate')?.textContent||'').trim()||'Gracz';
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
async function img(url){const r=await fetch(url);if(!r.ok)throw new Error(r.status);return createImageBitmap(await r.blob())}
function face(cv,bmp,s=1){cv.width=10*s;cv.height=16*s;const x=cv.getContext('2d');x.imageSmoothingEnabled=false;const k=bmp.width/64;x.drawImage(bmp,k,k,10*k,16*k,0,0,cv.width,cv.height)}
async function load(){err='';try{const r=await fetch(API+'/catalog');items=(await r.json()).items}catch(e){err='Serwer peleryn nie odpowiada. Sprawdź, czy API działa.'}render()}
const ORDER=['pants','shoes','jacket','gloves','scarf','back','face','hat'];
let worn=st.worn||{},base=null,lastOut=null,cat='all';
const CHIPS=[['all','Wszystko'],['cape','Peleryny'],['jacket','Kurtki'],['pants','Spodnie'],['hat','Czapki'],['shoes','Buty'],['face','Twarz'],['gloves','Rękawice'],['acc','Dodatki']];
const match=i=>cat==='all'||(cat==='cape'?i.type!=='clothes':cat==='acc'?(i.slot==='scarf'||i.slot==='back'):i.slot===cat);
const loadEl=u=>new Promise(r=>{const i=new Image();i.onload=()=>r(i);i.onerror=()=>r(null);i.src=u});
function mir(x,sx,sy,dx,dy,w,h){x.save();x.translate(dx+w,dy);x.scale(-1,1);x.drawImage(x.canvas,sx,sy,w,h,0,0,w,h);x.restore()}
function legacy(x){const L=[[0,16,16,48],[40,16,32,48]];for(const [sx,sy,dx,dy] of L){
 const f=[['top',4,0,4,4],['bottom',8,0,4,4],['right',0,4,4,12],['front',4,4,4,12],['left',8,4,4,12],['back',12,4,4,12]];
 const sw={right:'left',left:'right'};
 for(const [n,fx,fy,w,h] of f){const o=f.find(q=>q[0]===(sw[n]||n));x.save();x.translate(dx+fx+w,dy+fy);x.scale(-1,1);x.drawImage(x.canvas,sx+o[1],sy+o[2],w,h,0,0,w,h);x.restore()}}}
async function applyOutfit(){
 if(typeof current==='undefined'||!current||typeof tryOn!=='function'){return}
 if(!base||current.data!==lastOut)base={data:current.data,model:current.model};
 const bi=await loadEl(base.data);if(!bi)return;
 const c=document.createElement('canvas');c.width=c.height=64;const x=c.getContext('2d');x.imageSmoothingEnabled=false;
 x.drawImage(bi,0,0,64,bi.height===32?32:64);if(bi.height===32)legacy(x);
 for(const sl of ORDER){const id=worn[sl];const it=id&&items.find(i=>i.id===id);if(!it)continue;try{x.drawImage(await img(it.url),0,0)}catch(e){console.error('OVL '+e)}}
 lastOut=c.toDataURL('image/png');tryOn(lastOut,base.model)}
function thumb(cv,b){cv.width=16;cv.height=32;const x=cv.getContext('2d');x.imageSmoothingEnabled=false;
 x.fillStyle='#c68e6a';x.fillRect(4,0,8,8);x.fillStyle='#606c8c';for(const r of[[4,8,8,12],[0,8,4,12],[12,8,4,12],[4,20,4,12],[8,20,4,12]])x.fillRect(...r);
 for(const [sx,sy,w,h,dx,dy] of[[40,8,8,8,4,0],[20,36,8,12,4,8],[44,36,4,12,0,8],[52,52,4,12,12,8],[4,36,4,12,4,20],[4,52,4,12,8,20]])x.drawImage(b,sx,sy,w,h,dx,dy,w,h)}
async function useItem(it){
 if(it.type==='clothes'){worn[it.slot]=worn[it.slot]===it.id?undefined:it.id;st.worn=worn;sv();await applyOutfit();render();return}
 sel=it;try{selImg=await img(it.url)}catch{selImg=null}st.cape=it.id;sv();
 for(const v of[typeof viewer!=='undefined'&&viewer,typeof viewer2!=='undefined'&&viewer2])if(v&&v.loadCape)try{v.loadCape(it.url)}catch{}
 render()}
async function takeOff(){worn={};st.worn={};sel=null;selImg=null;sv();for(const v of[typeof viewer!=='undefined'&&viewer,typeof viewer2!=='undefined'&&viewer2])if(v&&v.resetCape)try{v.resetCape()}catch{}
 await applyOutfit();render()}
async function pick(it){useItem(it)}
function render(){
 const T=(k,n)=>`<button class="${tab===k?'on':''}" data-t="${k}">${n}</button>`;
 let body='';
 if(tab==='ai'||tab==='cc0'){
  const l=items.filter(i=>i.cat===tab&&match(i)),on=i=>i.type==='clothes'?worn[i.slot]===i.id:sel&&sel.id===i.id;
  body=err?`<p class="cs-msg">${err}</p>`:`<div class="cs-chips">${CHIPS.map(([k,n])=>`<button class="${cat===k?'on':''}" data-cat="${k}">${n}</button>`).join('')}</div>
  <div class="cs-bar"><button class="btn ghost" id="csOff">Zdejmij wszystko</button><button class="btn ghost" id="csKeep">Zapisz skin w szafie</button><button class="btn ghost" id="csTpl" ${selImg?'':'disabled'}>Peleryna do kreatora</button></div>
  <div class="cs-grid">${l.length?l.map(i=>`<button class="cs-card${on(i)?' on':''}" data-id="${i.id}"><canvas data-u="${i.url}" data-k="${i.type==='clothes'?'c':'p'}"></canvas>${esc(i.name)}${i.cat==='cc0'?'<small>CC0</small>':''}</button>`).join(''):'<p class="cs-msg">Na razie pusto.</p>'}</div>`;
 }else if(tab==='make'){
  body=`<div class="cs-ed"><canvas id="csE" width="${W*20}" height="${H*20}"></canvas><div class="cs-tools">
   <div class="cs-pal">${PAL.map(c=>`<i style="background:${c}" data-c="${c}"></i>`).join('')}</div>
   <div class="inline"><input type="color" id="csCol" value="${col}"><button class="btn ghost" data-tool="pen">Ołówek</button><button class="btn ghost" data-tool="erase">Gumka</button><button class="btn ghost" data-tool="fill">Wypełnij</button><button class="btn ghost" data-tool="pick">Pipeta</button></div>
   <div class="inline"><button class="btn ghost" id="csMir">Lustro: ${mirror?'włączone':'wyłączone'}</button><button class="btn ghost" id="csUndo">Cofnij</button><button class="btn ghost" id="csClr">Wyczyść</button></div>
   <div class="inline"><button class="btn ghost" id="csImp">Wczytaj PNG</button><button class="btn ghost" id="csSave">Zapisz PNG</button></div>
   <label class="field"><span>Nazwa (opcjonalnie, nadam ją sam, jeśli zostawisz puste)</span><input id="csName" maxlength="32" value="${esc(st.pname||'')}"></label>
   <button class="btn" id="csPub">Wyślij do publikacji</button><div id="csRes"></div></div></div>`;
 }else{
  body=`<div class="cs-box"><p class="cs-msg">Dostałeś kod od admina po zatwierdzeniu peleryny? Wpisz go tu, a peleryna zostanie przypisana do twojego nicku.</p>
  <label class="field"><span>Nick</span><input id="csNick" maxlength="16" value="${esc(nick())}"></label>
  <label class="field"><span>Kod</span><input id="csCode" maxlength="8" placeholder="np. K7M2QX9A" style="text-transform:uppercase"></label>
  <label class="field"><span>Nazwa peleryny (tylko jeśli admin zostawił ją tobie)</span><input id="csRn" maxlength="32"></label>
  <button class="btn" id="csRed">Odbierz pelerynę</button><div id="csRr" class="cs-msg"></div>
  <p class="cs-msg">Twoja obecna peleryna z serwera: <button class="btn ghost" id="csMine">Sprawdź</button></p><canvas id="csM" style="width:80px;height:128px;image-rendering:pixelated;display:none"></canvas></div>`;
 }
 sec.innerHTML=`<h2>Ubrania</h2><div class="cs-tabs">${T('ai','AI')}${T('cc0','CC0 · bez praw autorskich')}${T('make','Kreator peleryn')}${T('code','Mam kod')}</div>${body}`;
 if(selImg&&$('#csP')){face($('#csP'),selImg,1)}
 sec.querySelectorAll('canvas[data-u]').forEach(async c=>{try{const b=await img(c.dataset.u);c.dataset.k==='c'?thumb(c,b):face(c,b)}catch{}});
 if(tab==='make')draw();
}
function draw(){const c=$('#csE');if(!c)return;const x=c.getContext('2d');x.clearRect(0,0,c.width,c.height);for(let y=0;y<H;y++)for(let i=0;i<W;i++){if(grid[y][i]){x.fillStyle=grid[y][i];x.fillRect(i*20,y*20,20,20)}}x.strokeStyle='#ffffff18';for(let i=0;i<=W;i++){x.beginPath();x.moveTo(i*20,0);x.lineTo(i*20,H*20);x.stroke()}for(let j=0;j<=H;j++){x.beginPath();x.moveTo(0,j*20);x.lineTo(W*20,j*20);x.stroke()}}
function snap(){hist.push(JSON.stringify(grid));if(hist.length>40)hist.shift()}
function flood(x,y,to){const from=grid[y][x];if(from===to)return;const q=[[x,y]];while(q.length){const [a,b]=q.pop();if(a<0||b<0||a>=W||b>=H||grid[b][a]!==from)continue;grid[b][a]=to;q.push([a+1,b],[a-1,b],[a,b+1],[a,b-1])}}
function paint(e){const c=$('#csE'),r=c.getBoundingClientRect(),x=Math.floor((e.clientX-r.left)/r.width*W),y=Math.floor((e.clientY-r.top)/r.height*H);if(x<0||y<0||x>=W||y>=H)return;
 if(tool==='pick'){if(grid[y][x]){col=grid[y][x];const i=$('#csCol');if(i)i.value=col}tool='pen';return}
 if(tool==='fill'){flood(x,y,col)}else{const v=tool==='erase'?null:col;grid[y][x]=v;if(mirror)grid[y][W-1-x]=v}draw()}
function compose(){const c=document.createElement('canvas');c.width=64;c.height=32;const x=c.getContext('2d');const px=(X,Y,col,d)=>{if(!col)return;x.fillStyle=col;x.fillRect(X,Y,1,1);if(d){x.fillStyle='rgba(0,0,0,.35)';x.fillRect(X,Y,1,1)}};
 for(let y=0;y<H;y++)for(let i=0;i<W;i++){px(1+i,1+y,grid[y][i]);px(12+i,1+y,grid[y][i],1)}
 for(let i=0;i<W;i++){px(1+i,0,grid[0][i]);px(11+i,0,grid[H-1][i])}
 for(let y=0;y<H;y++){px(0,1+y,grid[y][0]);px(11,1+y,grid[y][W-1]);px(22,1+y,grid[y][W-1])}return c}
function fromBmp(b){const c=document.createElement('canvas');c.width=b.width;c.height=b.height;const x=c.getContext('2d');x.drawImage(b,0,0);const k=b.width/64;snap();for(let y=0;y<H;y++)for(let i=0;i<W;i++){const d=x.getImageData(Math.floor((1+i)*k+k/2),Math.floor((1+y)*k+k/2),1,1).data;grid[y][i]=d[3]<10?null:'#'+[d[0],d[1],d[2]].map(v=>v.toString(16).padStart(2,'0')).join('')}}
async function post(path,fd){const r=await fetch(API+path,{method:'POST',body:fd});let j={};try{j=await r.json()}catch{}if(!r.ok)throw new Error(j.error||('Błąd '+r.status));return j}
sec.addEventListener('click',async e=>{
 const t=e.target.closest('button,i');if(!t)return;
 if(t.dataset.cat){cat=t.dataset.cat;render();return}
 if(t.id==='csOff'){takeOff();return}
 if(t.id==='csKeep'){const w=document.getElementById('wSave');if(w)w.click();return}
 if(t.dataset.t){tab=t.dataset.t;render();if(tab==='cc0'||tab==='ai'){}return}
 if(t.dataset.id){pick(items.find(i=>i.id===t.dataset.id));return}
 if(t.id==='csTpl'&&selImg){fromBmp(selImg);tab='make';render();return}
 if(t.dataset.c){col=t.dataset.c;tool='pen';const i=$('#csCol');if(i)i.value=col;return}
 if(t.dataset.tool){tool=t.dataset.tool;return}
 if(t.id==='csMir'){mirror=!mirror;t.textContent='Lustro: '+(mirror?'włączone':'wyłączone');return}
 if(t.id==='csUndo'){if(hist.length){grid=JSON.parse(hist.pop());draw()}return}
 if(t.id==='csClr'){snap();grid=Array.from({length:H},()=>Array(W).fill(null));draw();return}
 if(t.id==='csSave'){const a=document.createElement('a');a.href=compose().toDataURL('image/png');a.download='peleryna.png';a.click();return}
 if(t.id==='csImp'){const f=document.createElement('input');f.type='file';f.accept='image/png';f.onchange=async()=>{try{fromBmp(await createImageBitmap(f.files[0]));draw()}catch{alert('Nie mogę wczytać pliku.')}};f.click();return}
 if(t.id==='csPub'){const res=$('#csRes');if(!grid.flat().some(Boolean)){res.textContent='Narysuj najpierw pelerynę.';return}
  st.pname=$('#csName').value;sv();t.disabled=true;res.textContent='Wysyłam…';
  try{const b=await new Promise(r=>compose().toBlob(r,'image/png'));const fd=new FormData();fd.append('file',b,'cape.png');fd.append('name',st.pname||'');fd.append('author',nick());const j=await post('/submit',fd);
   res.innerHTML=`<p class="cs-msg">Wysłane! Twoje ID zgłoszenia:</p><div class="cs-id">${j.id}</div><p class="cs-msg">Napisz to ID do admina na Discordzie. Gdy zatwierdzi pelerynę, dostaniesz kod, który wpiszesz w zakładce „Mam kod”.</p>`}
  catch(er){res.textContent=er.message}t.disabled=false;return}
 if(t.id==='csRed'){const o=$('#csRr');st.nick=$('#csNick').value.trim();sv();o.textContent='Sprawdzam…';
  try{const j=await fetch(API+'/redeem',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({code:$('#csCode').value.trim(),nick:st.nick,name:$('#csRn').value})});const d=await j.json();if(!j.ok)throw new Error(d.error==='Nie znaleziono'?'Zły lub już użyty kod.':d.error);o.textContent='Gotowe! Peleryna przypisana do nicku '+d.nick+(d.name?' ('+d.name+')':'')+'.'}catch(er){o.textContent=er.message}return}
 if(t.id==='csMine'){try{const b=await img(API+'/cape/'+encodeURIComponent($('#csNick').value.trim())+'.png');const c=$('#csM');c.style.display='block';face(c,b)}catch{alert('Ten nick nie ma jeszcze peleryny.')}}
});
sec.addEventListener('input',e=>{if(e.target.id==='csCol'){col=e.target.value;tool='pen'}});
let down=false;
sec.addEventListener('mousedown',e=>{if(e.target.id==='csE'){down=true;snap();paint(e)}});
window.addEventListener('mouseup',()=>down=false);
sec.addEventListener('mousemove',e=>{if(down&&e.target.id==='csE'&&tool!=='fill'&&tool!=='pick')paint(e)});
})();
