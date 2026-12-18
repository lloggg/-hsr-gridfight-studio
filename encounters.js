/* Season 2 encounter selection, client stat chains and independent enemy clocks. */
const Encounters=(()=>{
  const TurnOrder=typeof BattleTurnOrder!=="undefined"?BattleTurnOrder:require("./turn_order");
  const FX=typeof EnemyEffects!=="undefined"?EnemyEffects:require("./enemy_effects");
  const Pam=typeof EnemyPam!=="undefined"?EnemyPam:require("./enemy_pam");
  const Belobog=typeof EnemyBelobog!=="undefined"?EnemyBelobog:require("./enemy_belobog");
  const L=typeof EnemyListeners!=="undefined"?EnemyListeners:require("./enemy_listeners");
  const listenerTools={bind,readState,setDistance,performSkill,property,applyModifier,heal,summon};
  const data=db=>db.encounters || (typeof require==='function'?require('./encounters.json'):null);
  const eliteOrBoss=m=>['Elite','LittleBoss','BigBoss'].includes(m.rank);
  const types={Monster:'固定战斗',CampMonster:'普通战斗',EliteBranch:'遭遇',Boss:'首领',Supply:'补给'};
  // The 4.7 tables contain three parallel group series for each route length.
  // The row values are client data. Matching battles by ordinal is a selectable hypothesis.
  function stageGroups(route,key){
    const sequence=Object.keys(route).filter(k=>['CampMonster','EliteBranch','Boss'].includes(route[k][0]))
      .sort((a,b)=>a.localeCompare(b,'en',{numeric:true}));
    const pos=sequence.indexOf(key);
    const starts=sequence.length===15?[1801,1856,1871]:sequence.length===9?[1905,1914,1923]:[];
    return pos<0?[]:starts.map(n=>n+pos);
  }
  const rows=(db,o)=>{
    const d=data(db), key=o.chapterNode||'3-7', chapter=Number(key.split('-')[0]), setup=o.encounter||{};
    const route=setup.route||1800,node=d.routes[route]?.[key];
    if(!node)throw Error('该路线没有所选节点。');
    const camp=setup.planes?.[chapter]||2;
    if(!d.camps[camp])throw Error('无效的位面系列。');
    const edit=setup.nodes?.[route+'/'+key+'/'+camp]||{}, ids=d.camps[camp].ids;
    const candidates=stageGroups(d.routes[route],key);
    const level=d.investmentDifficulty.levels[o.division||20920],conditions=d.conditions;
    const fury=edit.furyCandidate && level>=conditions.furyLevel?conditions.furyCandidate:null;
    const order=Object.keys(d.routes[route]).sort((a,b)=>a.localeCompare(b,'en',{numeric:true}));
    const strategyCount=order.slice(0,order.indexOf(key)+1).filter(k=>conditions.strategyNodes.includes(d.routes[route][k][4])).length;
    const stageGroup=edit.stageGroup??candidates[0]??0;
    if(stageGroup!==0 && !candidates.includes(stageGroup))throw Error('关卡倍率组与路线不匹配。');
    const boss=setup.bosses?.[chapter], tier=i=>d.monsters[i].tier;
    const preferred=node[0]==='Boss'?(ids.includes(boss)?boss:ids.find(i=>tier(i)===(chapter===3?6:5))||ids.find(i=>tier(i)>=4)):
      node[0]==='EliteBranch'?ids.find(i=>tier(i)===3):ids.find(i=>tier(i)===2)||ids[0];
    const slots=node[0]==='Supply'?[]:edit.slots||[{id:preferred||ids[0],star:1}];
    if(!Array.isArray(slots)||slots.length>5||!slots.length&&node[0]!=='Supply')throw Error('战场需要 1 至 5 名敌人。');
    for(const s of slots){
      if(!ids.includes(s.id))throw Error('本关的敌人必须属于同一位面系列。');
      if(!Number.isInteger(s.star)||s.star<1||s.star>4)throw Error('敌方星级应为 1 至 4。');
      if(s.difficulty!=null && (!Number.isInteger(s.difficulty)||s.difficulty<0||s.difficulty>300))throw Error('单个敌人的难度应为 0 至 300。');
      if(s.firstHP!=null && (!Number.isFinite(s.firstHP)||s.firstHP<1||s.firstHP>1e15))throw Error('实测首管生命应介于 1 与 10¹⁵ 之间。');
      if(s.rotation!=null && (!Array.isArray(s.rotation)||s.rotation.length>40||s.rotation.some(id=>!d.monsters[s.id].skills.some(v=>v.id===id))))throw Error('敌人行动顺序包含无效技能。');
    }
    const quality=edit.quality??1;
    if(edit.reviveAV!=null && (!Number.isFinite(edit.reviveAV)||edit.reviveAV<0))throw Error('实测基础罚时应为非负行动值。');
    if(!Number.isInteger(quality)||quality<1||quality>4)throw Error('遭遇分支品质无效。');
    const base=db.scenario.divisions[o.division||20920].difficulty||0;
    const branch=node[0]==='EliteBranch'?d.quality[d.divisionRule[o.division||20920]+'/'+quality]||0:0;
    const diff=edit.difficulty??Math.min(300,base+branch);
    if(!Number.isInteger(diff)||diff<0||diff>300)throw Error('敌方难度应为 0 至 300。');
    const rule=d.nodeRules[node[4]],period=rule?.finite?10000/rule.speed:0;
    const baseReviveAV=period*(rule?.revive||0);
    const divisionReviveAV=rule?.finite && d.divisionPenalty.divisions.includes(Number(o.division||20920))?d.divisionPenalty.addedAV:0;
    return {key,chapter,route,node,camp,ids,slots,edit,quality,base,branch,diff,rule,candidates,stageGroup,investmentDifficulty:d.investmentDifficulty,
      fury,canFury:level>=conditions.furyLevel,affixCount:conditions.affixSlots[o.division||20920],strategyCount,
      baseReviveAV,divisionReviveAV,reviveAV:baseReviveAV+divisionReviveAV,clockAV:period?period*rule.turns/10:null,
      reward:edit.reward??(node[0]==='Monster' && [902,903,904].includes(node[3][0]))};
  };
  function stats(db,field,s,difficulty=s.difficulty??field.diff,trace=null){
    const d=data(db),m=d.monsters[s.id],level=field.node[2],hard=d.hard[m.hard+'/'+level],group=d.groups[m.stars[s.star-1]],diff=d.difficulty[field.chapter][difficulty];
    if(!hard||!diff)throw Error('缺少怪物等级表 '+s.id);
    const stage=d.groups[field.stageGroup];
    const [atk,def,hp,speed,stance]=m.base.map((n,i)=>{
      const local=Math.max(0,n*m.modify[i]+m.flat[i])*hard[i],star=group?.[i]??1,wave=stage?.[i]??1;
      const value=local*star*diff[i]*wave;
      if(trace)trace.push({base:n,instance:m.modify[i],level:hard[i],flat:m.flat[i],local,star,difficulty:diff[i],wave,value});
      return value;
    });
    return {atk,def,hp,speed,tough:stance/3,level,reduce:diff[5],effectRes:Math.min(1,m.effectRes+hard[5]),ehr:(m.ehr||0)+(hard[6]||0),group:!!group};
  }
  // Keep the legacy character engine's current-target view bound to one actual enemy.
  const targetKeys=['dot','debuff','implants','baseWeak','weak','shield','red','broken','foeDist','enemyTurns','statusOwners','swanArc','fireKiss','fragile','extraBar','weltDelayCount','imprisonSlow','deconstruction','ensnare','swanSnap','burden','burdenHits','dotVersion','statusVersion','frozenByMaze'];
  function bind(b,e){
    if(!e || e===b.target)return;
    if(b.target)for(const k of targetKeys)b.target.state[k]=b[k];
    b.target=e;for(const k of targetKeys)b[k]=e.state[k];
    Object.assign(b.o,{level:e.level,hp:e.maxHP,tough:e.tough,enemySpeed:e.speed,effectRes:e.effectRes,reduce:e.reduce,
      enemyType:eliteOrBoss(e.m)?'boss':'normal',weak:e.m.weak.join(',')});
  }
  function init(b,field){
    b.turnOrder??=new TurnOrder();
    b.fieldSetup=field;b.penalty=0;b.skips=[];b.avLimit=b.o.av;b.enemies=[];
    if(b.record){b.enemySources={};b.enemyHistory=[];b.enemyOps=[];}
    for(const slot of field.slots)createEnemy(b,field,slot);
    if(field.node[0]==='CampMonster')for(const [affix,id] of [[4013,4032028],[4035,403202801]]){
      if(b.affixes.has(affix) && b.enemies.length<5)createEnemy(b,field,{id,star:1});
    }
    for(const e of b.enemies.slice())openEnemy(b,e);
    Belobog.enter?.(b,{summon,setDistance,readState});
    bind(b,b.enemies[0]);
    if(field.fury){
      const pick=typeof Investments!=='undefined'?Investments:require('./investments');
      for(const e of pick.sample(b,b.enemies,field.fury[1])){
        setDistance(b,e,0,'狂化候选 · 首波');
        b.row(null,'狂化候选 · 首波行动提前至零',0,'affix','关卡效果 35509002',e.name);
      }
    }
    const clock=field.edit.clock??field.clockAV;
    if(clock!=null){
      if(!Number.isFinite(clock)||clock<=0)throw Error('关卡倒计时应大于零。');
      const a=b.affixes.get(3004),c=b.affixes.get(3005);
      const delta=(field.node[0]==='Boss'?-(a?.[1]||0)+(c?.[0]||0):field.node[0]==='EliteBranch'?a?.[0]||0:-(c?.[1]||0));
      b.fieldClock=Math.max(0,clock+delta);
      b.o.av=Math.min(b.avLimit,b.fieldClock);
    }
  }
  function createEnemy(b,field,slot,summoner=null){
      const i=b.enemies.length;
      const d=data(b.db),m=d.monsters[slot.id];
      const difficulty=slot.difficulty??field.edit.difficulty??Math.max(0,Math.min(300,field.diff+(b.difficultyDelta||0)));
      const trace=b.record?[]:null,p=stats(b.db,field,slot,difficulty,trace);
      const e={...p,slot:i+1,id:slot.id,m,star:slot.star,difficulty,baseDifficulty:slot.difficulty??field.diff,rotation:slot.rotation||[],name:m.name+' #'+(i+1),count:0,turnStarts:0,vars:{...m.variables},mods:new Map(),phase:1,summoner};
      const boss=['LittleBoss','BigBoss'].includes(m.rank);
      let hp=1,speed=1;
      const additions=[];
      function add(id,h,v,count=1){
        hp+=h*count;speed+=v*count;
        if(b.record)additions.push({id,h,v,count});
      }
      const boost=(name,value)=>e.mods.set(name,{name,props:{AllDamageTypeAddedRatio:value},layers:1});
      if(b.levels?.[100902])boost('小小巨人',-b.levels[100902].params[2]);
      for(const [id,v] of b.affixes){
        // #1006 binds 35301001, despite its text describing the opposite rank filter.
        if(id>=1001&&id<=1009 && ([1001,1006].includes(id)?boss:id===1002?!boss:field.chapter===(id<=1005?id-1002:id-1006)))add(id,v[1],v[0]);
        if(id===4041&&field.node[0]==='Boss'&&b.eaten){
          add(id,v[0],v[1],b.eaten);boost('吸星魔王',v[2]*b.eaten);
        }
      }
      const frenzy=b.affixes.get(4036);
      if(field.fury){add(35509002,field.fury[3],field.fury[0]);boost('狂化候选',field.fury[2]);}
      if(frenzy && (field.edit.frenzy||field.fury)){add(4036,frenzy[0],frenzy[1]);boost('恶意狂化',frenzy[2]);}
      const firstRatio=m.phases?.[0]||1;
      Object.assign(e,{rawHP:p.hp,rawSpeed:p.speed,hpFactor:hp,speedFactor:speed,fixedHP:slot.firstHP,stancesLeft:m.stanceCount||1});
      e.baseHP=slot.firstHP!=null?slot.firstHP/firstRatio:p.hp*hp;
      e.hp=e.maxHP=e.baseHP*firstRatio;e.speed*=speed;
      if(b.affixes.has(4017))e.hp*=1-b.affixes.get(4017)[0];
      if(b.record)b.enemySources[e.slot]={id:slot.id,star:slot.star,level:p.level,difficulty,slotDifficulty:slot.difficulty,
        chapter:field.chapter,key:field.key,stageGroup:field.stageGroup,base:field.base,branch:field.branch,
        division:b.o.division,report:b.difficultyReport,summoner,trace,additions,firstHP:slot.firstHP,
        entryHP:e.hp,entryLoss:b.affixes.get(4017)?.[0]||0,hpFactor:hp,speedFactor:speed};
      e.state={dot:new Map(),debuff:new Map(summoner?[]:b.debuff),statusOwners:new Map(summoner?[]:b.statusOwners),implants:new Map(summoner?[]:b.implants),
        baseWeak:new Set(m.weak),weak:new Set([...m.weak,...(summoner?[]:b.implants.keys())]),shield:p.tough,broken:false,red:0,
        foeDist:10000*m.delay,enemyTurns:0,swanArc:b.swanArc,fireKiss:0,fragile:b.fragile||0,weltDelayCount:0,dotVersion:0,statusVersion:0};
      b.enemies.push(e);

      return e;
  }
  function summon(b,e,id,delay,label){
    if(!data(b.db).monsters[id])return false;
    if(b.enemies.filter(x=>x.hp>0).length>=5)return true;
    const add=createEnemy(b,b.fieldSetup,{id,star:e.star,difficulty:e.difficulty},e.slot);
    if(delay!=null)setDistance(b,add,10000*delay,'召唤入场');
    b.row(null,'召唤 '+add.name,0,'summon',label,e.name);openEnemy(b,add);
    Belobog.spawn?.(b,add,{readState});return true;
  }
  function openEnemy(b,e){
    const script=e.m.opening,unknown=new Set();
    runSteps(b,e,script.steps,null,()=>unknown.add('被动入场攻击'),(i,g)=>{
      const [op,key,v]=script.effects[i];
      if(op==='set')e.vars[key]=v;
      else if(op==='count')assignCount(b,e,key,v,unknown);
      else if(op==='summon'){if(!summon(b,e,key,v,'入场被动'))unknown.add('召唤实例');}
      else if(op==='distance'&&key==='Caster')setDistance(b,e,v,'入场行动距离');
      else if(op==='resetDistance'||op==='addDistance')FX.distance(b,groupMembers(b,e,key,g)||[],op,v,{setDistance});
      else if(op==='modifier'||op==='remove'){
        const targets=groupMembers(b,e,key,g);
        if(targets)for(const x of targets)applyModifier(x,e,op,v,b);
        else unknown.add('被动入场目标 '+key);
      }else unknown.add('被动入场 '+op);
    },unknown);
    L.open?.(b,e,unknown,listenerTools);
    if(e.m.template===4032020||e.m.template===4032021||prowler(e))prowlerOpen(b,e,unknown);
    Belobog.resolved?.(e,null,unknown);
    Pam.resolved?.(e,unknown);
    if(unknown.size)b.row(null,'入场被动待核 · '+[...unknown].join('、'),0,'openingPending',e.m.source,e.name);
    // PassiveSkill02 creates neutral event 20033. GridFightBoss copies the summoner's speed once.
    if(e.id===5014021 && e.mods.has('Monster_W5_Pam_00_PhaseController')){
      const p=e.m.skills.find(s=>s.key==='PassiveSkill01').params;
      e.assist={dist:10000*p[1],speed:liveSpeed(e,0)*p[4]};
    }
  }
  function pamAssist(b,e){
    Pam.assist(b,e,{summon,setDistance,bind,liveSpeed,mitigation,property,taken});
  }
  function readState(b,e,k){return e===b.target?b[k]:e.state[k];}
  function groupMembers(b,e,key,g){
    return g&&['ParamEntity','ParamEntityList'].includes(key)?g:members(b,e,key);
  }
  function liveSpeed(e,slow){
    return Math.max(0,(e.rawSpeed+property(e,'BaseSpeed'))*(e.speedFactor+property(e,'SpeedAddedRatio')-slow)+property(e,'SpeedDelta'));
  }
  function op(b,unit,key,rule,expression,result){
    if(b?.enemyOps)b.enemyOps.push([unit,key,rule,expression,result]);
  }
  function setDistance(b,e,value,source){
    if(e&&b.record)op(b,e.name,'行动距离',source,readState(b,e,'foeDist')+' → '+value,value);
    if(!e || e===b.target)b.foeDist=value;else e.state.foeDist=value;
    b.turnOrder.distance(e||'dummy',value,source);
  }
  function clock(b,e){
    let slow=0;
    // Light-cone modifiers and Welt read current-target state.
    const before=b.target;bind(b,e);slow=b.enemySlow();bind(b,before);
    return liveSpeed(e,slow);
  }
  function clocks(b){
    const list=[];
    for(const e of b.enemies.filter(e=>e.hp>0)){
      const speed=b.t<b.foeLockedUntil?0:clock(b,e);
      list.push({e,speed,wait:speed?readState(b,e,'foeDist')/speed:Infinity});
      if(e.assist?.speed>0)list.push(Pam.clock(e));
    }
    return list;
  }
  function advance(b,list,dt){
    for(const {e,speed,assist} of list){
      if(assist){Pam.advance(e,dt);continue;}
      const remaining=Math.max(0,readState(b,e,'foeDist')-dt*speed);
      if(b.record&&dt)op(b,e.name,'行动距离','经过有效 AV，罚时不行走','max(0, '+readState(b,e,'foeDist')+' − '+dt+' × '+speed+')',remaining);
      if(b.target===e)b.foeDist=remaining;else e.state.foeDist=remaining;
    }
  }
  const focus=b=>bind(b,b.enemies?.find(e=>e.hp>0));
  const done=b=>b.enemies && b.enemies.every(e=>e.hp<=0 && !e.pendingPhase);
  const remainingHP=e=>e.hp+e.baseHP*e.m.phases.slice(e.phase).reduce((a,v)=>a+v,0);
  // Freeze numeric inputs here. A turn may have several actions at the same AV.
  function panel(b,e){
    const prior=b.target;bind(b,e);
    const slow=b.enemySlow?.()||0,locked=b.t<b.foeLockedUntil;
    const props={},sources=[];
    for(const [name,m] of e.mods)for(const key of Object.keys(m.props||{})){
      const value=modifierValue(m,key);
      if(!value)continue;
      props[key]=(props[key]||0)+value;
      sources.push([key,name,m.props[key],m.layerProps?.includes(key)?m.layers:1,value]);
    }
    const speed=liveSpeed(e,slow);
    const data={slot:e.slot,id:e.id,name:e.name,hp:e.hp,maxHP:e.maxHP,baseHP:e.baseHP,phase:e.phase,
      remainingHP:remainingHP(e),shield:b.shield,stancesLeft:e.stancesLeft,broken:b.broken,dist:b.foeDist,speed:e.speed,liveSpeed:speed,slow,locked,
      atk:e.atk*(1+(props.AttackAddedRatio||0)),def:e.def*(1+(props.DefenceAddedRatio||0)),
      effectRes:Math.min(1,Math.max(0,e.effectRes+(props.StatusResistanceBase||0))),ehr:e.ehr+(props.StatusProbabilityBase||0),
      turns:e.count,foeTurns:e.turnStarts,damageTaken:e.damageTaken||0,difficulty:e.difficulty,
      weak:[...b.weak],protected:[...e.mods.values()].flatMap(m=>m.protected||[]),mitigation:mitigation(e,b.broken),
      props,sources,teamShield:b.teamShield?.hp||0,mods:modSummary(e),vars:{...e.vars},assist:e.assist&&{...e.assist}};
    bind(b,prior);return data;
  }
  function remember(b,title){
    if(!b.enemyHistory)return;
    const index=b.enemyHistory.length;
    b.enemyHistory.push({av:b.elapsed?.()??b.t,time:b.t,title,log:b.logs.length,units:b.enemies.map(e=>panel(b,e)),ops:b.enemyOps.splice(0)});
    return index;
  }
  function observe(b){
    const result={};
    for(const u of b.u){
      const view={...u.panel,'当前生命':(u.hpFraction??1)*(u.panel.hp||0),'护盾':u.shield,'资源':u.energy,'行动距离':u.dist,'累计伤害':u.damage};
      result[u.name]={...Object.fromEntries(Object.entries(view).filter(([,v])=>Number.isFinite(v))),
        '行动次数':u.turns,'受击次数':u.hitsTaken,'冻结剩余回合':u.frozenTurns||0,'灼烧层数':u.burns?.length||0,
        '效果':modSummary(u),'有效速度':b.canAct(u)?b.actionSpeed(u):0};
    }
    for(const e of b.enemies)result[e.name]={'生命':e.hp,'生命上限':e.maxHP,'韧性':readState(b,e,'shield'),'行动距离':readState(b,e,'foeDist'),'自然回合次数':e.turnStarts,'回合内行动次数':e.count,'阶段':e.phase,'攻击':e.atk*(1+property(e,'AttackAddedRatio')),'防御':e.def*(1+property(e,'DefenceAddedRatio')),'有效速度':clock(b,e),'增伤':property(e,'AllDamageTypeAddedRatio'),'易伤':property(e,'AllDamageTypeTakenRatio'),'效果':modSummary(e),
      '状态':[...readState(b,e,'debuff'),...Array.from(readState(b,e,'dot'),([k,v])=>[k,v.life])].map(([k,v])=>k+'×'+v).join('、')};
    result['敌方全队']={'共有护盾':b.teamShield?.hp||0};
    result['全队']={'战技点':b.sp,'累计伤害':b.teamDmg};return result;
  }
  function audit(b,title,actor,fn){
    if(!b.enemies){
      const start=b.logs.length,result=fn();
      if(b.record && b.logs.length>start)b.logs[start].actionEnd=b.logs.length-1;
      return result;
    }
    b.actionName=title;
    if(!b.record){const ret=fn();flushPhases(b);b.panels();return ret;}
    const auditStart=b.logs.length;
    const a=observe(b);const ret=fn();flushPhases(b);b.panels();const c=observe(b),changes=[];
    for(const [unit,stats] of Object.entries(c))for(const [k,v] of Object.entries(stats)){
      const old=a[unit]?.[k]??0;
      if(typeof v==='number'&&Math.abs(v-old)<1e-7 || old===v)continue;
      changes.push([unit,k,old,v]);
    }
    b.row(null,title,0,'state','行动后',actor);
    Object.assign(b.logs.at(-1),{changes,auditStart,enemyFrame:remember(b,actor+' · '+title+'后')});
    return ret;
  }
  function grantTeamShield(b,e,spec){
    const rate=spec.threshold!=null && e.phase>=spec.threshold?spec.late:spec.early;
    if(rate==null || Object.values(spec.loss).some(v=>v==null)){
      b.row(null,'待核分支 · 共盾倍率',0,'pending',spec.name,e.name);return;
    }
    const count=b.enemies.filter(x=>x.hp>0).length;
    const hp=e.maxHP*rate*count,before=b.teamShield?.hp||0;
    b.teamShield={...spec,owner:e,hp};
    b.row(null,'建立全队共有护盾',0,'shield',spec.name,e.name);
    if(b.record){
      op(b,'敌方全队','共有护盾','施放者本阶段上限 × 系数 × 存活数',e.maxHP+' × '+rate+' × '+count,hp);
      Object.assign(b.logs.at(-1),{changes:[['敌方全队','共有护盾',before,hp]],formula:{result:hp,factors:[['施放者本阶段生命上限',e.maxHP],['每名存活敌人系数',rate],['开盾时存活敌人数',count]]}});
    }
  }
  function shieldBreakTurn(b){
    for(const x of b.enemies.filter(x=>x.hp>0)){
      if(x===b.target){b.broken=true;b.shield=0;}
      else Object.assign(x.state,{broken:true,shield:0});
      Belobog.breakEvent?.(b,x,'OnBeingBreak');
      setDistance(b,x,10000,'共盾击破');
    }
    b.row(null,'共盾击破 · 全体进入击破并重置行动距离',0,'shield','TriggerStanceCountDown / SetActionDelay','敌方全队');
  }
  function clearDebuffs(b){
    b.dot.clear();b.debuff.clear();b.statusOwners.clear();
    b.dotVersion++;b.statusVersion++;b.statsDirty=true;
    b.deconstruction=0;b.swanArc=0;b.swanSnap=null;b.fireKiss=0;
    b.fragile=0;b.burden=0;b.burdenHits=0;
  }
  function changePhase(b,e){
    bind(b,e);
    e.phase++;e.maxHP=e.baseHP*e.m.phases[e.phase-1];e.hp=e.maxHP;
    e.ko=0;e.koPhase=e.phase;
    e.stancesLeft=e.m.stanceCount||1;
    enterAI(e);
    if(b.record)op(b,e.name,'生命','切换至第 '+e.phase+' 管 · 重新取满',e.baseHP+' × '+e.m.phases[e.phase-1],e.hp);
    b.o.hp=e.maxHP;
    clearDebuffs(b);
    e.flowerShaved=false;
    b.broken=false;b.shield=e.tough;b.extraBar=false;b.red=0;
    setDistance(b,e,0,'首领转阶段');
    const pam=e.mods.has('Monster_W5_Pam_00_PhaseController');
    if(pam){
      Pam.phase(b,e);
      e.vars.AIFlag=1;
      for(const name of ['Monster_W5_Pam_00_SummonedMinions_die_count','Monster_APShow',
        'Modifier_Monster_W5_Pam_00_DefenceUp','Modifier_Monster_W5_Pam_00_Endurance','Monster_W5_Pam_00_Protect_Weakness',
        'Modifier_Monster_W5_Pam_00_Charge',...['','_02','_03','_04'].map(s=>'Modifier_Monster_W5_Pam_00_DefenceUp_Remove'+s)])
        e.mods.delete(name);
    }
    if(e.mods.has('Monster_W1_Gepard_00_RL_Revive')){
      e.vars.AIFlag=1;e.vars.UsedShieldFlag=0;
      for(const x of b.enemies.filter(x=>x.hp>0 && x.summoner===e.slot)){
        const old=x.hp;x.hp=0;b.row(null,'转阶段 · 移除施放者的召唤物',0,'phase',e.name,x.name);
        if(b.record)b.logs.at(-1).changes=[[x.name,'生命',old,0]];
      }
      e.mods.set('OneMorePerTurn',{name:'OneMorePerTurn',props:{},layers:1});
    }
    Belobog.phase?.(b,e,{summon,setDistance});
    if(prowler(e))prowlerPhase(b,e);
    L.phase?.(b,e,listenerTools);
    b.row(null,'进入阶段 '+e.phase,0,'phase','阶段生命恢复 · 首领拉至零位 #'+b.turnOrder.zero.get(e).sequence,e.name);
    if(b.record)Object.assign(b.logs.at(-1),{phase:e.phase,slot:e.slot,changes:[[e.name,'阶段',e.phase-1,e.phase],[e.name,'本阶段生命',0,e.hp]],enemyFrame:remember(b,e.name+' · 进入阶段 '+e.phase)});
    if(pam && (e.m.template!==5014021 || e.phase===3)){
      const skill=e.m.skills.find(s=>s.entry?.includes('Monster_W5_Pam_00_Skill03_Phase01'));
      if(skill)performSkill(b,e,skill,'转阶段插入',null,true);
      else b.row(null,'转阶段技能入口待核',0,'pending','高温消毒模式',e.name);
    }
  }
  // FireProwler 4.7. Keep a distinct mark per servant (Stacking: Multiple).
  const fp='MMonster_W4_FireProwler_',FP={death:fp+'01_DeathRattle',back:fp+'01_HPBack',gridBack:'MMonster_GridFight_FireProwler_HPBack',
    mark:fp+'00_RallyHP_Mark',rally:fp+'00_RallyHP',power:fp+'00_TimePower',reduce:fp+'00_AllDamageReduce',charge:fp+'00_Charge'};
  const prowler=e=>e?.id===4034016||e?.id===403401003;
  const fpParam=(e,key,i)=>e.m.skills.find(s=>s.key===key).params[i];
  function syncRally(e){
    const marks=e.rallyMarks;
    if(!marks?.size){e.mods.delete(FP.mark);e.mods.delete(FP.rally);return;}
    const total=[...marks.values()].reduce((a,v)=>a+v,0);
    e.mods.set(FP.mark,{name:FP.mark,props:{},layers:marks.size});
    e.mods.set(FP.rally,{name:FP.rally,props:{RallyHP:e.hp/e.maxHP+total},layers:marks.size});
  }
  function reserveHP(b,e,x,ratio,rate,src){
    const before=e.hp;
    e.hp=Math.min(before,Math.max(1,before-e.maxHP*ratio*rate));
    (e.rallyMarks??=new Map()).set(x.slot,ratio*rate);syncRally(e);
    b.row(null,'苦痛缠绕 · '+x.name,0,'state',src,e.name);
    if(b.record){
      op(b,e.name,'生命',src+' × 本批召唤前生命比例，最低保留 1','min('+before+', max(1, '+before+' − '+e.maxHP+' × '+ratio+' × '+rate+'))',e.hp);
      Object.assign(b.logs.at(-1),{changes:[[e.name,'生命',before,e.hp]],ops:b.enemyOps.slice(-1)});
    }
  }
  function prowlerOpen(b,e,unknown){
    if(prowler(e)){
      // OnCreate explicitly adds zero layers, unlike the generic minimum of one.
      const p=e.mods.get(FP.power);if(p)p.layers=0;
      unknown.delete(FP.reduce+' · OnStack→RemoveSelfModifier');
      unknown.delete(fp+'00_TimePowerListener · OnListenCharacterCreate→SetDynamicValue');
      for(const k of unknown)if(k.startsWith(fp+'00_RallyHPListener · '))unknown.delete(k);
      return;
    }
    const owner=b.enemies.find(v=>v.slot===e.summoner);
    for(const key of [fp+'01_Repeat',fp+'01_IF_Repeat']){
      const mod=e.mods.get(key);if(!mod)continue;
      // -454960781 has ReadInfo=None and neither AddModifier supplies DynamicValues.
      mod.props={...mod.props,SpeedDelta:0};
      unknown.delete('状态属性 · '+key+' / SpeedDelta');
      unknown.delete(key+' · OnStack→StackProperty');
      if(b.record){
        op(b,e.name,'速度增量','OnStack · -454960781 未传值，按 0 推定','SpeedDelta = 0',0);
        b.row(null,'容器入场 · 速度增量按 0 推定',0,'state',key,e.name);
        Object.assign(b.logs.at(-1),{ops:b.enemyOps.slice(-1),aiDetail:['基础速度 '+e.rawSpeed+'。OnStack 的 SpeedDelta 槽 -454960781 为 None，入场未注入参数。STAT_CTRL 抵抗 1。']});
      }
    }
    if(!prowler(owner))return;
    if(!owner.mods.has(FP.charge)){
      const n=(owner.vars.MDF_SummonCount||0)+1;owner.vars.MDF_SummonCount=n===4?0:n;
    }
    if(e.mods.has(FP.death)){
      reserveHP(b,owner,e,owner.vars.CurrentHPRatio,fpParam(e,'PassiveSkill01',1),'容器 PassiveSkill01[1]');
      unknown.delete(FP.death+' · OnDeathrattle→SetDynamicValue,TurnInsertAbility');
    }
  }
  function prowlerPhase(b,e){
    for(const x of members(b,e,'CasterSummonedMinions')){
      const old=x.hp;x.hp=0;
      x.mods.delete(FP.death);x.mods.delete(FP.back);
      b.row(null,'转阶段 · 移除残破容器',0,'phase',e.name,x.name);
      if(b.record)Object.assign(b.logs.at(-1),{changes:[[x.name,'生命',old,0]],ops:[[x.name,'生命','移除亡语后 ForceKill',old+' × 0',0]]});
    }
    e.rallyMarks?.clear();syncRally(e);e.mods.delete(FP.charge);e.mods.delete(FP.reduce);
    if(e.mods.has(FP.power))e.mods.get(FP.power).layers=0;
    e.vars.AIFlag=1;e.vars.Phase_Flag=e.phase;
    if(e.phase===2){
      const spec=e.m.opening.effects.find(x=>x[2]?.name===FP.reduce)?.[2];
      if(spec)applyModifier(e,e,'modifier',spec,b);
    }else e.mods.delete(fp+'00_RallyHPListener');
  }
  function prowlerDeaths(b){
    const queue=b.containerDeaths;b.containerDeaths=new Map();
    for(const [owner,dead] of queue){
      const power=owner.mods.get(FP.power),respawns=[];
      for(const x of dead){
        if(owner.hp<=0)break;
        // HPBack replaces the normal on-death insert. A natural death can only pay once.
        const back=x.mods.get(FP.back),grid=x.mods.has(FP.gridBack);
        if(grid){
          if(owner.mods.has(fp+'10_Main03_TimePower')&&!x.mods.has(fp+'10_Main03_DuringSkill'))
            b.row(null,'待核分支 · 枷锁容器 HPBack',0,'pending',FP.gridBack,owner.name);
          continue;
        }
        if(back&&readState(b,owner,'broken'))continue;
        const prior=owner.hp,oldPower=power?.layers||0,start=b.enemyOps?.length;
        const mod=owner.mods.get(FP.reduce),old=mod?.layers||0,now=Math.max(0,old-1);
        if(mod)mod.layers=now;
        if(!now)owner.mods.delete(FP.reduce);
        if(b.record)op(b,owner.name,'减伤层数','AllDamageReduce.OnStack，降至零时移除','max(0, '+old+' − 1)',now);
        owner.rallyMarks?.delete(x.slot);
        if(back){
          if(oldPower>0){power.layers--;respawns.push(back);}
          if(b.record)op(b,owner.name,'灾难之力','HPBack · 正层数时消耗并补召','max(0, '+oldPower+' − 1)',power?.layers||0);
        }else{
          const rate=owner.m.skills.find(s=>s.key==='Skill01')?.params[4];
          if(Number.isFinite(rate))owner.hp=Math.max(0,prior-owner.maxHP*rate);
          else b.row(null,'待核分支 · 亡语缺少 Skill01[4]',0,'pending','亡语插入',owner.name);
          if(!owner.hp&&owner.phase<owner.m.phases.length)owner.pendingPhase=true;
          if(b.record&&Number.isFinite(rate))op(b,owner.name,'生命','残破容器亡语 · ByMaxHP / ByBaseDamage · Skill01[4]','max(0, '+prior+' − '+owner.maxHP+' × '+rate+')',owner.hp);
        }
        syncRally(owner);
        b.row(null,'残破容器被消灭 · 减伤层数 '+old+' → '+now,0,'state',x.name+(back?' · HPBack':' · 亡语插入'),owner.name);
        if(b.record)Object.assign(b.logs.at(-1),{changes:[[owner.name,'减伤层数',old,now],[owner.name,'生命',prior,owner.hp],[owner.name,'灾难之力',oldPower,power?.layers||0]],ops:b.enemyOps.slice(start)});
      }
      if(!owner.hp)continue;
      const ratio=owner.hp/owner.maxHP;
      for(const back of respawns){
        const n=b.enemies.length;summon(b,owner,owner.vars.SummonID_3,null,'HPBack');
        const x=b.enemies[n];if(!x)continue;
        x.mods.set('MCommon_Servant',{name:'MCommon_Servant',props:{},layers:1});
        x.mods.set(FP.back,{...back});
        reserveHP(b,owner,x,ratio,fpParam(owner,'Skill04',1),'HPBack · Skill04[1]');
      }
    }
  }
  function flushPhases(b){
    b.settleKO?.();
    if(b.ranger)for(const x of b.enemies||[])if(x.hp<=0 && x.greedyPhase!==x.phase){
      x.greedyPhase=x.phase;
      b.addGreed(b.p(b.ranger,'SkillP01',7),x.name+(x.pendingPhase?' · 转阶段':' · 被消灭'));
    }
    L.flush?.(b,listenerTools);
    FX.flushArmor?.(b,{bind,setDistance,readState});
    Pam.flush(b,{bind,taken,setDistance});
    const before=b.target;
    if(b.containerDeaths?.size)prowlerDeaths(b);
    for(const e of b.enemies||[])if(e.pendingPhase){
      e.pendingPhase=false;changePhase(b,e);
    }
    for(const x of b.enemies||[])if(x.hp>0 && x.mods.has('MCommon_Servant') && b.enemies.find(y=>y.slot===x.summoner)?.hp===0){
      const old=x.hp;x.hp=0;b.row(null,'召唤者死亡 · 随从退场',0,'summon','Common_Servant_Forcekill',x.name);
      if(b.record){
        op(b,x.name,'生命','召唤者死亡 · 强制退场',old+' × 0',0);
        Object.assign(b.logs.at(-1),{changes:[[x.name,'生命',old,0]],ops:b.enemyOps.slice(-1)});
      }
    }
    FX.flushCounters?.(b,{bind,performSkill,readState});
    Belobog.flush?.(b,{bind,performSkill,readState,setDistance});
    if(before)bind(b,before);
  }
  function taken(b,source,amount,kind,nonlethal=false){
    const e=b.target;if(!e||amount<=0)return null;
    if(e.hp<=0)return {target:e.name,slot:e.slot,phase:e.phase,changes:[],hpLoss:0,absorbed:0,effective:0,excess:amount};
    const start=b.enemyOps?.length,pool=b.teamShield,absorbed=pool?Math.min(pool.hp,amount):0;
    const changes=[];
    if(absorbed){
      if(b.record)op(b,'敌方全队','共有护盾','优先扣盾','max(0, '+pool.hp+' − '+amount+')',pool.hp-absorbed);
      changes.push(['敌方全队','共有护盾',pool.hp,pool.hp-absorbed]);pool.hp-=absorbed;
      if(pool.hp<=0){
        b.teamShield=null;
        const losses=[];
        for(const x of b.enemies.filter(x=>x.hp>0)){
          const old=x.hp;x.hp=Math.min(old,Math.max(1,old-x.maxHP*pool.loss[x===pool.owner?'Caster':'AllTeammate']));
          losses.push([x.name,'生命',old,x.hp]);
          if(b.record)op(b,x.name,'生命','破盾自损，最低保留 1','min('+old+', max(1, '+old+' − '+x.maxHP+' × '+pool.loss[x===pool.owner?'Caster':'AllTeammate']+'))',x.hp);
          x.mods.delete('MAvatar_Gepard_00_RL_ShieldIcon');x.mods.delete('MAvatar_Gepard_00_RL_ShieldIcon2');
        }
        b.row(null,'共盾破裂 · 敌方按生命上限自损',0,'shield',pool.name,pool.owner.name);
        if(b.record)Object.assign(b.logs.at(-1),{changes:losses,ops:b.enemyOps.slice(-losses.length)});
        if(pool.name==='MAvatar_Gepard_00_RL_Shield')pool.owner.vars.AIFlag=1;
        if(b.enemyTurnOwner===pool.owner)b.deferredShieldBreak=true;else shieldBreakTurn(b);
      }
    }
    const before=e.hp;
    FX.wasHit?.(b,e,source,kind);
    Belobog.wasHit?.(b,e,source,kind);
    L.hit?.(b,e,source,kind,listenerTools);
    Pam.contact?.(b,e,source,kind);
    const uncappedHP=Math.max(0,before-(amount-absorbed));
    const locked=nonlethal?Math.min(before,Math.max(uncappedHP,e.maxHP*.000010000076)):uncappedHP;
    let after=locked;
    const grace=b.affixes.get(3008);
    if(grace && !e.graceUsed && after<e.maxHP*grace[0]){
      e.graceUsed=true;e.graceSerial=b.turnSerial;e.graceTime=b.t;
      b.row(null,'免死金牌触发',0,'affix','生命阈值',e.name);
    }
    if(e.graceUsed && e.graceSerial===b.turnSerial && e.graceTime===b.t)after=Math.max(after,e.maxHP*grace[1]);
    e.hp=after;
    if(b.record){
      op(b,e.name,'生命','公式伤害扣除吸盾后结算，本管截断','max(0, '+before+' − ('+amount+' − '+absorbed+'))',uncappedHP);
      if(locked!==uncappedHP)op(b,e.name,'生命','反伤无法击杀','min('+before+', max('+uncappedHP+', '+e.maxHP+' × 0.000010000076))',locked);
      if(after!==locked)op(b,e.name,'生命','免死金牌 #3008','max('+locked+', '+e.maxHP+' × '+grace[1]+')',after);
    }
    const stress=b.affixes.get(4010);
    if(stress && stress[1]>0 && before>=e.maxHP*stress[0] && after<e.maxHP*stress[0])setDistance(b,e,Math.max(0,b.foeDist-10000*stress[1]),'受伤行动提前');
    const cleanse=b.affixes.get(4006);
    if(cleanse && !e.cleansed && after<e.maxHP*cleanse[0]){
      e.cleansed=true;const n=b.dot.size+b.debuff.size;
      clearDebuffs(b);e.hp=Math.min(e.maxHP,e.hp+e.maxHP*(cleanse[1]+n*cleanse[2]));
      b.row(null,'净化身心 · 解除 '+n+' 项，恢复 '+Math.round(e.hp-after),0,'affix','生命阈值',e.name);
      if(b.record){
        op(b,e.name,'生命','净化身心 #4006','min('+e.maxHP+', '+after+' + '+e.maxHP+' × ('+cleanse[1]+' + '+n+' × '+cleanse[2]+'))',e.hp);
        Object.assign(b.logs.at(-1),{changes:[[e.name,'生命',after,e.hp]],ops:b.enemyOps.slice(-1)});
      }
    }
    if(before>0&&!e.hp && e.phase<(e.m.phases?.length||1))e.pendingPhase=true;
    if(before>0&&!e.hp && !e.pendingPhase && e.m.tier<4 && b.affixes.has(2004)){
      const p=b.affixes.get(2004);
      for(const ally of b.enemies.filter(v=>v!==e && v.hp>0))ally.mods.set('复仇心切 '+e.slot,{props:{AllDamageTypeAddedRatio:p[0]},layers:1,life:p[1]});
    }
    if(e.rallyMarks?.size)syncRally(e);
    if(before>0&&!e.hp && !e.pendingPhase && (e.mods.has(FP.death)||e.mods.has(FP.back)||e.mods.has(FP.gridBack))){
      const owner=b.enemies.find(x=>x.slot===e.summoner);
      if(prowler(owner)||owner?.mods.has(FP.reduce)){
        const queue=b.containerDeaths??=new Map();
        if(!queue.has(owner))queue.set(owner,new Set());
        queue.get(owner).add(e);
      }
    }
    if(before>0&&!e.hp && !e.pendingPhase && source && !source.energyLocked && source.maxSP>5 && ![1220,1308,1407,1408,1415,1506,1511].includes(source.aid))
      source.energy=Math.min(source.maxSP,source.energy+5*source.panel.err);
    // Derive ordinary hits from the packet, avoiding cancellation for tiny hits on a large HP pool.
    const hpLoss=after===uncappedHP?Math.min(before,amount-absorbed):Math.max(0,before-after);
    changes.push([e.name,'生命',before,after]);
    if(e.hp!==after)changes.push([e.name,'净化后生命',after,e.hp]);
    const effective=hpLoss+absorbed;
    const excess=Math.max(0,amount-effective);
    e.damageTaken=(e.damageTaken||0)+effective;
    return {target:e.name,slot:e.slot,phase:e.phase,phaseEnd:e.hp===0 && e.m.phases.length>1,changes,hpLoss,absorbed,effective,excess,
      ...(b.record?{ops:b.enemyOps.slice(start)}:{})};
  }
  function compare(op,x,y){
    return ({Equal:x===y,NotEqual:x!==y,Greater:x>y,GreaterEqual:x>=y,Less:x<y,LessEqual:x<=y})[op];
  }
  function modifierValue(mod,key){
    return (mod.props[key]||0)*(mod.layerProps?.includes(key)?mod.layers:1);
  }
  function property(unit,key){
    let total=0;for(const mod of unit.mods?.values()||[])total+=modifierValue(mod,key);
    return total;
  }
  function weaknessProtected(e,element){
    for(const mod of e?.mods.values()||[])if(mod.protected?.includes(element)||mod.protected?.includes('AllType'))return true;
    return false;
  }
  function mitigation(unit,broken=false){
    const factors=[];
    for(const [name,mod] of unit.mods||[]){
      if(name==='MonsterAllDamageReduce'&&broken)continue;
      const rate=modifierValue(mod,'AllDamageReduce');
      if(rate)factors.push([name==='MonsterAllDamageReduce'?'韧性状态':'状态减伤 · '+name,Math.max(0,1-rate)]);
    }
    const total=factors.reduce((a,f)=>a*f[1],1);
    return total<.01?[['状态减伤合计（99% 上限）',.01]]:factors;
  }
  function modSummary(unit){
    return Array.from(unit.mods||[],([key,mod])=>key+'×'+mod.layers+(mod.life>0?'（'+mod.life+' 回合）':'')).join('、');
  }
  function applyModifier(x,owner,effect,value,b){
    if(!FX.apply(b,x,owner,effect,value,{property,setDistance,op}))changeMod(x,owner,effect,value,b);
    if(x.m && x.fixedHP==null && (x.hpMod||property(x,'HPAddedRatio')))refreshHP(x,b);
  }
  function refreshHP(x,b){
    const ratio=property(x,'HPAddedRatio');
    if((x.hpMod||0)===ratio)return;
    const old=x.maxHP;
    x.hpMod=ratio;
    x.baseHP=Math.max(1,x.rawHP*(x.hpFactor+ratio));
    x.maxHP=x.baseHP*x.m.phases[x.phase-1];
    x.hp=Math.min(x.maxHP,x.hp*x.maxHP/old);
    if(x===b?.target)b.o.hp=x.maxHP;
    if(b?.record)op(b,x.name,'生命上限','同属性相加，按原血量比例换算当前生命（推定）','max(1, '+x.rawHP+' × ('+x.hpFactor+' + '+ratio+')) × '+x.m.phases[x.phase-1],x.maxHP);
  }
  function changeMod(x,owner,effect,value,b){
    const mods=x.mods??=new Map(),previous=mods.get(value.name);
    if(effect==='remove'){if(!value.own || previous?.owner===owner.slot)mods.delete(value.name);return;}
    if(effect==='modifier'){
      const layers=value.stack==null?1:Math.min(value.cap??previous?.cap??Infinity,(previous?.layers??0)+value.stack);
      if(layers<0 || layers===0 && previous && value.stack<0){mods.delete(value.name);return;}
      mods.set(value.name,{...value,owner:owner.slot,layers:Math.max(layers,1)});
      if(b?.record && value.stack!=null)op(b,x.name,'效果',value.name+' 叠层','max(1, min('+(value.cap??previous?.cap??'∞')+', '+(previous?.layers||0)+' + '+value.stack+'))',Math.max(layers,1));
    }
  }
  function tickMods(unit,b){
    for(const [key,mod] of unit.mods||[])if(!mod.phase1&&mod.life!=null && --mod.life<=0)FX.expire(unit,key,mod);
    if(unit.hpMod)refreshHP(unit,b);
  }
  function members(b,e,alias){
    const living=b.enemies.filter(x=>x.hp>0);
    switch(alias){
      case 'Caster':return [e];
      case 'LevelEntity':return [b.enemyLevel??={name:'战场',mods:new Map(),vars:{}}];
      case 'CasterSummoner':return living.filter(x=>x.slot===e.summoner);
      case 'AllTeamMember':case 'AllDarkTeam':case 'AllDarkTeamWithAllDarkTeamUnselectable':return living;
      case 'GridFight_AllBackEnd':return b.u.filter(x=>x.side==='Back');
      case 'CasterLeftEntity':case 'CasterRightEntity':{
        const next=living[living.indexOf(e)+(alias==='CasterLeftEntity'?-1:1)];
        return next?[next]:[];
      }
      case 'AllDarkTeam - Caster':case 'AllTeammate':return living.filter(x=>x!==e);
      case 'CasterSummonedMinions':return living.filter(x=>x.summoner===e.slot);
      case 'Monster_W3_Aventurine_00_Skill07_Target':
        return members(b,e,'AllLightTeam').filter(x=>x.mods?.has('Monster_W3_Aventurine_00_Sign'));
      case 'Monster_Svarog_00_RL_Unselectable':
        return b.u.filter(x=>x.side==='Front'&&x.mods?.has('Monster_W1_Svarog_00_RL_Control_Modifier'));
      case 'W2_Valkyrie02_00_Skill04_Target':
        return members(b,e,'AllLightTeam').filter(x=>x.mods?.get('MMonster_W2_Valkyrie02_00_Skill04_Target')?.owner===e.slot);
      case 'Monster_W5_Fallen_00_Self':
        return living.filter(x=>x.mods.has('Monster_W5_Fallen_00_Passive')||x.mods.has('Monster_W5_Fallen_00_RS_Passive'));
      case 'Monster_W4_Nikadory_00_Self':return living.filter(x=>Math.floor(x.m.template/10)===401401||x.id===9004112);
      case 'Monster_W5_Ripper_00_Self':return living.filter(x=>x.mods.has('Monster_W5_Ripper_00_Passive'));
      case 'Monster_W4_Griffin_00_Skill03_Target':return members(b,e,'AllLightTeam')
        .filter(x=>x.mods?.get('MMonster_W4_Griffin_00_Skill03_Mark')?.owner===e.slot);
      case 'Monster_W4_Unicorn_00_Skill03_Target':return members(b,e,'AllLightTeam')
        .filter(x=>x.mods?.get('MMonster_W4_Unicorn_00_Skill03_Mark')?.owner===e.slot);
      case 'Monster_W4_Unicorn_00_Skill04_Target':return members(b,e,'AllLightTeam')
        .filter(x=>['SignOnAvatar','SignOnAvatar2','OtherSignOnAvatar'].some(name=>x.mods?.get('MMonster_W4_Unicorn_00_'+name)?.owner===e.slot));
      case 'Monster_W4_Pollux_00_Skill03_Target':return members(b,e,'AllLightTeam')
        .filter(x=>x.mods?.has('Monster_W4_Pollux_00_Skill03_Mark'));
      case 'Monster_W5_Ripper_00_Skill04_Target':return members(b,e,'AllLightTeam')
        .filter(x=>x.mods?.has('Monster_W5_Ripper_00_Skill04_Mark'));
      case 'AllEnemy.RemoveServant':
      case 'AllEnemyWithUnSelectable':case 'AllLightTeamIgnoreServant':
      case 'AllEnemy':case 'AllLightTeam':case 'AllLightTeam.RemoveServant':case 'AllEnemyIgnoreServant':
        return b.u.filter(u=>u.side==='Front' && (!b.embers?.transformed||b.embers===u));
      case 'TauntOrAggroEnemy.RemoveServant':{
        const front=members(b,e,'AllEnemy');
        const taunts=Array.from(e.mods.values()).filter(m=>m.flags?.includes('Taunt'));
        const forced=front.filter(x=>taunts.some(m=>m.caster===x||m.casterID===x.id));
        return forced.length?forced:front;
      }
      default:return null;
    }
  }
  const type=n=>n?.$type?.split('.').pop();
  const rankIndex={Minion:1,MinionLv2:2,Elite:3,LittleBoss:4,BigBoss:5};
  const aiAlive=x=>x.m?x.hp>0:(x.hpFraction??1)>0;
  function aiFilter(b,e,list,p,vars){
    if(!list||!p)return list;
    const out=[];
    for(const x of list){
      const ok=predicate(b,e,p,vars,x);
      if(ok==null)return null;
      if(ok)out.push(x);
    }
    return out;
  }
  // The light team keeps formation order in b.u. HighestFirst counts from the last front slot.
  function aiTargets(b,e,target,vars,param){
    if(type(target)==='TargetAlias'){
      if(['ParamEntity','ParamEntityList'].includes(target.Alias))return param==null?null:Array.isArray(param)?param:[param];
      return members(b,e,target.Alias);
    }
    if(type(target)!=='TargetSequence')return null;
    let list=null;
    for(const step of target.Sequence){
      if(type(step)==='TargetAlias'||type(step)==='TargetSequence')list=aiTargets(b,e,step,vars,param);
      else if(!list)return null;
      else if(type(step)==='TargetFilter')list=aiFilter(b,e,list,step.Predicate,vars);
      else if(type(step)==='TargetSortByFormation'){
        list=[...list].sort((a,c)=>a.m?a.slot-c.slot:b.u.indexOf(a)-b.u.indexOf(c));
        if(step.HighestFirst)list.reverse();
      }else if(type(step)==='TargetIndex'&&!step.IndexValue?.IsDynamic){
        const i=step.IndexValue?.FixedValue?.Value??0;
        if(step.IndexType==='IndexStrict'&&!list[i])list=[];
        else if(list.length)list=[list[Math.min(Math.max(i,0),list.length-1)]];
      }else return null;
    }
    return list;
  }
  function hasBehavior(b,x,flag){
    const mods=[...x.mods?.values()||[]];
    if(mods.some(m=>m.flags?.includes(flag)))return true;
    switch(flag){
      case 'Break':return x.m?!!readState(b,x,'broken'):false;
      case 'Shield':return x.m?(b.teamShield?.hp||0)>0:(x.shield||0)>0;
      case 'DisableAction':return x.m?!!readState(b,x,'debuff')?.has('秘技冻结'):(x.frozenTurns||0)>0;
      case 'Stealth':return x.mods?.has('MMonster_W4_Scholar_01_Stealth')||false;
      case 'STAT_DOT':return !!x.burns?.length||mods.some(m=>/^MMonster_W3_Figure_01_(Electric|Poison)$/.test(m.name));
      case 'Taunt':return false;
      default:return null;
    }
  }
  function countMembers(b,e,alias,filter,vars){
    const list=members(b,e,alias);
    if(!list)return null;
    if(!filter)return list.length;
    const results=list.map(x=>predicate(b,e,filter,vars,x));
    return results.includes(null)?null:results.filter(Boolean).length;
  }
  function assignCount(b,e,key,[alias,filter],unknown){
    const count=countMembers(b,e,alias,filter,e.vars);
    if(count===null)unknown.add('条件人数 '+alias);else e.vars[key]=count;
  }
  function predicate(b,e,p,vars=e.vars,param=null,draw=null,main=null){
    if(!p||p.CompareValue?.IsDynamic)return null;
    const alias=p.TargetType?.Alias, v=typeof p.CompareValue==='number'?p.CompareValue:p.CompareValue?.FixedValue?.Value??0;
    const adjacent=alias==='AbilityTargetAdjoinEntity'&&main?
      members(b,e,'AllEnemy').filter((x,i,a)=>Math.abs(i-a.indexOf(main))===1&&a.includes(main)):null;
    const x=alias==='ParamEntity'||alias==='ParamEntityList'?param:
      alias==='ProjectileHitEntity'||alias==='AbilityTargetEntity'?main:
      adjacent?.length===1?adjacent[0]:
      ['CasterLeftEntity','CasterRightEntity','Monster_W4_Nikadory_00_Self','Monster_W5_Ripper_00_Self'].includes(alias)?members(b,e,alias)[0]:
      alias==='CasterSummoner'?b.enemies.find(y=>y.slot===e.summoner):
      alias==='LevelEntity'?members(b,e,alias)[0]:
      !p.TargetType||['Caster','ModifierOwnerEntity'].includes(alias)?e:null;
    let result=null;
    switch(type(p)){
      case 'ByCompareAbilityProperty':if(x?.m?.template===4032021&&p.Property==='BaseSpeed')result=compare(p.CompareType,x.rawSpeed,v);break;
      case 'ByCompareBP':result=compare(p.CompareType,b.sp,v);break;
      case 'ByRandomChance':if(draw&&!p.Chance?.IsDynamic)result=draw(p.Chance?.FixedValue?.Value??0);break;
      case 'ByCompareHPRatio':if(x)result=compare(p.CompareType,x.m?x.hp/x.maxHP:x.hpFraction??1,v);break;
      case 'ByCompareModifierValue':{
        const mod=x?.mods?.get(p.ModifierName);
        if(x&&(p.ValueType==='Layer'||!p.ValueType))result=compare(p.CompareType,mod?.layers??0,v);
        else if(x&&p.ValueType==='LifeTime')result=compare(p.CompareType,mod?.life??0,v);
        break;
      }
      case 'ByTargetTeam':if(x&&['TeamLight','TeamDark'].includes(p.Team))result=!!x.m===(p.Team==='TeamDark');break;
      case 'ByTargetEntityType':if(x&&p.EntityTypeMask==='Servant')result=!!x.mods?.has('MCommon_Servant');break;
      case 'ByIsTeamLocationIndexType':{
        if(!x?.m||p.TeamType!=='TeamDark'||!['Left','Right'].includes(p.Type))break;
        const live=members(b,e,'AllDarkTeam');
        if(!live.includes(x))break;
        result=x===live.at(p.Type==='Left'?0:-1);
        op(b,x.name,'召唤站位','按存活槽位首尾推定，单人同时处于两端',p.Type+' · '+(live.indexOf(x)+1)+' / '+live.length,Number(result));
        break;
      }
      case 'ByCompareAliveEnemyNumber':result=compare(p.CompareType,members(b,e,'AllEnemy').filter(aiAlive).length,v);break;
      case 'ByCompareMonsterRank':if(rankIndex[x?.m?.rank])result=compare(p.CompareType,rankIndex[x.m.rank],v);break;
      case 'ByCompareTarget':{
        const list=aiTargets(b,e,p.CompareType,vars,param);
        if(x&&list)result=list.includes(x);
        break;
      }
      case 'ByCompareSkillUsageLimit':{
        if(!p.IDFromTriggerKey||p.ActionDelay?.IsDynamic)break;
        const last=b.enemySkillUse?.get(e.m.skills.find(s=>s.key===p.IDFromTriggerKey)?.id);
        result=last==null||b.turnSerial-last>=(p.ActionDelay?.FixedValue?.Value??0);
        break;
      }
      case 'ByTargetAliveState':{
        const list=adjacent??aiTargets(b,e,p.TargetType,vars,param);
        if(list&&p.AliveStateMask==='Mask_AliveOnly')result=list.some(aiAlive);
        else if(list&&p.AliveStateMask==='Bit_OnStage')result=list.some(x=>x.m||x.side==='Front');
        break;
      }
      case 'ByTargetListAny':case 'ByCompareTargetCount':{
        const list=adjacent??aiTargets(b,e,p.TargetType,vars,param);
        if(!list||p.Number?.IsDynamic)break;
        const eligible=aiFilter(b,e,p.AliveOnly?list.filter(aiAlive):list,p.Predicate,vars);
        if(eligible)result=type(p)==='ByTargetListAny'?eligible.length>0:compare(p.CompareType,eligible.length,p.Number?.FixedValue?.Value??0);
        break;
      }
      case 'ByCompareMonsterID':if(x&&!p.TargetMonsterID?.IsDynamic)result=x.id===p.TargetMonsterID?.FixedValue?.Value;
        else if(!x&&['CasterLeftEntity','CasterRightEntity'].includes(alias))result=false;
        break;
      case 'ByCompareMonsterUniqueID':if(x?.m&&!p.TargetMonsterUniqueID?.IsDynamic)result=Math.floor(x.m.template/10)===p.TargetMonsterUniqueID?.FixedValue?.Value;break;
      case 'ByCompareMonsterTemplateID':if(x&&!p.TargetMonsterTemplateID?.IsDynamic)result=x.m?.template===p.TargetMonsterTemplateID?.FixedValue?.Value;break;
      case 'ByCheckCustomValueBool':if(x?.m)result=x.m.tags.includes(p.Key?.Hash);break;
      case 'ByContainBehaviorFlag':if(x&&(p.Flag||p.Flags?.length===1))result=hasBehavior(b,x,p.Flag??p.Flags[0]);break;
      case 'ByIsContainModifier':{
        const name=p.ModifierName?.Value;
        if(!name)break;
        if(alias==='DarkTeamEntity' && ['MAvatar_Gepard_00_RL_Shield','MAvatar_Gepard_00_SPRL_Shield'].includes(name))result=b.teamShield?.name===name;
        else if(adjacent?.length===0)result=false;
        else if(alias==='W2_Valkyrie02_00_Skill04_Target')result=members(b,e,alias).some(y=>y.mods.has(name));
        else if(x&&p.CasterFilter?.Alias==='Caster')result=[...x.mods?.values()||[]].some(mod=>mod.name===name&&mod.owner===e.slot);
        else if(x)result=!!x.mods?.has(name)||name==='MCommon_CTRL_Frozen' && (x.m?readState(b,x,'debuff').has('秘技冻结'):(x.frozenTurns||0)>0);
        break;
      }
      case 'ByCompareCharacterNumber':{
        const n=countMembers(b,e,alias,p.Predicate,vars);
        if(n!==null&&!p.CompareNumber?.IsDynamic)result=compare(p.CompareType,n,p.CompareNumber?.FixedValue?.Value??0);
        break;
      }
      case 'ByCompareMonsterPhase':if(x?.m)result=compare(p.CompareType,x.phase,v);break;
      case 'ByCompareDynamicValue':{
        if(!p.TargetType||alias){const vals=x===e?vars:x?.vars;if(vals)result=compare(p.CompareType,vals[p.DynamicKey?.Value]??0,v);}
        break;
      }
      case 'ByAnd':case 'ByAny':{
        const any=type(p)==='ByAny',xs=p.PredicateList.map(n=>predicate(b,e,n,vars,param,draw,main));
        result=xs.includes(any)?any:xs.every(v=>v===!any)?!any:null;break;
      }
      case 'ByNot':{const y=predicate(b,e,p.Predicate,vars,param,draw,main);if(y!=null)result=!y;break;}
    }
    return typeof result==='boolean'?(p.Inverse?!result:result):null;
  }
  function runSteps(b,e,steps,main,hit,apply,unknown,group=null){
    const recordOp=op;
    let previous;
    for(const [op,arg,yes,no,context] of steps){
      if(op==='hit')hit(arg,group);
      if(op==='effect'){
        if(steps.some(v=>v[0]==='onCreate'))previous=new Set(e.mods.keys());
        apply(arg,group);
      }
      if(op==='pending')unknown.add(arg);
      if(op==='retarget'){
        const targets=FX.retarget(b,e,main,arg,group,unknown,{members,predicate});
        if(!targets)continue;
        if(!targets.length)runSteps(b,e,no,main,hit,apply,unknown,group);
        else for(const x of targets)runSteps(b,e,yes,main,hit,apply,unknown,[x]);
      }
      if(op==='onStack'||op==='onCreate'){
        if(e.mods.has(arg) && (op==='onStack'||!previous?.has(arg)))runSteps(b,e,yes,main,hit,apply,unknown,group);
      }
      if(op==='if'){
        const candidates=context==='AbilityTargetEntity'?[main]:context?groupMembers(b,e,context,group):group;
        const passed=predicate(b,e,arg,e.vars,candidates?.length===1?candidates[0]:null,p=>{
          const value=FX.draw(b);
          recordOp(b,e.name,'分支概率','ByRandomChance · 模拟种子抽样',value+' < '+p,Number(value<p));
          return value<p;
        },main);
        if(passed==null)unknown.add(FX.condition(arg));
        else runSteps(b,e,passed?yes:no,main,hit,apply,unknown,group);
      }
    }
  }
  // Only controllers with a missing initial scalar and an identifiable reset/entry node.
  // These are reconstruction assumptions, never substitutions for an unknown condition.
  const aiEntryHints={
    Monster_W2_Xuanlu_10_AI_RL:'ChangePhase2 / ChangePhase3 的 AIFlag 重置值',
    Monster_W3_FigureBoss_00_AI:'低强化组首节点，所导出的本体技能为 Skill02、Skill01',
    Monster_W3_Clock_00_AI:'RemoveOneMore.OnBeingBreak 的重置值',
    Monster_W4_Claymore_01_AI:'Skill02_InsertAbility_Phase02 与 Skill04 结束重置值',
    Monster_W2_Valkyrie01_02_AI:'AbortRevenge 的非复仇状态',
    Monster_W4_Scholar_01_AI:'未潜伏时的判定入口',
    Monster_W5_Peacock_00_AI:'进入色彩后的 Skill04 → Skill05 循环入口',
    Monster_W5_Painter_00_AI:'RemoveOneMore 的重置值',
    Monster_GridFight_W5_Painter_00_AI:'GridFight_PhaseChange01to02 的重置值',
    Monster_W1_Mecha01_03_AI_RLBoss:'蕉研组翻面重置值',
    Monster_W3_TV_02_AI_RLBoss:'蕉研组翻面重置值',
    Monster_W3_Clock_02_AI_RLBoss:'蕉研组翻面重置值',
    Monster_W3_Dinosaur_00_Boss_AI_RLBoss:'蕉研组翻面重置值'
  };
  function enterAI(e){
    if(e.aiPhase===e.phase)return;
    const first=e.aiPhase==null;
    e.aiPhase=e.phase;
    const key=e.m.ai,hint=aiEntryHints[key];
    if(first&&e.vars.AIFlag==null&&hint){
      e.vars.AIFlag=1;
      e.aiAssumption='推定入场 AIFlag = 1，依据'+hint+'。初始字段未导出。';
    }
    if(first&&key==='Monster_W2_LycanMecha_00_AI'&&e.vars.Phase_Flag==null){
      e.vars.Phase_Flag=e.mods.has('MMonster_W2_LycanMecha_00_RageStatus')?2:1;
      e.aiAssumption='推定入场 Phase_Flag = '+e.vars.Phase_Flag+'，依据 RageStatus 的进入及解除回调。';
    }
    if(e.phase>1){
      if(key==='Monster_W2_Xuanlu_10_AI_RL'||key==='Monster_GridFight_W5_Painter_00_AI'&&e.phase===2)e.vars.AIFlag=1;
      if(key==='Monster_W4_Nikadory_00_AI_RLBoss'){
        // PassiveSkill_RLBoss_Insert at 1→2, PassiveSkillWithHearse_Insert at 2→3.
        const name='Monster_W4_Nikadory_00_WithHearse';
        e.vars.AIFlag=1;
        if(!e.mods.has(name))e.mods.set(name,{name,props:{},layers:1,owner:e.slot});
        e.aiAssumption='转阶段插入将 AIFlag 重置为 1，第二阶段起启用 WithHearse。战车的独立行动和关联锁血仍待核。';
      }
      if(e.mods.has('MMonster_W5_Painter_00_RemoveOneMore')&&e.phase===e.m.phases.length){
        // Monster_W5_Painter_00_SkillP01_PhaseChange01to02 (GridFight uses this on 2→3).
        const special=e.mods.has('MMonster_W5_Painter_00_Main_SpecialSkill');
        e.vars.AIFlag=special?5:4;
        if(!special)e.mods.delete('OneMorePerTurn');
        const name='MMonster_W5_Painter_00_Skill06Ready';
        e.mods.set(name,{name,props:{},layers:1,owner:e.slot});
      }
    }
  }
  function finishAI(e,details){
    if(e.mods.has('MMonster_W5_Painter_00_RemoveOneMore')){
      // OnPhase2: prepare Skill06 at AIFlag 4, restore the two-action cycle after it.
      const ready='MMonster_W5_Painter_00_Skill06Ready';
      if(e.vars.AIFlag===4){
        e.mods.delete('OneMorePerTurn');
        e.mods.set(ready,{name:ready,props:{},layers:1,owner:e.slot});
        details.push('绘世 OnPhase2 · AIFlag = 4，移除每回合追加行动，准备绝景');
      }else if(!e.mods.has('OneMorePerTurn')){
        e.mods.set('OneMorePerTurn',{name:'OneMorePerTurn',props:{},layers:1,owner:e.slot});
        details.push('绘世 OnPhase2 · AIFlag ≠ 4，恢复每回合追加行动');
      }
    }
  }
  function aiScope(b,e,selector,pool,details){
    let list;
    switch(type(selector)){
      case 'AIComposeSelector':{
        list=pool;
        for(const entry of selector.SelectorList){
          const any=selector.ComposeType==='ByOr';
          list=aiScope(b,e,entry,any?pool:list,details);
          if(!list||any&&list.length)break;
        }
        break;
      }
      case 'AITaskTargetTypeSelector':{
        const alias=selector.TargetType?.Alias;
        if(alias==='Monster_W4_Claymore_01_Skill02_Target'){
          // GlobalTargetAlias: remove servants, shuffle, sort by Buff count, take one.
          const count=x=>[...x.mods?.values()||[]].filter(m=>m.status==='Buff').length;
          const front=members(b,e,'AllEnemy').filter(aiAlive);
          const max=Math.max(...front.map(count));
          list=front.filter(x=>count(x)===max);
          details.push('决斗优先增益最多者，当前可识别的 Buff 数 '+max+'。未建模为状态的增益未计入。');
        }else list=aiTargets(b,e,selector.TargetType,e.vars);
        if(list)list=list.filter(x=>pool.includes(x));
        break;
      }
      case 'AIModifierNameSelector':{
        if(Object.keys(selector.SortConfig||{}).length)return null;
        list=pool.filter(x=>{
          const mod=x.mods?.get(selector.ModifierName);
          return !!mod&&(!selector.ModifierCaster||selector.ModifierCaster.Alias==='Caster'&&mod.owner===e.slot)||
            selector.ModifierName==='MCommon_CTRL_Frozen'&&(x.frozenTurns||0)>0;
        });
        break;
      }
      case 'AIMonsterRankSelector':{
        if(selector.PropertyStrategy!=='Max')return null;
        const max=Math.max(...pool.map(x=>rankIndex[x.m?.rank]));
        list=pool.filter(x=>rankIndex[x.m?.rank]===max);
        break;
      }
      case 'AIMonsterIDSelector':list=pool.filter(x=>selector.MonsterIDList.includes(x.id));break;
      case 'AICustomStringTagSelector':
        if(selector.CustomStringTag!=='W1_Ice')return null;
        list=pool.filter(x=>x.m?.tags.includes(-1936251546));break; // stable_hash('W1_Ice')
      default:return null;
    }
    return list&&selector.InverseResultFlag?pool.filter(x=>!list.includes(x)):list;
  }
  function aiPick(b,e,details){
    const m=e.m,seq=e.rotation.length?e.rotation:m.sequence, get=id=>m.skills.find(s=>s.id===id);
    if(seq.length && (e.rotation.length || m.ai.includes('Sequence')))return [get(seq[e.count%seq.length]),e.rotation.length?'手动顺序':'配置序列'];
    enterAI(e);
    if(e.aiAssumption)details.push(e.aiAssumption);
    // Keep enemy draws independent of ally skills. A rejected decision must not consume a draw.
    function rand(edits){
      edits.seed=(Math.imul(1664525,edits.seed)+1013904223)>>>0;
      return edits.seed/4294967296;
    }
    const pred=(p,vars=e.vars,edits)=>predicate(b,e,p,vars,e,edits?chance=>{
      const r=rand(edits);
      edits.notes.push('种子抽样 '+r+' < '+chance+' → '+(r<chance?'成功':'失败'));
      return r<chance;
    }:null);
    function task(n,vars,edits){
      switch(type(n)){
        case 'SequenceConfig':{let skill;for(const child of n.TaskList||[]){const r=task(child,vars,edits);if(r===false)return false;if(r)skill=r;}return skill;}
        case 'PredicateTaskList':{
          const x=pred(n.Predicate,vars,edits);if(x==null)return false;
          if(type(n.Predicate)==='ByCompareSkillUsageLimit'){
            const key=n.Predicate.IDFromTriggerKey,last=b.enemySkillUse?.get(m.skills.find(s=>s.key===key)?.id);
            edits.notes.push(key+' 使用间隔 '+(last==null?'首次使用':b.turnSerial-last)+'，ActionDelay = '+n.Predicate.ActionDelay.FixedValue.Value+'（按全场回合计数推定）');
          }
          return task({$type:'SequenceConfig',TaskList:n[x?'SuccessTaskList':'FailedTaskList']},vars,edits);
        }
        case 'Retarget':{
          const list=aiFilter(b,e,aiTargets(b,e,n.TargetType,vars),n.Predicate,vars);
          if(!list)return false;
          edits.notes.push('重选目标 '+(n.TargetType?.Alias||'序列')+' 通过 '+list.length+' 个，执行'+(list.length?'命中':'无目标')+'分支');
          return task({$type:'SequenceConfig',TaskList:list.length?n.TaskList:n.FailedTaskList},vars,edits);
        }
        case 'SetDynamicValueByCharacterCount':{
          const count=countMembers(b,e,n.ReadTargetType?.Alias,n.Predicate,vars);
          if(count===null)return false;
          vars[n.DynamicKey?.Value??n.DynamicKey]=count;break;
        }
        case 'UseSkill':return m.skills.find(s=>s.key===n.SkillName)||false;
        case 'AddModifier':{
          if(n.TargetType?.Alias!=='Caster'||n.ModifierName?.Value!=='Monster_W5_Fallen_00_AttackOrder')return false;
          edits.add=n.ModifierName.Value;
          vars.AIFlag=2; // Monster_W5_Fallen_00_Ability, AttackOrder.OnStack.
          break;
        }
        case 'RemoveModifier':if(n.TargetType?.Alias!=='Caster')return false;edits.remove.push(n.ModifierName.Value);break;
        case 'SelectAISkillTarget':edits.select[n.SkillName]=n.Selector;break;
        case 'DefineDynamicValue':{
          if(n.ResetValue?.IsDynamic)return false;
          const target=n.TargetType?.Alias,k=n.DynamicKey.Value,v=n.ResetValue?.FixedValue?.Value||0;
          if(!target||target==='Caster')vars[k]=v;
          else{
            const receivers=members(b,e,target);
            if(receivers?.length!==1||!receivers[0].vars)return false;
            (edits.external??=[]).push([receivers[0],k,v]);
          }
          break;
        }
        case 'SetDynamicValueByAddValue':{
          if(n.AddValue?.IsDynamic)return false;const k=n.Key.Value;
          vars[k]=Math.min(n.Max?.FixedValue?.Value??Infinity,Math.max(n.Min?.FixedValue?.Value??-Infinity,(vars[k]||0)+(n.AddValue?.FixedValue?.Value||0)));break;
        }
        case 'SetDynamicValue':{
          if(!n.Value?.IsDynamic){vars[n.DynamicKey.Value]=n.Value?.FixedValue?.Value||0;break;}
          const ex=n.Value.PostfixExpr;
          // DynamicHashes = stable_hash('int'), stable_hash('DarkTeamCount'), stable_hash('DarkTeamStealthCount').
          if(n.DynamicKey.Value!=='StealthCondition'||ex?.OpCodes!=='AQABAQAABRABAQIDEQ=='||
             ex.DynamicHashes.join()!=='-1226284721,-961442142,902490889'||ex.FixedValues[0].Value!==2)return false;
          vars.StealthCondition=Math.trunc(vars.DarkTeamCount/2)-vars.DarkTeamStealthCount;
          edits.notes.push('潜伏余量 = int('+vars.DarkTeamCount+' / 2) − '+vars.DarkTeamStealthCount+' = '+vars.StealthCondition);
          break;
        }
        default:return false;
      }
    }
    function choices(decisions){
      const matches=[];
      for(const d of decisions){
        const axes=d.ConsiderAxisList||[];
        if(!axes.every(a=>type(a)==='CheckPredicateAxis'?pred(a.Predicate)===true:
          type(a)==='CheckSkillUsabilityAxis' && e.count+1>=(a.InitialCD||0) && e.count+1-(e.lastUsed?.[a.SkillName]??-Infinity)>=(a.CD||0)))continue;
        const score=axes.reduce((z,a)=>z*(a.SuccessScore?.Value??a.CheckScore?.Value??1),d.Weight?.Value??1);
        if(type(d)==='AIStepperDecisionGroupConfig'){
          // A unique eligible child is forced by the group's own flags. Ties need native stepper state.
          const eligible=choices(d.DecisionList);
          if(eligible.length===1)matches.push({...eligible[0],score:eligible[0].score*score});
        }else if(d.RootTask){
          const vars={...e.vars},edits={remove:[],select:{},notes:[],seed:b.enemyAISeed??(b.o.seed>>>0)},s=task(d.RootTask,vars,edits);
          if(s)matches.push({s,vars,edits,score});
        }
      }
      return matches;
    }
    const matches=choices(data(b.db).ai[m.ai]||[]);
    matches.sort((a,b)=>b.score-a.score);
    if(matches.length){
      const {s,vars,edits}=matches[0];
      for(const [k,v] of Object.entries(vars))if(v!==e.vars[k])details.push(k+' '+(e.vars[k]??'未设')+' → '+v);
      details.push(...edits.notes);
      Object.assign(e.vars,vars);for(const name of edits.remove)e.mods.delete(name);
      if(edits.add)e.mods.set(edits.add,{name:edits.add,life:1,props:{},layers:1,owner:e.slot});
      for(const [unit,key,value] of edits.external||[]){
        details.push(unit.name+' '+key+' '+(unit.vars[key]??'未设')+' → '+value);
        unit.vars[key]=value;
      }
      let selector=edits.select[s.key];
      if(selector){
        const ally=s.target==='FriendSelect',pool=members(b,e,ally?'AllDarkTeam':'AllEnemy');
        let list=aiScope(b,e,selector,pool,details);
        // These skills have an unconditional primary hit. The selector prefers a status,
        // while only the bonus hit (if any) is gated on that status in the ability.
        const entangle=m.ai==='Monster_SW_Minion01_02_AI'&&s.key==='Skill01';
        if(list?.length===0&&s.target==='EnemySelect'&&(entangle||type(selector)==='AIModifierNameSelector'&&
           ['MCommon_CTRL_Frozen','MCommon_CTRL_Sleep','MCommon_DOT_Burn','MCommon_DOT_Electric','MMonster_SW_Minion01_03_CommandMarkTarget',
            'MMonster_W1_Soldier03_00_ReturnAttackTarget','MMonster_AML_Minion03_00_Target','Monster_W4_Pollux_00_ThirstBlood'].includes(selector.ModifierName))){
          list=pool.filter(aiAlive);
          details.push('无满足 '+(entangle?'纠缠优先':selector.ModifierName)+' 条件的目标，基础攻击推定按前台仇恨选取。附加段另判条件。');
        }
        if(list?.length>1&&(selector.TargetType?.Alias==='Monster_W4_Claymore_01_Skill02_Target'||selector.RandomWhenEquals)){
          const r=rand(edits);
          details.push('并列 '+list.length+' 个目标，配置要求随机，种子抽样 '+r);
          list=[list[Math.floor(r*list.length)]];
        }
        if(list)selector={aiPool:list};
      }
      b.enemyAISeed=edits.seed;
      return [s,e.aiAssumption?.startsWith('推定入场')?'配置条件 · 入场值推定':'配置条件',selector];
    }
    if(seq.length)return [get(seq[e.count%seq.length]),'配置技能序列 · AI 条件待核'];
    return [null,'AI 条件待核，可在敌人卡片指定实战顺序'];
  }
  function jump(b,av,actor){
    if(av<=0 || !b.fieldSetup.rule.finite)return;
    b.snapshot();const start=b.elapsed(),end=Math.min(b.o.av,start+av);
    if(start+av>b.o.av)b.cutInSkip=true;
    if(end>start){
      b.penalty+=end-start;
      // Use the exact same time as the post-skip log and snapshot, even after consecutive penalties.
      b.skips.push({start,end:b.elapsed(),amount:av,actor});b.snapshot();
    }
  }
  function penalty(b,u){
    const noPenalty=b.lights.get(u.id)?.id===100410 || u===b.blade;
    const field=b.fieldSetup,base=field.edit.reviveAV??field.reviveAV;
    const discount=b.o.fullLayout===false?0:data(b.db).talents.find(row=>row[0]===4031)[3][0];
    const trauma=b.strategies.get(250801)?.[3]||0;
    const av=noPenalty||!field.rule.finite?0:Math.max(0,base-discount-trauma);
    u.hpFraction=0;u.dragonShield=0;u.shield=0;
    b.row(u,'致命伤害 · 行动值惩罚 '+av,0,'penalty',b.target.name);
    if(b.record)b.logs.at(-1).penaltyDetail={node:field.baseReviveAV,division:field.divisionReviveAV,override:field.edit.reviveAV,layout:discount,trauma,exempt:noPenalty||!field.rule.finite,total:av};
    jump(b,av,u.name);
    if(b.cutInSkip)return;
    u.hpFraction=1;
    b.row(u,'复活 · 回复至生命上限',0,'revive',b.target.name);
    if(b.record){op(b,u.name,'当前生命','复活',u.panel.hp+' × 1',u.panel.hp);Object.assign(b.logs.at(-1),{changes:[[u.name,'当前生命',0,u.panel.hp]],ops:b.enemyOps.slice(-1)});}
    if(b.affixes.has(3006))u.frozenTurns=b.affixes.get(3006)[0];
  }
  function injure(b,u,n,factors){
    const before=u.shield,absorbed=Math.min(before,n);u.shield-=absorbed;u.dragonShield=Math.min(u.dragonShield||0,u.shield);
    const hp=(u.hpFraction??1)*u.panel.hp;
    const floor=u===b.blade&&u.side==='Front'?.01:0;
    u.hpFraction=Math.max(floor,(hp-(n-absorbed))/u.panel.hp);
    const lost=Math.max(0,hp-u.hpFraction*u.panel.hp);
    FX.rallyHit?.(b,u,hp/u.panel.hp,u.hpFraction);
    if(lost>0)b.onEnemyHPLoss(u,lost);
    b.row(u,'受击 · 护盾吸收 '+Math.round(absorbed)+'，生命损失 '+Math.round(lost),0,'incoming',b.target.name);
    if(b.record){
      op(b,u.name,'护盾','先由护盾吸收','max(0, '+before+' − '+n+')',u.shield);
      op(b,u.name,'当前生命',floor?'此身未尽 · 锁定生命下限':'扣除护盾未吸收部分','max('+floor+' × '+u.panel.hp+', '+hp+' − ('+n+' − '+absorbed+'))',u.hpFraction*u.panel.hp);
      Object.assign(b.logs.at(-1),{amount:n,formula:{factors},ops:b.enemyOps.slice(-2),changes:[[u.name,'护盾',before,u.shield],[u.name,'当前生命',hp,u.hpFraction*u.panel.hp]]});
    }
    b.bladeInjured?.(u,lost,b.enemyDamageAction);
    if(u.hpFraction<=0)b.lethalTargets.add(u);
    else b.recoverLight(u);
  }
  function selectedTargets(b,e,s,selector,front){
    const orders=Belobog.aim(b,e,s,selector,front);
    if(orders)return orders;
    if(selector?.aiPool)return selector.aiPool;
    if(!selector){
      if(s.target==='Caster')return [e];
      if(s.target==='FriendSelect')return null;
      return front;
    }
    const kind=selector.$type.split('.').pop();
    if(kind==='AITaskTargetTypeSelector')return members(b,e,selector.TargetType?.Alias);
    if(kind==='AIPropertySelector' && selector.Property==='CurrentHP' && selector.PropertyStrategy==='MaxRatio'){
      const max=Math.max(...front.map(u=>u.hpFraction??1));
      return front.filter(u=>(u.hpFraction??1)===max);
    }
    if(kind==='AIModifierNameSelector' && !Object.keys(selector.SortConfig||{}).length && s.packets.length){
      return front.filter(u=>{
        const mod=u.mods?.get(selector.ModifierName);
        const active=!!mod && (!selector.ModifierCaster||selector.ModifierCaster.Alias==='Caster' && mod.owner===e.slot) ||
          selector.ModifierName==='MCommon_CTRL_Frozen' && (u.frozenTurns||0)>0;
        return selector.InverseResultFlag?!active:active;
      });
    }
    return null;
  }
  function attack(b,bonus=false){
    const e=b.target;if(e.hp<=0||b.t<(b.foeLockedUntil||0))return;
    Belobog.startAction(b,e);
    // A forced rotation can contain only a zero-AV transformation. Do not allow it
    // to transform into the same form forever, even if OneMorePerTurn is active.
    if(e.rotation.length&&e.rotation[e.count%e.rotation.length]===404401005&&e.mods.has('Monster_W4_Theoroi_00_Phase2')){
      const note='已处于论证形态，重复切换会形成零行动值循环。跳过重复变身，请调整手动技能顺序。';
      b.row(null,'手动顺序 · 跳过重复变身',0,'pending',note,e.name);
      b.warn.add(e.name+' · '+note);
      e.count++;
      return;
    }
    const details=[e.m.ai+' · 第 '+e.phase+' 阶段 · '+(e.mods.has('OneMore')?'追加行动前':bonus?'技能追加行动':'常规决策')];
    const [s,mode,selector]=aiPick(b,e,details);e.count++;
    if(!s){b.row(null,'未解析行动',0,'enemy',mode,e.name);b.warn.add(e.name+' · '+mode);return;}
    (e.lastUsed??={})[s.key]=e.count;
    (b.enemySkillUse??=new Map()).set(s.id,b.turnSerial);
    if(s.delay!==1){
      if(b.record)op(b,e.name,'行动距离',s.name+' · 技能间隔系数',b.foeDist+' × '+s.delay,b.foeDist*s.delay);
      setDistance(b,e,b.foeDist*s.delay,s.name);
    }
    const before=b.record?b.logs.length:0,hadExtra=e.mods.has('OneMore');
    performSkill(b,e,s,mode,selector,false);
    if(!hadExtra)finishAI(e,details);
    if(b.record&&b.logs[before])b.logs[before].aiDetail=details;
    // GlobalModifier_Common_Specific: OneMore merges and expires at ActionPhaseEnd.
    // The outer enemy turn already schedules the OneMorePerTurn branch.
    if(!hadExtra&&e.mods.has('OneMore')){
      e.mods.delete('OneMore');
      if(!bonus&&e.hp>0&&!b.cutInSkip&&!b.deferredShieldBreak&&e===b.target){
        details.push('技能赋予 OneMore，行动末消耗，继续同回合行动');
        b.row(null,'同回合追加行动',0,'enemy','OneMore',e.name);
        attack(b,true);
      }
    }
  }
  function performSkill(b,e,s,mode,selector,insert,forcedMain=null){
    b.row(null,s.name,0,insert?'enemyInsert':'enemy',mode,e.name);
    const entry=b.record?b.logs.at(-1):null;
    if(entry)entry.enemyAction={id:e.id,slot:e.slot,skill:s.id,phase:e.phase,action:e.count,turn:e.turnStarts,from:b.logs.length,vars:{...e.vars},mode};
    const front=members(b,e,'AllEnemy');
    if(!front.length)return;
    const parentAction=b.enemyDamageAction;
    b.enemyDamageAction={};
    const pool=selectedTargets(b,e,s,selector,front);
    const main=forcedMain||(!pool?.length?null:pool[0].m||pool.length===1?pool[0]:b.pickDefender(pool));
    if(entry)entry.enemyAction.main=main?.name;
    if((selector || s.target==='FriendSelect') && (!main || pool[0].m && pool.length>1)){
      b.row(null,'待核分支 · '+(main?'友方索敌并列':'技能指定目标或无目标回退'),0,'pending',s.name,e.name);
    }
    b.lethalTargets=new Set();
    const gotHit=new Map(),hitParts=new Map();
    function hit([target,ratio,energy,element],g){
      const who=g&&['ParamEntity','ParamEntityList'].includes(target)?g.filter(v=>!v.m):
        target==='AllEnemy'||s.tag==='群攻'&&target==='SkillTargetEntityList'?front:
        !main||main.m?[]:target==='AbilityTargetAdjoinEntity'?front.filter(u=>Math.abs(front.indexOf(u)-front.indexOf(main))===1):[main];
      for(const struck of who){
        // Only the original target receives hit energy. HitDamageSplit
        // runs before damage/shields and never re-splits a shared packet.
        gotHit.set(struck,(gotHit.get(struck)||0)+energy*s.energy);
        if(b.record){
          if(!hitParts.has(struck))hitParts.set(struck,[]);
          hitParts.get(struck).push(energy);
        }
        const sharing=b.fuxuan?front.filter(v=>(v.hpFraction??1)>0):[struck];
        const first=b.fuxuan&&b.levels[200802]&&sharing.length>1&&sharing[0]===front[0]
          ?b.p(b.fuxuan,'SkillPC01',1):0;
        for(const u of sharing){
        const fraction=first?(u===front[0]?first:(1-first)/(sharing.length-1)):1/sharing.length;
        const scale=10*(e.level+20),defense=scale/(scale+Math.max(0,u.panel.def));
        const factors=[['敌方攻击',e.atk*(1+property(e,'AttackAddedRatio'))],['技能分段倍率',ratio],['防御区',defense],['受到伤害减免',u===b.blade?1:Math.max(0,1-(u.panel.reduction||0))],...mitigation(u),['属性抗性区',Math.max(0,1-(u.stat[element+'Resistance']||0))],['敌方增伤',1+property(e,'AllDamageTypeAddedRatio')+(u.cfg.star===1?b.affixes.get(2006)?.[0]||0:0)+(b.steamStacks||0)*(b.affixes.get(4034)?.[0]||0)+(e.breakRage||0)],['目标易伤',1+property(u,'AllDamageTypeTakenRatio')]];
        factors.at(-1)[1]+=FX.sleepVulnerability(b,u)+(b.bladeTaken?.(u)||0);
        if(b.fuxuan)factors.push([first?'穷观万界 · 反击站位分摊':'穷观万界 · 存活前台均摊',fraction]);
        const stock=b.affixes.get(4026);
        if(stock){const bonus=factors.find(f=>f[0]==='敌方增伤');bonus[0]='敌方增伤（含库藏生锈）';bonus[1]+=stock[0]*Math.min(stock[2],b.invest.stock||0);}
        const amount=factors.reduce((v,f)=>v*f[1],1);
        const start=b.logs.length;
        const guardian=front.find(v=>v!==u && b.lights.get(v.id)?.id===100410),share=guardian?b.lights.get(guardian.id).params[1]:0;
        injure(b,u,amount*(1-share),[...factors,['本人承担比例',1-share]]);if(share)injure(b,guardian,amount*share,[...factors,['守阵者分摊比例',share]]);
        const extra=(b.affixes.get(2003)?.[0]||0)*u.cfg.gear.filter(id=>!id).length;
        if(extra>0)injure(b,u,amount*extra,[['本段伤害',amount],['空槽真实伤害倍率',extra]]);
        if(b.record){
          for(let j=start;j<b.logs.length;j++){
            const packet=b.logs[j];if(packet.kind!=='incoming')continue;
            const ops=[];
            const push=(k,rule,expr,result)=>ops.push([e.name,k,rule,expr,result]);
            push('攻击','攻击 × (1 + 攻击加成)',e.atk+' × (1 + '+property(e,'AttackAddedRatio')+')',factors[0][1]);
            push('防御区','10 × (敌方等级 + 20) ÷ (同项 + 目标防御)',scale+' ÷ ('+scale+' + max(0, '+u.panel.def+'))',defense);
            push('属性抗性区',element+' · 目标属性抗性','max(0, 1 − '+(u.stat[element+'Resistance']||0)+')',Math.max(0,1-(u.stat[element+'Resistance']||0)));
            const terms=[1,property(e,'AllDamageTypeAddedRatio'),u.cfg.star===1?b.affixes.get(2006)?.[0]||0:0,(b.steamStacks||0)*(b.affixes.get(4034)?.[0]||0),e.breakRage||0,stock?stock[0]*Math.min(stock[2],b.invest.stock||0):0];
            push('增伤','基础 + 状态 + 星级词条 + 蒸汽 + 击破 + 库藏',terms.join(' + '),terms.reduce((x,y)=>x+y,0));
            packet.ops=ops.concat(packet.ops||[]);
            packet.formula.origin=e.name+' · '+s.name+' #'+s.id+' → '+struck.name+(struck!==u?' → 分摊给 '+u.name:'')+' · '+target;
          }
        }
        }
      }
    }
    function apply([effect,key,value],g){
      if(prowler(e)&&value?.name===FP.power&&value.stack==null&&effect==='modifier'){
        const m=e.mods.get(FP.power);
        if(m){op(b,e.name,'灾难之力',s.name+' · 消耗全部',m.layers+' − '+m.layers,0);m.layers=0;}
        return;
      }
      if(prowler(e)&&value?.name===FP.mark&&s.key==='Skill04'){
        for(const x of g||[])reserveHP(b,e,x,e.vars.CurrentHPRatio,s.params[1],'Skill04[1]');
        return;
      }
      if(effect==='set')e.vars[key]=value;
      if(effect==='count')assignCount(b,e,key,value,unknown);
      if(effect==='teamShield'){grantTeamShield(b,e,value);return;}
    if(effect==='distance' && key==='Caster')setDistance(b,e,value,s.name);
      const units=key==='AbilityTargetEntity'||key==='ProjectileHitEntity'?(main?[main]:[]):
        key==='AbilityTargetAndAdjoinEntity'&&front.includes(main)?front.filter(u=>Math.abs(front.indexOf(u)-front.indexOf(main))<=1):
        key==='AbilityTargetAdjoinEntity'&&front.includes(main)?front.filter(u=>Math.abs(front.indexOf(u)-front.indexOf(main))===1):groupMembers(b,e,key,g)||[];
      if(effect==='special')FX.special(b,e,s,key,units,value,{main,front,gotHit,hitParts,injure,property,mitigation,setDistance,unknown});
      if(effect==='resetDistance'||effect==='addDistance')FX.distance(b,units,effect,value,{setDistance});
      if(effect==='heal')for(const x of units.filter(x=>x.m))heal(b,x,value[0]==='HealByTargetMaxHP'?x.maxHP:e.maxHP,value[1],s.name+' · '+value[0]);
      if(effect==='modifier'||effect==='remove')for(const x of units)applyModifier(x,e,effect,value,b);
      if(effect==='summon' && !summon(b,e,key,value,s.name))unknown.add('召唤实例');
    }
    const unknown=new Set();
    const fire=prowler(e);
    if(fire&&['Skill01','Skill02','Skill04'].includes(s.key))e.vars.CurrentHPRatio=e.hp/e.maxHP;
    if(fire&&['Skill05','Skill07','Skill072'].includes(s.key)){
      const power=e.mods.get(FP.power)?.layers||0,mult=fpParam(e,s.key==='Skill05'?'Skill05':'Skill07',0);
      e.vars.AttackCount=power*mult;
      if(b.record)op(b,e.name,'追加攻击段数','灾难之力 × 技能参数[0]',power+' × '+mult,e.vars.AttackCount);
    }
    runSteps(b,e,s.steps,main,(i,g)=>{
      const times=fire&&s.key==='Skill07'&&i===1?e.vars.AttackCount:1;
      for(let n=0;n<times;n++)hit(s.packets[i],g);
    },(i,g)=>apply(s.effects[i],g),unknown);
    if(fire&&s.key==='Skill04'){
      unknown.delete(FP.back+' · OnDeathrattle→SetDynamicValue,TurnInsertAbility');
      if(s.delay===1)setDistance(b,e,10000*s.params[2],'Skill04[2] · ModifyCurrentSkillDelayCost.Set');
    }
    if(fire&&s.key==='Skill07'){
      let ratio=0;
      for(const x of members(b,e,'CasterSummonedMinions')){
        ratio+=e.rallyMarks?.get(x.slot)||0;
        const before=x.hp;x.hp=0;
        b.row(null,'吸收 '+x.name,0,'state',s.name,e.name);
        if(b.record)Object.assign(b.logs.at(-1),{changes:[[x.name,'生命',before,0]],ops:[[x.name,'生命','移除 HPBack 后 ForceKill',before+' × 0',0]]});
      }
      e.rallyMarks?.clear();syncRally(e);
      if(ratio)heal(b,e,e.maxHP,ratio,'苦痛缠绕 · 吸收存活容器标记之和（推定）');
    }
    L.skill?.(b,e,s,gotHit,unknown,listenerTools);
    Belobog.resolved?.(e,s,unknown);
    Pam.afterSkill(b,e,s,{setDistance});
    Pam.resolved?.(e,unknown);

    if(gotHit.size && b.yunli?.side==='Back')b.queueYunliCounter(e,s.name);
    for(const [u,base] of gotHit){
      FX.afterAttack(b,u);
      b.dummyAttack({targets:[u],base,actor:e.name,skill:s.name,parts:hitParts.get(u),energy:s.energy});
      if(b.affixes.has(4012)){const p=b.affixes.get(4012);(u.burns??=[]).push(p[1]);u.burns=u.burns.slice(-p[2]);}
    }
    if(gotHit.size && e.id===4032028 && b.affixes.has(4013))jump(b,b.affixes.get(4013)[0],e.name);
    if(gotHit.size && e.id===403202801 && b.affixes.has(4035)){
      b.squadLoss=(b.squadLoss||0)+b.affixes.get(4035)[0];b.row(null,'小队累计扣血 '+b.squadLoss,0,'affix',s.name,e.name);
    }
    const recovery=b.affixes.get(4017);
    if(!insert && recovery && e.count<=recovery[2] && e.hp>0)heal(b,e,e.maxHP,recovery[1],'紧急止血 #4017 · '+e.count+'/'+recovery[2]);
    b.fuxuanRevive?.();
    for(const u of b.lethalTargets){if(b.cutInSkip)break;penalty(b,u);}
    b.enemyDamageAction=parentAction;
    b.flushBlade?.();
    if(!s.steps.length || unknown.size)b.row(null,'待核分支 · '+([...unknown].join('、')||s.pending.join('、')||s.tag||s.key),0,'pending',s.name,e.name);
    if(entry){
      entry.enemyAction.end=b.logs.length;
      entry.enemyFrame=remember(b,e.name+' · '+s.name+'后');
    }
    Belobog.afterSkill?.(b,e,s,main,gotHit,{bind,performSkill,readState,setDistance,summon});
  }
  function heal(b,x,base,rate,label){
    const prior=x.hp;x.hp=Math.min(x.maxHP,x.hp+base*rate);
    if(!b.record)return;
    op(b,x.name,'生命',label,'min('+x.maxHP+', '+prior+' + '+base+' × '+rate+')',x.hp);
    b.row(null,label+' · 回复 '+Math.round(x.hp-prior),0,'heal',label,x.name);
    Object.assign(b.logs.at(-1),{changes:[[x.name,'生命',prior,x.hp]],ops:b.enemyOps.slice(-1)});
  }
  function alliedStart(b,u){
    const act=FX.phase1(b,u,{injure,penalty,property,mitigation,setDistance,op});
    if(u.burns?.length){
      b.lethalTargets=new Set();
      const p=b.affixes.get(4012),f=[['生命上限',u.panel.hp],['灼烧倍率',p[0]],['层数',u.burns.length],['减伤',Math.max(0,1-u.panel.reduction)]];
      injure(b,u,f.reduce((x,y)=>x*y[1],1),f);u.burns=u.burns.map(n=>n-1).filter(n=>n>0);
      b.fuxuanRevive?.();
      if(b.lethalTargets.has(u))penalty(b,u);
    }
    if(u.side==='Front' && b.affixes.has(4029) && b.lastAllyActor===u.id){
      b.skillRng=(Math.imul(1664525,b.skillRng)+1013904223)>>>0;
      if(b.skillRng/4294967296<b.affixes.get(4029)[0])u.frozenTurns=Math.max(1,u.frozenTurns||0);
    }
    b.lastAllyActor=u.id;
    if(u.frozenTurns>0){u.frozenTurns--;b.row(u,'冻结 · 跳过自然行动',0,'affix','冻结');return false;}
    const fear=L.alliedStart?.(b,u);
    return act && !fear;
  }
  const layoutMap={1021:'AttackAddedRatio',1022:'HPAddedRatio',1041:'CriticalChanceBase',1042:'DefenceAddedRatio',1051:'CriticalDamageBase',1071:'BreakDamageAddedRatioBase',1073:'StatusResistanceBase',
    2021:'AttackAddedRatio',2022:'ExtraAllDamageReduce',2031:'DefenceAddedRatio',2032:'HPAddedRatio',2033:'CriticalChanceBase',2041:'BreakDamageAddedRatioBase',2042:'CriticalDamageBase',2043:'ExtraAllDamageReduce',2044:'StatusResistanceBase',
    2062:'AllDamageTypeAddedRatio',3021:'StatusResistanceBase',3022:'CriticalDamageBase',3031:'AllDamageTypeAddedRatio',3032:'ExtraAllDamageReduce',3033:'DefenceAddedRatio',3041:'AttackAddedRatio',3042:'CriticalChanceBase',3043:'BreakDamageAddedRatioBase',3044:'HPAddedRatio',3062:'ExtraAllDamageReduce',4021:'CriticalDamageBase',4022:'ExtraAllDamageReduce',4041:'AllDamageTypeAddedRatio',4042:'AttackAddedRatio',4043:'HPAddedRatio',4051:'DefenceAddedRatio',4053:'CriticalChanceBase',4061:'ExtraAllDamageTypeAddedRatio1'};
  function layout(db){
    const result={};for(const [id,,,params] of data(db).talents){const k=layoutMap[id];if(k)result[k]=(result[k]||0)+params[0];
      if(id===4011){result.ExtraAllDamageReduce+=params[1];result.ExtraHealAddedRatio=params[2];result.ExtraShieldAddedRatio=params[2];}
      if(id===3011)result.ExtraLuckDamage=params[3];
    }return result;
  }
  function affixStatus(id){
    if([4009,4018,4019,4020,4039,4040].includes(id))return '跨关或备战效果';
    if([3004,3005].includes(id))return '按本关倒计时与节点类型结算';
    if(id===1006)return '文案与配置冲突，按直接绑定 35301001 强化首领；侵蚀分支待核';
    if([1007,1008,1009].includes(id))return '已接入面板强化，侵蚀分支待核';
    if(id===4012)return '已接入灼烧，首位仇恨增幅待核';
    if([4015,4016,4029,4031].includes(id))return '已接入 · 触发顺序待实战复核';
    return '已接入战斗';
  }
  const resistance=(e,element)=>(e.m.res[element]||0)+property(e,element+'ResistanceDelta');
  return {TurnOrder,op,remember,liveSpeed,clock,resistance,endTurn:FX.endTurn,pamEnd:(b,u,kind,attacked,pet)=>Pam.end(b,u,kind,attacked,pet,bind),
    listenerWait:L.wait,listenerTick:b=>L.tick(b,listenerTools),
    pamPunch:(b,n)=>{Pam.punch(b,n);L.punch?.(b,n,listenerTools);},
    breakEvent:(b,e,event)=>{FX.breakEvent(b,e,event);L.breakEvent?.(b,e,event,listenerTools);Belobog.breakEvent?.(b,e,event);Pam.breakEvent?.(e,event);},nextStance:FX.nextStance,
    setDistance,affixStatus,data,eliteOrBoss,types,rows,stats,init,bind,focus,done,remainingHP,clocks,advance,audit,taken,attack,pamAssist,layout,readState,tickMods,property,mitigation,weaknessProtected,shieldBreakTurn,flushPhases,jump,alliedStart};
})();
if(typeof module!=='undefined')module.exports=Encounters;
