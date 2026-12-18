/* 4.7 callback probes using the real compiled monster table. */
'use strict';
const assert=require('node:assert/strict'),L=require('./enemy_listeners'),S=require('./model'),E=require('./encounters');
const db=require('./catalog.json'),data=require('./encounters.json');
function battle(id,key,av=500,hp=1e14){
  const camp=Object.keys(data.camps).find(c=>data.camps[c].ids.includes(id));
  const skill=data.monsters[id].skills.find(s=>s.key===key);
  const actor={id:130802,side:'Front'},cfg={[actor.id]:S.defaults(S.byId(db,actor.id))};
  const encounter={planes:{3:+camp},nodes:{['1800/3-7/'+camp]:{clock:av,slots:[{id,star:3,firstHP:hp,rotation:skill?[skill.id]:[]}]}}};
  return S.run(db,[actor],cfg,{enemyMode:'encounter',av,encounter,seed:113});
}
const unit=(id,slot=1)=>{
  const m=data.monsters[id];
  return {id,m,slot,hp:1e8,name:m.name,vars:{...m.variables},mods:new Map(),phase:1,level:90,state:{foeDist:6500}};
};
const tools={readState:(b,e,k)=>e.state[k],setDistance:(b,e,n)=>e.state.foeDist=n};
const source={id:42,mods:new Map()};
for(const [i,id] of [501304002,501305001,501306003,501307002].entries()){
  const e=unit(id),b={enemies:[e],hitElement:['Quantum','Fire','Imaginary','Physical'][i]};
  const shield=e.m.skills.find(s=>s.key==='Skill03'),debuff=e.m.skills.find(s=>s.key==='Skill05');
  const key='MMonster_W5_Ranger_00_Shield';
  e.mods.set(key,{...shield.effects[0][2]});
  const pending=new Set(shield.pending);
  L.skill(b,e,shield,new Map(),pending,tools);assert.equal(pending.size,0);
  assert(E.weaknessProtected(e,'Ice'));assert.equal(E.property(e,'ControlResistanceBase'),1);
  for(let j=0;j<7;j++){
    for(let k=0;k<4;k++)L.hit(b,e,source,'basic',tools);
    L.flush(b,tools);assert.equal(e.vars.CurrentChargeValue,j+1);
  }
  assert.equal(e.state.foeDist,0);assert.equal(e.vars.AIFlag,6);
  const d=debuff.effects[2][2];e.mods.delete(key);e.mods.set(d.name,{...d});
  L.skill(b,e,debuff,new Map(),new Set(),tools);
  assert.equal(E.property(e,b.hitElement+'ResistanceDelta'),-.4);
  assert.equal(E.property(e,'AllDamageTypeTakenRatio'),.3);
  assert.equal(d.props[b.hitElement+'ResistanceDelta'],undefined);
  assert(!battle(id).logs.some(x=>x.kind==='openingPending'));
}
for(const id of [501203002,501203104,501203105]){
  const a=unit(id),c=unit(id,2),b={enemies:[a,c],punch:19,enemyLevel:{mods:new Map(),vars:{}}};
  for(const e of b.enemies){
    for(const [op,target,m] of e.m.opening.effects)if(op==='modifier')(target==='LevelEntity'?b.enemyLevel:e).mods.set(m.name,m);
    const pending=new Set(e.m.openingPending);L.open(b,e,pending,tools);assert.equal(pending.size,0);
  }
  L.punch(b,1);L.flush(b,tools);
  const power='MMonster_W5_JK_00_Power';assert(a.mods.has(power));
  L.hit(b,a,source,'elation',tools);L.flush(b,tools);assert(!a.mods.has(power)&&c.mods.has(power));
  b.punch=20;L.punch(b,1);L.flush(b,tools);
  assert(!c.mods.has(power));assert.equal(b.punch,20);
}
for(const id of [203401004,2034017,203301010,203201005,203202006]){
  const r=battle(id),logs=r.logs;
  assert(!logs.some(x=>x.kind==='openingPending'));
  const cap=id===2034017?8:id===203301010?4:6;
  assert(logs.some(x=>x.label==='狼群嗜血 '+cap+'/'+cap));
  assert(logs.some(x=>x.label.includes('进入月狂')));
  if([203401004,2034017].includes(id)){
    assert(logs.some(x=>x.label.includes('召集狼群')&&x.av===0));
    assert(logs.some(x=>x.kind==='enemyInsert'&&x.trigger.includes('怒意满')));
  }
}
const u={mods:new Map([['MCommon_FearPre',{life:2,owner:1}]])},ctx={enemies:[unit(203301010)]};
E.tickMods(u,ctx);assert(!L.alliedStart(ctx,u));
E.tickMods(u,ctx);assert(L.alliedStart(ctx,u));assert(!L.alliedStart(ctx,u));
console.log('Verified four Ranger shields, three JK variants, five Lycan entries, action clocks, anger inserts and fear.');
