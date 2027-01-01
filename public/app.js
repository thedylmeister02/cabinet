import { CATEGORIES, CURRENCIES, CONDITIONS, GRADES, money, parseMoney, validGTIN, validateItem, totals, filterItems, duplicateOf, parseBackup, toCSV, safeURL } from './core.js';
import { allItems, putItem, deleteItem, getSetting, setSetting, replaceItems } from './storage.js';
import { isNative, scanNative, shareFile, registerBackHandler } from './native.js';
import { matchToDraft } from './photo-match.js';

const $ = selector => document.querySelector(selector);
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const icons = {
  cabinet:'<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M4 12h16M12 3v18M8 7v2m8-2v2M8 16v2m8-2v2"/>',
  grid:'<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  chart:'<path d="M4 3v17h17M8 15v-4m5 4V7m5 8V4"/>',
  heart:'<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z"/>',
  settings:'<circle cx="12" cy="12" r="3"/><path d="m9 3-1 3-3 1-2 4 2 3v3l4 3 3-1 3 1 4-3v-3l2-3-2-4-3-1-1-3Z"/>',
  scan:'<path d="M8 3H3v5m13-5h5v5M3 16v5h5m8 0h5v-5M7 8v8m3-8v8m4-8v8m3-8v8"/>',
  plus:'<path d="M12 5v14M5 12h14"/>', search:'<circle cx="10" cy="10" r="6"/><path d="m15 15 6 6"/>',
  arrow:'<path d="M4 12h16m-6-6 6 6-6 6"/>', close:'<path d="m6 6 12 12M6 18 18 6"/>',
  download:'<path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5"/>', box:'<path d="m3 7 9-4 9 4-9 4-9-4v11l9 4 9-4V7M12 11v11M7 5l10 4"/>',
  shield:'<path d="m12 3 8 3v6c0 5-8 9-8 9s-8-4-8-9V6Z"/><path d="m8 12 3 3 5-6"/>',
  brick:'<path d="M3 8h18v13H3zM6 8V4h4v4m4 0V4h4v4M3 13h18"/>',
  card:'<rect x="5" y="2" width="14" height="20" rx="2"/><path d="m12 6 4 5-4 5-4-5Zm-4 13h8"/>',
  film:'<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M7 3v18M17 3v18M3 8h4m-4 8h4m10-8h4m-4 8h4"/>',
  figure:'<circle cx="12" cy="5" r="3"/><path d="m6 10 6-2 6 2 3 7-3 1-3-5v7h-3v-5h-1v5H8v-7l-3 5-3-1Z"/>'
};
const icon = name => `<svg viewBox="0 0 24 24" aria-hidden="true">${icons[name] || icons.box}</svg>`;
const categoryIcon = cat => cat === 'LEGO' ? 'brick' : cat === 'Trading cards' ? 'card' : ['DVD','Blu-ray'].includes(cat) ? 'film' : 'figure';
const artClass = cat => cat === 'LEGO' ? 'lego' : cat === 'Trading cards' ? 'cards' : ['DVD','Blu-ray'].includes(cat) ? 'film' : 'figure';
const art = item => item.photo ? `<img src="${esc(item.photo)}" alt="${esc(item.title)}" loading="lazy">` : icon(categoryIcon(item.category));
const opts = (list, selected) => list.map(x => `<option ${x === selected ? 'selected' : ''} value="${esc(x)}">${esc(x)}</option>`).join('');
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; };
let state = { items: [], page: 'collection', currency: 'EUR', theme: 'system', query: '', category: 'All', condition: 'All', sort: 'newest', demo: false, api: '', accessKey: '' };
function applyTheme(){document.documentElement.dataset.theme=state.theme==='system'?(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'):state.theme;}
let scanStream, scanTimer, toastTimer, lastFocus, queryTimer;
const modal = $('#modal');
function toast(message) { const el = $('#toast'); el.textContent = message; el.style.display = 'block'; clearTimeout(toastTimer); toastTimer = setTimeout(() => el.style.display = 'none', 4500); }
function stopCamera() { clearTimeout(scanTimer); scanStream?.getTracks().forEach(t => t.stop()); scanStream = null; }
function closeModal() { stopCamera(); modal.close(); lastFocus?.focus?.(); }
function showModal(title, body, intro = '') {
  stopCamera(); if (!modal.open) lastFocus = document.activeElement;
  modal.innerHTML = `<div class="modal-head"><h2 id="modal-title">${esc(title)}</h2><button class="btn icon" data-action="close" aria-label="Close dialog">${icon('close')}</button></div>${intro ? `<p class="modal-intro">${esc(intro)}</p>` : ''}${body}`;
  if (!modal.open) modal.showModal(); modal.scrollTop = 0;
}
modal.addEventListener('close', stopCamera);
modal.addEventListener('cancel', stopCamera);

function demoItems() {
  const rows = [
    ['The Mandalorian','Hot Toys','Hot Toys','TMS051 ? 1/6 scale','Sealed',28500,32000],
    ['Bonsai Tree','LEGO','LEGO','10281 ? Botanical Collection','Opened',4999,4500],
    ['Charizard ex','Trading cards','Pok?mon','Obsidian Flames ? 223/197','Opened',4200,5500],
    ['The Dark Knight Trilogy','Blu-ray','Warner Bros.','Collector\'s edition ? 3 films','Sealed',2999,3800],
    ['Spider-Man','Statues','Sideshow','Premium Format ? 1/4 scale','Opened',51000,56000],
    ['Stormtrooper','Action figures','Hasbro','The Black Series ? 6-inch','Sealed',2499,3000],
  ];
  return rows.map((r,i) => ({id:`demo-${i}`,title:r[0],category:r[1],brand:r[2],edition:r[3],condition:r[4],paid:r[5],value:r[6],currency:'EUR',status:'owned',quantity:1,grade:'Excellent',grading:'',barcode:'',location:'Display cabinet',store:'',notes:'Illustrative sample item. Prices are fictional, not market data.',photo:'',acquired:'',createdAt:new Date(Date.UTC(2026,0,20-i)).toISOString(),updatedAt:new Date().toISOString()}));
}
function visibleItems() { return state.demo ? demoItems() : state.items; }
function navButton(page, label, name, extra = '') { return `<button data-page="${page}" class="${state.page === page ? 'active' : ''}">${icon(name)}<span>${label}</span>${extra}</button>`; }
function render() {
  const items = visibleItems();
  $('#app').innerHTML = `<div class="shell"><aside class="sidebar"><a href="#" class="brand" data-page="collection"><img src="./icon.svg" alt=""><div>cabinet<small>FOR THE COLLECTOR</small></div></a><p class="nav-label">Your space</p><nav class="nav" aria-label="Main">${navButton('collection','Collection','grid',`<span class="badge">${items.filter(x=>x.status==='owned').length}</span>`)}${navButton('insights','Insights','chart')}${navButton('wishlist','Wishlist','heart')}${navButton('settings','Settings','settings')}</nav><div class="sidebar-foot"><div class="local-badge"><span></span> Saved on this device</div><p>A little order.<br>A lot of things you love.</p></div></aside><div class="workspace"><header class="topbar"><div class="breadcrumb">Your space <span>/</span><strong>${({collection:'Collection',insights:'Insights',wishlist:'Wishlist',settings:'Settings'})[state.page]}</strong></div><div class="mobile-brand"><img src="./icon.svg" alt="">cabinet</div><div class="topbar-actions"><span class="muted">${esc(state.currency)} collection</span><button class="avatar" data-page="settings" aria-label="Collection settings">DM</button></div></header><main id="main">${state.demo ? '<div class="notice demo"><span>Preview collection ? fictional prices ? changes disabled</span><button class="btn" data-action="exit-demo">Exit preview</button></div>' : ''}${state.page === 'settings' ? settingsPage() : state.page === 'insights' ? insightsPage(items) : collectionPage(items)}</main><footer class="footer"><span>Your collection. Your story.</span><span>Private by default ? Back up regularly</span></footer></div><nav class="bottom-nav" aria-label="Mobile navigation">${navButton('collection','Collection','grid')}${navButton('insights','Insights','chart')}<button class="scan-tab" data-action="scan">${icon('scan')}<span>Scan</span></button>${navButton('wishlist','Wishlist','heart')}${navButton('settings','Settings','settings')}</nav></div>`;
}
function collectionPage(items) {
  const wish = state.page === 'wishlist'; const t = totals(items, state.currency);
  return `<section class="page-heading"><div><div class="eyebrow">${wish ? 'The next great find' : 'A home for your favourites'}</div><h1>${wish ? 'Your wishlist' : 'Your collection'}</h1><p>${wish ? 'Keep an eye on the pieces you would love to own.' : 'Every piece has a story. Keep yours together.'}</p></div><div class="actions"><button class="btn" data-action="scan">${icon('scan')} Scan item</button><button class="btn primary" data-action="add">${icon('plus')} Add item</button></div></section>${wish ? '' : `<div class="hero-grid"><section class="hero"><div class="eyebrow">Your recorded collection value</div><div class="hero-amount">${money(t.value,state.currency)}</div><p class="hero-sub">${t.valued} of ${t.count} items valued ? your estimates</p><div class="hero-bottom"><div>Purchase cost<strong>${money(t.paid,state.currency)}</strong></div><div>In your cabinet<strong>${t.count} pieces</strong></div><div>Categories<strong>${new Set(items.filter(x=>x.status==='owned').map(x=>x.category)).size} / 7</strong></div></div><div class="hero-art">${icon('cabinet')}</div></section><section class="aside-card"><div><div class="eyebrow">Less typing. More collecting.</div><h2>A new find?</h2><p>Photograph your figure, compare listings, and add the right match to your cabinet.</p></div><button class="link" data-action="scan">Scan your next piece ${icon('arrow')}</button></section></div>${t.otherCurrency ? `<div class="notice">${t.otherCurrency} entries use another currency and are excluded from these totals. Change the display currency in Settings to see them. No exchange rate is assumed.</div>` : ''}`}
  <div class="section-head"><h2>${wish ? 'The wish list' : 'In your cabinet'} <span id="result-count"></span></h2><span class="muted">Made to be collected</span></div><div class="categories" aria-label="Category filters">${['All',...CATEGORIES].map(cat=>`<button class="chip ${state.category===cat?'active':''}" data-category="${cat}" aria-pressed="${state.category===cat}">${cat==='All'?icon('grid'):icon(categoryIcon(cat))}${cat==='All'?'All pieces':cat}</button>`).join('')}</div><div class="toolbar"><label class="search">${icon('search')}<input id="search" type="search" placeholder="Search your collection." aria-label="Search collection" value="${esc(state.query)}"></label><select id="condition-filter" aria-label="Filter by packaging">${opts(['All',...CONDITIONS],state.condition)}</select><select id="sort" aria-label="Sort collection"><option value="newest" ${state.sort==='newest'?'selected':''}>Recently added</option><option value="cards">Cardmarket - trading card</option><option value="title" ${state.sort==='title'?'selected':''}>Name A-Z</option><option value="category" ${state.sort==='category'?'selected':''}>Category</option></select></div><div id="collection-grid" class="collection-grid">${cardsMarkup(items)}</div>`;
}
function cardsMarkup(items) {
  const filtered = filterItems(items,{...state,status:state.page==='wishlist'?'wish':'owned'});
  queueMicrotask(()=>{ if ($('#result-count')) $('#result-count').textContent = String(filtered.length); });
  if (!filtered.length) return `<section class="empty">${icon('cabinet')}<h2>${items.some(x=>x.status===(state.page==='wishlist'?'wish':'owned')) ? 'No pieces found' : 'Make room for what you love'}</h2><p>${state.query || state.category !== 'All' || state.condition !== 'All' ? 'Try another search or clear your filters.' : 'From your first figure to your favourite box set. Add a piece and start building your personal archive.'}</p><div class="actions"><button class="btn primary" data-action="${state.query || state.category!=='All'||state.condition!=='All' ? 'clear-filters' : 'add'}">${icon('plus')}${state.query || state.category!=='All'||state.condition!=='All' ? 'Clear filters' : 'Add your first item'}</button>${!state.items.length&&!state.demo?'<button class="btn" data-action="demo">Explore a sample collection</button>':''}</div></section>`;
  return filtered.map(x=>`<button class="item-card" data-item="${esc(x.id)}" aria-label="View ${esc(x.title)}"><div class="item-art ${artClass(x.category)}"><span class="condition-tag">${x.condition==='Sealed'?'?':'	'} ${x.condition}</span>${art(x)}</div><div class="item-body"><div class="item-category">${esc(x.category)}${x.quantity>1?` ? ?${x.quantity}`:''}</div><h3>${esc(x.title)}</h3><div class="item-edition">${esc(x.edition || x.brand || 'Your personal collection')}</div><div class="item-prices"><div><small>${x.status==='wish'?'Target / estimate':'Your value ? each'}</small><strong>${x.value===null?'Not valued':money(x.value,x.currency)}</strong></div><div class="cost"><small>${x.status==='wish'?'Budget ? each':'Paid ? each'}</small>${x.paid===null?'-':money(x.paid,x.currency)}</div></div></div></button>`).join('');
}
function refreshGrid() { const grid=$('#collection-grid'); if(grid)grid.innerHTML=cardsMarkup(visibleItems()); }
function insightsPage(items) {
  const t = totals(items,state.currency); const diff = t.comparableValue-t.comparableCost;
  return `<section class="page-heading"><div><div class="eyebrow">The bigger picture</div><h1>Collection insights</h1><p>Your recorded values, with the numbers kept honest.</p></div><button class="btn" data-action="csv">${icon('download')} Export CSV</button></section><div class="metric-grid"><section class="panel metric"><small>RECORDED VALUE</small><strong>${money(t.value,state.currency)}</strong></section><section class="panel metric"><small>RECORDED COST</small><strong>${money(t.paid,state.currency)}</strong></section><section class="panel metric"><small>COMPARABLE DIFFERENCE</small><strong>${money(diff,state.currency)}</strong></section></div><div class="notice">${t.valued}/${t.count} pieces have a value; ${t.costKnown}/${t.count} have a purchase cost in ${state.currency}. Difference uses only pieces with both figures. These are your estimates, not realised profits. ${t.otherCurrency?`${t.otherCurrency} entries in other currencies are excluded.`:''}</div><div class="settings-grid"><section class="panel"><h2>Value by category</h2><p>Recorded values in ${state.currency}, including quantity.</p>${CATEGORIES.map(cat=>{const amount=items.filter(x=>x.status==='owned'&&x.category===cat&&x.currency===state.currency).reduce((s,x)=>s+(x.value??0)*x.quantity,0);return `<div class="bar-row"><span>${cat}</span><div class="bar"><span style="width:${t.value?amount/t.value*100:0}%"></span></div><strong>${money(amount,state.currency)}</strong></div>`;}).join('')}</section><section class="panel"><h2>Preserved or enjoyed</h2><p>Packaging status across your owned collection, all currencies.</p>${CONDITIONS.map(c=>{const count=items.filter(x=>x.status==='owned'&&x.condition===c).reduce((s,x)=>s+x.quantity,0);return `<div class="bar-row"><span>${c}</span><div class="bar"><span style="width:${count?count/Math.max(1,items.filter(x=>x.status==='owned').reduce((s,x)=>s+x.quantity,0))*100:0}%"></span></div><strong>${count} pieces</strong></div>`;}).join('')}<div class="notice">Opened doesn't mean damaged. Track the item's physical grade separately from its packaging.</div></section></div>`;
}
function settingsPage() {
  return `<section class="page-heading"><div><div class="eyebrow">Your cabinet, your way</div><h1>Settings & backup</h1><p>Keep your collection organised, portable, and yours.</p></div></section><div class="settings-grid"><section class="panel"><h2>Collection preferences</h2><p>Currency changes the dashboard view and the default for new items. Existing prices keep their original currency.</p><label class="field">Display currency<select id="currency">${opts(CURRENCIES,state.currency)}</select></label></section><section class="panel"><h2>Back up your collection</h2><p>A JSON backup includes every item and its photos. CSV exports your catalogue for a spreadsheet. Keep backups somewhere safe; clearing app data removes your collection.</p><div class="actions"><button class="btn primary" data-action="backup">${icon('download')} Full backup</button><button class="btn" data-action="csv">CSV</button><button class="btn" data-action="restore">Restore</button></div><input type="file" id="restore-file" accept=".json,application/json" class="hidden"></section><section class="panel"><h2>Catalogue & pricing connection</h2><p>Connect your Cabinet server for eBay photo, barcode and title matches and LEGO set details. Without a server, manual entry and offline collection tracking still work.</p><form id="connection-form"><div class="form-grid"><label class="field full">Server URL<input name="api" type="url" placeholder="https://your-cabinet-server.example" value="${esc(state.api)}"><small>Leave blank to use this website's server. Android requires HTTPS.</small></label><label class="field full">Private beta access key<input name="key" type="password" autocomplete="off" value="${esc(state.accessKey)}"><small>Session only. Not stored in backups or on disk.</small></label></div><div class="actions" style="margin-top:16px"><button class="btn primary" type="submit">Save connection</button><button class="btn" type="button" data-action="connection-test">Test connection</button></div><p id="connection-status" role="status"></p></form></section><section class="panel"><h2>Private by default</h2><ul class="privacy-list"><li>Your saved collection stays on this device.</li><li>No account, advertising, or analytics are included.</li><li>Barcode, title or set number is sent to your configured server only when you request a lookup.</li><li>The server queries eBay or Rebrickable. Your collection and purchase prices are not sent.</li><li>Photo search sends your resized image to your server and eBay only after consent. Saved collection photos stay local. Listing thumbnails load from eBay.</li></ul><button class="btn" data-action="demo">Explore sample collection</button></section><section class="panel"><h2>Start fresh</h2><p>Delete all collection and wishlist entries on this device. Export a backup first if you want to keep them.</p><button class="btn danger" data-action="erase">Delete collection</button></section><section class="panel"><h2>About Cabinet</h2><p>Version 0.2 ? Private beta<br>Built for statues, action figures, Hot Toys, LEGO, DVDs, Blu-rays and trading cards.</p><p>Marketplace listings are asking prices, not sold-price valuations. Confirm edition, region, completeness, grading and packaging before comparing.</p></section></div>`;
}
function newItem(prefill={}) { const date=new Date().toISOString(); return {id:crypto.randomUUID(),title:'',category:'Statues',condition:'Sealed',grade:'Mint',status:state.page==='wishlist'?'wish':'owned',currency:state.currency,quantity:1,paid:null,value:null,brand:'',edition:'',grading:'',barcode:'',location:'',store:'',acquired:'',notes:'',photo:'',createdAt:date,updatedAt:date,...prefill}; }
function formField(name,label,value='',type='text',extra='') { return `<label class="field">${label}<input name="${name}" type="${type}" value="${esc(value)}" ${extra}></label>`; }
function openEditor(item=newItem()) {
  if(state.demo) return toast('Exit the preview to add or edit your own items.');
  const exists=state.items.some(x=>x.id===item.id); let photo=item.photo;
  showModal(exists?'Edit your piece':'A new addition',`<form id="item-form"><div class="photo-picker"><img class="photo-thumb" id="photo-thumb" src="${photo?esc(photo):'./icon.svg'}" alt="Item photo preview"><div><label class="field">Add a photo<input id="photo-file" type="file" accept="image/jpeg,image/png,image/webp"></label><p>Saved on this device. JPG, PNG or WebP, up to 10 MB.</p><button class="inline-link" type="button" id="remove-photo">Remove photo</button></div></div><fieldset><legend>The piece</legend><div class="form-grid"><label class="field full">Item name *<input name="title" maxlength="180" required value="${esc(item.title)}" placeholder="e.g. The Mandalorian"></label><label class="field">Category<select name="category">${opts(CATEGORIES,item.category)}</select></label><label class="field">Collection<select name="status"><option value="owned" ${item.status==='owned'?'selected':''}>Owned</option><option value="wish" ${item.status==='wish'?'selected':''}>Wishlist</option></select></label>${formField('brand','Brand / maker',item.brand,'text','maxlength="200"')}${formField('edition','Edition / set / model',item.edition,'text','maxlength="200" placeholder="Set, variant, scale or region"')}${formField('barcode','Barcode (UPC / EAN)',item.barcode,'text','inputmode="numeric" maxlength="14"')}${formField('quantity','Quantity',item.quantity,'number','min="1" max="9999" required')}</div></fieldset><fieldset><legend>Condition & value</legend><div class="form-grid"><label class="field">Packaging<select name="condition">${opts(CONDITIONS,item.condition)}</select></label><label class="field">Physical condition<select name="grade">${opts(GRADES,item.grade)}</select></label>${formField('grading','Grading / certificate',item.grading,'text','maxlength="200" placeholder="Optional, e.g. PSA 9"')}<label class="field">Currency<select name="currency">${opts(CURRENCIES,item.currency)}</select></label>${formField('paid','Purchase cost / wish budget ? each',item.paid===null?'':(item.paid/100).toFixed(2),'text','inputmode="decimal" placeholder="Optional"')}${formField('value','Your estimated value ? each',item.value===null?'':(item.value/100).toFixed(2),'text','inputmode="decimal" placeholder="Optional"')}<small class="field full muted">Leave unknown prices blank. Zero means free. Scanning cannot determine what you paid.</small></div></fieldset><fieldset><legend>Its story</legend><div class="form-grid">${formField('acquired','Purchase date',item.acquired,'date',`max="${today()}"`)}${formField('store','Purchased from',item.store,'text','maxlength="200"')}${formField('location','Shelf / storage location',item.location,'text','maxlength="200"')}<label class="field full">Notes<textarea name="notes" maxlength="5000" placeholder="Accessories, box condition, provenance.">${esc(item.notes)}</textarea></label></div></fieldset><p id="form-error" class="form-error" role="alert"></p><div class="form-actions"><button class="btn" type="button" data-action="close">Cancel</button><button class="btn primary" type="submit">${exists?'Save changes':'Add to cabinet'}</button></div></form>`, 'Capture the details that make this one yours.');
  $('#remove-photo').onclick=()=>{photo='';$('#photo-thumb').src='./icon.svg';$('#photo-file').value='';};
  let photoPending=false;
  $('#photo-file').onchange=async e=>{const file=e.target.files[0];if(!file)return;photoPending=true;try{photo=await resizePhoto(file);$('#photo-thumb').src=photo;}catch(err){toast(err.message);}finally{photoPending=false;}};
  $('#item-form').onsubmit=async e=>{
    e.preventDefault(); const error=$('#form-error'); const submit=e.target.querySelector('[type=submit]');
    try { if(photoPending)throw new Error('Please wait for the photo to finish.'); const f=Object.fromEntries(new FormData(e.target));
      const updated={...item,...f,title:f.title.trim(),edition:f.edition.trim(),barcode:f.barcode.trim(),quantity:Number(f.quantity),paid:parseMoney(f.paid,true),value:parseMoney(f.value,true),photo,updatedAt:new Date().toISOString()};
      if(updated.barcode&&!validGTIN(updated.barcode))throw new Error('That barcode has an invalid UPC/EAN check digit. Check the number, or leave it blank.');
      validateItem(updated); const duplicate=duplicateOf(state.items,updated);
      if(duplicate&&!e.target.dataset.duplicateConfirmed){error.innerHTML=`You already have "${esc(duplicate.title)}". Save a separate copy? <label class="check"><input type="checkbox" id="duplicate-confirm"> Yes, this is a separate entry</label>`;$('#duplicate-confirm').onchange=ev=>{e.target.dataset.duplicateConfirmed=ev.target.checked?'yes':'';};return;}
      submit.disabled=true;await putItem(updated);state.items=await allItems();closeModal();render();toast(exists?'Changes saved.':'A new piece, safely in your cabinet.');
    }catch(err){error.textContent=err.message;submit.disabled=false;}
  };
}
async function resizePhoto(file) {
  if(file.size>10*1024*1024)throw new Error('Choose a photo smaller than 10 MB.');
  if(!['image/jpeg','image/png','image/webp'].includes(file.type))throw new Error('Choose a JPG, PNG or WebP photo.');
  const bitmap=await createImageBitmap(file); const scale=Math.min(1,1000/Math.max(bitmap.width,bitmap.height));
  const canvas=document.createElement('canvas');canvas.width=Math.round(bitmap.width*scale);canvas.height=Math.round(bitmap.height*scale);canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close();
  const result=canvas.toDataURL('image/jpeg',.78);if(result.length>1500000)throw new Error('Photo is too detailed. Try a smaller image.');return result;
}
function openDetail(id) {
  const item=visibleItems().find(x=>x.id===id);if(!item)return;
  const detail=(label,value)=>`<div><dt>${label}</dt><dd>${esc(value || '-')}</dd></div>`;
  showModal(item.title,`<div class="item-art detail-art ${artClass(item.category)}"><span class="condition-tag">${item.condition}</span>${art(item)}</div><dl class="detail-grid">${detail('Category',item.category)}${detail('Brand / maker',item.brand)}${detail('Edition / model',item.edition)}${detail('Quantity',item.quantity)}${detail('Physical condition',item.grade)}${detail('Grading',item.grading)}${detail('Paid / budget ? each',item.paid===null?'Not recorded':money(item.paid,item.currency))}${detail('Your value ? each',item.value===null?'Not valued':money(item.value,item.currency))}${detail('Barcode',item.barcode)}${detail('Location',item.location)}${detail('Purchased',item.acquired)}${detail('Purchased from',item.store)}</dl>${item.notes?`<p class="detail-notes">${esc(item.notes)}</p>`:''}<div class="notice">Your estimate is separate from marketplace asking prices. Compare the exact variant, condition and packaging.</div><div class="form-actions"><button class="btn danger" id="delete-item">Delete</button><button class="btn" id="price-item">Check listings</button><button class="btn primary" id="edit-item">Edit piece</button></div>`,item.status==='wish'?'On your wishlist':'In your collection');
  $('#edit-item').onclick=()=>openEditor(item);
  $('#price-item').onclick=()=>openLookup({query:item.title,category:item.category,item});
  $('#delete-item').onclick=()=>{if(state.demo)return toast('Sample entries cannot be changed.');confirmDialog('Remove this piece?',`"${item.title}" will be removed from this device. You can undo immediately after deleting.`,async()=>{await deleteItem(id);state.items=await allItems();render();showModal('Piece removed',`<p class="confirm-title">${esc(item.title)} has been removed.</p><div class="form-actions"><button class="btn" data-action="close">Done</button><button class="btn primary" id="undo-delete">Undo deletion</button></div>`);$('#undo-delete').onclick=async()=>{try{await putItem(item);state.items=await allItems();render();closeModal();toast('Item restored.');}catch(e){toast(e.message);}};});};
}
function confirmDialog(title,message,action) {
  showModal(title,`<p class="confirm-title">${esc(message)}</p><div class="form-actions"><button class="btn" data-action="close">Cancel</button><button class="btn danger" id="confirm-action">Confirm</button></div>`);
  $('#confirm-action').onclick=async e=>{e.target.disabled=true;try{await action();}catch(err){toast(err.message);if(e.target.isConnected)e.target.disabled=false;}};
}
async function api(path,params={},body=null) {
  const base=state.api||location.origin;if(isNative()&&!state.api)throw new Error('Add your HTTPS Cabinet server in Settings to enable catalogue lookups.');
  const url=new URL(path,base);Object.entries(params).forEach(([k,v])=>{if(v)url.searchParams.set(k,v);});
  const response=await fetch(url,{method:body?'POST':'GET',headers:{...(state.accessKey?{'X-Cabinet-Key':state.accessKey}:{}),...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(30000),credentials:'omit'});
  const result=await response.json();if(!response.ok)throw new Error(result.error||'The catalogue is unavailable. Try manual entry.');return result;
}
function openLookup({query='',barcode='',category='Statues',item=null}={}) {
  if(state.demo)return toast('Exit preview to look up your own pieces.');
  showModal(item?'Compare marketplace listings':'Find your piece',`<form id="lookup-form"><div class="form-grid"><label class="field full">Title, UPC/EAN or LEGO set number<input name="query" id="lookup-query" value="${esc(barcode||query)}" required maxlength="180" placeholder="e.g. Hot Toys TMS051 or 10281-1"></label><label class="field">Search type<select name="mode"><option value="cards">Cardmarket - trading card</option><option value="title" ${barcode?'':'selected'}>eBay ? title</option><option value="barcode" ${barcode?'selected':''}>eBay ? barcode</option><option value="lego">LEGO ? set number</option></select></label><label class="field">Marketplace<select name="marketplace"><option value="EBAY_IE">Ireland ? EUR</option><option value="EBAY_GB">United Kingdom ? GBP</option><option value="EBAY_US">United States ? USD</option><option value="EBAY_DE">Germany ? EUR</option></select></label></div><div class="scan-options"><button class="btn primary" type="submit">${icon('search')} Find matches</button><button class="btn" type="button" id="scan-camera">${icon('scan')} Scan barcode</button>${!item?'<button class="btn" type="button" id="manual-entry">Enter manually</button>':''}</div></form><div id="lookup-results" aria-live="polite"><p class="scan-help">${item?'Review the exact edition and condition. Prices exclude shipping and tax.':'Confirm the right variant before adding it. You will enter the price you paid on the next screen.'}</p></div>`, 'Searches leave your device. Your collection and purchase prices stay private.');
  const modeSelect=$('select[name="mode"]');
  $('#scan-camera').onclick=()=>startScan(category);
  const soldButton=document.createElement('button');soldButton.type='button';soldButton.className='btn';soldButton.textContent='Find sold prices';$('select[name="marketplace"]').closest('.form-grid').parentElement.querySelector('.scan-options').prepend(soldButton);
  soldButton.onclick=async()=>{const q=$('#lookup-query').value.trim(),marketplace=$('select[name="marketplace"]').value,results=$('#lookup-results');if(!q)return;results.innerHTML='<p class="scan-help">Loading recent sold prices.</p>';try{const response=await api('/api/sold-search',{q,marketplace});results.innerHTML=`<div class="notice">${esc(response.notice)}</div>${response.items.length?response.items.map(x=>`<div class="market-result"><div><h3>${esc(x.title)}</h3><p>${x.price===null?'No price':money(x.price,x.currency)} sold${x.soldAt?'  '+esc(x.soldAt):''}</p></div></div>`).join(''):'<p class="scan-help">No sold matches found.</p>'}`;}catch(err){results.innerHTML=`<p class="form-error">${esc(err.message)}</p>`;}};
  if($('#manual-entry'))$('#manual-entry').onclick=()=>openEditor(newItem({barcode:validGTIN($('#lookup-query').value)?$('#lookup-query').value:'',title:validGTIN($('#lookup-query').value)?'':$('#lookup-query').value,category}));
  $('#lookup-form').onsubmit=async e=>{
    e.preventDefault();const f=Object.fromEntries(new FormData(e.target));const results=$('#lookup-results');const button=e.target.querySelector('[type=submit]');button.disabled=true;results.innerHTML='<p class="scan-help">Searching the catalogue.</p>';
    try{if(f.mode==='barcode'&&!validGTIN(f.query))throw new Error('Enter a valid UPC or EAN barcode.');const response=await api('/api/search',{q:f.query,mode:f.mode,marketplace:f.marketplace});if(!results.isConnected)return;
      results.innerHTML=`<div class="notice">${esc(response.notice)}</div>${response.items.length?response.items.map((match,i)=>`<div class="market-result"><div><h3>${esc(match.title)}</h3><p>${esc(match.condition||match.source)}${match.price!==null?` ? ${money(match.price,match.currency)} asking`:''}</p><p>${match.url?`<a class="inline-link" href="${esc(safeURL(match.url))}" target="_blank" rel="noopener noreferrer">View source ?</a>`:''}</p></div>${!item?`<button class="btn" type="button" data-match="${i}">Use details</button>`:''}</div>`).join(''):'<p class="scan-help">No matches found. Try the title, or enter your item manually.</p>'}`;
      results.querySelectorAll('[data-match]').forEach(btn=>btn.onclick=()=>{const match=response.items[Number(btn.dataset.match)];openEditor(newItem({title:match.title.slice(0,180),barcode:f.mode==='barcode'?f.query:'',category:f.mode==='lego'?'LEGO':category,brand:f.mode==='lego'?'LEGO':'',edition:match.edition||'',notes:`Catalogue reference: ${match.source}${match.url?' - '+safeURL(match.url):''}. Confirm edition and packaging.`,currency:CURRENCIES.includes(match.currency)?match.currency:state.currency}));});
    }catch(err){if(results.isConnected)results.innerHTML=`<p class="form-error">${esc(err.message)}</p><p class="scan-help">You can still add the item manually. No collection data has changed.</p>`;}finally{if(button.isConnected)button.disabled=false;}
  };
}
async function startScan(category='Statues') {
  if(isNative()){try{const code=await scanNative();if(code)openLookup({barcode:code,category});}catch{toast('Scan cancelled or camera unavailable. You can type the barcode.');}return;}
  if(!('BarcodeDetector' in window)||!navigator.mediaDevices?.getUserMedia){toast('Camera scanning is unavailable in this browser. Type the barcode, or use the Android app.');return;}
  showModal('Scan the packaging',`<p class="scan-help">Position the UPC or EAN barcode inside the frame. Only the barcode number is used.</p><div class="scan-window"><video id="scan-video" autoplay playsinline muted></video><div class="scan-frame"></div></div><p id="scan-status" class="scan-help" role="status">Opening your camera.</p><button class="btn" id="type-barcode">Type barcode instead</button>`);
  $('#type-barcode').onclick=()=>openLookup({category});
  try{
    const stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}},audio:false});
    if(!modal.open||!$('#scan-video')){stream.getTracks().forEach(t=>t.stop());return;}scanStream=stream;const video=$('#scan-video');video.srcObject=stream;await video.play();
    const supported=await BarcodeDetector.getSupportedFormats();const formats=['ean_13','ean_8','upc_a','upc_e'].filter(x=>supported.includes(x));if(!formats.length)throw new Error('This camera does not support UPC/EAN detection.');
    const detector=new BarcodeDetector({formats});$('#scan-status').textContent='Ready. Hold the barcode steady.';
    const tick=async()=>{if(!scanStream||!modal.open)return;try{const found=await detector.detect(video);const match=found.find(x=>validGTIN(x.rawValue));if(match){stopCamera();openLookup({barcode:match.rawValue,category});return;}}catch{}scanTimer=setTimeout(tick,250);};tick();
  }catch(err){stopCamera();if($('#scan-status'))$('#scan-status').textContent='Camera access failed. Allow camera permission or type the barcode instead.';}
}

function openPhotoScan() {
  if(state.demo)return toast('Exit preview to scan your own figures.');
  let photo='',photoVersion=0,searchVersion=0;
  showModal('Scan a figure',`<p class="scan-help">Photograph one figure against a plain background. Include its base or box if it identifies the edition. We will find visually similar eBay listings for you to confirm.</p><div class="photo-scan-image" id="figure-photo-preview">${icon('figure')}<span>No photo selected</span></div><div class="scan-options"><label class="btn primary">Take photo<input class="hidden" id="figure-camera-file" type="file" accept="image/*" capture="environment"></label><label class="btn">Upload photo<input class="hidden" id="figure-upload-file" type="file" accept="image/jpeg,image/png,image/webp"></label><button class="btn" id="figure-barcode">Barcode / title instead</button></div><form id="figure-search-form"><div class="form-grid"><label class="field">Category<select name="category">${opts(['Action figures','Hot Toys','Statues','LEGO','Trading cards','DVD','Blu-ray'],'Action figures')}</select></label><label class="field">Search marketplace<select name="marketplace"><option value="EBAY_IE">Ireland (EUR)</option><option value="EBAY_GB">United Kingdom (GBP)</option><option value="EBAY_US">United States (USD)</option><option value="EBAY_DE">Germany (EUR)</option></select></label></div><label class="check"><input type="checkbox" name="consent" required> Send this resized photo to my Cabinet server and eBay to find similar listings. Avoid people, receipts and private information in the picture.</label><div class="actions"><button class="btn primary" type="submit" id="figure-find" disabled>Find figure & prices</button><button class="btn" type="button" id="figure-manual">Add manually</button></div></form><div id="figure-results" aria-live="polite"></div>`, 'Photo  matching listings  confirm  add to collection');
  const form=$('#figure-search-form'),results=$('#figure-results'),find=$('#figure-find'),preview=$('#figure-photo-preview');
  const select=async e=>{
    const file=e.target.files[0];if(!file)return;
    const version=++photoVersion;++searchVersion;photo='';find.disabled=true;results.innerHTML='';preview.textContent='Preparing photo...';
    try {const resized=await resizePhoto(file);if(!preview.isConnected||version!==photoVersion)return;photo=resized;preview.innerHTML=`<img src="${esc(photo)}" alt="Your figure photo">`;find.disabled=false;}
    catch(error){if(preview.isConnected&&version===photoVersion){preview.textContent='Choose another photo';results.innerHTML=`<p class="form-error">${esc(error.message)}</p>`;}}
  };
  $('#figure-camera-file').onchange=select;$('#figure-upload-file').onchange=select;
  $('#figure-barcode').onclick=()=>openLookup();
  $('#figure-manual').onclick=()=>openEditor(newItem({photo,category:form.elements.category.value}));
  form.onsubmit=async e=>{
    e.preventDefault();if(!photo)return;
    const version=++searchVersion,submittedPhoto=photo,category=form.elements.category.value;
    find.disabled=true;results.innerHTML='<p class="scan-help">Finding visually similar listings...</p>';
    try{
      const response=await api('/api/search-image',{}, {image:submittedPhoto,marketplace:form.elements.marketplace.value});
      if(!results.isConnected||version!==searchVersion)return;
      results.innerHTML=`<div class="notice">${esc(response.notice)}</div>${response.items.length?`<p class="scan-help">${response.items.length} possible matches. Select the same maker, scale and edition. A similar-looking figure can have a very different price.</p><div class="figure-matches">${response.items.map((match,i)=>`<article class="figure-match">${match.image?`<img src="${esc(safeURL(match.image))}" alt="${esc(match.title)}" loading="lazy" referrerpolicy="no-referrer">`:`<div class="figure-no-image">${icon('figure')}</div>`}<h3>${esc(match.title)}</h3><p>${esc(match.condition)}</p><strong>${match.price===null?'No price':esc(money(match.price,match.currency))}</strong><small>Asking price ? shipping excluded</small><a class="inline-link" href="${esc(safeURL(match.url))}" target="_blank" rel="noopener noreferrer">Inspect listing</a><button type="button" class="btn primary" data-figure-match="${i}">This matches my figure</button></article>`).join('')}</div>`:'<p class="scan-help">No fixed-price matches found. Try a clearer photo, another marketplace, or search the maker and model using Barcode / title instead.</p>'}`;
      results.querySelectorAll('[data-figure-match]').forEach(button=>button.onclick=()=>confirmFigureMatch(response.items[Number(button.dataset.figureMatch)],submittedPhoto,category,response.searchedAt));
    }catch(error){if(results.isConnected&&version===searchVersion)results.innerHTML=`<p class="form-error">${esc(error.name==='TimeoutError'?'Search timed out. Try again.':error.message)}</p><p class="scan-help">No item has been added. You can still add your photo and details manually.</p>`;}
    finally{if(find.isConnected&&version===searchVersion)find.disabled=!photo;}
  };
}
function confirmFigureMatch(match,photo,category,searchedAt) {
  const hasPrice=Number.isSafeInteger(match.price)&&match.price>=0&&CURRENCIES.includes(match.currency);
  showModal('Confirm your match',`<h3>${esc(match.title)}</h3><p class="scan-help">Seller condition: ${esc(match.condition)}. Your own figure may differ.</p><div class="notice">${hasPrice?`${money(match.price,match.currency)} asking price`:'No supported price available'} ? - not a completed sale. Check the listing is for one complete figure, not an accessory, bundle, deposit or reproduction.</div><form id="confirm-figure-form"><label class="field">Your figure packaging<select name="condition" required><option value="">Choose opened or sealed</option>${opts(CONDITIONS,'')}</select></label><label class="check"><input name="confirmed" type="checkbox" required> I checked the maker, scale and edition and this is the same figure.</label>${hasPrice?'<label class="check"><input name="usePrice" type="checkbox"> Use this listing asking price as my estimated value. I can edit it next.</label>':''}<p class="scan-help">The next screen lets you enter what you paid and review the physical condition. Nothing is saved until you choose Add to cabinet.</p><p class="form-error" id="match-error" role="alert"></p><div class="form-actions"><button class="btn" type="button" data-action="scan">Try another scan</button><button class="btn primary" type="submit">Continue to add</button></div></form>`);
  $('#confirm-figure-form').onsubmit=e=>{e.preventDefault();try{const f=new FormData(e.target);const draft=matchToDraft(match,{photo,category,condition:f.get('condition'),confirmed:f.has('confirmed'),usePrice:f.has('usePrice'),searchedAt});openEditor(newItem(draft));}catch(error){$('#match-error').textContent=error.message;}};
}

async function exportData(csv=false) {
  if(state.demo)return toast('Exit preview to export your collection.');
  const data=csv?toCSV(state.items):JSON.stringify({app:'cabinet',version:1,exportedAt:new Date().toISOString(),items:state.items},null,2);
  await shareFile(`cabinet-${today()}.${csv?'csv':'json'}`,data,csv?'text/csv':'application/json');toast(csv?'CSV export prepared.':'Full backup prepared. Keep it somewhere safe.');
}
document.addEventListener('click',async e=>{
  const target=e.target.closest('button,a');if(!target)return;
  try{
    if(target.dataset.page){e.preventDefault();state.page=target.dataset.page;state.query='';state.category='All';state.condition='All';render();window.scrollTo(0,0);return;}
    if(target.dataset.category){state.category=target.dataset.category;render();return;}
    if(target.dataset.item){openDetail(target.dataset.item);return;}
    const action=target.dataset.action;if(!action)return;
    if(action==='close')closeModal();
    else if(action==='add')openEditor();
    else if(action==='scan')openPhotoScan();
    else if(action==='demo'){state.demo=true;state.page='collection';state.query='';state.category='All';state.condition='All';render();}
    else if(action==='exit-demo'){state.demo=false;state.query='';state.category='All';state.condition='All';render();}
    else if(action==='clear-filters'){state.query='';state.category='All';state.condition='All';render();}
    else if(action==='backup')await exportData();
    else if(action==='csv')await exportData(true);
    else if(action==='restore')$('#restore-file').click();
    else if(action==='erase'){if(state.demo)return toast('Exit preview first.');showModal('Delete your entire collection?',`<p class="confirm-title">This removes all owned items, wishlist entries and photos on this device. Export a backup first. Type DELETE to continue.</p><label class="field">Confirmation<input id="erase-text" autocomplete="off"></label><div class="form-actions"><button class="btn" data-action="close">Cancel</button><button class="btn danger" id="erase-confirm" disabled>Delete everything</button></div>`);$('#erase-text').oninput=e=>$('#erase-confirm').disabled=e.target.value!=='DELETE';$('#erase-confirm').onclick=async()=>{try{await replaceItems([]);state.items=[];closeModal();render();toast('Collection deleted.');}catch(err){toast(err.message);}};}
    else if(action==='connection-test'){const result=await api('/api/status');$('#connection-status').textContent=`Connected ? eBay ${result.ebay?'configured':'not configured'} ? Rebrickable ${result.rebrickable?'configured':'not configured'}`;}
  }catch(err){toast(err.message);}
});
document.addEventListener('click',async e=>{const b=e.target.closest('[data-theme-choice]');if(!b)return;state.theme=b.dataset.themeChoice;await setSetting('theme',state.theme);applyTheme();closeModal();render();});
document.addEventListener('input',e=>{if(e.target.id==='search'){state.query=e.target.value;clearTimeout(queryTimer);queryTimer=setTimeout(refreshGrid,100);}});
document.addEventListener('change',async e=>{
  try{
    if(e.target.id==='condition-filter'){state.condition=e.target.value;refreshGrid();}
    if(e.target.id==='sort'){state.sort=e.target.value;refreshGrid();}
    if(e.target.id==='currency'){await setSetting('currency',e.target.value);state.currency=e.target.value;render();toast('Display currency updated.');}
    if(e.target.id==='theme'){await setSetting('theme',e.target.value);state.theme=e.target.value;applyTheme();render();toast('Appearance updated.');}
    if(e.target.id==='restore-file'){
      const file=e.target.files[0];e.target.value='';if(!file)return;if(file.size>50*1024*1024)throw new Error('Backup exceeds 50 MB.');const items=parseBackup(await file.text());
      confirmDialog('Restore this backup?',`Replace your current ${state.items.length} entries with ${items.length} entries from this backup? This includes photos. Export your current collection first if you need to keep it.`,async()=>{await replaceItems(items);state.items=await allItems();closeModal();render();toast('Backup restored.');});
    }
  }catch(err){toast(err.message);}
});
document.addEventListener('submit',async e=>{
  if(e.target.id!=='connection-form')return;e.preventDefault();
  try{const f=Object.fromEntries(new FormData(e.target));const url=f.api.trim();if(url){const parsed=new URL(url);if(parsed.protocol!=='https:'||parsed.username||parsed.password||parsed.search||parsed.hash||parsed.pathname!=='/')throw new Error('Use an HTTPS server origin, without credentials, paths or query strings.');}await setSetting('api',url);state.api=url;await setSetting('accessKey',f.key);state.accessKey=f.key;toast('Connection saved.');}catch(err){toast(err.message);}
});
async function boot() {
  try{state.items=await allItems();state.currency=(await getSetting('currency'))||'EUR';const savedTheme=await getSetting('theme');state.theme=savedTheme||'system';applyTheme();state.api=(await getSetting('api'))||'';state.accessKey=(await getSetting('accessKey'))||'';render();
    if(!savedTheme)setTimeout(()=>showModal('Choose your appearance','<p class="scan-help">You can change this later in Settings.</p><div class="actions"><button class="btn" data-theme-choice="light">Light</button><button class="btn primary" data-theme-choice="dark">Dark</button><button class="btn" data-theme-choice="system">Use device setting</button></div>'),120);
    if(isNative())await registerBackHandler(exit=>{if(modal.open)closeModal();else if(state.page!=='collection'){state.page='collection';render();}else exit();});
    else if(!window.CABINET_STANDALONE&&location.protocol!=='file:'&&'serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>{});
  }catch(err){$('#app').innerHTML=`<section class="empty"><h1>We couldn't open your cabinet</h1><p>${esc(err.message)}</p><a class="btn" href="./">Try again</a></section>`;}
}
boot();


