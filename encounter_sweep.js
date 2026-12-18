function sweepEncounters(S,db,E,records){
  function reconcile(r,label){
    const z=r.line.at(-1);
    const equal=(a,b,field)=>{
      if(!(Math.abs(a-b)<1e-7+1e-10*Math.abs(b)))throw Error(label+' '+field+' '+a+' ≠ '+b);
    };
    let credited=0,formula=0,excess=0;
    const perSlot=new Map();
    for(const x of r.logs){
      if(x.kind==='incoming' || !x.amount)continue;
      equal(x.amount,x.effective+x.excess,'公式伤害');
      equal(x.effective,x.hpLoss+x.absorbed,'有效伤害');
      credited+=x.effective;formula+=x.amount;excess+=x.excess;
      perSlot.set(x.slot,(perSlot.get(x.slot)||0)+x.effective);
    }
    equal(credited,r.total,'战报累计');
    equal(z.total,r.total,'曲线终点');
    equal(z.formulaDamage,formula,'累计公式伤害');
    equal(z.excess,excess,'累计溢出');
    equal(z.total,z.trait+z.strategy+Object.values(z.units).reduce((sum,u)=>sum+u.damage,0),'来源合计');
    for(const e of z.enemies)equal(e.damageTaken,perSlot.get(e.slot)||0,'敌方槽位 '+e.slot);
    for(const f of r.line){
      equal(f.total,f.hpLoss+f.absorbed,'扣血与吸盾');
      equal(f.formulaDamage,f.total+f.excess,'累计有效与溢出');
      equal(f.total,f.enemies.reduce((sum,e)=>sum+e.damageTaken,0),'逐敌累计');
    }
  }
  const data=E.data(db), actor={id:130802,side:'Front'},cfg={[actor.id]:S.defaults(S.byId(db,actor.id))};
  const seen=new Set(),unresolved=[],unscripted=[],opening=[],fallback=[],inferred=[];
  for(const [camp,series] of Object.entries(data.camps))for(const id of series.ids){
    if(seen.has(id))continue;seen.add(id);
    const encounter={planes:{3:+camp},nodes:{['1800/3-7/'+camp]:{clock:300,slots:[{id,star:3}]}}};
    const r=S.run(db,[actor],cfg,{enemyMode:'encounter',av:300,encounter});
    reconcile(r,id);
    if(!Number.isFinite(r.total) || r.line.some((f,i)=>i>0&&f.t<r.line[i-1].t || f.enemies.some(e=>!Number.isFinite(e.hp)||!Number.isFinite(e.dist))))throw Error('敌方实例 '+id+' 出现无效时间轴');
    if(r.logs.some(x=>x.label==='未解析行动'))unresolved.push(id);
    if(r.logs.some(x=>x.kind==='pending'))unscripted.push(id);
    if(r.logs.some(x=>x.kind==='openingPending'))opening.push(id);
    if(r.logs.some(x=>x.trigger?.includes('配置技能序列 · AI 条件待核')))fallback.push(id);
    if(r.logs.some(x=>x.aiDetail?.some(v=>/推定|推断|假设/.test(v))))inferred.push(id);
    if(records)records.push({id,name:data.monsters[id].name,ai:data.monsters[id].ai,
      missing:r.logs.filter(x=>x.label==='未解析行动').length,
      fallback:r.logs.filter(x=>x.kind==='enemy'&&x.trigger.includes('配置技能序列 · AI 条件待核')).length,
      inferred:[...new Set(r.logs.flatMap(x=>x.aiDetail||[]).filter(v=>/推定|推断|假设/.test(v)))],
      actions:[...new Set(r.logs.filter(x=>x.kind==='enemy' && x.label!=='未解析行动').map(x=>x.actor+' · '+x.label))],
      pending:[...new Set(r.logs.filter(x=>['pending','openingPending'].includes(x.kind)).map(x=>x.actor+' · '+x.label))]});
  }
  let roles=0;
  for(const role of db.roles)for(const side of ['Front','Back']){
    const team=[{id:role.id,side}];
    if(side==='Back')team.push({id:role.id===130802?130702:130802,side:'Front'});
    const cfg=Object.fromEntries(team.map(v=>[v.id,S.defaults(S.byId(db,v.id))]));
    const r=S.run(db,team,cfg,{enemyMode:'encounter',av:170});
    reconcile(r,role.name+'/'+side);
    if(!Number.isFinite(r.total))throw Error('非有限伤害 '+role.name+'/'+side);roles++;
  }
  return {enemyRuns:seen.size,roleRuns:roles,withUnresolvedTurn:unresolved.length,withPendingBranch:unscripted.length,
    withPendingOpening:opening.length,withSequenceFallback:fallback.length,withInferredAI:inferred.length,withAnyPending:new Set([...unscripted,...opening]).size};
}
if(typeof module!=='undefined'){
  module.exports=sweepEncounters;
  if(require.main===module)console.log(sweepEncounters(require('./model'),require('./catalog.json'),require('./encounters')));
}
