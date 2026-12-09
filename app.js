'use strict';
/* Núcleo: dados, utilidades, biblioteca, avaliação, leitura, início */
const STATUS={quero:'Quero ler',lendo:'Lendo',lido:'Lidos',abandonado:'Abandonados',pausado:'Pausados',relendo:'Relendo'};
const GENRES={'Romance':'love stories','Suspense':'thriller','Drama':'domestic fiction','Fantasia':'fantasy','Terror':'horror','Mistério':'detective and mystery stories','Ficção científica':'science fiction','Ficção histórica':'historical fiction','Literatura brasileira':'brazilian literature','Clássico':'classics','Contos':'short stories','Poesia':'poetry','Jovem adulto':'young adult fiction','Biografia':'biography','História':'history','Filosofia':'philosophy','Psicologia':'psychology','Autoajuda':'self-help'};
const CATS=['Enredo','Personagens','Escrita','Ambientação','Desenvolvimento','Final'];
const PROS=['Personagens marcantes','Escrita bonita','Ritmo envolvente','Final satisfatório','Reviravoltas','Ambientação imersiva','Emocionante','Diálogos bons'];
const CONS=['Ritmo lento','Personagens rasos','Previsível','Final fraco','Repetitivo','Escrita cansativa','Pontas soltas','Final corrido'];
const FORMATS=['Livro físico','Kindle/e-book','Não informado'];
const fresh=()=>({version:1,books:[],sessions:[],notes:[],prefs:{liked:[],disliked:[],genres:[],avoid:[],hidden:[]},custom:{pros:[],cons:[]},feedback:{},timer:null,lastBackup:null});
let S=fresh();

const $=(s,e=document)=>e.querySelector(s), $$=(s,e=document)=>[...e.querySelectorAll(s)];
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,8);
const today=()=>{const d=new Date();return new Date(d-d.getTimezoneOffset()*6e4).toISOString().slice(0,10)};
const fmtDate=d=>d?d.split('-').reverse().join('/'):'sem data';
const list=s=>[...new Set(String(s||'').split(',').map(x=>x.trim()).filter(Boolean))];
const norm=s=>String(s||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().trim();
const num=v=>v===''||v==null?null:Number(v);
const avg=a=>a.length?a.reduce((x,y)=>x+y,0)/a.length:null;
const f1=n=>n==null?'—':n.toLocaleString('pt-BR',{maximumFractionDigits:1});
const book=id=>S.books.find(b=>b.id===id);
const opt=(v,sel,label=v)=>`<option value="${esc(v)}" ${v===sel?'selected':''}>${esc(label)}</option>`;
const safeCover=c=>/^(data:image\/(jpeg|png|webp|gif);base64,|https:\/\/covers\.openlibrary\.org\/)/.test(c||'')?c:'';
const cover=b=>{const img=safeCover(b.cover);
  return `<div class="cover">${img?`<img src="${esc(img)}" alt="Capa de ${esc(b.title)}" loading="lazy">`:''}<span class="cover-text"><span class="cover-title">${esc(b.title)||'Sem título'}</span>${b.author?`<span class="cover-author">${esc(b.author)}</span>`:''}<span class="cover-mark">❦</span></span></div>`};
const starText=r=>r?`★ ${f1(r)}`:'';

/* ---------- armazenamento (IndexedDB) ---------- */
let db, saving=Promise.resolve();
const channel='BroadcastChannel' in window?new BroadcastChannel('libre'):null;
const idb=(mode,fn)=>new Promise((ok,no)=>{const t=db.transaction('kv',mode),r=fn(t.objectStore('kv'));t.oncomplete=()=>ok(r.result);t.onerror=t.onabort=()=>no(t.error)});
function openDB(){return new Promise((ok,no)=>{const r=indexedDB.open('libre',1);r.onupgradeneeded=()=>r.result.createObjectStore('kv');r.onsuccess=()=>{db=r.result;ok()};r.onerror=()=>no(r.error)})}
async function load(){const d=await idb('readonly',s=>s.get('state'));S=d?{...fresh(),...d,prefs:{...fresh().prefs,...d.prefs}}:fresh()}
function save(){
  saving=saving.then(()=>idb('readwrite',s=>s.put(S,'state'))).then(()=>channel&&channel.postMessage(1))
   .catch(e=>{console.error(e);toast('Não foi possível salvar! Libere espaço e exporte um backup.')});
  return saving;
}
function toast(m){const t=$('#toast');t.textContent=m;clearTimeout(toast.t);toast.t=setTimeout(()=>t.textContent='',4000)}
function modal(html){const m=$('#modal');m.innerHTML=`<div class="row" style="justify-content:flex-end;margin:0"><button data-act="close" aria-label="Fechar">✕</button></div>${html}`;if(!m.open)m.showModal();m.scrollTop=0}
const closeModal=()=>$('#modal').close();
const ACT={close:closeModal}, SUBMIT={}, VIEWS={};
function render(){
  const [route,arg]=location.hash.slice(1).split('/');
  const r=VIEWS[route]?route:'inicio';
  $$('#nav a').forEach(a=>a.getAttribute('href')==='#'+(r==='livro'?'biblioteca':r)?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current'));
  $('#view').innerHTML=VIEWS[r](arg);
}
const commit=async msg=>{await save();render();if(msg)toast(msg)};
const go=h=>{if(location.hash===h)render();else location.hash=h};

/* ---------- leituras e progresso ---------- */
const cycleSessions=b=>S.sessions.filter(s=>s.bookId===b.id&&s.cycle===b.cycle).sort((a,c)=>(a.date+a.created).localeCompare(c.date+c.created));
function recompute(b){const l=cycleSessions(b).pop();b.currentPage=l?l.to:(b.basePage||0)}
const pct=b=>b.pages?Math.min(100,Math.round((b.currentPage||0)/b.pages*100)):null;
const progress=b=>b.pages?`<div class="bar" aria-hidden="true"><i style="width:${pct(b)}%"></i></div><div class="muted">Página ${b.currentPage||0} de ${b.pages} · ${pct(b)}%</div>`:`<div class="muted">Página ${b.currentPage||0} · total de páginas indisponível</div>`;
function setStatus(b,st){
  const old=b.status; if(old===st)return;
  b.updated=true;
  const active=x=>x==='lendo'||x==='relendo';
  /* nova leitura (releitura) começa um ciclo novo, sem misturar o histórico */
  if(old==='lido'){b.cycle++;b.basePage=0;b.currentPage=0;b.start='';b.end=''}
  b.status=st;
  if(active(st)&&!b.start)b.start=today();
  if(st==='lido'){if(!b.end)b.end=today();if(b.pages){b.currentPage=b.pages;if(!cycleSessions(b).length)b.basePage=b.pages}}
  syncRead(b);
}
/* uma entrada em b.reads por ciclo concluído; evita contar a mesma leitura duas vezes */
function syncRead(b){
  const i=b.reads.findIndex(r=>r.cycle===b.cycle);
  if(b.status==='lido'){const r={cycle:b.cycle,start:b.start,end:b.end,pages:b.pages||0};i<0?b.reads.push(r):b.reads[i]=r}
  else if(i>=0)b.reads.splice(i,1);
}
function newBook(d={}){return {id:uid(),workId:uid(),title:'',author:'',publisher:'',pages:null,genres:[],subgenres:[],language:'',format:FORMATS[0],start:'',end:'',status:'quero',rating:null,cats:{},pros:[],cons:[],comment:'',spoiler:false,abandonReason:'',weighAbandon:false,cover:'',isbn:'',grId:'',tags:[],olKey:'',synopsis:'',subjects:[],currentPage:0,basePage:0,cycle:0,reads:[],created:new Date().toISOString(),...d}}

/* ---------- início ---------- */
VIEWS.inicio=()=>{
  const reading=S.books.filter(b=>['lendo','relendo'].includes(b.status));
  const want=S.books.filter(b=>b.status==='quero').slice(-8).reverse();
  const y=today().slice(0,4), doneY=S.books.flatMap(b=>b.reads).filter(r=>r.end?.startsWith(y)).length;
  const stale=(S.books.length||S.notes.length)&&(!S.lastBackup||Date.now()-new Date(S.lastBackup)>14*864e5);
  return `<h1>Libré</h1><p class="muted">Seu diário de leituras, só seu.</p>
  ${stale?`<div class="card warn">Seus dados ficam só neste aparelho. ${S.lastBackup?'Seu último backup tem mais de 14 dias.':'Você ainda não fez um backup.'}<div class="row"><button class="primary" data-act="export">Fazer backup agora</button></div></div>`:''}
  ${timerCard()}
  <h2>Lendo agora</h2>${reading.map(b=>`<div class="card media">${cover(b)}<div><h3><a class="tile" style="font-size:1.1rem" href="#livro/${b.id}">${esc(b.title)}</a></h3><div class="muted">${esc(b.author)}</div>${progress(b)}<div class="row"><button data-act="session" data-id="${b.id}">Registrar sessão</button><button data-act="timerStart" data-id="${b.id}">Cronômetro</button></div></div></div>`).join('')||`<p class="muted">Nenhuma leitura em andamento.</p>`}
  <div class="row"><button class="primary" data-act="addMenu">Adicionar livro</button></div>
  ${want.length?`<h2>Na fila</h2><div class="grid">${want.map(tile).join('')}</div>`:''}
  <h2>Em ${y}</h2><p>${doneY} ${doneY===1?'leitura concluída':'leituras concluídas'}.</p>
  <h2>Backup</h2><p class="muted">Último: ${S.lastBackup?new Date(S.lastBackup).toLocaleString('pt-BR'):'nunca'}</p>
  <div class="row"><button data-act="export">Exportar backup</button><button data-act="importBackup">Restaurar backup</button></div>`;
};

/* ---------- biblioteca ---------- */
const F={q:'',status:'',genre:'',format:'',tag:'',sort:'recentes'};
const tile=b=>`<a class="tile" href="#livro/${b.id}">${cover(b)}<b>${esc(b.title)}</b><div class="muted">${esc(b.author)}</div><div class="muted">${starText(b.rating)} ${STATUS[b.status]}</div></a>`;
function shelf(){
  let l=S.books.filter(b=>(!F.status||b.status===F.status)&&(!F.genre||b.genres.includes(F.genre))&&(!F.format||b.format===F.format)&&(!F.tag||(b.tags||[]).includes(F.tag))&&norm(b.title+' '+b.author+' '+b.publisher).includes(norm(F.q)));
  const by={recentes:(a,b)=>b.created.localeCompare(a.created),titulo:(a,b)=>a.title.localeCompare(b.title,'pt'),autor:(a,b)=>a.author.localeCompare(b.author,'pt'),nota:(a,b)=>(b.rating||0)-(a.rating||0)};
  l.sort(by[F.sort]);
  return l.length?`<div class="grid">${l.map(tile).join('')}</div>`:`<p class="muted">${S.books.length?'Nenhum livro com esses filtros.':'Sua estante está vazia. Adicione o primeiro livro.'}</p>`;
}
VIEWS.biblioteca=()=>{
  const genres=[...new Set(S.books.flatMap(b=>b.genres))].sort();
  const tags=[...new Set(S.books.flatMap(b=>b.tags||[]))].sort();
  const missingCovers=S.books.filter(b=>!safeCover(b.cover)).length;
  return `<h1>Minha biblioteca</h1><div class="row"><button class="primary" data-act="addMenu">Adicionar livro</button><button data-act="csv">Importar planilha</button>${missingCovers?`<button data-act="findCovers">Buscar capas que faltam</button>`:''}</div>
  ${missingCovers?`<p class="muted">${missingCovers} livro(s) sem capa.</p>`:''}
  ${S.lastImport?'<button class="link" data-act="undoImport">Desfazer última importação</button>':''}
  <p class="muted">${S.books.length} livro(s) na estante</p>
  <input type="search" data-filter="q" value="${esc(F.q)}" placeholder="Buscar por título, autor ou editora" aria-label="Buscar na biblioteca">
  <div class="two">
  <select data-filter="status" aria-label="Status">${opt('',F.status,'Todos os status')}${Object.entries(STATUS).map(([k,v])=>opt(k,F.status,v)).join('')}</select>
  <select data-filter="genre" aria-label="Gênero">${opt('',F.genre,'Todos os gêneros')}${genres.map(g=>opt(g,F.genre)).join('')}</select>
  <select data-filter="format" aria-label="Formato">${opt('',F.format,'Todos os formatos')}${FORMATS.map(g=>opt(g,F.format)).join('')}</select>
  <select data-filter="sort" aria-label="Ordenar">${opt('recentes',F.sort,'Mais recentes')}${opt('titulo',F.sort,'Título')}${opt('autor',F.sort,'Autor')}${opt('nota',F.sort,'Melhor nota')}</select></div>
  ${tags.length?`<select data-filter="tag" aria-label="Estante">${opt('',F.tag,'Todas as estantes')}${tags.map(t=>opt(t,F.tag)).join('')}</select>`:''}
  <div id="shelf" style="margin-top:16px">${shelf()}</div>`;
};
ACT.addMenu=()=>modal(`<h2>Adicionar livro</h2><div class="row"><button class="primary" data-act="catalog">Pesquisar no catálogo</button><button data-act="manual">Cadastrar manualmente</button><button data-act="csv">Importar planilha</button></div>`);
ACT.manual=()=>bookForm(newBook(),true);
ACT.edit=el=>bookForm(book(el.dataset.id));
ACT.edition=el=>{const b=book(el.dataset.id);bookForm(newBook({workId:b.workId,title:b.title,author:b.author,genres:[...b.genres],subgenres:[...b.subgenres],olKey:b.olKey,synopsis:b.synopsis,subjects:[...b.subjects]}),true)};

let draft=null;
function bookForm(b,isNew){
  draft={b:{...b},isNew,cover:b.cover};
  const hasS=cycleSessions(b).length;
  const inp=(n,l,v,x='')=>`<label>${l}<input name="${n}" value="${esc(v)}" ${x}></label>`;
  modal(`<h2>${isNew?'Novo livro':'Editar livro'}</h2><form data-form="book">
  ${inp('title','Título *',b.title,'required')}${inp('author','Autor',b.author)}${inp('publisher','Editora',b.publisher)}
  <div class="two">${inp('pages','Número de páginas',b.pages??'','type="number" min="1" inputmode="numeric"')}${inp('language','Idioma',b.language)}
  <label>Formato<select name="format">${FORMATS.map(f=>opt(f,b.format)).join('')}</select></label>
  <label>Status<select name="status">${Object.entries(STATUS).map(([k,v])=>opt(k,b.status,v)).join('')}</select></label>
  ${inp('start','Início',b.start,'type="date"')}${inp('end','Término',b.end,'type="date"')}</div>
  ${hasS?'<p class="muted">A página atual vem do histórico de sessões.</p>':inp('currentPage','Página atual',b.currentPage||'','type="number" min="0" inputmode="numeric"')}
  <label>Gêneros</label><div class="chips">${[...new Set([...Object.keys(GENRES),...b.genres])].map(g=>`<button type="button" class="chip" data-act="toggle" data-group="genres" data-v="${esc(g)}" aria-pressed="${b.genres.includes(g)}">${esc(g)}</button>`).join('')}</div>
  ${inp('otherGenres','Outros gêneros (separados por vírgula)','')}${inp('subgenres','Subgêneros (separados por vírgula)',b.subgenres.join(', '))}${inp('isbn','ISBN',b.isbn)}
  <label>Capa (imagem do aparelho)<input type="file" accept="image/*" data-cover></label>
  ${b.cover?'<button type="button" class="link" data-act="noCover">Remover capa atual</button>':''}
  <label>Sinopse<textarea name="synopsis">${esc(b.synopsis)}</textarea></label>
  <div class="row"><button class="primary">Salvar</button></div></form>`);
}
ACT.toggle=el=>el.setAttribute('aria-pressed',el.getAttribute('aria-pressed')!=='true');
ACT.noCover=el=>{draft.cover='';el.remove();toast('A capa será removida ao salvar.')};
const pressed=(f,g)=>$$(`[data-group="${g}"][aria-pressed="true"]`,f).map(x=>x.dataset.v);
function shrink(file){return new Promise((ok,no)=>{const img=new Image(),url=URL.createObjectURL(file);img.onload=()=>{const k=Math.min(1,400/img.width,600/img.height),c=document.createElement('canvas');c.width=img.width*k;c.height=img.height*k;c.getContext('2d').drawImage(img,0,0,c.width,c.height);URL.revokeObjectURL(url);ok(c.toDataURL('image/jpeg',.82))};img.onerror=no;img.src=url})}
SUBMIT.book=async(f,d)=>{
  const old=draft.isNew?draft.b:book(draft.b.id), pages=num(d.pages), cur=num(d.currentPage);
  if(!d.title.trim())return toast('Informe o título.');
  if(d.start&&d.end&&d.end<d.start)return toast('O término não pode ser antes do início.');
  if(d.start>today()||d.end>today())return toast('As datas não podem estar no futuro.');
  if(pages&&cur>pages)return toast('A página atual passa do total.');
  if(pages&&S.sessions.some(s=>s.bookId===old.id&&s.to>pages))return toast('Há sessões que passam desse total de páginas.');
  if(draft.isNew&&S.books.some(x=>norm(x.title)===norm(d.title)&&norm(x.author)===norm(d.author)&&x.format===d.format&&norm(x.publisher)===norm(d.publisher))&&!confirm('Já existe uma edição igual na biblioteca. Adicionar mesmo assim?'))return;
  const same=draft.isNew&&S.books.find(x=>norm(x.title)===norm(d.title)&&norm(x.author)===norm(d.author));
  const status=d.status, start=d.start, end=d.end;
  const b={...old,updated:!draft.isNew,title:d.title.trim(),author:d.author.trim(),publisher:d.publisher.trim(),pages,language:d.language.trim(),format:d.format,isbn:d.isbn.trim(),synopsis:d.synopsis.trim(),genres:[...new Set([...pressed(f,'genres'),...list(d.otherGenres)])],subgenres:list(d.subgenres),cover:draft.cover,reads:[...old.reads]};
  if(same)b.workId=same.workId;
  if('currentPage' in d)b.basePage=cur||0;
  if(draft.isNew)b.status='quero';
  const changed=b.status!==status;
  setStatus(b,status);
  /* livro novo: nunca inventa data de término */
  if(draft.isNew){b.start=start||(['lendo','relendo'].includes(status)?b.start:'');b.end=end}
  else if(b.cycle===old.cycle){b.start=start||(changed?b.start:'');b.end=end||(changed?b.end:'')}
  recompute(b); if(status==='lido'&&b.pages)b.currentPage=b.pages; syncRead(b);
  draft.isNew?S.books.push(b):S.books[S.books.findIndex(x=>x.id===b.id)]=b;
  closeModal();await save();go('#livro/'+b.id);toast('Livro salvo.');
};

/* ---------- página do livro ---------- */
const spoilerBox=(text,sp)=>sp?`<details><summary>Contém spoiler — toque para ver</summary><div class="pre">${esc(text)}</div></details>`:`<div class="pre">${esc(text)}</div>`;
VIEWS.livro=id=>{
  const b=book(id); if(!b)return `<h1>Livro não encontrado</h1><a href="#biblioteca">Voltar</a>`;
  const info=(l,v)=>`<div><span class="muted">${l}:</span> ${v?esc(v):'<span class="muted">indisponível</span>'}</div>`;
  const ss=S.sessions.filter(s=>s.bookId===id).sort((a,c)=>(c.date+c.created).localeCompare(a.date+a.created));
  const eds=S.books.filter(x=>x.workId===b.workId&&x.id!==id);
  const notes=S.notes.filter(n=>n.bookId===id).length;
  return `<a href="#biblioteca" class="muted">‹ Biblioteca</a>
  <div class="media" style="margin-top:10px">${cover(b)}<div><h1 style="font-size:1.5rem">${esc(b.title)}</h1><div>${esc(b.author)||'<span class="muted">autor indisponível</span>'}</div>
  <select data-status="${b.id}" aria-label="Status do livro">${Object.entries(STATUS).map(([k,v])=>opt(k,b.status,v)).join('')}</select></div></div>
  <div class="card">${info('Editora',b.publisher)}${info('Páginas',b.pages)}${info('Idioma',b.language)}${info('Formato',b.format)}${info('Gêneros',b.genres.join(', '))}${info('Subgêneros',b.subgenres.join(', '))}${info('ISBN',b.isbn)}${b.tags?.length?info('Estantes',b.tags.join(', ')):''}${info('Início',b.start&&fmtDate(b.start))}${info('Término',b.end&&fmtDate(b.end))}
  ${b.olKey?`<a href="https://openlibrary.org${esc(b.olKey)}" target="_blank" rel="noopener">Fonte: Open Library</a>`:''}</div>
  <div class="row"><button data-act="edit" data-id="${id}">Editar</button><button data-act="edition" data-id="${id}">Outra edição</button>${b.cover?'':`<button data-act="findCover" data-id="${id}">Buscar capa</button>`}<button data-act="similar" data-id="${id}">Semelhantes</button><button class="danger" data-act="delBook" data-id="${id}">Excluir</button></div>
  ${eds.length?`<h2>Outras edições</h2>${eds.map(e=>`<div><a href="#livro/${e.id}">${esc(e.publisher||'Editora não informada')} · ${esc(e.format)}</a></div>`).join('')}`:''}
  <h2>Sinopse</h2>${b.synopsis?`<div class="pre">${esc(b.synopsis)}</div>`:`<p class="muted">Indisponível.</p>`}
  <h2>Minha avaliação</h2><div class="card">${b.rating?`<b>${starText(b.rating)} de 5</b>`:'<span class="muted">Sem nota geral.</span>'}
  <div class="muted">${CATS.filter(c=>b.cats[c]).map(c=>`${c} ${f1(b.cats[c])}`).join(' · ')}</div>
  <div class="chips">${b.pros.map(p=>`<span class="chip">＋ ${esc(p)}</span>`).join('')}${b.cons.map(p=>`<span class="chip">－ ${esc(p)}</span>`).join('')}</div>
  ${b.comment?spoilerBox(b.comment,b.spoiler):''}${b.abandonReason?`<div class="muted">Motivo do abandono: ${esc(b.abandonReason)}</div>`:''}
  <div class="row"><button class="primary" data-act="rate" data-id="${id}">${b.rating||b.comment?'Editar avaliação':'Avaliar'}</button></div></div>
  <h2>Leitura</h2><div class="card">${progress(b)}<div class="row"><button data-act="session" data-id="${id}">Registrar sessão</button><button data-act="timerStart" data-id="${id}">Cronômetro</button></div></div>
  ${S.timer?.bookId===id?timerCard():''}
  ${ss.map(sessionCard).join('')||'<p class="muted">Sem sessões registradas.</p>'}
  ${b.reads.length?`<h2>Leituras concluídas</h2>${b.reads.map(r=>`<div>${fmtDate(r.start)} → ${fmtDate(r.end)}${r.cycle!==b.cycle?` <button class="link" data-act="delRead" data-id="${b.id}" data-cycle="${r.cycle}">remover</button>`:''}</div>`).join('')}`:''}
  <h2>Diário</h2><p class="muted">${notes} registro(s) deste livro.</p><div class="row"><button data-act="note" data-book="${id}">Nova anotação ou trecho</button></div>`;
};
ACT.delBook=async el=>{const b=book(el.dataset.id);if(!confirm(`Excluir "${b.title}" e suas sessões? As anotações do diário serão mantidas.`))return;
  S.notes.forEach(n=>{if(n.bookId===b.id){n.bookId='';n.bookTitle=b.title}});
  S.sessions=S.sessions.filter(s=>s.bookId!==b.id);S.books=S.books.filter(x=>x!==b);if(S.timer?.bookId===b.id)S.timer=null;await save();go('#biblioteca');toast('Livro excluído.')};

ACT.delRead=el=>{if(!confirm('Remover esta leitura concluída das estatísticas?'))return;const b=book(el.dataset.id);b.reads=b.reads.filter(r=>r.cycle!==Number(el.dataset.cycle));commit('Leitura removida.')};

/* ---------- avaliação ---------- */
const starsInner=v=>[1,2,3,4,5].map(i=>`<span class="star">★<i style="width:${v>=i?100:v>=i-.5?50:0}%">★</i><button type="button" data-act="star" data-v="${i-.5}" aria-label="${f1(i-.5)} estrelas"></button><button type="button" data-act="star" data-v="${i}" aria-label="${i} estrelas"></button></span>`).join('');
const starsInput=(name,v,small)=>`<div class="row" data-stars="${name}" data-value="${v||''}" style="margin:0"><span class="stars" ${small?'style="font-size:1.5rem"':''}>${starsInner(v||0)}</span><button type="button" class="link" data-act="star" data-v="">limpar</button></div>`;
ACT.star=el=>{const w=el.closest('[data-stars]');w.dataset.value=el.dataset.v;$('.stars',w).innerHTML=starsInner(Number(el.dataset.v))};
const traitChips=(group,base,custom,sel)=>`<div class="chips" data-chips="${group}">${[...new Set([...base,...custom,...sel])].map(v=>`<button type="button" class="chip" data-act="toggle" data-group="${group}" data-v="${esc(v)}" aria-pressed="${sel.includes(v)}">${esc(v)}</button>`).join('')}</div>`;
ACT.rate=el=>{const b=book(el.dataset.id);modal(`<h2>${esc(b.title)}</h2><p class="muted">Tudo é opcional. Só a nota já basta.</p><form data-form="rate" data-id="${b.id}">
  <label>Nota geral</label>${starsInput('rating',b.rating)}
  <details ${Object.keys(b.cats).length?'open':''}><summary>Notas por categoria</summary>${CATS.map(c=>`<label>${c}</label>${starsInput(c,b.cats[c],true)}`).join('')}</details>
  <label>Pontos positivos</label>${traitChips('pros',PROS,S.custom.pros,b.pros)}<input name="newPro" placeholder="Criar característica positiva (vírgulas separam)">
  <label>Pontos negativos</label>${traitChips('cons',CONS,S.custom.cons,b.cons)}<input name="newCon" placeholder="Criar característica negativa">
  <label>Comentário pessoal<textarea name="comment">${esc(b.comment)}</textarea></label>
  <label class="check"><input type="checkbox" name="spoiler" ${b.spoiler?'checked':''}> Contém spoiler</label>
  ${b.status==='abandonado'||b.abandonReason?`<label>Motivo do abandono (opcional)<textarea name="abandonReason">${esc(b.abandonReason)}</textarea></label><label class="check"><input type="checkbox" name="weigh" ${b.weighAbandon?'checked':''}> Considerar contra recomendações parecidas</label>`:''}
  <div class="row"><button class="primary">Salvar avaliação</button></div></form>`)};
SUBMIT.rate=(f,d)=>{
  const b=book(f.dataset.id), val=n=>num($(`[data-stars="${n}"]`,f).dataset.value);
  b.updated=true;b.rating=val('rating');b.cats={};CATS.forEach(c=>{if(val(c))b.cats[c]=val(c)});
  for(const [g,field] of [['pros','newPro'],['cons','newCon']]){const added=list(d[field]);S.custom[g]=[...new Set([...S.custom[g],...added])];b[g]=[...new Set([...pressed(f,g),...added])]}
  b.comment=d.comment.trim();b.spoiler=!!d.spoiler;
  if('abandonReason' in d){b.abandonReason=d.abandonReason.trim();b.weighAbandon=!!d.weigh}
  closeModal();commit('Avaliação salva.');
};

/* ---------- sessões ---------- */
const mins=m=>m?`${Math.floor(m/60)?Math.floor(m/60)+' h ':''}${Math.round(m%60)} min`:'';
const sessionCard=s=>`<div class="card sessao"><b>⏱ Sessão · ${fmtDate(s.date)}</b><div>${esc(book(s.bookId)?.title)} · pág. ${s.from} → ${s.to}${s.minutes?' · '+mins(s.minutes):''}</div>${s.notes?`<div class="pre muted">${esc(s.notes)}</div>`:''}<button class="link" data-act="session" data-id="${s.bookId}" data-session="${s.id}">Editar</button> <button class="link" data-act="delSession" data-session="${s.id}">Excluir</button></div>`;
function sessionForm(b,s,extra={}){
  const v={from:b.currentPage||0,to:'',date:today(),minutes:'',notes:'',...s,...extra};
  modal(`<h2>${s?'Editar':'Registrar'} sessão</h2><p class="muted">${esc(b.title)}</p><form data-form="session" data-id="${b.id}" data-session="${s?.id||''}" data-timer="${extra.timer?1:''}">
  <div class="two"><label>Página inicial<input name="from" type="number" min="0" required inputmode="numeric" value="${v.from}"></label><label>Página final<input name="to" type="number" min="0" required inputmode="numeric" value="${v.to}"></label>
  <label>Data<input name="date" type="date" required max="${today()}" value="${v.date}"></label><label>Duração (min, opcional)<input name="minutes" type="number" min="0" step="any" value="${v.minutes??''}"></label></div>
  <label>Observações<textarea name="notes">${esc(v.notes)}</textarea></label><div class="row"><button class="primary">Salvar sessão</button></div></form>`);
}
ACT.session=el=>sessionForm(book(el.dataset.id),S.sessions.find(s=>s.id===el.dataset.session));
SUBMIT.session=(f,d)=>{
  const b=book(f.dataset.id), old=S.sessions.find(s=>s.id===f.dataset.session);
  const from=Number(d.from),to=Number(d.to);
  if(!Number.isInteger(from)||!Number.isInteger(to)||from<0||to<from)return toast('A página final deve ser igual ou maior que a inicial.');
  if(b.pages&&to>b.pages)return toast(`O livro tem ${b.pages} páginas.`);
  if(d.date>today())return toast('A data não pode estar no futuro.');
  if(!old&&['quero','pausado','abandonado'].includes(b.status))setStatus(b,'lendo');
  if(!old&&b.status==='lido'){
    if(!confirm('Este livro está finalizado. Começar uma releitura com esta sessão?'))return;
    setStatus(b,'relendo');
  }
  const cycle=old?old.cycle:b.cycle;
  const others=S.sessions.filter(s=>s.bookId===b.id&&s.cycle===cycle&&s!==old);
  if(others.some(s=>s.date===d.date&&s.from===from&&s.to===to))return toast('Essa sessão já está registrada.');
  if(others.some(s=>from<s.to&&to>s.from)&&!confirm('Essas páginas se sobrepõem a outra sessão. Salvar mesmo assim?'))return;
  const s={id:old?.id||uid(),bookId:b.id,cycle,from,to,date:d.date,minutes:num(d.minutes),notes:d.notes.trim(),created:old?.created||new Date().toISOString()};
  old?Object.assign(old,s):S.sessions.push(s);
  if(!old&&(!b.start||d.date<b.start))b.start=d.date;
  recompute(b); if(f.dataset.timer)S.timer=null;
  closeModal();
  if(b.pages&&to===b.pages&&['lendo','relendo'].includes(b.status)&&confirm('Você chegou à última página. Marcar como lido?')){b.end=d.date;setStatus(b,'lido')}
  commit('Sessão salva.');
};
ACT.delSession=el=>{if(!confirm('Excluir esta sessão?'))return;const s=S.sessions.find(x=>x.id===el.dataset.session),b=book(s.bookId);S.sessions=S.sessions.filter(x=>x!==s);if(b.status!=='lido')recompute(b);commit('Sessão excluída.')};

/* ---------- cronômetro (guardado, sobrevive a fechar o app) ---------- */
const elapsed=()=>S.timer?S.timer.acc+(S.timer.since?Date.now()-S.timer.since:0):0;
const clock=ms=>{const s=Math.floor(ms/1000);return [s/3600,s/60%60,s%60].map(n=>String(Math.floor(n)).padStart(2,'0')).join(':')};
function timerCard(){const t=S.timer,b=t&&book(t.bookId);if(!b)return '';
  return `<div class="card warn"><div class="muted">${t.since?'Lendo':'Em pausa'} · ${esc(b.title)} · começou na pág. ${t.from}</div><div class="timer" id="clock">${clock(elapsed())}</div><div class="row" style="justify-content:center">${t.since?'<button data-act="timerPause">Pausar</button>':'<button data-act="timerResume">Retomar</button>'}<button class="primary" data-act="timerStop">Finalizar</button><button class="link" data-act="timerCancel">Descartar</button></div></div>`}
setInterval(()=>{const c=$('#clock');if(c&&S.timer)c.textContent=clock(elapsed())},1000);
ACT.timerStart=el=>{if(S.timer)return toast('Já há um cronômetro ativo (veja no Início).');const b=book(el.dataset.id);
  if(b.status==='lido'&&!confirm('Começar uma releitura?'))return;
  setStatus(b,['lido','relendo'].includes(b.status)?'relendo':'lendo');
  S.timer={bookId:b.id,from:b.currentPage||0,acc:0,since:Date.now()};commit('Cronômetro iniciado.')};
ACT.timerPause=()=>{S.timer.acc=elapsed();S.timer.since=null;commit()};
ACT.timerResume=()=>{S.timer.since=Date.now();commit()};
ACT.timerCancel=()=>{if(confirm('Descartar o tempo sem salvar?')){S.timer=null;commit()}};
ACT.timerStop=()=>{const t=S.timer,m=Math.max(1,Math.round(elapsed()/6e4));t.acc=elapsed();t.since=null;save();render();sessionForm(book(t.bookId),null,{from:t.from,minutes:m,timer:true})};
