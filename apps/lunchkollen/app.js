'use strict';
const $=s=>document.querySelector(s),escape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const days=['Måndag','Tisdag','Onsdag','Torsdag','Fredag','Lördag','Söndag'];
let data=null,busy=false,couponOnly=false,favoriteOnly=false,favorites=[];
try{favorites=JSON.parse(localStorage.getItem('lunch-favorites'))||[];if(!Array.isArray(favorites))favorites=[]}catch{}
function today(){return new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Stockholm',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date())}
let selected=today();
function add(date,n){const d=new Date(date+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10)}
function weekday(date){return (new Date(date+'T12:00:00Z').getUTCDay()+6)%7}
function week(date){const d=new Date(date+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+4-(d.getUTCDay()||7));const year=d.getUTCFullYear();return{year,week:Math.ceil(((d-new Date(Date.UTC(year,0,1)))/86400000+1)/7)}}
const format=(date,opts)=>new Intl.DateTimeFormat('sv-SE',{timeZone:'UTC',...opts}).format(new Date(date+'T12:00:00Z'));
function menuFor(r){const w=week(selected);return [r.menu,r.upcomingMenu].find(m=>m&&m.week===w.week&&m.year===w.year)||null}
function current(r){return !!menuFor(r)}
function picturesFor(r){const w=week(selected);if(r.imageWeek===w.week&&r.imageYear===w.year)return r.imageData||[];if(r.upcomingImageWeek===w.week&&r.upcomingImageYear===w.year)return r.upcomingImageData||[];return []}
function pictureCurrent(r){return picturesFor(r).length>0}
function safeURL(url){try{const u=new URL(url);return ['https:','http:'].includes(u.protocol)?u.href:'#'}catch{return '#'}}
// Link to the restaurant's page, never an old weekly post. Users can copy it if iOS opens Facebook's home feed.
function facebookPage(r){
 const raw=r.facebook||(/facebook\.com/i.test(r.source||'')?r.source:'');
 try{
  const u=new URL(raw);
  if(u.protocol!=='https:'||!/(^|\.)facebook\.com$/i.test(u.hostname))return '';
  if(u.pathname==='/profile.php'&&u.searchParams.has('id'))return 'https://www.facebook.com/profile.php?id='+encodeURIComponent(u.searchParams.get('id'));
  const parts=u.pathname.split('/').filter(Boolean),post=parts.indexOf('posts');
  if(post>=0)parts.splice(post);
  return parts.length?'https://www.facebook.com/'+parts.join('/')+'/':'';
 }catch{return ''}
}
function matchesSearch(r,q){
 const menu=menuFor(r),day=menu?.days?.[days[weekday(selected)]];
 return [r.name,r.type,...(day?.dishes||[]),day?.dessert,menu?.vegetarian].join(' ').toLocaleLowerCase('sv').includes(q);
}
function render(){const w=week(selected),mon=add(selected,-weekday(selected));$('#days').innerHTML=days.slice(0,5).map((day,i)=>{const date=add(mon,i);return '<button class="day '+(date===selected?'active':'')+'" data-date="'+date+'" aria-pressed="'+(date===selected)+'"><span>'+day.slice(0,3)+'</span><strong>'+Number(date.slice(-2))+'</strong></button>'}).join('');$('#weeklabel').textContent='Vecka '+w.week+' · '+w.year;$('#heading').textContent=(selected===today()?'Idag':days[weekday(selected)])+' · '+format(selected,{day:'numeric',month:'long'});
 if(!data)return;const q=$('#search').value.toLocaleLowerCase('sv').trim();const list=data.restaurants.filter(r=>(!couponOnly||r.coupon)&&(!favoriteOnly||favorites.includes(r.id))&&(!q||matchesSearch(r,q)));
 // Source order is intentional: favorites never move restaurants out of Dometic's requested order.
 $('#grid').innerHTML=list.length?list.map(card).join(''):'<p class="empty">'+(favoriteOnly?'Spara favoriter med stjärnan på kortet.':'Inga restauranger matchar ditt val.')+'</p>';
 if(data.checkedAt)$('#updated').textContent='Senaste kontroll '+new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Stockholm',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}).format(new Date(data.checkedAt));else $('#updated').textContent='Sparade menyer · aktuell vecka visas på korten';
}
function closingNotice(day){
 return day?.closingTime?'<div><span class="badge warn">Stänger kl. '+escape(day.closingTime)+'</span></div>':'';
}
function card(r){const m=menuFor(r),d=m?.days?.[days[weekday(selected)]],valid=current(r)&&d?.dishes?.length,picture=pictureCurrent(r),weekend=weekday(selected)>4;let body='',status='',statusClass='',action='source';
 if(weekend){status='Helgmeny ej bekräftad';statusClass='warn';body='<p class="missing">Kontrollera aktuellt helgutbud och öppettider i originalmenyn.</p>';}
 else if(d?.closingTime&&!valid){status='Öppettider · v.'+m.week;action='week';body=closingNotice(d);}
 else if(valid){status=(r.snapshot?'Tidigare hämtad':'Verifierad')+' meny · v.'+m.week;action='week';body=closingNotice(d)+'<p class="sectionlabel">Dagens lunch</p><ul class="dishes">'+d.dishes.map(t=>'<li>'+escape(t)+'</li>').join('')+'</ul>'+(m.vegetarian?'<div class="extras"><b>Vegetariskt:</b> '+escape(m.vegetarian)+'</div>':'')+(d.dessert?'<div class="dessert"><b>Efterrätt & fika</b>'+escape(d.dessert)+'</div>':'')+(m.includes?'<div class="extras"><b>Ingår:</b> '+escape(m.includes)+'</div>':'')+(m.note?'<div class="extras">'+escape(m.note)+'</div>':'');}
 else if(picture){status='Menybild · v.'+week(selected).week;action='picture';body='<p class="sectionlabel">Dagens lunch</p><p class="picture-note">Veckans lunchmeny finns som bild. Öppna den direkt här – du behöver inte gå till Facebook.</p>'+(r.includes?'<div class="extras"><b>Ingår:</b> '+escape(r.includes)+'</div>':'');}
 else if(!r.daily&&r.description){status='Ordinarie utbud';body='<p class="sectionlabel">Lunch & meny</p><p class="general">'+escape(r.description)+'</p>'+(r.dessert?'<div class="dessert"><b>Efterrätt & fika</b>'+escape(r.dessert)+'</div>':'');}
 else{status='Aktuell meny saknas';statusClass='warn';body='<p class="missing">Ingen bekräftad meny för vecka '+week(selected).week+'. '+((r.menu?.week||r.imageWeek)?'Senast tillgängliga meny gäller vecka '+(r.menu?.week||r.imageWeek)+'.':'')+'</p>';}
 if(r.daily&&r.lastFetchError)body+='<p class="dialognote" title="'+escape(r.lastFetchError)+'">Senaste hämtning: '+escape(r.lastFetchError)+'</p>';
 const fbPage=facebookPage(r);if(action==='source'&&fbPage)body+='<button class="copylink" data-copyfb="'+r.id+'" title="Kopiera den direkta adressen till Facebook-sidan">Facebook öppnas fel? Kopiera sidlänken</button>';
 const price=!weekend&&(valid&&m.price||picture&&r.price),coupon=r.coupon?'<span class="coupon" aria-label="Här gäller Dometic lunchkuponger">HÄR GÄLLER<b>DOMETIC</b>LUNCHKUPONGER</span>':'';
 const button=action==='source'?'<a class="btn primary" href="'+escape(fbPage||safeURL(r.source))+'" target="_blank" rel="noopener noreferrer">'+(fbPage?'Visa Facebook-sidan ↗':'Visa originalmeny ↗')+'</a>':'<button class="btn primary" data-menu="'+r.id+'">'+(action==='picture'?'Visa menybild':'Visa veckomeny')+'</button>';
 return '<article class="card"><div class="cardhead"><button class="star '+(favorites.includes(r.id)?'saved':'')+'" data-star="'+r.id+'" aria-label="'+(favorites.includes(r.id)?'Ta bort':'Spara')+' '+escape(r.name)+' som favorit" aria-pressed="'+favorites.includes(r.id)+'">'+(favorites.includes(r.id)?'★':'☆')+'</button>'+coupon+'<div class="identity"><span class="avatar" aria-hidden="true">'+escape(r.initial)+'</span><div><h3>'+escape(r.name)+'</h3><div class="type">'+escape(r.type)+'</div></div></div></div><div class="cardbody"><span class="badge '+statusClass+'">'+escape(status)+'</span>'+body+'</div><div class="cardmeta"><span>'+escape(r.hours||r.address)+'</span><span class="price">'+(price?price+' kr':'')+'</span></div><div class="cardactions">'+button+(r.phone?'<a class="btn" href="tel:'+escape(r.phone.replace(/[^+\d]/g,''))+'" aria-label="Ring '+escape(r.name)+'">Ring</a>':'')+'</div></article>';
}
function openMenu(id){const r=data.restaurants.find(r=>r.id===id),m=menuFor(r);$('#dialogTitle').textContent=r.name+' · v.'+week(selected).week;let content='';if(m){content=Object.entries(m.days).map(([day,d])=>'<section class="weeksection '+(day===days[weekday(selected)]?'selected':'')+'"><h3>'+day+'</h3>'+closingNotice(d)+d.dishes.map(t=>'<p>'+escape(t)+'</p>').join('')+(d.dessert?'<div class="dessert"><b>Efterrätt & fika</b>'+escape(d.dessert)+'</div>':'')+'</section>').join('')+(m.vegetarian?'<p class="dialognote"><b>Vegetariskt:</b> '+escape(m.vegetarian)+'</p>':'');}
 if(pictureCurrent(r)){content+='<p class="dialognote">Zooma med två fingrar på mobilen.</p>'+picturesFor(r).filter(src=>/^images\/[a-zA-Z0-9_.-]+$/.test(src)).map((src,i)=>'<img class="menuimage" src="./'+src+'" alt="'+escape(r.name)+'s meny, bild '+(i+1)+'">').join('');}content+='<p class="dialognote"><a href="'+escape(facebookPage(r)||safeURL(r.source))+'" target="_blank" rel="noopener noreferrer">'+(facebookPage(r)?'Restaurangens Facebook-sida':'Originalkälla')+' ↗</a></p>';if((current(r)||pictureCurrent(r))&&(r.upcomingPostUrl||r.postUrl))content+='<p class="dialognote"><a href="'+escape(safeURL(m===r.upcomingMenu?r.upcomingPostUrl||r.postUrl:r.postUrl))+'" target="_blank" rel="noopener noreferrer">Visa menyinlägget ↗</a></p>';$('#dialogBody').innerHTML=content;$('#dialog').showModal();}
$('#close').onclick=()=>$('#dialog').close();document.addEventListener('click',event=>{const b=event.target.closest('button');if(!b)return;if(b.dataset.copyfb){const r=data?.restaurants.find(x=>x.id===b.dataset.copyfb),url=r?facebookPage(r):'';if(url){const write=navigator.clipboard?.writeText?.(url);if(write)write.then(()=>{b.textContent='Länk kopierad ✓'}).catch(()=>window.prompt('Kopiera Facebook-sidans adress:',url));else window.prompt('Kopiera Facebook-sidans adress:',url)}return}if(b.dataset.date){selected=b.dataset.date;render()}if(b.dataset.menu)openMenu(b.dataset.menu);if(b.dataset.star){const id=b.dataset.star;favorites=favorites.includes(id)?favorites.filter(x=>x!==id):[...favorites,id];try{localStorage.setItem('lunch-favorites',JSON.stringify(favorites))}catch{}render()}});
$('#search').oninput=render;$('#couponFilter').onclick=()=>{couponOnly=!couponOnly;$('#couponFilter').classList.toggle('on',couponOnly);$('#couponFilter').setAttribute('aria-pressed',couponOnly);render()};$('#favoriteFilter').onclick=()=>{favoriteOnly=!favoriteOnly;$('#favoriteFilter').classList.toggle('on',favoriteOnly);$('#favoriteFilter').setAttribute('aria-pressed',favoriteOnly);render()};
async function load(){if(busy)return;busy=true;$('#reload').disabled=true;try{let incoming;const sources=['https://raw.githubusercontent.com/DometicTidaholm/Dometic-App-Portal/main/apps/lunchkollen/data.json?v='+Math.floor(Date.now()/60000),'./data.json?v='+Math.floor(Date.now()/60000)];for(const source of sources){try{const response=await fetch(source,{cache:'no-store',signal:AbortSignal.timeout(15000)});if(!response.ok)continue;const candidate=await response.json();if(Array.isArray(candidate.restaurants)){incoming=candidate;break}}catch{}}if(!incoming)throw Error();data=incoming;render()}catch{$('#updated').textContent='Kunde inte hämta senaste versionen. Försök igen.';if(!data)$('#grid').innerHTML='<p class="empty">Menyerna kunde inte laddas. Tryck på ”Läs om”.</p>';}finally{busy=false;$('#reload').disabled=false}}
$('#reload').onclick=load;render();load();setInterval(()=>{if(!document.hidden)load()},900000);document.addEventListener('visibilitychange',()=>{if(!document.hidden)load()});
