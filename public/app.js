import {defaults,select} from './model.js'
const $=s=>document.querySelector(s), form=$('form'),dialog=$('dialog'),list=$('#list')
const storage='detroit-housing.1'
let copies=[],homes=[],f={...defaults},stars=new Set(),expanded=new Set(),scroll=0,volatile=false
history.scrollRestoration='manual'
try{
 const stored=JSON.parse(localStorage.getItem(storage)||'{}')
 if(stored.filters)for(const k in defaults)if(typeof stored.filters[k]===typeof defaults[k])f[k]=stored.filters[k]
 stars=new Set(stored.stars||[])
 if(Array.isArray(stored.copies))copies=stored.copies
 const view=JSON.parse(sessionStorage.getItem(storage)||'{}')
 expanded=new Set(view.expanded||[])
 scroll=Number(view.scroll)||0
}catch{volatile=true}
function save(){
 try{localStorage.setItem(storage,JSON.stringify({filters:f,stars:[...stars],copies:homes.filter(x=>stars.has(x.id))}))}
 catch{volatile=true}
 if(volatile)$('#note').textContent='Storage unavailable · changes may only last this session'
}
function remember(){
 try{sessionStorage.setItem(storage,JSON.stringify({scroll:scrollY,expanded:[...expanded]}))}catch{}
}
addEventListener('pagehide',remember)
const number=n=>Number.isFinite(n)?n.toLocaleString('en-US'):'—'
const date=d=>Number.isFinite(Date.parse(d))?new Date(d).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'}):'Unknown'
const district=name=>name.replace(/ (City |Community )?(Public )?(School District|Schools)$/,'')
const destination='2800 W Grand Blvd, Detroit, MI 48202'
const bands={preferred:'Preferred distance',extended:'Extended distance',lower:'Beyond 25 mi',unknown:'Distance unknown'}

function propertyFacts({beds,baths,sqft,year}){
 const area=Number.isFinite(sqft)&&sqft>0
 const built=Number.isInteger(year)&&year>=1000&&year<=9999
 const sizeAndAge=!area&&!built?['Area & year unknown']:[
  area?number(sqft)+' ft²':'Area unknown',
  built?'Built '+year:'Year unknown'
 ]
 return [number(beds)+' bd',number(baths)+' ba',...sizeAndAge]
}

function researchLinks(address){
 const url=(path,params)=>'https://www.google.com/'+path+'?'+new URLSearchParams(params)
 const portals='(site:zillow.com OR site:realtor.com OR site:redfin.com OR site:apartments.com)'
 return {
  listing:url('search',{q:address+' for rent '+portals}),
  commute:url('maps/dir/',{api:1,origin:address,destination,travelmode:'driving'}),
  map:url('maps/search/',{api:1,query:address}),
  search:url('search',{q:address+' rental'})
 }
}

function card(r){
 const el=$('#card').content.firstElementChild.cloneNode(true)
 const q=s=>el.querySelector(s),star=q('.star'),d=q('details')
 q('strong').textContent='$'+number(r.rent)
 star.setAttribute('aria-label','Favorite '+(r.address||r.city||'home'))
 star.setAttribute('aria-pressed',stars.has(r.id))
 star.onclick=()=>{
  if(stars.has(r.id))stars.delete(r.id);else stars.add(r.id)
  if(f.saved)render(false)
  else{star.setAttribute('aria-pressed',stars.has(r.id));$('#n').textContent=stars.size;save()}
 }
 const label=r.missing?(r.missing===1?'Unconfirmed':'No longer observed'): [r.change,r.priceChange&&('Rent '+r.priceChange.toLowerCase()+' from $'+number(r.previous))].filter(Boolean).join(' · ')
 q('.change').textContent=label
 if(r.missing)q('.change').classList.add('warn')
 q('.kind').textContent=r.type||'Type unknown'
 q('.address').textContent=(r.address||r.city||'Address unavailable')
 const facts=q('.facts')
 for(const value of propertyFacts(r)){
  const item=document.createElement('span')
  item.textContent=value
  facts.append(item)
 }
 const review=r.confidence!=='high'
 q('.district span').textContent=district(r.district)
 q('.district small').hidden=!review
 q('.mileage').classList.add(r.band)
 const miles=Number.isFinite(r.miles)?r.miles.toFixed(1)+' mi':null
 q('.mileage span').textContent=miles||'Unknown'
 q('.full-district').textContent=r.district
 q('.distance').textContent=miles?bands[r.band]+' · '+miles+' straight-line':'Distance unknown'
 q('.boundary').hidden=!review
 q('.listed').textContent='Listed '+date(r.listed)
 q('.seen').textContent='Last seen '+date(r.seen)
 const address=r.address?.trim()
 if(address){
  const links=researchLinks(address)
  for(const a of el.querySelectorAll('[data-link]'))a.href=links[a.dataset.link]
 }else q('nav').remove()
 d.open=expanded.has(r.id)
 d.ontoggle=()=>{if(d.open)expanded.add(r.id);else expanded.delete(r.id)}
 return el
}
function render(top=true){
 const results=select(homes,f,stars)
 $('#count').textContent=results.length+(results.length===1?' home':' homes')
 $('#sort').value=f.sort
 $('#saved').setAttribute('aria-pressed',f.saved)
 $('#n').textContent=stars.size
 for(const b of document.querySelectorAll('[data-key]')){
  b.setAttribute('aria-pressed',f[b.dataset.key]===(b.dataset.v||true))
 }
 const active=[f.saved&&'Favorites',f.district,f.type,f.min&&'From $'+f.min,f.max&&f.max!=='3500'&&'To $'+f.max,
 f.beds&&f.beds!=='4'&&f.beds+'+ bd',f.baths&&f.baths+'+ ba',f.sqft&&f.sqft+'+ ft²',f.radius&&f.radius!=='20'&&'≤ '+f.radius+' mi'].filter(Boolean)
 document.body.classList.toggle('favorites',f.saved)
 $('#scope').hidden=!f.saved
 if(f.saved)active.splice(0,active.length,'All favorites · Filters apply when you leave Favorites')
 $('#empty h2').textContent=f.saved?'No favorites yet':'No matching homes'
 $('#empty p').textContent=f.saved?'Tap the heart beside the home count to return. Use a heart on a listing to save it.':'Try a higher rent limit or fewer filters.'
 $('#empty .reset').textContent=f.saved?'Reset filters and exit Favorites':'Reset filters'
 $('#active').hidden=!active.length
 $('#active').textContent=active.join(' · ')
 list.replaceChildren(...results.map(card))
 $('#empty').hidden=results.length>0
 save()
 if(top)window.scrollTo(0,0)
}
function draft(){
 return {...f,...Object.fromEntries(new FormData(form)),targets:form.elements.targets.checked}
}
function preview(){
 const pending=draft()
 const invalid=pending.min&&pending.max&&+pending.min>+pending.max
 form.elements.max.setCustomValidity(invalid?'Maximum must be at least the minimum.':'')
 const n=select(homes,pending,stars).length
 $('#apply').textContent='Show '+n+(f.saved?' favorite':' home')+(n===1?'':'s')
}
function controls(){
 for(const b of document.querySelectorAll('[data-key]'))b.onclick=()=>{
  const k=b.dataset.key,v=b.dataset.v||true
  f[k]=f[k]===v?(k==='targets'?false:''):v
  if(k==='targets')f.district=''
  if(k==='max'&&f.max&&+f.min>+f.max)f.min=''
  render()
 }
 $('#sort').onchange=e=>{f.sort=e.target.value;render()}
 $('#saved').onclick=()=>{f.saved=!f.saved;render()}
 for(const key of ['district','type']){
  const field=form.elements[key]
  for(const name of [...new Set(homes.map(r=>r[key]).filter(Boolean))].sort())field.add(new Option(name,name))
 }
 $('#filters').onclick=()=>{
  for(const input of form.elements)if(input.name){
   if(input.type==='checkbox')input.checked=f.targets
   else input.value=f[input.name]
  }
  preview();dialog.showModal()
 }
 $('#close').onclick=()=>dialog.close()
 form.oninput=e=>{
  if(e.target.name==='district'&&e.target.value&&!homes.some(r=>r.target&&r.district===e.target.value))form.elements.targets.checked=false
  if(e.target.name==='targets'&&e.target.checked)form.elements.district.value=''
  preview()
 }
 form.onsubmit=e=>{e.preventDefault();f=draft();dialog.close();render()}
 for(const b of document.querySelectorAll('.reset'))b.onclick=()=>{f={...defaults};dialog.close();render()}
}
$('#retry').onclick=()=>location.reload()
try{
 const response=await fetch('./inventory',{cache:'no-store',redirect:'error'})
 if(!response.ok)throw Error()
 const data=await response.json()
 if(!Array.isArray(data.homes)||!data.homes.length)throw Error()
 homes=data.homes
 const ids=new Set(homes.map(x=>x.id))
 for(const x of copies)if(stars.has(x.id)&&!ids.has(x.id))homes.push({...x,missing:2})
 for(const id of stars)if(!homes.some(x=>x.id===id))homes.push({id,missing:2,district:'Unknown',band:'unknown'})
 const freshness=(response.headers.get('X-Refresh-State')==='delayed'?'Refresh delayed':Date.now()-Date.parse(data.snapshot)>49*3600000?'Stale':'Updated')
 $('#stamp').textContent=freshness+' · '+date(data.snapshot)
 $('#stamp').classList.toggle('warn',freshness!=='Updated')
 $('#note').textContent='Straight-line miles to the Cancer Pavilion'
 controls();render(false)
 window.scrollTo(0,scroll)
}catch{
 $('.tools').hidden=true
 $('#stamp').textContent='Snapshot unavailable'
 $('#failure').hidden=false
}
