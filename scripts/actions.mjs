import {ID,all,state,definitions,requireActor,requireGM,now,intake,nativeDay,pendingJump,snapshot,nutrition,itemAvailable,clamp,num,actors,setting,daily,duration,requireReviewer} from './model.mjs';
const queues=new Map(),busy=new Set();
export function serial(key,fn){const p=(queues.get(key)??Promise.resolve()).catch(()=>{}).then(fn);queues.set(key,p);return p.finally(()=>{if(queues.get(key)===p)queues.delete(key);});}
export async function run(a,fn){requireActor(a);if(busy.has(a.uuid))return false;busy.add(a.uuid);try{return await serial(a.uuid,async()=>{requireActor(a);return fn();});}finally{busy.delete(a.uuid);}}
const save=(a,key,value)=>a.update({[`flags.${ID}.${key}`]:value});
function requireNoJump(a){if(pendingJump(a))throw Error('O Mestre precisa revisar o salto de tempo antes de alterar os marcadores extras.');}
function canUse(a){requireActor(a);if(!state(a).tracked)throw Error('Este personagem não está sendo acompanhado.');if(state(a).offScene&&!setting('offsceneUse',false))throw Error('O consumo está pausado para personagens ausentes.');if(a.podeAgir?.()===false||a.system.pv?.value<=0)throw Error('O personagem não pode usar itens neste estado.');if(game.combat?.started&&game.combat.combatant?.actor?.uuid!==a.uuid)throw Error('Aguarde seu turno para usar o item.');}
export function track(a,value){requireGM();return run(a,async()=>{requireGM();requireNoJump(a);const custom=snapshot(a);await a.update({[`flags.${ID}.tracked`]:!!value,[`flags.${ID}.trackedUuid`]:a.uuid,[`flags.${ID}.startedAt`]:state(a).startedAt??now(),[`flags.${ID}.custom`]:custom});});}
export function pause(a,value){requireGM();return run(a,async()=>{requireGM();requireNoJump(a);await a.update({[`flags.${ID}.offScene`]:!!value,[`flags.${ID}.custom`]:snapshot(a)});});}
export function rest(a,value){return run(a,async()=>{requireNoJump(a);await a.update({[`flags.${ID}.custom`]:snapshot(a),[`flags.${ID}.resting`]:!!value,[`flags.${ID}.restSince`]:value?now():null});});}
export function adjust(a,id,value){return run(a,async()=>{requireNoJump(a);const marker=definitions().find(m=>m.id===id);if(!marker)throw Error('Marcador removido ou indisponível.');if(!Number.isFinite(Number(value))||Number(value)<0||Number(value)>marker.max)throw Error('Valor fora do limite do marcador.');const custom=snapshot(a);custom[id]={value:Number(value),at:now()};await save(a,'custom',custom);});}
export function reviewJump(a,accept){requireGM();return run(a,async()=>{requireGM();if(!pendingJump(a))return;await save(a,'custom',snapshot(a,{acceptJump:!!accept}));});}
export function ledger(a,food,water,label){const old=intake(a);if(![food,water].every(n=>Number.isFinite(n)&&n>=0)||food+water<=0||food>10000||water>10000)throw Error('Informe porções ou litros válidos.');return {period:nativeDay(a),food:old.food+food,water:old.water+water,history:[...old.history,{at:now(),food,water,label:String(label).slice(0,120)}].slice(-20)};}
export function record(a,food,water,label='Consumo já contabilizado'){return run(a,async()=>{canUse(a);await save(a,'intake',ledger(a,Number(food),Number(water),label));});}
export function eat(a,itemId,amount=1){return run(a,async()=>{
 canUse(a);const i=a.items.get(itemId),m=i&&nutrition(i);if(!m||!itemAvailable(i)||i.parent?.uuid!==a.uuid)throw Error('Alimento indisponível ou em transferência.');
 const n=Number(amount);if(!Number.isSafeInteger(n)||n<1||n>1000)throw Error('Quantidade inválida.');
 const field=m.mode==='uses'?'system.usos':'system.quantidade',available=num(m.mode==='uses'?i.system.usos:i.system.quantidade);
 if(!Number.isSafeInteger(available)||available<n||num(i.system.quantidade)<1)throw Error('Quantidade ou usos insuficientes.');
 const next=ledger(a,num(m.food)*n,num(m.water)*n,i.name),beforeActions=num(a.system.turno?.acoes),combatId=game.combat?.id;
 if(game.combat?.started){if(beforeActions<1||await a.gastarAcoes(1)===false)throw Error('É necessária uma ação para consumir o item.');}
 let debited=false;
 try{await i.update({[field]:available-n});if(num(m.mode==='uses'?i.system.usos:i.system.quantidade)!==available-n)throw Error('Outro módulo impediu a baixa do item.');debited=true;await save(a,'intake',next);}
 catch(error){if(debited)await i.update({[field]:available});if(combatId&&game.combat?.id===combatId&&num(a.system.turno?.acoes)===beforeActions-1)await a.update({'system.turno.acoes':beforeActions});throw error;}
 if(m.mode==='quantity'&&available===n){try{await i.delete();}catch(error){console.warn(ID,error);ui.notifications.warn('Consumo registrado. O item ficou zerado porque sua exclusão foi impedida.');}}
 return next;
});}
const nativeFiles={day:['drs-sobrevivencia','encerrarDia'],hydrate:['drs-sobrevivencia','hidratar'],privation:['drs-sobrevivencia','resolverPrivacao']};
export async function nativeAction(a,action,{load=path=>import(path)}={}){if(['day','privation'].includes(action))requireReviewer();return run(a,async()=>{
 if(['day','privation'].includes(action))requireReviewer();if(action==='day'&&!daily(a).due)throw Error(`A avaliação de 24 horas ainda não venceu. Faltam ${duration(daily(a).left)}.`);
 if(action==='short-rest')return a.descansoCurto();if(action==='long-rest')return a.descansoLongo();
 const pair=nativeFiles[action];if(!pair)throw Error('Procedimento inválido.');const route=foundry.utils.getRoute?.(`systems/sangue-escuro/module/${pair[0]}.mjs`)??`/systems/sangue-escuro/module/${pair[0]}.mjs`;const path=globalThis.document?.baseURI?new URL(route,document.baseURI).href:route;const mod=await load(path);requireActor(a);if(['day','privation'].includes(action))requireReviewer();const d=intake(a);return mod[pair[1]](a,action==='day'?{consumoRegistrado:{comida:d.food,agua:d.water}}:undefined);
});}
export function validateMarker(data,id){
 const max=Number(data.max),initial=Number(data.initial),threshold=Number(data.threshold),decay=Number(data.decay),recovery=Number(data.recovery);
 if(!/^[a-z0-9]{12}$/.test(id)||!String(data.name??'').trim()||String(data.name).length>60||!/^#[a-f0-9]{6}$/i.test(data.color)||!/^[a-z0-9-]{1,50}$/.test(data.icon))throw Error('Preencha nome, ícone e cor válidos.');
 if(![max,initial,threshold,decay,recovery].every(Number.isFinite)||max<=0||max>100000||initial<0||initial>max||threshold<0||threshold>max||decay<0||recovery<0||decay>100000||recovery>100000)throw Error('Confira os limites e ritmos do marcador.');
 return {id,name:String(data.name).trim(),icon:data.icon,color:data.color,max,initial,threshold,decay,recovery,badHigh:data.badHigh===true||data.badHigh==='true'};
}
export function saveMarker(data,id){requireGM();return serial('markers',async()=>{requireGM();const current=definitions(),marker=validateMarker(data,id);if(!current.some(m=>m.id===id)&&current.length>=12)throw Error('Limite de 12 marcadores personalizados.');
 for(const a of actors()){requireNoJump(a);const custom=snapshot(a);if(!current.some(m=>m.id===id))custom[id]={value:marker.initial,at:now()};await save(a,'custom',custom);}
 const next=current.filter(m=>m.id!==id);next.push(marker);await game.settings.set(ID,'markers',{list:next});return marker;
});}
export function deleteMarker(id){requireGM();return serial('markers',async()=>{requireGM();const next=definitions().filter(m=>m.id!==id);await game.settings.set(ID,'markers',{list:next});});}
export async function configureItem(i,data){requireGM();if(!i?.isOwner||!itemAvailable(i))throw Error('Escolha um equipamento editável, fora de transferências.');if(!['quantity','uses'].includes(data.mode)||![Number(data.food),Number(data.water)].every(n=>Number.isFinite(n)&&n>=0&&n<=1000)||Number(data.food)+Number(data.water)<=0)throw Error('Configure porções ou litros positivos e o modo de consumo.');await i.update({[`flags.${ID}.nutrition`]:{mode:data.mode,food:Number(data.food),water:Number(data.water)}});}
