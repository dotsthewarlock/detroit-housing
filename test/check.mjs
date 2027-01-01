import assert from 'node:assert/strict'
import {present} from '../projection.mjs'
import {select,defaults} from '../public/model.js'
const names=['Redwood','Orchard','Cedar','Hawthorn','Parkside','Forest','Woodland']
const districts={'1':['1','Troy School District'],'2':['2','Birmingham City School District'],'3':['3','Other District']}
const inventory=Array.from({length:328},(_,i)=>({
 id:'demo-'+i,address:(420+i)+' '+names[i%7]+' Ave, '+(i%2?'Birmingham':'Troy')+', MI',
 city:i%2?'Birmingham':'Troy',location:[-83.08482,42.36757+(i<86?8+i*.13:i<128?20.2+(i-86)*.1:26+i*.01)/69],
 monthlyUSD:2850+i%9*150,beds:3+i%3,baths:2.5+i%2,sqft:i===2?null:1750+i*10,
 type:i%3?'Townhouse':'Single Family',yearBuilt:1990+i%30,listed:'2026-12-'+(10+i%19),seen:'2026-12-29',
 district:{primary:i>=131?'3':i%2?'2':'1',target:i<131,status:i>=1&&i<=8?'review':'high'},privateMetadata:'secret'
}))
const data=present({schema:'0.2.0',inventory,districts})
assert.ok(!JSON.stringify(data).includes('secret'))
const rows=data.homes
for(const sort of ['rent','beds','sqft','listed','miles']){
 const sorted=select(rows,{...defaults,sort},new Set())
 assert.equal(sorted.length,131)
 const values=sorted.map(r=>r[sort]).filter(x=>x!=null)
 assert.deepEqual(values,[...values].sort((a,b)=>(a>b?1:a<b?-1:0)*(['rent','miles'].includes(sort)?1:-1)))
}
assert.equal(select(rows,{...defaults,sqft:'1400'},new Set()).length,130)
assert.equal(select(rows,{...defaults,radius:'20'},new Set()).length,86)
assert.equal(select(rows,{...defaults,targets:false},new Set()).length,328)
assert.ok(select(rows,{...defaults,min:'3000',max:'3300',beds:'4',baths:'3',type:'Townhouse'},new Set()).length)
console.log(JSON.stringify(data))
