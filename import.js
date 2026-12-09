'use strict';
/* Importações: planilha CSV (formato Goodreads) e destaques do Kindle, sempre com prévia */

/* ---------- comparação de títulos e autores ---------- */
const cleanTitle=t=>norm(String(t||'').replace(/\s*\((portuguese|edi[cç][aã]o)[^)]*\)/gi,''));
const baseTitle=t=>cleanTitle(t).replace(/\s*\([^)]*\)/g,'').split(/\s*[:–]\s*| - /)[0].trim();
const nameKey=a=>norm(a).replace(/[^a-z0-9 ]/g,' ').split(/\s+/).filter(Boolean).sort().join(' ');
/* candidatos para um livro do Kindle: exato primeiro, depois parecido */
function matchBook(title,author){
  const rank=b=>(b.format==='Kindle/e-book'?2:0)+(b.status!=='quero'?1:0);
  const sameAuthor=b=>!author||!b.author||nameKey(b.author)===nameKey(author);
  const pick=f=>S.books.filter(b=>f(b)&&sameAuthor(b)).sort((a,b)=>rank(b)-rank(a))[0];
  const exact=pick(b=>cleanTitle(b.title)===cleanTitle(title));
  if(exact)return {book:exact,exact:true};
  const near=pick(b=>baseTitle(b.title)===baseTitle(title));
  return {book:near||null,exact:false};
}
const bookOptions=sel=>opt('',sel,'Não vincular agora')+[...S.books].sort((a,b)=>a.title.localeCompare(b.title,'pt')).map(b=>opt(b.id,sel,`${b.title} · ${b.author}`)).join('');

/* ---------- Kindle ---------- */
let pending=null;
async function importKindle(file){
  const src=(await file.text()).replace(/^\uFEFF/,'');
  const all=/^\s*</.test(src)?parseKindleHTML(src):parseClippings(src);
  if(!all.length)return toast('Nenhum destaque reconhecido neste arquivo.');
  const seen=new Set(S.notes.map(n=>n.importKey).filter(Boolean)), groups=new Map();
  for(const c of all){
    /* mesma chave da versão anterior: o que já foi importado não duplica */
    c.importKey=norm(c.bookTitle)+'|'+norm(c.text)+'|'+c.location;
    if(!groups.has(c.bookTitle))groups.set(c.bookTitle,{title:c.bookTitle,author:c.author,items:[],repeated:0});
    const g=groups.get(c.bookTitle);
    if(seen.has(c.importKey))g.repeated++;else{seen.add(c.importKey);g.items.push(c)}
  }
  pending=[...groups.values()];
  const total=pending.reduce((a,g)=>a+g.items.length,0);
  modal(`<h2>Prévia do Kindle</h2><form data-form="kindle">${pending.map((g,i)=>{const m=matchBook(g.title,g.author);
    return `<div class="card"><b>${esc(g.title)}</b><div class="muted">${esc(g.author)}</div><div>${g.items.filter(x=>x.type==='trecho').length} destaque(s), ${g.items.filter(x=>x.type==='nota').length} nota(s) · ${g.repeated} já importado(s)</div>
    <label>Vincular a este livro da biblioteca<select name="g${i}">${bookOptions(m.book?.id||'')}</select></label>${m.book&&!m.exact?'<p class="muted">Título parecido, não idêntico: confira.</p>':''}
    ${g.items[0]?`<p class="muted">Ex.: “${esc(g.items[0].text.slice(0,120))}”</p>`:''}</div>`}).join('')}
    <div class="row">${total?`<button class="primary">Importar ${total} registro(s)</button>`:'<span>Nada novo para importar.</span>'}</div></form>`);
}
SUBMIT.kindle=(f,d)=>{
  let added=0;
  pending.forEach((g,i)=>{for(const c of g.items){added++;
    S.notes.push({id:uid(),bookId:d['g'+i]||'',bookTitle:c.bookTitle,type:c.type,text:c.text,comment:'',chapter:c.chapter,location:c.location,date:c.date,tags:[],fav:false,spoiler:false,source:'Kindle',importKey:c.importKey})}});
  pending=null;closeModal();commit(`${added} registro(s) adicionados ao Diário.`);
};
/* destaques importados antes de o livro existir na biblioteca */
const loose=()=>[...new Set(S.notes.filter(n=>!book(n.bookId)&&n.bookTitle).map(n=>n.bookTitle))];
ACT.relink=()=>{pending=loose();modal(`<h2>Vincular destaques</h2><form data-form="relink">${pending.map((t,i)=>{const n=S.notes.find(x=>!book(x.bookId)&&x.bookTitle===t),m=matchBook(t,'');
  return `<label>${esc(t)} (${S.notes.filter(x=>!book(x.bookId)&&x.bookTitle===t).length})<select name="g${i}">${bookOptions(m.book?.id||'')}</select></label>`}).join('')}<div class="row"><button class="primary">Vincular</button></div></form>`)};
SUBMIT.relink=(f,d)=>{let n=0;pending.forEach((t,i)=>{const id=d['g'+i];if(id)S.notes.forEach(x=>{if(!book(x.bookId)&&x.bookTitle===t){x.bookId=id;n++}})});closeModal();commit(`${n} registro(s) vinculados.`)};

/* ---------- planilha CSV ---------- */
function parseCSV(text){
  text=text.replace(/^\uFEFF/,'');
  const first=text.split(/\r?\n/)[0], sep=(first.split(';').length>first.split(',').length)?';':',';
  const rows=[];let row=[],v='',q=false;
  for(let i=0;i<text.length;i++){const c=text[i];
    if(q){if(c!=='"')v+=c;else if(text[i+1]==='"'){v+='"';i++}else q=false}
    else if(c==='"'&&v==='')q=true;
    else if(c==='"'&&v==='=')v='',q=true; /* formato ="123" do Excel */
    else if(c===sep){row.push(v);v=''}
    else if(c==='\n'){row.push(v);rows.push(row);row=[];v=''}
    else if(c!=='\r')v+=c;
  }
  if(q)throw new Error('aspas');
  if(v!==''||row.length){row.push(v);rows.push(row)}
  return rows.filter(r=>r.some(x=>x.trim()));
}
const COLUMNS={title:['title','titulo'],author:['author','autor'],publisher:['publisher','editora'],pages:['number of pages','paginas','numero de paginas'],rating:['my rating','nota','minha nota'],isbn13:['isbn13'],isbn:['isbn'],status:['exclusive shelf','status'],end:['date read','termino','data de termino'],start:['date started','inicio','data de inicio'],added:['date added'],shelves:['bookshelves','estantes'],review:['my review','resenha','comentario'],spoiler:['spoiler'],private:['private notes'],binding:['binding','formato'],language:['idioma','language'],genres:['genero','generos'],grId:['book id'],count:['read count']};
const SHELF_STATUS={'read':'lido','lido':'lido','lidos':'lido','to-read':'quero','quero ler':'quero','currently-reading':'lendo','lendo':'lendo','did-not-finish':'abandonado','dnf':'abandonado','abandonado':'abandonado','abandonados':'abandonado','pausado':'pausado','pausados':'pausado','relendo':'relendo'};
const toDate=s=>{let m=String(s||'').trim().match(/^(\d{4})[\/-](\d{1,2})[\/-](\d{1,2})$/),y,mo,d;
  if(m)[,y,mo,d]=m;else{m=String(s||'').trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);if(!m)return '';[,d,mo,y]=m}
  const iso=`${y}-${mo.padStart(2,'0')}-${d.padStart(2,'0')}`,t=new Date(iso+'T00:00:00Z');return !isNaN(t)&&t.toISOString().slice(0,10)===iso&&iso<=today()?iso:''};
const formatOf=(binding,code)=>{const b=norm(binding);if(/kindle|e-?book|digital/.test(b)||/^B0[A-Z0-9]{8}$/i.test(code))return 'Kindle/e-book';if(/fisico|paperback|hardcover|capa|brochura/.test(b))return 'Livro físico';return 'Não informado'};
function readRows(text){
  const rows=parseCSV(text), head=(rows.shift()||[]).map(norm);
  const col={};for(const [k,names] of Object.entries(COLUMNS))col[k]=head.findIndex(h=>names.includes(h));
  if(col.title<0)throw new Error('sem título');
  return rows.map(r=>{const g=k=>col[k]<0?'':String(r[col[k]]??'').trim();
    const isbn=g('isbn13')||g('isbn'), pages=parseInt(g('pages'),10), rating=Math.round(Number(g('rating').replace(',','.'))*2)/2;
    const status=SHELF_STATUS[norm(g('status'))]||'quero';
    return {title:g('title'),author:g('author').replace(/\s+/g,' '),publisher:g('publisher'),pages:pages>0?pages:null,rating:rating>0&&rating<=5?rating:null,isbn,status,
      format:formatOf(g('binding'),g('isbn')||isbn),language:g('language'),end:['lido','abandonado'].includes(status)?toDate(g('end')):'',start:toDate(g('start')),added:toDate(g('added')),
      shelves:list(g('shelves')),genres:list(g('genres')),comment:[g('review').replace(/<br\s*\/?>/gi,'\n'),g('private')].filter(Boolean).join('\n\n'),spoiler:norm(g('spoiler'))==='true',grId:g('grId'),count:parseInt(g('count'),10)||0};
  }).filter(r=>r.title);
}
/* mesma edição: id da planilha, ISBN, ou título+autor quando falta identificador */
function alreadyHave(r,pool){
  const same=b=>cleanTitle(b.title)===cleanTitle(r.title)&&nameKey(b.author)===nameKey(r.author);
  return pool.some(b=>(r.grId&&b.grId===r.grId)||(r.isbn&&b.isbn===r.isbn)||(same(b)&&(!r.isbn||!b.isbn)));
}
let sheet=null;
const SHELF_GENRE={contos:'Contos',poesias:'Poesia','fantasia-romantasia':'Fantasia'};
const monthShelf=s=>/^(janeiro|fevereiro|fev|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)(-de)?(-\d{4})?$/.test(norm(s));
ACT.csv=()=>modal(`<h2>Importar planilha</h2><p class="muted">Arquivo CSV no formato do Goodreads, ou com colunas como Título, Autor, Editora, Páginas, Status, Nota, Término. Só o título é obrigatório. Nada é salvo antes da sua confirmação.</p><input type="file" accept=".csv,text/csv" data-csv aria-label="Arquivo CSV">`);
async function readSheet(file){
  let rows;try{rows=readRows(await file.text())}catch(e){return toast('Não reconheci a planilha. Confira se é CSV e tem a coluna Título.')}
  if(!rows.length)return toast('A planilha não tem livros.');
  const fresh_=[],dups=[];
  for(const r of rows)(alreadyHave(r,S.books)||alreadyHave(r,fresh_)?dups:fresh_).push(r);
  sheet={rows:fresh_,dups};
  const by=Object.entries(STATUS).map(([k,v])=>[v,fresh_.filter(r=>r.status===k).length]).filter(x=>x[1]);
  const shelves=count(fresh_.flatMap(r=>r.shelves)).filter(([s])=>!monthShelf(s)&&norm(s)!=='favoritos');
  sheet.shelves=shelves.map(x=>x[0]);
  modal(`<h2>Prévia da planilha</h2><div class="card"><b>${fresh_.length}</b> livro(s) novos de ${rows.length} linha(s).<div class="muted">${by.map(([k,n])=>`${k}: ${n}`).join(' · ')}</div>
  <div class="muted">${fresh_.filter(r=>r.rating).length} com nota · ${fresh_.filter(r=>r.comment).length} com resenha · ${fresh_.filter(r=>r.format==='Não informado').length} sem formato informado</div></div>
  ${dups.length?`<details><summary>${dups.length} repetido(s) serão ignorados</summary>${dups.map(r=>`<div class="muted">${esc(r.title)} · ${esc(r.author)}</div>`).join('')}</details>`:''}
  <form data-form="sheet">${shelves.length?`<details><summary>Transformar estantes em gênero (opcional)</summary><p class="muted">Ajuda as estatísticas e recomendações. As estantes ficam guardadas de qualquer forma.</p>${shelves.map(([s,n],i)=>`<label>${esc(s)} (${n})<select name="s${i}">${opt('',SHELF_GENRE[norm(s)]||'','Sem gênero')}${Object.keys(GENRES).map(g=>opt(g,SHELF_GENRE[norm(s)]||'')).join('')}</select></label>`).join('')}</details>`:''}
  <div class="row">${fresh_.length?`<button class="primary">Importar ${fresh_.length} livro(s)</button>`:'<span>Nada novo para importar.</span>'}<button type="button" data-act="export">Fazer backup antes</button></div></form>`);
}
SUBMIT.sheet=(f,d)=>{
  const map=Object.fromEntries(sheet.shelves.map((s,i)=>[s,d['s'+i]]));
  const ids=[], works=new Map(S.books.map(b=>[cleanTitle(b.title)+'|'+nameKey(b.author),b.workId]));
  for(const r of sheet.rows){
    const key=cleanTitle(r.title)+'|'+nameKey(r.author);
    const b=newBook({title:r.title,author:r.author,publisher:r.publisher,pages:r.pages,rating:r.rating,isbn:r.isbn,status:r.status,format:r.format,language:r.language,start:r.start,end:r.end,comment:r.comment,spoiler:r.spoiler,tags:r.shelves,grId:r.grId,
      genres:[...new Set([...r.genres,...r.shelves.map(s=>map[s]).filter(Boolean)])],created:r.added?r.added+'T12:00:00.000Z':new Date().toISOString()});
    if(works.has(key))b.workId=works.get(key);else works.set(key,b.workId);
    if(r.status==='lido'){b.currentPage=b.basePage=r.pages||0;b.reads=[{cycle:0,start:r.start,end:r.end,pages:r.pages||0}]}
    S.books.push(b);ids.push(b.id);
  }
  S.lastImport={ids,at:new Date().toISOString()};sheet=null;closeModal();
  Object.assign(F,{q:'',status:'',genre:'',format:'',tag:''});
  save().then(()=>{go('#biblioteca');toast(`${ids.length} livro(s) importados.`)});
};
/* remove só o que não foi usado nem alterado desde a importação */
ACT.undoImport=()=>{
  const ids=new Set(S.lastImport.ids);
  const removable=S.books.filter(b=>ids.has(b.id)&&!b.updated&&!S.sessions.some(s=>s.bookId===b.id)&&!S.notes.some(n=>n.bookId===b.id)&&S.timer?.bookId!==b.id);
  if(!confirm(`Remover ${removable.length} livro(s) da última importação? Os que você já editou ou usou serão mantidos.`))return;
  const gone=new Set(removable.map(b=>b.id));S.books=S.books.filter(b=>!gone.has(b.id));S.lastImport=null;commit('Importação desfeita.');
};

/* ---------- capa de um livro pelo ISBN ---------- */
ACT.findCover=async el=>{const b=book(el.dataset.id);el.disabled=true;
  try{const d=(await search({q:/^[\d-]{9,}[\dXx]$/.test(b.isbn)?'isbn:'+b.isbn.replace(/-/g,''):`${b.title} ${b.author}`,limit:1}))[0];
    if(!d?.cover_i)return toast('Capa não encontrada no catálogo.');
    sheet={coverFor:b.id,url:coverURL(d.cover_i)};
    modal(`<h2>É esta capa?</h2><div style="max-width:200px;margin:auto">${cover({title:d.title,cover:sheet.url})}</div><p class="muted">${esc(d.title)} · ${esc(d.author_name?.[0]||'')}</p><div class="row"><button class="primary" data-act="useCover">Usar esta capa</button></div>`);
  }catch(e){toast('Não consegui acessar o catálogo.')}finally{el.disabled=false}};
ACT.useCover=()=>{const b=book(sheet.coverFor);b.cover=sheet.url;b.updated=true;closeModal();commit('Capa adicionada.')};

/* ---------- buscar capas que faltam (em lote, um livro por vez) ---------- */
let coverSearchRunning=false, coverSearchCancel=false;
/* Só devolve uma capa real do catálogo (cover_i); nunca inventa URL e nunca
   sobrescreve uma capa que já existe. Primeiro pelo ISBN, depois por título + autor. */
async function findCoverFor(b){
  const firstWithCover=docs=>(docs||[]).find(d=>d?.cover_i);
  if(b.isbn&&/^[\d-]{9,}[\dXx]$/.test(b.isbn)){
    try{const d=firstWithCover(await search({q:'isbn:'+b.isbn.replace(/-/g,''),limit:3}));if(d)return coverURL(d.cover_i)}catch(e){/* tenta por título + autor */}
  }
  try{const d=firstWithCover(await search({q:`${b.title} ${b.author||''}`,limit:3}));if(d)return coverURL(d.cover_i)}catch(e){/* sem capa no catálogo */}
  return '';
}
ACT.cancelCovers=()=>{coverSearchCancel=true;toast('Parando a busca…')};
ACT.findCovers=async()=>{
  if(coverSearchRunning)return toast('Já estou buscando capas…');
  const missing=S.books.filter(b=>!safeCover(b.cover));
  if(!missing.length)return toast('Todos os livros já têm capa.');
  if(!confirm(`Buscar capas para ${missing.length} livro(s) sem capa? A busca usa o catálogo e pode demorar um pouco.`))return;
  coverSearchRunning=true;coverSearchCancel=false;
  let found=0, notFound=0;
  modal(`<h2>Buscando capas</h2><p class="muted">Procurando no catálogo, um livro por vez. Não feche o app.</p><p id="coverProgress">0 de ${missing.length}</p><div class="row"><button data-act="cancelCovers">Parar</button></div>`);
  try{
    for(let i=0;i<missing.length;i++){
      if(coverSearchCancel||!$('#modal').open)break;
      const b=missing[i], p=$('#coverProgress');
      if(p)p.textContent=`${i+1} de ${missing.length} · ${b.title}`;
      const url=await findCoverFor(b);
      if(url){b.cover=url;b.updated=true;found++}else notFound++;
      await new Promise(r=>setTimeout(r,150));
    }
  }finally{
    coverSearchRunning=false;
    const stopped=coverSearchCancel||!$('#modal').open;
    if($('#modal').open)closeModal();
    await save();
    render();
    toast(`${stopped?'Busca interrompida: ':''}${found} capas encontradas, ${notFound} sem capa no catálogo.`);
  }
};

document.addEventListener('change',e=>{const t=e.target;if(t.hasAttribute('data-csv')&&t.files[0])readSheet(t.files[0])});
