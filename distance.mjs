// Read-time projection. Input order, district flags and source ordinals remain intact.
export const origin = Object.freeze([-83.08482,42.36757])
const radians=Math.PI/180
export function miles(point) {
  if (!Array.isArray(point) || point.length!==2) return null
  const [x,y]=point
  if (!Number.isFinite(x)||!Number.isFinite(y)||Math.abs(x)>180||Math.abs(y)>90) return null
  const [lon,lat]=origin
  const a=Math.sin((y-lat)*radians/2)**2+
    Math.cos(lat*radians)*Math.cos(y*radians)*Math.sin((x-lon)*radians/2)**2
  return 7917.52*Math.asin(Math.sqrt(Math.min(1,Math.max(0,a))))
}
export function band(mi) {
  if(!Number.isFinite(mi)||mi<0) return 'unknown'
  // Allow sub-nanometre arithmetic noise at an exact boundary.
  const eps=5e-13
  return mi<=20+eps?'preferred':mi<=25+eps?'extended':'lower'
}
export function prioritize(snapshot) {
  if(!['0.1.0','0.2.0'].includes(snapshot.version)||!Array.isArray(snapshot.rows))
    throw Error('Unsupported inventory')
  const rows=snapshot.rows.map(row=>{
    const mi=miles(snapshot.version==='0.2.0'?row.location:[row.longitude,row.latitude])
    return {...row,distanceMiles:mi,distanceBand:band(mi)}
  })
  const order=rows.map((_,i)=>i).sort((a,b)=>
    (rows[a].distanceMiles??Infinity)-(rows[b].distanceMiles??Infinity)||a-b)
  return {...snapshot,rows,order,distanceVersion:'0.3.0',origin}
}
