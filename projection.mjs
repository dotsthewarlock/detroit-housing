import {prioritize} from './distance.mjs'
export const source='eaf73e2beaae6a2cb12baacafb662a529741d060361da313f320d07a001daab0'
export const revision='226113fc3d48b1aa87671dfc0e5703e43c7fb9134cb3702b6dec88ffb90eb097'
export const key='derived/v0.2.0/'+source+'/'+revision+'.json'
export async function project(buffer){
 const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',buffer)),n=>n.toString(16).padStart(2,'0')).join('')
 if(digest!==revision)throw Error('Unverified snapshot')
 const data=JSON.parse(new TextDecoder().decode(buffer))
 if(data.source.sha256!==source||data.schema!=='0.2.0')throw Error('Invalid source')
 return present(data)
}
export function present(data){
 const {rows}=prioritize({version:data.schema,rows:data.inventory})
 return {snapshot:'2026-12-30',homes:rows.map(r=>({
   id:r.id,address:r.address,city:r.city,rent:r.monthlyUSD,beds:r.beds,baths:r.baths,
   sqft:r.sqft,type:r.type,year:r.yearBuilt,listed:r.listed,seen:r.seen,
   district:data.districts[r.district.primary]?.[1]??'Unknown',target:r.district.target,
   confidence:r.district.status,miles:r.distanceMiles,band:r.distanceBand
 }))}
}
