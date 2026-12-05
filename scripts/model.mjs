export const ID='sangue-escuro-sobrevivencia',TITLE='Sangue Escuro RPG: Modo de Sobrevivência';
export const all=x=>Array.from(x?.values?.()??x??[]);
export const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const num=(x,d=0)=>Number.isFinite(Number(x))?Number(x):d;
export const clamp=(x,min,max)=>Math.max(min,Math.min(max,num(x)));
export const now=()=>num(game.time?.worldTime);
export const setting=(key,fallback)=>{try{return game.settings.get(ID,key)??fallback;}catch{return fallback;}};
export const state=a=>{const value=a?.flags?.[ID]??{};return {...value,tracked:value.tracked===true&&value.trackedUuid===a.uuid};};
export const definitions=()=>{const value=setting('markers',{list:[]});return Array.isArray(value.list)?value.list:[];};
export const nativeDay=a=>a.flags?.['sangue-escuro']?.ultimoDia??null;
export const enabled=()=>game.system.id==='sangue-escuro';
export function actors({includeUntracked=false}={}){
 const list=[...all(game.actors)];
 for(const scene of all(game.scenes))for(const token of all(scene.tokens))if(!token.actorLink&&token.actor)list.push(token.actor);
 const seen=new Set();return list.filter(a=>{if(a?.type!=='character'||!a.isOwner||seen.has(a.uuid)||!includeUntracked&&!state(a).tracked)return false;seen.add(a.uuid);return true;});
}
export function selected(){const token=all(globalThis.canvas?.tokens?.controlled)[0];if(token?.actor?.type==='character'&&token.actor.isOwner&&state(token.actor).tracked)return token.actor;const own=game.user.character;if(own?.type==='character'&&own.isOwner&&state(own).tracked)return own;return actors()[0]??null;}
export function requireActor(a){if(!enabled()||a?.type!=='character'||!a.isOwner)throw Error('Selecione um sobrevivente que você controla.');}
export function requireGM(){if(!enabled()||!game.user.isGM)throw Error('Este controle exige o Mestre.');}
export function intake(a){const d=state(a).intake??{};return d.period===nativeDay(a)?{food:num(d.food),water:num(d.water),history:Array.isArray(d.history)?d.history:[]}:{food:0,water:0,history:[]};}
export function project(marker,record,s,time=now(),{acceptJump=false}={}){
 const initial=clamp(record?.value??marker.initial,0,marker.max),dt=record?Math.max(0,time-num(record.at,time)):0;
 const rate=(s.resting?num(marker.recovery):-num(marker.decay))*(marker.badHigh?-1:1),running=s.tracked&&!s.offScene;
 const pending=running&&rate!==0&&!acceptJump&&(!!record?.pending||dt>=num(setting('jumpHours',24),24)*3600);
 return {value:clamp(initial+(running&&!pending?rate*dt/3600:0),0,marker.max),pending,elapsed:dt};
}
export function customRows(a,options={}){const s=state(a);return definitions().map(m=>({...m,...project(m,s.custom?.[m.id],s,options.time??now(),options),custom:true}));}
export const pendingJump=a=>customRows(a).some(r=>r.pending);
export function snapshot(a,{acceptJump=false}={}){return Object.fromEntries(customRows(a,{acceptJump}).map(r=>[r.id,{value:r.value,at:now()}]));}
export function risk(row){return row.pending?'pending':row.badHigh?(row.value>=row.threshold?'danger':'normal'):(row.value<=row.threshold?'danger':'normal');}
const extensions=new Map();
export function registerResource(id,definition){if(!/^[a-z][a-z0-9-]{1,63}$/.test(id)||['food','water','exhaustion'].includes(id)||typeof definition?.read!=='function')throw Error('Recurso de acompanhamento inválido.');extensions.set(id,definition);}
export function needs(a){const s=a.system,d=intake(a),req=Math.max(s.condicoes?.intoxicado?4:2,num(a.flags?.['sangue-escuro']?.necessidadeAgua,2));
 const rows=[{id:'food',name:'Fome',icon:'utensils',value:num(s.fome?.value),max:num(s.fome?.max,5)||5,color:'',threshold:1,badHigh:false,detail:s.estadoFome??'Pontos da ficha'},
 {id:'water',name:'Água registrada',icon:'droplet',value:d.water,max:req,color:'',threshold:-1,badHigh:false,detail:s.condicoes?.desidratado?'Desidratado · recuperação pelo controle nativo':`Meta diária: ${req} L`,warning:!!s.condicoes?.desidratado,unit:'L'},
 {id:'exhaustion',name:'Exaustão',icon:'bed',value:num(s.exaustaoTotal??s.exaustao?.value),max:6,color:'',threshold:3,badHigh:true,detail:'Níveis reais da ficha'}];
 for(const [id,def]of extensions){try{const r=def.read(a);if(r&&r.visible!==false&&Number.isFinite(r.value)&&r.max>0)rows.push({id,name:def.name??id,icon:def.icon??'gauge',color:def.color??'',threshold:0,badHigh:false,...r});}catch(error){console.warn(ID,'Recurso indisponível:',id,error);}}
 return [...rows,...customRows(a)].map(r=>({...r,status:r.warning?'danger':risk(r),ratio:clamp(r.value/r.max,0,1)}));
}
export function nutrition(i){const m=i.flags?.[ID]?.nutrition;return m&&['quantity','uses'].includes(m.mode)?m:null;}
export function itemAvailable(i){return i?.type==='equipamento'&&!i.flags?.['sangue-escuro']?.virtual&&!i.flags?.['sangue-escuro-saques-mercantes']?.lock&&!i.flags?.['sangue-escuro-saques-mercantes']?.provisional;}
export function daily(a){const start=nativeDay(a)??num(state(a).startedAt,now()),elapsed=Math.max(0,now()-start);return {start,elapsed,due:elapsed>=86400,left:Math.max(0,86400-elapsed),progress:Math.min(1,elapsed/86400),end:start+86400};}
export const duration=seconds=>{const n=Math.max(0,Math.ceil(seconds/60));return n>=60?`${Math.floor(n/60)}h ${n%60}min`:`${n}min`;};
export const iconName=x=>/^[a-z0-9-]{1,50}$/.test(x??'')?x:'gauge';
export const color=x=>/^#[0-9a-f]{6}$/i.test(x??'')?x:'';
export function inScene(a){
 const tokens=all(globalThis.canvas?.scene?.tokens??globalThis.canvas?.tokens?.placeables);
 return tokens.some(raw=>{const t=raw.document??raw,actor=raw.actor??t.actor;return actor?.uuid===a.uuid||!actor&&t.actorLink&&t.actorId===a.id&&a.uuid.startsWith('Actor.');});
}
export function activity(a){return inScene(a)?'Em cena':state(a).offScene?'Ausente':'Fora de cena';}

export function pendingNeeds(a){if(!state(a).tracked)return [];const result=[],d=daily(a);if(d.due)result.push({id:'day',title:'Avaliação de 24 horas',at:d.end});const due=a.flags?.['sangue-escuro']?.proximaPrivacao;if(a.system.condicoes?.desidratado&&due!==null&&due!==undefined&&Number.isFinite(Number(due))&&now()>=Number(due))result.push({id:'privation',title:'Privação de água · 12 horas',at:Number(due)});return result;}

export function canReview(){const gm=game.users?.activeGM;return enabled()&&game.user.isGM&&(!gm||gm.isSelf||gm.id===game.user.id);}
export function requireReviewer(){if(!canReview())throw Error('A avaliação exige o Mestre ativo.');}
