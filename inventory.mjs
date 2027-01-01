// Pure transformation. Row identity is snapshot hash plus source ordinal.
const targets=new Set(['2634260','2629940','2626130','2625980','2605850',
 '2606090','2605010','2625740','2628560','2614070'])
const scalar=x=>Number.isFinite(x)?x:null
const label=x=>typeof x==='string'&&x.trim()?x.trim():null
function classify(mi,us){
 const primary=mi.length===1?mi[0][0]:null
 const near=[...mi,...us].some(h=>h[1]<=100)
 const status=mi.length>1||us.length>1?'conflict':
   !primary||!us.length?'unknown':primary!==us[0][0]?'conflict':near?'review':'high'
 return {mi,us,primary,near,status,target:status==='unknown'||status==='conflict'?null:targets.has(primary)}
}
function normalize(r,i,geo){
 const location=[scalar(r.longitude),scalar(r.latitude)]
 const valid=location.every(Number.isFinite)
 const district=!geo?null:valid?classify(geo.mi[i],geo.us[i]):classify([],[])
 return {index:i,id:label(r.id),address:label(r.formattedAddress),unit:label(r.addressLine2),
   city:label(r.city),state:label(r.state),zip:label(r.zipCode),location,
   monthlyUSD:scalar(r.price),beds:scalar(r.bedrooms),baths:scalar(r.bathrooms),
   sqft:scalar(r.squareFootage),yearBuilt:scalar(r.yearBuilt),type:label(r.propertyType),
   status:label(r.status),listingType:label(r.listingType),listed:label(r.listedDate),
   seen:label(r.lastSeenDate),days:scalar(r.daysOnMarket),district}
}
function build(rows,geo,source){
 if(rows.length!==geo.mi.length||rows.length!==geo.us.length)throw Error('alignment')
 const inventory=rows.map((r,i)=>normalize(r,i,geo))
 return {schema:'0.2.0',source,crs:'EPSG:32617',thresholdM:100,
   boundaries:geo.pins,gdal:geo.gdal,repairs:geo.repaired,districts:geo.districts,
   targets:[...targets].sort(),inventory}
}
function fixtures(){
 const m=(a,b)=>classify([['2634260',a]],[['2634260',b]])
 const p={longitude:-83,latitude:42,id:'x',extra:{opaque:true}}
 const g={mi:[[['2634260',200]],[['2634260',200]]],us:[[['2634260',200]],[['2634260',200]]]}
 const rows=[p,{...p,id:'y'}],raw=JSON.stringify(rows)
 const a=build(rows,g,'fixture').inventory
 if(m(100,101).status!=='review'||m(101,99).status!=='review'||m(100.01,101).status!=='high'||
    classify(g.mi[0],[['2605850',250]]).status!=='conflict'||
    classify(g.mi.flat(),g.us[0]).status!=='conflict'||classify([],g.us[0]).target!==null||
    normalize({},0,g).district.status!=='unknown'||a.length!==2||a[1].id!=='y'||
    a[0].sqft!==null||JSON.stringify(rows)!==raw)throw Error('fixture')
}
export {build,fixtures,classify,normalize}

