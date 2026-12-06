(()=>{
const API='http://de3.bot-hosting.cloud:25882',LS='kolopa_cos_v1',$=s=>document.querySelector(s);
let st;try{st=JSON.parse(localStorage.getItem(LS)||'{}')}catch{st={}}
const sv=()=>{try{localStorage.setItem(LS,JSON.stringify(st))}catch{}};
let tab='ai',items=[],err='',sel=null,selImg=null;
const W=10,H=16,PAL=['#000000','#ffffff','#e0204a','#ff9a1f','#ffd23f','#27e08a','#2b8bff','#9b5cff','#ff7ac8','#8b5a2b','#444444','#bbbbbb','#0b1d3a','#1c7a3a','#7a0f24','#37d6e8'];
let grid=Array.from({length:H},()=>Array(W).fill(null)),col='#e0204a',tool='pen',mirror=false,hist=[];
const wv=document.getElementById('view-wardrobe');
const sec=document.createElement('div');sec.className='glass wide';sec.id='view-cos';wv.appendChild(sec);
const sw=document.createElement('div');sw.className='wd-sw cs-tabs';sw.innerHTML='<button class="on" data-m="skin">Skiny</button><button data-m="cos">Kosmetyki</button>';wv.prepend(sw);
function mode(m){sw.querySelectorAll('button').forEach(b=>b.classList.toggle('on',b.dataset.m===m));wv.classList.toggle('m-cos',m==='cos');if(m==='cos'&&!items.length)load();else if(m==='skin')requestAnimationFrame(()=>window.dispatchEvent(new Event('resize')))}
sw.onclick=e=>{const b=e.target.closest('button');if(b)mode(b.dataset.m)};
const nick=()=>st.nick||($('#nameplate')?.textContent||'').trim()||'Gracz';
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
async function img(url){const r=await fetch(url);if(!r.ok)throw new Error(r.status);return createImageBitmap(await r.blob())}
function face(cv,bmp,s=1){cv.width=10*s;cv.height=16*s;const x=cv.getContext('2d');x.imageSmoothingEnabled=false;const k=bmp.width/64;x.drawImage(bmp,k,k,10*k,16*k,0,0,cv.width,cv.height)}
async function load(){err='';try{const r=await fetch(API+'/catalog');items=(await r.json()).items}catch(e){err='Serwer peleryn nie odpowiada. Sprawdź, czy API działa.'}render()}
async function pick(it){sel=it;try{selImg=await img(it.url)}catch{selImg=null}st.cape=it.id;sv();render()}
function render(){
 const T=(k,n)=>`<button class="${tab===k?'on':''}" data-t="${k}">${n}</button>`;
 let body='';
 if(tab==='ai'||tab==='cc0'){
  const l=items.filter(i=>i.cat===tab);
  body=err?`<p class="cs-msg">${err}</p>`:`<div class="cs-wrap"><div class="cs-prev"><canvas id="csP" width="10" height="16"></canvas><p><b>${sel?esc(sel.name):'Wybierz pelerynę'}</b></p><small>${sel&&sel.cat==='cc0'?'CC0 · '+esc(sel.source||''):sel?'Własność KOLOPA':''}</small><br><button class="btn ghost" id="csTpl" ${sel?'':'disabled'}>Użyj w kreatorze</button></div>
  <div class="cs-grid">${l.length?l.map(i=>`<button class="cs-card${sel&&sel.id===i.id?' on':''}" data-id="${i.id}"><canvas data-u="${i.url}"></canvas>${esc(i.name)}${i.cat==='cc0'?'<small>CC0</small>':''}</button>`).join(''):'<p class="cs-msg">Na razie pusto.</p>'}</div></div>`;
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
 sec.innerHTML=`<h2>Kosmetyki</h2><div class="cs-tabs">${T('ai','AI (KOLOPA)')}${T('cc0','CC0 · bez praw autorskich')}${T('make','Kreator peleryn')}${T('code','Mam kod')}</div>${body}`;
 if(selImg&&$('#csP')){face($('#csP'),selImg,1)}
 sec.querySelectorAll('canvas[data-u]').forEach(async c=>{try{face(c,await img(c.dataset.u))}catch{}});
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
