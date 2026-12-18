/* Event-driven light cone abilities in the single, continuously living target battle. */
const LightCones = (() => {
  const limits = {
    20001:"治疗量依赖实际治疗事件。",20010:"木桩未模拟通用生命损失与治疗。",20017:"木桩未模拟通用生命损失与治疗。",
    20023:"阿哈时刻的独立行动尚未接入。",20024:"笑点并未完整调度。",21000:"常驻回能效率已计，终结技治疗待校准。",
    21002:"木桩未逐段扣除生命，全抗的生存收益待校准。",21009:"已计仇恨，木桩实际扣血待校准。",
    21014:"治疗转化依赖完整治疗流程。",21023:"治疗与承伤依赖完整生存流程。",21028:"普攻及战技群体治疗待校准。",
    21035:"普攻自疗依赖完整生存流程。",21037:"期望暴击模型未逐段抽样好运层数。",21038:"尚未逐段记录实际损血。",21024:"以木桩受击记录代替实际受伤事件。",
    21031:"驱散需要可驱散的敌方增益。",21050:"我方目标忆灵技分支待校准。",21054:"忆灵治疗量待校准。",
    21064:"欢愉技易伤待接入完整阿哈时刻。",21065:"欢愉技叠层待接入完整阿哈时刻。",21066:"欢愉技无视防御待接入完整阿哈时刻。",
    22001:"战技后的治疗量待校准。",22003:"实际损血、治疗和暴伤刷新待校准。",23002:"受击增伤已计，实际回复待校准。",
    23003:"友方终结技按本季技能目标识别，下一行动按角色自然回合判定。",
    23009:"受击、主动耗血与治疗转耗血已接入，多段攻击中的失效时点仍待核验。",23011:"持续增伤依赖完整扣血与波次治疗事件。",23012:"未逐段抽样非暴击。",
    23013:"记录实际治疗量及转化附伤待校准。",23014:"队友受击及接入生命消耗事件的技能可叠月蚀。",
    23017:"已计终结技触发的最低生命比例治疗及叠攻，其他角色的主动治疗覆盖仍有限。",23021:"已计开场及普攻回点，特殊技能的回点待校准。",23023:"追击易伤及已接入授盾事件的暴伤已计。",
    23039:"本次消耗按模型当前生命结算。木桩普攻仅触发受击回能。",23040:"忆灵消失拉条已计，实际损血给的无视防御待校准。",
    23042:"全队扣血、受支持忆灵的附伤及易伤已计；忆灵独立属性尚未全部复原。",23047:"魂迷按已建模且可定位施加者的负面状态计数。",
    23049:"仅已调度的忆灵能触发夜色与消失回能。",23051:"卫戍增伤已计，实际治疗待校准。",
    23052:"忆灵技的敌我目标判定待逐技能校准。",23053:"已计战技点上限，完整欢愉回合与推流待校准。",23055:"对友方全体施放的欢愉技待校准。",
    23057:"欢愉技、笑点与自选目标终结技待校准。",23058:"回能效率已计，欢愉技易伤待校准。",
    23060:"已计无视防御、助战回能、启航叠层与助战及终结技增伤。队友特殊追加助战的完整次数待校准。",23061:"同一回合累计消耗四点战技点的特殊轮转待校准。",
    23064:"已计开局回点，不同欢愉技的识别待校准。",23065:"基础速度、对其他单体施放战技后的全队无视防御已计。笑点尚未接入完整阿哈时刻。",
    24002:"木桩未逐段扣血及消耗护盾。"
  };
  const add=(st,k,v)=>{st[k]=(st[k]||0)+v;};
  const gaugeExempt=new Set([1220,1308,1407,1408,1415,1506,1511]);
  const energy=(u,n,fixed=false)=>{if(u.maxSP && !(u.side==="Front" && gaugeExempt.has(u.aid))) u.energy=Math.min(u.maxSP,u.energy+n*(fixed?1:(u.panel.err||1)));};
  const advance=(b,u,rate,source)=>b.advance(u,rate,source,b.coneActor);
  const turns=u=>u.lc.finished||0;
  const active=(u,key)=>turns(u)<(u.lc[key]||0);
  const buff=(u,key,n)=>{u.lc[key]=turns(u)+n;};
  const petPresent=(b,u)=>u.r.path==="Memory" && (b.petDist.has(u.id)||!!u.petHere);
  const allyBuff=(b,owner,key,n)=>{for(const u of b.u)buff(u,key+owner.id,n);};
  function random(b) {
    b.coneRng=(Math.imul(1664525,b.coneRng??b.o.seed)+1013904223)>>>0;
    return b.coneRng/4294967296;
  }
  function drawCloud(b,u) {
    const allowed=[0,1,2].filter(i=>i!==u.lc.cloud);
    u.lc.cloud=allowed[Math.floor(random(b)*allowed.length)];
  }
  function init(b) {
    b.coneUsers=b.u.filter(u=>u.coneId);
    b.spCap=5+Math.max(0,...b.coneUsers.filter(u=>u.coneId===23053).map(u=>Math.min(u.coneParams[2],b.u.filter(v=>v.r.path==="Elation").length*u.coneParams[1])));
    for(const u of b.coneUsers){
      const p=u.coneParams;
      if(u.coneId===21032)drawCloud(b,u);
      if(u.coneId===23021)buff(u,"mask",p[5]);
      if(u.coneId===23038)buff(u,"oracle",p[5]);
      if(u.coneId===23054)buff(u,"fortune",p[3]);
      if(u.coneId===23056)buff(u,"shadow",p[2]);
      if(u.coneId===23062)buff(u,"king",p[3]);
      if(u.coneId===23063)buff(u,"voice",p[3]);
    }
  }
  function opening(b) {
    const uniqueEnergy=Math.max(0,...b.coneUsers.filter(u=>u.coneId===23019).map(u=>u.coneParams[4]));
    for(const v of b.u)energy(v,uniqueEnergy,true);
    for(const u of b.coneUsers){const p=u.coneParams;
      switch(u.coneId){
        case 20008: for(const v of b.u)energy(v,p[0],true);break;
        case 20021: if(petPresent(b,u)) summon(b,u,false);break;
        case 21013: energy(u,p[1],true);break;
        case 23033: energy(u,p[1],true);break;
        case 23038: energy(u,p[4]);break;
        case 23050: u.lc.breakAlly=b.u.filter(v=>v!==u).sort((a,z)=>z.panel.be-a.panel.be)[0]?.id;break;
        case 23054: energy(u,p[5],true);break;
        case 23063: advance(b,u,p[1],u.coneName);break;
        case 23064: b.sp=Math.min(b.spCap,b.sp+1);break;
      }
    }
  }
  function stats(b,u,st) {
    const p=u.coneParams, id=u.coneId, life=u.hpFraction??1;
    switch(id) {
      case 20000: if(turns(u)<p[1])add(st,"CriticalChanceBase",p[0]);break;
      case 20003: if(life<p[1])add(st,"DefenceAddedRatio",p[2]);break;
      case 20004: if(turns(u)<p[1])add(st,"StatusProbabilityBase",p[0]);break;
      case 20016: if(life<p[0])add(st,"CriticalChanceBase",p[1]);break;
      case 20020: if(active(u,"ultAtk"))add(st,"AttackAddedRatio",p[0]);break;
      case 20022: add(st,"AllDamageTypeAddedRatio",p[0]*(u.lc.memory||0));break;
      case 21024: if(!active(u,"lostBonus")){add(st,"SpeedAddedRatio",p[0]);add(st,"AllDamageTypeAddedRatio",p[1]);}break;
      case 21034: add(st,"AllDamageTypeAddedRatio",Math.min(u.maxSP,p[1])*p[0]);break;
      case 21041: if((st.StatusProbabilityBase||0)>=p[3])add(st,"AttackAddedRatio",p[4]);if(active(u,"trick"))add(st,"AllDamageTypeAddedRatio",(u.lc.tricks||0)*p[0]);break;
      case 21052: if(petPresent(b,u))add(st,"AllDamageTypeAddedRatio",p[1]);break;
      case 22008: if(active(u,"followCd"))add(st,"CriticalDamageBase",(u.lc.followStacks||0)*p[1]);break;
      case 22009: add(st,"CriticalDamageBase",p[0]*b.u.filter(v=>v.r.path==="Elation").length+(b.u.some(v=>v.aid===1511)?p[1]:0));break;
      case 23000: add(st,"AttackAddedRatio",p[1]);if(active(u,"enemyBroken"))add(st,"AllDamageTypeAddedRatio",p[0]);break;
      case 23002: if(active(u,"hitBuff"))add(st,"AllDamageTypeAddedRatio",p[2]);break;
      case 23004: if(lcSkill(u)){add(st,"StatusProbabilityBase",p[1]);add(st,"AttackAddedRatio",p[2]);}break;
      case 23005: if(active(u,"hitBuff"))add(st,"DefenceAddedRatio",p[2]);break;
      case 23006: add(st,"SpeedAddedRatio",Math.min(u.attacks,p[3])*p[2]);break;
      case 23015: if(active(u,"dragon")){add(st,"AttackAddedRatio",(u.lc.dragons||0)*p[3]);add(st,"SPRatioBase",(u.lc.dragons||0)*p[4]);}break;
      case 23023: if(active(u,"providedShield"))add(st,"CriticalDamageBase",p[1]);break;
      case 23022: add(st,"AttackAddedRatio",(u.lc.prophet?.size||0)*p[1]);break;
      case 23026: add(st,"SPRatioBase",(u.lc.songs||0)*p[0]);if(active(u,"cadenza"))add(st,"AttackAddedRatio",p[3]);break;
      case 23027: if((st.BreakDamageAddedRatioBase||0)>=p[1])add(st,"SpeedAddedRatio",p[3]);break;
      case 23036: add(st,"CriticalDamageBase",Math.min(p[1],u.lc.weave||0)*p[3]);break;
      case 23044: if(u.lc.sun)add(st,"AllDamageTypeAddedRatio",p[2]);break;
      case 23045: if(active(u,"crown"))add(st,"AttackAddedRatio",p[5]+(u.maxSP>=p[2]?p[1]:0));break;
      case 23046: add(st,"AttackAddedRatio",(b.spCap>=p[1]?p[2]:0)+Math.min(u.lc.skillCount||0,p[4])*p[3]);break;
      case 23056: if(active(u,"shadow"))add(st,"AttackAddedRatio",p[3]);break;
      case 23058: add(st,"SPRatioBase",p[3]+Math.floor(Math.min(p[6],Math.max(0,u.maxSP-p[4]))/10)*p[5]);break;
      case 24004: if(u.attacks)add(st,"AttackAddedRatio",p[1]);break;
    }
    const unique={};
    const once=(key,prop,n)=>{const k=key+":"+prop;if(n>(unique[k]||0)){add(st,prop,n-(unique[k]||0));unique[k]=n;}};
    for(const v of b.coneUsers){
      const a=v.coneParams;
      if(v.coneId===23017 && active(u,"fright"+v.id))add(st,"AttackAddedRatio",(u.lc["frightStacks"+v.id]||0)*a[2]);
      switch(v.coneId){
        case 20005: once(v.coneId,"AttackAddedRatio",a[0]);break;
        case 20019: if(turns(u)<a[1])add(st,"SpeedDelta",a[0]);break;
        case 21032: {const i=v.lc.cloud;once(v.coneId,["AttackAddedRatio","CriticalDamageBase","SPRatioBase"][i],a[i]);break;}
        case 21046: if(b.u.some(x=>x!==u && x.r.path===u.r.path))once(v.coneId,"CriticalDamageBase",a[1]);break;
        case 21053: if(u.shield>0)add(st,"AllDamageTypeAddedRatio",a[1]);break;
        case 21055: if(life>=a[1])add(st,"AllDamageTypeAddedRatio",a[2]);break;
        case 23008: if(active(u,"flatSpeed"+v.id))add(st,"SpeedDelta",a[1]);break;
        case 23019: if(active(u,"mirror"+v.id))add(st,"AllDamageTypeAddedRatio",a[1]);break;
        case 23021: if(v!==u && active(v,"mask")){add(st,"CriticalChanceBase",a[4]);add(st,"CriticalDamageBase",a[1]);}break;
        case 23026: if(active(v,"cadenza"))add(st,"AllDamageTypeAddedRatio",a[2]);break;
        case 23034: if(active(u,"hymn"+v.id))add(st,"AllDamageTypeAddedRatio",(u.lc["hymns"+v.id]||0)*a[1]);break;
        case 23038: if(active(v,"oracle"))add(st,"CriticalDamageBase",a[3]);break;
        case 23047: if(active(u,"seaSpeed"+v.id))add(st,"SpeedAddedRatio",a[5]);break;
        case 23051: if(active(u,"garrison"+v.id))add(st,"AllDamageTypeAddedRatio",a[1]+(b.petDist.has(u.id)?a[2]:0));break;
        case 23054: if(active(v,"fortune")){add(st,"CriticalChanceBase",a[1]);add(st,"CriticalDamageBase",a[2]);if(v===u)add(st,"SPRatioBase",a[4]);}break;
        case 23062: if(active(v,"king"))once(v.coneId,"CriticalDamageBase",a[4]);break;
        case 23063: if(active(v,"voice"))add(st,"SpeedAddedRatio",a[2]);break;
        case 22007: if(active(u,"joy"+v.id))add(st,"ElationDamageAddedRatioBase",a[1]);break;
        case 24006: if(active(u,"joy"+v.id))add(st,"ElationDamageAddedRatioBase",a[1]);break;
        case 24005: if(active(u,"teamDmg"+v.id))add(st,"AllDamageTypeAddedRatio",a[1]);break;
      }
      if(active(u,"next"+v.id))add(st,"AllDamageTypeAddedRatio",v.coneId===23003?a[1]:a[0]);
    }
  }
  function targets(b,kind) {
    let def=0,vul=0,cd=0;
    for(const [name,power] of Object.entries(b.coneMarks||{}))if(b.debuff.has(name)){
      def+=power.def||0;vul+=power.vul||0;if(kind==="dot")vul+=power.dot||0;
      if(kind==="break" || kind==="super")vul+=power.break||0;
      cd+=power.cd||0;
    }
    let shadow=0;
    for(const v of b.coneUsers)if(v.coneId===23056 && active(v,"shadow"))shadow=Math.max(shadow,v.coneParams[4]);
    if(kind==="dot" && b.debuff.has("魂迷")){
      const owner=b.u.find(v=>v.id===b.coneMarks["魂迷"].owner);
      if(owner){
        const statuses=[...b.dot.values()].filter(d=>d.u===owner).length+(owner===b.swan?1:0)+
          [...b.debuff.keys()].filter(k=>b.coneMarks[k]?.owner===owner.id || b.statusOwners?.get(k)===owner.id).length;
        vul+=owner.coneParams[3]*Math.min(statuses,owner.coneParams[4]);
      }
    }
    return {def,vul:vul+shadow,cd};
  }
  function mark(b,name,life,values) {
    (b.coneMarks??={})[name]={owner:b.coneActor?.id,...values};b.debuff.set(name,life);
  }
  function soul(b,u){
    u.lc.soulChecked=true;
    if(b.chance(u,u.coneParams[1])) mark(b,"魂迷",u.coneParams[2],{owner:u.id});
  }
  function slow(b){return b.debuff.has("溃败")?(b.coneMarks["溃败"].slow||0):0;}
  const slowed=b=>["失重","禁锢","虚数减速","溃败"].some(k=>b.debuff.has(k));
  const defDown=b=>!!b.ranger || b.forge?.side==='Back' || b.debuff.has("攻陷") || b.debuff.has("天鹅减防") || b.debuff.has("狐祈减防") || b.debuff.has("败谢") || b.debuff.has("失重") || b.zone>0 || targets(b,"").def>0;
  function damage(b,u,kind,element,neg) {
    const id=u.coneId,p=u.coneParams,q=u.panel,l=u.lc, target=targets(b,kind);
    let {def,vul,cd}=target,bonus=0,crit=0,breakBonus=0;
    def+=b.ahaConeIgnore||0;
    def+=Math.max(0,...b.coneUsers.filter(v=>v.coneId===23061 && turns(v)<(v.lc.royalUntil||0)).map(v=>v.coneParams[4]));
    if(id===23061 && kind==="skill" && turns(u)<(l.royalUntil||0))bonus+=p[1];
    const br=kind==="break" || kind==="super";
    for(const v of b.coneUsers){
      const a=v.coneParams;
      if(v.coneId===21011 && v.r.element===element)bonus+=a[0];
      if(v.coneId===21036 && b.lcChild?.id===v.id && b.lcChild.kind===kind)bonus+=a[0];
      if(v.coneId===21056 && br)breakBonus=Math.max(breakBonus,a[0]);
      if(v.coneId===23059 && b.debuff.has("炼狱") && b.coneMarks["炼狱"].owner===v.id && v===u)cd+=a[4];
    }
    if(br && b.coneUsers.some(v=>v.coneId===23050 && (v===u || v.lc.breakAlly===u.id)))
      breakBonus+=Math.max(...b.coneUsers.filter(v=>v.coneId===23050 && (v===u || v.lc.breakAlly===u.id)).map(v=>v.coneParams[1]));
    switch(id) {
      case 20002: if(["basic","skill"].includes(kind))bonus+=p[0];break;
      case 20006: if(kind==="ult")bonus+=p[0];break;
      case 20009: bonus+=p[1];break;
      case 20011: if(slowed(b))bonus+=p[0];break;
      case 21012: bonus+=p[1];break;
      case 21017: if(["basic","skill"].includes(kind))bonus+=p[0]+(u.energy>=u.maxSP?p[1]:0);break;
      case 21022: if(b.swan || [...b.dot.values()].some(d=>["Wind","Thunder"].includes(d.ele)))bonus+=p[1];break;
      case 21026: if([...b.dot.values()].some(d=>["Fire","Physical"].includes(d.ele)))bonus+=p[1];break;
      case 21039: bonus+=Math.min(p[3],Math.floor(q.def/p[1])*p[2]);break;
      case 21044: if(defDown(b)||slowed(b))cd+=p[1];break;
      case 21057: if(l.pet)cd+=p[1];break;
      case 21058: if(["skill","ult"].includes(kind))bonus+=p[1];break;
      case 21060: if(["ult","follow"].includes(kind))bonus+=p[1];break;
      case 21062: if(["skill","follow"].includes(kind))bonus+=p[1];break;
      case 23001: {const n=Math.min(p[4],Math.max(0,Math.floor((q.speed-100)/p[1])));
        if(["basic","skill"].includes(kind))bonus+=n*p[2];if(kind==="ult")cd+=n*p[3];break;}
      case 23004: if(neg)bonus+=p[0];break;
      case 23007: if(neg>=p[3])crit+=p[4];break;
      case 23009: if(l.hurt)bonus+=p[2];break;
      case 23010: if(["skill","ult"].includes(kind))bonus+=p[1];if(kind==="follow" && l.dream)bonus+=p[2];break;
      case 23014: bonus+=(l.moon||0)*p[2];if(l.moon>=p[1])def+=p[3];break;
      case 23016: if(kind==="follow")bonus+=p[1];break;
      case 23018: if(kind==="ult")bonus+=Math.min(u.maxSP,p[2])*p[1];break;
      case 23020: cd+=Math.min(neg,p[2])*p[1];if(active(u,"debate")){bonus+=p[3];if(kind==="follow")def+=p[4];}break;
      case 23022: if(kind==="dot")def+=(l.prophet?.size||0)*p[2];break;
      case 23024: if(b.debuff.has("泡影"))bonus+=p[1]+(kind==="ult"?p[2]:0);break;
      case 23025: if(br && b.debuff.has("溃败") && b.coneMarks["溃败"].owner===u.id)vul+=p[1];break;
      case 23027: if(br)def+=p[2];break;
      case 23028: if(kind==="follow")bonus+=p[3]*Math.max(0,Math.min(p[4],Math.floor((q.cd-p[1]+1e-9)/p[2])));if(["ult","follow"].includes(kind) && turns(u)<(l.ignoreUntil??p[6]))def+=p[5];break;
      case 23030: if(kind==="follow" && active(u,"fireDance"))bonus+=(l.fireStacks||0)*p[2];break;
      case 23031: if(kind==="ult")def+=(l.beam||0)*p[1];break;
      case 23036: if(kind==="basic" && l.weave>=p[1])bonus+=p[1]*p[2];break;
      case 23037: if(["skill","ult"].includes(kind) && active(u,"inquire"))bonus+=p[3];break;
      case 23041: if(l.implanted && [...l.implanted].some(e=>b.implants.has(e)))bonus+=p[2];break;
      case 23039: if(l.inAction && l.kind===kind)bonus+=l.bloodSkillBonus||0;break;
      case 23040: if(active(u,"deathFlower"))def+=p[1];break;
      case 23044: def+=p[1];break;
      case 23049: if(l.night)bonus+=p[2];break;
      case 23060: def+=p[6];break;
      case 23062: if(kind==="ult")bonus+=Math.min(p[5],(l.spentEnergy||0)*p[2]);break;
      case 24003: if(kind==="dot" && active(u,"solo"))bonus+=p[1];break;
    }
    if(kind==="skill")for(const v of b.coneUsers)if(v.coneId===23048 && active(u,"blood"+v.id))bonus+=v.coneParams[3];
    if(l.pet && b.coneUsers.some(v=>v.coneId===23049 && v.lc.night))
      def+=Math.max(...b.coneUsers.filter(v=>v.coneId===23049 && v.lc.night).map(v=>v.coneParams[1]));
    return {def,vul,bonus,crit,cd,breakBonus};
  }
  function summon(b,u,created=true) {
    if(created && u.r.path==="Memory")b.adjustSummonClock?.(u);
    if(created && u.aid===1407)u.dragonSummons=(u.dragonSummons||0)+1;
    if(created && u.r.path==="Memory" && b.lights?.get(u.id)?.id===100304){
      u.lightSummons=(u.lightSummons||0)+1;b.statsDirty=true;b.row(u,"追忆回唤者 · 召唤 "+u.lightSummons+" 次");
    }
    if(u.coneId===20021 && !u.lc.summoned){u.lc.summoned=true;b.sp=Math.min(b.spCap,b.sp+u.coneParams[0]);energy(u,u.coneParams[1]);}
  }
  function petLost(b,u){
    u.lc.memory=0;u.lc.night=false;
    if(u.coneId===23040 && !u.lc.recall){u.lc.recall=true;advance(b,u,u.coneParams[3],u.coneName);}
    if(u.coneId===23049)energy(u,u.coneParams[3]);
  }
  function startTurn(b,u) {
    const p=u.coneParams;
    if(u.coneId===21021){const eligible=b.u.filter(v=>v!==u && v.maxSP && v.energy/v.maxSP<p[0] && !(v.side==="Front" && gaugeExempt.has(v.aid)));if(eligible.length)energy(eligible[Math.floor(random(b)*eligible.length)],p[1],true);}
    if(u.coneId===21032)drawCloud(b,u);
    if(u.coneId===23041)energy(u,p[4]);
    if(u.coneId===23044)u.lc.sun=false;
    if(u.coneId===23059 && u.turns===1)energy(u,p[1],true);
    for(const v of b.coneUsers)if(v!==u && v.lc.next){v.lc.next=false;buff(u,"next"+v.id,1);}
  }
  function before(b,u,kind,pet) {
    const p=u.coneParams,l=u.lc,id=u.coneId;
    l.pet=pet && u.r.path==="Memory";
    l.kind=kind;
    if(!pet && id===23039 && ["skill","ult"].includes(kind)){
      const loss=b.consumeHP(u,p[1],u);
      l.bloodSkillBonus=p[2]+(loss>p[3]?p[4]:0);
    }else l.bloodSkillBonus=0;
    if(!pet && id===23042 && ["basic","skill","ult"].includes(kind)){
      for(const v of b.u)l.rainbowLoss=(l.rainbowLoss||0)+b.consumeHP(v,(v.hpFraction??1)*p[1],u);
    }
    if(l.pet){if(id===20022)l.memory=Math.min(p[1],(l.memory||0)+1);if(id===23049)l.night=true;}
    if(kind==="ult" && !pet){
      if(id===20020)buff(u,"ultAtk",p[1]);
      if(id===23037)buff(u,"inquire",p[4]);
      if(id===23045)buff(u,"crown",p[3]);
      if(id===23062)buff(u,"king",p[3]);
      if(id===24003)buff(u,"solo",p[2]);
    }
    if(kind==="basic" && id===23015){l.dragons=Math.min(p[2],(active(u,"dragon")?l.dragons:0)+1);buff(u,"dragon",p[1]);}
  }
  function lcSkill(u){return u.lc.inAction && u.lc.kind==="skill" && !u.lc.pet;}
  function singleSupport(skill){
    return /指定我方(?:前台)?(?:单体|角色)|指定我方前台获得|当前生命百分比最低的我方前台/.test(skill?.text||"");
  }
  function contact(b,u,kind) {
    const id=u.coneId,l=u.lc,p=u.coneParams;
    if(kind==="true")return;
    if(id===23022){l.prophet??=new Set();const old=l.prophet.size;for(const d of b.dot.values())l.prophet.add(d.ele);if(b.swan)l.prophet.add("Wind");if(l.prophet.size!==old)b.statsDirty=true;}
    if((kind==="super" || kind==="break") && id===23025)mark(b,"溃败",p[3],{owner:u.id,slow:p[2]});
    if(!["basic","skill","ult","follow"].includes(kind) || !l.inAction || l.contacted)return;
    l.contacted=true;
    if(id===23024){mark(b,"泡影",1,{});l.applied=true;}
    if(id===23041){mark(b,"星蚀",p[3],{def:p[1]});l.applied=true;}
  }
  function after(b,u,kind,attacked,applied,pet,natural,skill,openingTarget) {
    const id=u.coneId,l=u.lc,p=u.coneParams;
    const target=openingTarget||(!pet && ["skill","ult"].includes(kind) && singleSupport(skill)?b.supportTarget(u):null);
    if(!pet && kind==="ult")for(const healer of b.coneUsers)if(healer.coneId===23017){
      const patients=b.u.filter(v=>v.side==="Front").sort((a,c)=>(a.hpFraction??1)-(c.hpFraction??1));
      const patient=patients[0];if(patient)b.heal(healer,patient,patient.panel.hp*healer.coneParams[1]);
    }
    if(id===23042 && pet && attacked){
      if(l.rainbowLoss>0)b.hit(u,"additional",()=>b.damageBase([["累计消耗生命",l.rainbowLoss],["忆灵附加倍率",p[5]]]),"愿虹光永驻天空 · 忆灵附加");
      l.rainbowLoss=0;mark(b,"虹光易伤",p[4],{vul:p[3]});applied=true;
    }
    if(target){
      if(id===23065 && target!==u && kind==="skill"){
        b.ahaConeIgnore=Math.max(b.ahaConeIgnore||0,p[3]);
        if(turns(u)>=(l.laughAfter||0)){b.addPunch(p[1]);l.laughAfter=turns(u)+p[2];}
      }
      if(id===23034){
        energy(u,p[0]);const key="hymns"+u.id;
        target.lc[key]=Math.min(p[2],(active(target,"hymn"+u.id)?target.lc[key]:0)+1);
        buff(target,"hymn"+u.id,p[3]);l.singleUses=(l.singleUses||0)+1;
        if(l.singleUses%p[4]===0)b.sp=Math.min(b.spCap,b.sp+1);
      }
      if(id===24006)buff(target,"joy"+u.id,p[2]);
      if(id===23048 && kind==="skill")buff(target,"blood"+u.id,p[4]);
    }
    if(!pet && kind==="basic"){
      if(id===20015)advance(b,u,p[0],u.coneName);
      if(id===20018 && l.ambush){l.ambush=false;b.hit(u,"basic",()=>(b.damageBase([["攻击力",u.panel.atk],["技能参数",p[0]]])),"匿影附加伤害");}
      if(id===23028)buff(u,"ignoreUntil",p[6]);
      if(id===23033 && l.ninja && ++l.ninjaBasics===2){l.ninja=false;advance(b,u,p[2],u.coneName);}
      if(id===23021 && natural && ++l.sparks>=p[3]){l.sparks=0;buff(u,"mask",p[2]);}
    }
    if(!pet && kind==="skill"){
      if(id===20013 && l.energyTurn!==u.turns){l.energyTurn=u.turns;energy(u,p[0]);}
      if(id===20018)l.ambush=true;
      if(id===21025 || id===23003)l.next=true;
      if(id===23046)l.skillCount=(l.skillCount||0)+1;
      if(id===24005)allyBuff(b,u,"teamDmg",p[2]);
    }
    if(!pet && kind==="ult"){
      if(id===21018)for(const v of b.u)advance(b,v,p[0],u.coneName);
      if(id===23003 && (target || !attacked && /我方|队友/.test(skill?.text||""))){
        l.friendlyUlts=(l.friendlyUlts||0)+1;if(l.friendlyUlts%2===1)b.sp=Math.min(b.spCap,b.sp+1);
      }
      if(id===23008)allyBuff(b,u,"flatSpeed",1);
      if(id===23019){allyBuff(b,u,"mirror",p[2]);if(u.panel.be>=p[3])b.sp=Math.min(b.spCap,b.sp+1);}
      if(id===23020 && attacked)buff(u,"debate",p[5]);
      if(id===23026){l.songs=0;buff(u,"cadenza",p[4]);}
      if(id===23030){l.fireStacks=Math.min(p[1],(active(u,"fireDance")?l.fireStacks:0)+1);buff(u,"fireDance",2);}
      if(id===23033){l.ninja=true;l.ninjaBasics=0;}
      if(id===23037 && l.spentEnergy>=p[2])b.sp=Math.min(b.spCap,b.sp+1);
      if(id===23040)l.recall=false;
      if(id===23044)l.sun=true;
      if(id===23045 && u.maxSP>=p[2])energy(u,p[4]*u.maxSP,true);
      if(id===23048 && attacked || id===23063)b.sp=Math.min(b.spCap,b.sp+1);
      if(id===23050)l.weakPoint=false;
      if(id===23051)allyBuff(b,u,"garrison",p[3]);
      if(id===23054 && !attacked)buff(u,"fortune",p[3]);
      if(id===22007)allyBuff(b,u,"joy",p[2]);
    }
    if(id===21036 && !pet && ["basic","skill","ult"].includes(kind))b.lcChild={id:u.id,kind};
    if(attacked){
      if((id===20012 || id===21004) && l.energyTurn!==u.turns){l.energyTurn=u.turns;energy(u,id===20012?p[0]:p[1]);}
      if(id===21029 && ["basic","skill"].includes(kind))b.hit(u,kind,()=>(b.damageBase([["攻击力",u.panel.atk],["技能参数",p[0]]])),"后会有期附加伤害");
      if(id===21030 && kind==="ult")b.hit(u,"ult",()=>(b.damageBase([["防御力",u.panel.def],["技能参数",p[1]]])),"这就是我啦！附加伤害");
      if(id===21048 && b.broken){if(l.energyTurn!==u.turns){l.energyTurn=u.turns;l.brokenHits=0;}if(l.brokenHits++<p[2])energy(u,p[1]);}
      if(id===22000 && defDown(b))energy(u,p[1]);
      if(id===23008)energy(u,p[2]);
      if(id===23009)l.hurt=false;
      if(id===23010){if(["skill","ult"].includes(kind))l.dream=true;else if(kind==="follow")l.dream=false;}
      if(id===23014)l.moon=0;
      if(id===23036)l.weave=Math.min(p[1],(l.weave||0)+1);
      if(id===23006 && ![...b.dot.values()].some(d=>d.name==="游丝") && b.chance(u,1)){b.applyDot(u,"游丝",p[0],"Thunder",p[4]);applied=true;}
      if(id===21061 && b.chance(u,p[1])){mark(b,"假日浴场易伤",p[3],{vul:p[2]});applied=true;}
      if(id===23007 && ["basic","skill","ult"].includes(kind) && !b.debuff.has("以太编码") && b.chance(u,p[1])){mark(b,"以太编码",1,{vul:p[2]});applied=true;}
      if(id===23029 && ["basic","skill","ult"].includes(kind) && !b.debuff.has("穷寇") && b.chance(u,p[1])){
        const upgraded=([...b.dot.values()].some(d=>d.u===u) || u===b.swan) && b.chance(u,p[4]);
        if(upgraded)b.debuff.delete("卸甲");mark(b,upgraded?"穷寇":"卸甲",p[3],{vul:p[2]+(upgraded?p[5]:0)});applied=true;}
      if(id===23032 && kind==="ult"){mark(b,"忘忧",p[4],{vul:p[1]+(u.panel.be>=p[2]?p[3]:0)});applied=true;}
      if(id===23043){if(b.chance(u,p[1])){mark(b,"茫然",p[3],{def:p[2]});applied=true;}if(u.panel.speed>=p[6] && b.chance(u,p[4])){mark(b,"失窃",p[3],{def:p[5]});applied=true;}}
      if(id===23059 && kind==="skill"){mark(b,"炼狱",p[2],{cd:p[3],owner:u.id});applied=true;}
      if(kind==="follow"){
        if(id===22008){l.followStacks=Math.min(p[3],(active(u,"followCd")?l.followStacks:0)+1);buff(u,"followCd",p[2]);}
        if(id===23016){l.tame=Math.min(p[3],(l.tame||0)+1);mark(b,"温驯",Infinity,{cd:l.tame*p[2]});applied=true;}
        if(id===23023 && b.chance(u,p[3])){mark(b,"追击易伤",p[5],{vul:p[4]});applied=true;}
        if(id===23031)l.beam=Math.min(p[2],(l.beam||0)+1);
        if(id===23038){energy(u,p[1]);buff(u,"oracle",p[2]);}
        if(id===23056 && u.follow%p[1]===0)buff(u,"shadow",p[2]);
      }
      for(const v of b.coneUsers){
        if(v.coneId===23026)v.lc.songs=Math.min(v.coneParams[1],(v.lc.songs||0)+1);
        if(v.coneId===23047 && b.debuff.has("魂迷"))buff(u,"seaSpeed"+v.id,v.coneParams[6]);
      }
    }
    if(applied || l.applied){
      if(id===21041){l.tricks=Math.min(p[1],(active(u,"trick")?l.tricks:0)+1);buff(u,"trick",p[2]);}
      if(id===23047 && !l.soulChecked)soul(b,u);
    }
    l.pet=false;l.inAction=false;l.soulChecked=false;
    return applied || l.applied;
  }
  function lostHP(b,u,actor){
    if(u.coneId===23009)u.lc.hurt=true;
    if(u.coneId===23040 && actor===u)buff(u,"deathFlower",u.coneParams[2]);
    for(const v of b.coneUsers)if(v!==u && v.coneId===23014)v.lc.moon=Math.min(v.coneParams[1],(v.lc.moon||0)+1);
  }
  function healed(caster,u){
    if(caster.coneId!==23017)return;
    const k="fright"+caster.id,stacks="frightStacks"+caster.id,p=caster.coneParams;
    u.lc[stacks]=Math.min(p[3],(active(u,k)?u.lc[stacks]||0:0)+1);buff(u,k,p[4]);
  }
  function shielded(caster){if(caster.coneId===23023)buff(caster,"providedShield",caster.coneParams[2]);}
  function struck(b,u){
    const p=u.coneParams,l=u.lc;
    for(const v of b.coneUsers)if(v!==u && v.coneId===23014)v.lc.moon=Math.min(v.coneParams[1],(v.lc.moon||0)+1);
    if(u.coneId===20012 && l.energyTurn!==u.turns){l.energyTurn=u.turns;energy(u,p[0]);}
    if(u.coneId===21016 && b.chance(u,p[1])){
      b.applyDot(u,"宇宙市场灼烧",p[2],"Fire",p[3]);const dot=b.dot.get(u.id+":宇宙市场灼烧");dot.basis="def";
    }
    if(u.coneId===21024)buff(u,"lostBonus",1);
    if(u.coneId===23002 || u.coneId===23005)buff(u,"hitBuff",1);
    if(u.coneId===23009)l.hurt=true;
  }
  function broken(b,u){
    for(const v of b.coneUsers){
      if(v.coneId===23000)buff(v,"enemyBroken",1);
      if(v.coneId===23035 && b.chance(v,v.coneParams[1])){
        const p=v.coneParams,stacks=Math.min(p[4],(b.debuff.has("焚灼")?b.coneMarks["焚灼"].stacks:0)+1);
        mark(b,"焚灼",p[3],{break:stacks*p[2],stacks});
      }
    }
  }
  return {limits,lostHP,healed,shielded,init,opening,stats,targets,slow,damage,before,after,contact,startTurn,petLost,summon,struck,broken,energy,singleSupport,soul,defDown};
})();
if(typeof module!=="undefined")module.exports=LightCones;
