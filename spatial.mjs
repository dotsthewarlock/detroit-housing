import {classify} from './inventory.mjs'
// WGS84 transverse Mercator, UTM zone 17 north, matching the GDAL build.
export function locate([lon,lat]){
 if(!Number.isFinite(lon)||!Number.isFinite(lat)||lon< -84||lon> -82.4||lat<41.9||lat>43.1)return null
 const rad=Math.PI/180,p=lat*rad,s=Math.sin(p),c=Math.cos(p),a=(lon+81)*rad*c
 const e=0.0066943799901413165,u=e/(1-e),t=(s/c)**2,k=u*c*c,n=6378137/Math.sqrt(1-e*s*s)
 const m=6378137*((1-e/4-3*e**2/64-5*e**3/256)*p-
  (3*e/8+3*e**2/32+45*e**3/1024)*Math.sin(2*p)+
  (15*e**2/256+45*e**3/1024)*Math.sin(4*p)-35*e**3/3072*Math.sin(6*p))
 const x=500000+.9996*n*(a+(1-t+k)*a**3/6+(5-18*t+t*t+72*k-58*u)*a**5/120)
 const y=.9996*(m+n*s/c*(a*a/2+(5-t+9*k+4*k*k)*a**4/24+(61-58*t+t*t+600*k-330*u)*a**6/720))
 return [Math.floor(x/5000)+'-'+Math.floor(y/5000),x%5000,y%5000]
}
export function lookup(tile,x,y){
 // Only the offline-certified interior cells may bypass exact intersections.
 if(tile[tile.length-401]===-51515152){
  const id=tile[tile.length-400+Math.floor(y/250)*20+Math.floor(x/250)]
  if(id){
   const code=String(id)
   return {mi:[[code,null]],us:[[code,null]],primary:code,near:false,status:'high',target:classify([[code,Infinity]],[[code,Infinity]]).target}
  }
 }
 const areas=new Map()
 // Strip includes every edge able to cross the ray or enter the review envelope.
 const strip=Math.floor(y/250),base=tile[20]
 for(let j=tile[strip];j<tile[strip+1];j+=3){
  const code=tile[j],end=base+tile[j+2]
  let i=base+tile[j+1]
  const hit=areas.get(code)??{inside:false,d2:Infinity}
  let a=tile[i++],b=tile[i++]
  while(i<end){
   const c=tile[i++],d=tile[i++],dx=c-a,dy=d-b
   if((b>y)!==(d>y)&&x<a+dx*(y-b)/dy)hit.inside=!hit.inside
   // Only segments within the 100 m envelope can affect review or edge flags.
   if((a<x-101&&c<x-101)||(a>x+101&&c>x+101)||(b<y-101&&d<y-101)||(b>y+101&&d>y+101)){
    a=c;b=d;continue
   }
   const f=Math.min(1,Math.max(0,((x-a)*dx+(y-b)*dy)/(dx*dx+dy*dy||1)))
   hit.d2=Math.min(hit.d2,(x-a-f*dx)**2+(y-b-f*dy)**2)
   a=c;b=d
  }
  areas.set(code,hit)
 }
 const mi=[],us=[]
 for(const [code,h] of areas)if(h.inside||h.d2<=.0001)
  (code>0?mi:us).push([String(Math.abs(code)),Math.sqrt(h.d2)])
 return classify(mi,us)
}
export async function match(points,load){
 const tiles=new Map(),results=[]
 for(const point of points){
  const loc=locate(point)
  if(!loc){results.push(classify([],[]));continue}
  const [key,x,y]=loc
  if(!tiles.has(key))tiles.set(key,await load(key))
  results.push(lookup(tiles.get(key),x,y))
 }
 return results
}
