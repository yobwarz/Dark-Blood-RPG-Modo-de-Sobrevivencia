import {ID,actors,definitions,state,project,now,setting,num,enabled} from './model.mjs';
import {serial} from './actions.mjs';
const activeGM=()=>enabled()&&game.user.isGM&&(!game.users?.activeGM||game.users.activeGM.isSelf||game.users.activeGM.id===game.user.id);
/** Checkpoints somente dos extras, no Mestre ativo; nenhuma reserva nativa é alterada. */
export async function syncTime(time=now(),delta=null){
 if(!activeGM()||!Number.isFinite(time))return;
 for(const a of actors())await serial(a.uuid,async()=>{
  if(!activeGM()||!a.isOwner)return;const s=state(a);if(!s.tracked)return;
  const custom={...(s.custom??{})};let changed=false;
  for(const marker of definitions()){
   const old=custom[marker.id];if(!old){custom[marker.id]={value:marker.initial,at:time};changed=true;continue;}
   if(num(old.at,time)>=time)continue;
   const rate=s.resting?num(marker.recovery):num(marker.decay);
   if(!rate||s.offScene)continue;
   if(old.pending){custom[marker.id]={...old,pending:{...old.pending,to:time}};changed=true;continue;}
   const span=delta===null?time-num(old.at,time):Math.max(0,num(delta));
   if(span>=num(setting('jumpHours',24),24)*3600){
    const from=Math.max(num(old.at,time),time-span),before=project(marker,old,s,from,{acceptJump:true});
    custom[marker.id]={value:before.value,at:from,pending:{from,to:time}};
   }else custom[marker.id]={value:project(marker,old,s,time,{acceptJump:true}).value,at:time};
   changed=true;
  }
  if(changed)await a.update({[`flags.${ID}.custom`]:custom});
 });
}
export function installClock(){
 const safe=(...args)=>syncTime(...args).catch(error=>{console.error(ID,error);ui.notifications.warn('Sobrevivência: confira os marcadores extras antes de repetir a operação.');});
 Hooks.on('updateWorldTime',(time,delta)=>{void safe(Number(time),Number.isFinite(delta)?delta:null);});
 Hooks.on('updateUser',()=>{void safe(now(),null);});
 void safe(now(),null);
}
