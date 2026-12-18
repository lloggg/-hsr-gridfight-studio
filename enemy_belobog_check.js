const assert=require('node:assert/strict');
const E=require('./encounters'),S=require('./model'),db=require('./catalog.json'),data=E.data(db);
const close=(x,y)=>assert(Math.abs(x-y)<Math.max(.00001,Math.abs(x)*1e-10),x+' != '+y);
const key='MMonster_W1_Soldier04_00_SkillP01_Supported';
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

const b=scene([100402301]);
const [boss,cannon,guard]=b.enemies;
assert.deepEqual(b.enemies.map(e=>e.id),[100402301,100203020,100204030]);
for(const x of [cannon,guard]){
  assert.equal(x.summoner,boss.slot);assert.equal(x.state.foeDist,5000);
  assert(x.mods.has('MCommon_Servant'));
}
assert.equal(boss.count,0);
assert.equal(boss.mods.get(key).owner,cannon.slot);
act(b,boss);
assert.equal(b.logs.find(l=>l.kind==='enemy').label,'围攻');
assert.equal(guard.state.foeDist,0);
assert.equal(cannon.state.foeDist,0);
assert.equal(b.logs.filter(l=>l.kind==='enemyInsert').length,0);
b.pickDefender=p=>p[0];
act(b,guard,'Skill01');
assert.equal(b.logs.find(l=>l.label==='奔袭').enemyAction.main,b.u[1].name);
b.pickDefender=p=>p[Math.floor(p.length/2)];
act(b,boss,'Skill01');
const shot=b.logs.find(l=>l.kind==='enemyInsert'&&l.label==='掩护支援 · 追加炮击');
assert(shot&&shot.actor===cannon.name);
const hits=b.logs.slice(shot.enemyAction.from,shot.enemyAction.end).filter(l=>l.kind==='incoming');
assert.equal(hits.length,3);
for(const [i,h] of hits.entries())close(h.amount,cannon.atk*(i?1.5:2.2));
assert.deepEqual(b.energyLog.slice(-3).map(x=>x.base),[12,12,12]);
assert.equal(cannon.count,0);
assert.equal(b.target,boss);
assert.equal(cannon.vars.CurrentSupportNumber,0);
act(b,boss,'Skill01');
assert.equal(b.logs.filter(l=>l.kind==='enemyInsert').length,1);
act(b,cannon,'Skill02');
assert.equal(cannon.vars.CurrentSupportNumber,1);
E.breakEvent(b,cannon,'OnBeingBreak');
assert(!b.enemies.some(x=>x.mods.has(key)));
assert.equal(cannon.vars.CurrentSupportNumber,0);
function transition(){
  E.bind(b,boss);E.taken(b,null,boss.hp*1.2);E.flushPhases(b);
  return b.enemies.filter(x=>x.hp>0);
}
const second=transition();
assert.deepEqual(second.map(x=>x.id),[100402301,100203020,100203020]);
assert(!cannon.hp&&!guard.hp);
act(b,boss,'Skill03');
close(b.teamShield.hp,boss.maxHP*.5);
E.taken(b,null,b.teamShield.hp);
assert(second.every(x=>!x.mods.has(key)));
const third=transition();
assert.deepEqual(third.map(x=>x.id),[100402301,100301301,100301301,100301301,100301301]);
assert.deepEqual(third.slice(1).map(x=>x.state.foeDist),[5000,5000,10000,10000]);
assert(b.logs.some(l=>l.aiDetail?.some(x=>x.includes('100301304')&&x.includes('推定'))));
act(b,boss,'Skill03');close(b.teamShield.hp,boss.maxHP*.5);
E.taken(b,null,b.teamShield.hp);
const officer=third[1];
// A fresh turn clears the common shield break before a new shield counter can be armed.
E.bind(b,officer);b.broken=false;E.breakEvent(b,officer,'OnEndBreak');
act(b,officer,'Skill07');
for(const [source,kind] of [[{side:'Back'},'basic'],[b.u[0],'dot'],[b.u[0],'break']])E.taken(b,source,1,kind);
E.flushPhases(b);assert(!b.logs.some(l=>l.label==='盾反 · 穿刺'));
E.taken(b,b.u[0],1,'skill');E.taken(b,b.u[0],1,'skill');
E.flushPhases(b);
const counters=b.logs.filter(l=>l.label==='盾反 · 穿刺');
assert.equal(counters.length,1);
const q=counters[0].enemyAction;
assert.equal(q.main,b.u[0].name);
close(b.logs.slice(q.from,q.end).filter(l=>l.kind==='incoming').reduce((sum,x)=>sum+x.amount,0),officer.atk*4);
assert.equal(b.foeDist,10000);
assert.equal(officer.vars.W1_Soldier03_00_AICounter,1);
act(b,officer,'Skill07');E.taken(b,b.u[1],1,'basic');E.breakEvent(b,officer,'OnBeingBreak');E.flushPhases(b);
assert.equal(b.logs.filter(l=>l.label==='盾反 · 穿刺').length,1);
const solo=scene([100203025]);
assert.equal(solo.enemies[0].vars.CurrentSupportNumber,0);
const alternate=scene([1004028]);
assert.deepEqual(alternate.enemies.map(x=>x.id),[1004028,100203025,100204030]);
assert(alternate.logs.some(l=>l.aiDetail?.some(x=>x.includes('编号推定'))));
const actor={id:130802,side:'Front'},cfg={[actor.id]:{...S.defaults(S.byId(db,actor.id)),panel:{hp:1e8}}};
const result=S.run(db,[actor],cfg,{...b.o,av:140,ultPolicy:'immediate'});
assert(result.logs.some(l=>l.kind==='enemyInsert'&&l.label==='掩护支援 · 追加炮击'));
assert(!result.logs.some(l=>l.label==='未解析行动'));
console.log({phases:[3,second.length,third.length],supportHits:hits.length,counters:counters.length});
