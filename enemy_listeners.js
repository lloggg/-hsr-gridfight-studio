/* GridFight S2 enemy callbacks. Entrypoints mirror the battle callbacks. */
const EnemyListeners=(()=>{
  const ranger='MMonster_W5_Ranger_00_',reader='MMonster_W5_JK_00_';
  const elements=['Quantum','Fire','Imaginary','Physical'];
  const find=(e,key)=>e.m.skills.find(s=>s.key===key);
  const field=b=>b.enemyLevel??={name:'战场',vars:{},mods:new Map()};
  const mark=(e,name,props={},extra={})=>e.mods.set(name,{name,owner:e.slot,layers:1,props,...extra});
  const oneMore=e=>mark(e,'OneMorePerTurn',{},{flags:['OneMoreCount']});
  const resolve=(unknown,key,events)=>unknown.delete(key+' · '+events);
  function note(b,e,label,trigger,rows){
    if(!b.record)return;
    b.row(null,label,0,'state',trigger,e.name);
    const changes=[],ops=[];
    for(const [key,old,value,expression,rule] of rows){
      ops.push([e.name,key,rule||trigger,expression,value]);
      if(old!==value)changes.push([e.name,key,old,value]);
    }
    Object.assign(b.logs.at(-1),{changes,ops});b.enemyOps?.push(...ops);
  }
  function queue(b,...args){if(b.record)(b.listenerNotes??=[]).push(args);}
  function open(b,e,unknown,tools){
    if(e.mods.has(ranger+'BreakListener')){
      const element=elements[e.vars.CurrentRanger],name='MCommon_Resistance_'+element;
      // ModifierOwnerEntity is the ranger itself in its own entry callback.
      if(element&&e.m.opening.effects.some(([op,key,x])=>op==='modifier'&&key==='ModifierOwnerEntity'&&x.name===name)){
        mark(e,name);
        if(!e.vars.Appear_Flag&&!e.vars.Trigger_Flag)e.vars.Trigger_Flag=1;
        unknown.delete('被动入场目标 ModifierOwnerEntity');
        resolve(unknown,name,'OnListenAllowAction→SetDynamicValue / OnEnterBattle→SetDynamicValue');
      }
      resolve(unknown,ranger+'BreakListener','OnBeingBreak→AddModifier');
    }
    if(e.mods.has(reader+'Power'))readerOpen(b,e,unknown);
    if(isWolf(e))wolfOpen(b,e,unknown,tools);
  }
  function skill(b,e,s,gotHit,unknown,tools){
    if(s.effects?.some(([op,,x])=>op==='modifier'&&x?.name==='MCommon_SkillTarget')){
      for(const x of [...b.u,...b.enemies])x.mods?.delete('MCommon_SkillTarget');
      resolve(unknown,'MCommon_SkillTarget','OnListenAfterSkillUse→RemoveSelfModifier');
    }
    if(s.effects?.some(([op,,x])=>op==='modifier'&&['MCommon_FearPre','MCommon_Fear'].includes(x?.name))){
      for(const u of b.u){
        const pre=u.mods?.get('MCommon_FearPre');
        if(pre&&pre.owner===e.slot&&!pre.armed){
          pre.armed=true;mark(e,'MCommon_FearListener');
          if(prefix(e)===mecha){
            const vars=field(b).vars;
            vars.LycanMecha_AddFearPreSuc=1;vars.LycanMecha_FearPreNum++;
          }
          note(b,u,'恐惧预兆 · 命中施加者可解除',e.name,[
            ['预兆倒计时',0,pre.life,'初值按 LifeTime = '+pre.life+' 推定']]);
        }
      }
      resolve(unknown,'MCommon_FearPre','OnAfterHit→RemoveModifier / OnStack→AddModifier,SetDynamicValue');
      resolve(unknown,'MCommon_Fear','OnPhase1→RemoveSelfModifier');
    }
    const shield=e.mods.get(ranger+'Shield'),debuff=e.mods.get(ranger+'Debuff');
    if(s.key==='Skill03'&&shield){
      e.vars.CurrentChargeValue=0;
      shield.props={...shield.props,ControlResistanceBase:1};
      resolve(unknown,ranger+'Shield','OnBeforeBeingHit→SetActionDelay,SetDynamicValue / OnBeforeBeingHitAll→AddModifier,SetActionDelay,SetDynamicValue / OnStack→SetDynamicValue / OnAfterBeingAttackedEnd→SetDynamicValue');
      note(b,e,'开盾 · 弱点与控制保护','Skill03 · OnStack',[
        ['蓄力上限',0,s.params[0],'Skill03[1] = '+s.params[0]],
        ['每次受击蓄力',0,s.params[1],'Skill03[2] = '+s.params[1]],
        ['控制免疫',0,1,'Endurance → 1']]);
    }
    if(s.key==='Skill05'&&debuff){
      const element=elements[e.vars.CurrentRanger],key=element+'ResistanceDelta';
      // Modifier props originate in a shared data object. Never mutate the table.
      debuff.props={...debuff.props,[key]:-s.params[1]};
      resolve(unknown,ranger+'Debuff','OnStack→StackProperty');
      note(b,e,'破晓战队 · 撤盾后易伤与减抗','Skill05 · OnStack',[
        [key,0,-s.params[1],'0 − '+s.params[1]],
        ['受到伤害提高',0,s.params[0],'Skill05[1] = '+s.params[0]],
        ['持续回合',0,s.params[2],'Skill05[3] = '+s.params[2]]]);
    }
    if(s.key==='SkillP01'&&e.mods.has(reader+'Power'))readerOpen(b,e,unknown);
    if(b.wolfPack)wolfAttack(b,e,s,gotHit,unknown,tools);
  }
  function rangerHit(b,e,source,kind,tools){
    // OnBeforeBeingHit and OnBeforeBeingHitAll are latched until OnAfterBeingAttackedEnd.
    const flag=(e.rangerHits??=new Map()),key=source.id+'|'+kind;
    const [cap,inc]=find(e,'Skill03').params,old=e.vars.CurrentChargeValue;
    if(!flag.has(key)){
      flag.set(key,false);
      e.vars.CurrentChargeValue=Math.min(cap,old+inc);
      const rows=[['蓄力',old,e.vars.CurrentChargeValue,'min('+cap+', '+old+' + '+inc+')']];
      if(e.vars.CurrentChargeValue>=cap){
        rows.push(['AIFlag',e.vars.AIFlag,6,e.vars.AIFlag+' → 5 → 6']);
        e.vars.AIFlag=6;
        if(!e.mods.has('OneMore'))tools.setDistance(b,e,0,'破晓战队 · 蓄力达到上限');
      }
      queue(b,e,'破晓战队 · 蓄力 '+e.vars.CurrentChargeValue+'/'+cap,'每次攻击仅计一次',rows);
    }
    const ele=b.hitElement||source.r?.element;
    if(!flag.get(key)&&ele===elements[e.vars.CurrentRanger]){
      flag.set(key,true);
      mark(e,'W5_Ranger_00_BattleScore1');
      const dist=tools.readState(b,e,'foeDist');
      if(!e.mods.has('OneMore')){
        tools.setDistance(b,e,0,'破晓战队 · 对应属性命中');
        queue(b,e,'对应属性命中 · 行动提前至零','OnBeforeBeingHitAll',[
          ['行动距离',dist,0,ele+' 命中 → 0']]);
      }
    }
  }
  function readerOpen(b,e,unknown){
    field(b).vars.InsertFlag_W5_JK_00??=0;
    resolve(unknown,reader+'ElationPointListener','OnStack→DefineDynamicValue');
    resolve(unknown,reader+'Power','OnDestroy→RemoveModifier');
    resolve(unknown,reader+'ElationPointListener_02','OnAfterBeingHitAll→AddModifier,SetDynamicValue,TurnInsertAbility');
  }
  function ready(b,e,reason){
    if(e.hp<=0||!e.mods.has(reader+'Power')||e.mods.has(reader+'PowerOutReady'))return;
    mark(e,reader+'PowerOutReady');
    field(b).vars.InsertFlag_W5_JK_00=1;
    (b.readersReady??=new Map()).set(e,reason);
  }
  function punch(b,n){
    if(!(n>0)||!b.enemyLevel?.mods.has(reader+'ElationPointListener'))return;
    for(const e of b.enemies)if(e.mods.has(reader+'Power')){
      const threshold=find(e,'SkillP01').params[2];
      if(b.punch>=threshold)ready(b,e,'笑点 '+(b.punch-n)+' + '+n+' ≥ '+threshold);
    }
  }
  const direct=new Set(['basic','skill','ult','follow','pet','summon','servant','elation']);
  function hit(b,e,source,kind,tools){
    if(e.mods.has(reader+'ElationPointListener_02')&&(kind==='elation'||b.hitJoy))ready(b,e,'受到欢愉伤害');
    if(!source||!direct.has(kind))return;
    const pre=source.mods?.get('MCommon_FearPre');
    if(pre?.owner===e.slot){
      source.mods.delete('MCommon_FearPre');
      if(prefix(e)===mecha)field(b).vars.LycanMecha_FearPreNum--;
      queue(b,source,'攻击施加者 · 解除恐惧预兆',e.name,[['预兆倒计时',pre.life,0,'OnAfterHit → 0']]);
    }
    if(e.mods.has(ranger+'Shield'))rangerHit(b,e,source,kind,tools);
    if(b.wolfPack?.rage)wolfHit(b,e,source,kind,tools);
  }
  function flush(b,tools){
    if(b.listenerNotes?.length)for(const args of b.listenerNotes.splice(0))note(b,...args);
    for(const e of b.enemies||[])e.rangerHits?.clear();
    if(b.readersReady?.size){
      for(const [e,reason] of b.readersReady){
        const props=e.mods.get(reader+'Power')?.props;
        for(const key of ['Power','PowerOutReady','ElationPointListener_02'])e.mods.delete(reader+key);
        if(e.hp>0&&props)note(b,e,'攻击性阅读物 · 解除强化',reason,[
          ['增伤',props.AllDamageTypeAddedRatio,0,reason+' → 移除 Power'],
          ['独立减伤',props.AllDamageReduce,0,reason+' → 移除 Power']]);
      }
      field(b).vars.InsertFlag_W5_JK_00=0;b.readersReady.clear();
    }
    if(b.wolfPack)wolfFlush(b,tools);
    if(b.listenerNotes?.length)for(const args of b.listenerNotes.splice(0))note(b,...args);
  }
  function alliedStart(b,u){
    // tickMods already reduced the two-turn warning. The native MDF_Count initial
    // value is not serialized. Preserve one full opportunity to hit its caster.
    const pre=u.mods?.get('MCommon_FearPre');
    if(pre&&!b.enemies.some(e=>e.slot===pre.owner&&e.hp>0))u.mods.delete('MCommon_FearPre');
    else if(pre?.life===1){
      if(pre.opportunity){
        u.mods.delete('MCommon_FearPre');
        mark(u,'MCommon_Fear',{},{owner:pre.owner,flags:['DisableAction','STAT_CTRL','AvatarBreak']});
      }else{pre.life=2;pre.opportunity=true;}
    }
    const fear=u.mods?.get('MCommon_Fear');
    if(!fear)return false;
    if(fear.consumed){u.mods.delete('MCommon_Fear');return false;}
    fear.consumed=true;
    note(b,u,'恐惧 · 跳过自然行动','MCommon_Fear · OnPhase1，初始倒计时推定',[
      ['可行动',1,0,'DisableAction → 0，下一回合移除']]);
    return true;
  }
  function breakEvent(b,e,event,tools){
    if(event!=='OnBeingBreak')return;
    if(e.mods.has(ranger+'BreakListener')){oneMore(e);e.vars.AIFlag=1;}
    if(isWolf(e)&&e.vars.isRaging&&!field(b).mods.has('MMonster_W2_Lycan_RageStatusPhase03'))calm(b,e,'弱点击破');
  }
  const isWolf=e=>e.m.tags?.includes(1442509968);
  // Monster_W2_Lycan[_00,_01,King_00,Mecha_00]; W2_LycanKing_00_RLBoss overrides phase 3.
  const wolf='MMonster_W2_Lycan',king=wolf+'King_00_',mecha=wolf+'Mecha_00_';
  const members=b=>b.enemies.filter(e=>isWolf(e)&&e.hp>0);
  const isKing=e=>!!e.vars.WolfSummon01,rl=e=>e.m.tags.includes(1131341059);
  const prefix=e=>isKing(e)?king:e.id===203301010?mecha:wolf+(e.id===203201005?'_00_':'_01_');
  function sync(b){
    const w=b.wolfPack,values={Wolf_AttackCount:w.hits,Wolf_MaxAttackCount:w.cap};
    Object.assign(field(b).vars,values);
    for(const e of members(b))Object.assign(e.vars,values);
  }
  function wolfOpen(b,e,unknown,tools){
    const w=b.wolfPack??={hits:0,cap:0,summon:Infinity,end:Infinity,rage:false,playerHits:new Set()};
    const p=prefix(e),d=find(e,p===mecha||p===king?'SkillP01':'Skill02').params;
    const max=p===mecha?d[0]:d[e.id===203201005?3:2];
    if(!w.cry)w.cap=Math.max(w.cap,max);
    const level=field(b);
    resolve(unknown,wolf+'_RageControllerV2','OnDestroy→RemoveModifier,SetDynamicValue / OnStack→DefineDynamicValue / OnListenCharacterDie→DefineDynamicValue,RemoveSelfModifier / OnListenCharacterCreate→AddModifier / OnListenAfterAttack→AddModifier,RemoveModifier,SetDynamicValue,TurnInsertAbility / OnListenModifierOnStack→AddModifier,RemoveModifier / OnBeforeWaveMonster→RemoveModifier,SetDynamicValue');
    if(p===king){
      w.boss=e;w.summon=b.t||0;
      e.vars.WolfBoss_BloodRageMaxCount=find(e,'SkillP02').params[0];
      level.vars.WolfID01=e.vars.WolfSummon01;level.vars.WolfID02=e.vars.WolfSummon02;
      for(const x of members(b))if(x!==e)mark(x,king+'RageStatusEnhance');
      resolve(unknown,p+'RageListener','OnListenCharacterCreate→AddModifier / OnBeforeDying→ForceKill / OnEnterBattle→AddModifier / OnBeingBreak→SetDynamicValue / OnModifierAdd→AddModifier,SetActionDelay');
      resolve(unknown,'Monster_W2_LycanKing_00_Revive','OnLimboWaitHeal→AddModifier,RemoveModifier,RemoveSelfModifier,SetMonsterPhase,TurnInsertAbility');
    }else if(p===mecha){
      level.vars.LycanMecha_AddFearPreSuc??=0;level.vars.LycanMecha_FearPreNum??=0;
      const cap=w.cap;w.cap=Math.max(1,cap-d[1]);w.cry=true;
      note(b,e,'步离本能 · 入场战吼','Skill06 · Wolf_MaxAttackCount',[
        ['嗜血上限',cap,w.cap,'max(1, '+cap+' − '+d[1]+')']]);
      resolve(unknown,p+'RageListener','OnModifierAdd→AddModifier / OnModifierRemove→RemoveModifier');
      resolve(unknown,p+'BattleCry','OnEnterBattle→TurnInsertAbility');
      resolve(unknown,p+'BattleCryTag','OnModifierRemove→RemoveSelfModifier');
      resolve(unknown,'W2_LycanMecha_00_BattleScore1','OnCreate→DefineDynamicValue');
    }else resolve(unknown,p+'RageListener','OnModifierAdd→AddModifier');
    if(w.boss&&w.boss!==e)mark(e,king+'RageStatusEnhance');
    sync(b);
    if(w.rage)enrage(b,e,tools);
    else if(w.hits>=w.cap)startRage(b,tools);
  }
  function enrage(b,e,tools){
    const p=prefix(e);
    if(e.vars.isRaging)return;
    mark(e,wolf+'_RageMarkV2');e.vars.isRaging=1;e.mods.delete(wolf+'_RagePhase1Mark');
    let key=p+'RageStatus',rate=0,more=false;
    if(p===king){
      const later=e.phase>=2;
      rate=find(e,'SkillP01').params[later?3:0];
      if(later)key+='Phase2';
      e.vars.AIFlag=later||rl(e)?5:1;
      mark(e,king+'BloodRage');blood(b,e,find(e,'SkillP02').params[1],'进入月狂');
      tools.setDistance(b,e,0,'呼雷 · 月狂');
    }else if(p===mecha){
      rate=find(e,'SkillRage').params[0];e.mods.delete('OneMorePerTurn');
      Object.assign(e.vars,{AIFlag:4,Phase_Flag:2});
    }else if(e.mods.has(king+'RageStatusEnhance')){
      key+='Enhance';more=true;oneMore(e);
    }else rate=find(e,'Skill02').params[0];
    mark(e,key,{SpeedAddedRatio:rate});
    note(b,e,'进入月狂 · '+(more?'同回合追加行动':'速度提高 '+Math.round(rate*100)+'%'),key,[
      ['月狂',0,1,'RageMarkV2 → 1'],more?['追加行动',0,1,'OneMorePerTurn → 1']:
        ['速度提高',0,rate,'SpeedAddedRatio + '+rate]]);
  }
  function calm(b,e,reason){
    if(!e.vars.isRaging)return;
    e.vars.isRaging=0;
    const p=prefix(e);
    if(e.mods.has(p+'RageStatusEnhance')&&p!==king)e.mods.delete('OneMorePerTurn');
    for(const key of ['RageStatusEnhance','RageStatus','RageStatusPhase2','BloodRage','BloodRageMark'])e.mods.delete(p+key);
    e.mods.delete(wolf+'_RageMarkV2');
    if(p===mecha){oneMore(e);Object.assign(e.vars,{AIFlag:1,Phase_Flag:1});}
    if(p===king){e.vars.AIFlag=1;e.vars.WolfBoss_BloodRageCount=0;}
    queue(b,e,'退出月狂',reason,[['月狂',1,0,reason+' → 0']]);
  }
  // BattleEventConfig (UseHardLevel). Do not apply unit stars or node scaling to a battle event.
  function eventSpeed(b,e,base,extra){
    const data=b.db?.encounters||(typeof require==='function'?require('./encounters.json'):null);
    const factor=data?.hard[e.m.hard+'/'+e.level]?.[3]||1;
    const speed=base*factor+extra;
    note(b,e,'狼群场地速度 · '+speed,'场地单位等级沿用召唤者（推定）',[
      ['场地速度',0,speed,base+' × '+factor+' + '+extra],['行动间隔',0,10000/speed,'10000 ÷ '+speed]]);
    return speed;
  }
  function startRage(b,tools,permanent=false){
    const w=b.wolfPack,all=members(b);
    if(!all.length||w.rage)return;
    w.rage=true;w.hits=0;sync(b);
    const ready=e=>!tools.readState(b,e,'broken')&&!tools.readState(b,e,'frozenByMaze');
    const host=all.find(e=>isKing(e)&&ready(e))||all.find(e=>prefix(e)===mecha&&ready(e));
    const base=host&&prefix(host)===mecha?60:105;
    const level=field(b);mark(level,wolf+'_RageStatus');
    if(permanent)mark(level,wolf+'_RageStatusPhase03');
    w.end=permanent?Infinity:b.t+10000/eventSpeed(b,host||all[0],base,0);
    if(w.boss&&!rl(w.boss))w.summon=w.end+.1;
    for(const x of all)enrage(b,x,tools);
  }
  function endRage(b,reason){
    const w=b.wolfPack;
    w.rage=false;w.end=Infinity;w.hits=0;w.finisher=false;w.playerHits.clear();
    for(const e of members(b)){calm(b,e,reason);e.mods.delete(wolf+'_RagePhase1Mark');}
    field(b).mods.delete(wolf+'_RageStatus');field(b).mods.delete(wolf+'_RageStatusPhase03');
    sync(b);
  }
  function phase(b,e,tools){
    if(!isKing(e)||!b.wolfPack)return;
    const w=b.wolfPack;
    endRage(b,'呼雷转阶段');
    e.vars.PhaseFlag=e.phase;e.vars.AIFlag=1;
    if(e.phase===e.m.phases.length)e.mods.delete('Monster_W2_LycanKing_00_Revive');
    if(e.phase===3&&rl(e)){
      const old=eventSpeed(b,e,105,0),newSpeed=eventSpeed(b,e,105,find(e,'SkillP03').params[1]);
      w.summon=b.t+Math.max(0,w.summon-b.t)*old/newSpeed;
      startRage(b,tools,true);
    }
  }
  function blood(b,e,next,reason){
    const old=e.vars.WolfBoss_BloodRageCount,cap=e.vars.WolfBoss_BloodRageMaxCount;
    const value=Math.max(0,Math.min(cap,next));
    e.vars.WolfBoss_BloodRageCount=value;
    if(value>0)mark(e,king+'BloodRageMark',{},{layers:value});
    else e.mods.delete(king+'BloodRageMark');
    note(b,e,'怒意 '+value+'/'+cap,reason,[['怒意',old,value,'max(0, min('+cap+', '+old+' + ('+(next-old)+')))']]);
  }
  function wolfAttack(b,e,s,gotHit,unknown,tools){
    const w=b.wolfPack,boss=w.boss;
    if((isKing(e)&&s.key==='Skill07')||(prefix(e)===mecha&&s.key==='SkillRage')){
      startRage(b,tools,isKing(e)&&e.phase===3);
      resolve(unknown,wolf+'_RageMarkV2','OnDestroy→SetDynamicValue / OnStack→SetDynamicValue / OnBeingBreak→RemoveSelfModifier');
    }
    if(!gotHit.size||!members(b).length)return;
    if(w.rage){
      if(!boss?.vars.isRaging||s.key==='Skill05'&&e===boss)return;
      const add=e===boss?2:1;
      blood(b,boss,boss.vars.WolfBoss_BloodRageCount+add,e.name+'攻击 · OnListenAfterAttack'+(add===2?' + OnAfterAttack':''));
      if(boss.vars.WolfBoss_BloodRageCount===boss.vars.WolfBoss_BloodRageMaxCount&&!tools.readState(b,boss,'broken'))w.finisher=true;
      return;
    }
    const old=w.hits;w.hits=Math.min(w.cap,old+1);sync(b);
    for(const x of members(b))mark(x,wolf+'_RagePhase1Mark');
    note(b,e,'狼群嗜血 '+w.hits+'/'+w.cap,'每次敌方攻击计一次',[
      ['嗜血',old,w.hits,'min('+w.cap+', '+old+' + 1)']]);
    if(w.hits>=w.cap)startRage(b,tools);
  }
  function wolfHit(b,e,source,kind){
    // One counter change per attack. Multiple targets and damage packets share the same attack.
    b.wolfPack.playerHits.add(source.id+'|'+kind);
  }
  function wolfFlush(b,tools){
    const w=b.wolfPack,boss=w.boss;
    if(boss&&boss.hp<=0&&!boss.pendingPhase){
      for(const e of members(b)){
        const old=e.hp;e.hp=0;
        note(b,e,'呼雷退场 · 狼群一并撤退','OnBeforeDying',[['生命',old,0,'ForceKill → 0']]);
      }
    }
    if(!members(b).length&&!boss?.pendingPhase){
      endRage(b,'狼群退场');
      field(b).mods.delete(wolf+'_RageControllerV2');field(b).mods.delete(mecha+'BattleCryTag');
      b.wolfPack=null;return;
    }
    if(boss?.hp>0&&boss.vars.isRaging){
      const prior=b.target;tools.bind(b,boss);
      for(const _ of w.playerHits){
        const old=boss.vars.WolfBoss_BloodRageCount;
        if(!old||old>=boss.vars.WolfBoss_BloodRageMaxCount)break;
        blood(b,boss,old-1,'我方每次攻击 −1');
        if(old===1){
          const [,,raw,reset,delay]=find(boss,'SkillP02').params;
          blood(b,boss,reset,'怒意清零重置');
          tools.setDistance(b,boss,b.foeDist+10000*delay,'怒意清零 · 行动延后 '+delay);
          const before=b.shield;b.shield=Math.max(0,before-raw/3);
          note(b,boss,'怒意耗尽 · 强制削韧','BattleEventAbility_StanceDamage',[
            ['韧性',before,b.shield,'max(0, '+before+' − '+raw+' ÷ 3)']]);
          if(!b.shield&&!b.broken){
            b.broken=true;tools.setDistance(b,boss,b.foeDist+2500,'弱点击破');
            boss.mods.delete('MonsterAllDamageReduce');breakEvent(b,boss,'OnBeingBreak',tools);
            if(!boss.vars.isRaging)break;
          }
        }
      }
      if(w.finisher&&!b.broken){
        w.finisher=false;blood(b,boss,0,'怒意满 · 插入技能');
        tools.performSkill(b,boss,find(boss,'Skill05'),'怒意满 · 插入',null,true);
        boss.mods.delete(king+'RageEffectFadeout');
      }
      tools.bind(b,prior);
    }
    w.playerHits.clear();
  }
  function wait(b){
    const w=b.wolfPack;return w?Math.max(0,Math.min(w.end,w.summon)-b.t):Infinity;
  }
  function tick(b,tools){
    const w=b.wolfPack;if(!w)return;
    if(w.end<=b.t+1e-7)endRage(b,'月狂倒计时结束');
    const e=w.boss;
    if(!e||w.summon>b.t+1e-7)return;
    if(e.hp<=0){w.summon=Infinity;return;}
    const p=find(e,'SkillP03').params,delays=p.slice(rl(e)?2:1),chance=rl(e)?.75:.5;
    w.summon=b.t+10000/eventSpeed(b,e,105,e.phase===3?p[1]:0);
    for(let i=0;i<2**(e.phase-1)&&b.enemies.filter(x=>x.hp>0).length<5;i++){
      b.skillRng=(Math.imul(1664525,b.skillRng)+1013904223)>>>0;
      const result=b.skillRng/4294967296,first=result<chance,id=first?e.vars.WolfSummon01:e.vars.WolfSummon02;
      tools.summon(b,e,id,delays[i],'听我孤嚎 · 场地行动 20008');
      note(b,e,'召集狼群 · 第 '+(i+1)+' 只','20008 · SkillP03',[
        ['召唤实例',0,id,result+(first?' < ':' ≥ ')+chance+' → '+id],
        ['入场行动距离',0,10000*delays[i],'10000 × '+delays[i]]]);
    }
  }
  return {open,skill,hit,flush,breakEvent,punch,wait,tick,phase,alliedStart};
})();
if(typeof module!=='undefined')module.exports=EnemyListeners;
