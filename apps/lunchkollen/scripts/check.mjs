import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {restaurants} from './restaurants.mjs';
import {isoWeek,parseMenu,parseFacebookPost,facebookImageUrls,facebookPostLinks,fetchWebsiteMenu} from './sources.mjs';

// Ehn’s week 50 post had an invisible space after the Tuesday colon.
const monday=['Pannbiff med skysås','Alaskafilé med örtsås'];
const tuesday=['Stekt fläsk med raggmunk','Sej med spenatsås','Pasta med ost och skinksås'];
const wednesday=['Kyckling-gratäng','Stekt strömming'];
const ehns=['Lunchmeny vecka 50','Måndag:',...monday,'Tisdag:\u200B',...tuesday,'Onsdag:',...wednesday];
const expectedDays={
 Måndag:{dishes:monday,dessert:''},
 Tisdag:{dishes:tuesday,dessert:''},
 Onsdag:{dishes:wednesday,dessert:''}
};
assert.deepEqual(parseMenu(ehns.join('\n'))?.days,expectedDays);
for(const space of ['&#8203;','&#x200B;','&ZeroWidthSpace;']){
 const html=ehns.join('<br>').replace('\u200B',space).replace('vecka 50','vecka'+space+' 50');
 const post=parseFacebookPost(html);
 assert.equal(post.week,50);
 assert.deepEqual(post.menu?.days,expectedDays);
}

// Ehn's week 51 post put the reason for an early closing on a separate line.
const lunch=['Stekt fläsk med morotspannkaka alt. löksås','Krämig Laxpasta med spenat och dill'];
const earlyClose=parseFacebookPost([
 'Lunchmeny vecka 51','Tisdag:&#8203;','Idag stänger vi 12:45',
 'på grund av att Svenska tändsticks har abonnerat för Julbuffé',...lunch,
 'Onsdag:',...wednesday
].join('<br>'));
assert.deepEqual(earlyClose.menu.days.Tisdag,{dishes:lunch,dessert:'',closingTime:'12:45'});
assert.deepEqual(earlyClose.menu.days.Onsdag,expectedDays.Onsdag);
const alternate=parseMenu([
 'Meny v.51','Måndag','Vi stänger kl. 13.00 p.g.a. bokning','Julbuffé','Dessert: Kaka',
 'Tisdag','Stänger kl 12:45'
].join('\n'));
assert.deepEqual(alternate.days.Måndag,{dishes:['Julbuffé'],dessert:'Dessert: Kaka',closingTime:'13:00'});
assert.deepEqual(alternate.days.Tisdag,{dishes:[],dessert:'',closingTime:'12:45'});

// Preserve dates, line breaks, shared dishes and dessert in short weeks.
const dated=parseMenu([
 'Lunchmeny v.51 2026',
 '\uFEFF  TORSDAG\u00A017/12 :\u2060','Ärtsoppa',
 'Fre\u200Bdag 18.12','Fisk med potatis',
 'Veckans vegetariska: Lasagne','Fredagsfika: Saffranskaka'
].join('\r\n'));
assert.deepEqual(dated?.days,{
 Torsdag:{dishes:['Ärtsoppa'],dessert:''},
 Fredag:{dishes:['Fisk med potatis'],dessert:'Saffranskaka'}
});
assert.equal(dated.vegetarian,'Lasagne');
assert.equal(dated.year,2026);
assert.equal(parseMenu('Meny v.50\nMåndag:\nPannbiff\nTisdag: se separat meny'),null);

const coupons=['jives','ehns','lafamiglia','thaipalatset','eddies','fyran'];
assert.deepEqual(restaurants.slice(0,6).map(r=>r.id),coupons);
assert.equal(new Set(restaurants.map(r=>r.id)).size,restaurants.length);
const data=JSON.parse(await readFile(new URL('../data.json',import.meta.url)));
assert.deepEqual(data.restaurants.map(r=>r.id),restaurants.map(r=>r.id));
for(const list of [restaurants,data.restaurants]){
 assert.deepEqual(list.filter(r=>r.coupon).map(r=>r.id),coupons);
 const sushi=list.find(r=>r.id==='sushinara');
 assert.equal(sushi?.coupon,false);
 assert.equal(sushi.daily,false);
 assert.ok(!Object.hasOwn(sushi,'couponNote'));
}

// Reject leaked day headings before a refresh can publish them, including next week's menus.
const dayHeading=/^(?:måndag|tisdag|onsdag|torsdag|fredag|lördag|söndag)(?:\s*\d{1,2}[./-]\d{1,2})?\s*:?$/iu;
for(const r of data.restaurants){
 for(const menu of [r.menu,r.upcomingMenu]){
  if(!menu)continue;
  for(const [day,section] of Object.entries(menu.days)){
   for(const dish of section.dishes){
    assert.doesNotMatch(dish.replace(/\p{Cf}/gu,'').trim(),dayHeading,r.name+' v.'+menu.week+' '+day+' har en dagsrubrik som maträtt: '+dish);
   }
  }
 }
}
assert.deepEqual(isoWeek('2027-01-01'),{year:2026,week:53});
assert.equal(parseMenu('Lunchmeny v.44\nMåndag\nRätt ett\nTisdag\nRätt två').week,44);
const client=await readFile(new URL('../app.js',import.meta.url),'utf8');
new Function(client);
assert.ok(!client.includes('openai'));
assert.ok(!client.includes('chatgpt.site'));
assert.ok(!client.includes('data-edit'));
assert.ok(!client.includes('manual'));
const index=await readFile(new URL('../index.html',import.meta.url),'utf8');
assert.doesNotMatch(index,/Sushi Nära[^.]*kupong/i);
console.log('Menyer, restaurangordning, kuponger och klient kontrollerade för '+restaurants.length+' restauranger');

const pictures=facebookImageUrls('<img class="scaledImage" src="https://scontent.xx.fbcdn.net/cover.jpg" alt="May be an image of sushi and text"><img class="scaledImage" src="https://scontent.xx.fbcdn.net/menu.jpg" alt="May be an image of text">');assert.equal(pictures[0].url,'https://scontent.xx.fbcdn.net/menu.jpg');

// Public post discovery supports regular, escaped and pfbid links without crossing pages.
assert.deepEqual(facebookPostLinks('https://www.facebook.com/ehnskok/posts/pfbidA1234567890/', 'ehnskok'), ['https://www.facebook.com/ehnskok/posts/pfbidA1234567890/']);
assert.deepEqual(facebookPostLinks('href="https:\\/\\/www.facebook.com\\/ehnskok\\/posts\\/123456789012/"', 'ehnskok'), ['https://www.facebook.com/ehnskok/posts/123456789012/']);
assert.deepEqual(facebookPostLinks('https://www.facebook.com/otherpage/posts/123456789012/', 'ehnskok'), []);
assert.ok(client.includes('Visa Facebook-sidan')&&client.includes('facebookPage(r)')&&client.includes('Kopiera sidlänken'));

const helliden={id:'helliden',daily:true,source:'https://hellidensslott.se/veckans-lunch/'};
const sampleHtml='<h3>Meny vecka 44</h3><p>Måndag:</p><p>Kyckling med potatis</p><p>Tisdag:&#8203;</p><p>Fisk med ris</p>';
const mock=async url=>{
 if(!url.includes('/wp-json/'))throw Error('Testad webbstörning');
 return new Response(JSON.stringify([{content:{rendered:sampleHtml}}]),{status:200,headers:{'content-type':'application/json'}});
};
const recovered=await fetchWebsiteMenu(helliden,'2026-10-26T13:00:00.000Z',mock,{year:2026,week:44});
assert.equal(recovered.state,'parsed');
assert.equal(recovered.fetchSource,'WordPress-API');
assert.equal(recovered.menu?.week,44);
assert.deepEqual(recovered.menu.days.Måndag.dishes,['Kyckling med potatis']);
assert.deepEqual(recovered.menu.days.Tisdag.dishes,['Fisk med ris']);
const staleHtml=sampleHtml.replace('vecka 44','vecka 43');
const stale=await fetchWebsiteMenu(helliden,'2026-10-26T13:00:00.000Z',async url=>
 url.includes('/wp-json/')?Response.json([{content:{rendered:staleHtml}}]):new Response(staleHtml),
 {year:2026,week:44});
assert.equal(stale.state,'unavailable');
assert.equal(stale.menu,null);
console.log('Helliden WordPress-fallback och veckokontroll testade');
