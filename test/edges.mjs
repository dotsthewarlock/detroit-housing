// Compare indexed results to a full traversal of the original padded rings.
import {lookup} from '../spatial.mjs'
import {readFileSync as read} from 'node:fs'
import {hash} from '../store.mjs'
import assert from 'node:assert/strict'
const m=JSON.parse(read('geo/index.json'))
let count=0
function simple(d){return [d.primary,d.status,d.target,d.near,d.mi.map(x=>x[0]),d.us.map(x=>x[0])]}
for(const [k,sha] of Object.entries(m.tiles)){
 const bytes=read('geo/'+k)
 assert.equal(await hash(bytes),sha)
 const tile=new Float32Array(Uint8Array.from(bytes).buffer)
 const raw=tile.subarray(tile[20],-401),full=[]
 for(let i=0;i<raw.length;){
  const end=i+2+raw[i+1]*2
  full.push(raw[i],i+2,end)
  i=end
 }
 const unindexed=Float32Array.from([21,...Array(20).fill(21+full.length),...full,...raw])
 for(let strip=0;strip<20;strip++){
  unindexed[strip]=21
  for(const offset of [0,0.001,125,249.999]){
   const x=((count+1)*719)%5000,y=strip*250+offset
   assert.deepEqual(simple(lookup(tile,x,y)),simple(lookup(unindexed,x,y)))
   count++
  }
 }
}
console.log('PASS',Object.keys(m.tiles).length,'tile digests and',count,'strip checks against unindexed rings')
