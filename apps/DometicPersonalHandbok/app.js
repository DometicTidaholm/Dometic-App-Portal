'use strict';
const $ = selector => document.querySelector(selector);
const state = {docs:[],view:'home',query:'',loaded:false,error:false,current:null,highlight:null};
const pageNames = {home:'oversikt',documents:'rutiner',forms:'blanketter',policies:'policyer',training:'upplarningsdokument'};
const pageTitles = {home:'Personalhandbok',documents:'Rutiner',forms:'Blanketter',policies:'Policyer',training:'Upplärningsdokument'};
const listNames = {documents:['rutin','rutiner'],forms:['blankett','blanketter'],policies:['policy','policyer'],training:['upplärningsdokument','upplärningsdokument']};
const shortcutLinks = [...document.querySelectorAll('#home-shortcuts a')];
let returnHash='#oversikt';
const normalize = value => String(value??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('sv');
const el = (tag,cls,text) => {const node=document.createElement(tag);if(cls)node.className=cls;if(text!==undefined)node.textContent=text;return node;};
const isForm = doc => doc.kind==='form'||(!doc.kind&&/^(blanketter\/|dokument\/blanketter\/)/i.test(doc.path));
const isPolicy = doc => !isForm(doc)&&doc.category==='Policyer';
const isTraining = doc => doc.kind==='training'||doc.category==='Upplärningsdokument';
const groupFilters = {
 documents: doc=>!isForm(doc)&&!isPolicy(doc)&&!isTraining(doc),
 forms: isForm,
 policies: isPolicy,
 training: isTraining,
};
const fileUrl = doc => doc.path.split('/').map(encodeURIComponent).join('/')+(doc.sha256?'?v='+encodeURIComponent(doc.sha256.slice(0,16)):'');
function pdfPreview(doc){
 if(doc.format.toUpperCase()==='PDF')return doc;
 return doc.preview?.sourceSha256&&doc.preview.sourceSha256===doc.sha256 ? doc.preview : null;
}
const byName = (a,b) => a.title.localeCompare(b.title,'sv');
function formatDate(value){if(!value)return '';const date=new Date(value+'T12:00:00');return Number.isNaN(date.getTime())?'':date.toLocaleDateString('sv-SE',{day:'numeric',month:'short',year:'numeric'});}
function fileSize(bytes){if(!Number.isFinite(bytes)||bytes<0)return '';if(bytes<1024)return bytes+' B';if(bytes<1024*1024)return Math.ceil(bytes/1024)+' kB';return (bytes/(1024*1024)).toLocaleString('sv-SE',{maximumFractionDigits:1})+' MB';}
function toast(message){$('#toast').textContent=message;$('#toast').classList.add('visible');clearTimeout(toast.timer);toast.timer=setTimeout(()=>$('#toast').classList.remove('visible'),2500);}
function pageHash(view=state.view,query=state.query){
 return '#'+pageNames[view]+(query?'?'+new URLSearchParams({q:query}):'');
}
function navigate(view){
 const next=pageHash(view,'');
 if(location.hash!==next)history.pushState({handbookPage:true},'',next);
 route();
 window.scrollTo({top:0,behavior:'instant'});
}
function updateSearch(query){
 state.query=query;
 returnHash=pageHash();
 history.replaceState({handbookPage:true},'',returnHash);
 render();
}
function documentCard(doc){
 const card=el('article','doc-card');
 const open=el('button','doc-open');open.type='button';open.setAttribute('aria-label','Öppna '+doc.title);
 const type=doc.format.toUpperCase();const kind=type.startsWith('PPT')?'ppt':type.startsWith('XLS')?'excel':type==='PDF'?'pdf':'word';
 open.append(el('span','file-icon '+kind,kind==='ppt'?'P':kind==='excel'?'X':kind==='pdf'?'PDF':'W'));
 const copy=el('div','doc-copy');const code=doc.title.match(/^(PERS\s*(?:Blankett\s*)?\d+)\s*[-–—]?\s*/i);const title=code?doc.title.slice(code[0].length)||doc.title:doc.title;
 copy.append(el('strong','',title));
 const meta=[code?.[1],doc.category,doc.format];if(isForm(doc)){if(typeof doc.fillable==='boolean')meta.push(doc.fillable?'Ifyllbar':'För utskrift');const size=fileSize(doc.size);if(size)meta.push(size);}else if(doc.updated)meta.push(formatDate(doc.updated));
 copy.append(el('p','',meta.filter(Boolean).join(' · ')));
 if(state.query.trim()){const term=normalize(state.query).trim().split(/\s+/)[0];const text=doc.text||'';const at=normalize(text).indexOf(term);if(at>=0){const start=Math.max(0,at-40);copy.append(el('p','snippet',(start?'…':'')+text.slice(start,start+160)+(text.length>start+160?'…':'')));}}
 open.append(copy);open.onclick=()=>openDocument(doc.id);card.append(open);
 const actions=el('div','doc-actions');
 if(pdfPreview(doc)||(doc.blocks||[]).length>0){const print=el('button','doc-quick-action','Skriv ut');print.type='button';print.setAttribute('aria-label','Skriv ut '+doc.title);print.onclick=()=>quickPrint(doc);actions.append(print);}
 if(isForm(doc)&&doc.fillable===true){const fill=el('button','doc-quick-action fill','Fyll i');fill.type='button';fill.setAttribute('aria-label','Fyll i '+doc.title);fill.onclick=()=>openDocument(doc.id);actions.append(fill);}
 if(actions.childElementCount)card.append(actions);
 return card;
}
function renderOverview(){
 for(const [selector,view] of [['#home-doc-count','documents'],['#home-policy-count','policies'],['#home-form-count','forms'],['#home-training-count','training']]){
  const badge=$(selector);
  badge.hidden=!state.loaded||state.error;
  badge.textContent=state.docs.filter(groupFilters[view]).length;
 }
 for(const link of shortcutLinks)link.hidden=!state.docs.some(doc=>link.hash==='#dokument/'+doc.id);
 $('#home-shortcuts').hidden=shortcutLinks.every(link=>link.hidden);
 $('#home-load-status').hidden=state.loaded&&!state.error;
 $('#home-status').textContent=state.error?'Dokumenten kunde inte hämtas. Kontrollera din anslutning.':'Läser in handboken…';
 $('#home-retry').hidden=!state.error;
}
function render(){
 document.querySelectorAll('[data-view]').forEach(button=>{const active=button.dataset.view===state.view;button.classList.toggle('active',active);if(active)button.setAttribute('aria-current','page');else button.removeAttribute('aria-current');});
 const searchTerms=normalize(state.query).trim().split(/\s+/).filter(Boolean);
 const searching=searchTerms.length>0;
 const overview=state.view==='home'&&!searching;
 $('#page-title').textContent=pageTitles[state.view];
 $('#overview').hidden=!overview;
 $('#library').hidden=overview;
 if($('#search').value!==state.query)$('#search').value=state.query;
 if(overview){renderOverview();return;}

 $('#forms-info').hidden=state.view!=='forms'||searching||state.error;
 $('#search-title').hidden=!searching;
 $('#clear-search').hidden=!state.query;
 const docs=state.docs.filter(searching?doc=>{
  const text=normalize(doc.title+' '+doc.category+' '+(doc.text||''));
  return searchTerms.every(term=>text.includes(term));
 }:groupFilters[state.view]).sort(byName);
 const names=searching?['träff i handboken','träffar i handboken']:listNames[state.view];
 $('#results-count').textContent=!state.loaded?'Läser in…':state.error?'':docs.length+' '+names[Number(docs.length!==1)];
 $('#documents').replaceChildren(...docs.map(documentCard));
 $('#empty').hidden=!state.loaded||docs.length>0;
 $('#retry').hidden=!state.error;
 if(state.error){
  $('#empty-title').textContent='Handboken kunde inte hämtas';
  $('#empty-text').textContent='Kontrollera din anslutning och försök igen.';
 }else if(searching){
  $('#empty-title').textContent='Inga dokument hittades';
  $('#empty-text').textContent='Prova ett annat sökord.';
 }else{
  $('#empty-title').textContent='Inga dokument publicerade ännu';
  $('#empty-text').textContent='';
 }
}
function openDocument(id,highlight=null){const hash='#dokument/'+id;state.highlight=highlight;const origin=state.current?(history.state?.readerOrigin||returnHash):pageHash();if(location.hash!==hash){const record={handbookReader:true,readerOrigin:origin};if(state.current)history.replaceState(record,'',hash);else history.pushState(record,'',hash);}returnHash=origin;route();}
function pdfFrame(doc,pdf){
 const frame=document.createElement('iframe');
 frame.title=doc.title;
 frame.setAttribute('referrerpolicy','no-referrer');
 const mode=isForm(doc)?'form':isTraining(doc)?'training':'document';
 const params=new URLSearchParams({file:fileUrl(pdf),title:doc.title,mode});
 frame.src='pdf-form-viewer.html?'+params;
 return frame;
}
function renderReader(doc){
 state.current=doc;
 const form=isForm(doc),training=isTraining(doc),pdf=pdfPreview(doc);
 const download=$('#download'),openPdf=$('#open-pdf'),note=$('#reader-note'),print=$('#print-pdf'),content=$('#reader-content');
 const back=$('#close-reader');
 back.textContent='← '+(state.query.trim()?'Sökresultat':state.view==='home'?'Översikt':pageTitles[state.view]);
 back.disabled=false;
 $('#reader-title').textContent=doc.title;
 $('#reader-meta').textContent=[form?'Blankett':null,doc.category,doc.format,formatDate(doc.updated)].filter(Boolean).join(' · ');
 download.href=form?'#':fileUrl(doc);
 download.download=doc.path.split('/').pop();
 download.hidden=form;
 $('#share').textContent='Kopiera länk';
 $('#share').hidden=form;
 openPdf.hidden=!pdf||form||training;
 if(!openPdf.hidden)openPdf.href=fileUrl(pdf);
 const usePdfViewer=Boolean(pdf&&(form||(!training&&navigator.pdfViewerEnabled===false)));
 print.hidden=!usePdfViewer;
 print.disabled=usePdfViewer;
 print.textContent='Skriv ut';
 note.hidden=Boolean(pdf&&!form&&!training);
 note.textContent='Textvy · Fullständig sidlayout finns i originalet.';
 content.replaceChildren();

 if(pdf){
  let frame;
  if(usePdfViewer){
   frame=pdfFrame(doc,pdf);
   frame.dataset.formViewer='true';
  }else{
   frame=document.createElement('iframe');
   frame.title=doc.title;
   frame.setAttribute('referrerpolicy','no-referrer');
   frame.src=fileUrl(pdf)+'#toolbar=1&navpanes=0&scrollbar=1'+(training?'':'&view=FitH');
  }
  frame.className='kiosk-form-frame';
  if(form)note.textContent=doc.fillable?'Fyll i blanketten här och välj Skriv ut. Uppgifterna tas bort när du stänger blanketten.':'Skriv ut blanketten och fyll i den för hand.';
  if(training)note.textContent='Upplärningsdokument i PDF-format. Dokumentet kan läsas och skrivas ut.';
  content.append(frame);
 }else{
  if(doc.warning)content.append(el('p','reading-note',doc.warning));
  for(const [index,block] of (doc.blocks||[]).entries()){const matched=state.highlight?.id===doc.id&&state.highlight.index===index;if(block.type==='table'){const wrap=el('div','table-wrap');const table=el('table');table.setAttribute('aria-label','Tabell från '+doc.title);for(const row of block.rows){const tr=el('tr');for(const cell of row)tr.append(el('td','',cell));table.append(tr);}wrap.append(table);if(matched)wrap.classList.add('reader-match');content.append(wrap);}else{const node=el(block.type==='heading'?'h3':'p',matched?'reader-match':'',block.text);content.append(node);}}
 }
 if(!$('#reader').open)$('#reader').showModal();const matchNode=content.querySelector('.reader-match');if(matchNode)requestAnimationFrame(()=>matchNode.scrollIntoView({block:'center'}));else $('#reader').scrollTop=0;state.highlight=null;
}
function parsePage(hash){
 const [slug,query='']=hash.replace(/^#/,'').split('?');
 state.view=slug==='dokument'?'documents':Object.keys(pageNames).find(key=>pageNames[key]===slug)||'home';
 state.query=new URLSearchParams(query).get('q')||'';
}
function route(){
 const previousView=state.view,previousQuery=state.query;
 const match=location.hash.match(/^#dokument\/([a-zA-Z0-9-]+)$/);
 if(match){
  if(!state.loaded||state.error){render();return;}
  const doc=state.docs.find(item=>item.id===match[1]);
  if(!doc){toast('Dokumentet finns inte längre i handboken.');history.replaceState({handbookPage:true},'',returnHash);route();return;}
  const origin=history.state?.readerOrigin;
  if(origin){returnHash=origin;parsePage(origin);}else if(!state.current){parsePage(isForm(doc)?'#blanketter':isTraining(doc)?'#upplarningsdokument':isPolicy(doc)?'#policyer':'#rutiner');returnHash=pageHash();}
  if(previousView!==state.view||previousQuery!==state.query)render();
  if(state.current!==doc||!$('#reader').open||state.highlight)renderReader(doc);
  return;
 }
 if($('#reader').open){
  $('#reader-content').replaceChildren();
  $('#reader').close();
 }
 state.current=null;
 parsePage(location.hash);returnHash=pageHash();
 if(previousView!==state.view||previousQuery!==state.query)render();
}
async function load(){
 state.loaded=false;state.error=false;state.docs=[];render();
 try{const response=await fetch('catalog.json',{cache:'no-store'});if(!response.ok)throw Error('HTTP '+response.status);const data=await response.json();if(!Array.isArray(data.documents)||!data.documents.every(doc=>doc&&['id','title','category','format','path'].every(key=>typeof doc[key]==='string')))throw Error('Invalid catalog');state.docs=data.documents;}
 catch{state.error=true;state.docs=[];}
 state.loaded=true;render();route();
}
document.querySelectorAll('[data-view]').forEach(button=>button.addEventListener('click',event=>{event.preventDefault();navigate(button.dataset.view);}));
for(const link of shortcutLinks){
 link.addEventListener('click',event=>{
  if(event.button!==0||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
  event.preventDefault();
  openDocument(link.hash.split('/')[1]);
 });
}
$('#search').addEventListener('input',event=>updateSearch(event.target.value));
$('#clear-search').onclick=()=>{updateSearch('');$('#search').focus();};
$('#retry').onclick=load;
$('#home-retry').onclick=load;
function closeReader(){
 const back=$('#close-reader');
 if(back.disabled)return;
 back.disabled=true;
 if(history.state?.handbookReader&&history.state.readerOrigin)history.back();
 else{
  history.replaceState({handbookPage:true},'',returnHash);
  route();
 }
}
$('#close-reader').onclick=closeReader;
$('#reader').addEventListener('cancel',event=>{event.preventDefault();closeReader();});
$('#print-pdf').onclick=()=>{const frame=$('#reader-content iframe[data-form-viewer]');if(!frame)return;frame.contentWindow.postMessage({type:'print-pdf'},location.origin);};
window.addEventListener('message',event=>{const frame=$('#reader-content iframe[data-form-viewer]');if(!frame||event.origin!==location.origin||event.source!==frame.contentWindow)return;const type=event.data?.type;if(type==='pdf-form-ready'||type==='pdf-form-print-finished'){$('#print-pdf').disabled=false;$('#print-pdf').textContent='Skriv ut';}else if(type==='pdf-form-loading'||type==='pdf-form-printing'){$('#print-pdf').disabled=true;$('#print-pdf').textContent=type==='pdf-form-printing'?'Förbereder utskrift…':'Skriv ut';}else if(type==='pdf-form-error'){$('#print-pdf').disabled=true;$('#print-pdf').textContent='Skriv ut';toast(event.data.message||'PDF-filen kunde inte öppnas.');}});

let quickPrintDoc=null,quickPrintSerial=0,quickPrintAuto=false;
const quickStatus=(s,e=false)=>{const n=$('#quick-print-status');n.textContent=s;n.classList.toggle('error',e);};
function printTextMarkup(doc){
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const html=(doc.blocks||[]).map(b=>b.type==='table'?'<table>'+(b.rows||[]).map(row=>'<tr>'+row.map(cell=>'<td>'+esc(cell)+'</td>').join('')+'</tr>').join('')+'</table>':b.type==='heading'?'<h2>'+esc(b.text)+'</h2>':'<p>'+esc(b.text)+'</p>').join('');
 return '<!doctype html><html lang="sv"><head><meta charset="utf-8"><title>'+esc(doc.title)+'</title><style>@page{size:A4;margin:14mm}body{font:11pt/1.45 Arial,sans-serif;color:#19313c}h1{font-size:18pt;border-bottom:1px solid #cdd6d9;padding-bottom:9px}h2{font-size:13pt;margin-top:20px;break-after:avoid}p{white-space:pre-wrap;overflow-wrap:anywhere}table{border-collapse:collapse;width:100%;font-size:9pt;margin:12px 0}tr{break-inside:avoid}td{border:1px solid #cbd8dc;padding:5px;white-space:pre-wrap;overflow-wrap:anywhere}</style></head><body><h1>'+esc(doc.title)+'</h1><p>'+esc(doc.category)+' · Textutskrift från personalhandboken</p>'+html+'</body></html>';
}
function quickPrintGo(){
 const frame=$('#quick-print-host iframe');if(!frame||!quickPrintDoc)return;
 $('#quick-print-go').disabled=true;quickStatus('Öppnar utskriftsdialogen…');
 if(frame.dataset.quickPrintViewer)frame.contentWindow.postMessage({type:'print-pdf'},location.origin);
 else{try{frame.contentWindow.focus();frame.contentWindow.print();quickStatus('Utskriftsdialogen har öppnats.');}catch{quickStatus('Kunde inte öppna utskriften.',true);}finally{$('#quick-print-go').disabled=false;}}
}
function quickPrint(doc){
 const pdf=pdfPreview(doc);
 if(!pdf&&!(doc.blocks||[]).length){toast('Ingen utskriftsversion tillgänglig.');return;}
 const token=++quickPrintSerial;quickPrintDoc=doc;quickPrintAuto=false;
 $('#quick-print-title').textContent=doc.title;
 $('#quick-print-info').textContent=pdf?'PDF-layouten används vid utskrift.':'Textutskrift. Bilder och sidlayout kan avvika från originalet.';
 quickStatus('Förbereder utskrift…');$('#quick-print-go').disabled=true;
 if(!$('#quick-print-dialog').open)$('#quick-print-dialog').showModal();
 const frame=pdf?pdfFrame(doc,pdf):document.createElement('iframe');
 frame.title='Utskrift av '+doc.title;
 if(pdf)frame.dataset.quickPrintViewer='true';
 else{frame.addEventListener('load',()=>{if(token!==quickPrintSerial||!$('#quick-print-dialog').open)return;$('#quick-print-go').disabled=false;if(!quickPrintAuto){quickPrintAuto=true;quickPrintGo();}},{once:true});frame.srcdoc=printTextMarkup(doc);}
 $('#quick-print-host').replaceChildren(frame);
}
$('#quick-print-close').onclick=()=>$('#quick-print-dialog').close();
$('#quick-print-go').onclick=quickPrintGo;
$('#quick-print-dialog').addEventListener('close',()=>{++quickPrintSerial;quickPrintDoc=null;$('#quick-print-host').replaceChildren();});
window.addEventListener('message',event=>{
 const frame=$('#quick-print-host iframe[data-quick-print-viewer]');
 if(!frame||!quickPrintDoc||event.origin!==location.origin||event.source!==frame.contentWindow)return;
 const t=event.data?.type;
 if(t==='pdf-form-ready'){$('#quick-print-go').disabled=false;if(!quickPrintAuto){quickPrintAuto=true;quickPrintGo();}}
 else if(t==='pdf-form-printing'){quickStatus('Förbereder utskriftsdialogen…');$('#quick-print-go').disabled=true;}
 else if(t==='pdf-form-print-prepared')quickStatus('Utskriftsdialogen öppnas…');
 else if(t==='pdf-form-print-finished'){quickStatus('Utskriftsdialogen har stängts.');$('#quick-print-go').disabled=false;}
 else if(t==='pdf-form-error'){quickStatus(event.data.message||'Utskriften misslyckades.',true);$('#quick-print-go').disabled=false;}
});
$('#share').onclick=async()=>{try{await navigator.clipboard.writeText(location.href);$('#share').textContent='Länk kopierad';setTimeout(()=>$('#share').textContent='Kopiera länk',2000);}catch{$('#share').textContent='Kopiera adressen i adressfältet';}};
let installPrompt=null;
const standalone=()=>window.matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
const ios=/iPad|iPhone|iPod/.test(navigator.userAgent);
window.addEventListener('beforeinstallprompt',event=>{event.preventDefault();installPrompt=event;});
window.addEventListener('appinstalled',()=>{installPrompt=null;$('#install-app').hidden=true;$('#install-tile').hidden=true;$('#help').close();toast('Personalhandboken är installerad!');});
function installGuide(){
 const instructions=$('#install-instructions');
 if(ios){instructions.textContent='iPhone/iPad: Öppna sidan i Safari, tryck på Dela (fyrkanten med pil uppåt), välj Lägg till på hemskärmen och tryck Lägg till.';}
 else if(/Android/i.test(navigator.userAgent)){instructions.textContent='Android: Öppna sidan i Chrome, tryck på menyn ⋮ och välj Installera app eller Lägg till på startskärmen.';}
 else{instructions.textContent='Öppna webbläsarens meny och välj Installera app. Om valet saknas kan webbläsaren inte installera sidan här.';}
 $('#help').showModal();
}
async function installApp(){
 if(standalone()){toast('Appen finns redan på hemskärmen.');return;}
 if(installPrompt){const prompt=installPrompt;installPrompt=null;await prompt.prompt();return;}
 installGuide();
}
$('#install-app').onclick=installApp;
$('#install-tile').onclick=installApp;
$('#install-from-help').onclick=()=>{if(installPrompt){$('#help').close();installApp();}else{$('#install-instructions').scrollIntoView({block:'nearest'});}};
if(standalone()){$('#install-app').hidden=true;$('#install-tile').hidden=true;}
document.querySelectorAll('.install-help').forEach(button=>button.onclick=()=>$('#help').showModal());$('#close-help').onclick=()=>$('#help').close();
document.querySelectorAll('a[href="#main"]').forEach(link=>link.addEventListener('click',event=>{event.preventDefault();$('#main').focus();$('#main').scrollIntoView({block:'start'});}));
window.addEventListener('popstate',route);window.addEventListener('hashchange',route);
document.addEventListener('keydown',event=>{if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='p'&&$('#reader').open&&!$('#print-pdf').hidden) {event.preventDefault();if(!$('#print-pdf').disabled)$('#print-pdf').click();return;}if(event.key==='/'&&!['INPUT','TEXTAREA','SELECT'].includes(document.activeElement.tagName)&&!document.querySelector('dialog[open]')){event.preventDefault();$('#search').focus();}});
if('serviceWorker' in navigator)navigator.serviceWorker.register('sw.js',{updateViaCache:'none'}).catch(()=>{});
parsePage(location.hash);load();

