/* Investment and spotlight selections belong to the individual comparison build. */
const Investments = (() => {
  const blankLight = () => ({id:0, owner:0, stacks:0});
  const randomStats={ExtraSpeedAddedRatio1:'速度增幅',ExtraFrontPowerAddedRatio1:'前台强度提高',ExtraBackPowerAddedRatio1:'后台强度提高',
    ExtraAllDamageTypeAddedRatio1:'伤害增幅',ExtraHPAddedRatio1:'生命增幅',ExtraLuckChance:'幸运一击率',ExtraLuckDamage:'幸运一击伤害',
    ExtraAllDamageReduce:'伤害减免',ExtraAttackAddedRatio1:'攻击增幅'};
  const defaults = () => ({portal:0, strategies:[0,0,0], lights:Array.from({length:3},blankLight),
    moon:false, leader:0, coins:0, nodes:0, refreshes:0, lostHP:0, difficulty:0, autoDifficulty:true, enemyStar:3, progress:0});
  const strategies = new Set([101001,150101,150201,150301,150801,150901,200701,201001,230101,230201,230301,330201,250901,251201,350501,350701,351901,
    103401,103402,150501,150701,250101,250201,250401,250501,250601,250701,250801,251301,251501,350801,
    350901,351301,351601,351701,351801,151201,352901,253901,104301,254001,254101,350101,
    104101,151001,151101,201601,231001,240201,240401,240402,240601,240701,240801,251401,251601,253101,260601,302401,
    330401,330701,330801,331301,331801,332001,332301,350301,351101,351401,240901,340401,350601,302901]);
  const lights = new Set([100000,100001,100002,100003,100004,100006,100007,100008,100100,100102,100103,100106,
    100107,100108,100110,100111,100112,100207,100301,100302,100303,100305,100400,100401,100402,100403,100404,
    100405,100406,100407,100408,100409,100410,100411,100414,100415,100600,110001,110101,110201,110303,120102,120201,120202,120401,130101,
    100005,100201,100203,100204,100205,100206,100208,100209,100300,100304,100306,100307,100412,100413,
    100705,100800,100801,100900,110102,110202,110301,110302,110801,110901,120901,120902,130501]);
  const specialTraits={100705:400502,100800:400102,100801:400302,110801:400202,120902:400402};
  const lockedMods={100208:353001,100209:353002,110202:353003,100300:353004};
  const portalOf=p=>p.portal===113?p.bluePortal||0:p.portal;
  function invitation(db,p){
    const env=db.scenario.investments.portal[portalOf(p)];
    if(!env?.name.endsWith('邀请'))return null;
    return Object.values(db.gear).find(g=>g.name===env.name.slice(0,-2)+'星徽');
  }
  function awardGear(db,v,cfg,p){
    const gear=[...cfg.gear], badge=p?.badgeOwner===v.id && invitation(db,p);
    if(badge && gear.includes(0) && !gear.includes(badge.id) && !db.roles.find(r=>r.id===v.id).traits.includes(badge.args[0]))
      gear[gear.indexOf(0)]=badge.id;
    return gear;
  }
  function petEmblems(db,p){
    if(![115,116].includes(portalOf(p)) && !p.strategies.includes(350601))return [];
    return (p.petGear||[]).map(id=>db.gear[id]).filter(g=>g?.cat==='Emblem');
  }
  // Investments have their own reproducible draw stream, independent of enemy targeting and search.
  function draw(b){b.investSeed=(Math.imul(1664525,b.investSeed)+1013904223)>>>0;return b.investSeed/4294967296;}
  function sample(b,list,n=1){
    const pool=[...list], picked=[];
    while(pool.length && picked.length<n)picked.push(pool.splice(Math.floor(draw(b)*pool.length),1)[0]);
    return picked;
  }
  function battleBuild(b,team,settings,selection){
    const p=selection.plan, has=id=>p.strategies.includes(id), data=b.db.scenario.investments;
    const catalogue=b.db.encounters||(typeof require==='function'?require('./encounters.json'):null);
    const choose=(label,items,describe=String)=>{
      const pool=[...new Set(items)];
      if(pool.length<2){if(pool.length)b.forcedEquipment?.(label,describe(pool[0]));return pool[0];}
      return b.chooseEquipment ? b.chooseEquipment(label,pool,describe) : sample(b,pool)[0];
    };
    const subset=(label,items,n,describe)=>{
      let start=0;const picks=[];
      for(let remaining=Math.min(n,items.length);remaining>0;remaining--){
        const i=choose(label,items.slice(start,items.length-remaining+1),describe);
        picks.push(i);start=items.indexOf(i)+1;
      }
      return picks;
    };
    const roleName=id=>b.db.roles.find(r=>r.id===id)?.name||String(id);
    const gearName=id=>b.db.gear[id]?.name||String(id);
    const result={...settings}, one=team.filter(v=>b.db.roles.find(r=>r.id===v.id).cost===1);
    const promote=new Map(), gifted=new Set();
    for(const [id,star] of [[201601,3],[350301,4]])if(has(id) && one.length){
      const target=choose(data.strategy[id].name,one.map(v=>v.id),roleName);
      promote.set(target,Math.max(promote.get(target)||0,star));
      if(star===4)b.lightspeedTarget=target;
    }
    if(has(331301))for(const id of subset(data.strategy[331301].name,team.filter(v=>settings[v.id].gear.filter(Boolean).length===2 &&
      !selection.activeLights.some(l=>l.owner===v.id && l.id===100203)).map(v=>v.id),4,roleName))gifted.add(id);
    const upgrade=id=>catalogue?.upgrades[id]||id;
    for(const v of team){
      const cfg=settings[v.id],r=b.db.roles.find(r=>r.id===v.id),l=selection.activeLights.find(x=>x.owner===v.id)?.id;
      const rec=data.recommendedGear[v.id]?.[v.side]||[], gear=awardGear(b.db,v,cfg,p);
      const put=(i,id)=>{if(id && b.db.gear[id])gear[i]=id;};
      if(has(340401))for(const item of p.ahaLoans||[])if(item.owner===v.id && item.id && gear.includes(0))put(gear.indexOf(0),item.id);
      if(l===100203 && rec.length)gear.splice(0,3,...rec.slice(0,3));
      while(gear.length<3)gear.push(0);
      if(has(332301))for(let i=0;i<gear.length;i++){
        const j=gear.indexOf(gear[i],i+1);
        if(j>=0 && upgrade(gear[i])!==gear[i]){gear[i]=upgrade(gear[i]);gear[j]=0;}
      }
      const tag=r.name+' · ';
      const legal=(id)=>{const g=b.db.gear[id];return g && !g.mod && g.rule!=='DressRuleAllSlotEmpty' &&
        (!g.restrict.length||g.restrict.includes(v.id)) && (g.rule!=='DressRuleUnique'||!gear.includes(id));};
      function upgradeOne(label){
        const candidates=gear.map((id,i)=>i).filter(i=>upgrade(gear[i])!==gear[i]);
        const slot=choose(tag+label,candidates,i=>'装备 '+(i+1)+' · '+gearName(gear[i]));
        if(slot!=null)gear[slot]=upgrade(gear[slot]);
      }
      function grant(label,pool){
        const i=gear.indexOf(0);
        if(i>=0)put(i,choose(tag+label,pool.filter(legal),gearName));
      }
      const dice=gear.find(id=>[35030404,35040404].includes(id));
      if(dice && gear.filter(Boolean).length===1){
        const category=dice===35040404?'Radiant':'Craftable';
        const pool=(has(330401)&&dice===35030404?rec:Object.values(b.db.gear).filter(g=>g.cat===category).map(g=>g.id)).filter(legal);
        const eligible=[...new Set(pool)];
        if(has(331801) && category==='Craftable'){
          // All such items are replaced by the same item later in this preparation phase.
          for(const id of eligible.slice(0,2))put(gear.indexOf(0),id);
        }else if(settings.diceRepeat || cfg.mod===353202){
          const first=choose(tag+gearName(dice)+' · 第一件',eligible,gearName);
          if(first){put(gear.indexOf(0),first);
            const second=eligible.filter((id,j)=>(cfg.mod===353202 || j>=eligible.indexOf(first)) && (id!==first || settings.diceRepeat && b.db.gear[id].rule!=='DressRuleUnique'));
            if(second.length)put(gear.indexOf(0),choose(tag+gearName(dice)+' · 第二件',second,gearName));
          }
        }else for(const id of subset(tag+gearName(dice),eligible,2,gearName))put(gear.indexOf(0),id);
      }
      if(gifted.has(v.id))grant(data.strategy[331301].name,rec);
      if(has(331801))for(const [i,id] of gear.entries())if(b.db.gear[id]?.cat==='Craftable')gear[i]=35030507;
      if(l===100201)upgradeOne(data.light[l].name);
      if(has(332001)&&gear.every(Boolean))upgradeOne(data.strategy[332001].name);
      if(r.aid===1507 && (r.side==='Both'||v.side===r.side)){
        if(gear.every(Boolean))upgradeOne('临时特权装备');
        else grant('临时推荐装备',rec);
      }
      const star=Math.max(promote.get(v.id)||0,l===100001 && r.cost===1?Math.min(4,cfg.star+1):
        l===100002 && r.cost===2 || l===110102 && r.stars[1] && r.stars[2] && r.stars[3]?3:0,cfg.star);
      result[v.id]={...cfg,gear,mod:lockedMods[l]||cfg.mod,star:r.stars[star]?star:cfg.star,
        eid:Math.min(6,cfg.eid+Number(has(253101)&&v.side==='Front'))};
    }
    const members=idsFor(b.db,team,result);
    let count=petEmblems(b.db,p).filter(g=>g.args.includes(100102)).length;
    const slots=[];
    team.forEach((v,k)=>{
      if(selection.activeLights.some(l=>l.owner===v.id && l.id===120902))return;
      if(members[k].has(100102)){
        count+=selection.activeLights.some(l=>l.owner===v.id && l.id===130101)?2:1;
        result[v.id].gear.forEach((id,i)=>{if(b.db.gear[id]?.cat==='Basic')slots.push(v.id+':'+i);});
      }
      for(const id of [...result[v.id].gear,result[v.id].mod])if(b.db.gear[id]?.func==='AddTraitLayer' && b.db.gear[id].args.includes(100102))count++;
    });
    if(has(330801))count=Math.min(4,count);
    const fleet=b.db.traits[100102].layers.filter(t=>count>=t.n).at(-1);
    if(fleet){
      const [, ,limit,mode]=fleet.params;
      for(const key of subset('仙舟舰队 · 变化的装备栏',slots,limit,k=>{const [id,i]=k.split(':');return roleName(+id)+' · 装备 '+(+i+1);})){
        const [owner,i]=key.split(':').map(Number),unit=team.find(v=>v.id===owner),cfg=result[owner];
        const special=mode===3 || has(240201) && choose(roleName(owner)+' · 舰队特权升级',[0,1],v=>v?'特权':'进阶');
        const cat=special?'Radiant':'Craftable';
        const rec=data.recommendedGear[owner]?.[unit.side]||[];
        const pool=(mode===2 ? rec.map(id=>special?upgrade(id):id):Object.values(b.db.gear).filter(g=>g.cat===cat).map(g=>g.id))
          .filter(id=>{const g=b.db.gear[id];return g?.cat===cat && g.rule!=='DressRuleAllSlotEmpty' && (!g.restrict.length||g.restrict.includes(owner)) && (g.rule!=='DressRuleUnique'||!cfg.gear.includes(id));});
        const picked=choose(roleName(owner)+' · 舰队装备 '+(i+1),pool,gearName);
        if(picked){cfg.gear[i]=picked;cfg.fleetTransformed=[...new Set([...(cfg.fleetTransformed||[]),i])];}
      }
    }
    for(const trait of [100802,101202]){
      if(trait===100802 && settings.scriptGear || trait===101202 && settings.menuTemplate!=null)continue;
      let layers=petEmblems(b.db,p).filter(g=>g.args.includes(trait)).length;
      for(const [i,v] of team.entries()){
        const light=selection.activeLights.find(l=>l.owner===v.id)?.id;
        if(light===120902)continue;
        if(members[i].has(trait))layers+=light===130101?2:1;
        for(const id of [...result[v.id].gear,result[v.id].mod]){
          const g=b.db.gear[id];if(g?.func==='AddTraitLayer' && g.args.includes(trait))layers++;
        }
      }
      const tier=b.db.traits[trait].layers.filter(t=>t.n<=layers && (!has(330801)||t.n<=4)).at(-1);
      const templates=catalogue?.equipTemplates[trait];
      if(!tier || !templates)continue;
      const ids=Object.keys(templates).map(Number);
      const title=trait===100802?'星核猎手 · 本局剧本':'黄金大饭店 · 今日菜单';
      const label=id=>templates[id][0].map(gearName).join('、')+'（配置权重 '+templates[id][1]+'）';
      let template;
      if(b.chooseEquipment)template=choose(title,ids,label);
      else {
        let roll=draw(b)*ids.reduce((sum,id)=>sum+templates[id][1],0);
        template=ids.find(id=>(roll-=templates[id][1])<0)??ids.at(-1);
      }
      if(trait===101202){result.menuTemplate=template;continue;}
      result.scriptTemplate=template;
      result.scriptGear=templates[template][0].map(id=>({
        id,type:b.chooseEquipment?choose(gearName(id)+' · 局内剧本标记',['attack','support'],k=>k==='attack'?'输出 · 装备者':'辅助 · 全队'):'unconfirmed'
      }));
    }
    return result;
  }
  function resolveEquipment(db,team,cfg,path=[],inspect=false){
    const prompts=[],forced=[];let cursor=0;
    const b={db,forcedEquipment(label,name){forced.push(label+" "+name);},chooseEquipment(label,items,describe){
      const options=items.map(id=>({id,name:describe(id)}));
      const selected=items.includes(path[cursor])?path[cursor]:undefined;
      const at=cursor++;prompts.push({label,options,selected:selected??items[0]});
      if(inspect && selected===undefined)throw {branch:true,at,items};
      return selected??items[0];
    }};
    try{return {cfg:battleBuild(b,team,cfg,selections(db,team,cfg)),prompts,forced,lightspeed:b.lightspeedTarget};}
    catch(e){if(e.branch)return {next:e.items,prompts};throw e;}
  }
  function equipmentCases(db,team,cfg){
    const found=[],seen=new Set();
    function visit(path){
      const r=resolveEquipment(db,team,cfg,path,true);
      if(r.next){for(const id of r.next){visit([...path,id]);if(found.length>5)break;}return;}
      const sig=JSON.stringify([r.lightspeed,r.cfg.scriptTemplate,r.cfg.scriptGear,r.cfg.menuTemplate,team.map(v=>[r.cfg[v.id].gear,r.cfg[v.id].star,r.cfg[v.id].fleetTransformed])]);
      if(!seen.has(sig)){seen.add(sig);found.push({path,labels:[...r.forced,...r.prompts.map(p=>p.options.find(v=>v.id===p.selected).name)]});}
    }
    visit([]);return found;
  }
  const idsFor = (db,team,cfg) => team.map(u => {
    const traits=new Set(db.roles.find(r=>r.id===u.id).traits);
    for (const id of [...awardGear(db,u,cfg[u.id],cfg.investments),cfg[u.id].mod]) {
      const gear=db.gear[id];
      if (['OriginEmblem','ClassEmblem'].includes(gear?.func)) for (const v of gear.args) traits.add(v);
    }
    return traits;
  });
  function selections(db,team,cfg) {
    const plan=cfg.investments || defaults(), data=db.scenario.investments;
    const available=plan.strategies.includes(104101)&&!plan.recast?[]:plan.lights;
    const candidate=available.slice(0,2).find(l=>l.id===130101);
    let moons=Number(petEmblems(db,plan).some(g=>g.args.includes(100302)));
    idsFor(db,team,cfg).forEach((traits,i)=>{
      const owner=available.slice(0,2).find(l=>l.owner===team[i].id);
      if(owner?.id===120902)return;
      if(owner?.id===100203){
        traits.clear();for(const t of db.roles.find(r=>r.id===team[i].id).traits)traits.add(t);
      }
      if(traits.has(100302)) moons+=candidate?.owner===team[i].id?2:1;
      for(const id of [...cfg[team[i].id].gear,cfg[team[i].id].mod]) {
        if(db.gear[id]?.func==='AddTraitLayer' && db.gear[id].args.includes(100302)) moons++;
      }
    });
    const tier=db.traits[100302].layers.filter(l=>moons>=l.n && (!plan.strategies.includes(330801)||l.n<=4)).at(-1)?.n || 0;
    const slots=plan.moon && data.moonSlots.includes(tier)?3:2;
    const activeLights=available.slice(0,slots).filter(l=>l.id && l.owner);
    return {plan,slots,tier,activeLights};
  }
  function validate(db,team,cfg) {
    const p=cfg.investments;
    if(!p) return;
    for(const k of ['nonMembers','wins','trailPower','trainSpeedBonus','stock'])if(p[k]!=null && (!Number.isSafeInteger(p[k])||p[k]<0))throw Error("投资历史数值须为非负整数。");
    if(p.affixes && (!Array.isArray(p.affixes)||p.affixes.some(id=>id&&!db.scenario.investments.affixes[id])||new Set(p.affixes.filter(Boolean)).size!==p.affixes.filter(Boolean).length))throw Error("敌人词缀无效或重复。");
    if(p.trainStage!=null && ![0,1,2,3].includes(p.trainStage))throw Error("列车形态无效。");
    if(p.bluePortal && (!db.scenario.investments.portal[p.bluePortal]||p.bluePortal===113))throw Error("蓝海环境无效。");
    if(p.diamonds && Object.values(p.diamonds).some(v=>!Number.isSafeInteger(v)||v<0))throw Error("钻石累计层数无效。");
    if(p.blueStars && (!Array.isArray(p.blueStars)||p.blueStars.some(id=>!team.some(u=>u.id===id))))throw Error("闪耀蓝星队员无效。");
    if(p.petGear && (!Array.isArray(p.petGear)||p.petGear.length>3||p.petGear.some(id=>id && db.gear[id]?.cat!=='Emblem')||
      new Set(p.petGear.filter(Boolean)).size!==p.petGear.filter(Boolean).length))throw Error("佩佩须选择至多三件不同的星徽。");
    if(p.ahaLoans && (!Array.isArray(p.ahaLoans)||p.ahaLoans.length>4||p.ahaLoans.some(v=>v && (v.id&&!['Basic','Craftable','Radiant'].includes(db.gear[v.id]?.cat)||v.owner&&!team.some(u=>u.id===v.owner)))))throw Error("阿哈装备或领用角色无效。");
    for(const key of ['ahaPower','ahaAmp','ahaJoy'])if(p[key]!=null && (!Number.isFinite(p[key])||p[key]<0))throw Error("阿哈实测面板无效。");
    const d=db.scenario.investments;
    const known=(item,group)=>Number.isSafeInteger(item) && (item===0 || Object.hasOwn(group,item));
    if(!known(p.portal,d.portal) || !Array.isArray(p.strategies) || !p.strategies.every(id=>known(id,d.strategy)) ||
      new Set(p.strategies.filter(Boolean)).size!==p.strategies.filter(Boolean).length) throw Error("投资环境或策略选择无效，策略须分别选择。");
    if(p.strategyQuality!=null && (!Array.isArray(p.strategyQuality)||p.strategyQuality.length>p.strategies.length ||
      p.strategyQuality.some(q=>q!=null && !['','Silver','Gold','Prismatic'].includes(q))))throw Error("策略品质占位无效。");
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
      if([115,116].includes(id))return '按佩佩当前身上的星徽增加羁绊人数，掉进背包的星徽不计。';
      if(id>=2101 && id<=2119)return '可指定邀请星徽的持有人，占用其一个空装备栏；羁绊计数、成员效果及门槛随之更新。';
      if(id===113)return '选择蓝海实际抽中的环境，沿用该环境的战斗规则。开局金币计入实际持有金币。';
      if(id===146)return '按实际顺序选择已支持的木桩词缀，再指定本局失效的一项。';
      if(id===144||id===145)return '战斗面板已接入。';
      if(id===136||id===137)return '按所选受益角色和填写的已获得属性结算。';
      if(id===122||id===147)return '已增加可选策略槽，请填入实际取得的策略。';
      return '按备战结果配置角色、库存和策略。此条目不自动发放奖励。';
    }
    const partial=(group==='strategy'?{
      250101:'按上阵角色及当前模型已召出的忆灵计数。',250801:'已计临时生命上限及伤害增幅，木桩没有倒地行动值惩罚。',
      260601:'按难度表调整木桩，并禁用词缀栏中最右侧的词缀。',
      240901:'已结算羁绊阿哈六段弹射、全体收尾、笑点与伤害增幅，并在欢愉技窗口转移对应属性。随机模板可填入实际装备后的面板；部分阿哈装备独立事件待校准。',
      240201:'在已标记为舰队变化的槽位按种子判定特权升级；基础变化请按备战实际结果配置。',
      340401:'将实际取得的阿哈装备分配到角色空栏，按角色版属性与装备事件结算。阿哈留用部分按入场面板填写。',
      351101:'首个目标取入场速度最高者，每 20 AV 从尚未获得效果的其他角色中按种子选择。覆盖全队后的重复分配待校准。',
      240701:'计入非角色成员数与已接入的召唤力分支；其他角色专属召唤赋能的倍率仍待逐角色核对。',
      253301:'无限生命木桩不进入斩杀线。',350401:'无限生命木桩无击杀回能。',350402:'无限生命木桩无击杀回能。',350403:'无限生命木桩无击杀回能。',
      151301:'模拟实际发生的战斗；免战牌跳过的节点没有战斗曲线。',
      351701:'已计幸运率，木桩不结算实际掉血。',251301:'不同装备按已穿戴装备编号计数。',
      350101:'满幸运率按入场面板判定，忆灵继承待校准。',
    }:{
      100410:'已计治疗与护盾强度，木桩常规攻击仅提供受击回能，分摊伤害待校准。',
      100900:'可在入场条件切换「观察战斗倒计时」以延长终点；固定 AV 比较仍在指定 AV 截止。',
      120901:'按回合扣盾与生命并触发失血事件；致命风伤后的复活与行动惩罚待校准。',
      130501:'按模拟中实际失血判定；木桩常规攻击只结算受击回能。',
      100800:'已计持有人行动后的拉条，双人档 KO 值联动待校准。',
      100304:'监听已建模的忆灵创建与召唤事件，未建模忆灵的独立行为待校准。',
      100206:'已接入模型能识别的指定友方与全体前台技能，特殊技能的副目标仍待逐项核对。',
      100307:'负面状态触发解构，角色及中立羁绊伤害可触发真实附伤。转换伤害的嵌套与少数特殊事件仍待校准。',
      110102:'闭关中请将角色移至备战席。上阵表示已回归，常规星级角色按至少三星参战。',
      110002:'请将变身后获得的新角色上阵，并沿用原星级及光环持有人位置。',
      110302:'普通能量恢复被阻止，特殊计量条与直接激活终结技独立判定。',
      100600:'已计伤害增幅，永生木桩不触发斩杀。',100110:'已计双人口与角色常规出伤倍率，特殊真实伤害待校准。',
      100402:'按每跨一个门槛翻倍计算，外部阈值脚本待核对。',
    })[id];
    if(partial)return partial;
    if((group==='strategy'?strategies:lights).has(id))return '单场效果已接入。';
    return '备战或战后收益。按实际获得的角色、装备、策略与星级配置本场。';
  }
  function prepare(b,selection) {
    const data=b.db.scenario.investments, p=selection.plan;
    b.invest={...p,portal:portalOf(p)}; b.strategies=new Map(p.strategies.filter(Boolean).map(id=>[id,data.strategy[id].params]));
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
    b.blueStars=new Set([...b.lights.keys(),...(p.blueStars||[])].filter(id=>b.u.some(u=>u.id===id)));
    b.brawlers=new Set();
    if(b.strategies.has(351401))for(const side of ['Front','Back'])
      for(const u of sample(b,b.u.filter(u=>u.side===side),2))b.brawlers.add(u.id);
    b.fastRecipients=new Set();
    const original=(p.affixes||[]).filter(Boolean);
    const disabled=new Set();
    if(b.invest.portal===146)disabled.add(p.disabledAffix||original[0]);
    if(b.strategies.has(260601))disabled.add(original.at(-1));
    const eater=original.indexOf(4041);
    b.eaten=eater>=0&&!disabled.has(4041)?original.slice(0,eater).filter(id=>!disabled.has(id)).length:0;
    if(b.eaten)for(const id of original.slice(0,eater))disabled.add(id);
    b.affixes=new Map(original.filter(id=>!disabled.has(id)).map(id=>[id,data.affixes[id].params]));
    b.trackLeader||=b.affixes.has(3007);
    const chapter=Number(b.o.chapterNode[0]), boss=b.o.enemyType==='boss' && !p.encounter;
    let hpRatio=1,speedRatio=1;
    for(const [id,v] of b.affixes){
      if(id>=1001&&id<=1009 && ([1001,1006].includes(id)?boss:id===1002?!boss:chapter===(id<=1005?id-1002:id-1006))){
        speedRatio+=v[0];hpRatio+=v[1];
      }
      if(id===4041 && boss){speedRatio+=v[1]*b.eaten;hpRatio+=v[0]*b.eaten;}
    }
    b.o.hp*=hpRatio;b.o.enemySpeed*=speedRatio;
    b.trainPower=p.trailPower??0;
    const difficulty=b.fieldSetup?b.fieldSetup.diff:p.autoDifficulty?b.db.scenario.divisions[b.o.division].difficulty:b.invest.difficulty, a=b.strategies;
    const field=b.fieldSetup, rules=field?.investmentDifficulty;
    const stageEligible=field?['EliteBranch','Boss'].includes(field.node[0]):b.o.enemyType==='boss';
    const direct=-(a.get(151001)?.[0]||0)-(stageEligible?a.get(151101)?.[0]||0:0)
      -(a.get(260601)?.[1]||0)+(a.has(302401)?p.wins||0:0);
    let quality=0,lightsAdded=0;
    const parts=[];
    if(rules){
      const level=rules.levels[b.o.division];
      if(b.invest.portal!==112)for(const [i,id] of p.strategies.entries()){
        const grade=id?data.strategy[id].quality:p.strategyQuality?.[i];
        if(!grade)continue;
        const inc=rules.quality[level+'/'+grade]||0;
        parts.push(['策略 '+(i+1)+' · 品质 '+grade+(id?' #'+id:''),inc]);
        quality+=inc;
        if(id===303601)break; // 远见 exempts subsequent strategy nodes.
      }
      if(b.invest.portal===112)parts.push(['环境 #112 · 策略品质豁免',0]);
      if(!p.exemptLightDifficulty)for(const l of selection.activeLights){
        const inc=rules.lights[l.id]||0;
        parts.push(['光环 '+data.light[l.id].name+' #'+l.id,inc]);lightsAdded+=inc;
      }else parts.push(['光环难度豁免',0]);
      for(const [id,v] of [[151001,-(a.get(151001)?.[0]||0)],[151101,stageEligible?-(a.get(151101)?.[0]||0):0],[260601,-(a.get(260601)?.[1]||0)],[302401,p.wins||0]])
        if(a.has(id))parts.push(['策略效果 #'+id,v]);
    }
    b.difficultyDelta=direct+quality+lightsAdded;
    const adjusted=field?.edit.difficulty??Math.min(300,Math.max(0,difficulty+b.difficultyDelta));
    if(field)b.difficultyReport={base:difficulty,quality,lights:lightsAdded,direct,adjusted,manual:field.edit.difficulty!=null,stageGroup:field.stageGroup,parts,disabled:[...disabled].filter(Boolean)};
    b.invest.difficulty=adjusted;
    if(adjusted!==Math.min(300,difficulty)){
      const table=data.difficultyTable[b.o.chapterNode.split('-')[0]], from=table[Math.min(300,difficulty)], to=table[adjusted];
      b.o.enemySpeed*=to[0]/from[0];b.o.hp*=to[1]/from[1];b.o.tough*=to[2]/from[2];b.shield=b.o.tough;
      b.o.reduce=1-(1-b.o.reduce)*(1-to[3])/(1-from[3]);
    }
    for(const [kind,ids] of [['portal',[p.portal]],['strategy',p.strategies],['light',selection.activeLights.map(l=>l.id)]]){
      for(const id of ids.filter(Boolean)){
        const status=coverage(kind,id);
        if(!['战斗面板已接入。','单场效果已接入。'].includes(status))
          b.warn.add(data[kind][id].name+' · '+status);
      }
    }
  }
  function teamStats(b,s) {
    if(b.affixes.has(4011))luck(s,-b.affixes.get(4011)[0]);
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
      case 250101: power(s,a[3]+(b.u.length+b.u.filter(u=>u.r.path==='Memory' && (u.petHere||b.petDist.has(u.id))).length>a[1]?a[2]:0));break;
      case 251401:luck(s,a[3]);break;
      case 331801:reduce(s,a[3]*b.u.reduce((n,u)=>n+u.cfg.gear.filter(g=>g===35030507).length,0));break;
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
    if((u.lc.finished||0)<(u.healPenaltyEnd||0)){
      const loss=b.affixes.get(4005)[0];inc(s,'ExtraShieldAddedRatio',-loss);inc(s,'ExtraHealAddedRatio',-loss);
    }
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
      case 231001:{const n=u.cfg.gear.filter(x=>x===35030203).length;luck(s,n*a[1]);luckDmg(s,n*a[2]);speed(s,n*a[3]);break;}
      case 330701:luck(s,u.cfg.gear.filter(x=>x===a[0]).length*a[2]);break;
      case 251601:amp(s,(p.diamonds?.[u.id]||0)*a[1]);break;
      case 350301:if(b.lightspeedTarget===u.id)power(s,a[0]);break;
      case 351401:if(b.brawlers.has(u.id))inc(s,'Extra'+u.side+'PowerAddedRatio1',a[u.side==='Front'?1:2]);break;
      case 351101:if(b.fastRecipients.has(u.id)){speed(s,a[1]);luck(s,a[2]);}break;
    }
    const light=b.lights.get(u.id), a=light?.params;
    for(const [owner,l] of b.lights){
      const src=b.u.find(v=>v.id===owner),v=l.params;
      if(l.id===100005){
        const common=[...src.traits].filter(t=>u.traits.has(t));
        if(common.length)luck(s,v[0]+(common.some(t=>b.counts[t]>=v[1])?v[2]:0));
      }
      if(l.id===100412 && u===b.u.find(v=>v.side===u.side))power(s,v[0]*src.r.cost*3**(src.cfg.star-1));
      if(l.id===110901 && b.blueStars.has(u.id)){
        const n=1+(owner===u.id?b.blueStars.size:0);power(s,n*v[0]);speed(s,n*v[1]);
      }
    }
    for(const buff of u.confidence?.values()||[])if((u.lc.finished||0)<buff.end){inc(s,'ExtraFrontPowerAddedRatio1',buff.power);reduce(s,buff.reduce);}
    if(u.advanceAmp)amp(s,u.advanceAmp);
    if(u.ticketAmp){inc(s,'ExtraNormalDamageAddedRatio1',u.ticketAmp);inc(s,'ExtraSkillDamageAddedRatio1',u.ticketAmp);}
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
      case 100208:case 100209:case 110202:{
        const n=b.u.reduce((n,v)=>n+v.cfg.gear.filter(id=>id===a[1]).length,0);
        inc(s,({100208:'ExtraFrontPowerAddedRatio1',100209:'ExtraBackPowerAddedRatio1',110202:'ExtraSpeedAddedRatio1'})[light.id],n*a[2]);break;
      }
      case 100304:power(s,a[0]+(u.lightSummons||0)*a[1]);break;
      case 100306:{const n=Math.min(a[2],u.lightBasics||0);speed(s,n*a[1]);amp(s,n*a[1]);break;}
      case 110302:power(s,a[0]);amp(s,a[1]);break;
      case 120901:speed(s,a[0]);break;
      case 130501:amp(s,(u.lightRevives||0)*a[1]);break;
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
    if(b.nextFast!=null)next=Math.min(next,b.nextFast);
    if(b.nextTrain!=null)next=Math.min(next,b.nextTrain);
    return next;
  }
  return {defaults,validate,selections,prepare,teamStats,unitStats,nextTick,coverage,strategies,lights,randomStats,
    portalOf,invitation,awardGear,petEmblems,specialTraits,draw,sample,battleBuild,resolveEquipment,equipmentCases};
})();
if(typeof module!=="undefined")module.exports=Investments;
