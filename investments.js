/* Investment and spotlight selections belong to the individual comparison build. */
const Investments = (() => {
  const blankLight = () => ({id:0, owner:0, stacks:0});
  const randomStats={ExtraSpeedAddedRatio1:'速度增幅',ExtraFrontPowerAddedRatio1:'前台强度提高',ExtraBackPowerAddedRatio1:'后台强度提高',
    ExtraAllDamageTypeAddedRatio1:'伤害增幅',ExtraHPAddedRatio1:'生命增幅',ExtraLuckChance:'幸运一击率',ExtraLuckDamage:'幸运一击伤害',
    ExtraAllDamageReduce:'伤害减免',ExtraAttackAddedRatio1:'攻击增幅'};
  const defaults = () => ({portal:0, strategies:[0,0,0], lights:Array.from({length:3},blankLight),
    moon:false, leader:0, coins:0, nodes:0, refreshes:0, lostHP:0, difficulty:0, enemyStar:3, progress:0});
  const strategies = new Set([101001,150101,150201,150301,150801,150901,200701,201001,230101,230201,230301,330201,250901,251201,350501,350701,351901,
    103401,103402,150501,150701,250101,250201,250401,250501,250601,250701,250801,251301,251501,350801,
    350901,351301,351601,351701,351801,151201,352901,253901,104301,254001,254101,350101]);
  const lights = new Set([100000,100001,100002,100003,100004,100006,100007,100008,100100,100102,100103,100106,
    100107,100108,100110,100111,100112,100207,100301,100302,100303,100305,100400,100401,100402,100403,100404,
    100405,100406,100407,100408,100409,100410,100411,100414,100415,100600,110001,110101,110201,110303,120102,120201,120202,120401,130101]);
  const idsFor = (db,team,cfg) => team.map(u => {
    const traits=new Set(db.roles.find(r=>r.id===u.id).traits);
    for (const id of [...cfg[u.id].gear,cfg[u.id].mod]) {
      const gear=db.gear[id];
      if (['OriginEmblem','ClassEmblem'].includes(gear?.func)) for (const v of gear.args) traits.add(v);
    }
    return traits;
  });
  function selections(db,team,cfg) {
    const plan=cfg.investments || defaults(), data=db.scenario.investments;
    const candidate=plan.lights.slice(0,2).find(l=>l.id===130101);
    let moons=0;
    idsFor(db,team,cfg).forEach((traits,i)=>{
      if(traits.has(100302)) moons+=candidate?.owner===team[i].id?2:1;
      for(const id of [...cfg[team[i].id].gear,cfg[team[i].id].mod]) {
        if(db.gear[id]?.func==='AddTraitLayer' && db.gear[id].args.includes(100302)) moons++;
      }
    });
    const tier=db.traits[100302].layers.filter(l=>moons>=l.n).at(-1)?.n || 0;
    const slots=plan.moon && data.moonSlots.includes(tier)?3:2;
    const activeLights=plan.lights.slice(0,slots).filter(l=>l.id && l.owner);
    return {plan,slots,tier,activeLights};
  }
  function validate(db,team,cfg) {
    const p=cfg.investments;
    if(!p) return;
    const d=db.scenario.investments;
    const known=(item,group)=>Number.isSafeInteger(item) && (item===0 || Object.hasOwn(group,item));
    if(!known(p.portal,d.portal) || !Array.isArray(p.strategies) || !p.strategies.every(id=>known(id,d.strategy)) ||
      new Set(p.strategies.filter(Boolean)).size!==p.strategies.filter(Boolean).length) throw Error("投资环境或策略选择无效，策略须分别选择。");
    if(!Array.isArray(p.lights) || p.lights.length!==3 || typeof p.moon!=="boolean") throw Error("主角光环配置无效。");
    for(const v of p.lights) if(!v || !known(v.id,d.light) || (v.owner!==0 && !team.some(u=>u.id===v.owner)) ||
      !Number.isSafeInteger(v.stacks) || v.stacks<0) throw Error("请检查主角光环的持有人和入场层数。");
    const owners=selections(db,team,cfg).activeLights.map(l=>l.owner);
    if(new Set(owners).size!==owners.length) throw Error("每名主角只能持有一个生效光环。");
    for(const k of ['coins','nodes','refreshes','lostHP','difficulty','enemyStar','progress']) {
      if(!Number.isSafeInteger(p[k]) || p[k]<0 || (k==='progress' && p[k]>100)) throw Error("局内累计值无效。");
    }
    if(p.leader!==0 && !team.some(u=>u.id===p.leader)) throw Error("唱名角色未上阵。");
    if(p.visits && Object.values(p.visits).some(n=>!Number.isSafeInteger(n)||n<0))throw Error("入场节点数无效。");
    if(p.strategyNodes && Object.values(p.strategyNodes).some(n=>!Number.isSafeInteger(n)||n<0))throw Error("策略累计节点数无效。");
    if(p.rewardOwner && !team.some(u=>u.id===p.rewardOwner))throw Error("环境奖励角色未上阵。");
    if(p.rewardStats && Object.entries(p.rewardStats).some(([k,n])=>!Object.hasOwn(randomStats,k)||!Number.isFinite(n)||n<0))
      throw Error("环境奖励属性无效。");
  }
  const power=(s,n)=>{s.ExtraFrontPowerAddedRatio1=(s.ExtraFrontPowerAddedRatio1||0)+n;s.ExtraBackPowerAddedRatio1=(s.ExtraBackPowerAddedRatio1||0)+n;};
  const inc=(s,k,n)=>{s[k]=(s[k]||0)+n;};
  const speed=(s,n)=>inc(s,'ExtraSpeedAddedRatio1',n);
  const amp=(s,n)=>inc(s,'ExtraAllDamageTypeAddedRatio1',n);
  const hp=(s,n)=>inc(s,'ExtraHPAddedRatio1',n);
  const reduce=(s,n)=>inc(s,'ExtraAllDamageReduce',n);
  const luck=(s,n)=>inc(s,'ExtraLuckChance',n);
  const luckDmg=(s,n)=>inc(s,'ExtraLuckDamage',n);
  const stars3 = u => Number(u.cfg.star===3)+Number(u.r.cost===3)+Number(u.cfg.gear.filter(Boolean).length===3);
  const shared=(a,b)=>[...a.traits].some(t=>b.traits.has(t));
  function coverage(group,id){
    if(group==='portal'){
      if(id===144||id===145)return '战斗面板已接入。';
      if(id===136||id===137)return '按所选受益角色和填写的已获得属性结算。';
      if(id===122||id===147)return '已增加可选策略槽，请填入实际取得的策略。';
      return '按备战结果配置角色、库存和策略。此条目不自动发放奖励。';
    }
    const partial=(group==='strategy'?{
      250101:'按上阵角色数判定，尚缺在场忆灵计数。',250801:'已计队伍伤害增幅，临时生命上限与倒地分支待校准。',
      351701:'已计幸运率，木桩不结算实际掉血。',251301:'不同装备按已穿戴装备编号计数。',
      350101:'满幸运率按入场面板判定，忆灵继承待校准。',
    }:{
      100303:'已计速度增幅，阿哈时刻笑点待校准。',100410:'已计治疗与护盾强度，分摊伤害待校准。',
      100600:'已计伤害增幅，永生木桩不触发斩杀。',100110:'已计双人口与角色常规出伤倍率，特殊真实伤害待校准。',
      100402:'按每跨一个门槛翻倍计算，外部阈值脚本待核对。',
    })[id];
    if(partial)return partial;
    if((group==='strategy'?strategies:lights).has(id))return '单场效果已接入。';
    return '仅收录配置。备战所得请手动配置，未接入的战斗分支不计入曲线。';
  }
  function prepare(b,selection) {
    const data=b.db.scenario.investments, p=selection.plan;
    b.invest=p; b.strategies=new Map(p.strategies.filter(Boolean).map(id=>[id,data.strategy[id].params]));
    b.lights=new Map(selection.activeLights.map(l=>[l.owner,{...l,params:data.light[l.id].params}]));
    b.moonTier=p.moon ? b.levels[100302]?.n || 0 : 0;
    b.moonLead=b.u.find(u=>u.id===p.leader) || [...b.u].sort((a,c)=>
      c.cfg.gear.filter(Boolean).length-a.cfg.gear.filter(Boolean).length || c.cfg.star-a.cfg.star || c.r.cost-a.r.cost)[0];
    const rs=data.regularTraits, regular=new Set(rs);
    b.activeRegular=Object.keys(b.levels).map(Number).filter(t=>regular.has(t)).length;
    b.trackLeader=[150801,251201,350501].some(id=>b.strategies.has(id));
    for(const u of b.u) u.hasRegular=[...u.traits].some(t=>regular.has(t) && b.levels[t]);
    b.investActive=Boolean(p.portal || b.strategies.size || b.lights.size || b.moonTier);
    b.moonSlots=selection.slots;
    for(const [kind,ids] of [['portal',[p.portal]],['strategy',p.strategies],['light',selection.activeLights.map(l=>l.id)]]){
      for(const id of ids.filter(Boolean)){
        const status=coverage(kind,id);
        if(!['战斗面板已接入。','单场效果已接入。'].includes(status))
          b.warn.add(data[kind][id].name+' · '+status);
      }
    }
  }
  function teamStats(b,s) {
    if(!b.investActive)return;
    const p=b.invest, back=b.u.filter(u=>u.side==='Back').length;
    for(const [id,a] of b.strategies) switch(id){
      case 150101: power(s,a[0]*b.activeRegular);break;
      case 150201: if(back>=4)speed(s,a[1]);break;
      case 200701: if(b.t>=a[1])amp(s,a[2]);break;
      case 201001: speed(s,a[1]);break;
      case 230101: luck(s,a[1]);speed(s,a[2]);break;
      case 230201: inc(s,'ExtraFrontPowerAddedRatio1',a[1]);amp(s,a[2]);break;
      case 230301: inc(s,'ExtraBackPowerAddedRatio1',a[1]);break;
      case 103401: case 103402: power(s,a[1]);break;
      case 150501: if(p.progress/100<a[2])power(s,a[1]);break;
      case 150701:{const n=b.u.filter(u=>u.r.cost===1).reduce((n,u)=>n+(u.cfg.star>=3?a[2]:1),0);speed(s,n*a[0]);reduce(s,n*a[1]);break;}
      case 250101: power(s,a[3]+(b.u.length>a[1]?a[2]:0));break;
      case 250201: speed(s,a[0]+(p.strategyNodes?.[id]??p.nodes)*a[1]);break;
      case 250501:{const n=b.u.filter(u=>u.cfg.star===2).length;reduce(s,n*a[0]);power(s,n*a[1]);break;}
      case 250601: power(s,Math.max(0,a[2]-Math.floor(b.t+1e-9)*a[3]));break;
      case 250801: amp(s,a[2]);break;
      case 251301:{const n=new Set(b.u.flatMap(u=>u.cfg.gear.filter(Boolean))).size;hp(s,n*a[0]);power(s,n*a[1]);break;}
      case 251501: power(s,a[0]*Object.keys(b.levels).length);hp(s,a[1]*Object.keys(b.levels).length);break;
      case 350101: luck(s,a[1]);break;
      case 350801: inc(s,'ExtraBackPowerAddedRatio1',a[0]*b.u.filter(u=>u.side==='Back').reduce((n,u)=>n+u.cfg.star,0));break;
      case 350901: if(back>=3){const i=Number(back>=5);speed(s,a[i]);power(s,a[i+2]);}break;
      case 351301: power(s,a[0]+a[1]*(p.strategyNodes?.[id]??p.nodes));break;
      case 351601: reduce(s,a[1]);break;
      case 351701: luck(s,a[2]);break;
      case 351801: amp(s,b.activeRegular*a[0]);reduce(s,b.activeRegular*a[1]);break;
      case 151201: luckDmg(s,a[0]);break;
      case 352901: reduce(s,a[1]);break;
      case 253901:{const n=p.strategyNodes?.[id]??p.nodes;hp(s,n*a[0]);power(s,n*a[0]);break;}
      case 254101: luck(s,a[1]);break;
    }
    for(const [owner,l] of b.lights){
      const a=l.params;
      switch(l.id){
        case 100100:case 100106:power(s,a[1]*p.refreshes);break;
        case 100102:case 100103:power(s,a[1]*b.o.teamLevel);break;
        case 100107:amp(s,Math.floor(p.lostHP/a[0])*a[2]);reduce(s,Math.floor(p.lostHP/a[0])*a[2]);break;
        case 100207:amp(s,a[0]);break;
        case 100409:hp(s,a[1]);break;
        case 100408:reduce(s,a[0]+b.u.find(u=>u.id===owner).cfg.gear.filter(g=>g===a[2]).length*a[1]);break;
        case 100007:power(s,b.activeRegular*a[1]);break;
        case 110303:amp(s,Math.min(a[2],b.u.find(u=>u.id===owner).lightActions||0)*a[1]);break;
      }
    }
    if(b.moonTier===10 && b.t<100){
      const a=b.db.scenario.investments.moon[10]; power(s,a[3]);amp(s,a[4]);luck(s,a[5]);luckDmg(s,a[6]);
    }
  }
  function unitStats(b,u,s) {
    if(!b.investActive)return;
    const p=b.invest,data=b.db.scenario.investments, env=data.portal[p.portal]?.params;
    if([136,137].includes(p.portal) && p.rewardOwner===u.id && u.r.cost===p.portal-135)
      for(const [key,value] of Object.entries(p.rewardStats||{}))inc(s,key,value);
    if(p.portal===144 && u.r.cost===3 && u.cfg.star>=2) {const n=Number(u.cfg.star>=3);speed(s,env[n]);amp(s,env[n+2]);}
    if(p.portal===145){const n=p.visits?.[u.id] ?? p.nodes;power(s,env[0]*n);reduce(s,env[1]*n);}
    for(const [id,a] of b.strategies)switch(id){
      case 101001:if(u===b.u.find(v=>v.side==='Front')){amp(s,a[0]);hp(s,a[1]);}break;
      case 104301:if(u.r.cost===1)power(s,a[2]);break;
      case 254001:if(u.r.cost===5){power(s,a[1]);amp(s,a[1]);}break;
      case 250401:if(!u.hasRegular){power(s,a[0]);reduce(s,a[1]);}break;
      case 250701:speed(s,stars3(u)*a[0]);power(s,stars3(u)*a[1]);break;
      case 150801:case 251201:case 350501:
        if(b.damageLeader===u)power(s,a[1]);else if(id===251201 && b.damageLeader)power(s,a[2]);break;
      case 330201:{const n=u.cfg.gear.filter(x=>x===350701).length;power(s,n*a[0]);speed(s,n*a[1]);break;}
    }
    const light=b.lights.get(u.id), a=light?.params;
    const moon=data.moon[b.moonTier];
    if(moon){
      if(b.moonLead===u)power(s,moon[0]);
      if(b.moonTier>=7 && light){power(s,moon[1]);speed(s,moon[2]);}
    }
    switch(light?.id){
      case 100000:power(s,a[0]*b.u.filter(v=>v.r.cost===1).reduce((n,v)=>n+(v.cfg.star===3?2:1),0));break;
      case 100003:{const n=stars3(u)*(stars3(u)===3?2:1);amp(s,a[0]*n);luckDmg(s,a[1]*n);break;}
      case 100004:{const n=u.r.cost===5?2:1;luck(s,a[0]*n);luckDmg(s,a[1]*n);break;}
      case 100006:power(s,a[0]*b.u.filter(v=>v!==u && shared(v,u)).length);break;
      case 100007:power(s,a[0]+b.activeRegular*a[1]*a[2]);break;
      case 100008:power(s,a[0]);if([1,2,3,4,5].every(c=>b.u.some(v=>v.r.cost===c)))luck(s,a[1]);break;
      case 100107:speed(s,Math.floor(p.lostHP/a[0])*a[1]);break;
      case 100108:power(s,Math.min(a[1],p.coins)*a[0]);amp(s,a[2]);break;
      case 100111:if(light.stacks>=a[1])power(s,a[3]);break;
      case 100112:power(s,light.stacks*a[0]);speed(s,light.stacks*a[1]);break;
      case 100303:case 110303:speed(s,a[0]);break;
      case 100305:inc(s,'StanceBreakAddedRatio',a[0]);inc(s,'ExtraElementDamageAddedRatio1',Math.min(u.lightBreaks||0,a[2])*a[1]);break;
      case 100400:case 120201:luck(s,a[0]);break;
      case 100401:speed(s,a[0]);break;
      case 100402:power(s,a[0]*Math.floor(p.difficulty/10)*2**[60,120,160].filter(n=>p.difficulty>=n).length);break;
      case 100403:inc(s,'ExtraFrontPowerAddedRatio1',a[0]);break;
      case 100404:inc(s,'ExtraBackPowerAddedRatio1',a[0]);break;
      case 100405:hp(s,a[0]+a[1]*u.cfg.gear.filter(g=>g===a[2]).length);break;
      case 100406:speed(s,a[0]+a[1]*u.cfg.gear.filter(g=>g===a[2]).length);break;
      case 100411:speed(s,a[0]);break;
      case 100407:case 100414:case 100415:amp(s,a[0]);inc(s,({100407:'ExtraUltraDamageAddedRatio1',100414:'ExtraNormalDamageAddedRatio1',100415:'ExtraSkillDamageAddedRatio1'})[light.id],a[1]);break;
      case 100409:case 100410:case 120202:inc(s,'ExtraShieldAddedRatio',a[0]);inc(s,'ExtraHealAddedRatio',a[0]);break;
      case 100600:amp(s,a[1]);break;
      case 110001:if(u.r.cost===2){amp(s,a[0]);power(s,a[1]*b.u.filter(v=>v.r.cost===2).reduce((n,v)=>n+v.cfg.star,0));}break;
      case 110101:power(s,p.coins*a[2]);break;
      case 110201:luckDmg(s,a[0]+(b.o.enemyType==='boss'?a[1]:0));break;
      case 120102:amp(s,a[0]*b.u.filter(v=>v!==u && shared(v,u)).length);break;
    }
  }
  function nextTick(b){
    let next=Infinity;
    const early=b.strategies.get(250601);
    if(early && b.t+1e-9<early[2]/early[3])next=Math.floor(b.t+1e-9)+1;
    const delayed=b.strategies.get(200701)?.[1];
    if(b.t<delayed)next=Math.min(next,delayed);
    if(b.moonTier===10 && b.t<100)next=Math.min(next,100);
    return next;
  }
  return {defaults,validate,selections,prepare,teamStats,unitStats,nextTick,coverage,strategies,lights,randomStats};
})();
if(typeof module!=="undefined")module.exports=Investments;
