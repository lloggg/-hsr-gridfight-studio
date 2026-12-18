// Offline regression for the season 2 decision trees. A valid turn does not certify its effects.
const assert=require('node:assert/strict');
const S=require('./model'),db=require('./catalog.json'),E=require('./encounters');
const data=E.data(db),ms=data.monsters;
let mixed=0,forced=0;
function run(id,{ids=[id],firstHP,seed=1,camp,teamIDs=[130802],av=300}={}){
  camp??=Object.keys(data.camps).find(k=>ids.every(i=>data.camps[k].ids.includes(i)));
  assert(camp,'No common camp for '+ids);
  const team=teamIDs.map(id=>({id,side:'Front'}));
  const cfg=Object.fromEntries(team.map(a=>[a.id,S.defaults(S.byId(db,a.id))]));
  const encounter={planes:{3:+camp},nodes:{['1800/3-7/'+camp]:{clock:av,slots:ids.map(id=>({id,star:3,firstHP}))}}};
  const r=S.run(db,team,cfg,{enemyMode:'encounter',av,encounter,seed});
  const bad=r.logs.filter(x=>x.label==='未解析行动'||x.trigger?.includes('配置技能序列 · AI 条件待核'));
  assert.equal(bad.length,0,'Unexpected decision gap for '+ids+', actor '+bad[0]?.actor);
  return r.logs.filter(x=>x.kind==='enemy'&&x.enemyAction?.id===id);
}
const keys=(id,opts)=>run(id,opts).map(x=>ms[id].skills.find(s=>s.id===x.enemyAction.skill)?.key);
assert.deepEqual(keys(800301021).slice(0,4),['Skill01','Skill02','Skill03','Skill01']);
assert.deepEqual(keys(300303103).slice(0,4),['Skill01','Skill03','Skill04','Skill05']);
assert.deepEqual(keys(300204008).slice(0,3),['Skill01','Skill02','Skill03']);
assert.equal(keys(501202003)[0],'Skill01');
const dog=run(501202003,{ids:[501202003,501301001]});
assert.equal(dog[0].enemyAction.main,ms[501301001].name+' #2');
assert.equal(dog[0].label,'护卫');
assert.equal(keys(403204001)[0],'Skill02');
assert.deepEqual(keys(403204001,{ids:[403204001,403302001]}).slice(0,2),['Skill01','Skill03']);
const duel=run(403302001);
assert.deepEqual(duel.slice(1,6).map(x=>x.label),['死斗绝命','力拔云石','力拔云石','力拔云石','破心灭道']);
assert.equal(duel[1].av,duel[2].av);
assert(duel[3].av>duel[2].av);
assert(duel[0].aiDetail.some(x=>x.includes('推定入场')));
assert.deepEqual(keys(800303021,{seed:23}),keys(800303021,{seed:23}));
for(const id of [501403001,5014032]){
  const phase=ms[id].phases.length;
  // Forced 1 HP phases: repeated lethal hits can consume 245 of the first 300 AV.
  assert.equal(run(id,{firstHP:1,av:600}).find(x=>x.enemyAction.phase===phase)?.enemyAction.skill,
    ms[id].skills.find(s=>s.key==='Skill06').id);
}
assert.equal(run(401401501,{firstHP:1}).find(x=>x.enemyAction.phase===3)?.label,'令昼与夜都焚毁');
const direct=new Set(Object.values(data.camps).flatMap(c=>c.ids));
const phases=new Set();
for(const id of direct)if(ms[id].phases.length>1){
  for(const firstHP of [1,30000,70000,250000,1e8]){
    for(const event of run(id,{firstHP}))phases.add(id+'/'+event.enemyAction.phase);
    forced++;
  }
}
for(const [camp,c] of Object.entries(data.camps)){
  for(let i=0;i<c.ids.length;i+=4)for(const seed of [1,235]){
    const ids=c.ids.slice(i,i+4);
    run(ids[0],{ids,camp,seed,teamIDs:[130802,131002,130702]});
    mixed++;
  }
}
console.log({mixed,forced,observedBossPhases:phases.size,unresolvedTurns:0,sequenceFallbacks:0});
