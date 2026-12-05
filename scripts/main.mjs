import {installClock} from './clock.mjs';
import {ID,TITLE,enabled,registerResource,duration,needs,intake,requireActor} from './model.mjs';
import {open,install,schedule} from './ui.mjs';
import {configureItem} from './actions.mjs';
Hooks.once('init',()=>{
 if(!enabled())return;
 game.settings.register(ID,'markers',{scope:'world',config:false,type:Object,default:{list:[]}});
 game.settings.register(ID,'layout',{scope:'client',config:false,type:Object,default:{visible:true,orientation:'vertical',collapsed:false,x:null,y:null}});
 game.settings.register(ID,'jumpHours',{name:'Revisão de saltos de tempo dos marcadores extras',hint:'Intervalos iguais ou maiores que este número de horas aguardam revisão do Mestre; não interfere nos procedimentos nativos nem nas expansões.',scope:'world',config:true,type:Number,default:24,range:{min:1,max:168,step:1}});
 game.settings.register(ID,'offsceneUse',{name:'Permitir registrar consumo para personagens ausentes',hint:'A pausa afeta somente marcadores extras deste módulo. Outros efeitos continuam sob suas regras e módulos.',scope:'world',config:true,type:Boolean,default:false});
 class SurvivalMenu extends foundry.applications.api.ApplicationV2{async render(){open();return this;}}
 game.settings.registerMenu(ID,'panel',{name:TITLE,label:'Abrir Modo de Sobrevivência',hint:'Painel do grupo, recursos da ficha, marcadores personalizados e alimentação.',icon:'fa-solid fa-campground',type:SurvivalMenu,restricted:false});
 game.modules.get(ID).api=Object.freeze({version:'1.0',open,refresh:schedule,registerResource,configureItem,getNeeds:a=>{requireActor(a);return needs(a);},getIntake:a=>{requireActor(a);return intake(a);}});
 registerResource('dead-space-oxygen',{name:'Oxigênio',icon:'lungs',read:a=>{
  if(!game.sangueEscuro?.api?.cenarioEh('dead-space'))return null;const m=game.modules.get('sangue-escuro-dead-space');if(!m?.active||typeof m.api?.rigData!=='function')return null;
  const r=m.api.rigData(a).oxygen;return {value:r.value,max:r.max,threshold:60,detail:duration(r.value)+(r.active?' · em uso':' · reserva inativa'),unit:'s'};
 }});
});
Hooks.on('getSceneControlButtons',controls=>{
 if(!enabled())return;const group=Array.isArray(controls)?controls.find(c=>c.name==='token'||c.name==='tokens'):controls.tokens??controls.token;if(!group)return;
 const tool={name:'se-survival',title:TITLE,icon:'fa-solid fa-campground',button:true,visible:true,onChange:()=>open()};if(Array.isArray(group.tools)){if(!group.tools.some(t=>t.name===tool.name))group.tools.push(tool);}else if(group.tools)group.tools[tool.name]={...tool,order:Object.keys(group.tools).length};
});
Hooks.once('ready',()=>{
 if(!enabled())return;install();installClock();
 const attach=()=>{const m=game.modules.get('sangue-escuro-hud-personagens');if(m?.active&&typeof m.api?.registerAction==='function')m.api.registerAction('survival',{label:'Modo de Sobrevivência',visible:ctx=>ctx.actor.type==='character',execute:ctx=>open({actorUuid:ctx.actor.uuid})});};
 attach();Hooks.on('sangueEscuro.hudReady',attach);
});
