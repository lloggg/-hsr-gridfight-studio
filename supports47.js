// GridFight S2. Sparkle's advanced base kit and season-specific ultimate use
// separate auras. Tribbie's backline kit is a battle event, not a speed clock.
const Supports47=(()=>{
  const height=b=>b.levels[100902]?.params[0]||0;
  const active=(u,end)=>(u.lc.finished||0)<(end||0);
  function setup(b){
    const v=b.sparkle=b.find(1306);
    if(v){
      b.spCap+=b.p(v,"SkillP01",0)+Number(v.cfg.eid>=4);
      v.speedEnd=b.rank(v,1,2);
      v.mirages=0;
    }
  }
  function stats(b,u,add,st){
    const v=b.sparkle;
    if(!v)return;
    const p=v.r.trial.talents.Point08.params;
    add(st,{AttackAddedRatio:p[0]+(active(u,u.cipherEnd)?b.rank(v,1,0):0)});
    if(u===v&&active(v,v.speedEnd))add(st,{SpeedAddedRatio:b.rank(v,1,1)});
    if(active(u,u.sparkleCdEnd))add(st,{AllDamageTypePenetrate:p[1]});
  }
  function spend(b,u,n,lc){
    const v=b.sparkle;
    if(!v||n<=0)return;
    const p=v.modes.SkillP01.params;
    v.mirages=Math.min(p[3],(active(v,v.haloEnd)?v.mirages:0)+n);
    v.haloEnd=(v.lc.finished||0)+p[2];
    if(active(u,u.sparkleCdEnd))lc.energy(v,n*v.r.trial.talents.Point06.params[1]);
    if(n>=v.r.trial.talents.Point07.params[0])v.freeSkill=true;
    b.row(v,"幻相 · "+v.mirages+" 层",0,"buff",u.name+" 消耗 "+n+" 点战技点");
  }
  function sparkleAction(b,u,v,kind,lc){
    const p=u.modes.Skill03.params;
    if(kind==="skill"&&v){
      const a=u.modes.Skill02.params;
      u.speedEnd=(u.lc.finished||0)+b.rank(u,1,2);
      const cd=u.panel.cd*(a[0]+b.rank(u,6,0))+a[1];
      for(const member of b.u)if(member===v||u.cfg.eid>=6&&active(member,member.cipherEnd)){
        member.sparkleCd=cd;member.sparkleCdEnd=(member.lc.finished||0)+a[2];
      }
      if(v!==u)b.advance(v,a[3],u.modes.Skill02.name,u);
    }else if(kind==="ult"){
      const n=p[1]+Number(u.cfg.eid>=4);
      b.sparkleSp=Math.min(p[4],(b.sparkleSp||0)+Math.max(0,b.sp+n-b.spCap));
      b.sp=Math.min(b.spCap,b.sp+n);
      if(u.coneId===23021){u.lc.sparks+=n;if(u.lc.sparks>=u.coneParams[3]){u.lc.sparks=0;u.lc.mask=(u.lc.finished||0)+u.coneParams[2];}}
      const source=u.cfg.eid>=6&&b.u.find(x=>active(x,x.sparkleCdEnd));
      for(const member of b.u){
        member.cipherEnd=(member.lc.finished||0)+p[3];
        if(source){member.sparkleCd=source.sparkleCd;member.sparkleCdEnd=(member.lc.finished||0)+u.modes.Skill02.params[2];}
      }
      u.riddleEnd=(u.lc.finished||0)+p[7];
      if(b.u.some(x=>x.modes.Skill04||b.list(x,"200702").length))b.addPunch(p[8]);
      b.row(u,"谜语 · 敌方易伤 +"+Math.round((p[5]+p[6]*height(b))*100)+"%",0,"buff","基础 "+p[5]+" + 身高 "+height(b)+" × "+p[6]);
    }else if(kind==="basic")lc.energy(u,u.r.trial.talents.Point06.params[0]);
    b.statsDirty=true;
  }
  function targetStats(b,u){
    const v=b.sparkle,t=b.tribbie;
    let def=t&&(t.side==="Back"||t.turns<(t.oracleUntil||0))?b.rank(t,4,0):0;
    let halo=0,riddle=0;
    if(v){
      const p=v.modes.Skill03.params;
      if(active(v,v.riddleEnd))riddle=p[5]+p[6]*height(b);
      if(active(v,v.haloEnd)){
        halo=v.mirages*(b.p(v,"SkillP01",1)+(u&&active(u,u.cipherEnd)?p[2]:0));
        def+=v.mirages*b.rank(v,2,0);
      }
    }
    return {def,halo,riddle};
  }
  function randomHit(b,fn){
    const alive=b.enemies?.filter(x=>x.hp>0);
    if(!alive)return fn();
    if(!alive.length)return;
    if(alive.length>1)b.bounceRng=(Math.imul(1664525,b.bounceRng)+1013904223)>>>0;
    b.targets("all",fn,[alive[Math.floor(b.bounceRng/4294967296*alive.length)]]);
  }
  // BattleEvent_GridFight_S2_Tribbie_00_Ability: Basic opens with Skill02.
  // Both auras have LifeTime -1 in the backline event. Its Skill03 params
  // 4–7 are energy coefficients, not a field duration.
  function openTribbie(b,lc){
    const v=b.tribbie;
    if(!v)return;
    const back=v.side==="Back";
    if(back)v.oracleUntil=Infinity;
    const n=back?b.p(v,"Skill03",6):v.r.trial.talents.Point08.params[0];
    lc.energy(v,n);
    b.row(v,back?"开场 · 神启":"岔路旁的小石子？",0,"buff","基础回能 "+n+(back?" · 常驻神启":""));
    b.panels();
  }
  function tribbieAttack(b,v,ult,lc){
    const back=v.side==="Back",key=ult?"Skill03":"SkillP01",kind=ult?"ult":"follow";
    const s=v.modes[key],p=v.modes.SkillPC01.params;
    const hit=(label,rate,stance)=>{
      b.hit(v,kind,()=>b.damageBase([["生命上限",v.panel.hp],["技能倍率",rate]]),label);
      if(stance)b.toughness(v,stance,kind);
    };
    if(ult){
      v.fieldUntil=back?Infinity:v.turns+s.params[3];
      b.tribbieUsed.clear();
      b.rocket=Math.min(p[1],b.rocket+b.p(v,"SkillP01",1));
      b.panels();
    }
    b.targets("all",()=>hit(ult?"缇宝 · 终结技":"缇宝 · 追加攻击",s.params[0],s.stance[1]));
    if(ult)return;
    const n=Math.floor(b.rocket/p[2]);
    b.rocket=0;
    for(let i=0;i<n;i++)randomHit(b,()=>hit("火箭零件",p[3],0));
    lc.energy(v,back?b.p(v,"Skill03",3):s.sp);
  }
  function afterAttack(b,u,kind,lc){
    const v=b.tribbie,back=v.side==="Back",n=b.attackTargets?.size||0;
    if(!n)return;
    const field=v.turns<(v.fieldUntil||0),p=v.modes.Skill03.params;
    b.rocket=Math.min(b.p(v,"SkillPC01",1),b.rocket+b.p(v,"SkillPC01",0));
    if(v!==u&&(!back||u.side==="Front")){
      const base=back?p[4]+n*p[5]:n*v.r.trial.talents.Point08.params[1];
      lc.energy(v,base);
      if(b.record)b.row(v,"命中 "+n+" 名敌人 · 基础回能 "+base,0,"energy",u.name);
    }
    if(field){
      const target=[...b.attackTargets].filter(x=>x&&x.hp>0).sort((a,c)=>c.hp-a.hp)[0];
      const count=n+b.rank(v,2,1)+(u===v&&kind==="follow"&&b.cyrene?.poems.has(v.id)?b.cyrene.pet.SkillCY03.params[0]:0);
      if(!b.enemies||target)b.targets("all",()=>{
        for(let i=0;i<count;i++)b.hit(v,"additional",()=>b.damageBase([["生命上限",v.panel.hp],["结界倍率",p[2]],["星魂二倍率",b.rank(v,2,0)||1]]),"缇宝结界附加伤害",{trigger:u.name});
        if(b.rank(v,1,0)&&b.tribbieRecorded>0)b.hit(v,"true",()=>b.damageBase([["本次攻击记录",b.tribbieRecorded],["星魂一倍率",b.rank(v,1,0)]]),"缇宝 · 拾起砂糖的祭典",{trigger:u.name});
      },[target]);
    }
    if(u===v&&kind==="follow"){
      const trace=v.r.trial.talents.Point06.params;
      v.tribbieStacks=Math.min(back?b.p(v,"SkillP01",3):trace[1],(v.turns<(v.tribbieEnd||0)?v.tribbieStacks:0)+1);
      v.tribbieEnd=back?Infinity:v.turns+trace[2];
      b.statsDirty=true;
    }
  }
  // StageAbility_GridFight_S2_Yunli_00_PassiveSkill01 -> OnListenAfterAttackEnd.
  // One callback per attack, even if it has multiple hits or targets.
  function openYunli(b){
    const u=b.yunli;
    if(u?.side!=="Back")return;
    u.edge=b.p(u,"SkillP01",2);u.edgeQueue=[];
    b.row(u,"锋还 · 开场 "+u.edge+" 层",0,"buff");
  }
  function yunliEnergy(b,actor,lc,source){
    const u=b.yunli,i=!actor?2:actor.side==="Front"?0:1;
    if(u?.side!=="Back"||u===actor)return;
    const n=b.p(u,"Skill03",i)+b.rank(u,6,i+2),old=u.energy;
    lc.energy(u,n);
    if(!actor&&b.record)b.row(u,"敌方攻击 · 基础回能 "+n+"（实际 +"+Number((u.energy-old).toFixed(3))+"）",0,"energy",source);
  }
  function yunliCounter(b,attacker,lc,name){
    const u=b.yunli;
    if(u?.side!=="Back")return;
    yunliEnergy(b,null,lc,name);
    if(!u.edge)return;
    u.edge--;u.edgeQueue.push({attacker,name});
    b.row(u,"锋还 · 消耗 1 层，剩余 "+u.edge+" 层",0,"buff",name);
    b.cast(u,"锋还追击");
  }
  function yunliStrike(b,u,ult){
    const s=u.modes[ult?"Skill03":"SkillP01"],p=s.params;
    const kind=ult?"ult":"follow",entry=ult?null:u.edgeQueue.shift();
    const label=ult?"勘破·灭":"锋还反击",index=ult?4:0;
    const opts={counter:true,trigger:entry?.name||s.name,ignore:b.rank(u,2,0),
      origin:ult?"4.7 Yunli Skill03_SuperCounter · Insert 同时视为 Ultra":"4.7 Yunli Counter_Phase02 · Insert"};
    const hit=(name,rate,weight,stance)=>{
      if(b.target?.hp<=0)return;
      b.hit(u,kind,()=>b.damageBase([["云璃攻击力",u.panel.atk],["技能倍率",rate],["命中段权重",weight]]),name,opts);
      b.toughness(u,stance*weight,kind);
    };
    const blast=()=>{
      const roster=b.enemies?.filter(e=>e.hp>0);
      const weights=ult?[.12,.12,.12,.12,.12,.12,.12,.16]:[1];
      for(const weight of weights)b.targets("blast",main=>hit(label+(main?" · 主目标":" · 相邻"),p[index+Number(!main)],weight,s.stance[main?0:2]),roster);
    };
    if(ult){
      u.energy=0;
      u.edge=Math.min(b.p(u,"SkillP01",3),u.edge+p[3]);
      u.follow++;u.lastFollow=u.turns;
      b.row(u,"勘破·灭 · 锋还至 "+u.edge+" 层",0,"buff");
      blast();
      for(let i=0;i<p[6]+b.rank(u,1,0);i++)randomHit(b,()=>hit("勘破·灭 · 弹射",p[7],1,s.stance[0]*.25));
    }else if(entry?.attacker?.hp>0&&b.enemies.includes(entry.attacker))b.targets("all",blast,[entry.attacker]);
    else randomHit(b,blast);
  }
  return {height,setup,stats,spend,sparkleAction,targetStats,openTribbie,tribbieAttack,afterAttack,randomHit,
    openYunli,yunliEnergy,yunliCounter,yunliStrike};
})();
if(typeof module!=="undefined")module.exports=Supports47;
