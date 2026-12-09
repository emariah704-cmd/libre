'use strict';
/* Diário, estatísticas, perfil, catálogo, recomendações, backup, inicialização */
const NOTE_TYPES={trecho:'Trecho do livro',nota:'Anotação pessoal',frase:'Frase favorita'};
const D={q:'',book:'',type:'',tag:'',fav:'',order:'data'};
const noteBook=n=>book(n.bookId)?.title||n.bookTitle||'Sem livro';
function diaryList(){
  const q=norm(D.q);
  const notes=S.notes.filter(n=>D.type!=='sessao'&&(!D.book||noteBook(n)===D.book)&&(!D.type||n.type===D.type)&&(!D.tag||n.tags.includes(D.tag))&&(!D.fav||n.fav)&&norm([n.text,n.comment,n.chapter,n.tags.join(' '),noteBook(n)].join(' ')).includes(q));
  const sess=(!D.type||D.type==='sessao')&&!D.tag&&!D.fav?S.sessions.filter(s=>(!D.book||book(s.bookId)?.title===D.book)&&norm(s.notes+' '+book(s.bookId)?.title).includes(q)):[];
  const all=[...notes.map(n=>({k:n.date,b:noteBook(n),c:n.chapter||'',h:noteCard(n)})),...sess.map(s=>({k:s.date,b:book(s.bookId)?.title||'',c:'',h:sessionCard(s)}))];
  all.sort((a,b)=>D.order==='data'?b.k.localeCompare(a.k):(a.b.localeCompare(b.b,'pt')||a.c.localeCompare(b.c,'pt',{numeric:true})));
  return all.map(x=>x.h).join('')||'<p class="muted">Nada por aqui ainda.</p>';
}
const noteCard=n=>`<div class="card ${n.type==='nota'?'nota':'trecho'}"><div class="muted">${n.type==='nota'?'✎':'❝'} ${NOTE_TYPES[n.type]} · ${esc(noteBook(n))}${n.chapter?' · '+esc(n.chapter):''}${n.location?' · '+esc(n.location):''} · ${fmtDate(n.date)}${n.source?' · '+esc(n.source):''}</div>
  ${spoilerBox(n.text,n.spoiler)}${n.comment?`<div class="muted pre">Meu comentário: ${esc(n.comment)}</div>`:''}<div class="chips">${n.tags.map(t=>`<span class="chip">#${esc(t)}</span>`).join('')}</div>
  <button class="link" data-act="fav" data-id="${n.id}" aria-pressed="${n.fav}">${n.fav?'♥ Favorito':'♡ Favoritar'}</button> <button class="link" data-act="note" data-id="${n.id}">Editar</button> <button class="link" data-act="delNote" data-id="${n.id}">Excluir</button></div>`;
VIEWS.diario=()=>{
  const books=[...new Set([...S.notes.map(noteBook),...S.sessions.map(s=>book(s.bookId)?.title).filter(Boolean)])].sort();
  const tags=[...new Set(S.notes.flatMap(n=>n.tags))].sort();
  return `<h1>Diário literário</h1><div class="row"><button class="primary" data-act="note">Novo registro</button><label class="btn">Importar do Kindle<input type="file" accept=".txt,.html,.htm,text/plain,text/html" data-kindle hidden></label>${loose().length?'<button data-act="relink">Vincular destaques soltos</button>':''}</div>
  <p class="muted">Não há sincronização automática. Importe o <b>My Clippings.txt</b> (copiado do aparelho Kindle) ou o <b>HTML de anotações</b> exportado pelo app Kindle. Nenhuma senha é pedida.</p>
  <input type="search" data-diary="q" value="${esc(D.q)}" placeholder="Pesquisar palavras ou frases" aria-label="Pesquisar no diário">
  <div class="two"><select data-diary="book" aria-label="Livro">${opt('',D.book,'Todos os livros')}${books.map(b=>opt(b,D.book)).join('')}</select>
  <select data-diary="type" aria-label="Tipo">${opt('',D.type,'Todos os tipos')}${Object.entries(NOTE_TYPES).map(([k,v])=>opt(k,D.type,v)).join('')}${opt('sessao',D.type,'Sessões de leitura')}</select>
  <select data-diary="tag" aria-label="Etiqueta">${opt('',D.tag,'Todas as etiquetas')}${tags.map(t=>opt(t,D.tag)).join('')}</select>
  <select data-diary="fav" aria-label="Favoritos">${opt('',D.fav,'Tudo')}${opt('1',D.fav,'Só favoritos')}</select>
  <select data-diary="order" aria-label="Organizar">${opt('data',D.order,'Por data')}${opt('livro',D.order,'Por livro e capítulo')}</select></div>
  <div id="diary">${diaryList()}</div>`;
};
ACT.note=el=>{const n=S.notes.find(x=>x.id===el.dataset.id)||{type:'trecho',text:'',comment:'',chapter:'',tags:[],date:today(),bookId:el.dataset.book||'',spoiler:false,fav:false};
  modal(`<h2>${n.id?'Editar':'Novo'} registro</h2><form data-form="note" data-id="${n.id||''}">
  <label>Tipo<select name="type">${Object.entries(NOTE_TYPES).map(([k,v])=>opt(k,n.type,v)).join('')}</select></label>
  <label>Livro<select name="bookId">${opt('',n.bookId,n.bookTitle?n.bookTitle+' (fora da biblioteca)':'Sem livro')}${S.books.map(b=>opt(b.id,n.bookId,b.title+' · '+b.format)).join('')}</select></label>
  <label>Texto *<textarea name="text" required>${esc(n.text)}</textarea></label><label>Meu comentário<textarea name="comment">${esc(n.comment)}</textarea></label>
  <div class="two"><label>Capítulo<input name="chapter" value="${esc(n.chapter)}"></label><label>Data<input type="date" name="date" value="${n.date}"></label></div>
  <label>Etiquetas (vírgulas separam)<input name="tags" value="${esc(n.tags.join(', '))}"></label>
  <label class="check"><input type="checkbox" name="spoiler" ${n.spoiler?'checked':''}> Spoiler</label><label class="check"><input type="checkbox" name="fav" ${n.fav?'checked':''}> Favorito</label>
  <div class="row"><button class="primary">Salvar</button></div></form>`)};
SUBMIT.note=(f,d)=>{if(!d.text.trim())return toast('Escreva o texto.');const old=S.notes.find(x=>x.id===f.dataset.id);
  const n={...old,id:old?.id||uid(),type:d.type,bookId:d.bookId,text:d.text.trim(),comment:d.comment.trim(),chapter:d.chapter.trim(),date:d.date,tags:list(d.tags),spoiler:!!d.spoiler,fav:!!d.fav};
  old?Object.assign(old,n):S.notes.push(n);closeModal();commit('Registro salvo.')};
ACT.fav=el=>{const n=S.notes.find(x=>x.id===el.dataset.id);n.fav=!n.fav;commit()};
ACT.delNote=el=>{if(confirm('Excluir este registro?')){S.notes=S.notes.filter(x=>x.id!==el.dataset.id);commit('Registro excluído.')}};

/* ---------- importação Kindle ---------- */
const MONTHS=['janeiro','fevereiro','marco','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'];
function clipDate(meta){
  const m=norm(meta.split('|').pop()), p=m.match(/(\d{1,2}) de (\w+) de (\d{4})/);
  if(p&&MONTHS.includes(p[2]))return `${p[3]}-${String(MONTHS.indexOf(p[2])+1).padStart(2,'0')}-${p[1].padStart(2,'0')}`;
  const t=new Date(m.replace(/^.*?(added on)\s*\w+,\s*/,''));
  return isNaN(t)?'':new Date(t-t.getTimezoneOffset()*6e4).toISOString().slice(0,10);
}
function parseClippings(txt){
  return txt.replace(/﻿/g,'').split(/^=+\s*$/m).map(block=>{
    const l=block.trim().split(/\r?\n/); if(l.length<3)return null;
    const meta=l[1], text=l.slice(2).join('\n').trim();
    if(!text||!/^\s*-/.test(meta)||/bookmark|marcador/i.test(meta.split('|')[0]))return null;
    const t=l[0].trim().match(/^(.*)\s\(([^()]*)\)$/);
    return {bookTitle:t?t[1]:l[0].trim(),author:t?t[2]:'',type:/your note|sua nota/i.test(meta)?'nota':'trecho',text,location:meta.split('|')[0].replace(/^\s*-\s*/,'').trim(),chapter:'',date:clipDate(meta)};
  }).filter(Boolean);
}
function parseKindleHTML(src){
  const doc=new DOMParser().parseFromString(src,'text/html');
  const title=doc.querySelector('.bookTitle')?.textContent.trim(), author=(doc.querySelector('.authors')?.textContent.trim()||'').replace(/^([^,;]+),\s*([^,;]+)$/,'$2 $1');
  if(!title)return [];
  let chapter='',heading='';const out=[];
  doc.querySelectorAll('.sectionHeading,.noteHeading,.noteText').forEach(e=>{const t=e.textContent.trim();
    if(e.classList.contains('sectionHeading'))chapter=t;else if(e.classList.contains('noteHeading'))heading=t;
    else if(t)out.push({bookTitle:title,author,type:/^(note|nota)/i.test(heading)?'nota':'trecho',text:t,location:heading.split(' - ').pop().trim(),chapter,date:''})});
  return out;
}
/* ---------- estatísticas ---------- */
let YEAR='';
const count=a=>Object.entries(a.reduce((m,x)=>(x&&(m[x]=(m[x]||0)+1),m),{})).sort((a,b)=>b[1]-a[1]);
const bars=(rows,fmt=v=>v)=>{const max=Math.max(1,...rows.map(r=>r[1]));return rows.length?rows.map(([k,v])=>`<div><div class="row" style="justify-content:space-between;margin:6px 0 0"><span>${esc(k)}</span><span class="muted">${fmt(v)}</span></div><div class="bar"><i style="width:${v/max*100}%"></i></div></div>`).join(''):'<p class="muted">Sem dados.</p>'};
VIEWS.estatisticas=()=>{
  const reads=S.books.flatMap(b=>b.reads.map(r=>({...r,b})));
  const years=[...new Set([...reads.map(r=>r.end?.slice(0,4)),...S.sessions.map(s=>s.date.slice(0,4))].filter(Boolean))].sort().reverse();
  const inY=d=>!YEAR||d?.startsWith(YEAR);
  const rs=reads.filter(r=>inY(r.end)), ss=S.sessions.filter(s=>inY(s.date));
  const books=[...new Set(rs.map(r=>r.b))];
  const rated=(YEAR?books:S.books).filter(b=>b.rating);
  const abandoned=S.books.filter(b=>b.status==='abandonado'&&(!YEAR||inY(b.end||b.start)));
  const periods=YEAR?['01','02','03','04','05','06','07','08','09','10','11','12'].map(m=>[MONTHS[m-1].replace('marco','março'),`${YEAR}-${m}`]):years.slice().reverse().map(y=>[y,y]);
  const card=(v,l)=>`<div class="card"><b>${v}</b>${l}</div>`;
  return `<h1>Estatísticas</h1><select data-year aria-label="Ano">${opt('',YEAR,'Todo o período')}${years.map(y=>opt(y,YEAR)).join('')}</select>
  <div class="stats" style="margin-top:12px">${card(rs.length,'leituras concluídas')}${card(rs.reduce((a,r)=>a+(r.pages||0),0).toLocaleString('pt-BR'),'páginas de livros concluídos')}${card(ss.reduce((a,s)=>a+(s.to-s.from),0).toLocaleString('pt-BR'),'páginas em sessões')}${card(mins(ss.reduce((a,s)=>a+(s.minutes||0),0))||'0 min','de leitura registrada')}${card(f1(avg(rated.map(b=>b.rating))),'média das notas')}${card(abandoned.length,'abandonados')}</div>
  <h2>Leituras ${YEAR?'por mês':'por ano'}</h2>${bars(periods.map(([l,p])=>[l,reads.filter(r=>r.end?.startsWith(p)).length]))}
  <h2>Páginas em sessões ${YEAR?'por mês':'por ano'}</h2>${bars(periods.map(([l,p])=>[l,S.sessions.filter(s=>s.date.startsWith(p)).reduce((a,s)=>a+s.to-s.from,0)]))}
  <h2>Livros por gênero</h2>${bars(count(books.flatMap(b=>b.genres)))}
  <h2>Autores mais lidos</h2>${bars(count(rs.map(r=>r.b.author)).slice(0,8))}
  <h2>Mais bem avaliados</h2>${bars(rated.slice().sort((a,b)=>b.rating-a.rating).slice(0,8).map(b=>[b.title,b.rating]),v=>'★ '+f1(v))}
  <h2>Abandonados</h2>${abandoned.map(b=>`<div><a href="#livro/${b.id}">${esc(b.title)}</a>${b.abandonReason?` <span class="muted">— ${esc(b.abandonReason)}</span>`:''}</div>`).join('')||'<p class="muted">Nenhum.</p>'}
  <h2>Histórico de sessões</h2>${ss.slice().sort((a,b)=>b.date.localeCompare(a.date)).slice(0,100).map(sessionCard).join('')||'<p class="muted">Nenhuma sessão.</p>'}`;
};

/* ---------- perfil literário ---------- */
const MIN=3;
function affinity(){
  const g={},a={};const add=(m,k,v)=>{(m[k]=m[k]||[]).push(v)};
  for(const b of S.books){
    let v=null;
    const cats=Object.values(b.cats), signals=[];
    if(b.rating)signals.push(b.rating-3);
    if(cats.length)signals.push((avg(cats)-3)*.6);
    if(b.pros.length||b.cons.length)signals.push((b.pros.length-b.cons.length)/(b.pros.length+b.cons.length));
    if(signals.length)v=avg(signals);
    if(b.status==='abandonado'){ if(b.weighAbandon)v=(v??0)-1.5; }
    if(v==null)continue;
    b.genres.forEach(x=>add(g,x,v));if(b.author)add(a,norm(b.author),v);
  }
  return {g,a};
}
VIEWS.perfil=()=>{
  const rated=S.books.filter(b=>b.rating), P=S.prefs;
  const top=k=>count(S.books.flatMap(b=>b[k])).filter(([x,n])=>n>=2&&!P.hidden.includes(x)).slice(0,6);
  const traits=(k)=>top(k).map(([x,n])=>`<span class="chip">${esc(x)} (${n}) <button class="link" data-act="hideTrait" data-v="${esc(x)}" aria-label="Não me representa: ${esc(x)}">✕</button></span>`).join('')||'<span class="muted">Ainda sem dados suficientes (a característica precisa aparecer em 2 livros).</span>';
  const group=(keys)=>Object.entries(rated.reduce((m,b)=>{keys(b).forEach(k=>k&&(m[k]=m[k]||[]).push(b.rating));return m},{})).filter(([,v])=>v.length>=2).map(([k,v])=>[k,avg(v),v.length]).sort((a,b)=>b[1]-a[1]).slice(0,6);
  const cats=CATS.map(c=>[c,avg(S.books.map(b=>b.cats[c]).filter(Boolean))]).filter(x=>x[1]);
  const byYear=Object.entries(rated.reduce((m,b)=>{const y=b.end?.slice(0,4);if(y)(m[y]=m[y]||[]).push(b);return m},{})).sort();
  const enough=rated.length>=MIN, need=`<p class="muted">Avalie pelo menos ${MIN} livros para ver isto (você tem ${rated.length}).</p>`;
  return `<h1>Meu perfil literário</h1>
  <h2>Características que você valoriza</h2><div class="chips">${traits('pros')}</div>
  <h2>Costumam desagradar</h2><div class="chips">${traits('cons')}</div>
  <h2>Gêneros favoritos</h2>${enough?bars(group(b=>b.genres).map(x=>[x[0],x[1]]),v=>'média ★ '+f1(v)):need}
  <h2>Autores mais bem avaliados</h2>${enough?bars(group(b=>[b.author]).map(x=>[x[0],x[1]]),v=>'média ★ '+f1(v)):need}
  <h2>Preferências narrativas</h2>${enough&&cats.length?'<p class="muted">Média das notas que você deu em cada categoria.</p>'+bars(cats,f1):need}
  <h2>Evolução do gosto</h2>${byYear.length>=2?byYear.map(([y,l])=>`<div class="card"><b>${y}</b> · média ★ ${f1(avg(l.map(b=>b.rating)))} · ${l.length} avaliado(s)<div class="muted">Gêneros: ${esc(count(l.flatMap(b=>b.genres)).slice(0,3).map(x=>x[0]).join(', ')||'—')}</div></div>`).join(''):'<p class="muted">Precisa de leituras avaliadas em pelo menos dois anos.</p>'}
  <h2>Minhas preferências declaradas</h2><form data-form="prefs" class="card">
  <label>Gêneros de que gosto</label>${traitChips('genres',Object.keys(GENRES),[],P.genres)}
  <label>Gêneros a evitar nas recomendações</label>${traitChips('avoid',Object.keys(GENRES),[],P.avoid)}
  <label>O que amo em um livro<input name="liked" value="${esc(P.liked.join(', '))}"></label><label>O que me desagrada<input name="disliked" value="${esc(P.disliked.join(', '))}"></label>
  <p class="muted">Os gêneros influenciam as recomendações. Os textos livres ficam como registro: o catálogo não informa essas qualidades.</p>
  <div class="row"><button class="primary">Salvar preferências</button>${P.hidden.length?'<button type="button" data-act="unhide">Restaurar características ocultas</button>':''}</div></form>
  <h2>Meus dados</h2><div class="row"><button data-act="export">Exportar backup</button><button data-act="importBackup">Restaurar backup</button><button class="danger" data-act="wipe">Apagar tudo</button></div>
  <p class="muted">Sem conta e sem servidor: tudo fica neste aparelho. Proteja-o com o bloqueio de tela. O arquivo de backup não é criptografado, guarde-o em local seguro.</p>`;
};
SUBMIT.prefs=(f,d)=>{const avoid=pressed(f,'avoid');Object.assign(S.prefs,{genres:pressed(f,'genres').filter(g=>!avoid.includes(g)),avoid,liked:list(d.liked),disliked:list(d.disliked)});commit('Preferências salvas.')};
ACT.hideTrait=el=>{S.prefs.hidden.push(el.dataset.v);commit()};
ACT.unhide=()=>{S.prefs.hidden=[];commit()};
ACT.wipe=async()=>{if(confirm('Apagar TODOS os dados deste aparelho?')&&confirm('Tem certeza? Sem um backup não há como recuperar.')){S=fresh();await caches?.delete('libre-capas').catch(()=>{});commit('Dados apagados.')}};

/* ---------- catálogo Open Library ---------- */
const FIELDS='key,title,author_name,cover_i,first_publish_year,subject,language,ratings_average,ratings_count,number_of_pages_median,editions,editions.key,editions.title,editions.language,editions.cover_i';
const apiCache=new Map();
async function api(path){
  if(apiCache.has(path))return apiCache.get(path);
  const r=await fetch('https://openlibrary.org'+path,{signal:AbortSignal.timeout(20000)});
  if(!r.ok)throw new Error('HTTP '+r.status);
  const j=await r.json();apiCache.set(path,j);return j;
}
const search=async(params)=>(await api('/search.json?'+new URLSearchParams({fields:FIELDS,limit:20,lang:'pt',...params}))).docs||[];
const coverURL=id=>id?`https://covers.openlibrary.org/b/id/${Number(id)}-M.jpg`:'';
const netError='<p class="card warn">Não consegui acessar o catálogo agora. Verifique a internet e tente de novo, ou cadastre manualmente.</p>';
const found=new Map();
function toWork(d){const e=d.editions?.docs?.[0];const w={key:d.key,title:e?.language?.includes('por')&&e.title?e.title:d.title,author:(d.author_name||[]).slice(0,2).join(', '),cover:coverURL((e?.language?.includes('por')&&e.cover_i)||d.cover_i),year:d.first_publish_year,subjects:(d.subject||[]).slice(0,40),rating:d.ratings_average,votes:d.ratings_count||0,pages:d.number_of_pages_median,pt:d.language?.includes('por')};found.set(w.key,w);return w}
ACT.catalog=()=>modal(`<h2>Pesquisar no catálogo</h2><form data-form="catalog"><input name="q" type="search" required placeholder="Título ou autor" aria-label="Título ou autor"><div class="row"><button class="primary">Buscar</button><button type="button" data-act="manual">Cadastrar manualmente</button></div></form><div id="results"></div><p class="muted">Fonte: Open Library. Só o texto digitado é enviado.</p>`);
SUBMIT.catalog=async(f,d)=>{const box=$('#results');box.innerHTML='<p class="muted">Buscando…</p>';
  try{const l=(await search({q:d.q})).map(toWork);
    box.innerHTML=l.map(w=>`<div class="card media">${cover(w)}<div><b>${esc(w.title)}</b><div class="muted">${esc(w.author||'Autor indisponível')}${w.year?' · '+w.year:''}</div><button data-act="editions" data-key="${esc(w.key)}">Escolher</button></div></div>`).join('')||'<p class="muted">Nada encontrado. Tente outro termo ou cadastre manualmente.</p>';
  }catch(e){box.innerHTML=netError}};
const synopsisOf=async key=>{try{const j=await api(key+'.json');return String(j.description?.value||j.description||'')}catch(e){return ''}};
let editions=[];
const LANG={por:'Português',eng:'Inglês',spa:'Espanhol',fre:'Francês',ger:'Alemão',ita:'Italiano',jpn:'Japonês',rus:'Russo'};
ACT.editions=async el=>{const w=found.get(el.dataset.key);modal('<p class="muted">Carregando edições…</p>');
  try{editions=(await api(w.key+'/editions.json?limit=100')).entries||[]}catch(e){editions=[]}
  const lang=e=>e.languages?.[0]?.key.split('/').pop()||'';
  editions.sort((a,b)=>(lang(b)==='por')-(lang(a)==='por'));
  modal(`<h2>${esc(w.title)}</h2><p class="muted">Escolha sua edição (em português primeiro). Você poderá corrigir os dados.</p><div class="row"><button data-act="pick" data-key="${esc(w.key)}" data-i="-1">Não sei a edição</button></div>
  ${editions.slice(0,60).map((e,i)=>`<div class="card"><b>${esc(e.title)}</b><div class="muted">${esc(e.publishers?.[0]||'Editora indisponível')} · ${esc(e.publish_date||'data indisponível')} · ${e.number_of_pages?e.number_of_pages+' págs':'páginas indisponíveis'} · ${esc(LANG[lang(e)]||lang(e)||'idioma indisponível')}</div><button data-act="pick" data-key="${esc(w.key)}" data-i="${i}">Usar esta</button></div>`).join('')}`)};
ACT.pick=async el=>{const w=found.get(el.dataset.key),e=editions[el.dataset.i];el.disabled=true;
  const code=e?.languages?.[0]?.key.split('/').pop();
  bookForm(newBook({title:e?.title||w.title,author:w.author,publisher:e?.publishers?.[0]||'',pages:e?.number_of_pages||null,language:LANG[code]||code||'',isbn:e?.isbn_13?.[0]||e?.isbn_10?.[0]||'',cover:e?(coverURL(e.covers?.find(c=>c>0))||w.cover):w.cover,olKey:w.key,subjects:w.subjects,genres:genresFrom(w.subjects),synopsis:await synopsisOf(w.key)}),true)};
const genresFrom=subs=>{const s=subs.map(norm);return Object.entries(GENRES).filter(([,t])=>s.some(x=>x===t||x.startsWith(t+',')||x==='fiction, '+t)).map(x=>x[0])};

/* ---------- recomendações ---------- */
const SECTIONS={'Para você':'foryou','Semelhantes aos favoritos':'favs','Romances':'Romance','Suspenses':'Suspense','Dramas':'Drama','Fantasias':'Fantasia','Terror':'Terror','Literatura brasileira':'Literatura brasileira','Fora da zona de conforto':'out'};
/* Priorização pedida pela Mariah: nacionais e atuais primeiro, sem excluir internacionais e antigos.
   Atualização de 09/12 (pedido dela às 00h41): livros atuais pesam bem mais — antes o bônus máximo
   era +0,9 e perdia para português (+1), brasileiro (+0,7) e o acaso (até +0,8), por isso os antigos seguiam no topo. */
const isBR=w=>!!w.pt||genresFrom(w.subjects||[]).includes('Literatura brasileira')||specific(w.subjects||[]).some(s=>/brazil|brasil|brazilian/i.test(s));
const recencyBoost=y=>!y?0:y>=2023?1.6:y>=2021?1.2:y>=2018?.8:y>=2010?.3:0;
let REC={section:'',items:[],loading:false,error:false,token:0};
const pickRandom=a=>a[Math.floor(Math.random()*a.length)];
const likedGenres=()=>{const {g}=affinity();return [...new Set([...S.prefs.genres,...Object.entries(g).filter(([,v])=>avg(v)>0).sort((a,b)=>avg(b[1])-avg(a[1])).map(x=>x[0])])].filter(x=>GENRES[x]&&!S.prefs.avoid.includes(x))};
const favorites=()=>S.books.filter(b=>b.rating>=4).sort((a,b)=>b.rating-a.rating);
const subjectQuery=g=>`subject:"${GENRES[g]}"`;
const NOISE=/^(fiction|general|large type|accessible|protected|open library|in library|reading level|translations|literature|nyt:|series:)/i;
const specific=subs=>(subs||[]).filter(s=>!NOISE.test(s)&&!/["():]/.test(s));
async function bySubjectsOf(b,why){
  let subs=b.subjects||[];
  if(!subs.length){const d=(await search({q:`${b.title} ${b.author||''}`,limit:1}))[0];if(d)subs=d.subject||[]}
  let terms=specific(subs).slice(0,3);
  if(!terms.length)terms=(b.genres||[]).map(g=>GENRES[g]).filter(Boolean).slice(0,2);
  const out=[];
  for(const t of terms){const l=await search({q:`subject:"${t}"`,sort:'readinglog',limit:12});out.push(...l.map(d=>({...toWork(d),why:`${why} “${b.title}”: no catálogo, compartilha o assunto “${t}”.`})))}
  return out;
}
async function gather(kind){
  const fromGenre=async(g,why,n=24)=>(await search({q:subjectQuery(g),sort:'readinglog',limit:n})).map(d=>({...toWork(d),why,genre:g}));
  const {g:aff}=affinity();
  const genreWhy=g=>aff[g]&&avg(aff[g])>0?`É de ${g}, gênero que você tem avaliado bem.`:S.prefs.genres.includes(g)?`É de ${g}, que você marcou como favorito.`:`Popular em ${g} no catálogo; ainda não há dados seus que confirmem afinidade.`;
  if(GENRES[kind])return fromGenre(kind,genreWhy(kind),40);
  if(kind==='out'){
    const seen=new Set([...S.books.flatMap(b=>b.genres),...S.prefs.genres,...S.prefs.avoid]);
    const pool=Object.keys(GENRES).filter(g=>!seen.has(g)).sort(()=>Math.random()-.5).slice(0,3);
    return (await Promise.all(pool.map(g=>fromGenre(g,`Você ainda não registrou livros de ${g}: uma porta nova.`,8)))).flat();
  }
  if(kind==='favs'){const l=favorites().sort(()=>Math.random()-.5).slice(0,2);return (await Promise.all(l.map(b=>bySubjectsOf(b,'Parecido com')))).flat()}
  const genres=likedGenres().slice(0,3), out=[];
  if(!genres.length&&!favorites().length){
    const pool=['Literatura brasileira','Romance','Suspense','Fantasia','Clássico'];
    return (await Promise.all(pool.map(g=>fromGenre(g,`Sugestão inicial de ${g}. Avalie livros para personalizar.`,6)))).flat();
  }
  /* Prioriza nacionais e atuais no "Para você": busca brasileira primeiro, sem excluir os outros gêneros. */
  out.push(...await fromGenre('Literatura brasileira','Nacional e atual: literatura brasileira, priorizada nas suas recomendações.',12));
  /* Lançamentos recentes brasileiros, inclusive pouco conhecidos: ordenado por novidade, sem depender de popularidade. */
  try{const l=await search({q:subjectQuery('Literatura brasileira'),sort:'new',limit:12});out.push(...l.map(d=>({...toWork(d),why:'Lançamento recente de literatura brasileira.'})))}catch(e){/* sem ordenação por novidade no catálogo: segue com as outras fontes */}
  out.push(...(await Promise.all(genres.map(g=>fromGenre(g,genreWhy(g),16)))).flat());
  /* Livros parecidos com os que ela avaliou bem — pedido de 09/12. Antes isso só existia na sessão
     "Semelhantes aos favoritos"; agora o "Para você" também traz. Os mal avaliados não geram parecidos: viram penalidade no rank(). */
  for(const b of favorites().slice(0,2)){
    try{out.push(...(await bySubjectsOf(b,'Parecido com')).filter(x=>x.key!==b.olKey))}catch(e){/* mantém as outras fontes */}
  }
  for(const b of favorites().filter(b=>b.author).slice(0,2)){
    const l=await search({author:b.author.split(',')[0],limit:6});
    out.push(...l.map(d=>({...toWork(d),why:`Do mesmo autor de “${b.title}”, que você avaliou com ★ ${f1(b.rating)}.`,sameAuthor:true})));
  }
  return out;
}
function rank(items){
  const {g,a}=affinity(), fb=Object.values(S.feedback);
  const bad=fb.filter(f=>f.action==='combina').flatMap(f=>specific(f.subjects).slice(0,8).map(norm));
  const good=fb.filter(f=>f.action==='interesse').flatMap(f=>specific(f.subjects).slice(0,8).map(norm));
  S.books.filter(b=>b.status==='abandonado'&&b.weighAbandon).forEach(b=>bad.push(...specific(b.subjects).slice(0,8).map(norm)));
  /* Pedido de 09/12: afinidade por assunto a partir das notas — antes só o feedback manual ("Não combina")
     e os abandonados contavam. Livro com assunto igual ao de um livro avaliado com 4★ ou mais aproxima;
     assunto igual ao de um livro com 2★ ou menos afasta. Abandonado já entra em "bad" acima, por isso não se repete aqui. */
  const likedSubjects=[...new Set(S.books.filter(b=>b.rating>=4).flatMap(b=>specific(b.subjects||[]).slice(0,8).map(norm)))];
  const dislikedSubjects=[...new Set(S.books.filter(b=>b.rating&&b.rating<=2).flatMap(b=>specific(b.subjects||[]).slice(0,8).map(norm)))];
  const mine=new Set(S.books.flatMap(b=>[b.olKey,norm(b.title)]));
  const seen=new Set();
  return items.filter(w=>{if(seen.has(w.key)||S.feedback[w.key]||mine.has(w.key)||mine.has(norm(w.title)))return false;seen.add(w.key);
      return !genresFrom(w.subjects).some(x=>S.prefs.avoid.includes(x))&&!S.prefs.avoid.includes(w.genre)})
    /* Nota do catálogo proporcional aos votos: antes só contava com mais de 5 votos, então um livro pouco conhecido (ex.: 5 avaliações) zerava. Com 5 votos vale metade; com 10 ou mais, vale tudo. */
    .map(w=>{const subs=specific(w.subjects).map(norm);let s=Math.random()*.8+(w.rating||0)*.2*Math.min(1,(w.votes||0)/10)+(w.pt?1:0)+(isBR(w)?.7:0)+recencyBoost(w.year);
      genresFrom(w.subjects).forEach(x=>{if(g[x])s+=avg(g[x])*.5;if(S.prefs.genres.includes(x))s+=.5});
      const au=a[norm(w.author)];if(au)s+=avg(au);
      s+=Math.min(2,subs.filter(x=>good.includes(x)).length*.3)-Math.min(3,subs.filter(x=>bad.includes(x)).length*.4);
      /* Assuntos dos livros avaliados: até +1,5 quando o assunto é de um livro que ela gostou, até −2 quando é de um que ela não gostou. */
      s+=Math.min(1.5,subs.filter(x=>likedSubjects.includes(x)).length*.5)-Math.min(2,subs.filter(x=>dislikedSubjects.includes(x)).length*.5);
      const tag=[];if(isBR(w))tag.push('nacional');if(w.year>=2020)tag.push('atual');
      return {...w,why:tag.length&&!w.why.includes('Nacional')?`${w.why} Priorizado por ser ${tag.join(' e ')}.`:w.why,score:s}}).sort((x,y)=>y.score-x.score);
}
async function loadRecs(label,fn){
  const token=++REC.token;REC={section:label,items:[],loading:true,error:false,token};render();
  try{const items=rank(await fn());if(REC.token!==token)return;REC.items=items}catch(e){console.error(e);if(REC.token!==token)return;REC.error=true}
  REC.loading=false;if(location.hash==='#descobrir')render();
}
const recCard=w=>`<div class="card media">${cover(w)}<div><b>${esc(w.title)}</b><div class="muted">${esc(w.author||'Autor indisponível')} · ${w.year||'ano indisponível'}</div><p style="margin:6px 0">${esc(w.why)}</p>
  <a href="https://openlibrary.org${esc(w.key)}" target="_blank" rel="noopener" class="muted">Ver no catálogo</a> · <button class="link" data-act="synopsis" data-key="${esc(w.key)}">Sinopse</button>
  <div class="row">${[['interesse','Tenho interesse'],['lido','Já li'],['nao','Não me interessa'],['combina','Não combina comigo']].map(([k,l])=>`<button class="chip" data-act="feedback" data-v="${k}" data-key="${esc(w.key)}">${l}</button>`).join('')}</div></div></div>`;
VIEWS.descobrir=()=>`<h1>Descobrir</h1>
  <div class="row"><button class="primary" data-act="surprise">✦ Surpreenda-me</button></div>
  <form data-form="like" class="row" style="flex-wrap:nowrap"><input name="q" required placeholder="Livros semelhantes a…" aria-label="Título de referência"><button>Buscar</button></form>
  <div class="chips">${Object.keys(SECTIONS).map(l=>`<button class="chip" data-act="section" data-v="${l}" aria-pressed="${REC.section===l}">${l}</button>`).join('')}</div>
  ${REC.section?`<h2>${esc(REC.section)}</h2>`:'<p class="muted">Escolha uma sessão. As sugestões vêm da Open Library e são ordenadas pelo que você avaliou — do que gostou e do que não gostou —, pelas características, gêneros e respostas anteriores, e incluem livros parecidos com os que você avaliou bem, com o motivo de cada sugestão. Priorizamos livros nacionais e atuais, inclusive brasileiros contemporâneos pouco conhecidos, sem deixar de fora internacionais e clássicos. Os comentários em texto livre não são interpretados.</p>'}
  ${REC.loading?'<p class="muted">Procurando no catálogo…</p>':REC.error?netError:REC.section?REC.items.slice(0,12).map(recCard).join('')||`<p class="muted">${REC.section.startsWith('Semelhantes aos')&&!favorites().length?'Avalie algum livro com 4 estrelas ou mais para usar esta sessão.':'Sem sugestões novas aqui por enquanto.'}</p>`:''}
  ${Object.keys(S.feedback).length?`<details><summary>Minhas respostas (${Object.keys(S.feedback).length})</summary>${Object.entries(S.feedback).map(([k,f])=>`<div>${esc(f.title)} <span class="muted">· ${{interesse:'tenho interesse',lido:'já li',nao:'não me interessa',combina:'não combina'}[f.action]||''}</span> <button class="link" data-act="undoFeedback" data-key="${esc(k)}">desfazer</button></div>`).join('')}</details>`:''}`;
ACT.section=el=>loadRecs(el.dataset.v,()=>gather(SECTIONS[el.dataset.v]));
ACT.surprise=()=>loadRecs('Surpresa',async()=>{const g=pickRandom(Object.keys(GENRES).filter(x=>!S.prefs.avoid.includes(x)));
  const l=(await search({q:subjectQuery(g),sort:'readinglog',limit:30,page:1+Math.floor(Math.random()*3)})).map(d=>({...toWork(d),genre:g,why:`Sorteado em ${g}. Pura surpresa!`}));
  const r=rank(l);return r.length?[pickRandom(r)]:[]});
SUBMIT.like=(f,d)=>loadRecs(`Semelhantes a “${d.q}”`,async()=>{const doc=(await search({q:d.q,limit:1}))[0];if(!doc)return [];
  const w=toWork(doc);return (await bySubjectsOf(w,'Parecido com')).filter(x=>x.key!==w.key)});
ACT.similar=el=>{const b=book(el.dataset.id);location.hash='#descobrir';loadRecs(`Semelhantes a “${b.title}”`,async()=>(await bySubjectsOf(b,'Parecido com')).filter(x=>x.key!==b.olKey))};
ACT.synopsis=async el=>{const w=found.get(el.dataset.key);modal('<p class="muted">Carregando…</p>');const s=await synopsisOf(w.key);modal(`<h2>${esc(w.title)}</h2><div class="pre">${s?esc(s):'Sinopse indisponível no catálogo.'}</div><p class="muted">Fonte: Open Library (pode estar em outro idioma).</p>`)};
ACT.feedback=el=>{const w=found.get(el.dataset.key),k=el.dataset.v;
  S.feedback[w.key]={action:k,title:w.title,subjects:w.subjects};
  let added=null;
  if(k==='interesse'||k==='lido'){added=newBook({title:w.title,author:w.author,cover:w.cover,olKey:w.key,subjects:w.subjects,genres:genresFrom(w.subjects),status:k==='lido'?'lido':'quero'});
    /* sem data inventada: "já li" entra sem término */
    if(k==='lido')added.reads=[{cycle:0,start:'',end:'',pages:0}];
    S.books.push(added);S.feedback[w.key].bookId=added.id}
  REC.items=REC.items.filter(x=>x.key!==w.key);
  commit(k==='lido'?'Adicionado aos lidos. Que tal avaliar?':k==='interesse'?'Adicionado a “Quero ler”.':'Anotado.')};
ACT.undoFeedback=el=>{const f=S.feedback[el.dataset.key],b=f.bookId&&book(f.bookId);
  if(b&&!b.rating&&!b.comment&&!S.sessions.some(s=>s.bookId===b.id)&&!S.notes.some(n=>n.bookId===b.id)&&confirm('Remover também o livro da biblioteca?'))S.books=S.books.filter(x=>x!==b);
  delete S.feedback[el.dataset.key];commit('Resposta desfeita.')};

/* ---------- backup ---------- */
ACT.export=async()=>{
  const data=JSON.stringify({app:'libre',exported:new Date().toISOString(),data:S});
  const file=new File([data],`libre-backup-${today()}.json`,{type:'application/json'});
  try{
    if(/iPhone|iPad|iPod/.test(navigator.userAgent)&&navigator.canShare?.({files:[file]}))await navigator.share({files:[file]});
    else{const a=document.createElement('a');a.href=URL.createObjectURL(file);a.download=file.name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),5000)}
  }catch(e){return toast('Backup não concluído.')}
  S.lastBackup=new Date().toISOString();commit('Backup gerado. Confira se o arquivo foi salvo.');
};
ACT.importBackup=()=>modal(`<h2>Restaurar backup</h2><p class="muted">Escolha um arquivo libre-backup-….json.</p><input type="file" accept=".json,application/json" data-backup aria-label="Arquivo de backup"><div id="preview"></div>`);
let incoming=null;
const ID=/^[a-z0-9]{1,40}$/i;
function validate(j){
  const d=j?.data;
  if(j?.app!=='libre'||!d||d.version!==1||![d.books,d.sessions,d.notes].every(Array.isArray))throw 0;
  const okDate=x=>x===''||/^\d{4}-\d{2}-\d{2}$/.test(x);
  d.books=d.books.map(b=>{if(!ID.test(b.id)||typeof b.title!=='string'||!STATUS[b.status])throw 0;const n=newBook(b);
    n.pages=Number(n.pages)||null;n.currentPage=Number(n.currentPage)||0;n.basePage=Number(n.basePage)||0;n.rating=Number(n.rating)||null;n.cycle=Number(n.cycle)||0;
    if(!okDate(n.start)||!okDate(n.end))throw 0;
    for(const k of ['genres','subgenres','pros','cons','subjects','reads','tags'])if(!Array.isArray(n[k]))throw 0;
    n.cats=Object.fromEntries(CATS.map(c=>[c,Number(n.cats?.[c])]).filter(x=>x[1]));
    n.reads=n.reads.map(r=>{if(!okDate(r.start||'')||!okDate(r.end||''))throw 0;return {cycle:Number(r.cycle)||0,start:r.start||'',end:r.end||'',pages:Number(r.pages)||0}});
    n.created=String(n.created);return n});
  d.sessions.forEach(s=>{if(!ID.test(s.id)||!ID.test(s.bookId)||!okDate(s.date))throw 0;s.from=Number(s.from)||0;s.to=Number(s.to)||0;s.minutes=Number(s.minutes)||null;s.cycle=Number(s.cycle)||0;s.created=String(s.created);s.notes=String(s.notes||'')});
  d.notes.forEach(n=>{if(!ID.test(n.id)||!NOTE_TYPES[n.type]||typeof n.text!=='string'||!okDate(n.date)||!Array.isArray(n.tags))throw 0});
  return {...fresh(),...d,prefs:{...fresh().prefs,...d.prefs},custom:{...fresh().custom,...d.custom},timer:null};
}
async function readBackup(file){
  try{incoming=validate(JSON.parse(await file.text()))}catch(e){incoming=null;return $('#preview').innerHTML='<p class="card warn">Este arquivo não é um backup válido do Libré. Nada foi alterado.</p>'}
  $('#preview').innerHTML=`<p>O arquivo tem <b>${incoming.books.length}</b> livros, <b>${incoming.sessions.length}</b> sessões e <b>${incoming.notes.length}</b> registros no diário.</p><div class="row"><button class="primary" data-act="merge">Juntar com o que tenho</button><button class="danger" data-act="replace">Substituir tudo</button></div><p class="muted">Ao juntar, itens que já existem neste aparelho são mantidos como estão.</p>`;
}
ACT.replace=()=>{if(!confirm('Substituir todos os dados atuais pelos do backup?'))return;S=incoming;closeModal();commit('Backup restaurado.')};
ACT.merge=()=>{const union=k=>{const ids=new Set(S[k].map(x=>x.id));S[k].push(...incoming[k].filter(x=>!ids.has(x.id)))};
  ['books','sessions','notes'].forEach(union);S.feedback={...incoming.feedback,...S.feedback};
  for(const k of ['pros','cons'])S.custom[k]=[...new Set([...S.custom[k],...incoming.custom[k]])];
  for(const k in S.prefs)S.prefs[k]=[...new Set([...S.prefs[k],...incoming.prefs[k]])];
  closeModal();commit('Backup combinado.')};

/* ---------- eventos e inicialização ---------- */
const ICONS={inicio:['Início','M3 11l9-7 9 7M5 10v10h14V10'],biblioteca:['Biblioteca','M4 4h4v16H4zM10 4h4v16h-4zM16 5l4-1 1 15-4 1z'],descobrir:['Descobrir','M12 3l2 7 7 2-7 2-2 7-2-7-7-2 7-2z'],diario:['Diário','M6 3h12v18H6a2 2 0 010-4h12M9 7h6'],estatisticas:['Estatísticas','M5 20V11M12 20V4M19 20v-6'],perfil:['Perfil','M12 20s-8-4.5-8-11a4.5 4.5 0 018-2.8A4.5 4.5 0 0120 9c0 6.5-8 11-8 11z']};
$('#nav').innerHTML='<span class="brand">Libré</span>'+Object.entries(ICONS).map(([k,[l,p]])=>`<a href="#${k}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${p}"/></svg>${l}</a>`).join('');
document.addEventListener('click',e=>{const el=e.target.closest('[data-act]');if(el&&ACT[el.dataset.act])ACT[el.dataset.act](el)});
document.addEventListener('submit',e=>{const f=e.target.closest('[data-form]');if(!f)return;e.preventDefault();SUBMIT[f.dataset.form](f,Object.fromEntries(new FormData(f)))});
document.addEventListener('input',e=>{const t=e.target;
  if(t.dataset.filter){F[t.dataset.filter]=t.value;$('#shelf').innerHTML=shelf()}
  if(t.dataset.diary){D[t.dataset.diary]=t.value;$('#diary').innerHTML=diaryList()}});
document.addEventListener('change',async e=>{const t=e.target,file=t.files?.[0];
  if(t.hasAttribute('data-year')){YEAR=t.value;render()}
  if(t.dataset.status){const b=book(t.dataset.status);setStatus(b,t.value);commit('Status atualizado.')}
  if(t.hasAttribute('data-cover')&&file){try{draft.cover=await shrink(file);toast('Capa pronta. Salve o livro.')}catch(x){toast('Não consegui ler essa imagem.')}}
  if(t.hasAttribute('data-kindle')&&file){await importKindle(file);t.value=''}
  
  if(t.hasAttribute('data-backup')&&file)readBackup(file)});
document.addEventListener('error',e=>{if(e.target.tagName==='IMG')e.target.remove()},true);
window.addEventListener('hashchange',()=>{closeModal();render();scrollTo(0,0)});
if(channel)channel.onmessage=async()=>{await load();if(!$('#modal').open)render()};
openDB().then(load).then(()=>{render();navigator.storage?.persist?.().catch(()=>{});if('serviceWorker' in navigator)navigator.serviceWorker.register('sw.js').catch(()=>{})})
  .catch(e=>{console.error(e);$('#view').innerHTML='<h1>Armazenamento indisponível</h1><p>Este navegador não permitiu salvar dados. Saia do modo privado e abra novamente.</p>'});
