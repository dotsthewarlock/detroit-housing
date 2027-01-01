import {defaults,select} from './model.js'
const $=s=>document.querySelector(s), form=$('form'),dialog=$('dialog'),list=$('#list')
const storage='detroit-housing.1'
let copies=[],homes=[],f={...defaults},stars=new Set(),expanded=null,scroll=0,volatile=false
history.scrollRestoration='manual'
try{
 const stored=JSON.parse(localStorage.getItem(storage)||'{}')
 if(stored.filters)for(const k in defaults)if(typeof stored.filters[k]===typeof defaults[k])f[k]=stored.filters[k]
 stars=new Set(stored.stars||[])
 if(Array.isArray(stored.copies))copies=stored.copies
 const view=JSON.parse(sessionStorage.getItem(storage)||'{}')
 expanded=view.expanded?.at(-1)??null
 scroll=Number(view.scroll)||0
}catch{volatile=true}
function save(){
 try{localStorage.setItem(storage,JSON.stringify({filters:f,stars:[...stars],copies:homes.filter(x=>stars.has(x.id))}))}
 catch{volatile=true}
 if(volatile)$('#note').textContent='Storage unavailable · changes may only last this session'
}
function remember(){
 try{sessionStorage.setItem(storage,JSON.stringify({scroll:scrollY,expanded:expanded===null?[]:[expanded]}))}catch{}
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
 const sizeAndAge=[
  area?number(sqft)+' ft²':'N/A sqft',
  built?'Built '+year:'Built N/A'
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
 q('.mileage').setAttribute('aria-label',miles?bands[r.band]+' · '+miles+' straight-line':'Distance unknown')
 q('.mileage').setAttribute('role','img')
 q('.listed').textContent='Listed '+date(r.listed)
 q('.seen').textContent='Last seen '+date(r.seen)
 const address=r.address?.trim()
 if(address){
  const links=researchLinks(address)
  for(const a of el.querySelectorAll('[data-link]'))a.href=links[a.dataset.link]
 }else q('nav').remove()
 d.open=expanded===r.id
 q('summary').onclick=e=>{
  e.preventDefault()
  const top=el.getBoundingClientRect().top
  const previous=list.querySelector('details[open]')
  if(previous)previous.open=false
  d.open=previous!==d
  expanded=d.open?r.id:null
  // Anchor the tapped card when a preceding card shrinks.
  const rect=el.getBoundingClientRect()
  const ceiling=Math.max(0,$('.tools').getBoundingClientRect().bottom)+6
  const target=d.open?Math.max(ceiling,Math.min(top,innerHeight-rect.height-8)):top
  window.scrollBy(0,rect.top-target)
 }
 return el
}
function render(top=true){
 const results=select(homes,f,stars)
 $('#count').textContent=results.length+(results.length===1?' home':' homes')
 $('#sort').value=f.sort
 $('#saved').setAttribute('aria-pressed',f.saved)
 $('#n').textContent=stars.size
 refreshChips()
 const active=[f.type,f.sqft&&f.sqft+'+ ft²'].filter(Boolean)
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
const quick=$('#quick'),choices=$('#choices')
const categories={district:'School district',max:'Maximum rent',beds:'Beds & baths',radius:'Maximum distance'}
let districts=[],targetNames=new Set()
function districtOptions(targets){
 return ['',...districts.filter(name=>!targets||targetNames.has(name))]
}
function fillDistricts(value){
 const field=form.elements.district
 const names=districtOptions(form.elements.targets.checked)
 field.replaceChildren(...names.map(name=>new Option(name||'Any',name)))
 field.value=names.includes(value)?value:''
}

function quickDistrict(commit){
 const toggle=$('#target-only')
 toggle.checked=f.targets
 let selected=f.district
 function update(){
  const targets=toggle.checked,names=districtOptions(targets)
  if(!names.includes(selected))selected=''
  choices.replaceChildren()
  for(const name of names){
   const b=option(choices,name||'Any',selected===name,()=>commit({targets,district:name}))
   if(!targets&&name&&targetNames.has(name)){
    b.className='target'
    b.setAttribute('aria-label',name+', target district')
   }
  }
  choices.scrollTop=0
 }
 toggle.onchange=update
 update()
}
const money=n=>'$'+number(Number(n))
function refreshChips(){
 const name=district(f.district)
 const short=districts.some(d=>d!==f.district&&district(d)===name)?f.district:name
 const rent=f.min&&f.max?money(f.min)+'–'+money(f.max):f.min?'≥ '+money(f.min):f.max?'≤ '+money(f.max):'$2.5–5k'
 const values={
  district:[short||(f.targets?'✓ District':'District'),f.targets||f.district,f.district||(f.targets?'Target districts':'Any district')],
  max:[rent,f.min||f.max,f.min||f.max?rent:'$2,500 to $5,000'],
  beds:[(f.beds||3)+'+ bd · '+(f.baths||2.5)+'+ ba',f.beds||f.baths],
  radius:[f.radius?'≤ '+f.radius+' mi':'Any mi',f.radius]
 }
 for(const b of document.querySelectorAll('[data-key]')){
  const k=b.dataset.key,[label,on,description]=values[k]
  b.textContent=label
  b.classList.toggle('selected',!!on)
  b.setAttribute('aria-label',(k==='max'?'Rent':categories[k])+', '+(description||label))
 }
}

function option(parent,label,checked,choose){
 const b=document.createElement('button')
 b.textContent=label
 b.setAttribute('aria-pressed',checked)
 b.onclick=choose
 parent.append(b)
 return b
}

function openQuick(trigger){
 const key=trigger.dataset.key
 const rooms=key==='beds'
 const commit=patch=>{Object.assign(f,patch);quick.close();render()}
 $('#category').textContent=categories[key]
 choices.replaceChildren()
 $('#show').hidden=!rooms
 $('#clear').onclick=()=>commit({
  district:{targets:defaults.targets,district:defaults.district},max:{min:'',max:''},beds:{beds:'',baths:''},radius:{radius:''}
 }[key])
 quick.querySelector('.target-only').hidden=key!=='district'
 if(key==='district'){
  quickDistrict(commit)
 }else if(rooms){
  // Stage only these two fields. All dismissal paths discard uncommitted edits.
  const pending={beds:f.beds,baths:f.baths}
  const update=()=>{
   const n=select(homes,{...f,...pending,saved:false},stars).length
   $('#show').textContent='Show '+n+(n===1?' home':' homes')
  }
  for(const [field,label,values] of [['beds','Minimum bedrooms',[3,4,5,6]],['baths','Minimum bathrooms',[2.5,3,3.5,4]]]){
   const group=document.createElement('fieldset')
   const legend=document.createElement('legend')
   legend.textContent=label
   group.append(legend)
   choices.append(group)
   const baseline=values[0],current=pending[field]||String(baseline)
   const options=values.map(String)
   if(!options.includes(current))options.push(current)
   for(const value of options){
    const b=option(group,value+'+',value===current,()=>{
     pending[field]=value===String(baseline)?'':value
     for(const item of group.querySelectorAll('button'))item.setAttribute('aria-pressed',item===b)
     update()
    })
   }
  }
  const note=document.createElement('p')
  note.textContent='Inventory starts at 3 bd · 2.5 ba'
  choices.append(note)
  $('#show').onclick=()=>commit(pending)
  update()
 }else{
  const rent=key==='max'
  const values=rent?['3000','3500','4000','4500','5000']:['','10','15','20','25']
  if(f[key]&&!values.includes(f[key]))values.push(f[key])
  if(rent&&f.min){
   const note=document.createElement('p')
   note.textContent='Minimum '+money(f.min)
   choices.append(note)
  }
  for(const value of values){
   const label=rent?money(value):value?value+' mi':'Any distance'
   const b=option(choices,label,value===f[key],()=>commit({[key]:value}))
   b.disabled=rent&&Number(f.min)>Number(value)
  }
 }
 trigger.setAttribute('aria-expanded','true')
 quick.onclose=()=>trigger.setAttribute('aria-expanded','false')
 quick.style.maxHeight=''
 quick.showModal()
 choices.scrollTop=0
 const box=trigger.getBoundingClientRect()
 quick.style.left=Math.max(8,Math.min(box.right-quick.offsetWidth,innerWidth-quick.offsetWidth-8))+'px'
 const top=Math.max(8,Math.min(box.bottom,innerHeight-quick.offsetHeight-8))
 quick.style.top=top+'px'
 quick.style.maxHeight='calc(100dvh - '+(top+8)+'px)'
}
function setupQuick(){
 districts=[...new Set(homes.map(r=>r.district).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'en'))
 targetNames=new Set(homes.filter(r=>r.target).map(r=>r.district))
 for(const b of document.querySelectorAll('[data-key]')){
  b.setAttribute('aria-haspopup','dialog')
  b.setAttribute('aria-expanded','false')
  b.onclick=()=>openQuick(b)
 }
 $('#dismiss').onclick=()=>quick.close()
 quick.onclick=e=>{
  if(e.target!==quick)return
  const r=quick.getBoundingClientRect()
  if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)quick.close()
 }
}
function controls(){
 setupQuick()
 $('#sort').onchange=e=>{f.sort=e.target.value;render()}
 $('#saved').onclick=()=>{f.saved=!f.saved;render()}
 for(const name of [...new Set(homes.map(r=>r.type).filter(Boolean))].sort())form.elements.type.add(new Option(name,name))
 $('#filters').onclick=()=>{
  form.elements.targets.checked=f.targets
  fillDistricts(f.district)
  for(const input of form.elements)if(input.name&&input.name!=='targets'&&input.name!=='district')input.value=f[input.name]
  preview();dialog.showModal()
 }
 $('#close').onclick=()=>dialog.close()
 form.oninput=e=>{
  if(e.target===form.elements.targets)fillDistricts(form.elements.district.value)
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
