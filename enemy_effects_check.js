/* Deterministic probes for the 4.7 monster callback compiler and runtime. */
'use strict';
const assert=require('node:assert/strict'),S=require('./model'),FX=require('./enemy_effects');
const db=require('./catalog.json'),data=require('./encounters.json');
function battle(id,key,av=250){
  const camp=Object.keys(data.camps).find(c=>data.camps[c].ids.includes(id));
  const skill=data.monsters[id].skills.find(s=>s.key===key);
  const actor={id:130802,side:'Front'},cfg={[actor.id]:S.defaults(S.byId(db,actor.id))};
  const encounter={planes:{3:+camp},nodes:{['1800/3-7/'+camp]:{clock:av,slots:[{id,star:3,rotation:[skill.id]}]}}};
  return S.run(db,[actor],cfg,{enemyMode:'encounter',av,encounter,seed:113});
}
const entries=Object.values(data.monsters);
for(const m of entries){
  const all=[m.opening,...m.skills];
  for(const s of all){
    const check=steps=>{
      for(const [op,n,a,z]of steps){
        if(op==='effect')assert(s.effects[n]);
        if(op==='hit')assert(s.packets[n]);
        if(a)check(a);if(z)check(z);
      }
    };
    check(s.steps);
  }
  assert(!(m.openingPending||[]).some(s=>/Local_ListenRedStance|TriggerStanceCountDown_Monster/.test(s)));
}
assert.deepEqual(data.stanceRules.ratios,{Physical:2,Ice:1,Fire:2,Wind:1.5,Thunder:1,Imaginary:.5,Quantum:.5});
assert.equal(data.stanceRules.unit,30);
assert.equal(data.stanceRules.redDelay,.25);
assert.equal(entries.filter(m=>m.stanceCount>1).length,2);
const e={name:'金血忆灵',m:data.monsters[406401001],mods:new Map([['Local_ListenRedStance',{}]]),tough:120};
let total=0,delay=0;
const b={db:{encounters:data},levels:{},delayEnemy:x=>delay+=x,
  damageBase:parts=>parts.reduce((a,v)=>a*v[1],1),hit:(unit,kind,base)=>{assert.equal(kind,'break');total+=base();}};
const u={r:{element:'Physical'},panel:{be:1}};
for(let n=3;n>0;n--){assert(FX.nextStance(b,e,u));assert.equal(e.stancesLeft,n);assert.equal(b.shield,120);}
assert(!FX.nextStance(b,e,u));
assert(Math.abs(total-3*3767.5535*2*3.5*2)<1e-7);
FX.breakEvent(b,e,'OnBeingBreak');assert.equal(e.stancesLeft,0);
for(const active of [false,true]){
  b.levels[200502]=active;
  FX.breakEvent(b,e,'OnEnterRedStance');assert(e.mods.has('RedStanceState'));
  FX.breakEvent(b,e,'OnRedStanceBeingBreak');assert(!e.mods.has('RedStanceState'));
  assert.equal(delay,2500);
}
FX.breakEvent(b,e,'OnEndBreak');assert.equal(e.stancesLeft,4);
const gepard=battle(100402301,'Skill08',400);
const counter=gepard.logs.find(x=>x.kind==='enemyInsert'&&x.trigger.includes('反击'));
assert(counter);assert.equal(counter.enemyAction.main,'黄泉');
assert.deepEqual(data.monsters[100402301].skills.find(s=>s.key==='Skill07').packets,[['AbilityTargetEntity',4,1,'Ice']]);
const guard={mods:new Map([['MMonster_W1_Gepard_00_RL_ListenBeingAttacked',{}]]),vars:{},phase:1};
FX.wasHit(b,guard,{side:'Back'},'skill');FX.wasHit(b,guard,{side:'Front'},'dot');
assert(!guard.counterQueued);
const attack={side:'Front',name:'A'};
FX.wasHit(b,guard,attack,'skill');FX.wasHit(b,guard,{side:'Front',name:'B'},'follow');
assert.equal(guard.counterQueued.source,attack);
const poison=battle(202201016,'Skill01',400);
const dot=poison.logs.find(x=>x.kind==='incoming'&&x.label.includes('风化'));
assert(dot);assert(dot.formula.origin.includes('MCommon_DOT_Poison'));
assert.equal(dot.amount,dot.formula.factors.reduce((a,f)=>a*f[1],1));
assert.deepEqual(poison.logs.filter(x=>x.kind==='incoming').map(x=>x.amount),battle(202201016,'Skill01',400).logs.filter(x=>x.kind==='incoming').map(x=>x.amount));
const sleep=battle(300304003,'Skill02',400);
assert(sleep.logs.some(x=>x.label.includes('睡眠 · 跳过自然行动')));
assert(sleep.logs.some(x=>x.label.includes('睡眠 · 回合初回复')));
assert(data.monsters[300204008].skills.find(s=>s.key==='Skill02').effects.some(x=>x[0]==='resetDistance'&&x[1]==='AllTeammate'&&x[2]===0));
const rallyControl=data.monsters[403201001].skills.find(s=>s.key==='Skill01').effects.find(v=>v[2]?.rally)[2];
const target={name:'A',mods:new Map([[rallyControl.name,rallyControl]]),side:'Front',panel:{hp:1000},hpFraction:.6};
const mock={enemies:[],row:()=>{}};
FX.rallyHit(mock,target,1,.8);FX.rallyHit(mock,target,.8,.6);
const rallyName='MMonster_AML_Minion02_01_RallyHP_V2';
assert(Math.abs(target.mods.get(rallyName).target-.8)<1e-8);
FX.afterAttack(mock,target);
assert(!target.mods.has(rallyControl.name));
for(const slot of [1,1,2])FX.wasHit(mock,{mods:new Map(),slot},target,'skill');
FX.flushCounters(mock,{});
assert(Math.abs(target.hpFraction-.68)<1e-8);
assert(battle(403201001,'Skill01',450).logs.some(x=>x.label.includes('侵蚀 · 攻击后回复')));
const distances=[];
FX.distance({target:e,foeDist:1500},[e],'resetDistance',0,{setDistance:(b,x,n)=>distances.push(n)});
FX.distance({target:e,foeDist:1500},[e],'addDistance',2000,{setDistance:(b,x,n)=>distances.push(n)});
assert.deepEqual(distances,[0,3500]);
const armored=entries.filter(m=>m.opening.effects.some(t=>t[2]?.armor));
assert.equal(armored.length,8);
const bossArmor=data.monsters[401401501].opening.effects.find(t=>t[2]?.armor)[2];
assert.equal(bossArmor.armor.max,8);
assert.equal(bossArmor.armor.reduce,.15);
const plate='MMonster_Heaven_StoneShield';
const source={name:'攻击者',side:'Front',energy:0,maxSP:100};
const testArmor={name:'天谴斗士',slot:1,phase:1,hp:10000,maxHP:10000,m:data.monsters[401201014],mods:new Map()};
const armorBinding=testArmor.m.opening.effects.find(t=>t[2]?.armor)[2];
const armorBattle={row(){},dist:800};
FX.apply(armorBattle,testArmor,testArmor,'modifier',armorBinding,{});
testArmor.mods.set(armorBinding.name,armorBinding);
assert.equal(testArmor.mods.get(plate).layers,3);
const api={readState:b=>b.dist,setDistance:(b,e,n)=>b.dist=n};
for(let i=2;i>=0;i--){
  for(let j=0;j<4;j++)FX.wasHit(armorBattle,testArmor,source,'skill');
  FX.flushArmor(armorBattle,api);
  assert.equal(testArmor.mods.get(plate).layers,i);
  assert.equal(testArmor.mods.get(plate).props.AllDamageReduce||0,i===0?0:.1);
}
assert.equal(testArmor.hp,7000);assert.equal(source.energy,6);assert.equal(armorBattle.dist,3800);
FX.wasHit(armorBattle,testArmor,source,'follow');
FX.flushArmor(armorBattle,api);
assert.equal(testArmor.hp,6000);assert.equal(source.energy,6);
armorBattle.broken=true;FX.endTurn(armorBattle,testArmor);assert.equal(testArmor.mods.get(plate).layers,0);
armorBattle.broken=false;FX.endTurn(armorBattle,testArmor);assert.equal(testArmor.mods.get(plate).layers,3);
const initial=battle(401201014,'Skill01',50).enemyHistory[0].units[0];
assert.equal(initial.props.AllDamageReduce,.2); // raw sheet sum, mitigation applies .9 × .9
const pollux=battle(401403101,'Skill05',100);
const event=pollux.logs.find(x=>x.enemyAction?.skill===data.monsters[401403101].skills.find(v=>v.key==='Skill05').id).enemyAction;
const hits=pollux.logs.slice(event.from,event.end).filter(x=>x.kind==='incoming');
assert.equal(hits.length,4);
const expected=(hits[0].changes.at(-1)[2]-1)/4;
for(const h of hits)assert(Math.abs(h.amount-expected)<1e-6);
assert(Math.abs(hits.at(-1).changes.at(-1)[3]-1)<1e-6);
const energy={name:'受益者',side:'Front',panel:{err:1.1},maxSP:100,energy:35};
FX.special(armorBattle,testArmor,{name:'能量变动'},'AbilityTargetEntity',[energy],
  {mode:'energy',fn:'AddMaxSPRatio',tree:.2},{unknown:new Set()});
assert.equal(energy.energy,57);
FX.special(armorBattle,testArmor,{name:'能量变动'},'AbilityTargetEntity',[energy],
  {mode:'energy',fn:'FixedAddMaxSPRatio',tree:-.15},{unknown:new Set()});
assert.equal(energy.energy,42);
console.log('Verified '+entries.length+' bindings, both red-bar paths, multiple toughness bars, Gepard counter, poison, sleep, rally HP, advance, delay, armor, nonlethal split packets and energy.');
