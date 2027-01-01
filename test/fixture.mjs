import {readFileSync as read} from 'node:fs'
import {locate,lookup} from '../spatial.mjs'
import assert from 'node:assert/strict'
const centers=JSON.parse(read('proof.mjs','utf8').match(/const centers=(.*)/)[1])
const keys=new Set()
let fast=0,review=0
for(let i=0;i<500;i++){
 const [x,y]=centers[i%12]
 const [key,u,v]=locate([x+(i%41-20)*.00018,y+(i%17-8)*.00009])
 keys.add(key)
 const tile=new Float32Array(Uint8Array.from(read('geo/'+key)).buffer)
 const d=lookup(tile,u,v)
 const exact=lookup(tile.subarray(0,-401),u,v)
 if(d.mi[0]?.[1]===null)fast++
 if(d.near)review++
 assert.deepEqual([d.primary,d.near,d.status,d.target],[exact.primary,exact.near,exact.status,exact.target])
}
console.log('PASS 500 synthetic positions',keys.size,'tiles',fast,'certified cells,',500-fast,'exact,',review,'near')
