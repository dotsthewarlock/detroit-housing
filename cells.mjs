// Offline shortcut for unanimous cells. No edge can reach the 100 m
// review envelope if every segment is >100 + half-diagonal from center.
import {readFileSync as read,writeFileSync as write} from 'node:fs'
import {hash} from './store.mjs'
import {lookup} from './spatial.mjs'
const index=JSON.parse(read('geo/index.json'))
let fast=0
for(const [key,digest] of Object.entries(index.tiles)){
 const bytes=read('geo/'+key)
 if(await hash(bytes)!==digest)throw Error(key)
 const tile=new Float32Array(Uint8Array.from(bytes).buffer)
 if(tile[tile.length-401]===-51515152)throw Error('already indexed')
 const grid=new Float32Array(401)
 grid[0]=-51515152
 for(let j=0;j<400;j++){
  const x=125+250*(j%20),y=125+250*Math.floor(j/20)
  const d=lookup(tile,x,y)
  if(d.status!=='high')continue
  let safe=true
  for(let i=tile[20];i<tile.length&&safe;){
   const end=i+2+tile[i+1]*2
   i+=2
   let a=tile[i++],b=tile[i++]
   while(i<end){
    const c=tile[i++],e=tile[i++],dx=c-a,dy=e-b
    const t=Math.max(0,Math.min(1,((x-a)*dx+(y-b)*dy)/(dx*dx+dy*dy||1)))
    if((x-a-dx*t)**2+(y-b-dy*t)**2<=278**2){safe=false;break}
    a=c;b=e
   }
  }
  if(safe){grid[j+1]=Number(d.primary);fast++}
 }
 const output=Buffer.concat([bytes,Buffer.from(grid.buffer)])
 write('geo/'+key,output)
 index.tiles[key]=await hash(output)
}
const body=JSON.stringify(index)
write('geo/index.json',body)
console.log(fast,await hash(Buffer.from(body)))
