import {WorkflowEntrypoint} from 'cloudflare:workers'
import {schedule} from './store.mjs'
import worker from './worker.mjs'
import {refresh,phases} from './refresh.mjs'
import manifest from './geo/index.json' with {type:'json'}
const enabled=env=>env.REFRESH_ENABLED==='yes'&&!!env.RENTCAST_API_KEY
export default {...worker,async scheduled(event,env){
 if(!enabled(env))return
 const slot=event.scheduledTime
 await schedule(env,slot,Date.now())
}}
export class Inventory extends WorkflowEntrypoint{
 async run(event,step){
  const env=this.env,slot=event.payload.slot,db=env.PRIVATE
  if(!enabled(env)||event.instanceId!=='inventory-'+slot)return {held:true}
  const api=phases({db,id:event.instanceId,slot,clock:()=>Date.now(),
   index:()=>manifest,
   request:url=>fetch(url,{headers:{'X-Api-Key':env.RENTCAST_API_KEY},redirect:'manual',signal:AbortSignal.timeout(25000)})})
  return refresh((op,arg,i='')=>step.do(op+i,{retries:{limit:0,delay:'1 second'}},()=>api[op](arg)))
 }
}
