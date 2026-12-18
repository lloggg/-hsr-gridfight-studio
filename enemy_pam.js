/* GridFight 4.7: Monster_GridFight_W5_Pam_00 and events 20033 / 20032. */
const EnemyPam=(()=>{
  // BattleEventData 20032 → BattleEventSkillConfig 2003201/2/3.
  // Avatar_AvatarChange_W5_PamPart_00_Config: Skill01 [4,5,30] / Skill11 [.015,20,3,60].
  const normal={hp:4,punch:5,stance:30,weights:[.2,.2,.2,.2,.2]};
  const powered={trueRatio:.015,charge:20,hp:3,stance:60,weights:[.2,.1,.1,.1,.5]};
  const bossId=5014021,partId=501212001,robot='我方「合金保姆」';
  const prefix='Modifier_Monster_W5_Pam_00_',defence=prefix+'DefenceUp',control='MCommon_Pam_ElationControl';
  const skill=(e,key)=>e.m.skills.find(x=>x.key===key)?.params;
  function op(b,name,key,rule,expr,value){if(b.record)b.enemyOps?.push([name,key,rule,expr,value]);}
  function packet(b,u,actor,label,kind,origin,factors){
    const amount=factors.reduce((a,[,v])=>a*v,1);
    b.row(u,label,amount,kind,origin,actor);
    if(b.record)b.logs.at(-1).formula={origin,factors,result:amount};
  }
  function grant(b,amount,label,actor){
    if(!(amount>0)||!b.addPunch)return;
    const old=b.punch;
    b.addPunch(amount);
    b.row(null,label+' · 笑点 +'+amount,0,'elation','我方获得笑点',actor);
    op(b,'我方','笑点',label,old+' + '+amount,b.punch);
    if(b.record)b.logs.at(-1).changes=[['我方','笑点',old,b.punch]];
  }
  // 20033 和我方 20032 是两条独立行动条。复用引擎的场地事件入口，每次仅结算先到的一条。
  const allyWait=e=>e.allyPamPart?.queued?0:e.allyPamPart?.speed>0?e.allyPamPart.dist/e.allyPamPart.speed:Infinity;
  function clock(e){
    const a=e.assist,t=a.dist/a.speed,w=allyWait(e);
    return {e,assist:true,speed:w<=t?e.allyPamPart.speed:a.speed,wait:Math.min(t,w)};
  }
  function advance(e,dt){
    for(const a of [e.assist,e.allyPamPart])if(a)a.dist=Math.max(0,a.dist-a.speed*dt);
    if(e.allyPamPart)e.vars.PamPartDistance=e.allyPamPart.dist;
  }
  function assist(b,e,helpers){
    const {summon,liveSpeed}=helpers;
    if(e.allyPamPart && allyWait(e)<=e.assist.dist/e.assist.speed)return act(b,e,helpers);
    e.assist.dist=10000;
    b.row(null,'会场秩序维持',0,'enemyInsert','场地行动 20033',e.name);
    const count=b.enemies.filter(x=>x.hp>0).length;
    op(b,e.name,'召唤数','会场秩序维持 · 存活敌人数不足 4 时召两台，4 时召一台','min(2, 5 − '+count+')',Math.min(2,5-count));
    for(const delay of count<4?[.25,.75]:count===4?[.25]:[]){
      const size=b.enemies.length;
      summon(b,e,e.m.summon[0],delay,'会场秩序维持');
      if(b.enemies.length>size)b.enemies.at(-1).mods.set('MCommon_Servant',{name:'MCommon_Servant',props:{},layers:1});
    }
    if(b.enemies.some(x=>x.allyPamPart&&x.hp>0))return;
    // GridFightBoss 1557799697: 场地单位创建时复制首领当时的速度 × PassiveSkill01.P6。
    const rate=skill(e,'PassiveSkill01')[5],speed=liveSpeed(e,b.enemySlow?.()||0);
    e.allyPamPart={speed:speed*rate,dist:0,charge:0,queued:false};
    Object.assign(e.vars,{MDF_BEAlive:1,PamPartSpeed:speed*rate,PamPartDistance:0,PamPartCharge:0});
    b.turnOrder?.distance(e.assist,0,'合金保姆入场提前 100%');
    op(b,robot,'速度','入场时读取首领速度 × 被动参数 6',speed+' × '+rate,speed*rate);
    op(b,robot,'行动距离','初始行动提前 100%','max(0, 10000 − 10000)',0);
    b.row(null,'入场 · 行动提前 100%',0,'summon','场地单位 20032',robot);
  }
  // MAvatar_W5_PamPart_PassiveSkill.OnElationPointChange 只读正向变化。
  // 新增笑点触发额外回合，不改原有自然行动距离。消耗后溢出部分保留。
  function punch(b,n){
    if(!(n>0))return;
    const e=b.enemies?.find(x=>x.allyPamPart&&(x.hp>0||x.pendingPhase));
    if(!e)return;
    const a=e.allyPamPart,old=a.charge;
    e.vars.PamPartCharge=a.charge+=n;
    op(b,robot,'充能','获得的笑点等量转为充能',old+' + '+n,a.charge);
    if(!a.queued&&a.charge>=powered.charge){
      a.queued=true;
      b.turnOrder?.distance(e.assist,0,'极速闪充 · 满 20 额外回合');
    }
  }
  function clear(e){
    for(const k of [defence,prefix+'Endurance',prefix+'Rage',prefix+'zangshui_display',
        'Monster_W5_Pam_00_zangshui_layer_display','Monster_W5_Pam_00_zangshui_layer_display_02'])e.mods.delete(k);
    e.vars.MDF_IsAngry=0;
  }
  function phase(b,e){
    if(e.id===bossId)clear(e);
  }
  function breakEvent(e,event){
    if(e.id!==bossId||!e.mods.has(defence))return;
    const key=prefix+'Endurance';
    if(event==='OnBeingBreak')e.mods.delete(key);
    if(event==='OnEndBreak')e.mods.set(key,{name:key,props:{},layers:1,flags:['MuteHitH'],owner:e.slot});
  }
  const covered=new Set([
    'Monster_W5_Pam_00_summon_zangshui_monitor · OnModifierOnStack→AddModifier',
    'Modifier_Monster_W5_Pam_00_DefenceUp_Boom · OnModifierOnStack→DamageByAttackProperty,RemoveModifier,SetDynamicValue',
    'Monster_W5_Pam_00_PhaseController · OnLimboWaitHeal→DefineDynamicValue,RemoveModifier,SetDynamicValue,SetMonsterPhase,TurnInsertAbility',
    'W5_Pam_00_BattleScore2 · OnListenBeforeAttack→SetDynamicValue / OnListenAfterAttack→SetDynamicValue / OnListenModifierAdd→SetDynamicValue',
    'Modifier_Monster_W5_Pam_00_DefenceUp · OnDestroy→RemoveModifier / OnEndBreak→AddModifier',
    'Monster_W5_Pam_00_zangshui_layer_display_02 · OnDestroy→RemoveModifier',
    'MCommon_Pam_ElationControl · OnBeforeSkillUse→AddModifier,SetDynamicValue / OnAfterSkillUse→RemoveSelfModifier'
  ]);
  function resolved(e,unknown){
    if(e.id===bossId)for(const key of covered)unknown.delete(key);
  }
  function act(b,e,{bind,property,mitigation,taken}){
    const a=e.allyPamPart,enhanced=a.queued,s=enhanced?powered:normal,label=enhanced?'泼脏水':'扫除';
    bind(b,e);
    if(!enhanced)e.vars.PamPartDistance=a.dist=10000;
    b.turnOrder?.zero.delete(e.assist);
    b.row(null,label,0,enhanced?'extra':'assist',enhanced?'极速闪充 · 额外回合':'20032 自然行动 · 优先首领（推定）',robot);
    op(b,robot,'行动距离',enhanced?'额外回合保留自然行动条':'自然回合重置','当前距离 '+a.dist,a.dist);
    // Config 20032 给出 BaseHP=90，HardLevel=true；等级组继承仍需实测。
    const hard=b.db.encounters?.hard?.[e.m.hard+'/'+e.level]?.[2]??236.53471;
    const level=10*(e.level+20);
    const def=e.def*(1+property(e,'DefenceAddedRatio'));
    const factors=[['场地单位基础生命',90],['等级生命倍率（继承本关，推定）',hard],['自身生命倍率',s.hp],
      ['防御',level/(level+Math.max(0,def))],['量子抗性',1-Math.max(-1,Math.min(.9,(e.m.res.Quantum||0)+property(e,'QuantumResistanceDelta')))],
      ['易伤',Math.max(0,1+property(e,'AllDamageTypeTakenRatio'))],...mitigation(e,b.broken),['难度减伤',1-e.reduce]];
    for(const [i,weight] of s.weights.entries()){
      if(e.hp<=0)break;
      const part=' · 第 '+(i+1)+' 段';
      if(enhanced)packet(b,null,robot,label+' · 真实伤害'+part,'true','2003202 · 按目标生命上限结算',
        [['目标本阶段生命上限',e.maxHP],['真实伤害比例',s.trueRatio],['分段',weight]]);
      if(e.hp>0)packet(b,null,robot,label+' · 量子伤害'+part,'assist',enhanced?'2003202 · ByMaxHP':'2003201 · ByMaxHP',
        [...factors,['分段',weight]]);
    }
    if(!enhanced){
      grant(b,s.punch,'扫除 #2003201',robot);
      return;
    }
    const before=a.charge;
    e.vars.PamPartCharge=a.charge=Math.min(999,Math.max(0,before-s.charge));
    a.queued=a.charge>=s.charge;
    if(a.queued)b.turnOrder?.distance(e.assist,0,'极速闪充 · 剩余充能再次满额');
    op(b,robot,'充能','强化普攻消耗充能','clamp('+before+' − '+s.charge+', 0, 999)',a.charge);
    // DefenceUp_Remove → _02 → summon_zangshui_monitor；DefenceUp 的默认 LayerAddWhenStack = -1。
    const mod=e.mods.get(defence);
    if(!mod?.layers||e.hp<=0)return;
    const old=mod.layers;
    mod.layers--;
    op(b,e.name,'长效抗菌','泼脏水 · 每次仅移除一层',old+' − 1',mod.layers);
    b.row(null,'移除一层长效抗菌 · '+old+' → '+mod.layers,0,'state','泼脏水',e.name);
    if(b.record)b.logs.at(-1).changes=[[e.name,'长效抗菌',old,mod.layers]];
    if(mod.layers)return;
    clear(e);
    if(e.mods.has('W5_Pam_00_BattleScore1'))e.vars.Achievement30250=1;
    // DefenceUp_Remove_04 → DefenceUp_Boom，Skill03.P4 = 0.1，ByBaseDamage 真伤。
    // 脚本在本体上执行，未覆盖攻击者。沿用统一扣血、护盾与锁血流程，自损单列，不计入我方伤害。
    const origin='DefenceUp_Boom · 首领自损',rate=skill(e,'Skill03')[3],amount=e.maxHP*rate;
    const prior=e.damageTaken||0;
    const loss=taken(b,null,amount,'self');
    e.damageTaken=prior;
    b.row(null,'长效抗菌清空 · 退出蒸汽洗涤，首领自损 '+Math.round(loss.hpLoss),0,'state',origin,e.name);
    op(b,e.name,'首领自损','按本阶段生命上限计算，不计入我方伤害',e.maxHP+' × '+rate,amount);
    if(b.record)Object.assign(b.logs.at(-1),{selfDamage:loss.hpLoss,changes:loss.changes,ops:[...(loss.ops||[]),...(b.enemyOps?.slice(-1)||[])],
      formula:{origin,result:amount,factors:[['本阶段生命上限',e.maxHP],['高温消毒模式参数 4',rate]]}});
  }
  function afterSkill(b,e,s){
    if(e.id!==bossId)return;
    if(s.key==='Skill03'){
      e.vars.MDF_IsAngry=1;
      const m=e.mods.get(defence);
      if(m)op(b,e.name,'长效抗菌减伤','单层减伤 × 当前层数（同一状态内相加）',m.props.AllDamageReduce+' × '+m.layers,m.layers*m.props.AllDamageReduce);
    }
    if(s.key==='Skill04'){
      for(const u of b.u){
        const mod=u.mods?.get(control);
        if(!mod||mod.owner!==e.slot)continue;
        // tickMods 在下次自然回合开始就减一，此处留给角色下一次普攻或战技。
        mod.life=2;
        mod.pamParams=s.params;
      }
    }
    const i={Skill02:1,Skill04:4,Skill06:1}[s.key];
    if(i!=null)grant(b,s.params[i],s.name+' #'+s.id,e.name);
  }
  function flush(b){
    for(const e of b.enemies||[]){
      if(e.id===partId&&e.hp<=0&&!e.pamRattle&&e.mods.has('Modifier_Monster_W5_PamPart_00_DeathRattle')){
        e.pamRattle=true;
        const owner=b.enemies.find(x=>x.slot===e.summoner);
        if(owner&&owner.hp<=0&&!owner.pendingPhase)continue;
        grant(b,skill(e,'PassiveSkill01')[0],'线路故障 #501212003',e.name);
      }
      if(e.id!==bossId||e.hp>0||e.pendingPhase)continue;
      if(e.allyPamPart){
        e.allyPamPart=null;e.vars.MDF_BEAlive=0;
        b.row(null,'召唤者死亡 · 我方合金保姆退场',0,'summon','20032',robot);
      }
      for(const u of b.u)if(u.mods?.get(control)?.owner===e.slot)u.mods.delete(control);
    }
  }
  function contact(b,e,source,kind){
    if(kind!=='basic')return;
    const mod=source?.mods?.get(control);
    if(mod?.pamParams)(mod.targets??=new Set()).add(e.slot);
  }
  function end(b,u,kind,attacked,pet,bind){
    const mod=u.mods?.get(control);
    if(!mod?.pamParams||pet||!['basic','skill'].includes(kind))return;
    u.mods.delete(control);
    const p=mod.pamParams;
    if(kind==='skill'){
      const old=b.sp;
      b.sp=Math.min(b.spCap,b.sp+p[5]);
      op(b,'我方','战技点','劳动最快乐！ · 洁净','min('+b.spCap+', '+old+' + '+p[5]+')',b.sp);
      b.row(u,'洁净 · 战技点 '+old+' → '+b.sp,0,'state','强效肥皂泡');
      return;
    }
    if(!attacked)return;
    const previous=b.target;
    let activated=false;
    for(const x of b.enemies){
      if(x.hp<=0||!(mod.targets?.has(x.slot)||(!mod.targets&&x===previous)))continue;
      activated=true;
      bind(b,x);
      const split=['LittleBoss','BigBoss'].includes(x.m.rank)?[.3,.3,.4]:[1];
      for(const w of split){
        if(x.hp<=0)break;
        packet(b,u,u.name,'锃亮 · '+x.name,'true','强效肥皂泡 · 普攻命中目标',
          [['目标本阶段生命上限',x.maxHP],['生命比例',p[2]],['分段',w]]);
      }
    }
    bind(b,previous);
    // BattleScore2 仅计成就 30251，同次攻击的多目标和多段只累计一次。
    if(activated)for(const e of b.enemies)if(e.hp>0&&e.mods.has('W5_Pam_00_BattleScore2')){
      const old=e.vars.W5_Pam_00_BattleScore2_Flag2||0;
      e.vars.W5_Pam_00_BattleScore2_Flag2=Math.min(100,old+1);
      e.vars.W5_Pam_00_BattleScore2_Flag=0;
      if(old+1>=3)e.vars.Achievement30251=1;
      op(b,e.name,'锃亮触发次数','成就 30251 · 每次攻击只计一次','min(100, '+old+' + 1)',e.vars.W5_Pam_00_BattleScore2_Flag2);
    }
    grant(b,p[3],'劳动最快乐！ · 锃亮',u.name);
  }
  return {clock,advance,assist,punch,afterSkill,flush,phase,contact,end,resolved,breakEvent};
})();
if(typeof module!=='undefined')module.exports=EnemyPam;
