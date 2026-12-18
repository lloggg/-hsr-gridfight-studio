/* 4.7 monster modifier callbacks. Generated bindings live in encounters.json.
   The battle and the UI use the same arithmetic records, including seeded choices. */
const EnemyEffects=(()=>{
  const clamp=p=>Math.max(0,Math.min(1,p));
  function draw(b){
    b.skillRng=(Math.imul(1664525,b.skillRng)+1013904223)>>>0;
    return b.skillRng/4294967296;
  }
  function record(b,x,key,source,expr,value){
    if(b.record && b.enemyOps)b.enemyOps.push([x.name,key,source,expr,value]);
  }
  function retarget(b,e,main,spec,group,unknown,{members,predicate}){
    const alias=spec.alias,front=members(b,e,'AllEnemy');
    let list=members(b,e,alias);
    if(alias.startsWith('Monster_W4_Pollux_00_LL_Skill05_Target_')){
      // Slot 04 omits IndexValue in GlobalTargetAlias. Reading it as zero hits slot one twice
      // and leaves slot four untouched. The four pairs of complementary groups identify slot 04.
      const slots=alias.split(' + ').map(name=>Number(name.slice(-2)));
      list=slots.map(slot=>front[slot-1]).filter(Boolean);
      if(slots.includes(4))unknown.add('死亡的芬芳 · 04 的索引缺失，按四组互补分段推定为前台第 4 位');
    }
    if(!list&&spec.groups){
      const resolve=group=>{
        if(group.Alias)return members(b,e,group.Alias);
        let result=null;
        for(const step of group.Sequence||[]){
          const kind=step.$type?.split('.').pop();
          if(kind==='TargetAlias')result=members(b,e,step.Alias);
          else if(!result)return null;
          else if(kind==='TargetFilter'){
            const flags=result.map(x=>predicate(b,e,step.Predicate,e.vars,x));
            if(flags.includes(null))return null;
            result=result.filter((x,i)=>flags[i]);
          }else if(kind==='TargetSortByFormation'){
            result=[...result].sort((a,z)=>a.m?a.slot-z.slot:front.indexOf(a)-front.indexOf(z));
            if(step.HighestFirst)result.reverse();
          }else if(kind==='TargetIndex'&&!step.IndexValue?.IsDynamic){
            const slot=step.IndexValue?.FixedValue?.Value??0;
            result=result[slot]?[result[slot]]:[];
          }else return null;
        }
        return result;
      };
      const parts=spec.groups.map(resolve);
      if(parts.every(Array.isArray))list=[...new Set(parts.flat())];
    }
    if(!list){
      if(/^AllLightTeamWithAll(UnselectableLightTeam|LightTeamUnselectable)/.test(alias))list=front;
      if(/^(LeftToRight|RightToLeft)(Light|Dark)TeamTarget/.test(alias)){
        list=alias.includes('Light')?[...front]:[...members(b,e,'AllDarkTeam')].sort((x,y)=>x.slot-y.slot);
        if(alias.startsWith('Right'))list.reverse();
      }
      if(/^TauntOr(Random|Aggro)Enemy/.test(alias))list=members(b,e,'TauntOrAggroEnemy.RemoveServant');
      if(['AbilityTargetEntity','ProjectileHitEntity','SkillTargetEntityList'].includes(alias))list=main?[main]:[];
      if(['ParamEntity','ParamEntityList'].includes(alias))list=group;
      if(['AbilityTargetLeftEntity','AbilityTargetRightEntity'].includes(alias)){
        const target=front[front.indexOf(main)+(alias==='AbilityTargetLeftEntity'?-1:1)];
        list=front.includes(main)&&target?[target]:[];
      }
      if(alias==='ParamEntityAdjoinEntity'&&group)list=front.filter(x=>group.some(u=>front.includes(u)&&Math.abs(front.indexOf(x)-front.indexOf(u))===1));
      if(['AbilityTargetAdjoinEntity','AbilityTargetAndAdjoinEntity'].includes(alias)){
        list=front.includes(main)?front.filter(x=>Math.abs(front.indexOf(x)-front.indexOf(main))===1 || x===main && alias==='AbilityTargetAndAdjoinEntity'):[];
      }
      if(alias==='CasterAdjoinEntity')list=members(b,e,'AllDarkTeam').filter(x=>Math.abs(x.slot-e.slot)===1);
    }
    if(!list){unknown.add('未导出目标集合 · '+alias);return null;}
    if(spec.predicate){
      const flags=list.map(x=>predicate(b,e,spec.predicate,e.vars,x));
      if(flags.some(v=>v==null)){unknown.add(alias+' 筛选 · '+condition(spec.predicate));return null;}
      list=list.filter((x,i)=>flags[i]);
    }
    if(spec.max===null || spec.subtract&&!Number.isFinite(e.vars[spec.subtract])){unknown.add(alias+' · 人数上限表达式');return null;}
    if(spec.highestFirst!=null){
      list=[...list].sort((a,z)=>a.m?a.slot-z.slot:front.indexOf(a)-front.indexOf(z));
      if(spec.highestFirst)list.reverse();
    }
    const count=Math.min(list.length,Math.max(0,(spec.max??list.length)-(spec.subtract?e.vars[spec.subtract]:0)));
    const pool=[...list],rolls=[];
    if(spec.random && count<pool.length){
      // Sampling without replacement. Reproducible for a given simulation seed.
      for(let i=0;i<count;i++){
        const p=draw(b),j=i+Math.floor(p*(pool.length-i));
        [pool[i],pool[j]]=[pool[j],pool[i]];rolls.push(p);
      }
    }
    const chosen=pool.slice(0,count);
    record(b,e,'重选目标',alias+(spec.predicate?' · '+condition(spec.predicate):''),list.map(x=>x.name).join('、')+' → '+(chosen.map(x=>x.name).join('、')||'无')+(rolls.length?'，抽样 '+rolls.join(' / '):''),chosen.length);
    return chosen;
  }
  function condition(p){
    if(!p)return '条件缺失';
    const nested=p.PredicateList?.map(condition).join(' / ')||p.Predicate&&condition(p.Predicate);
    return [p.Inverse?'非':'',p.$type?.split('.').pop(),p.TargetType?.Alias,p.DynamicKey?.Value,p.ModifierName?.Value,p.Flag,p.CompareType,p.CompareValue?.FixedValue?.Value,nested].filter(v=>v!=null && v!=='').join(' ');
  }
  function distance(b,units,mode,value,{setDistance}){
    for(const x of units){
      const old=x.m?(x===b.target?b.foeDist:x.state.foeDist):x.dist;
      if(!Number.isFinite(old))continue;
      const next=Math.max(0,(mode==='resetDistance'?0:old)+value);
      const reason=mode==='resetDistance'?'SetActionDelay · 重设行动距离':'ModifyActionDelay · 追加行动距离';
      if(x.m)setDistance(b,x,next,reason);
      else{x.dist=next;b.turnOrder.distance(x,next,reason);}
      record(b,x,'行动距离',reason,'max(0, '+(mode==='resetDistance'?'0':old)+' + '+value+')',next);
    }
  }
  function expire(x,key,mod){
    if(!mod)return;
    if(mod.pollux)x.mods.delete('Monster_W4_Pollux_00_Strengthen_SpeedAdded');
    for(const [kind,k,v] of mod.callbacks?.OnDestroy||[])if(kind==='set'&&x.vars)x.vars[k]=v;
    x.mods.delete(key);
    // Keep one ordinary key for predicate lookups if another caster still supplies the debuff.
    if(key===mod.name && mod.stacking==='ReplaceByCaster'){
      for(const [other,m] of x.mods)if(m.name===key){x.mods.delete(other);x.mods.set(key,m);break;}
    }
  }
  function nextStance(b,e,u){
    const count=e.stancesLeft??e.m.stanceCount??1;
    if(count<=1||!e.m.stanceRules)return false;
    const rules=e.m.stanceRules,element=u.r.element,mult=rules.ratios[element];
    e.stancesLeft=count-1;
    // The next bar starts full. A hit consuming the last bar continues through normal break.
    b.shield=e.tough;
    record(b,e,'韧性条数','OnTriggerStanceCountDown',count+' − 1',e.stancesLeft);
    record(b,e,'韧性','剩余韧性条数 ≥ 1 · 下一条韧性（单段不跨条推定）','MaxStance ÷ 3',e.tough);
    if(mult==null){b.row(null,'多条韧性 · 未知攻击属性 '+element,0,'pending',rules.source,e.name);return true;}
    const stance=(2+e.tough*3/rules.unit)/4;
    b.hit(u,'break',()=>b.damageBase([['等级击破基数',3767.5535],['1 + 击破特攻',1+u.panel.be],['(2 + '+e.tough+' × 3 ÷ '+rules.unit+') ÷ 4',stance],['属性系数 · '+element,mult]]),'韧性条减少 · 余 '+e.stancesLeft+' 条',{trigger:rules.source+' / StanceCountDown_'+element});
    return true;
  }
  function breakEvent(b,e,event){
    if(event==='OnEndBreak')e.stancesLeft=e.m.stanceCount||1;
    if(event==='OnBeingBreak')e.stancesLeft=0;
    if(event==='OnEnterRedStance'&&e.mods.has('Local_ListenRedStance')){
      e.mods.set('RedStanceState',{name:'RedStanceState',props:{},flags:['RedStance'],layers:1,owner:e.slot});
      record(b,e,'红韧','OnEnterRedStance','0 → 1',1);
    }
    if(event==='OnRedStanceBeingBreak'&&e.mods.has('RedStanceState')){
      const rules=b.db?.encounters?.stanceRules||(typeof require==='function'?require('./encounters.json').stanceRules:null);
      const delay=b.levels?.[200502]?0:rules.redDelay*10000;
      if(delay)b.delayEnemy(delay);
      record(b,e,'行动距离',b.levels?.[200502]?'200502 完整重定向 · 无红韧延后':'RedStanceState / OnRedStanceBeingBreak','10000 × '+(delay/10000),delay);
      e.mods.delete('RedStanceState');
    }
    for(const [key,m] of [...e.mods]){
      for(const [kind,name,v] of m.callbacks?.[event]||[]){
        if(kind==='set'){
          record(b,e,name,key+' / '+event,(e.vars[name]??0)+' → '+v,v);e.vars[name]=v;
        }
        if(kind==='remove'||kind==='expire'){
          const toRemove=kind==='expire'?key:name;
          if(!e.mods.has(toRemove))continue;
          expire(e,toRemove,e.mods.get(toRemove));
          record(b,e,'效果',key+' / '+event,toRemove+' → 解除',0);
        }
      }
    }
  }
  const counterMark='MMonster_W1_Gepard_00_RL_ListenBeingAttacked';
  const controller='MMonster_AML_Minion02_01_RallyHP_Controller_V2';
  const rallyName='MMonster_AML_Minion02_01_RallyHP_V2';
  const strongName=rallyName+'_Strongth';
  function rallyHit(b,u,before,after){
    const control=u.mods?.get(controller),spec=control?.rally;
    if(after<=0){u.mods?.delete(rallyName);u.mods?.delete(controller);return;}
    if(!spec||before<=after)return;
    const prior=u.mods.get(rallyName),old=Number.isFinite(prior?.target)?prior:null;
    // OnAfterBeingHitAll writes a target HP ratio, not an absolute healing amount.
    const target=old?old.target+(1-spec.transfer)*(after-before):after*(1-spec.transfer)+before*spec.transfer;
    const expr=old?old.target+' + (1 − '+spec.transfer+') × ('+after+' − '+before+')':
      after+' × (1 − '+spec.transfer+') + '+before+' × '+spec.transfer;
    u.mods.set(rallyName,{name:rallyName,owner:control.owner,props:{RallyHP:target},layers:1,spec,target});
    record(b,u,'侵蚀回复阈值','OnAfterBeingHitAll · 当前上限的比例',expr,target);
  }
  function recoverRally(b,u){
    const count=u.rallyHits?.size||0;
    if(!count)return;
    u.rallyHits.clear();
    u.mods.delete(strongName);
    const rally=u.mods.get(rallyName);
    if(!rally?.spec||!Number.isFinite(rally.target))return;
    const {spec,target}=rally;
    const before=u.hpFraction??1;
    // MDF_MaxHP_DownScale is the HP scale in the callback. Where no separate scale is exported
    // we evaluate it against the current maximum and expose that assumption in the calculation.
    const gain=count*spec.heal*Math.max(0,target-before);
    const after=Math.min(1,before+gain);
    if(after>before){
      u.hpFraction=after;
      b.row(u,'侵蚀 · 攻击后回复 '+Math.round((after-before)*u.panel.hp),0,'heal',rallyName);
      if(b.record)Object.assign(b.logs.at(-1),{changes:[[u.name,'当前生命',before*u.panel.hp,after*u.panel.hp]],
        ops:[[u.name,'回复','命中不同目标数 × 回复率 × 侵蚀缺口 × 当前生命上限（缩放推定）',count+' × '+spec.heal+' × ('+target+' − '+before+') × '+u.panel.hp,gain*u.panel.hp]]});
    }
    if(after>=target){
      u.mods.delete(rallyName);
      u.mods.set(strongName,{name:strongName,props:{AllDamageTypeAddedRatio:spec.bonus},layers:1});
      record(b,u,'增伤','侵蚀解除后下次攻击',spec.bonus+' × 1',spec.bonus);
    }
  }
  const armorName='MMonster_Heaven_StoneShield',armorController=armorName+'Controller';
  const noEnergy=new Set([1220,1308,1407,1408,1415,1506,1511]);
  function armorLayers(e,spec,level){
    const prior=e.mods.get(armorName)||{name:armorName,owner:e.slot};
    const cap=spec.max+[...e.mods.values()].reduce((n,m)=>n+(m.armorBonus||0),0);
    const layers=Math.min(cap,Math.max(0,level));
    // The damage reduction applies exactly once while any layer is left.
    e.mods.set(armorName,{...prior,cap,layers,props:layers?{AllDamageReduce:spec.reduce}:{},layerProps:[]});
    return layers;
  }
  function selfDamage(b,e,amount,rule,expression){
    const before=e.hp;
    e.hp=Math.max(0,before-amount);
    if(e.hp===0&&e.phase<e.m.phases.length)e.pendingPhase=true;
    record(b,e,'生命',rule,'max(0, '+before+' − ('+expression+'))',e.hp);
    return [e.name,'生命',before,e.hp];
  }
  function evaluateTree(tree,b,e,x,unknown){
    if(typeof tree==='number')return [tree,String(tree)];
    if(typeof tree==='string'){
      let value=e.vars[tree];
      if(['_MaxHP','Owner_MaxHP','MaxHPValue'].includes(tree))value=x.m?x.maxHP:x.panel?.hp;
      if(tree==='MaxBP')value=b.spCap;
      if(tree==='_DamageUpTemp' && value==null){
        if(e.mods.has('Monster_W4_Pollux_00_Strengthen'))unknown.add('玻吕刻斯强化层增伤 · _DamageUpTemp');
        value=0;
      }
      if(!Number.isFinite(value)){unknown.add('未设置数值 · '+tree);return [NaN,tree];}
      return [value,tree+'('+value+')'];
    }
    const [op,a,c]=tree,[l,ls]=evaluateTree(a,b,e,x,unknown),[r,rs]=evaluateTree(c,b,e,x,unknown);
    const n=op==='+'?l+r:op==='-'?l-r:op==='*'?l*r:r!==0?l/r:NaN;
    if(op==='/'&&r===0)unknown.add('公式分母为零 · '+rs);
    return [n,'('+ls+' '+op+' '+rs+')'];
  }
  function special(b,e,s,key,units,v,api){
    const {front,gotHit,hitParts,injure,property,mitigation,unknown}=api;
    if(v.mode==='energy'){
      for(const x of units){
        if(x.m||x.energyLocked||x.side==='Front'&&noEnergy.has(x.aid)||!(x.maxSP>0))continue;
        const [n,expr]=evaluateTree(v.tree,b,e,x,unknown);if(!Number.isFinite(n))continue;
        const before=x.energy,base=v.fn.startsWith('Set')?0:before;
        const scale=v.fn.endsWith('MaxSPRatio')?x.maxSP:1;
        const regen=v.fn.startsWith('Add')&&n>0?x.panel.err:1;
        x.energy=Math.max(0,Math.min(x.maxSP,base+n*scale*regen));
        record(b,x,'能量',s.name+' · ModifySPNew / '+v.fn,'clamp('+base+' + '+expr+' × '+scale+' × '+regen+', 0, '+x.maxSP+')',x.energy);
      }
      if(!units.length)unknown.add('能量目标 · '+key);
      return;
    }
    if(v.mode==='sp'||v.mode==='set'){
      const [n,expr]=evaluateTree(v.tree,b,e,e,unknown);
      if(!Number.isFinite(n))return;
      if(v.mode==='set'){e.vars[v.key]=n;record(b,e,v.key,s.name,expr,n);return;}
      const old=v.fn==='Set'?0:b.sp;
      b.sp=Math.min(b.spCap,Math.max(0,old+n));
      record(b,e,'我方战技点',s.name+' / ModifyTeamBoostPoint','min('+b.spCap+', max(0, '+old+' + '+expr+'))',b.sp);
      return;
    }
    if(v.mode==='readLayer'||v.mode==='property'){
      const x=units[0];
      if(!x){unknown.add('读取变量缺少目标 · '+v.key+' / '+key);return;}
      const val=v.mode==='readLayer'?x.mods?.get(v.name)?.layers||0:
        v.property==='CurrentHP'?(x.m?x.hp:(x.hpFraction??1)*x.panel.hp):
        v.property==='HPRatio'?(x.m?x.hp/x.maxHP:x.hpFraction??1):property(x,v.property);
      e.vars[v.key]=val;
      record(b,e,v.key,s.name,x.name+' · '+(v.name||v.property),val);
      return;
    }
    if(v.mode!=='damage'){unknown.add('未实现参数操作 · '+v.mode);return;}
    if(v.take!=null){
      units=[...units].sort((a,z)=>a.m?a.slot-z.slot:front.indexOf(a)-front.indexOf(z));
      if(v.reverse)units.reverse();
      units=units.slice(0,v.take);
    }
    if(!units.length){unknown.add('特殊伤害无可用目标 · '+key);return;}
    for(const x of units){
      const [rate,rExpr]=evaluateTree(v.ratio,b,e,x,unknown),[flat,fExpr]=evaluateTree(v.fixed,b,e,x,unknown),[split,sExpr]=evaluateTree(v.split,b,e,x,unknown);
      if(![rate,flat,split].every(Number.isFinite))continue;
      const hpBasis=v.base==='ByMaxHP';
      const base=hpBasis?e.maxHP:e.atk*(1+property(e,'AttackAddedRatio'));
      const label=s.name+' · '+v.base+' / '+v.final;
      // DamageValue already contains its per-hit fraction. For example, Pollux Skill05
      // reads remaining HP / 4, / 3, / 2 and / 1 on successive hits, all with split=.25.
      const expr=base+' × '+rExpr+' × '+sExpr+' + '+fExpr;
      const raw=base*rate*split+flat;
      if(raw<0||split<0){unknown.add('负数伤害基数 · '+label);continue;}
      const factors=[[hpBasis?'攻击方生命上限 × 倍率 × 段权重 + 本段固定值':'攻击力 × 倍率 × 段权重 + 本段固定值',raw]];
      const scale=10*(e.level+20);
      if(v.final!=='ByBaseDamage'){
        const def=x.m?x.def*(1+property(x,'DefenceAddedRatio')):x.panel.def;
        const res=x.m?(x.m.res[v.element]||0)+property(x,'AllDamageTypeResistance'):x.stat[v.element+'Resistance']||0;
        const stock=b.affixes.get(4026);
        const buffs=1+property(e,'AllDamageTypeAddedRatio')+(!x.m&&x.cfg.star===1?b.affixes.get(2006)?.[0]||0:0)+(b.steamStacks||0)*(b.affixes.get(4034)?.[0]||0)+(e.breakRage||0)+(stock?stock[0]*Math.min(stock[2],b.invest.stock||0):0);
        factors.push(['防御区',scale/(scale+Math.max(0,def))],['减伤区',x.m?1-x.reduce:x===b.blade?1:Math.max(0,1-(x.panel.reduction||0))],
          ...mitigation(x,x.m&&(x===b.target?b.broken:x.state.broken)),['属性抗性区',Math.max(0,1-res)],['增伤区',buffs],['易伤区',1+property(x,'AllDamageTypeTakenRatio')+(x.m?0:sleepVulnerability(b,x))]);
      }
      let amount=factors.reduce((n,f)=>n*f[1],1);
      if(v.nonlethal){
        const cap=x.m?x.hp-1:(x.hpFraction??1)*x.panel.hp+x.shield-1;
        const effective=Math.min(amount,Math.max(0,cap));
        factors.push(['非致命 · 至少保留 1 生命',amount>0?effective/amount:1]);amount=effective;
      }
      if(!Number.isFinite(amount)){unknown.add('未能取到特殊伤害乘区 · '+label);continue;}
      const idx=b.enemyOps?.length??0;
      record(b,x,'伤害基数',label,expr,raw);
      record(b,x,'分段权重',label,sExpr,split);
      if(x.m){
        const change=selfDamage(b,x,amount,label,factors.map(f=>f[1]).join(' × '));
        b.row(null,label,0,'state',e.name,x.name);
        if(b.record)Object.assign(b.logs.at(-1),{changes:[change],formula:{factors,result:amount,origin:label},ops:b.enemyOps.slice(idx)});
        continue;
      }
      const start=b.logs.length;
      const guard=front.find(u=>u!==x&&b.lights.get(u.id)?.id===100410);
      const share=guard?b.lights.get(guard.id).params[1]:0;
      if(amount>0){
        injure(b,x,amount*(1-share),[...factors,['本人承担比例',1-share]]);
        if(share)injure(b,guard,amount*share,[...factors,['分摊比例',share]]);
      }
      gotHit.set(x,(gotHit.get(x)||0)+v.energy*s.energy);
      if(b.record){
        if(!hitParts.has(x))hitParts.set(x,[]);
        hitParts.get(x).push(v.energy);
        for(const packet of b.logs.slice(start))if(packet.kind==='incoming'){
          packet.formula.origin=e.name+' · '+label+' → '+x.name;
          packet.ops=b.enemyOps.slice(idx,idx+2).concat(packet.ops||[]);
        }
      }
    }
  }
  function flushArmor(b,{setDistance,readState}){
    const actions=b.armorActions;
    if(!actions?.length)return;
    b.armorActions=[];
    for(const {e,source,phase} of actions){
      const spec=e.mods.get(armorController)?.armor,mod=e.mods.get(armorName);
      if(!spec||!mod||e.phase!==phase)continue;
      const index=b.enemyOps?.length||0,before=mod.layers;
      const layers=armorLayers(e,spec,before-1);
      const changes=[[e.name,'战甲层数',before,layers]];
      const rule=armorController+' / OnAfterBeingAttacked';
      record(b,e,'战甲层数',rule,'max(0, '+before+' − 1)',layers);
      if(before===1){
        if(source.maxSP>0&&!source.energyLocked&&!(source.side==='Front'&&noEnergy.has(source.aid))){
          const old=source.energy;
          source.energy=Math.min(source.maxSP,old+source.maxSP*spec.energy);
          record(b,source,'能量','战甲破坏 · ModifySPNew / AddMaxSPRatio','min('+source.maxSP+', '+old+' + '+source.maxSP+' × '+spec.energy+')',source.energy);
          changes.push([source.name,'能量',old,source.energy]);
        }
        if(e.hp>0){
          const dist=readState(b,e,'foeDist'),next=dist+10000*spec.delay;
          setDistance(b,e,next,'战甲破坏 · 行动延后');
          record(b,e,'行动距离','战甲破坏 · ModifyActionDelay',dist+' + 10000 × '+spec.delay,next);
          changes.push([e.name,'行动距离',dist,next]);
        }
      }
      if(layers===0 && e.hp>0){
        const rate=before===1?spec.loss:spec.extra;
        changes.push(selfDamage(b,e,e.maxHP*rate,'战甲 · 虚数自伤 ByMaxHP / ByBaseDamage',e.maxHP+' × '+rate));
      }
      b.row(null,before===1?'战甲破坏 · 自伤与行动延后':before?'战甲 · 剩余 '+layers+' 层':'战甲已破 · 追加自伤',0,'state',rule+' · '+source.name,e.name);
      if(b.record)Object.assign(b.logs.at(-1),{changes,ops:b.enemyOps.slice(index)});
    }
  }
  function endTurn(b,e){
    const rise=e?.mods?.get('Monster_W4_Pollux_00_Strengthen')?.pollux;
    if(rise&&e.hp>0&&Number.isFinite(rise.speed)&&Number.isFinite(rise.damage)){
      const speed='Monster_W4_Pollux_00_Strengthen_SpeedAdded',dmg='Monster_W1_CocoliaP1_00_RL_DamageUp';
      const prior=e.mods.get(speed)?.props.SpeedAddedRatio||0;
      e.mods.set(speed,{name:speed,layers:1,props:{SpeedAddedRatio:prior+rise.speed}});
      record(b,e,'速度加成','强化 / OnPhase2',prior+' + '+rise.speed,prior+rise.speed);
      if(rise.damage){
        e.vars._DamageUpTemp=(e.vars._DamageUpTemp||0)+rise.damage;
        e.mods.set(dmg,{name:dmg,layers:1,props:{AllDamageTypeAddedRatio:e.vars._DamageUpTemp}});
        record(b,e,'增伤','强化 / OnPhase2 · _DamageUpTemp',(e.vars._DamageUpTemp-rise.damage)+' + '+rise.damage,e.vars._DamageUpTemp);
      }
    }
    const spec=e?.mods?.get(armorController)?.armor;
    if(!spec||e.hp<=0||b.broken||e.mods.has('OneMore')||e.mods.has('Monster_W4_Nikadory_00_EnhanceShield'))return;
    if([...e.mods.values()].some(m=>m.flags?.some(f=>['DisableAction','STAT_CTRL','Break'].includes(f))))return;
    const before=e.mods.get(armorName)?.layers??0,after=armorLayers(e,spec,Infinity);
    if(before===after)return;
    record(b,e,'战甲层数','OnPhase2 · 无控制、击破或追加行动，战甲回满',before+' → '+after,after);
    b.row(null,'战甲恢复至 '+after+' 层',0,'state',armorController+' / OnPhase2',e.name);
    if(b.record)Object.assign(b.logs.at(-1),{changes:[[e.name,'战甲层数',before,after]],ops:b.enemyOps.slice(-1)});
  }
  function wasHit(b,e,source,kind){
    if(!source)return;
    if(e.mods.has(armorController)&&['basic','skill','ult','ultimate','follow','attack'].includes(kind)){
      const list=b.armorActions??=[];
      // All hit packets belonging to one attack consume one layer, including blast hits.
      if(!list.some(a=>a.e===e&&a.source===source&&a.kind===kind&&a.phase===e.phase))
        list.push({e,source,phase:e.phase,kind});
    }
    if(source.side!=='Front')return;
    // OnAfterBeingAttacked requires a real attack from a front unit. Ongoing damage,
    // break packets, copied damage and board events are not new attacks.
    if(!['basic','skill','ult','ultimate','follow','attack'].includes(kind))return;
    if(source.mods?.has(rallyName)||source.mods?.has(strongName)){
      (source.rallyHits??=new Set()).add(e.slot);
      (b.rallyActors??=new Set()).add(source);
    }
    if(!e.mods.has(counterMark)||e.vars.ReturnAttackCounter)return;
    e.vars.ReturnAttackCounter=1;
    record(b,e,'ReturnAttackCounter','OnAfterBeingAttacked · '+source.name,'0 → 1',1);
    e.counterQueued={source,phase:e.phase};
  }
  function flushCounters(b,{bind,performSkill,readState}){
    for(const u of b.rallyActors||[])recoverRally(b,u);
    b.rallyActors?.clear();
    for(const e of b.enemies||[]){
      if(!e.counterQueued)continue;
      const {source,phase}=e.counterQueued;e.counterQueued=null;
      if(e.hp<=0||e.phase!==phase||b.cutInSkip||!e.mods.has(counterMark))continue;
      const interrupted=readState(b,e,'broken')||readState(b,e,'debuff')?.has('秘技冻结')||[...e.mods.values()].some(m=>m.flags?.some(f=>['DisableAction','STAT_CTRL','Break'].includes(f)));
      if(interrupted){b.row(null,'杰帕德反击取消 · 击破或控制',0,'state',counterMark,e.name);continue;}
      const s=e.m.skills.find(v=>v.entry.includes('Monster_W1_Gepard_00_RL_Skill07_Insert'));
      if(!s){b.row(null,'杰帕德反击入口未导出',0,'pending',counterMark,e.name);continue;}
      bind(b,e);performSkill(b,e,s,'反击 · '+source.name,null,true,source);
    }
  }
  function apply(b,x,owner,effect,value,helpers){
    const {property}=helpers,mods=x.mods??=new Map();
    let key=value.name,previous=mods.get(key);
    if(effect==='remove'){
      for(const [k,m] of [...mods])if(m.name===key && (!value.own||m.owner===owner.slot)){
        if(mods.has(k))expire(x,k,m);
        else if(mods.get(key)===m)expire(x,key,m);
      }
      return true;
    }
    if(effect!=='modifier')return false;
    if(value.armor){
      const n=armorLayers(x,value.armor,Infinity);
      record(b,x,'战甲层数',value.name+' / OnStack','最大层数 '+value.armor.max,n);
    }
    if(value.name===rallyName&&!Number.isFinite(value.props?.RallyHP)){
      b.row(null,'侵蚀阈值的动态来源未导出 · 保留原状态',0,'pending',owner.name,x.name);
      return true;
    }
    const phase=value.phase1;
    if(!x.m && x.panel && value.chance!=null){
      const hit=(owner.ehr||0)+property(owner,'StatusProbabilityBase');
      const resistance=x.stat?.StatusResistanceBase??x.panel.resist??0;
      const control=value.flags?.includes('STAT_CTRL')?x.stat?.ControlResistanceBase||0:0;
      const prob=clamp(value.chance*(1+hit)*(1-resistance)*(1-control));
      const p=prob>0 && prob<1?draw(b):0;
      record(b,x,'状态命中',value.name+' · '+(p<prob?'命中':'未命中')+'，抽样 '+p,'clamp('+value.chance+' × (1 + '+hit+') × (1 − '+resistance+') × (1 − '+control+'), 0, 1)',prob);
      if(p>=prob)return true;
    }
    if(value.stacking==='ReplaceByCaster' && previous && previous.owner!==owner.slot && phase){
      key=value.name+'@'+owner.slot;
      previous=mods.get(key);
    }
    if(value.callbacks)for(const event of previous?['OnStack']:['OnCreate','OnStack']){
      for(const [kind,k,v] of value.callbacks[event]||[]){
        if(kind==='set'&&x.vars){
          record(b,x,k,value.name+' · '+event,(x.vars[k]??0)+' → '+v,v);
          x.vars[k]=v;
        }
        if(kind==='delay')distance(b,[x],'addDistance',k,helpers);
      }
    }
    if(!phase || x.m || !x.panel)return false;
    if(phase.atkRatio===null || phase.hpRatio===null || phase.heal===null || !phase.permanent&&!Number.isFinite(value.life)){
      b.row(null,'状态参数不完整 · '+value.name,0,'pending',owner.name,x.name);return true;
    }
    const layers=value.stack==null?1:Math.min(value.cap??previous?.cap??Infinity,(previous?.layers??0)+value.stack);
    if(layers<=0){if(previous)expire(x,key,previous);return true;}
    const stock=b.affixes.get(4026),buff=1+property(owner,'AllDamageTypeAddedRatio')+(x.cfg.star===1?b.affixes.get(2006)?.[0]||0:0)+(b.steamStacks||0)*(b.affixes.get(4034)?.[0]||0)+(owner.breakRage||0)+(stock?stock[0]*Math.min(stock[2],b.invest.stock||0):0);
    const snapshot={name:owner.name,level:owner.level,atk:owner.atk*(1+property(owner,'AttackAddedRatio')),def:owner.def*(1+property(owner,'DefenceAddedRatio')),buff};
    mods.set(key,{...value,props:{...value.props},owner:owner.slot,appliedAt:b.turnSerial,layers,snapshot,extraHits:0});
    record(b,x,'效果',phase.label+' · '+value.name+' · '+(value.life==null?'持续至移除':value.life+' 回合'),'min('+(value.cap??'∞')+', '+(previous?.layers??0)+' + '+(value.stack??1)+')',layers);
    return true;
  }
  function afterAttack(b,u){
    if(u.mods?.get(controller)?.rally)u.mods.delete(controller);
    for(const [key,m] of [...(u.mods||[])]){
      if(!m.phase1 || m.appliedAt===b.turnSerial)continue;
      if(m.name==='MCommon_CTRL_Sleep'){
        const e=b.target;
        if(e?.mods?.has('MMonster_W3_Figure_00_RLElite_BreakController')&&!e.mods.has('Monster_W3_FigureBoss_00_Common_Basic')&&e.m.tags.includes(-231967306))continue;
        expire(u,key,m);record(b,u,'效果','睡眠 · 受攻击后解除','1 → 0',0);
      }
      if(m.name==='MCommon_Entangle')m.extraHits=Math.min(4,m.extraHits+1);
    }
  }
  function sleepVulnerability(b,u){
    return [...(u.mods?.values()||[])].reduce((v,m)=>v+(m.appliedAt!==b.turnSerial?m.phase1?.vul||0:0),0);
  }
  function phase1(b,u,{injure,penalty,property,mitigation}){
    let act=true;
    const entries=[...(u.mods||[])].filter(([,m])=>m.phase1);
    if(!entries.length)return act;
    b.lethalTargets=new Set();
    for(const [key,m] of entries){
      if(!u.mods.has(key))continue;
      const f=m.phase1,s=m.snapshot,source=s.name+' · '+f.label+' · '+m.name+' / OnPhase1';
      if(f.element){
        const startHP=u.hpFraction??1,hpBuff=1+startHP*(f.currentBonus||0);
        const atkTerm=s.atk*(f.atkRatio||0)*(f.atkRatioPerLayer?m.layers:1)*(1+m.extraHits)*hpBuff;
        const defTerm=(s.def||0)*(f.defRatio||0)*(f.defRatioPerLayer?m.layers:1);
        const flat=(f.flat||0)*(f.flatPerLayer?m.layers:1);
        const base=f.hpRatio==null?atkTerm+defTerm+flat:Math.min(u.panel.hp*f.hpRatio,f.atkCap==null?Infinity:s.atk*f.atkCap)*m.layers;
        const scale=10*(s.level+20),def=scale/(scale+Math.max(0,u.panel.def));
        const factors=[[source,base],['防御区',def],['受到伤害减免',u===b.blade?1:Math.max(0,1-(u.panel.reduction||0))],...mitigation(u),['属性抗性区',Math.max(0,1-(u.stat[f.element+'Resistance']||0))],['敌方增伤快照',s.buff],['目标易伤',1+property(u,'AllDamageTypeTakenRatio')]];
        const start=b.logs.length;
        const raw=factors.reduce((v,f)=>v*f[1],1);
        if(f.nonlethal&&raw>0)factors.push(['非致命 · 至少保留 1 生命',clamp(((u.hpFraction??1)*u.panel.hp+u.shield-1)/raw)]);
        injure(b,u,factors.reduce((v,f)=>v*f[1],1),factors);
        if(b.record){
          const row=b.logs.slice(start).find(v=>v.kind==='incoming');
          if(row){
            const formula=f.hpRatio==null?s.atk+' × '+(f.atkRatio||0)+' × '+(f.atkRatioPerLayer?m.layers:1)+' × '+(1+m.extraHits)+' × '+hpBuff+' + '+defTerm+' + '+flat:
              'min('+u.panel.hp+' × '+f.hpRatio+', '+(f.atkCap==null?'∞':s.atk+' × '+f.atkCap)+') × '+m.layers;
            row.ops.unshift([u.name,'状态伤害基数',source,formula,base],[u.name,'防御区','攻击方等级和当前防御',scale+' ÷ ('+scale+' + '+u.panel.def+')',def]);
            if(f.currentBonus)row.ops.unshift([u.name,'当前生命比例加成',source,'1 + '+startHP+' × '+f.currentBonus,hpBuff]);
            row.label=f.label+' · '+row.label;row.trigger=s.name;row.formula.origin=source;
          }
        }
      }
      if(f.heal>0){
        const before=(u.hpFraction??1)*u.panel.hp,after=Math.min(u.panel.hp,before+u.panel.hp*f.heal);
        u.hpFraction=after/u.panel.hp;b.row(u,'睡眠 · 回合初回复 '+Math.round(after-before),0,'heal',source);
        if(b.record)Object.assign(b.logs.at(-1),{changes:[[u.name,'当前生命',before,after]],ops:[[u.name,'当前生命',source,'min('+u.panel.hp+', '+before+' + '+u.panel.hp+' × '+f.heal+')',after]]});
      }
      if(f.delayCost!=null){u.dist=10000*f.delayCost;b.turnOrder.distance(u,u.dist,source);}
      // Confine and Entangle expire in ModifierPhase1End before the action check.
      if(m.name==='MCommon_CTRL_Frozen'||m.name==='MCommon_CTRL_Sleep'||m.name==='MCommon_Confine'&&m.life>1||m.name==='MCommon_Entangle'&&m.life>1){
        act=false;b.row(u,f.label+' · 跳过自然行动',0,'affix',source);
      }
      if(m.life!=null&&--m.life<=0)expire(u,key,m);
      if(b.lethalTargets.has(u)){penalty(b,u);return false;}
    }
    return act;
  }
  return {apply,expire,phase1,afterAttack,distance,retarget,condition,sleepVulnerability,breakEvent,wasHit,flushCounters,draw,nextStance,rallyHit,flushArmor,endTurn,special};
})();
if(typeof module!=='undefined')module.exports=EnemyEffects;
