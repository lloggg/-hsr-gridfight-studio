const assert=require('node:assert/strict');
const E=require('./encounters'),S=require('./model'),db=require('./catalog.json'),data=E.data(db);
const close=(x,y)=>assert(Math.abs(x-y)<Math.max(.00001,Math.abs(x)*1e-10),x+' != '+y);
function scene(ids,seed=1){
  const camp=Object.keys(data.camps).find(k=>ids.every(i=>data.camps[k].ids.includes(i)));
  assert(camp,'No shared camp for '+ids);
  const o={enemyMode:'encounter',av:300,chapterNode:'3-7',division:20920,seed,
    encounter:{planes:{3:+camp},nodes:{['1800/3-7/'+camp]:{slots:ids.map(id=>({id,star:2})),difficulty:89}}}};
  const b={db,o,affixes:new Map(),debuff:new Map(),implants:new Map(),statusOwners:new Map(),lights:new Map(),warn:new Set(),
    logs:[],record:true,t:0,turnSerial:0,pickDefender:p=>p[Math.floor(p.length/2)],onEnemyHPLoss(){},recoverLight(){},energyLog:[],
    dummyAttack(a){this.energyLog.push(a);},row(u,label,amount,kind,trigger,actor){this.logs.push({label,kind,trigger,actor:u?.name||actor});},
    u:[0,1,2].map(i=>({id:10+i,name:'前台'+i,side:'Front',panel:{hp:1e10,def:0},stat:{},cfg:{star:2,gear:[]},mods:new Map(),shield:0}))};
  E.init(b,E.rows(db,o));
  return b;
}
function act(b,e,name){
  E.bind(b,e);e.turnStarts++;b.turnSerial++;
  e.rotation=name?[e.m.skills.find(s=>s.key===name).id]:[];
  E.attack(b);
}
const p='MMonster_W4_FireProwler_',reduce=p+'00_AllDamageReduce',power=p+'00_TimePower';

const kill=(b,x)=>{E.bind(b,x);E.taken(b,null,x.maxHP*3);};
for(const id of [4034016,403401003]){
  const b=scene([id]),boss=b.enemies[0],hp=boss.hp;
  assert.equal(boss.mods.get(power).layers,0);
  act(b,boss,'Skill01');
  assert.equal(b.enemies.length,3);
  close(boss.hp,.96*hp);
  for(const x of b.enemies.slice(1)){
    assert.equal(E.liveSpeed(x,0),0);
    assert.equal(x.mods.get(p+'01_Repeat').props.SpeedDelta,0);
    kill(b,x);kill(b,x);
  }
  E.flushPhases(b);E.flushPhases(b);
  close(boss.hp,.86*hp);assert.equal(boss.mods.get(reduce).layers,6);
  assert(!boss.mods.has(p+'00_RallyHP'));
  kill(b,boss);E.flushPhases(b);
  assert.equal(boss.mods.get(reduce).layers,8);
  act(b,boss,'Skill04');
  close(boss.hp,boss.maxHP*.8);
  assert.equal(boss.mods.get(power).layers,8);
  for(const x of b.enemies.slice(-2))kill(b,x);
  E.flushPhases(b);
  close(boss.hp,boss.maxHP*.72);
  assert.equal(boss.mods.get(reduce).layers,6);
  assert.equal(boss.mods.get(power).layers,6);
  assert.equal(b.enemies.filter(x=>x.hp>0).length,5);
  assert(!b.logs.some(x=>x.kind==='openingPending'&&/SpeedDelta|OnStack|DeathRattle/.test(x.label)));
  act(b,boss,'Skill07');assert.equal(boss.mods.get(power).layers,0);
  assert.equal(b.enemies.filter(x=>x.hp>0).length,1);
}
console.log({normalDeaths:2,respawns:2,duplicates:0});
