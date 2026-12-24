import {money,quote,rates,schedule,today,escapeHTML as e} from './domain.js?v=5b10a8c017';
const $=(s,root=document)=>root.querySelector(s);
const $$=(s,root=document)=>[...root.querySelectorAll(s)];
const main=$('#main');
let appSaving=false;
let services=[],serviceNotes={},help=[],updates=[],filter='All',route=currentRoute(),calcWeeks=2,appStep=0,appData={},appFiles={},records=[],currentRecord=null,toastTimer;
const pageTitles={'/':'Lending & IT Consulting','/lending':'Avesta Lending','/it':'Avesta Consulting','/calculator':'Loan Calculator','/how-it-works':'How It Works','/currency':'Currency Converter','/apply':'Loan Application','/about':'About Avesta','/contact':'Contact','/portal':'Private Portal','/privacy':'Privacy','/terms':'Terms','/complaints':'Complaints'};
const lendingPaths=['/lending','/how-it-works','/calculator','/currency','/apply'];
const icon=(name)=>{const paths={clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',check:'<path d="M5 12l4 4L19 6"/>',phone:'<path d="M7 3H4v5c0 7 5 12 12 12h5v-3l-5-2-2 2c-3-1-6-4-7-7l2-2z"/>',mail:'<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 6 9 7 9-7"/>',pin:'<path d="M20 10c0 6-8 11-8 11S4 16 4 10a8 8 0 0 1 16 0z"/><circle cx="12" cy="10" r="2.5"/>',shield:'<path d="m12 3 8 3v5c0 5-4 9-8 10-4-1-8-5-8-10V6z"/><path d="m8 12 3 3 5-6"/>',file:'<path d="M14 3H5v18h14V8zM14 3v5h5M8 12h8M8 16h6"/>',tech:'<rect x="3" y="3" width="18" height="13" rx="2"/><path d="M8 21h8M12 16v5"/>'};return `<span class="icon" aria-hidden="true"><svg viewBox="0 0 24 24">${paths[name]||paths.check}</svg></span>`;};
const head=(eyebrow,title,subtitle)=>`<section class="page-head"><div class="wrap"><div class="eyebrow">${eyebrow}</div><h1>${title}</h1>${subtitle?`<p>${subtitle}</p>`:''}</div></section>`;
const cta=(title,text,label='/apply',button='Apply for a loan')=>`<div class="cta"><div><h2>${title}</h2><p>${text}</p></div><a class="button" href="${label}">${button}</a></div>`;
/* One of the two artworks, as WebP with a JPEG fallback at three widths.
   width and height are always stated so the row keeps its height while the
   picture is still arriving — on a slow connection the alternative is the
   text jumping under the reader's eye. `eager` only for the one above the
   fold; everything else waits until it is near the viewport. */
const artFigure=(name,alt,w,h,{badge='',tilt=true,zoom=false,accent='',eager=false}={})=>{
 const set=(s,ns)=>ns.map(n=>`/assets/avesta/img/${name}-${n}.${s} ${n}w`).join(', ');
 /* The first source caps a phone at the 840 rendition. A three-times screen
    asking honestly for 92vw of a 390px viewport wants about 1080 device
    pixels and would take the 1120 file — 41 kB instead of 25 kB, on exactly
    the connections least able to afford it, for a decorative photograph
    nobody will pixel-peep. The cap is the point of <picture> media. */
 const pic=`<picture>
   <source type="image/webp" media="(max-width:700px)" srcset="${set('webp',[560,840])}" sizes="92vw">
   <source type="image/jpeg" media="(max-width:700px)" srcset="${set('jpg',[560,840])}" sizes="92vw">
   <source type="image/webp" srcset="${set('webp',[560,840,1120])}" sizes="46vw">
   <img src="/assets/avesta/img/${name}-840.jpg" srcset="${set('jpg',[560,840,1120])}" sizes="46vw"
        width="${w}" height="${h}" alt="${e(alt)}" decoding="async"
        loading="${eager?'eager':'lazy'}"${eager?' fetchpriority="high"':''}></picture>`;
 const inner=zoom?`<div class="art-zoom">${pic}</div>`:pic;
 return `<figure class="art-figure${accent?' '+accent:''}">${
   tilt?`<div class="art-tilt">${inner}${badge}</div>`:`${inner}${badge}`
 }</figure>`;
};
/* The lowest published rate, taken from rates.json rather than written out,
   so the figure on the picture cannot drift from the one in the calculator. */
const lowestRate=()=>Math.min(...Object.values(rates));
/* Short notices for the home page, from updates.json.
   Two rules keep this from becoming a liability. It renders nothing when
   there is nothing to say, and it hides itself once the newest notice is
   older than the file's _staleAfterDays — a lender showing "latest news"
   from half a year ago looks abandoned, which is worse than showing none. */
function freshUpdates(file){
 if(!file||!Array.isArray(file.updates))return [];
 const days=Number(file._staleAfterDays)>0?Number(file._staleAfterDays):120;
 const cutoff=Date.now()-days*86400000;
 return file.updates
  .filter(u=>u&&u.title&&u.date&&!Number.isNaN(Date.parse(u.date)))
  .sort((a,b)=>Date.parse(b.date)-Date.parse(a.date))
  .filter(u=>Date.parse(u.date)>=cutoff)
  .slice(0,3);
}
const updateDate=iso=>new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'long',year:'numeric',timeZone:'Africa/Lusaka'}).format(new Date(iso+'T12:00:00Z'));
function updatesStrip(){
 if(!updates.length)return '';
 /* data-av-fresh: the one block on the public site whose content depends on
    when you look at it — freshUpdates() drops anything older than the file's
    _staleAfterDays against Date.now(). scripts/build-prerender.mjs removes
    this section from the server-rendered copy, because a prerender is made
    once and served for weeks: an update that expired yesterday would keep
    appearing to anyone whose JavaScript had not arrived yet. The strip is
    below the fold, and render() puts the correct one in on hydration. */
 return `<section class="section soft" data-hometab="Latest" data-av-fresh><div class="wrap"><div class="section-head"><div><div class="eyebrow">Latest from Avesta</div><h2>What has changed.</h2></div></div><div class="update-grid">${
  updates.map(u=>`<article class="update-card"><time datetime="${e(u.date)}">${e(updateDate(u.date))}</time><h3>${e(u.title)}</h3>${u.body?`<p>${e(u.body)}</p>`:''}${u.href?`<a class="link" href="${e(u.href)}">${e(u.label||'Read more')}</a>`:''}</article>`).join('')
 }</div></div></section>`;
}
/* One office, so the bank-style branch locator becomes a plain "here is where
   we are and how to reach us" band. */
const findUs=()=>`<section class="find-band"><div class="wrap"><div class="find-grid"><div><div class="eyebrow gold">Find us</div><h2>House No. 3, Thom Avenue</h2><p>Kansenshi, Ndola, Zambia · Monday to Saturday, 08:00&ndash;17:00</p></div><div class="find-actions"><a class="button" href="https://maps.google.com/?q=Thom+Avenue+Kansenshi+Ndola" target="_blank" rel="noopener noreferrer">Get directions</a><a class="button outline light" href="https://wa.me/260971013108" target="_blank" rel="noopener noreferrer">Message on WhatsApp</a><a class="button outline light" href="/contact">All contact details</a></div></div></div></section>`;
const artBadge=(label,value)=>`<div class="art-badge"><span>${e(label)}</span><strong>${e(value)}</strong></div>`;
function toast(text){$('#toast').textContent=text;$('#toast').classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('#toast').classList.remove('show'),5000);}
function currentRoute(){return '/'+(new URLSearchParams(location.search).get('page')||'');}
function hostedURL(path){
 const u=new URL(path,location.origin);
 const legacy={'/apply':'/apply.php','/portal':'/login.php','/rates':'/legal.php?p=rates','/privacy':'/legal.php?p=privacy','/terms':'/legal.php?p=terms','/complaints':'/legal.php?p=complaints'};
 if(legacy[u.pathname]){
  /* Carry the query and the hash across. This used to return the bare
     mapped path, which silently dropped both: the route-first home page
     links to /apply?cat=<category> so the form can open on the applicant's
     own document list, and every one of those links arrived as a plain
     /apply.php with the choice thrown away. Keys the target already has
     win, so a crafted ?p= cannot rewrite /rates into another legal page. */
  const t=new URL(legacy[u.pathname],location.origin);
  u.searchParams.forEach((v,k)=>{if(!t.searchParams.has(k))t.searchParams.set(k,v);});
  return t.pathname+t.search+u.hash;
 }
 if(pageTitles[u.pathname])return '/index.php'+(u.pathname==='/'?'':'?page='+encodeURIComponent(u.pathname.slice(1)))+u.hash;
 return path;
}
function mapLinks(){document.querySelectorAll('a[href]').forEach(a=>{const raw=a.getAttribute('href');if(raw.startsWith('/')&&!raw.startsWith('//'))a.setAttribute('href',hostedURL(raw));});}
function navigate(path,push=true){const target=hostedURL(path);if(!target.startsWith('/index.php')){location.assign(target);return;}if(target===location.pathname+location.search+location.hash)return;if(push)history.pushState({},'',target);route=currentRoute();render();window.scrollTo({top:0,behavior:'instant'});main.focus({preventScroll:true});}
document.addEventListener('click',ev=>{if(ev.defaultPrevented||ev.button>0)return;const a=ev.target.closest('a');if(!a||ev.ctrlKey||ev.metaKey||ev.shiftKey||ev.altKey||a.target||a.hasAttribute('download'))return;const u=new URL(a.href);if(u.origin!==location.origin)return;const mapped=new URL(hostedURL(u.pathname+u.search+u.hash),location.origin);if(mapped.pathname==='/index.php'){ev.preventDefault();const path='/'+(mapped.searchParams.get('page')||'');if(path===route&&mapped.hash){document.getElementById(mapped.hash.slice(1))?.scrollIntoView({behavior:'smooth'});return;}navigate(path+mapped.hash);}});
window.addEventListener('popstate',()=>{route=currentRoute();render();});
$('.menu-toggle').addEventListener('click',()=>{const open=$('.menu-toggle').getAttribute('aria-expanded')!=='true';$('.menu-toggle').setAttribute('aria-expanded',String(open));$('.menu-toggle').setAttribute('aria-label',open?'Close navigation':'Open navigation');$('#mobile-nav').hidden=!open;});
document.addEventListener('keydown',ev=>{if(ev.key==='Escape'){$('#mobile-nav').hidden=true;$('.menu-toggle').setAttribute('aria-expanded','false');}});
$('.dialog-close').addEventListener('click',()=>$('#dialog').close());
$('#dialog').addEventListener('click',ev=>{if(ev.target===$('#dialog'))$('#dialog').close();});
$('#year').textContent=new Date().getFullYear();
function shell(){
 document.dispatchEvent(new CustomEvent('avesta:route',{detail:{route}}));
 document.title=(pageTitles[route]||'Page not found')+' · Avesta Enterprises';
 $$('.desktop-nav a').forEach(a=>{const active=new URL(a.href).searchParams.get('page')===route.slice(1) || a.getAttribute('href')===route||(a.dataset.nav==='lending'&&lendingPaths.includes(route));a.classList.toggle('active',active);if(active)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');});
 $('#mobile-nav').hidden=true;$('.menu-toggle').setAttribute('aria-expanded','false');
 $('#subnav').innerHTML=lendingPaths.includes(route)?`<nav class="subnav" aria-label="Lending navigation"><div class="wrap">${[['/lending','Overview'],['/how-it-works','How it works'],['/calculator','Loan calculator'],['/currency','Currency converter'],['/apply','Apply now']].map(([p,label])=>`<a href="${p}" class="${route===p?'active':''}" ${route===p?'aria-current="page"':''}>${label}</a>`).join('')}</div></nav>`:'';
}
/* The three ways to borrow, as the home page says them.
 *
 * The documents here are the human labels from categories.json's
 * documentLabels, and tests/home-routes.test.mjs fails the build if this
 * table and that file ever disagree. They are written out rather than
 * fetched so they are in the prerendered HTML: an applicant on an expensive
 * phone connection should see their own list without waiting for a second
 * request, and a search engine should be able to read it.
 *
 * `key` is the category the application will preselect. Nothing here may
 * name a category that categories.json does not have. */
const ROUTES = [
  {
    key: 'company_employee',
    n: '01',
    featured: true,
    title: 'My employer is signed up with Avesta',
    blurb: 'Repayments come off your salary before you are paid. Nothing to remember, nothing to transfer.',
    docs: ['NRC, front', 'NRC, back', 'Your latest payslip'],
    note: 'No security taken, and no bank statement — your employer confirms the job and deducts at payroll.'
  },
  {
    key: 'employed',
    n: '02',
    featured: false,
    title: 'I have a job, my employer is not',
    blurb: 'You are formally employed and can show it. You repay Avesta directly, by cash, transfer or mobile money.',
    docs: ['NRC, front', 'NRC, back', 'Your latest payslip', 'Bank statement, 3 months'],
    note: 'No security required.'
  },
  {
    key: 'self_employed',
    n: '03',
    featured: false,
    title: 'I work for myself',
    blurb: 'No payslip to show, so you qualify on what you can put up instead.',
    docs: ['NRC, front', 'NRC, back', 'Bank statement, 3 months'],
    note: 'Security required: at least one item, with a description or a photograph.'
  }
];

/* `level` is the heading level for each card's title. On the home page the
   cards sit directly under the h1 and are h2. Inside a section that has its
   own h2 — lending, how-it-works — they are h3, or a screen reader hears
   three headings at the same rank as the section that contains them. */
function routeCards(level = 2){
  const h = 'h' + level;
  return ROUTES.map(r => `<article class="route-card${r.featured ? ' featured' : ''}" data-route="${r.key}">`
    + `<div class="route-top"><span>Route ${r.n}</span></div>`
    + `<${h}>${r.title}</${h}>`
    + `<p class="route-blurb">${r.blurb}</p>`
    + `<div class="route-docs-label">Bring</div>`
    + `<ul class="route-docs">${r.docs.map(d => `<li>${d}</li>`).join('')}</ul>`
    + `<p class="route-note">${r.note}</p>`
    + `<a class="route-start" href="/apply?cat=${r.key}">Start this route</a>`
    + `</article>`).join('');
}

/* The two arms of the business, as the front page says them.
 *
 * Avesta is one company doing two things, and the home page is the only
 * place a visitor has not yet told us which one they came for. It used to
 * guess: three borrower routes filling the hero and IT Consulting reduced
 * to a green strip underneath. That is a fine lending page and a poor
 * front door, so the routes went to /lending and these took their place.
 *
 * Concrete on purpose, the same way the route cards are. "Financial
 * solutions tailored to you" tells a person nothing; "1 to 8 weeks, from
 * 15% flat, the cost written down before you sign" tells them whether to
 * click. Each line below is something Avesta actually does. */
const ARMS = [
  { key: 'lending', eyebrow: 'Avesta Lending',
    title: 'Short-term money, with the cost written down first.',
    blurb: 'Borrow over 1 to 8 weeks. You see the amount, the interest and every repayment date before you commit to anything.',
    points: ['Flat interest, applied once and never compounded',
             'Three ways to qualify — employed, check-off, or self-employed',
             'A person reads every application'],
    cta: 'Explore lending', href: '/lending' },
  { key: 'it', eyebrow: 'Avesta Consulting',
    title: 'Technology fixed, and explained in words you can repeat.',
    blurb: 'Repairs, networks and Wi-Fi, printers, websites, data, CCTV and cybersecurity. Remote across Zambia, on site by arrangement.',
    points: ['Homes and small businesses, not just big accounts',
             'You are told what was wrong and what was done',
             'Free practical help guide, no call needed'],
    cta: 'Explore IT services', href: '/it' }
];

function armCards(){
  return ARMS.map(a => `<article class="arm-card" data-arm="${a.key}">`
    + `<div class="eyebrow">${a.eyebrow}</div>`
    + `<h2>${a.title}</h2>`
    + `<p class="arm-blurb">${a.blurb}</p>`
    + `<ul class="arm-points">${a.points.map(p => `<li>${p}</li>`).join('')}</ul>`
    + `<a class="arm-go" href="${a.href}">${a.cta}</a>`
    + `</article>`).join('');
}

/* The routes as a standalone section, for the pages a borrower reaches
   without passing the home page — from the navigation, a search result or a
   forwarded link. Those are most of them, and until now every one of those
   arrivals met "Start an application" with no idea what to bring.
   The honesty line is not a parameter. Wherever the site invites somebody to
   start a route, it says in the same breath that starting is not approval. */
/* Every term that is on sale, in words, written from rates.json.
   It used to be typed out: "15% for 1 week, 20% for 2 weeks, 25% for 3 weeks
   and 30% for 4 weeks". Eight weeks at 55% opened for sale on 28 November
   2026 and was never added here, so for a fortnight the page answered "how is
   interest calculated?" without mentioning the longest and most expensive
   term Avesta offers. check-rates.mjs validates the numbers that are quoted;
   nothing can check for one that is missing, so it is generated instead. */
function rateSentence(){
  const parts = Object.keys(rates).map(Number).sort((a, b) => a - b)
    .map(w => `${rates[w]}% for ${w} ${w === 1 ? 'week' : 'weeks'}`);
  return parts.length < 2 ? parts.join('')
    : parts.slice(0, -1).join(', ') + ' and ' + parts[parts.length - 1];
}

function routeSection({eyebrow, heading, intro, footNote = '', soft = false}){
  return `<section class="section${soft ? ' soft' : ''}" id="routes"><div class="wrap">`
    + `<div class="section-head"><div><div class="eyebrow">${eyebrow}</div>`
    + `<h2>${heading}</h2></div><p>${intro}</p></div>`
    + `<div class="route-grid">${routeCards(3)}</div>`
    + `<div class="route-foot">${footNote ? `<p class="route-cost">${footNote}</p>` : ''}`
    + `<p class="route-honest">Starting a route is not approval. A person at `
    + `Avesta reads every application.</p></div>`
    + `</div></section>`;
}

function home(){return `
<section class="hero" data-backdrop="home"><div class="wrap"><div class="hero-grid stacked">
 <div class="hero-copy"><div class="eyebrow">One company, two kinds of help</div><h1>Which did you come for?</h1><p>Avesta lends money and Avesta fixes technology. Same small team, same office in Kansenshi, and in both cases you are told the cost and the catch before you agree to anything.</p></div>
 <div class="arm-grid">${armCards()}</div>
 <div class="route-foot"><p class="route-cost">Borrowing? <a href="/calculator">Work the cost out on the calculator</a> — 15% for one week up to 55% for eight, flat, never compounded.</p><p class="route-honest">Starting an application is not approval. A person at Avesta reads every one.</p></div>
 <div class="trust-row"><div><strong>Clear</strong> Terms and costs up front</div><div><strong>Local</strong> Head office in Kansenshi, Ndola</div><div><strong>Flexible</strong> Support that fits your needs</div></div></div></section>
<section class="section" data-hometab="About"><div class="wrap"><div class="art-band">${
 artFigure('sculpture','A sculpted letter A in Avesta green with a brushed gold band across it, standing on pale stone',1120,896,
   {badge:artBadge('Flat interest from',lowestRate()+'%'),eager:true})
}<div><div class="eyebrow">One company. Two ways to help.</div><h2>Built in Ndola, for the way Zambia actually works.</h2><p style="margin-top:18px">Lending with the cost written down before you sign, and IT support that explains the problem in words you can repeat to somebody else. Both run by the same small team, from the same office in Kansenshi.</p><div class="stat-strip" style="margin-top:30px"><div><strong>${lowestRate()}%</strong><span>Lowest flat rate, on a one-week loan</span></div><div><strong>1–${Math.max(...Object.keys(rates).map(Number))}</strong><span>Week terms to choose from</span></div><div><strong>2</strong><span>Divisions, one local team</span></div><div><strong class="word">Mon–Sat</strong><span>08:00–17:00, Kansenshi, Ndola</span></div></div></div></div></div></section>
${updatesStrip()}
<section class="section" data-hometab="Start here"><div class="wrap"><div class="section-head"><div><div class="eyebrow">Start with what you need</div><h2>Good decisions start with clarity.</h2></div><p>Compare your options, ask a question, or take the first step. We’re here to help.</p></div><div class="card-grid"><article class="card">${icon('file')}<h3>Understand your loan</h3><p>See the process, documents and published terms before you apply.</p><a class="link" href="/how-it-works">How lending works</a></article><article class="card">${icon('clock')}<h3>Plan your repayments</h3><p>Choose an amount and term to see the full cost and repayment schedule.</p><a class="link" href="/calculator">Use the calculator</a></article><article class="card">${icon('tech')}<h3>Solve a technology problem</h3><p>Find the right service or try our practical IT help guide.</p><a class="link" href="/it#help">Find IT help</a></article></div></div></section>
${demoCards()}
<section class="section soft"><div class="wrap"><div class="section-head"><div><div class="eyebrow">Two sides of Avesta</div><h2>Whichever one you came for.</h2></div></div>${rotator()}</div></section>
${findUs()}`;}
const adverts=[
 ['Avesta Lending','lending','Short-term finance, clearly explained.','Borrow for 1 to 8 weeks with flat interest of 15% to 55%. The amount, the cost and the repayment dates are stated before you commit.','/lending','Explore lending'],
 ['Avesta Consulting','it','Less downtime. More doing.','Repairs, networks and Wi-Fi, printers, websites, data, CCTV and cybersecurity. Remote across Zambia, on-site by arrangement.','/it','Explore IT services'],
 ['G.I.T Software','software','Tools we built, free to download.','Asset tracking, device health monitoring and more, built in Ndola for Zambian businesses.','/downloads.php','See the downloads'],
];
function rotator(){return `<div data-av-rotator aria-roledescription="carousel" aria-label="What Avesta offers">${adverts.map(([eyebrow,kind,head,body,href,label],i)=>`<a class="av-slide-${kind} " data-av-slide data-av-current="${i===0}" href="${href}"><span class="av-slide-eyebrow">${eyebrow}</span><h3 class="av-slide-head">${head}</h3><p class="av-slide-body">${body}</p><span class="link">${label}</span></a>`).join('')}<div class="av-rotator-controls"><button type="button" data-av-prev aria-label="Previous advert"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 18-6-6 6-6"/></svg></button><button type="button" data-av-next aria-label="Next advert"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg></button><div class="av-rotator-dots">${adverts.map((a,i)=>`<button type="button" data-av-dot aria-current="${i===0}" aria-label="Show advert ${i+1} of ${adverts.length}"></button>`).join('')}</div></div></div>`;}
const scenes=[
 'Choose your amount and term. Flat interest, 15% for one week up to 30% for four — the calculator shows the total before you start.',
 'Apply online with your NRC, your income details and the documents listed on the checklist.',
 'Avesta assesses the application and confirms the amount, cost and dates in writing. An application is not an approval.',
 'Once the agreement is signed, funds go out by cash, bank transfer or mobile money, and you repay on the dates you agreed.',
];
function explainer(){return `<div data-av-explainer><div class="av-stage"><svg viewBox="0 0 640 360" role="img" aria-label="An illustration of the four steps of an Avesta loan application"><defs><linearGradient id="av-g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#d98e3b"/><stop offset="1" stop-color="#f0bd81"/></linearGradient></defs><rect x="246" y="38" width="148" height="284" rx="22" fill="#0e2a22" stroke="rgba(255,255,255,.28)" stroke-width="2"/><rect x="258" y="58" width="124" height="244" rx="10" fill="#14382d"/>
<g class="av-scene av-scene-1"><rect x="274" y="84" width="92" height="12" rx="6" fill="rgba(255,255,255,.35)"/><rect x="274" y="112" width="92" height="44" rx="8" fill="url(#av-g)"/><text x="320" y="141" text-anchor="middle" font-family="Georgia,serif" font-size="22" fill="#14382d">K 4,000</text><rect x="274" y="170" width="42" height="26" rx="13" fill="rgba(255,255,255,.18)"/><rect x="324" y="170" width="42" height="26" rx="13" fill="url(#av-g)"/><text x="345" y="188" text-anchor="middle" font-size="13" fill="#14382d">4w</text><rect x="274" y="214" width="92" height="10" rx="5" fill="rgba(255,255,255,.22)"/><rect x="274" y="232" width="64" height="10" rx="5" fill="rgba(255,255,255,.22)"/></g>
<g class="av-scene av-scene-2"><rect x="274" y="84" width="92" height="10" rx="5" fill="rgba(255,255,255,.3)"/><rect x="274" y="106" width="92" height="22" rx="6" fill="rgba(255,255,255,.12)"/><rect x="274" y="136" width="92" height="22" rx="6" fill="rgba(255,255,255,.12)"/><rect x="274" y="166" width="92" height="22" rx="6" fill="rgba(255,255,255,.12)"/><rect x="274" y="198" width="92" height="52" rx="8" fill="none" stroke="url(#av-g)" stroke-width="2" stroke-dasharray="6 5"/><path d="M308 228h24M320 216v24" stroke="url(#av-g)" stroke-width="2.5" stroke-linecap="round"/><rect x="274" y="262" width="92" height="24" rx="12" fill="url(#av-g)"/></g>
<g class="av-scene av-scene-3"><circle cx="320" cy="140" r="38" fill="none" stroke="url(#av-g)" stroke-width="3"/><path d="m303 140 11 11 23-24" stroke="url(#av-g)" stroke-width="4" fill="none" stroke-linecap="round" stroke-linejoin="round"/><rect x="274" y="196" width="92" height="9" rx="4.5" fill="rgba(255,255,255,.3)"/><rect x="274" y="212" width="74" height="9" rx="4.5" fill="rgba(255,255,255,.22)"/><rect x="274" y="228" width="84" height="9" rx="4.5" fill="rgba(255,255,255,.22)"/><path d="M280 262c14-10 28-10 42 0s28 10 42 0" stroke="url(#av-g)" stroke-width="2.5" fill="none" stroke-linecap="round"/></g>
<g class="av-scene av-scene-4"><rect x="268" y="96" width="104" height="66" rx="10" fill="url(#av-g)"/><text x="320" y="137" text-anchor="middle" font-family="Georgia,serif" font-size="21" fill="#14382d">K 5,200</text><circle cx="292" cy="206" r="17" fill="rgba(255,255,255,.16)"/><circle cx="320" cy="206" r="17" fill="rgba(255,255,255,.16)"/><circle cx="348" cy="206" r="17" fill="rgba(255,255,255,.16)"/><path d="M286 206h12M314 206h12M342 206h12" stroke="url(#av-g)" stroke-width="2.5" stroke-linecap="round"/><rect x="274" y="244" width="92" height="10" rx="5" fill="rgba(255,255,255,.26)"/></g>
<g fill="rgba(255,255,255,.14)"><circle cx="128" cy="110" r="46"/><circle cx="512" cy="250" r="58"/></g><g fill="none" stroke="rgba(255,255,255,.16)" stroke-width="2"><path d="M96 232h96M96 258h64M448 96h96M480 122h64"/></g></svg>
<button class="av-poster" type="button" data-av-play><span class="av-poster-ring"><svg viewBox="0 0 24 24" width="28" height="28" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg></span><span class="av-poster-label">How it works, in four steps</span><span class="av-poster-note">Drawn on your phone · no video download</span></button></div>
<div class="av-progress">${scenes.map(()=>`<span data-av-bar data-av-done="false"></span>`).join('')}</div>
<div class="av-captions"><p data-av-caption>Tap play for a short walkthrough of applying for a loan.</p><button type="button" data-av-step aria-label="Next step"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg></button></div>
<div class="av-explainer-foot"><button type="button" data-av-read aria-expanded="false">Read the steps instead</button></div>
<ol data-av-transcript class="av-transcript">${scenes.map(s=>`<li>${s}</li>`).join('')}</ol></div>`;}
/* The flyers: what each piece of work actually involves, drawn.
 *
 * A card is a title, one line and a play affordance — text, nothing more.
 * The drawings and the player arrive the first time somebody taps one
 * (demos.js), so a visitor who only wants the phone number pays nothing
 * for the fact that these exist. Grouped the way the IT page and the
 * WhatsApp adverts already group the services, so somebody who arrived
 * from an advert meets the same four headings.
 *
 * Each id matches a slug in services.json, so the card can also link on to
 * the service itself. */
const demoGroups=[
 ['Repairs & setup',[
   ['computer-repair','Finding the actual cause first','A slow or dead machine, diagnosed before anything is quoted.'],
   ['printer-setup','Printers, talking to every machine','Usually the network rather than the printer. We put it right.'],
   ['windows-install','Windows, installed once and properly','Your files come off first. Nothing is wiped unseen.'],
 ]],
 ['Networks & CCTV',[
   ['cctv','CCTV, from survey to your phone','We count what the property needs, then put the view in your hand.'],
   ['networking-wifi','Wi-Fi that reaches the whole building','Usually one room, one wall, one reason \u2014 and rarely another router.'],
 ]],
 ['Data & websites',[
   ['website-design','A site that opens on one bar of signal','Built for the phone and the connection your customers actually have.'],
   ['data-analysis','Turning a pile of paper into a decision','Receipts and notebooks, into something you can read.'],
   ['database-management','Records that stay findable','For a list that has outgrown a spreadsheet.'],
 ]],
 ['Security & training',[
   ['cybersecurity','Practical security for a small office','A reused password, an old account \u2014 not a film-style attack.'],
   ['backup-recovery','A backup somebody has actually tested','Set up, then restored from in front of you.'],
   ['it-training','Training your staff can follow','What your office does all day, in plain language.'],
 ]],
 ['Software we built',[
   ['device-health','G.I.T Device Health, watching the disks','Windows warns you before a disk fails. This reads the warnings.'],
 ]],
 ['Lending',[
   ['lending-cost','Knowing the cost before you commit','The calculator is open to anyone. No account, nobody calling you.'],
 ]],
];
function demoCards(){return `
<section class="section" data-hometab="Walkthroughs" id="walkthroughs"><div class="wrap">
 <div class="section-head"><div><div class="eyebrow">Drawn, not filmed</div><h2>See what the work involves.</h2></div><p>Short walkthroughs of what actually happens, step by step. Nothing loads until you tap one \u2014 and every one can be read as text instead.</p></div>
 ${demoGroups.map(([group,items])=>`<div class="demo-group"><h3>${e(group)}</h3><div class="demo-grid">${items.map(([id,title,line])=>`
  <button type="button" class="demo-card" data-av-demo="${e(id)}">
   <span class="dc-play" aria-hidden="true"><svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><path d="M8 5v14l11-7z"/></svg></span>
   <span class="dc-title">${e(title)}</span>
   <span class="dc-line">${e(line)}</span>
   <span class="dc-note" data-av-demo-note></span>
  </button>`).join('')}</div></div>`).join('')}
</div></section>`;}
function quoteControls(prefix,compact=false){
 const q=quote(1000,calcWeeks);
 return `<div class="quote-card ${compact?'compact':''}"><div class="eyebrow">Know the cost before you apply</div><h2>${compact?'A quick loan estimate':'Build your repayment plan'}</h2><label class="field" for="${prefix}-amount">Loan amount<div class="input-prefix"><span>ZMW</span><input id="${prefix}-amount" type="number" inputmode="decimal" min="1" max="1000000" step="0.01" value="1000"></div></label><div class="field"><span id="${prefix}-term-label">Loan term</span></div><div class="term-picker" role="group" aria-labelledby="${prefix}-term-label">${Object.keys(rates).map(w=>`<button type="button" data-week="${w}" class="${Number(w)===calcWeeks?'active':''}" aria-pressed="${Number(w)===calcWeeks}">${w} ${Number(w)===1?'week':'weeks'}<span>${rates[w]}% flat</span></button>`).join('')}</div>${compact?'':`<label class="field" for="${prefix}-frequency">Repayment schedule<select id="${prefix}-frequency"><option>Weekly</option><option>Bi-weekly</option><option>Monthly</option><option selected>Lump sum</option></select></label><label class="field" for="${prefix}-start">Estimated disbursement date<input id="${prefix}-start" type="date" value="${today()}"></label>`}<div id="${prefix}-error" role="alert"></div><div id="${prefix}-result" aria-live="polite"><div class="quote-total"><span>Total to repay</span><strong data-av-count="${money(q.total/100)}">${money(q.total/100)}</strong></div><div class="breakdown"><div>Principal<strong>${money(q.principal/100)}</strong></div><div>Interest · ${q.rate}%<strong>${money(q.interest/100)}</strong></div></div></div><div class="actions"><a class="button secondary" id="${prefix}-apply" href="/apply?amount=1000&weeks=${calcWeeks}">Continue to application</a></div><p class="updated">An estimate, subject to assessment and written agreement.</p></div>`;
}
function bindQuote(prefix,compact=false){
 const box=$('#'+prefix+'-amount').closest('.quote-card');
 const update=()=>{
  try{const amount=Number($('#'+prefix+'-amount').value),freq=compact?'Lump sum':$('#'+prefix+'-frequency').value;const q=quote(amount,calcWeeks,freq);
   $('#'+prefix+'-result').innerHTML=`<div class="quote-total"><span>Total to repay</span><strong data-av-count="${money(q.total/100)}">${money(q.total/100)}</strong></div><div class="breakdown"><div>Principal<strong>${money(q.principal/100)}</strong></div><div>Interest · ${q.rate}%<strong>${money(q.interest/100)}</strong></div></div>${compact?'':`<p class="updated">${q.count} ${q.count===1?'payment':'payments'} · ${money(q.instalments[0]/100)}${q.instalments.some(v=>v!==q.instalments[0])?' (final amounts adjusted to the ngwee)':''}</p>`}`;
   $('#'+prefix+'-apply').href=hostedURL('/apply');$('#'+prefix+'-error').innerHTML='';
   if(!compact){const start=$('#'+prefix+'-start').value;if(start&&Number.isFinite(Date.parse(start)))$('#schedule').innerHTML=`<div class="table-wrap" tabindex="0" role="group" aria-label="Estimated repayment schedule, scrollable"><table><thead><tr><th>Payment</th><th>Estimated date</th><th>Amount</th></tr></thead><tbody>${schedule(amount,calcWeeks,freq,start).map((r,i)=>`<tr><td>${i+1}</td><td>${dateLabel(r.date)}</td><td>${money(r.amount/100)}</td></tr>`).join('')}</tbody></table></div>`;else $('#schedule').innerHTML='<p class="notice">Choose a date to see your estimated schedule.</p>';}
  }catch(err){$('#'+prefix+'-error').innerHTML=`<p class="error">${e(err.message)}</p>`;$('#'+prefix+'-result').innerHTML='';if(!compact)$('#schedule').innerHTML='';}
 };
 $$('[data-week]',box).forEach(b=>b.addEventListener('click',()=>{calcWeeks=Number(b.dataset.week);$$('[data-week]',box).forEach(btn=>{btn.classList.toggle('active',btn===b);btn.setAttribute('aria-pressed',String(btn===b));});update();}));
 $$('input,select',box).forEach(input=>input.addEventListener('input',update));update();
}
function lending(){return `<section class="hero dark" data-backdrop="lending"><div class="wrap"><div class="hero-grid"><div class="hero-copy"><div class="eyebrow">Avesta Lending</div><h1>Short-term finance.<br><em>Clearly explained.</em></h1><p>For the school fee, the next stock order, or the unexpected expense. Borrow for 1 to 8 weeks, with the cost and repayment dates stated before you commit.</p><div class="actions"><a class="button" href="/apply">Apply for a loan</a><a class="link" href="/how-it-works">How it works</a></div><p class="hero-note"><span></span> Cash, bank transfer or mobile money.</p></div>${quoteControls('quick',true)}</div><div class="trust-row"><div><strong>${Math.min(...Object.keys(rates).map(Number))}–${Math.max(...Object.keys(rates).map(Number))}</strong> Week terms</div><div><strong>${lowestRate()}–${Math.max(...Object.values(rates))}%</strong> Published flat interest</div><div><strong>Zambia</strong> Apply from wherever you are</div></div></div></section><section class="section"><div class="wrap"><div class="section-head"><div><div class="eyebrow">The full picture</div><h2>Four terms. No guesswork.</h2><p>Interest is applied once to the principal. Your agreement confirms the final repayment schedule.</p></div><a class="link" href="/calculator">Compare repayments</a></div><div class="rate-row">${Object.keys(rates).map(w=>`<a class="rate-card" href="/calculator?weeks=${w}"><strong>${w} ${w==='1'?'week':'weeks'}</strong><span class="rate">${rates[w]}%</span><span>Flat interest for the term</span></a>`).join('')}</div><p class="updated">Custom terms and any late charges must be agreed in writing. The calculator uses the published 1–8 week plans. <a class="link" href="/rates">See all rates and charges</a></p></div></section>${routeSection({eyebrow:'Which one are you?',heading:'Three ways to borrow.',intro:'Each route asks for different papers. Pick yours and the form opens on your own list.',footNote:'The cost is the same whichever route you take — it depends on the amount and the term, not on how you qualify.',soft:true})}<section class="section"><div class="wrap"><div class="section-head"><div><div class="eyebrow">In about a minute</div><h2>How borrowing from Avesta works.</h2></div><p>Drawn rather than filmed, so it costs you no data to watch.</p></div>${explainer()}</div></section>
<section class="section"><div class="wrap"><div class="section-head"><div><div class="eyebrow">A straightforward process</div><h2>From application to your next step.</h2></div></div><div class="steps-grid"><div><div class="step-number">01</div><h3>Tell us what you need</h3><p>Complete your application and provide the supporting documents.</p></div><div><div class="step-number">02</div><h3>We assess your application</h3><p>We review your circumstances and explain the terms before an agreement is signed.</p></div><div><div class="step-number">03</div><h3>Receive your funds</h3><p>After approval and signing, choose cash, mobile money or a bank transfer.</p></div></div><div class="actions"><a class="link" href="/how-it-works">Read the full process</a></div></div></section>`;}
function how(){return head('Avesta Lending','A clear path from<br><em>application to funds.</em>','Know what to prepare, what happens next, and what you are agreeing to.')+`<section class="section"><div class="wrap"><div class="steps-grid"><div><div class="step-number">01</div><h2 class="step-head">Complete your application</h2><p>Tell us about yourself, the loan you need, and your income. Choose your security arrangement and upload the supporting documents.</p></div><div><div class="step-number">02</div><h2 class="step-head">Assessment & agreement</h2><p>We review the application and contact you if anything needs clarification. Approval is subject to assessment. The amount, interest, dates and security are confirmed in your written agreement.</p></div><div><div class="step-number">03</div><h2 class="step-head">Disbursement & repayment</h2><p>After approval and signing, receive funds by cash, bank transfer, Airtel Money, MTN MoMo or Zamtel. Repay on the dates you agreed.</p></div></div></div></section>${routeSection({eyebrow:'Have these ready',heading:'What to bring depends on your situation.',intro:'Three routes, three different lists. Pick yours and the form opens on exactly the documents it will ask you for.',footNote:'Besides the documents, the form asks for your contact details, your occupation and monthly income, and the amount, purpose and repayment plan you have in mind. Nothing else.',soft:true})}<section class="section"><div class="wrap narrow"><div class="eyebrow">Common questions</div><h2>Before you apply</h2><div style="margin-top:20px"><details><summary>How is interest calculated?</summary><p>Interest is simple and flat, applied once to your loan amount: ${rateSentence()}. For example, ZMW 1,000 over 2 weeks gives ZMW 200 interest and ZMW 1,200 total repayment.</p></details><details><summary>Can I apply outside Ndola?</summary><p>Yes. Avesta serves applicants across Zambia. Applications can be prepared online, and disbursement and repayment can use mobile money or bank transfer.</p></details><details><summary>Is approval guaranteed?</summary><p>No. Every application is assessed to determine whether a loan can be offered responsibly. Preparing or submitting an application does not mean a loan has been approved.</p></details><details><summary>What if I cannot repay on time?</summary><p>Contact Avesta as early as possible. Any late charges and revised repayment arrangement must follow your written agreement.</p></details><details><summary>Can I repay early?</summary><p>You may request an early settlement figure from the team. Interest is flat and applied once; your written agreement governs the amount due.</p></details></div><div class="actions"><a class="button secondary" href="/apply">Start an application</a><a class="link" href="/terms">Read the terms</a></div></div></section>`;}
function calculator(){const params=new URLSearchParams(location.search);if(rates[params.get('weeks')])calcWeeks=Number(params.get('weeks'));return head('Plan before you borrow','See the cost.<br><em>Choose with confidence.</em>','Estimate the full repayment amount and see a schedule that fits the published loan term.')+`<section class="section soft"><div class="wrap calculator-layout">${quoteControls('calc')}<div class="card schedule"><div class="eyebrow">Your estimated schedule</div><h2 style="font-size:1.7rem">Every payment, in view.</h2><p style="margin-top:15px">Dates below are based on your estimated disbursement date. Your signed agreement confirms the final dates.</p><div id="schedule"></div><div class="notice">Flat interest is applied once, not compounded. Instalments are rounded to the nearest ngwee and always add up to the total.</div><a class="link" href="/terms">Read the loan terms</a></div></div></section>`;}
function about(){return head('One company. Two ways to help.','Rooted in Ndola.<br><em>Here for Zambia.</em>','Avesta Enterprises brings accessible short-term finance and practical technology support to people, homes and businesses.')+`<section class="section"><div class="wrap about-block"><div><div class="eyebrow">Our story</div><h2>Keep it simple.<br>Do it properly.</h2><p style="margin-top:23px">Avesta was founded to bridge the gap between everyday Zambians and accessible finance. Our lending approach is built around treating every client with dignity, keeping the process clear, and explaining the costs before an agreement.</p><p>Avesta Consulting keeps the technology that businesses and homes depend on running. From a single laptop to a network and camera system, we explain what the job takes and what it costs before work starts.</p><p>Our office is on Thom Avenue in Kansenshi, Ndola. Lending and remote IT support reach across Zambia, with on-site IT work on the Copperbelt and in Lusaka, and elsewhere by arrangement.</p></div><div class="art-monogram"><div class="rule"><span>Avesta Enterprises</span><span>Kansenshi, Ndola</span></div><p class="say">Good support should be something you can <em>understand</em> — and something you can <em>get hold of</em>.</p><p class="foot">Lending &amp; Consulting · Zambia</p><span class="mark" aria-hidden="true">A</span></div></div></section><section class="section soft"><div class="wrap"><div class="section-head"><div><div class="eyebrow">What guides us</div><h2>Clear work. Lasting trust.</h2></div></div><div class="card-grid"><article class="card">${icon('check')}<h3>Trust & integrity</h3><p>Clear terms, honest advice and costs explained before you commit.</p></article><article class="card">${icon('shield')}<h3>Responsible support</h3><p>Careful loan assessment and practical IT diagnosis that addresses the cause.</p></article><article class="card">${icon('pin')}<h3>Community focus</h3><p>Rooted in Ndola, supporting our neighbours and businesses across Zambia.</p></article></div></div></section><section class="section"><div class="wrap">${cta('What can we help with?','Explore lending or IT support, or speak with the team about what you need.','/contact','Talk to Avesta')}</div></section>`;}
function contact(){return head('We’re ready to listen','Let’s take<br><em>the next step.</em>','A loan question, a technology problem, or a visit to the office — choose the way that works for you.')+`<section class="section"><div class="wrap"><div class="contact-grid"><article class="card contact-card">${icon('phone')}<h2 class="card-head">Call or WhatsApp</h2><p><a href="tel:+260971013108">0971 013 108</a></p><p><a href="tel:+260769974200">0769 974 200</a></p><div class="actions"><a class="link" href="https://wa.me/260971013108" target="_blank" rel="noopener noreferrer">Open WhatsApp</a></div></article><article class="card contact-card">${icon('mail')}<h2 class="card-head">Email the team</h2><p>Tell us what you need and how we can reach you.</p><a href="mailto:info@avesta.solutions">info@avesta.solutions</a></article><article class="card contact-card">${icon('clock')}<h2 class="card-head">Office hours</h2><p>Monday–Saturday<br><strong>08:00–17:00</strong></p><p>Closed on Sundays.</p></article></div><div class="contact-office"><div class="office-address"><div class="eyebrow">Visit our head office</div><h2 class="card-head">Kansenshi, Ndola</h2><p>House No. 3, Thom Avenue<br>Kansenshi, Ndola, Zambia</p><div class="actions"><a class="button white" href="https://www.google.com/maps/search/?api=1&query=Thom+Avenue+Kansenshi+Ndola+Zambia" target="_blank" rel="noopener noreferrer">Open map & directions</a><a class="button" href="https://wa.me/260971013108?text=Hello%2C%20please%20send%20me%20directions%20to%20your%20office." target="_blank" rel="noopener noreferrer">Ask for directions</a></div></div><div class="card"><div class="eyebrow">Where we work</div><h2 class="card-head">Support across Zambia</h2><p style="margin-top:18px"><strong>Lending:</strong> Applications, mobile-money disbursement and bank transfers are available across Zambia.</p><p style="margin-top:15px"><strong>IT services:</strong> Remote websites, databases, data work, cybersecurity, training and advice reach anywhere. On-site repairs, networks and CCTV cover the Copperbelt and Lusaka, with other areas by arrangement.</p></div></div></div></section>`;}
// Groups come from services.json, beside the service they describe. They used
// to be an index map here, so reordering that file silently moved services
// between headings with nothing to notice.
const serviceGroups=()=>[...new Set(services.map(s=>s.group))];
/* What each area covers, in one line. The strip used to be four bare
   labels, and a visitor who did not find what they came for on the first
   tab had no reason to try the other three. Keys live in
   service-groups.json and tests/service-groups.test.mjs fails the build if
   they ever disagree with the group values in services.json. */
const serviceNote=g=>serviceNotes[g]||'';
/* The lines ride the inlined #avesta-public-data block, which is the path
   every page served by index.php takes. The legacy fetch fallback does NOT
   ask for them: one line of descriptive text is not worth a fourth round
   trip on a mobile connection, and without them serviceNote() returns ''
   and .service-note:empty takes the row back. */
function it(){return `<section class="hero" data-backdrop="it"><div class="wrap"><div class="hero-grid"><div class="hero-copy"><div class="eyebrow" style="color:var(--blue)">Avesta Consulting</div><h1>Less downtime.<br><em>More doing.</em></h1><p>Practical IT services for businesses and homes. We explain the problem, the work and the cost before we start.</p><div class="actions"><a class="button blue" href="#enquiry" data-scroll="enquiry">Request IT support</a><a class="link" href="#help" data-scroll="help">Try the help guide</a><a class="link" href="/downloads.php">G.I.T downloads</a></div><p class="hero-note"><span></span> Remote support across Zambia. On-site by arrangement.</p></div><div class="card"><div class="service-number" data-av-countup>12</div><h2 style="margin-top:12px;font-family:Fraunces,Georgia,serif;font-weight:400;font-size:2.2rem">The technology you use.<br>The support you need.</h2><p style="margin-top:20px">Computers and software. Networks and Wi-Fi. Printers and CCTV. Websites, data, security and training.</p><div class="notice blue">From a single laptop to the systems your whole team depends on.</div><a class="link" href="tel:+260769974200">Call 0769 974 200</a></div></div></div></section><section class="section soft"><div class="wrap"><div class="art-band flip">${artFigure('circuitry','Green circuit boards with gold tracks, framed by brushed aluminium rectangles',1120,840,{zoom:true,accent:'blue'})}<div><div class="eyebrow" style="color:var(--blue)">Avesta Consulting</div><h2>The machine is only half of it.</h2><p style="margin-top:18px">Most call-outs are not really about hardware. Somebody cannot print, the Wi-Fi drops in one room, the backup has been failing quietly for months. We find the actual cause, fix it, and tell you in plain words what it was — so the next time it happens you already know.</p><div class="stat-strip" style="margin-top:30px;grid-template-columns:repeat(2,minmax(0,1fr))"><div><strong class="word">Remote</strong><span>Across Zambia, most days same-day</span></div><div><strong class="word">On-site</strong><span>Ndola and the Copperbelt, by arrangement</span></div></div></div></div></div></section><section class="section" id="services"><div class="wrap"><div class="section-head"><div><div class="eyebrow">What we do</div><h2>Find the right support.</h2></div><p>Pick a category, or search if you already know what you need.</p></div><div class="service-search"><label class="field" for="service-search"><span class="sr-only">Search IT services</span><input id="service-search" type="search" placeholder="Search services, e.g. Wi-Fi or backup"></label></div><div class="service-tabs" role="tablist" aria-label="Service categories">${serviceGroups().map((g,i)=>`<button type="button" role="tab" id="svc-tab-${i}" aria-controls="svc-panel-${i}" aria-selected="${i===0}" tabindex="${i===0?'0':'-1'}">${e(g)}</button>`).join('')}</div><p class="service-note" id="service-note">${e(serviceNote(serviceGroups()[0]))}</p><p class="updated" id="service-count" aria-live="polite" style="margin-bottom:18px"></p>${serviceGroups().map((g,i)=>`<div class="card-grid" role="tabpanel" id="svc-panel-${i}" aria-labelledby="svc-tab-${i}"${i===0?'':' hidden'}></div>`).join('')}<div class="card-grid" id="service-results" hidden></div></div></section><section class="section" id="network3d"><div class="wrap"><div class="section-head"><div><div class="eyebrow" style="color:var(--blue)">What we install</div><h2>A small office, wired properly.</h2></div><p>Drag it around. Router, switch, two workstations and a camera &mdash; the shape of most jobs we are called out to.</p></div><div class="av3d" data-av-3d><div class="av3d-fallback" aria-hidden="true"><svg viewBox="0 0 640 400" xmlns="http://www.w3.org/2000/svg" role="img"><g fill="none" stroke="#d98e3b" stroke-width="2" opacity=".55"><path d="M320 118V196"/><path d="M320 196 150 288"/><path d="M320 196 490 288"/><path d="M320 196 150 120"/></g><g fill="#163e33"><rect x="250" y="96" width="140" height="26" rx="7"/><rect x="244" y="182" width="152" height="24" rx="7" fill="#2f4a42"/></g><g fill="#d98e3b"><circle cx="276" cy="109" r="5"/><circle cx="296" cy="109" r="5"/><circle cx="316" cy="109" r="5"/></g><g fill="#e8efea" stroke="#2f4a42" stroke-width="2"><rect x="96" y="262" width="108" height="66" rx="5"/><rect x="436" y="262" width="108" height="66" rx="5"/></g><g fill="#2f4a42"><rect x="142" y="328" width="16" height="18"/><rect x="120" y="346" width="60" height="7" rx="3"/><rect x="482" y="328" width="16" height="18"/><rect x="460" y="346" width="60" height="7" rx="3"/></g><g><rect x="104" y="104" width="54" height="26" rx="13" fill="#e8efea" stroke="#2f4a42" stroke-width="2"/><circle cx="160" cy="117" r="9" fill="#111a17"/></g></svg></div><canvas aria-label="A rotating diagram of a small office network: router, switch, two workstations and a camera"></canvas><p class="av3d-hint">Drag to turn</p></div></div></section><section class="section soft" id="help"><div class="wrap assistant-layout"><div><div class="eyebrow">IT help desk</div><h2>Start with a<br>safe first step.</h2><p style="margin-top:20px">Describe what’s happening, or choose a common problem. Use the quick guide below, or open the assistant for follow-up questions and source links.</p><div class="chips">${[['printer','Printer offline'],['wifi','No internet'],['slow','Slow computer'],['virus','Suspicious activity'],['backup','Backups']].map(([v,t])=>`<button type="button" data-help="${v}">${t}</button>`).join('')}</div><p class="updated" style="margin-top:22px">An automated guide, not a technician. It cannot inspect your device. Stop and contact us if there is a risk to your data or equipment.</p></div><div class="card"><button class="button outline small" type="button" data-open-assistant>Open Avesta assistant</button><form id="help-form" style="margin-top:16px"><div class="input-row"><label class="field" for="help-question">What is happening?<input id="help-question" maxlength="300" placeholder="e.g. my printer says offline" required></label><button class="button secondary" type="submit">Ask</button></div></form><div class="help-result" id="help-result" aria-live="polite"><p>Choose a problem or describe it above to see relevant advice.</p></div></div></div></section><section class="section" id="enquiry"><div class="wrap two-col"><div><div class="eyebrow">Request support</div><h2>Tell us what<br>needs sorting.</h2><p><a class="link" href="https://wa.me/260769974200?text=Hello%20Avesta%20Consulting%2C%20I%20need%20IT%20support." target="_blank" rel="noopener noreferrer">WhatsApp IT support</a></p><p style="margin-top:20px">Give us the service, your location and a short description. You can review the message before sending it through WhatsApp or email.</p><p style="margin-top:16px">Call <a class="link" href="tel:+260769974200">0769 974 200</a> for urgent support.</p></div><div class="card"><form id="enquiry-form"><div class="form-grid"><label class="field" for="it-name">Your name<input id="it-name" autocomplete="name" required maxlength="100"></label><label class="field" for="it-phone">Phone number<input id="it-phone" type="tel" autocomplete="tel" required></label><label class="field full" for="it-service">Service<select id="it-service">${services.map(s=>`<option>${e(s.name)}</option>`).join('')}</select></label><label class="field full" for="it-location">Town / location<input id="it-location" placeholder="e.g. Ndola, Kansenshi" required maxlength="200"></label><label class="field full" for="it-details">What do you need help with?<textarea id="it-details" required maxlength="2000"></textarea></label></div><div class="actions"><button type="submit" class="button blue">Prepare enquiry</button></div><p class="updated">Nothing is sent until you choose to send your prepared message.</p></form><div id="enquiry-result"></div></div></div></section>`;}
const compactMedia=window.matchMedia('(max-width:680px)');
function setCompact(button,open){
 const panel=document.getElementById(button.getAttribute('aria-controls'));if(!panel)return;
 panel.hidden=!open;button.setAttribute('aria-expanded',String(open));button.querySelector('.compact-sign').textContent=open?'−':'+';
}
function syncCompactGroups(root=document){$$('[data-compact-toggle]',root).forEach(button=>setCompact(button,!compactMedia.matches));}
function bindCompactGroups(root){
 if(!root)return;
 $$('[data-compact-toggle]',root).forEach(button=>button.onclick=()=>{
  const open=button.getAttribute('aria-expanded')!=='true';
  if(compactMedia.matches&&open)$$('[data-compact-toggle]',root).forEach(other=>{if(other!==button)setCompact(other,false);});
  setCompact(button,open);
 });
 syncCompactGroups(root);
}
compactMedia.addEventListener('change',()=>{syncCompactGroups();homeTabs();});
bindCompactGroups($('.footer-grid'));
function serviceCard(s){return `<article class="card service-card" data-service-slug="${e(s.slug||'')}" id="service-${e(s.slug||String(s.i))}"><h3 class="service-heading"><button class="compact-toggle service-toggle" type="button" data-compact-toggle aria-expanded="true" aria-controls="service-details-${s.i}"><span class="service-number">${String(s.i+1).padStart(2,'0')}</span><span>${e(s.name)}</span><span class="compact-sign" aria-hidden="true">−</span></button></h3><div class="service-details" id="service-details-${s.i}"><p>${e(s.description)}</p>${s.download?`<a class="link" href="/downloads.php">View software & downloads</a>`:''}<button class="record-button link" type="button" data-enquire="${s.i}">Enquire about this service</button></div></article>`;}
function bindIT(){
  /* Four tabs, one open at a time, because twelve expanded cards made this
  * page enormous — which was the complaint. Search is the other way in: it
  * looks across every group and hides the tabs while it has a query, so
  * finding "backup" never depends on guessing which heading it sits under. */
 const groups=serviceGroups();
 const tabs=$$('[role="tab"]');
 const panels=groups.map((g,i)=>$('#svc-panel-'+i));
 const results=$('#service-results');
 const tabRow=$('.service-tabs');
 const count=$('#service-count');
 let open=0;

 const fill=(el,list)=>{el.innerHTML=list.map(serviceCard).join('');bindCompactGroups(el);};
 groups.forEach((g,i)=>fill(panels[i],services.map((s,n)=>({...s,i:n})).filter(s=>s.group===g)));

 const select=(i,focus)=>{open=i;
  tabs.forEach((t,j)=>{t.setAttribute('aria-selected',String(j===i));t.setAttribute('tabindex',j===i?'0':'-1');});
  panels.forEach((p,j)=>{p.hidden=j!==i;});
  count.textContent=groups[i]+' · '+panels[i].querySelectorAll('.service-card').length+' of '+services.length+' services';
  const noteEl=$('#service-note');if(noteEl)noteEl.textContent=serviceNote(groups[i]);
  if(focus)tabs[i].focus();};

 const search=()=>{const q=$('#service-search').value.toLowerCase().trim();
  const noteEl=$('#service-note');
  if(!q){results.hidden=true;tabRow.hidden=false;if(noteEl)noteEl.hidden=false;select(open);return;}
  /* Searching crosses all four areas, so a line describing one of them is
     no longer true of what is on screen. */
  tabRow.hidden=true;if(noteEl)noteEl.hidden=true;panels.forEach(p=>{p.hidden=true;});results.hidden=false;
  const found=services.map((s,n)=>({...s,i:n})).filter(s=>(s.name+' '+s.description+' '+s.group).toLowerCase().includes(q));
  if(found.length)fill(results,found);
  else results.innerHTML='<div class="empty full"><h3>No services found</h3><p>Try a different keyword, or clear the search to browse by category.</p></div>';
  count.textContent=found.length+' of '+services.length+' services match “'+q+'”';};

 tabs.forEach((t,i)=>{
  t.addEventListener('click',()=>select(i));
  t.addEventListener('keydown',ev=>{
   const step={ArrowRight:1,ArrowLeft:-1,ArrowDown:1,ArrowUp:-1}[ev.key];
   if(step){ev.preventDefault();select((i+step+tabs.length)%tabs.length,true);return;}
   if(ev.key==='Home'){ev.preventDefault();select(0,true);}
   if(ev.key==='End'){ev.preventDefault();select(tabs.length-1,true);}});});

 /* Delegated once, so it survives every re-render of a panel. */
 $('#services').addEventListener('click',ev=>{
  const b=ev.target.closest&&ev.target.closest('[data-enquire]');if(!b)return;
  $('#it-service').value=services[Number(b.dataset.enquire)].name;
  $('#enquiry').scrollIntoView({behavior:'smooth'});
  $('#it-name').focus({preventScroll:true});});

 $('#service-search').addEventListener('input',search);
 select(0);

 /* ?s=<slug> — the WhatsApp store posts one service at a time, and each of
  * those adverts used to land on the whole list of twelve inside four tabs.
  * Somebody who tapped an advert about CCTV arrived looking at "Repairs &
  * setup" and had to find it again, which is the weakest point in the walk
  * from an advert to an enquiry and the one a visitor is least willing to
  * work at.
  *
  * The slug is looked up in the service list rather than used as it
  * arrived: it reaches a querySelector and an index, and it comes from a
  * link anybody can edit. Unknown, and the page behaves exactly as it did
  * before — a bad link must not be worse than no link. */
 const wanted=new URLSearchParams(location.search).get('s');
 if(wanted){
  const n=services.findIndex(s=>s.slug===wanted);
  if(n>=0){
   const service=services[n];
   select(groups.indexOf(service.group));
   // Named in the enquiry form too: re-picking the service you just tapped
   // is exactly the kind of small friction that loses an enquiry.
   const field=$('#it-service');if(field)field.value=service.name;
   const card=document.querySelector('[data-service-slug="'+wanted+'"]');
   if(card){
    card.classList.add('service-linked');
    requestAnimationFrame(()=>card.scrollIntoView({behavior:'smooth',block:'center'}));
   }
  }
 }
 $$('[data-scroll]').forEach(b=>b.addEventListener('click',ev=>{ev.preventDefault();document.getElementById(b.dataset.scroll).scrollIntoView({behavior:'smooth'});}));
 const answer=(query)=>{
  const q=query.toLowerCase().trim();let best=null,score=0;
  help.forEach(k=>{let n=(k.weight||[]).reduce((v,w)=>v+(q.includes(w.toLowerCase())?w.length:0),0);if(n>score){score=n;best=k;}});
  $('#help-result').innerHTML=best?`<h3>${e(best.title)}</h3><p>${e(best.answer)}</p><ol>${best.steps.map(s=>`<li>${e(s)}</li>`).join('')}</ol>${(best.sources||[]).length?`<p class="updated">Reference: ${(best.sources||[]).map(s=>`<a class="link" href="${e(s.url)}" target="_blank" rel="noopener noreferrer">${e(s.title)}</a>`).join(' · ')}</p>`:''}${best.warn?`<div class="notice">${e(best.warn)}</div>`:''}<div class="notice blue">${e(best.call)}</div><a class="link" href="tel:+260769974200">Speak to Avesta</a>`:`<h3>Let’s get more detail.</h3><p>Try describing the device and what happens, such as “printer offline” or “laptop has no power”. For a diagnosis or a price, speak with the team.</p><div class="actions"><a class="button blue" href="https://wa.me/260769974200?text=${encodeURIComponent('Hello Avesta, I need IT help: '+query)}" target="_blank" rel="noopener noreferrer">Open WhatsApp</a></div>`;
 };
 $('#help-form').addEventListener('submit',ev=>{ev.preventDefault();answer($('#help-question').value);});$$('[data-help]').forEach(b=>b.addEventListener('click',()=>{$('#help-question').value=b.dataset.help;answer(b.dataset.help);}));
 $('#enquiry-form').addEventListener('submit',ev=>{ev.preventDefault();const message='Hello Avesta Consulting,\n\nName: '+$('#it-name').value+'\nPhone: '+$('#it-phone').value+'\nService: '+$('#it-service').value+'\nLocation: '+$('#it-location').value+'\n\n'+$('#it-details').value;$('#enquiry-result').innerHTML=`<div class="success" role="status" aria-live="polite"><div class="eyebrow">IT support</div><h3>Your enquiry is ready</h3><p>Nothing has been sent yet. Review the details below, then choose WhatsApp or email to contact Avesta.</p><p style="white-space:pre-wrap;margin-top:15px">${e(message)}</p><div class="actions"><a class="button blue" href="https://wa.me/260769974200?text=${encodeURIComponent(message)}" target="_blank" rel="noopener noreferrer">Send via WhatsApp</a><a class="button outline" href="mailto:info@avesta.solutions?subject=${encodeURIComponent('IT service enquiry')}&body=${encodeURIComponent(message)}">Send via email</a></div></div>`;});
 if(location.hash)requestAnimationFrame(()=>document.getElementById(decodeURIComponent(location.hash.slice(1)))?.scrollIntoView());
}
function currency(){return head('A useful estimate','Currency, without<br><em>the guesswork.</em>','Convert amounts using a dated indicative rate, or enter an agreed rate manually.')+`<section class="section soft"><div class="wrap calculator-layout"><div class="card"><form id="fx-form"><label class="field" for="fx-amount">Amount<input id="fx-amount" type="number" inputmode="decimal" value="1000" min="0" max="1000000000" step="0.01" required></label><div class="two-col"><label class="field" for="fx-from">From<select id="fx-from">${['ZMW','USD','EUR','GBP','ZAR','BWP'].map(c=>`<option>${c}</option>`).join('')}</select></label><label class="field" for="fx-to">To<select id="fx-to">${['USD','ZMW','EUR','GBP','ZAR','BWP'].map(c=>`<option>${c}</option>`).join('')}</select></label></div><button class="button outline small" id="fx-swap" type="button">Swap currencies</button><label class="field" for="fx-mode" style="margin-top:24px">Rate source<select id="fx-mode"><option value="indicative">Indicative market rate</option><option value="manual">Enter an agreed rate</option></select></label><label class="field" for="fx-rate" id="fx-manual" hidden>Rate: 1 unit of the source currency equals<input id="fx-rate" type="number" inputmode="decimal" step="0.000001" min="0.000001" placeholder="Enter target currency amount"><small>Enter the rate you agreed with the provider.</small></label><button class="button secondary" type="submit">Convert amount</button></form><p class="updated" id="fx-source">Loading indicative rates…</p></div><div class="card"><div class="eyebrow">Conversion estimate</div><div id="fx-result" aria-live="polite"><p>Choose your currencies and convert an amount.</p></div><div class="notice">These are indicative estimates, not Bank of Zambia buy/sell quotes or a promise of a transaction rate. Fees and provider margins may change the amount you receive.</div><p>For a lending estimate in kwacha, use the <a class="link" href="/calculator">loan calculator</a>.</p></div></div></section>`;}
async function request(path,options={}){
 const response=await fetch(path,options);let data;try{data=await response.json();}catch{throw new Error('The service could not be reached. Please try again.');}
 if(!response.ok)throw new Error(data.error||'The service is temporarily unavailable.');return data;
}
async function bindFX(){
 let data=null;const mode=$('#fx-mode'),manual=$('#fx-manual'),source=$('#fx-source');
 mode.addEventListener('change',()=>{manual.hidden=mode.value!=='manual';$('#fx-rate').required=mode.value==='manual';});
 $('#fx-swap').addEventListener('click',()=>{const v=$('#fx-from').value;$('#fx-from').value=$('#fx-to').value;$('#fx-to').value=v;const r=Number($('#fx-rate').value);if(r>0)$('#fx-rate').value=(1/r).toFixed(6);});
 $('#fx-form').addEventListener('submit',ev=>{ev.preventDefault();try{const amount=Number($('#fx-amount').value),from=$('#fx-from').value,to=$('#fx-to').value;if(!Number.isFinite(amount)||amount<0)throw new Error('Enter a valid amount.');let rate=from===to?1:mode.value==='manual'?Number($('#fx-rate').value):data?.rates[to]/data?.rates[from];if(!Number.isFinite(rate)||rate<=0)throw new Error('Enter a valid rate manually, or try loading indicative rates again.');$('#fx-result').innerHTML=`<p>${amount.toLocaleString('en-ZM',{maximumFractionDigits:2})} ${from}</p><div class="quote-total"><strong>${(amount*rate).toLocaleString('en-ZM',{minimumFractionDigits:2,maximumFractionDigits:2})} ${to}</strong></div><p class="updated">1 ${from} = ${rate.toFixed(6)} ${to}</p><p class="updated">${mode.value==='manual'?'Manually entered rate':e('Indicative · '+(data?.source||'')+' · '+(data?dateLabel(data.asOf):''))}</p>`;}catch(err){$('#fx-result').innerHTML=`<p class="error">${e(err.message)}</p>`;}});
 try{const legacy=await request('/api.php?action=rates');if(legacy.ok===false)throw new Error(legacy.error||'Rates are unavailable.');data={rates:legacy.table,asOf:legacy.as_of,source:(legacy.feed||'Market feed')+(legacy.stale?' (cached; may be out of date)':'')};if(route!=='/currency')return;source.textContent='Indicative · '+data.source+' · updated '+dateLabel(data.asOf);$('#fx-form').requestSubmit();}catch(err){if(route!=='/currency')return;source.textContent=err.message;mode.value='manual';mode.dispatchEvent(new Event('change'));}
}
function dateLabel(value){return new Date(String(value).length===10?value+'T12:00:00Z':value).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'Africa/Lusaka'});}
/* ── The front page on a phone ─────────────────────────────────────────────────
   It measured 9.9 screens, and the height is content rather than buttons: the
   hero alone is 1790px and the thirteen walkthroughs 1900px. Laying the cards
   out horizontally made it taller, not shorter, because each card is itself a
   horizontal row and narrowing it collapses the text column.

   So the five middle sections become one horizontal strip of tabs showing a
   section at a time. Two deliberate properties:

   - Built only when scripting runs AND only at phone widths. The prerender runs
     at 1280px, so the committed HTML keeps all five sections stacked and
     visible. A visitor whose JavaScript never arrives gets the whole page, and
     so does anything that reads the HTML without running it.
   - Sections are hidden with the hidden attribute, never removed, so every
     section stays in the document.

   Returning to a wide window tears the strip down again, which is why
   clearHomeTabs undoes every attribute it set. */
let homeTabStrip = null;
function clearHomeTabs(){
 if(homeTabStrip){homeTabStrip.remove();homeTabStrip=null;}
 $$('[data-hometab]').forEach(s=>{
  s.hidden=false;
  ['role','aria-labelledby','tabindex'].forEach(a=>s.removeAttribute(a));
 });
}
function homeTabs(){
 clearHomeTabs();
 if(route!=='/'||!compactMedia.matches)return;
 const secs=$$('[data-hometab]');
 if(secs.length<2)return;
 const nav=document.createElement('nav');
 nav.className='hometabs';
 nav.setAttribute('role','tablist');
 nav.setAttribute('aria-label','Sections of this page');
 const btns=secs.map((sec,i)=>{
  if(!sec.id)sec.id='hometab-panel-'+i;
  const b=document.createElement('button');
  b.type='button';b.className='hometab';b.textContent=sec.dataset.hometab;
  b.id='hometab-'+i;
  b.setAttribute('role','tab');
  b.setAttribute('aria-controls',sec.id);
  sec.setAttribute('role','tabpanel');
  sec.setAttribute('aria-labelledby',b.id);
  sec.setAttribute('tabindex','0');
  nav.appendChild(b);
  return b;
 });
 const show=i=>{
  secs.forEach((sec,j)=>{sec.hidden=j!==i;});
  btns.forEach((b,j)=>{
   b.setAttribute('aria-selected',String(j===i));
   b.tabIndex=j===i?0:-1;
   b.classList.toggle('on',j===i);
  });
 };
 btns.forEach((b,i)=>{
  b.onclick=()=>show(i);
  /* Arrow keys move along the strip, as a tablist should. */
  b.onkeydown=ev=>{
   const d=ev.key==='ArrowRight'?1:ev.key==='ArrowLeft'?-1:0;
   if(!d)return;
   ev.preventDefault();
   const n=(i+d+btns.length)%btns.length;
   show(n);btns[n].focus();
  };
 });
 secs[0].parentNode.insertBefore(nav,secs[0]);
 homeTabStrip=nav;
 positionHomeTabs();
 show(0);
}
/* The strip pins under the sticky header, whose height depends on how the brand
   and actions wrap, so it is measured rather than assumed. Recomputed on resize
   because crossing the phone breakpoint is not the only thing that changes it;
   an orientation change does too. */
function positionHomeTabs(){
 if(!homeTabStrip)return;
 const hdr=$('.header');
 homeTabStrip.style.top=(hdr?Math.round(hdr.getBoundingClientRect().height):0)+'px';
}
addEventListener('resize',positionHomeTabs);
function render(){
 shell();if($('#dialog').open)$('#dialog').close();
 const views={'/':home,'/lending':lending,'/how-it-works':how,'/calculator':calculator,'/about':about,'/contact':contact,'/it':it,'/currency':currency,};
 main.innerHTML=views[route]?views[route]():head('Avesta Enterprises','Page not found.','Use the navigation to find lending, IT support or the contact details.')+'<section class="section"><div class="wrap"><a class="button secondary" href="/">Return home</a></div></section>';
 if(route==='/lending')bindQuote('quick',true);
 if(route==='/calculator')bindQuote('calc');
 if(route==='/it')bindIT();
 if(route==='/currency')bindFX();
 mapLinks();
 homeTabs();
 /* The pages are rendered into main after load, so motion.js's own
    DOMContentLoaded pass ran before any of this markup existed. Re-scan
    after every render; it marks what it has already handled, so a second
    pass over the same element does nothing. */
 if (window.avMotion) window.avMotion.start(document);
}
async function start(){
 try{
  const data=JSON.parse($('#avesta-public-data')?.textContent||'null');
  if(Array.isArray(data?.services)&&Array.isArray(data?.help)){services=data.services;help=data.help;serviceNotes=data.serviceGroups||{};updates=freshUpdates(data.updates);render();return;}
 }catch{/* Older HTML can still use the static JSON fallback. */}
 try{const [svc,hlp,upd]=await Promise.all([request('/assets/avesta/services.json'),request('/assets/avesta/help.json'),request('/assets/avesta/updates.json').catch(()=>null)]);services=svc;help=hlp;updates=freshUpdates(upd);render();}catch(err){main.innerHTML=head('Avesta Enterprises','We couldn’t load the page.','Please reload or contact Avesta on 0971 013 108.')+`<section class="section"><div class="wrap"><p class="error">${e(err.message)}</p><button class="button secondary" id="reload-page">Reload</button></div></section>`;$('#reload-page').onclick=()=>location.reload();}
}
start();
