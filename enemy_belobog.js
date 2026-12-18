// 4.7 GridFight: Belobog enemy abilities and action callbacks.
const EnemyBelobog=(()=>{
  const gun='MMonster_W1_Soldier04_00_SkillP01_',cover=gun+'Supported',link=gun+'Supporting';
  const shield='MMonster_W1_Soldier03_00_ListenBeingAttacked';
  const sign='Monster_Gepard_Attack_Sign',command='MMonster_W1_Gepard_00_Command';
  const isGepard=e=>e.mods.has('Monster_W1_Gepard_00_RL_Initiate')||e.mods.has('MMonster_GridFight_Gepard_00_Initiate');
  const isGunner=e=>e.m.template===1002030;
  const getSkill=(e,key)=>e.m.skills.find(s=>s.key===key);
  const alive=x=>x.hp>0;
  const attached=(x,key,owner)=>x.mods.get(key)?.owner===owner.slot;
  function note(b,x,key,label,rule,expr,n,changes=[]){
    b.row(null,label,0,'state',rule,x.name);
    if(!b.record)return;
    const trace=[x.name,key,rule,expr,n];
    b.enemyOps?.push(trace);
    Object.assign(b.logs.at(-1),{ops:[trace],changes});
  }
  function mark(x,key,owner,spec={}){
    x.mods.set(key,{name:key,owner:owner.slot,layers:1,props:{},...spec});
  }
  function inferred(b,e,label,source){
    b.row(null,label,0,'state',source,e.name);
    if(b.record)b.logs.at(-1).aiDetail=[label+'。依据 '+source+'，仍需实战确认。'];
  }
  function interrupted(b,e,readState){
    return !alive(e)||readState(b,e,'broken')||readState(b,e,'debuff')?.has('秘技冻结')||
      [...e.mods.values()].some(m=>m.flags?.some(f=>['Break','DisableAction','STAT_CTRL'].includes(f)));
  }
  function random(b,pool){
    if(pool.length<2)return [pool[0],null];
    b.enemyAISeed=(Math.imul(1664525,b.enemyAISeed??(b.o.seed>>>0))+1013904223)>>>0;
    const r=b.enemyAISeed/4294967296;
    return [pool[Math.floor(r*pool.length)],r];
  }
  function countSupport(b,x,source){
    const old=x.vars.CurrentSupportNumber||0;
    const n=b.enemies.filter(y=>alive(y)&&attached(y,cover,x)).length;
    x.vars.CurrentSupportNumber=n;
    if(n)mark(x,link,x);else x.mods.delete(link);
    if(n!==old)note(b,x,'支援人数','支援人数 '+old+' → '+n,source,'存活且持有本炮手支援的友军数',n,[[x.name,'支援人数',old,n]]);
  }
  function grant(b,x,y,source,pool,roll){
    mark(y,cover,x,{stacking:'ReplaceByCaster'});
    y.vars.SupportAttackCounter=0;y.vars.SupportAttackTriggerFlag=0;
    y.supportTurn=null;
    const choice=pool.map(a=>a.name).join('、')+(roll==null?'':'，种子抽样 '+roll);
    note(b,x,'受援槽位','掩护支援 → '+y.name,source,choice+' → '+y.name,y.slot);
    countSupport(b,x,source);
  }
  // Monster_W1_Soldier04_00_Ability: OnEnterBattle (-55). First try the
  // unsupported, non-1002030 allies, then the unsupported allies without the ID filter.
  function spawn(b,x,{readState}){
    if(!isGunner(x)||x.gunnerEntered||!x.mods.has(gun+'EnterBattle')||b.belobogBatch)return;
    x.gunnerEntered=true;
    const others=b.enemies.filter(y=>y!==x&&alive(y)&&!y.mods.has(cover));
    if(!others.length||interrupted(b,x,readState))return;
    let pool=others.filter(y=>y.id!==1002030);
    if(!pool.length)pool=others;
    const [target,roll]=random(b,pool);
    grant(b,x,target,'SkillP01_InsertAbility_EnterBattle · 随机选择未受援友方',pool,roll);
  }
  // Each SummonMonster batch creates all of its members before their OnEnterBattle
  // listeners choose an ally. LocationType affects formation, not the persistent slot ID.
  function batch(b,e,items,label,api){
    const added=[];
    b.belobogBatch=true;
    try{
      for(const [id,delay] of items){
        if(b.enemies.filter(alive).length>=5)break;
        const before=b.enemies.length;
        if(!api.summon(b,e,id,delay,label)){
          b.row(null,'待核分支 · 召唤编号 '+id,0,'pending',label,e.name);
          continue;
        }
        const u=b.enemies[before];if(!u)continue;
        mark(u,'MCommon_Servant',e,{flags:['ListenUnStage']});
        added.push(u);
      }
    }finally{b.belobogBatch=false;}
    for(const x of added)spawn(b,x,api);
    note(b,e,'增援人数',label+' · 增援 '+added.length+' 名','SummonMonster · 五个存活槽位上限',
      items.map(([id,d])=>id+' × 初始距离 '+(d==null?'配置值':d)).join('、')+' → '+added.map(x=>x.name).join('、'),added.length);
  }
  function reinforce(b,e,api,label){
    if(e.phase===3){
      // Soldier03 resolves to 100301304, a SkillID (增援), absent in MonsterConfig.
      // The caster's own SummonIDList names 100301301, the owner of that skill.
      const officer=e.vars.Soldier03===100301304?100301301:e.vars.Soldier03;
      if(e.vars.Soldier03!==officer){
        inferred(b,e,'尉官实例推定 · 动态值 100301304 属于技能编号，采用召唤表 100301301',
          'MonsterConfig.SummonIDList / Soldier03');
      }
      const list=[[officer,.5],[officer,.5]];
      if(e.mods.has('SPRL_Flag'))list.push([officer,null],[officer,null]);
      batch(b,e,list,label,api);
      return;
    }
    // 1004028 declares SummonIDList without matching DynamicValues. Do not
    // borrow the 100402301/2 cannon variant: use the instance in its own list.
    const cannon=e.vars.Soldier04??100203025,guard=e.vars.Soldier01??100204030;
    if(e.vars.Soldier04==null||e.vars.Soldier01==null){
      inferred(b,e,'增援编号推定 · 缺少 Soldier04 / Soldier01，采用本体召唤表 '+cannon+'、'+guard,
        'MonsterConfig.SummonIDList');
    }
    batch(b,e,[[cannon,.5],[e.phase===1?guard:cannon,.5]],label,api);
  }
  function enter(b,api){
    const starters=b.enemies.slice();
    for(const x of starters)spawn(b,x,api);
    for(const e of starters.filter(isGepard)){
      if(e.vars.UsedEnterBattleFlag||e.phase!==1)continue;
      if(!e.m.tags.includes(-491441018)){
        if(interrupted(b,e,api.readState))continue;
        reinforce(b,e,api,'杰帕德 · 入场支援');
      }
      e.vars.UsedEnterBattleFlag=1;
    }
  }
  function phase(b,e,api){
    if(!isGepard(e))return;
    // Both Revive controllers force-kill only CasterSummonedMinions. The RL
    // controller may already have removed its own troops before this callback.
    for(const y of b.enemies.filter(x=>alive(x)&&x.summoner===e.slot)){
      const old=y.hp;y.hp=0;
      note(b,y,'生命','转阶段 · 移除施放者的召唤物','OnLimboWaitHeal / ForceKill',old+' → 0',0,[[y.name,'生命',old,0]]);
    }
    cleanLinks(b);
    Object.assign(e.vars,{AIFlag:1,UsedShieldFlag:0,Die_Flag:0,DieInsert_Flag:0,Insert_Flag:0});
    for(const key of ['MMonster_W1_Gepard_00_RL_ListenBeingAttacked','MAvatar_Gepard_00_RL_Break','Monster_Common_Endurance'])e.mods.delete(key);
    e.counterQueued=null;
    if(e.phase===2)mark(e,'OneMorePerTurn',e);
    if(e.phase===e.m.phases.length){
      e.mods.delete('Monster_W1_Gepard_00_RL_Revive');
      e.mods.delete('MMonster_GridFight_Gepard_00_Revive');
    }
    if(e.phase===2&&e.m.tags.includes(-491441018))return;
    reinforce(b,e,{...api,readState:(b,x,key)=>x===b.target?b[key]:x.state[key]},'杰帕德 · 第 '+e.phase+' 阶段支援');
  }
  function cleanLinks(b){
    for(const y of b.enemies){
      const mod=y.mods.get(cover);if(!mod)continue;
      const x=b.enemies.find(a=>a.slot===mod.owner);
      if(alive(y)&&x&&alive(x))continue;
      y.mods.delete(cover);
      if(x)countSupport(b,x,'OnListenCharacterDie / OnBeingLimbo');
    }
  }
  function startAction(b,e){
    if(!e.mods.has(cover)||e.supportTurn===e.turnStarts)return;
    e.supportTurn=e.turnStarts;
    e.vars.SupportAttackCounter=1;
    if(b.record)b.enemyOps?.push([e.name,'支援触发次数','Supported.OnPhase1','本回合首次命中前置 1',1]);
  }
  function aim(b,e,s,selector,front){
    if(s.target==='EnemySelect'&&b.enemies.some(x=>alive(x)&&x.mods.has(command))){
      const forced=front.filter(u=>u.mods?.has(sign));
      if(forced.length===1)return forced;
    }
    if(s.key==='Skill02'&&isGunner(e)){
      const pool=selector?.aiPool??b.enemies.filter(x=>x!==e&&alive(x)&&!x.mods.has(cover));
      if(pool.length>1){
        const [target,roll]=random(b,pool);
        if(b.record)b.enemyOps?.push([e.name,'受援槽位','AIComposeSelector · 同优先级按种子抽样推定',
          pool.map(x=>x.name).join('、')+' · '+roll,target.slot]);
        return [target];
      }
      return pool;
    }
    return null;
  }
  function afterSkill(b,e,s,main,hits,api){
    if(isGunner(e)&&s.key==='Skill02'&&main?.m&&main!==e&&attached(main,cover,e)){
      grant(b,e,main,'Skill02 · 掩护支援',[main],null);
    }
    if(isGepard(e)&&s.key==='Skill05'&&main){
      note(b,e,'围攻目标','围攻锁定 → '+main.name,'GepardCommand · TeamDark 指向 Monster_Gepard_Attack_Sign',
        '标记持续回合数 = Skill05[0]',s.params[0]);
    }
    if(isGepard(e)&&s.key==='Skill14'&&e.id===1004028&&!s.effects.some(x=>x[0]==='summon')){
      reinforce(b,e,api,'杰帕德 · 补召');
    }
    if(!e.mods.has(cover))return;
    const mod=e.mods.get(cover),x=b.enemies.find(y=>y.slot===mod.owner);
    if(!x||!alive(x)){e.mods.delete(cover);return;}
    if(e.vars.SupportAttackCounter===1&&hits.size){
      e.vars.SupportAttackCounter=0;
      e.vars.SupportAttackTriggerFlag=1;
      if(x.mods.has(link)&&!interrupted(b,x,api.readState)&&!b.cutInSkip){
        const candidates=main&&hits.has(main)&&s.target!=='AllEnemy'?[main]:[...hits.keys()];
        const [target,roll]=random(b,candidates);
        const base=getSkill(x,'SkillP01');
        if(!base||base.params.length<2){
          b.row(null,'待核分支 · 炮手支援倍率缺失',0,'pending',gun+'ListenTeamMateAttack',x.name);
          return;
        }
        // SkillP01_InsertAbility_ListenAttack / OnProjectileHit. The 4.7
        // config maps hashes 1246667513 and 178682634 to SkillP01[0] and [1].
        const shot={...base,name:'掩护支援 · 追加炮击',target:'EnemySelect',key:'CoverInsert',
          entry:['Monster_W1_Soldier04_00_SkillP01_InsertAbility_ListenAttack'],
          packets:[['AbilityTargetEntity',base.params[0],1,'Physical'],['AbilityTargetAdjoinEntity',base.params[1],1,'Physical']],
          steps:[['hit',0],['hit',1]],effects:[],pending:[]};
        e.mods.delete(cover);
        countSupport(b,x,'OnListenAfterAttack · 消耗本次支援');
        const source='SkillP01 · '+e.name+' 首次命中，主目标 ×'+base.params[0]+'，相邻 ×'+base.params[1]+
          (roll==null?'':'，群攻目标种子抽样 '+roll);
        const previous=b.target,idx=b.logs.length;
        try{api.bind(b,x);api.performSkill(b,x,shot,source,null,true,target);}
        finally{api.bind(b,previous);}
        if(b.record&&b.logs[idx])b.logs[idx].aiDetail=[
          shot.entry[0]+' · OnProjectileHit',
          '支援对象 '+e.name+' 在自然回合首次造成命中，消耗一份支援。此次炮击不增加炮手自然行动次数。',
          '主目标 '+target.name+' 读取 SkillP01[0] = '+base.params[0]+'，相邻目标读取 SkillP01[1] = '+base.params[1]+'，受击回能基数 '+base.energy+'。'
        ];
      }
    }
    if(!e.mods.has('OneMore')){
      e.vars.SupportAttackCounter=0;e.vars.SupportAttackTriggerFlag=1;
    }
  }
  function wasHit(b,e,source,kind){
    if(source?.side!=='Front'||!e.mods.has(shield)||e.officerCounter||!alive(e))return;
    if(!['basic','skill','ult','ultimate','follow','attack'].includes(kind))return;
    e.vars.ReturnAttackCounter=1;
    e.officerCounter={source,phase:e.phase};
  }
  function breakEvent(b,e,event){
    if(event!=='OnBeingBreak')return;
    if(isGunner(e)){
      for(const y of b.enemies)if(attached(y,cover,e))y.mods.delete(cover);
      countSupport(b,e,'ListenSelfBreak.OnBeingBreak · 解除支援');
    }
    if(e.m.template===1003013||e.m.template===1003010){
      if(e.officerCounter||e.mods.has(shield)||e.officerGuarding){
        e.vars.W1_Soldier03_00_AICounter=1;e.vars.ReturnAttackCounter=0;
        e.officerCounter=null;e.officerGuarding=false;e.mods.delete(shield);
        note(b,e,'盾反','击破解除盾反','ListenBeingAttacked.OnBeingBreak','计数重置，撤销待插入反击',0);
      }
    }
  }
  function flush(b,api){
    cleanLinks(b);
    for(const e of b.enemies){
      const q=e.officerCounter;if(!q)continue;
      e.officerCounter=null;e.vars.ReturnAttackCounter=0;
      if(e.phase!==q.phase||!e.mods.has(shield)||b.cutInSkip||interrupted(b,e,api.readState))continue;
      const skill=getSkill(e,'Skill06');
      if(!skill)continue;
      // Skill06_Insert_Phase02 has the same five packets as Skill06_Phase02.
      // Its final two tasks reset the AI counter and set NormalizedValue to 1.
      const counter={...skill,name:'盾反 · 穿刺',entry:['Monster_W1_Soldier03_00_Skill06_Insert_Phase01'],
        effects:[...skill.effects,['set','W1_Soldier03_00_AICounter',1],['distance','Caster',10000]],
        steps:[...skill.steps,['effect',skill.effects.length],['effect',skill.effects.length+1]]};
      const previous=b.target,idx=b.logs.length;
      try{api.bind(b,e);api.performSkill(b,e,counter,'盾反 · '+q.source.name,null,true,q.source);}
      finally{api.bind(b,previous);}
      if(b.record&&b.logs[idx])b.logs[idx].aiDetail=[
        'Monster_W1_Soldier03_00_Skill06_Insert_Phase02 · 反击 '+q.source.name,
        '五段伤害合计 = 攻击 × '+skill.params[0]+' × (0.2 + 0.1 + 0.1 + 0.1 + 0.5)，再分别应用防御等乘区。',
        '结束时移除盾反，AI 计数回到 1，SetActionDelay 将自然行动距离重置为 10000。'
      ];
    }
  }
  // A pending marker only resolves when its complete exported event list is covered.
  // Keep any future event and the exceptional on-death transition explicitly visible.
  const handled=new Set([
    gun+'EnterBattle · OnEnterBattle→TurnInsertAbility',
    gun+'ListenTeamMateAttack · OnListenAfterAttack→RemoveModifier,TurnInsertAbility',
    gun+'ListenSelfDie · OnBeingLimbo→RemoveModifier',
    gun+'ListenSelfBreak · OnBeingBreak→RemoveModifier',
    cover+' · OnCreate→DefineDynamicValue / OnPhase1→DefineDynamicValue / OnPhase2→DefineDynamicValue / OnAfterHit→AddModifier,DefineDynamicValue',
    command+' · OnCreate→TeamAction',
    shield+' · OnAfterBeingAttacked→DefineDynamicValue,TurnInsertAbility / OnListenBeforeSkillUse→DefineDynamicValue / OnBeingBreak→DefineDynamicValue'
  ]);
  function resolved(e,s,unknown){
    if(s?.key==='Skill07'&&e.mods.has(shield))e.officerGuarding=true;
    if(s?.key==='Skill06'&&!e.mods.has(shield))e.officerGuarding=false;
    for(const item of unknown){
      if(handled.has(item))unknown.delete(item);
    }
  }
  return {enter,spawn,phase,aim,startAction,afterSkill,breakEvent,wasHit,flush,resolved};
})();
if(typeof module!=='undefined')module.exports=EnemyBelobog;
