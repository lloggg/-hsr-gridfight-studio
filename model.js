/* Single-target, deterministic reference battle for the 4.7 client catalogue. */
const Simulator = (() => {
  const I = typeof Investments !== "undefined" ? Investments : require("./investments.js");
  const LC = typeof LightCones !== "undefined" ? LightCones : require("./lightcones.js");
  const add = (to, from, factor = 1) => {
    for (const [k, v] of Object.entries(from || {})) to[k] = (to[k] || 0) + v * factor;
    return to;
  };
  const cap = (n, min, max) => Math.min(max, Math.max(min, n));
  const byId = (db, id) => db.roles.find((r) => r.id === Number(id));
  const sum = (a, fn) => a.reduce((s, x) => s + fn(x), 0);
  const skillName = {
    basic: "普攻",
    skill: "战技",
    ult: "终结技",
    follow: "追击",
    break: "击破",
    super: "超击破",
    dot: "持续伤害",
    true: "真实伤害",
  };
  const metrics = {
    speed: "速度",
    front: "前台强度",
    back: "后台强度",
    atk: "攻击力",
    hp: "生命上限",
    def: "防御力",
    energy: "能量 / 专属资源",
    hitsTaken: "累计被木桩击中次数",
    hitEnergy: "累计受击实得能量",
    history: "角色累计值（薪火、战勋等）",
    crit: "暴击率",
    cd: "暴击伤害",
    be: "击破特攻",
    ehr: "效果命中",
    resist: "效果抵抗",
    err: "能量恢复效率",
    boost: "通用伤害增幅",
    bonus: "常规全属性增伤",
    elemental: "本属性增伤",
    dotAmp: "持续伤害增幅",
    breakAmp: "币战击破伤害增幅",
    reduction: "币战减伤",
    healAmp: "币战治疗增幅",
    shieldAmp: "币战护盾增幅",
    breakEff: "弱点击破效率加成",
    elation: "欢愉度",
    luck: "幸运一击率",
    luckDmg: "幸运一击伤害",
    shield: "护盾量",
  };
  const pct = new Set([
    "crit",
    "cd",
    "be",
    "ehr",
    "resist",
    "err",
    "boost",
    "luck",
    "luckDmg",
    "dotAmp",
    "breakAmp", "reduction", "healAmp", "shieldAmp",
    "breakEff",
    "elation",
    "bonus",
    "elemental",
  ]);
  const implementedGear = new Set([
    "0101",
    "0102",
    "010302",
    "0104",
    "010502",
    "010602",
    "0107",
    "0108",
    "020202",
    "0203",
    "0204",
    "020502",
    "020702",
    "020802",
    "030302",
    "0304",
    "0305",
    "030602",
    "030702",
    "0308",
    "0405",
    "0407",
    "040802",
    "0505",
    "0606",
    "0507",
    "0708",
    "0808",
    "353201",
    "353202",
    "353203",
    "353204",
    "353302",
    "353402",
    "353502",
    "200102",
    "200202",
    "200302",
    "200502",
    "200602",
    "200702",
    "200902",
  ]);
  const implementedSets = new Set([
    101, 102, 104, 105, 108, 109, 110, 111, 116, 117, 119, 120, 122, 124, 134, 301, 302, 303, 304, 305, 306, 307,
    308, 309, 310, 311, 312, 313, 314, 315, 316, 317, 319, 322, 325, 326, 328, 329, 330,
  ]);
  // Saved values displayed in the season's GridFightRoleRemark table, in game units.
  const historyNames = {
    1220:"入场前累计战勋", 1224:"此前累计增加的后台强度", 1315:"入场前优势口袋",
    1405:"入场前魔术技巧", 1408:"备战阶段累计薪火", 1410:"此前结界倍率强化次数", 1505:"此前落英缤纷生效次数"
  };
  const appointments = {1504:"巡海游侠",1224:"师父",1314:"收债人"};
  const backPrimary = {1105:"Skill01",1205:"Skill11",1208:null,1212:"Skill21",1221:null,
    1224:"Skill11",1225:"Skill11",1317:"Skill14",1321:"SkillP01",1404:"Skill21",1408:"Skill22",
    1501:"Skill11",1502:"Skill01",1503:"Skill11",1314:"Skill01",1413:"Skill01"};
  const backSkill = aid => Object.hasOwn(backPrimary,aid) ? backPrimary[aid] : "Skill02";
  function defaults(r) {
    const sets = Object.keys(r.trial.sets).map(Number),
      c = sets.find((x) => x < 300) || 0,
      p = sets.find((x) => x >= 300) || 0;
    return {
      star: Math.min(3, Math.max(...Object.keys(r.stars).map(Number))),
      eid: 0,
      gear: [0, 0, 0],
      mod: 0,
      cave: [c, c],
      planar: p,
      policy: "auto",
      receiveDancePower: true,
    };
  }
  const gemId = 350701;
  function danceCandidates(db, team, build) {
    return team.filter(u => byId(db,u.id)?.traits.includes(101002) ||
      (build[u.id]?.gear || []).some(id => db.gear[id]?.func==="OriginEmblem" && db.gear[id].args.includes(101002)));
  }
  function danceSlots(db, team, build, options) {
    const eligible=danceCandidates(db,team,build).map(u=>u.id);
    const requested=build.dancers ?? options.dancers ?? [];
    const slots=[0,1].map(i=>eligible.includes(requested[i]) && (!i || requested[i]!==requested[0])?requested[i]:0);
    const unassigned=eligible.filter(id=>!slots.includes(id));
    return {eligible,slots,pair:slots.map(id=>id || unassigned.shift() || 0)};
  }
  const specialResources = new Set([1220, 1308, 1407, 1408, 1415, 1506, 1511]);
  function wornGems(team, build) {
    return sum(team, u => (build[u.id]?.gear || []).filter(id => id === gemId).length);
  }
  function population(db, opts, worn, build={}) {
    const owned = opts.gems ?? worn, level = db.scenario.levels[opts.teamLevel];
    if (!level || !Number.isInteger(opts.teamLevel)) throw Error("团队等级无效。");
    if (!Number.isSafeInteger(owned) || owned < worn) throw Error("宝钻持有数须为非负整数，且须包含已穿戴的宝钻。");
    const expansion=build.investments?.strategies.includes(352901) ? db.scenario.investments.strategy[352901].params[0] : 0;
    return Math.min(db.scenario.front + db.scenario.back, level.cap + owned * db.gear[gemId].args[0] + expansion);
  }
  function occupied(db,team,build) {
    return team.length + (build.investments ? I.selections(db,team,build).activeLights.filter(l=>l.id===100110).length : 0);
  }
  function validate(db, team, build, opts) {
    if (!team.length) throw Error("请选择至少一位角色。");
    if(build.garden && (typeof build.garden!=="object" || Array.isArray(build.garden) || Object.entries(build.garden).some(([id,star])=>
      !db.scenario.garden[id] || !Number.isInteger(star) || star<0 || star && !db.scenario.garden[id].stars[star])))throw Error("奇兽花园星级无效。");
    if(build.freedStars!=null && (!Number.isSafeInteger(build.freedStars)||build.freedStars<0))throw Error("自由之角累计星级无效。");
    if(build.scriptGear!==undefined){
      const items=build.scriptGear;
      if(!Array.isArray(items) || items.length!==3 || items.some(x=>!x || !["attack","support"].includes(x.type) ||
          x.id!==0 && db.gear[x.id]?.cat!=="Craftable") ||
          new Set(items.map(x=>x.id).filter(Boolean)).size!==items.filter(x=>x.id).length)
        throw Error("三个剧本装备槽须选不同的进阶装备。");
    }
    if(build.dancers!==undefined){
      const pair=build.dancers, eligible=new Set(danceCandidates(db,team,build).map(v=>v.id));
      if(!Array.isArray(pair) || pair.length!==2 || !pair.every(id=>id===0 || eligible.has(id)) || pair[0] && pair[0]===pair[1])
        throw Error("共舞者须为两位不同的梦境交织成员，可通过梦境星徽取得资格。");
    }
    const avatars = new Set();
    let front = 0,
      back = 0;
    for (const u of team) {
      const r = byId(db, u.id),
        cfg = build[u.id];
      if (!r || !cfg) throw Error("阵容或方案缺少角色。");
      if(cfg.fleetTransformed && (!Array.isArray(cfg.fleetTransformed) || new Set(cfg.fleetTransformed).size!==cfg.fleetTransformed.length || cfg.fleetTransformed.some(i=>![0,1,2].includes(i))))throw Error("舰队变化装备的槽位无效。");
      if (cfg.cone != null && (!Number.isInteger(cfg.cone) || (cfg.cone!==0 && !db.cones[cfg.cone]))) throw Error("光锥编号无效。");
      if (cfg.coneRank != null && (!Number.isInteger(cfg.coneRank) || cfg.coneRank<1 || cfg.coneRank>5)) throw Error("光锥叠影必须为 1 至 5。");
      if (cfg.history != null && (!Number.isSafeInteger(cfg.history) || cfg.history<0 ||
          (r.aid===1315 && cfg.history>99))) throw Error("入场累积值无效。");
      if (cfg.target && (!appointments[r.aid] || !team.some(v => v.id===cfg.target && v.side==="Front" && v.id!==u.id)))
        throw Error(r.name+"指定的前台目标无效。");
      if(cfg.supportTarget && !team.some(v=>v.id===cfg.supportTarget && v.side==="Front"))throw Error("指定的辅助目标须位于前台。");
      if (u.speed != null && (!Number.isFinite(u.speed) || u.speed <= 0 || u.speed > 2000))
        throw Error("固定局外速度应在 0 至 2000 之间。");
      if (avatars.has(r.aid)) throw Error("同一角色只能上阵一次。");
      avatars.add(r.aid);
      if (r.side !== "Both" && r.side !== u.side) throw Error(r.name + "无法使用该站位。");
      if (u.side === "Front") front++;
      else if (u.side === "Back") back++;
      else throw Error("站位无效。");
      if (cfg.receiveDancePower !== undefined && typeof cfg.receiveDancePower !== "boolean")
        throw Error("共舞强度对照值无效。");
      if (!r.stars[cfg.star] || !Number.isInteger(cfg.eid) || cfg.eid < 0 || cfg.eid > 6)
        throw Error(r.name + "的星级或星魂无效。");
      if (!Array.isArray(cfg.gear) || cfg.gear.length !== 3 || !Array.isArray(cfg.cave) || cfg.cave.length !== 2)
        throw Error("装备或遗器槽无效。");
      for (const id of cfg.cave) if (id && db.sets[id]?.type !== "cave") throw Error("隧洞遗器槽的套装无效。");
      if (cfg.planar && db.sets[cfg.planar]?.type !== "planar") throw Error("位面饰品槽的套装无效。");
      const ids = [...cfg.gear, cfg.mod],
        seen = new Set();
      for (const [i, id] of ids.entries()) {
        if (!id) continue;
        const g = db.gear[id];
        if (!g || g.mod !== (i === 3)) throw Error(r.name + "的装备槽不匹配。");
        if (g.rule.includes("Unique") && seen.has(id))
          throw Error(r.name + "重复携带唯一装备「" + g.name + "」。");
        if (g.rule === "DressRuleAllSlotEmpty" && cfg.gear.filter(Boolean).length > 1)
          throw Error(g.name + "需要空装备栏。");
        if (g.rule === "DressRuleRoleOnly" && !g.restrict.includes(r.id)) throw Error(g.name + "有角色限制。");
        if (g.rule === "DressRuleTraitOnly" && !g.restrict.some((x) => r.traits.includes(x)))
          throw Error(g.name + "有羁绊限制。");
        if (g.rule.includes("ExclusiveTrait") && g.args.some((x) => r.traits.includes(x)))
          throw Error(r.name + "已拥有该星徽的羁绊。");
        seen.add(id);
      }
    }
    if (front > db.scenario.front || back > db.scenario.back) throw Error("站位超过上限：前台 4 位，后台 9 位。");
    I.validate(db,team,build);
    const cap = population(db, opts, wornGems(team, build),build);
    if (occupied(db,team,build) > cap) throw Error("当前最多可上阵 " + cap + " 人，可调整团队规模或宝钻持有数。");
    if (!["single", "all", "none"].includes(opts.dummyAttack)) throw Error("木桩攻击方式无效。");
    if (opts.merchantHP != null && (!Number.isFinite(opts.merchantHP) || opts.merchantHP <= 0 || opts.merchantHP > 1e18))
      throw Error("商会激光事件的生命上限必须在 0 至 10¹⁸ 之间。");
    for (const [k, min, max] of [
      ["av", 0, 2000],
      ["enemySpeed", 1, 2000],
      ["level", 1, 200],
      ["res", -1, 1],
      ["tough", 1, 10000],
      ["hp", 1, 1e18],
      ["baseAttack", 0, 1e10],
      ["reduce", 0, 1],
      ["effectRes", 0, 1],
      ["seed", 1, 4294967295],
    ]) {
      if (!Number.isFinite(opts[k]) || opts[k] < min || opts[k] > max) throw Error("敌人参数或行动值超出范围。");
    }
  }
  function pieces(cfg) {
    const n = {};
    for (const id of [...cfg.cave, cfg.planar]) if (id) n[id] = (n[id] || 0) + 2;
    return n;
  }
  function sheet(r, stats = r.trial.stats, b = r.trial.base) {
    const s = stats,
      baseSpeed = b.Speed + (s.BaseSpeed || 0);
    return {
      hp: b.HP * (1 + (s.HPAddedRatio || 0)) + (s.HPDelta || 0),
      atk: b.Attack * (1 + (s.AttackAddedRatio || 0)) + (s.AttackDelta || 0),
      def: b.Defence * (1 + (s.DefenceAddedRatio || 0)) + (s.DefenceDelta || 0),
      speed: baseSpeed * (1 + (s.SpeedAddedRatio || 0)) + (s.SpeedDelta || 0),
      crit: b.crit + (s.CriticalChanceBase || 0),
      cd: b.cd + (s.CriticalDamageBase || 0),
      be: s.BreakDamageAddedRatioBase || 0,
      ehr: s.StatusProbabilityBase || 0,
      resist: s.StatusResistanceBase || 0,
      err: 1 + (s.SPRatioBase || 0),
    };
  }
  function unit(db, u, cfg, opts) {
    const r = byId(db, u.id),
      isBack = u.side === "Back",
      star = r.stars[cfg.star],
      sets = pieces(cfg),
      native = r.trial.sets;
    const effective = add({}, r.trial.stats),
      gear = [...cfg.gear, cfg.mod].filter(Boolean).map((i) => db.gear[i]);
    if (gear.some((g) => g.ability.endsWith("_353202"))) {
      const i = gear.findIndex((g) => g.cat === "Craftable"),
        special = i >= 0 && Object.values(db.gear).find((g) => g.name === gear[i].name + "·特权");
      if (special) gear[i] = special;
    }
    const customCone = isBack && opts.backCone !== "original";
    const equipped = cfg.cone ?? r.trial.coneId, rank=cfg.coneRank ?? 1;
    const cone=db.cones[equipped], nativeCone=db.cones[r.trial.coneId];
    const coneId = !customCone && cone?.path===r.path ? equipped : 0;
    const base={...r.trial.base};
    for(const key of ["HP","Attack","Defence"]) base[key]+=(cone?.base[key]||0)-nativeCone.base[key];
    add(effective,r.trial.coneStatic,-1);
    if(coneId) add(effective,cone.ranks[rank-1].stats);
    const backCone = customCone ? r.backCones?.find(c=>c.id===equipped && c.level===rank) : null;
    if(backCone) add(effective,backCone.owner);
    for (const set of Object.values(db.sets))
      for (const rule of set.rules) {
        const diff = +((sets[set.id] || 0) >= rule.count) - +((native[set.id] || 0) >= rule.count);
        if (diff) add(effective, rule.stats, diff);
      }
    const ranks = (isBack ? r.br : r.fr).filter((x) => x.n <= cfg.eid);
    const modes = {};
    for (const k of isBack ? star.bs : star.fs) {
      const s = db.skills[k];
      let lv = s.level;
      if (!isBack)
        for (const rank of ranks) lv += Number(rank.levels[s.id] || rank.levels[star.original?.[s.id]] || 0);
      const picked = (!isBack && db.skills["f" + s.id + "_" + lv]) || s;
      const params = [...picked.params];
      for (const rank of ranks)
        for (const edit of rank.edits || [])
          if (edit.skill === s.id)
            for (const [index, op, v] of edit.parts) {
              const i = index - 1;
              if (i >= 0 && i < params.length)
                params[i] = op === "Mul" ? params[i] * v : op === "Add" ? params[i] + v : v;
            }
      modes[s.key] = { ...picked, params };
    }
    const pet = {};
    if (!isBack)
      for (const key of star.pet || []) {
        const s = db.skills[key],
          lv = s.level + sum(ranks, (e) => Number(e.levels[s.id] || 0));
        pet[s.key] = db.skills["f" + s.id + "_" + lv] || s;
      }
    let backSpeed = 1;
    if (isBack && r.backSpeedParam) {
      const [key, i] = r.backSpeedParam;
      backSpeed = modes[key]?.params[i] || 1;
    }
    return {
      r,
      id: r.id,
      aid: r.aid,
      name: r.name,
      side: u.side,
      speedDelta: u.speed == null ? 0 : u.speed - sheet(r).speed,
      cfg,
      star,
      gear,
      sets,
      ranks,
      modes,
      pet,
      effective,
      backSpeed,
      coneId,
      coneParams: coneId ? cone.ranks[rank-1].params : [],
      coneName: cone?.name || "空光锥", base, lc:{sparks:0},
      backCone,
      traits: new Set([
        ...r.traits,
        ...gear.filter((g) => g.func === "OriginEmblem" || g.func === "ClassEmblem").flatMap((g) => g.args),
      ]),
      turns: 0,
      attacks: 0,
      hitsTaken: 0,
      hitEnergy: 0,
      basics: 0,
      skills: 0,
      spent: 0,
      ults: 0,
      follow: 0,
      turnLastUlt: -100,
      turnLastSkill: -100,
      turnLastFire: -100,
      energy: isBack && star.cap ? star.energy : star.stats.ExtraInitSP || 0,
      maxSP: isBack ? star.cap || (modes.Skill03 ? r.maxSP : 0) : r.maxSP,
      dist: 10000,
      panel: {},
      damage: 0,
      shield: 0,
      history: cfg.history || 0,
      shared: 0,
      emblem: false,
      queueUlt: false,
      notes: new Set(),
      casts: {},
      firstHit: false,
    };
  }
  const optionDefaults = {
    av: 100,
    teamLevel: 10,
    dummyAttack: "single",
    enemySpeed: 160,
    level: 95,
    res: 0.2,
    tough: 240,
    hp: 1e10,
    weak: "Fire",
    dancers: [],
    enemyType: "boss",
    baseAttack: 20000,
    merchantHP: null,
    reduce: 0,
    effectRes: 0.3,
    hitMode: "success",
    dotTiming: "trigger",
    thornZone: "attacker",
    backCone: "table",
    seed: 47,
  };
  class Battle {
    constructor(db, team, settings, opts, planner=null) {
      this.db = db;
      this.planner=planner;
      this.o = { ...optionDefaults, ...opts };
      validate(db, team, settings, this.o);
      const selection=I.selections(db,team,settings);
      this.u = team.map(u=>{
        const original=settings[u.id], role=byId(db,u.id), light=selection.activeLights.find(l=>l.owner===u.id)?.id;
        const promoted=light===100001 && role.cost===1 ? Math.min(4,original.star+1) :
          light===100002 && role.cost===2 ? Math.max(3,original.star) : original.star;
        return unit(db,u,promoted!==original.star && role.stars[promoted]?{...original,star:promoted}:original,this.o);
      });
      this.t = 0;
      this.sp = 3;
      this.foeDist = 10000;
      this.baseWeak = new Set(this.o.weak.split(",").filter(Boolean));
      this.weak = new Set(this.baseWeak);
      this.implants = new Map();
      this.shield = this.o.tough;
      this.broken = false;
      this.red = 0;
      this.enemyTurns = 0;
      this.teamDmg = 0;
      this.sideDmg = 0;
      this.strategyDmg=0;
      this.logs = [];
      this.line = [];
      this.pending = [];
      this.warn = new Set();
      this.dot = new Map();
      this.debuff = new Map();
      this.statusOwners=new Map();
      this.rng = this.o.seed >>> 0;
      this.targetRng = this.o.seed >>> 0;
      this.skillRng = this.o.seed >>> 0;
      this.pamStore = 0;
      this.dotVersion = 0;
      this.levels = {};
      this.counts = {};
      this.swanArc = 1;
      this.memory = 0;
      this.dahliaLeft = 2;
      this.kafkaLeft = 2;
      this.counter = 6;
      this.zone = 0;
      this.growth = 0;
      this.crimson = 5;
      this.charge = 5;
      this.thornCount = 0;
      this.thornDist = 10000;
      this.danceBonus = false;
      this.field = false;
      this.prowlerDist=10000;
      this.ranger=this.find(1504);
      this.march=this.find(1224);
      this.jade=this.find(1314);
      this.embers=this.find(1408);
      this.anaxa=this.find(1405);
      this.boothill=this.find(1315);
      this.feixiao=this.find(1220);
      this.forge=this.find(1507);
      this.yunli=this.find(1221);
      this.hanya=this.find(1215);
      this.myd=this.find(1404);
      this.welt=this.find(1004);
      this.xueyi=this.find(1214);
      this.tribbie=this.find(1403);
      this.rocket=this.p(this.tribbie,"SkillPC01",4);
      this.tribbieUsed=new Set();
      this.blade=this.find(1205);
      if(this.blade?.side==="Back"){this.blade.hpFraction=1-this.p(this.blade,"SkillP01",2);this.blade.bladeLoss=1-this.blade.hpFraction;this.blade.bladeCharge=1;}
      this.gearCount=sum(this.u,u=>u.cfg.gear.filter(Boolean).length);
      if(this.forge) this.tempered=[...this.u].sort((a,b)=>b.cfg.gear.filter(Boolean).length-a.cfg.gear.filter(Boolean).length)[0];
      if(this.myd?.side==="Back") {this.myd.dist=0;this.myd.hpFraction=1;this.myd.mydCharge=0;}
      this.feixiaoHalf=0;
      if(this.feixiao) this.feixiao.energy=this.feixiao.r.trial.talents?.Point06?.params[0]||0;
      this.chosen=new Map();
      for (const u of [this.ranger,this.march,this.jade].filter(Boolean)) {
        const target=this.u.find(v=>v.id===u.cfg.target && v.side==="Front") || this.u.find(v=>v.side==="Front" && v!==u);
        if(target) this.chosen.set(u.id,target);
        else u.notes.add("没有可指定的前台"+appointments[u.aid]);
      }
      if(this.ranger && this.chosen.has(this.ranger.id)) this.chosen.get(this.ranger.id).traits.add(300302);
      if(this.embers?.side==="Front") {
        for (const ally of this.u.filter(v=>v.side==="Front" && v!==this.embers)) {
          const rates=db.scenario.embers[ally.r.cost+"/"+ally.cfg.star];
          if (rates) this.embers.history += rates[Number(db.scenario.chrysos.includes(ally.id))];
          else this.embers.notes.add("未找到前台队友价值表："+ally.name);
        }
      }
      this.staticPassives={team:{},self:{}};
      for (const u of this.u) {
        const mine={};
        for(const rule of (u.r[u.side==="Front"?"frontPassives":"backPassives"]||[]).flatMap(p=>p.rules)) {
          const ref=rule.expr;
          const val=typeof ref==="number"?ref:typeof ref[0]==="string"?this.p(u,ref[0],ref[1]):null;
          if (val!==null) add(rule.scope==="team"?this.staticPassives.team:mine,{[rule.property]:val});
        }
        this.staticPassives.self[u.id]=mine;
      }
      for (const u of this.u) {
        const double=selection.activeLights.some(l=>l.owner===u.id && l.id===130101);
        for (const id of u.traits) this.counts[id] = (this.counts[id] || 0) +
          (double && Object.values(db.gear).some(g=>['ClassEmblem','OriginEmblem'].includes(g.func) && g.args.includes(id))?2:1);
        for (const g of u.gear)
          if (g.func === "AddTraitLayer") for (const id of g.args) this.counts[id] = (this.counts[id] || 0) + 1;
        if (!u.r.trial.sourceOK) u.notes.add("试用基础成长表缺失，面板及伤害不完整");
        for (const g of u.gear)
          if (
            (g.ability && !implementedGear.has(g.ability.split("_").at(-1))) ||
            (!g.ability && g.text && !g.func && g.cat !== "Basic")
          )
            u.notes.add("装备条件效果：" + g.name);
        for (const [id, n] of Object.entries(u.sets))
          if (this.db.sets[id].rules.some((r) => n >= r.count && r.ability) && !implementedSets.has(+id))
            u.notes.add("套装条件效果：" + this.db.sets[id].name);
        if (u.coneId && LC.limits[u.coneId]) u.notes.add("光锥「"+u.coneName+"」："+LC.limits[u.coneId]);
        if (u.cfg.eid > 0)
          for (const e of u.ranks)
            if (
              e.text &&
              !Object.keys(e.levels).length &&
              !Object.keys(e.owner).length &&
              !Object.keys(e.team).length
            )
              u.notes.add("需核对星魂 " + e.n + " 的专属分支");
        const passives=u.r[u.side==="Front"?"frontPassives":"backPassives"]||[];
        const missing=passives.filter(p=>!p.found && u.modes[p.key]).map(p=>u.modes[p.key].name||p.key);
        if(missing.length)u.notes.add("未匹配独立被动入口："+missing.join("、")+"，部分效果由羁绊或共用行为处理");
        if (![1321,1310,1308,1410,1307,1005,1210,1105,6042].includes(u.aid))
          u.notes.add("该站位的天赋、行迹和星魂尚未全部逐事件校准。赛季赋能："+(u.side==="Front"?u.star.frontText:u.star.backText));
      }
      for (const [id, n] of Object.entries(this.counts)) {
        const tr = db.traits[id];
        if (!tr) continue;
        const active = tr.layers.filter((l) => (tr.activation === "Equal" ? n === l.n : n >= l.n)).at(-1);
        if (active) this.levels[id] = active;
      }
      this.teamCap=population(db,this.o,wornGems(team,settings),settings);
      this.band=this.levels[101102]?.params;
      this.garden={};this.gardenTeam={};this.gardenStars=0;
      if(this.levels[100202]){
        for(const [id,star] of Object.entries(settings.garden||{}))if(star){
          const p=db.scenario.garden[id].stars[star].p;this.garden[id]=p;this.gardenStars+=star;
          const fields={501:["ExtraHealAddedRatio","ExtraShieldAddedRatio"],504:["ExtraFrontPowerAddedRatio1","ExtraBackPowerAddedRatio1"],
            505:["ExtraHPAddedRatio1"],508:["ExtraSpeedAddedRatio1"],510:["ExtraNormalDamageAddedRatio1","ExtraSkillDamageAddedRatio1"],511:["ExtraLuckChance"]};
          for(const k of fields[id]||[])add(this.gardenTeam,{[k]:p[0]});
        }
        if(this.garden[504] && this.find(1413))add(this.gardenTeam,{ExtraAllDamageTypeAddedRatio1:this.garden[504][1]});
        if(this.garden[409])add(this.gardenTeam,{ExtraAllDamageTypeAddedRatio1:(settings.freedStars||0)*this.garden[409][1]});
      }
      this.bandDotLuck=this.band && this.find(1103)?Math.min(1,this.band[10+Math.min(3,this.find(1103).cfg.star)]*this.band[14]):0;
      this.cloud=this.levels[100702]?.params;this.cloudDist=10000;this.cloudTurns=0;
      this.counterKing=this.levels[200802] && this.u.filter(v=>v.traits.has(200802) && v.side==="Front")
        .sort((a,b)=>b.cfg.gear.filter(Boolean).length-a.cfg.gear.filter(Boolean).length)[0];
      this.counterSupports=this.u.filter(v=>v.traits.has(200802) && v.side==="Back").length;
      const fleet=this.levels[100102]?.params;
      if(fleet){
        const weight={Basic:1,Craftable:2,Radiant:4};
        const count=sum(this.u,v=>sum(v.cfg.gear,(id)=>weight[db.gear[id]?.cat]||0)+sum((v.cfg.fleetTransformed||[]),i=>{
          const item=db.gear[v.cfg.gear[i]];return v.traits.has(100102) ? ({Craftable:1,Radiant:2}[item?.cat]||0) : 0;
        }));
        const tier=[5,6,7,8,9].filter(i=>count>=fleet[i]).length-1;
        this.fleetBonus=count*fleet[0]*fleet[10+2*Math.max(0,tier)];
      }
      this.scriptTeam=0;this.scriptOwners={};
      if(this.levels[100802]){
        const p=this.levels[100802].params;
        for(const v of this.u)for(const g of v.gear){
          const match=(settings.scriptGear||[]).find(x=>x.id && db.gear[x.id].name===g.name.replace(/·特权$/,""));
          if(!match)continue;
          const factor=v.traits.has(100802)?2:1;
          if(match.type==="support")this.scriptTeam+=p[1]*factor;
          else this.scriptOwners[v.id]=(this.scriptOwners[v.id]||0)+p[0]*factor;
        }
      }
      this.dancers = danceSlots(db,team,settings,this.o).pair.map(id=>this.u.find(u=>u.id===id)).filter(Boolean);
      this.dream = this.dancers.length === 2 ? this.levels[101002]?.params : null;
      if(this.dream)this.counter=this.dream[16];
      this.thorn = this.levels[200202]?.params;
      for (const [id, l] of Object.entries(this.levels))
        if (![100402, 101002, 200202, 200502,300202,300302,100602].includes(+id) && l.ability)
          this.warn.add("羁绊专属行为：" + db.traits[id].name);
      this.hys = this.find(1410);
      this.growth = this.hys?.history || 0;
      this.rangerCharge=this.p(this.ranger,"SkillP01",0);
      this.rangerGreed=0;
      this.jadeCharge=0;
      this.jadePawn=0;
      this.threeStarMerchants=this.u.filter(u=>u.traits.has(100602) && u.cfg.star>=3).length;
      this.merchantLuck = this.levels[100602] ? sum(this.u.filter(u=>u.traits.has(100602)),u=>this.levels[100602].params[u.cfg.star])*
        this.levels[100602].params[0]*(1+(this.threeStarMerchants>=3?db.scenario.astropolis[3][0]:0)) : 0;
      this.laserDamage = 0;
      if (this.threeStarMerchants >= 4) this.warn.add("千星宝库和商店奖励按进入战斗时的持有物、队员星级与装备手动配置。");
      if (this.threeStarMerchants >= 6 && this.u.some(u => u.aid === 1414 && u.cfg.star >= 3 && u.traits.has(100602)))
        this.warn.add("丹恒·腾荒佩戴商会星徽时，模型按一名成员计。脚本排除事件 62545，其召唤事件继承星徽的情况待核对。");
      // Firewall auras use distinct normal/super modifier keys. Duplicate keys take the strongest value.
      this.firewall = 0;
      this.superFirewall = 0;
      this.frostEmblems = [];
      for (const u of this.u) for (const g of u.gear) {
        const code = g.ability.split("_").at(-1);
        if (code === "353302") this.firewall = Math.max(this.firewall, g.params[0]);
        if (code === "353402" || code === "353502") this.superFirewall = Math.max(this.superFirewall, g.params[0]);
        if (code === "200202") this.frostEmblems.push({key: u.id + ":冻伤", reduction: g.params[1]});
      }
      if (this.firewall) this.debuff.set("脆弱", Infinity);
      if (this.superFirewall) this.debuff.set("超级脆弱", Infinity);
      this.traveler = {};
      const tier = this.levels[100402];
      if (tier) for (const rule of db.traits[100402].remarks) {
        if (!rule.property) continue;
        const [id] = rule.ids;
        const active = rule.condition === "RoleActivate" ? this.u.some((v) => v.id === id) :
          rule.condition === "EquipActivate" && this.u.some((v) => v.gear.some((g) => g.id === id));
        if (active) add(this.traveler, { [rule.property]: tier.params[0] * tier.params[rule.index] });
      }
      this.swan = this.find(1307);
      this.dahlia = this.find(1321);
      this.kafka = this.find(1005);
      this.ach = this.find(1308);
      this.fly = this.find(1310);
      this.gui = this.find(1210);
      this.pam = this.find(6042);
      this.nat = this.find(1105);
      this.fireKiss = 0;
      this.jing = this.find(1204);
      this.topaz = this.find(1112);
      this.ling = this.find(1222);
      this.night = this.find(1413);
      this.pepper = this.find(1218);
      this.serv = this.find(1103);
      this.fugue = this.find(1225);
      this.hyacine = this.find(1409);
      this.preservation = this.find(1304);
      this.luo = this.find(1203);
      this.fuxuan = this.find(1208);
      this.tune = this.find(1512);
      this.pathMC = this.find(8009);
      this.huohuo = this.find(1217);
      this.petDist = new Map();
      for (const p of [this.jing, this.ling, this.topaz, this.night])
        if (p && (p !== this.night || p.side === "Front")) this.petDist.set(p.id, 10000);
      this.jingStacks = this.p(this.jing, "SkillP01", 3);
      this.scales = this.p(this.serv, "SkillPC01", 1);
      this.nightCharge = 0;
      this.darkTurns = 0;
      this.energyCount = 0;
      this.energyActive = false;
      if (this.night?.side === "Front") this.petDist.set(this.night.id, 0);
      if (this.pepper)
        this.pepper.energy = Math.min(this.pepper.maxSP, this.pepper.energy + this.p(this.pepper, "SkillPC01", 0));
      if (this.night?.side === "Back") this.night.backSpeed = this.p(this.night, "SkillP01", 3);
      if (this.swan?.cfg.eid >= 2) this.swanArc += 30;
      if (this.pam) this.pam.backSpeed = this.p(this.pam, "Skill02", 3, 1);
      if (this.ach) this.ach.notes.add("黄泉当前生命固定伤害的处决分支未计");
      if (this.dahlia?.side === "Front") this.dahlia.notes.add("前台大丽花的结界和追击分支待校准");
      if (this.hys?.side === "Front") this.zone = 3;
      if (this.dahlia?.side === "Back" && this.dahlia.cfg.eid >= 2) {
        this.setStatus(this.dahlia,"败谢", 3);
        for (const ally of this.u) this.implant(ally.r.element, 3);
      }
      I.prepare(this,selection);
      LC.init(this);
      this.panels();
      if(this.strategies.has(350101)) {
        this.initialLucky=new Set(this.u.filter(u=>u.panel.luck>=1).map(u=>u.id));
        this.panels();
      }
    }
    setStatus(owner,key,life){
      this.debuff.set(key,life);if(owner)this.statusOwners.set(key,owner.id);
      if(owner?.coneId===23047)LC.soul(this,owner);
    }
    find(aid) {
      return this.u.find((u) => u.aid === aid);
    }
    supportTarget(u){
      return this.u.find(v=>v.id===u.cfg.supportTarget && v.side==="Front") ||
        this.chosen.get(u.id) || (this.dream && this.dancers.includes(u)?this.dancers.find(v=>v!==u && v.side==="Front"):null) ||
        this.u.find(v=>v!==u && v.side==="Front") || this.u.find(v=>v.side==="Front");
    }
    implant(element, turns) {
      const actor=this.coneActor;
      if(actor?.coneId===23041)(actor.lc.implanted??=new Set()).add(element);
      if(actor?.coneId===23050 && !actor.lc.weakPoint){actor.lc.weakPoint=true;this.sp=Math.min(this.spCap,this.sp+1);}
      this.weak.add(element);
      this.implants.set(element, Math.max(turns, this.implants.get(element) || 0));
    }
    set(u, id, num = id < 300 ? 4 : 2) {
      return (u.sets[id] || 0) >= num;
    }
    list(u, code) {
      return u.gear.filter((g) => g.ability.split("_").at(-1) === code);
    }
    p(u, key, i, def = 0) {
      return u?.modes[key]?.params[i] ?? def;
    }
    chance(source, prob) {
      if (this.o.hitMode === "success") return prob > 0;
      this.rng = (Math.imul(1664525, this.rng) + 1013904223) >>> 0;
      return this.rng / 4294967296 < cap(prob * (1 + (source?.panel.ehr || 0)) * (1 - this.o.effectRes), 0, 1);
    }
    panels() {
      const team = { ...this.db.scenario.levels[this.o.teamLevel].stats };
      add(team,this.gardenTeam);
      if(this.garden[501] && this.hyacine)add(team,{ExtraAllDamageTypeAddedRatio1:Math.min(this.garden[501][2],this.hyacine.attacks)*this.garden[501][1]});
      if(this.cloud)add(team,{ExtraAllDamageTypeAddedRatio1:this.cloudTurns*this.cloud[5]});
      if(this.night && this.dream && (this.night.lc.finished||0)<(this.night.danceAuraEnd||0)){
        const scale=this.dancers.includes(this.dahlia)?1+this.dream[10]:1;
        add(team,{ExtraHPAddedRatio1:this.dream[5]*scale,ExtraHealAddedRatio:this.dream[6]*scale});
      }
      if(this.band){
        const p=this.band, scale=p[14], serv=this.find(1103);
        if(this.find(1309))add(team,{ExtraAllDamageTypeAddedRatio1:(p[5]+this.teamCap*p[4])*scale});
        if(this.find(1317)){const n=(p[6]+p[7]*this.gearCount)*scale;add(team,{ExtraFrontPowerAddedRatio1:n,ExtraBackPowerAddedRatio1:n});}
        if(serv)add(team,{ExtraLuckChance:p[7+Math.min(3,serv.cfg.star)]*scale});
      }
      I.teamStats(this,team);
      if(this.embers?.side==="Back") add(team,{ExtraAllDamageTypeAddedRatio3:this.embers.history*this.levels[300202].params[4]});
      add(team,this.staticPassives.team);
      if(this.boothill) add(team,{BreakDamageAddedRatioBase:this.boothill.history*this.p(this.boothill,"SkillP01",6)});
      if(this.ranger) add(team,{CriticalDamageBase:this.p(this.ranger,"SkillPC01",4)});
      if(this.forge?.side==="Back") add(team,{AllDamageTypeAddedRatio:this.p(this.forge,"SkillP01",2)});
      if(this.tribbie && this.tribbie.turns<(this.tribbie.oracleUntil||0))
        add(team,{AllDamageTypePenetrate:this.p(this.tribbie,"Skill02",0),ExtraLuckDamage:this.p(this.tribbie,"Skill02",2)});
      if (this.gui) add(team, { AttackAddedRatio: this.p(this.gui, "SkillPC01", 4) });
      if (this.nat?.side === "Back") add(team, { AttackAddedRatio: this.p(this.nat, "SkillP01", 7) });
      if (this.luo)
        add(team, { AllDamageTypeAddedRatio: this.p(this.luo, "SkillP01", this.luo.side === "Back" ? 4 : 2) });
      if (this.hyacine) {
        add(team, { ExtraSpeedAddedRatio1: this.p(this.hyacine, "SkillPC02", 0) });
        if (this.hyacine.side === "Back")
          add(team, {
            HPAddedRatio: this.p(this.hyacine, "SkillPC02", 1),
            HPDelta: this.p(this.hyacine, "SkillPC02", 2),
          });
      }
      if (this.fuxuan)
        add(team, {
          CriticalChanceBase: this.p(this.fuxuan, "SkillPC01", 6),
          AllDamageTypeAddedRatio: this.p(this.fuxuan, "SkillPC01", 4),
        });
      if (this.preservation) add(team, { ExtraLuckChance: this.p(this.preservation, "SkillPC01", 1) });
      if (this.find(1408)?.side === "Back")
        add(team, { ExtraLuckChance: this.p(this.find(1408), "SkillPC01", 0) });
      if (this.tune) add(team, { CriticalDamageBase: this.p(this.tune, "SkillP01", 9) * this.u.length });
      if (this.fugue?.side === "Back") add(team, { BreakDamageAddedRatioBase: this.p(this.fugue, "Skill02", 0) });
      for (const l of Object.values(this.levels)) add(team, l.all);
      for (const u of this.u) {
        if (u.backCone) add(team, u.backCone.team);
        for (const e of u.ranks) add(team, e.team);
        for (const g of u.gear) {
          const a = g.params,
            k = g.ability.split("_").at(-1);
          if (k === "0203") add(team, { ExtraFrontPowerAddedRatio1: a[1], ExtraBackPowerAddedRatio1: a[1] });
          if (k === "010602") add(team, { ExtraSpeedAddedRatio1: a[2] });
          if (k === "0407") add(team, { ExtraLuckChance: a[2] });
          if (k === "0505") add(team, { ExtraHPAddedRatio1: a[2] });
          if (k === "0606") add(team, { ExtraAllDamageReduce: a[1] });
          if (k === "200702") add(team, { ElationDamageAddedRatioBase: a[0] });
        }
      }
      for (const u of this.u) {
        const st = add({}, u.effective);
        if(this.garden[505] && u.aid===1404)add(st,{ExtraLuckDamage:this.garden[505][1]});
        if(this.garden[508] && u.aid===1402)add(st,{ExtraSpeedAddedRatio1:this.garden[508][1]});
        if(this.garden[510] && u.aid===1405)add(st,{ExtraSkillDamageAddedRatio1:this.garden[510][1]});
        if(this.levels[100802])add(st,{ExtraAllDamageTypeAddedRatio1:this.scriptTeam+(this.scriptOwners[u.id]||0)});
        if((u.lc.finished||0)<(u.sparkleCdEnd||0))add(st,{CriticalDamageBase:u.sparkleCd});
        if((u.lc.finished||0)<(u.sundayDmgEnd||0))add(st,{AllDamageTypeAddedRatio:u.sundayDmg});
        if(this.blessed && this.blessed.caster.turns<this.blessed.until){
          add(st,{CriticalDamageBase:this.blessed.cd});if(u===this.blessed.target)add(st,{SpeedAddedRatio:this.blessed.speed});
        }
        if(this.band && this.find(1501))add(st,{ExtraSpeedAddedRatio1:this.band[0]*(u.cfg.star===1?1:this.band[u.cfg.star-1])*this.band[14]});
        if(this.counterKing===u){const p=this.levels[200802].params;add(st,{ExtraAllDamageTypeAddedRatio1:p[0]*this.counterSupports,ExtraHPAddedRatio1:p[1]*this.counterSupports});}
        if(u.traits.has(100102) && this.fleetBonus)add(st,{ExtraAllDamageTypeAddedRatio1:this.fleetBonus});
        if(this.levels[400202] && u.r.cost===4 && u.traits.has(400202)){
          const n=this.levels[400202].params[0];
          add(st,{ExtraAllDamageTypeAddedRatio1:n,ExtraSpeedAddedRatio1:n,ExtraFrontPowerAddedRatio1:n,ExtraBackPowerAddedRatio1:n,ExtraLuckChance:n,ExtraLuckDamage:n});
        }
        if(this.levels[400302] && u.traits.has(400302)){
          const l=this.levels[400302],n=l.params[0]*sum(this.u.filter(v=>v!==u && (l.n>=2 || v.side===u.side)),v=>v.cfg.star===1?1:l.params[v.cfg.star-1]);
          add(st,{ExtraAllDamageTypeAddedRatio1:n,ExtraSpeedAddedRatio1:n});
        }
        if(this.dream && (u.lc.finished||0)<(u.danceSkillEnd||0))add(st,{AllDamageTypeAddedRatio:this.dream[8]*(this.dancers.includes(this.dahlia)?1+this.dream[10]:1)});
        I.unitStats(this,u,st);
        if(u.traits.has(100602)) add(st,{ExtraLuckChance:this.merchantLuck,ExtraLuckDamage:this.merchantLuck});
        if(u.traits.has(300302) && this.levels[300302]?.n>=2) {
          const p=this.levels[300302].params;
          const weight=sum(this.u.filter(v=>v.traits.has(300302)),v=>v.cfg.star===1?1:p[v.cfg.star]);
          add(st,{ExtraAllDamageTypeAddedRatio1:p[0]*weight,ExtraSpeedAddedRatio1:p[1]*weight});
        }
        if(u===this.embers && u.side==="Front") add(st,{ExtraAllDamageTypeAddedRatio3:u.history*this.levels[300202].params[2],ExtraSpeedAddedRatio1:u.history*this.levels[300202].params[3]});
        add(st,this.staticPassives.self[u.id]);
        if(u===this.xueyi)add(st,{BreakDamageAddedRatioBase:this.p(u,"SkillP01",4)});
        if(u===this.tribbie && u.side==="Back")add(st,{AllDamageTypeAddedRatio:this.p(u,"SkillP01",2)*Math.min(this.p(u,"SkillP01",3),u.follow)});
        if(this.welt?.side==="Back" && u.turns<(u.weltUntil||0))
          add(st,{AllDamageTypeAddedRatio:(u.weltStacks||0)*this.p(this.welt,"SkillP01",3)});
        if(this.blade?.side==="Back") {
          const blade=this.blade;
          if(u===blade)add(st,{AllDamageTypeAddedRatio:this.p(blade,"SkillP01",0)});
          if(u===blade || u===this.u.find(v=>v.side==="Front"))add(st,{AllDamageTypeAddedRatio:(blade.rebirth||0)*this.p(blade,"SkillPC01",2)});
        }
        if(u===this.embers && u.transformed) add(st,{AttackAddedRatio:this.p(u,"SkillP02",3),HPAddedRatio:this.p(u,"SkillP02",4)});
        if(u===this.feixiao && u.turns<(u.buffUntil||0)) add(st,{AllDamageTypeAddedRatio:this.p(u,"SkillP01",4)});
        if(u===this.tempered && this.gearCount>0) add(st,{AllDamageTypeAddedRatio:this.p(this.forge,"SkillPC01",0)+this.gearCount*this.p(this.forge,"SkillPC01",1)});
        if(this.forge?.side==="Back" && u===this.forge) add(st,{CriticalChanceBase:this.p(u,"Skill03",1),CriticalDamageBase:this.p(u,"Skill03",2),AllDamageTypeAddedRatio:this.p(u,"SkillP01",4)});
        if(this.yunli?.side==="Back" && u===this.yunli) add(st,{AttackAddedRatio:this.p(u,"SkillP01",4)});
        if(this.myd?.side==="Back") {
          const m=this.myd;
          if(u===m || u===this.u.find(v=>v.side==="Front")) add(st,{ExtraAllDamageTypeAddedRatio1:this.p(m,"SkillPC01",0)});
          if(u===m) add(st,{CriticalChanceBase:this.p(u,"SkillP01",0),ExtraHPAddedRatio1:Math.min(this.p(u,"SkillPC01",2),u.mydSpecial||0)*this.p(u,"SkillPC01",1)});
        }
        if(u===this.ranger && u.cfg.eid>=4 && u.turns-u.turnLastUlt<(u.ranks.find(r=>r.n===4)?.params[1]||0)) add(st,{AttackAddedRatio:u.ranks.find(r=>r.n===4)?.params[0]||0});
        if(this.hanya && u.turns<(u.hanyaUntil||0))add(st,{AttackAddedRatio:this.p(this.hanya,"Skill03",1)});
        if(this.hanya && u.turns<(u.burdenUntil||0))add(st,{AllDamageTypeAddedRatio:this.p(this.hanya,"SkillP01",0)});
        if(u.aid===1505) add(st,{ExtraAllDamageTypeAddedRatio1:(u.history+Math.min(u.finishedUlts||0,this.p(u,"SkillPC02",1)))*this.p(u,"SkillPC02",0)});
        if(this.march && u===this.chosen.get(this.march.id)) {
          add(st,{SpeedAddedRatio:this.p(this.march,"Skill02",0),ExtraAllDamageTypeAddedRatio1:this.p(this.march,"Skill02",1)});
          if (u.turns < (u.marchUntil || 0)) add(st,{CriticalDamageBase:this.p(this.march,"Skill11",5),BreakDamageAddedRatioBase:this.p(this.march,"Skill11",6)});
        }
        if(this.jade && u===this.chosen.get(this.jade.id)) add(st,{SpeedDelta:this.p(this.jade,"Skill02",0),CriticalDamageBase:this.p(this.jade,"Skill02",1)});
        if(u===this.jade) add(st,{CriticalDamageBase:this.jadePawn*this.p(u,"SkillP01",3),AttackAddedRatio:this.jadePawn*this.p(u,"SkillP01",5)});
        add(st, u.star.stats);
        add(st, team);
        add(st, this.traveler, u.traits.has(100402) ? 2 : 1);
        if (this.pathMC)
          add(st, {
            [u.r.path === "Elation" ? "ElationDamageAddedRatioBase" : "AllDamageTypeAddedRatio"]: this.p(
              this.pathMC,
              "SkillP01",
              u.r.path === "Elation" ? 3 : 4,
            ),
          });
        if (this.energyActive && u.traits.has(200902))
          add(st, { ExtraAllDamageTypeAddedRatio1: this.levels[200902].params[1] });
        if (u === this.preservation)
          add(st, { ExtraLuckChance: this.p(u, "SkillPC01", 2), CriticalChanceBase: this.p(u, "SkillPC01", 3) });
        if (u === this.hyacine && u.side === "Back") add(st, { CriticalChanceBase: this.p(u, "SkillPC02", 3) });
        if (u === this.night && u.side === "Back") add(st, { CriticalChanceBase: this.p(u, "SkillP01", 6) });
        if (this.huohuo && u !== this.huohuo && u.turns < (u.hhUntil || 0))
          add(st, { AttackAddedRatio: this.p(this.huohuo, "Skill03", 1) });
        const cone = u.coneId,
          cp = u.coneParams;
        if (cone === 21003) add(st, { CriticalChanceBase: cp[1] });
        if (cone === 21005)
          add(st, { AttackAddedRatio: cp[0] * [u.basics, u.skills, u.ults].filter(Boolean).length });
        if (cone === 21042 && u.turns - u.turnLastUlt < cp[2]) add(st, { CriticalChanceBase: cp[1] });
        if (cone === 21045 && u.turns - u.turnLastUlt < cp[2]) add(st, { SpeedAddedRatio: cp[1] });
        if (cone === 21047 && u.turns - (u.lastBreak ?? 0) < cp[2]) add(st, { SpeedAddedRatio: cp[1] });
        if (cone === 22005) add(st, { AttackAddedRatio: cp[1] * Math.min(u.skills, cp[2]) });
        if (cone === 24000) add(st, { AttackAddedRatio: cp[0] * Math.min(u.attacks, cp[1]) });
        if (this.set(u, 134) && u.turns - (u.lastBasic ?? -100) < 2) add(st, { AttackAddedRatio: 0.2 });
        if (this.set(u, 124)) {
          const speed = sheet(u.r).speed + u.speedDelta;
          add(st, { CriticalChanceBase: speed < 95 ? 0.32 : speed < 110 ? 0.2 : 0 });
        }
        if (u === this.u.find((a) => a.side === "Front"))
          for (const z of this.u) if (z !== u && this.set(z, 317)) add(st, { AttackAddedRatio: 0.12 });
        if (u === this.fly) {
          add(st, { StatusResistanceBase: this.p(u, "SkillP01", 3) + (u.cfg.eid >= 4 ? 0.5 : 0) });
        }
        for (const e of u.ranks) add(st, e.owner);
        const att = u.r.att.find((x) => x.e === u.cfg.eid && x.s === u.cfg.star);
        if (att) add(st, att.stats);
        for (const id of u.traits) if (this.levels[id]) add(st, this.levels[id].member);
        for (const g of u.gear) {
          add(st, g.stats);
          const a = g.params,
            k = g.ability.split("_").at(-1);
          if (k === "0101") add(st, { ExtraSpeedAddedRatio1: a[1] * u.turns });
          if (k==="040602") add(st,{ExtraFrontPowerAddedRatio1:(u.armorStacks||0)*a[2],ExtraBackPowerAddedRatio1:(u.armorStacks||0)*a[2]});
          if (k==="201102") {
            const shieldBase=this.db.numeric.stars[u.id+"/"+u.cfg.star].values.ExtraShieldBase||0;
            add(st,{ExtraAllDamageTypeAddedRatio1:shieldBase*(1+(st.ExtraShieldAddedRatio||0))*a[1]});
          }
          if (k === "0102")
            add(st, { ExtraFrontPowerAddedRatio1: a[2] * u.attacks, ExtraBackPowerAddedRatio1: a[2] * u.attacks });
          if (k === "010502") add(st, { ExtraAllDamageTypeAddedRatio1: a[3] * (u.basics + u.skills) });
          if (k === "020802") {
            const n = u.cfg.star >= 3 ? a[5] : u.cfg.star === 2 ? a[4] : 1;
            add(st, { ExtraSpeedAddedRatio1: a[2] * n, ExtraAllDamageTypeAddedRatio1: a[3] * n });
          }
          if (k === "020702") add(st, { ExtraAllDamageTypeAddedRatio1: a[2] * u.spent });
          if (k === "020502")
            add(st, { ExtraAllDamageTypeAddedRatio1: a[2] * a[4], ExtraHPAddedRatio1: a[3] * a[4] });
          if (k === "030702")
            add(st, { ExtraAllDamageTypeAddedRatio1: a[2] + (this.o.enemyType === "boss" ? a[3] : 0) });
          if (k === "030602") {
            if (u.r.path === "Memory")
              add(st, { ExtraFrontPowerAddedRatio1: a[2], ExtraBackPowerAddedRatio1: a[2] });
            else if (u.r.path === "Elation")
              add(st, { ElationDamageAddedRatioBase: a[3], ExtraElationDamageAddedRatio1: a[4] });
            else add(st, { ExtraAllDamageReduce: a[5] });
          }
          if (k === "040802")
            add(st, {
              ExtraLuckChance: Math.min(a[4], u.ults) * a[2],
              ExtraLuckDamage: Math.max(0, u.ults - a[4]) * a[3],
            });
          if (k === "200302")
            add(st, {
              ExtraFrontPowerAddedRatio1: a[0] * Math.min(a[1], u.attacks),
              ExtraBackPowerAddedRatio1: a[0] * Math.min(a[1], u.attacks),
            });
          if (k === "200502") add(st, { BreakDamageAddedRatioBase: a[0] });
          if (k === "200602") add(st, { AllDamageTypeAddedRatio: a[0] * (this.u.length + this.petDist.size) });
          if (k === "353203")
            add(st, {
              ExtraSkillDamageAddedRatio1: a[1],
              ExtraUltraDamageAddedRatio1: a[1] + a[2] * Math.min(a[3], u.flagSkills || 0),
            });
          if (k === "353204") add(st, { ExtraNormalDamageAddedRatio1: a[1] });
          if ((k === "0204" && u.side === "Front") || (k === "0304" && u.side === "Back"))
            add(st, { ExtraLuckDamage: a[2] });
        }
        if (this.set(u, 105)) add(st, { AttackAddedRatio: 0.05 * Math.min(5, u.attacks) });
        if (this.set(u, 109) && u.turns - u.turnLastSkill < 1) add(st, { AttackAddedRatio: 0.2 });
        if (this.set(u, 104) && u.turns - u.turnLastUlt < 2) add(st, { CriticalDamageBase: 0.25 });
        if (this.set(u, 316) && u.turns - u.turnLastFire < 1) add(st, { BreakDamageAddedRatioBase: 0.4 });
        if (this.set(u, 326) && u.follow && u.turns - (u.lastFollow ?? -100) < 2)
          add(st, { AttackAddedRatio: 0.24 });
        if (this.set(u, 303))
          add(st, { AttackAddedRatio: Math.min(0.25, 0.25 * (st.StatusProbabilityBase || 0)) });
        if (this.set(u, 304) && (st.StatusProbabilityBase || 0) >= 0.5) add(st, { DefenceAddedRatio: 0.15 });
        if (this.set(u, 314) && this.u.some((p) => p !== u && p.r.path === u.r.path))
          add(st, { CriticalChanceBase: 0.12 });
        LC.stats(this,u,st);
        const q = sheet(u.r, st, u.base);
        q.speed += u.speedDelta;
        if (u === this.fly) q.speed += this.p(u, "Skill03", 2, 0);
        q.speed =
          q.speed * (1 + (st.ExtraSpeedAddedRatio1 || 0)) * (1 + (st.ExtraSpeedAddedRatio2 || 0)) * u.backSpeed;
        const light=this.lights.get(u.id);
        if(light?.id===100401){
          const gain=Math.floor(q.speed/100+1e-10)*light.params[1];
          add(st,{ExtraFrontPowerAddedRatio1:gain,ExtraBackPowerAddedRatio1:gain});
        }
        for (const g of this.list(u, "0107")) {
          const a = g.params,
            n = Math.floor(q.speed / a[2] + 1e-10);
          add(st, { ExtraFrontPowerAddedRatio1: a[3] * n, ExtraBackPowerAddedRatio1: a[4] * n });
        }
        q.front = u.star.front * (1 + (st.ExtraFrontPowerAddedRatio1 || 0));
        q.back = u.star.back * (1 + (st.ExtraBackPowerAddedRatio1 || 0));
        if(u===this.march) q.back+=u.history;
        q.hp *= (1 + (st.ExtraHPAddedRatio2 || 0)) * (1 + (st.ExtraHPAddedRatio1 || 0));
        if(u===this.myd && u.side==="Back")q.hp*=1+this.p(u,"SkillP01",3);
        q.atk *= 1 + (st.ExtraAttackAddedRatio1 || 0);
        let rawLuck=u.star.luck + (st.ExtraLuckChance || 0);
        q.luckDmg = u.star.luckDmg + (st.ExtraLuckDamage || 0);
        for (const g of this.list(u, "0405"))
          rawLuck+=Math.min(g.params[4], Math.max(0, Math.floor((q.hp - g.params[2]) / 1000)) * g.params[3]);
        q.luck=cap(rawLuck,0,1);
        if(light?.id===120201)q.luckDmg+=rawLuck;
        const overflow=this.strategies.get(254101);
        if(overflow)q.luckDmg+=Math.max(0,rawLuck-overflow[2])*100*overflow[3];
        if(this.initialLucky?.has(u.id))q.luckDmg+=this.strategies.get(350101)[2];
        if(this.strategies.has(351601))add(st,{ExtraAllDamageTypeAddedRatio1:st.ExtraAllDamageReduce||0});
        q.boost =
          (1 + (st.ExtraAllDamageTypeAddedRatio1 || 0)) *
            (1 + (st.ExtraAllDamageTypeAddedRatio3 || 0)) *
            (1 + (st.ExtraAllDamageTypeAddedRatio4 || 0)) -
          1;
        q.dotAmp = st.ExtraDOTDamageAddedRatio1 || 0;
        q.breakAmp = st.ExtraElementDamageAddedRatio1 || 0;
        q.reduction = st.ExtraAllDamageReduce || 0;
        q.healAmp = st.ExtraHealAddedRatio || 0;
        q.shieldAmp = st.ExtraShieldAddedRatio || 0;
        q.breakEff = (st.StanceBreakAddedRatio || 0) + (this.field ? this.p(this.dahlia, "Skill02", 1) : 0);
        q.elation = st.ElationDamageAddedRatioBase || 0;
        if (this.set(u, 325)) {
          const p = this.db.sets[325].rules[0].params;
          u.maxElation = Math.max(u.maxElation || 0, q.elation);
          q.cd += u.maxElation >= p[2] ? p[4] : u.maxElation >= p[1] ? p[3] : 0;
        }
        if (this.set(u, 318) && this.petDist.has(u.id)) q.cd += this.db.sets[318].rules[0].params[1];
        q.bonus = st.AllDamageTypeAddedRatio || 0;
        q.elemental = st[u.r.element + "AddedRatio"] || 0;
        q.energy = u.energy;
        q.shield = u.shield;
        u.stat = st;
        u.panel = q;
        u.shared = 0;
        u.sharedSpeed=0;
      }
      const exchange=this.strategies.get(250901);
      const frontLead=this.u.find(u=>u.side==="Front"),backLead=this.u.find(u=>u.side==="Back");
      if(exchange && frontLead && backLead && !this.exchangeBonus)
        this.exchangeBonus={front:backLead.panel.back*exchange[1],back:frontLead.panel.front*exchange[2]};
      if (this.march && this.chosen.has(this.march.id))
        this.chosen.get(this.march.id).panel.front+=this.march.panel.back*this.p(this.march,"Skill02",2);
      if(this.hanya) for(const u of this.u) if(u.turns<(u.hanyaUntil||0))u.panel.speed+=u.hanyaSpeed;
      if (this.dream) {
        const [x, y] = this.dancers;
        const take = this.dream[1],
          speed = this.dream[2];
        const sx = x.panel.speed,
          sy = y.panel.speed,
          gx = Math.max(x.panel.front, x.panel.back) * take,
          gy = Math.max(y.panel.front, y.panel.back) * take;
        for (const [a, g, spd] of [
          [x, gy, sy],
          [y, gx, sx],
        ]) {
          a.shared = a.cfg.receiveDancePower === false ? 0 : g;
          a.panel.front += a.shared;
          a.panel.back += a.shared;
          a.sharedSpeed=spd*speed;
          a.panel.speed += a.sharedSpeed;
          if (a.emblem) {
            const f = this.dancers.some((z) => z.aid === 1321) ? 1 + this.dream[10] : 1;
            a.panel.front += a.star.front * this.dream[13] * f;
            a.panel.back += a.star.back * this.dream[13] * f;
            a.panel.speed += this.dream[14] * f;
          }
        }
      }
      for(const [id,light] of this.lights) {
        const u=this.u.find(v=>v.id===id);
        if(light.id===100403)u.panel.front+=u.star.front*(u.stat.ExtraFrontPowerAddedRatio1||0)*light.params[1];
        if(light.id===100404)u.panel.back+=u.star.back*(u.stat.ExtraBackPowerAddedRatio1||0)*light.params[1];
        if(light.id===100411)u.panel.speed+=(u.base.Speed+(u.stat.BaseSpeed||0))*(u.stat.ExtraSpeedAddedRatio1||0)*light.params[1];
      }
      if(this.exchangeBonus){frontLead.panel.front+=this.exchangeBonus.front;backLead.panel.back+=this.exchangeBonus.back;}
      const buffs = {};
      for (const u of this.u) {
        if (this.set(u, 302) && u.panel.speed >= 120) add(buffs, { atk: 0.08 });
        if (this.set(u, 310) && u.panel.resist >= 0.3) add(buffs, { cd: 0.1 });
        if (this.set(u, 330) && u.panel.speed >= 145) buffs.be = 0.18;
      }
      for (const u of this.u) {
        const q = u.panel,
          s = u.stat;
        q.atk += u.base.Attack * ((buffs.atk || 0) + (this.set(u, 301) && q.speed >= 120 ? 0.12 : 0));
        q.cd += buffs.cd || 0;
        q.be += buffs.be || 0;
        if (this.set(u, 307) && q.speed >= 145) q.be += 0.2;
        if (this.set(u, 305) && q.cd >= 1.2 && !u.firstHit) q.crit += 0.6;
        if (this.set(u, 319) && q.hp >= 5000) q.cd += 0.28;
        if (this.set(u, 315) && this.u.reduce((n, v) => n + v.follow, 0) >= 5) q.cd += 0.25;
        if (this.dahlia?.side === "Back")
          q.be += this.p(this.dahlia, "SkillP01", 8) + (this.dahlia.cfg.eid >= 6 ? 1.5 : 0);
        if (u === this.fly) {
          const traces = u.r.trial.talents;
          q.be += traces?.Point06?.params[0] || 0;
          const conversion = traces?.Point08?.params;
          if (conversion) q.be += Math.max(0, Math.floor((q.atk - conversion[0]) / conversion[1])) * conversion[2];
        }
        if(u===this.boothill) {
          const p=u.r.trial.talents?.Point06?.params;
          if(p) {q.crit+=Math.min(p[1],q.be*p[0]);q.cd+=Math.min(p[3],q.be*p[2]);}
        }
        q.crit = cap(q.crit, 0, 1);
        q.energy = u === this.ach ? this.charge : u.energy;
        q.shield = u.shield;
      }
    }
    snapshot() {
      this.panels();
      const z = { t: this.t, total: this.teamDmg, trait: this.sideDmg, strategy:this.strategyDmg, units: {} };
      if(this.cloud)z.cloudTurns=this.cloudTurns;
      for (const u of this.u)
        z.units[u.id] = {
          ...u.panel,
          chargeRate: sum(this.list(u, "0308"), (g) => g.params[3]),
          energyCap: u.maxSP,
          hitsTaken: u.hitsTaken,
          hitEnergy: u.hitEnergy,
          history: u===this.hys?this.growth:u.aid===1505?u.history+Math.min(u.finishedUlts||0,this.p(u,"SkillPC02",1)):u.history,
          shared: u.shared,
          sharedSpeed:u.sharedSpeed,
          damage: u.damage,
        };
      if (this.line.at(-1)?.t === this.t) this.line[this.line.length - 1] = z;
      else this.line.push(z);
    }
    row(u, label, amount = 0, kind = "", trigger = "", neutralActor = "深红荆棘", sourceId=0) {
      if (this.logs.length >= 150000) throw Error("本次超过十五万条事件，请缩短行动值窗口。");
      this.logs.push({
        av: this.t,
        id: u?.id || sourceId,
        actor: u?.name || neutralActor,
        label,
        amount,
        kind,
        trigger,
        power: u ? u.panel[u.side === "Front" ? "front" : "back"] : 0,
      });
    }
    gearVulnerability() {
      return (this.levels[100902]?.params[1]||0)+this.superFirewall + Math.max(this.firewall, this.debuff.has("脆弱") ? this.fragile || 0 : 0);
    }
    frostDefenseDown() {
      return sum(this.frostEmblems, e => this.dot.has(e.key) ? e.reduction : 0);
    }
    hit(u, kind, base, label, opts = {}) {
      if (!(base > 0 && Number.isFinite(base))) return;
      LC.contact(this,u,kind);
      const q = u.panel,
        st = u.stat,
        p = opts.power ?? q[u.side === "Front" ? "front" : "back"],
        br = ["break", "super"].includes(kind),
        isDot = kind === "dot";
      let def = (opts.ignore || 0) + this.frostDefenseDown(),
        pen = opts.pen || 0,
        vul = this.gearVulnerability(),
        bonus = st.AllDamageTypeAddedRatio || 0,
        crit = q.crit,
        cd = q.cd;
      const cone = u.coneId,
        cp = u.coneParams,
        negative = this.dot.size + this.debuff.size + (this.swan ? 1 : 0);
      const lc=LC.damage(this,u,kind,opts.element||u.r.element,negative);
      def+=lc.def;vul+=lc.vul;crit+=lc.crit;cd+=lc.cd;bonus+=lc.bonus;
      if (u === this.ach && u.turns < (u.thunderUntil || 0))
        bonus += (u.thunder || 0) * (u.r.trial.talents?.Point08?.params[0] || 0);
      if (this.debuff.has("攻陷")) def += this.ensnare;
      if(this.debuff.has("失重"))def+=this.p(this.welt,"SkillP01",1);
      if(this.tribbie && this.tribbie.turns<(this.tribbie.fieldUntil||0))vul+=this.p(this.tribbie,"Skill03",1);
      bonus += opts.bonus || 0;
      if (u===this.anaxa && this.weak.size>=this.p(u,"SkillP01",2)) bonus+=this.p(u,"SkillP01",0);
      if (u===this.boothill && u.duel) vul+=this.p(u,"Skill02",0);
      if (this.ranger) {
        def+=this.p(this.ranger,"Skill02",3);
        if (kind==="follow") cd+=this.p(this.ranger,"SkillPC01",1);
        if (u===this.ranger && kind==="follow") bonus+=this.p(u,"SkillPC01",0)+this.rangerGreed*this.p(u,"SkillPC01",3);
        if (this.ranger.cfg.eid>=1) vul+=this.ranger.ranks[0]?.params[0]||0;
        if(this.ranger.cfg.eid>=6) {
          const p=this.ranger.ranks.find(r=>r.n===6).params;
          pen+=p[0];if(u===this.ranger)bonus+=Math.min(this.rangerCollected||0,p[2])*p[1];
        }
      }
      if(this.forge?.side==="Back") {
        def+=this.p(this.forge,"Skill03",0);vul+=this.p(this.forge,"Skill03",3);
        if(kind==="ult")bonus+=this.p(this.forge,"SkillP01",3);
      }
      if(this.debuff.has("寒鸦易伤"))vul+=this.p(this.hanya,"Skill02",3);
      if(this.debuff.has("狐祈减防"))def+=this.p(this.fugue,"Skill02",3);
      if (this.hys?.cfg.eid >= 4 && this.zone) pen += 0.2;
      if (this.hys?.cfg.eid >= 2 && this.zone && u !== this.hys)
        bonus += this.hys.side === "Back" ? 0.9 : Math.min(0.9, 0.75 * this.hys.panel.ehr);
      if (this.debuff.has("吞火")) vul += this.fireKiss * this.p(this.gui, "SkillP01", 3);
      if(br && this.fugue) vul+=(this.fugueStacks||0)*this.p(this.fugue,"SkillP01",2);
      if (this.debuff.has("帕姆易伤")) vul += this.p(this.pam, "Skill02", 1);
      if (this.debuff.has("大丽花易伤")) vul += 0.12;
      if (this.topaz)
        vul +=
          this.p(this.topaz, "SkillP01", this.topaz.side === "Back" ? 4 : 3) +
          (kind === "follow" ? this.p(this.topaz, "Skill02", 1) : 0);
      if (this.debuff.has("醇醉")) vul += this.p(this.ling, "Skill03", 3);
      if (u === this.night && u.side === "Front" && this.petDist.has(u.id))
        bonus += u.pet.SkillP01?.params[0] || 0;
      if (this.darkTurns > 0 && this.night) {
        vul +=
          this.night.side === "Back"
            ? this.p(this.night, "Skill11", 3)
            : this.p(this.night, "Skill03", 3) + this.p(this.night, "SkillPC01", 0);
        if (u === this.night)
          bonus += this.night.side === "Back" ? this.p(u, "Skill11", 2) : this.p(u, "Skill03", 2);
      }
      if (this.levels[200302] && this.o.enemyType === "boss") vul += this.levels[200302].params[5];
      if (this.pepper && this.dot.has(this.pepper.id + ":烬煨")) {
        const stacks = (this.ash || 1) - 1;
        vul += this.p(this.pepper, "SkillP01", 1) + stacks * this.p(this.pepper, "SkillP01", 2);
        if (isDot) vul += this.p(this.pepper, "SkillP01", 6) + stacks * this.p(this.pepper, "SkillP01", 7);
        if (kind === "ult" && this.pepper.turns < (this.pepper.fieldUntil || 0))
          vul += this.p(this.pepper, "Skill03", 2);
      }
      if (this.swan?.cfg.eid >= 4) vul += 0.2;
      if (u === this.fly && u.cfg.eid >= 6) pen += 0.2;
      if (isDot && this.kafka?.cfg.eid >= 2) bonus += 0.33;
      if (isDot && this.debuff.has("卡芙卡持续易伤")) vul += 0.3;
      if (cone === 21001) bonus += cp[0] * Math.min(cp[1], negative);
      if (cone === 21006 && kind === "follow") bonus += cp[0];
      if (cone === 21008 && isDot) bonus += cp[1];
      if (cone === 21010) bonus += cp[0] * Math.min(cp[1], u.coneHits || 0);
      if (cone === 21013 && kind === "ult") bonus += cp[0];
      if (cone === 21043) bonus += cp[1] * this.u.filter((x) => x.shield > 0).length;
      if (cone === 21051 && kind === "basic" && u.turns - u.turnLastUlt < cp[2]) bonus += cp[1];
      if (cone === 22002 && u.turns - u.turnLastUlt < cp[2]) bonus += cp[1];
      if (cone === 22004) bonus += cp[1] * Math.min(7, this.weak.size);
      if (cone === 24000 && u.turns - (u.lastBreak ?? -100) < cp[3]) bonus += cp[2];
      if (this.set(u, 120) && kind === "ult" && u.turns - (u.lastFollow ?? -100) < 1) bonus += 0.36;
      if (this.set(u, 122) && ["ult", "skill"].includes(kind))
        bonus += 0.2 + (kind === "skill" && u.extraSkill ? 0.25 : 0);
      if (this.set(u, 134) && kind === "basic") bonus += 0.36;
      for (const z of this.u) if (z !== u && z.r.element === u.r.element && this.set(z, 312)) bonus += 0.1;
      if (this.debuff.has("败谢")) def += this.p(this.dahlia, "Skill03", 2);
      if (this.debuff.has("天鹅减防")) def += this.p(this.swan, "Skill02", 3);
      if (this.zone && this.hys) def += this.p(this.hys, "Skill03", 2);
      if (this.swan?.side === "Back") vul += this.p(this.swan, "SkillP01", 8);
      if (this.debuff.has("共舞易伤")) vul += this.dream[3] * (this.dancers.some((a) => a.aid === 1321) ? 2 : 1);
      if (this.debuff.has("海瑟音易伤"))
        vul += this.p(this.hys, "Skill02", 2, this.hys?.side === "Front" ? 0.2 : 0.25);
      if (this.dahlia?.side === "Back") {
        pen += this.p(this.dahlia, "SkillP01", 5) * sum(this.u, (a) => a.cfg.star);
        if (this.dahlia.cfg.eid >= 2) pen += 0.2;
      }
      if (
        this.swan?.cfg.eid >= 1 &&
        this.swanArc > 0 &&
        ["Wind", "Physical", "Fire", "Thunder"].includes(opts.element || u.r.element)
      )
        pen += 0.25;
      if (this.set(u, 108)) def += 0.1 + (this.weak.has("Quantum") ? 0.1 : 0);
      if (this.set(u, 116)) def += 0.06 * Math.min(3, this.dot.size + (this.swan ? 1 : 0));
      if (this.set(u, 119) && br) def += (q.be >= 1.5 ? 0.1 : 0) + (kind === "super" && q.be >= 2.5 ? 0.15 : 0);
      if (this.set(u, 102) && kind === "basic") bonus += 0.1;
      if (this.set(u, 107) && kind === "skill") bonus += 0.12;
      if (this.set(u, 115, 2) && kind === "follow") bonus += 0.2;
      if (this.set(u, 306) && crit >= 0.5 && ["ult", "follow"].includes(kind)) bonus += 0.15;
      if (this.set(u, 309) && crit >= 0.7 && ["basic", "skill"].includes(kind)) bonus += 0.2;
      if (this.set(u, 311)) bonus += q.speed >= 160 ? 0.18 : q.speed >= 135 ? 0.12 : 0;
      if (this.set(u, 322) && isDot) bonus += q.atk >= 3600 ? 0.24 : q.atk >= 2400 ? 0.12 : 0;
      if (this.set(u, 328) && u.maxSP >= 200) bonus += Math.min(0.32, 0.002 * (u.maxSP - 200));
      if (this.set(u, 315) && kind === "follow")
        bonus +=
          0.05 *
          Math.min(
            5,
            sum(this.u, (x) => x.follow),
          );
      if (this.set(u, 117, 2) && this.debuff.size + this.dot.size > 0) bonus += 0.12;
      if (this.set(u, 117)) {
        const active = u.turns - (u.lastDebuff ?? -100) < 1;
        if (active) crit += 0.04;
        cd += (negative >= 3 ? 0.12 : negative >= 2 ? 0.08 : 0) * (active ? 2 : 1);
      }
      if (this.set(u, 112) && this.debuff.size + this.dot.size) crit += 0.1;
      if (u === this.ach && u.cfg.eid >= 1 && this.debuff.size + this.dot.size) crit += 0.18;
      if (u === this.ach && u.cfg.eid >= 6 && kind === "ult") pen += 0.2;
      if (this.ach?.cfg.eid >= 4 && kind === "ult") vul += 0.08;
      if (u === this.fly && u.cfg.eid >= 1 && kind === "skill") def += 0.15;
      if (u === this.swan && !br) bonus += Math.min(0.72, q.ehr * 0.6);
      if (u === this.hys && !br)
        bonus += u.side === "Back" ? this.p(u, "SkillP01", 5) : Math.min(0.9, (0.9 * q.ehr) / 1.2);
      const statKind = {
        skill: "Skill",
        basic: "Normal",
        ult: "Ultra",
        follow: "Insert",
        dot: "DOT",
        super: "Element",
        break: "Element",
      }[kind];
      const bonusLuck =
        kind === "basic"
          ? sum(this.list(u, "353204"), (g) => Math.min(g.params[3], (u.sinceBasic || 0) * g.params[2]))
          : 0;
      const mult =
        (1 + q.boost) *
        (1 + (st["Extra" + statKind + "DamageAddedRatio1"] || 0)) *
        (1 + (isDot?this.bandDotLuck:q.luck) * (q.luckDmg + bonusLuck));
      const dmgFactor = br
        ? 1
        : (1 + bonus + (st[(opts.element || u.r.element) + "AddedRatio"] || 0)) *
          (isDot ? 1 : 1 + cap(crit, 0, 1) * (cd + (opts.cd || 0)));
      const lvl = u.r.trial.level + 20,
        defense = lvl / (lvl + (this.o.level + 20) * Math.max(0, 1 - def));
      const res = 1 - cap(this.o.res - pen - (st.AllDamageTypePenetrate || 0), -1, 0.9);
      let value =
        ((base * (1+lc.breakBonus) * dmgFactor * defense * res * (1 + vul + (opts.vul || 0)) * (this.broken ? 1 : 0.9) * mult * p) /
          100) *
        (opts.amp || 1);
      if (u === this.ach && !br && !isDot) {
        const allies = this.u.filter((z) => z !== u && z.r.path === "Warlock").length + (u.cfg.eid >= 2 ? 1 : 0),
          params = u.r.trial.talents?.Point07?.params || [];
        value *= [1, params[0] || 1, params[1] || 1][Math.min(2, allies)];
      }
      if (this.hys?.cfg.eid >= 1 && isDot) value *= 1.16;
      if(this.yunli && u.cfg.gear.some(Boolean)) {
        const n=u.cfg.gear.filter(Boolean).length;
        if(u===this.yunli && kind==="follow")value*=this.p(u,"SkillPC01",n-1,1);
        else if(u!==this.yunli && this.yunli.side==="Back")value*=this.p(this.yunli,"SkillPC01",n+2,1);
      }
      for (const g of u.gear) if (["020202", "030302"].includes(g.ability.split("_").at(-1))) value *= g.params[1];
      if (kind === "true") value = base;
      else value *= 1 - this.o.reduce;
      if(this.lights.get(u.id)?.id===100110 && kind!=="true")value*=this.lights.get(u.id).params[0];
      if (!Number.isFinite(value) || value < 0) throw Error("伤害包数值无效：" + u.name + " " + label);
      if (kind !== "true") this.pamStore += value;
      if (!br && !isDot && kind !== "true") u.coneHits = (u.coneHits || 0) + 1;
      u.damage += value;
      this.teamDmg += value;
      this.row(u, label, value, kind, opts.trigger || "");
      this.logs.at(-1).power = p;
      this.updateLeader(u);
      if(kind!=="true"){
        const light=this.lights.get(u.id), pressure=this.strategies.get(201001);
        if(light?.id===120401)this.hit(u,"true",value*light.params[0],"灵魂打击者",{trigger:label});
        if(pressure && u.cfg.star>this.invest.enemyStar)this.hit(u,"true",value*pressure[2],"星级压制",{trigger:label});
        if(light?.id===100302 && kind==="dot"){
          u.stormAccum=(u.stormAccum||0)+value;
          this.queueStorm(u);
        }
      }
    }
    updateLeader(u) {
      if(!this.trackLeader || u===this.damageLeader || u.damage<=(this.damageLeader?.damage||0))return;
      this.damageLeader=u;
      this.panels();
    }
    queueStorm(u) {
      const a=this.lights.get(u.id).params, base=this.o.baseAttack;
      if(base>0 && u.stormAccum>=base*(a[0]+(u.stormCount||0)*a[2]))this.cast(u,"渐冻寒潮",true);
    }
    cast(u, tag, unique = false) {
      if (unique && this.pending.some((v) => v[0] === u && v[1] === tag)) return;
      this.pending.push([u, tag]);
    }
    applyDot(u, name, ratio, ele, life = 2) {
      this.dotVersion++;
      if(u.coneId===23047)LC.soul(this,u);
      this.dot.set(u.id + ":" + name, {
        u,
        name,
        ratio,
        ele,
        life,
        atk: u.panel.atk,
        power: u.panel[u.side === "Front" ? "front" : "back"],
      });
    }
    neutral(base, label, ele, trigger, dot = false, actor) {
      const lc=LC.targets(this,dot?"dot":"follow");
      let def = this.frostDefenseDown()+lc.def,
        vul = this.gearVulnerability()+lc.vul,
        pen = 0;
      if (this.debuff.has("败谢")) def += this.p(this.dahlia, "Skill03", 2);
      if (this.debuff.has("天鹅减防")) def += this.p(this.swan, "Skill02", 3);
      if (this.debuff.has("攻陷")) def += this.ensnare;
      if(this.ranger) {def+=this.p(this.ranger,"Skill02",3);if(this.ranger.cfg.eid>=1)vul+=this.ranger.ranks[0].params[0];if(this.ranger.cfg.eid>=6)pen+=this.ranger.ranks.find(r=>r.n===6).params[0];}
      if(this.debuff.has("失重"))def+=this.p(this.welt,"SkillP01",1);
      if(this.debuff.has("狐祈减防"))def+=this.p(this.fugue,"Skill02",3);
      if(this.debuff.has("寒鸦易伤"))vul+=this.p(this.hanya,"Skill02",3);
      if(this.forge?.side==="Back"){def+=this.p(this.forge,"Skill03",0);vul+=this.p(this.forge,"Skill03",3);}
      if(this.tribbie && this.tribbie.turns<(this.tribbie.fieldUntil||0))vul+=this.p(this.tribbie,"Skill03",1);
      if (this.zone) def += this.p(this.hys, "Skill03", 2);
      if (this.zone && this.hys?.cfg.eid >= 4) pen += 0.2;
      if (this.debuff.has("吞火")) vul += this.fireKiss * this.p(this.gui, "SkillP01", 3);
      if (this.debuff.has("海瑟音易伤")) vul += this.p(this.hys, "Skill02", 2);
      if (this.debuff.has("共舞易伤")) vul += this.dream[3] * (this.dancers.includes(this.dahlia) ? 2 : 1);
      if (this.debuff.has("卡芙卡持续易伤") && dot) vul += 0.3;
      if (this.swan) vul += this.p(this.swan, "SkillP01", 8) + (this.swan.cfg.eid >= 4 ? 0.2 : 0);
      if (this.swan?.cfg.eid >= 1 && ["Fire", "Wind", "Thunder", "Physical"].includes(ele)) pen += 0.25;
      if (this.dahlia?.cfg.eid >= 2) pen += 0.2;
      const value =
        ((base * 100) / (100 + (this.o.level + 20) * Math.max(0, 1 - def))) *
        (1 - cap(this.o.res - pen, -1, 0.9)) *
        (1 + vul) *
        (this.broken ? 1 : 0.9) *
        (1 - this.o.reduce);
      this.teamDmg += value;
      this.sideDmg += value;
      this.pamStore += value;
      this.row(null, label, value, dot ? "dot" : "follow", trigger,actor);
    }
    hysApply() {
      if (!this.hys) return false;
      const types = ["Wind", "Physical", "Fire", "Thunder"];
      const copies = this.hys.cfg.eid >= 1 ? 2 : 1;
      let applied = false;
      for (let k = 0; k < copies; k++) {
        if (!this.chance(this.hys, this.p(this.hys, "SkillP01", 0, 1))) continue;
        const pool = types
          .map((el) => ({ el, key: "天赋" + el + k }))
          .sort(
            (a, b) =>
              (this.dot.get(this.hys.id + ":" + a.key)?.life || 0) -
              (this.dot.get(this.hys.id + ":" + b.key)?.life || 0),
          );
        const el = pool[0].el,
          ratio =
            el === "Physical"
              ? Math.min(
                  this.p(this.hys, "SkillP01", 3),
                  (this.o.hp * this.p(this.hys, "SkillP01", 2)) / this.hys.panel.atk,
                )
              : this.p(this.hys, "SkillP01", 1);
        this.applyDot(this.hys, pool[0].key, ratio, el);
        applied = true;
      }
      return applied;
    }
    detonate(ratio, trigger, scope = "all", natural = false, zoneAllowed = true) {
      let n = 0;
      for (const d of this.dot.values()) {
        if (scope !== "all" && d.ele !== scope) continue;
        if (d.u) {
          const locked = this.o.dotTiming === "apply";
          this.hit(
            d.u,
            d.breakBase ? "break" : "dot",
            (d.breakBase || d.ratio * (locked ? d.atk : d.u.panel[d.basis||"atk"])) * ratio,
            d.name,
            { element: d.ele, trigger, power: locked ? d.power : undefined },
          );
          if (d.u === this.kafka && this.kafka.cfg.eid >= 4 && d.name === "触电") this.kafka.energy += 2;
        } else this.neutral(d.base * ratio, d.name, d.ele, trigger, true);
        n++;
        if (this.gui && d.ele === "Fire" && this.chance(this.gui, this.p(this.gui, "SkillP01", 0, 1))) {
          this.fireKiss = Math.min(this.p(this.gui, "SkillP01", 5, 3), this.fireKiss + 1);
          this.setStatus(this.gui,"吞火", 3);
        }
      }
      if (this.swan && (scope === "all" || scope === "Wind")) {
        const u = this.swan,
          locked = this.o.dotTiming === "apply",
          snap = this.swanSnap || [u.panel.atk, u.panel.back];
        this.hit(
          u,
          "dot",
          (locked ? snap[0] : u.panel.atk) *
            (this.p(u, "SkillP01", 0, 1.2) + this.p(u, "SkillP01", 2, 0.12) * this.swanArc) *
            ratio,
          "奥迹",
          { ignore: 0.2, trigger, power: locked ? snap[1] : undefined },
        );
        n++;
        this.swanArc = Math.min(this.swan.cfg.eid >= 6 ? 80 : 50, this.swanArc);
        if (natural) this.swanArc = Math.max(1, Math.ceil(this.swanArc / 2));
      }
      if (this.hys && this.zone && zoneAllowed && n) {
        const count = Math.min(this.hys.cfg.eid >= 6 ? 12 : 8, n);
        this.hit(
          this.hys,
          "dot",
          this.hys.panel.atk *
            count *
            (this.p(this.hys, "Skill03", 3, 0.8) + this.growth * this.p(this.hys, "SkillPC01", 0, 0.12)) *
            (this.hys.cfg.eid >= 6 ? 1.2 : 1),
          "结界物理持续伤害",
          { element: "Physical", trigger },
        );
        this.hys.energy += count * this.p(this.hys, "SkillPC01", 1, 1);
        n += count;
      }
      if (this.swan)
        for (let i = 0; i < n; i++)
          if (this.chance(this.swan, this.p(this.swan, "SkillP01", 1, 0.5))) {
            this.swanArc += this.swan.cfg.eid >= 6 ? 2 : 1;
            this.swanSnap = [this.swan.panel.atk, this.swan.panel.back];
            this.dotVersion++;
          }
    }
    check() {
      const ready=[];
      for (const u of this.u) {
        let threshold=u.maxSP;
        if(u===this.feixiao) threshold=this.p(u,"SkillP01",2);
        if(u.aid===1221 && u.side==="Front") threshold=this.p(u,"Skill03",7);
        const charge=u===this.ach?this.charge:u.energy;
        if(!threshold || charge<threshold || !(u.modes.Skill03 || u.modes.Skill32) || u.transformed ||
           (u===this.blade && u.side==="Back") ||
           this.pending.some(([unit,tag])=>unit===u && tag==="终结技")) continue;
        if (this.planner && u.side==="Front") ready.push(u.id);
        else this.cast(u,"终结技",true);
      }
      if(ready.length) {
        const choice=this.planner.choose(ready,this.t);
        if(choice) this.cast(this.u.find(u=>u.id===choice),"终结技",true);
      }
      if (this.swan?.side === "Back" && this.memory >= this.p(this.swan, "SkillPC01", 0, 5))
        this.cast(this.swan, "归忆追击", true);
    }
    petSpeed(u) {
      if (u === this.jing)
        return this.p(u, "SkillP01", 0) + (this.jingStacks - this.p(u, "SkillP01", 3)) * this.p(u, "SkillP01", 2);
      return this.p(u, "SkillP01", u === this.night ? 3 : 0);
    }
    ashApply() {
      const u = this.pepper;
      if (!u || !this.chance(u, this.p(u, "SkillP01", 0))) return false;
      this.ash = Math.min(this.p(u, "SkillP01", 3), (this.dot.has(u.id + ":烬煨") ? this.ash : 0) + 1);
      this.applyDot(u, "烬煨", this.p(u, "SkillP01", 5), "Fire", this.p(u, "SkillP01", 4));
      return true;
    }
    toughness(u, points, kind) {
      if (points <= 0) return;
      if (
        !this.weak.has(u.r.element) &&
        u !== this.fly &&
        !(u===this.feixiao && kind==="ult") &&
        !(u===this.xueyi && kind==="ult") &&
        !(u === this.ach && (kind === "ult" || u.cfg.eid >= 6))
      ) {
        const weakIgnore=Math.max(this.fugue?.side==="Back"?this.p(this.fugue,"Skill02",1):0,
          u===this.xueyi?this.p(u,"SkillP01",5):0);
        if(!weakIgnore)return;
        points*=weakIgnore;
      }
      const eff =
        1 +
        (u.stat.StanceBreakAddedRatio || 0) +
        (this.field ? this.p(this.dahlia, "Skill02", 1, 0.5) : 0) +
        (u === this.fly && kind !== "ult" ? this.p(u, "Skill03", 1, 0.5) + (u.cfg.eid >= 6 ? 0.5 : 0) : 0);
      const effective = points * eff,
        canSuper = this.broken || this.field;
      if (!this.broken || this.levels[200502] || this.extraBar) {
        u.shaved=(u.shaved||0)+Math.min(this.shield,effective);
        this.shield -= effective;
        if (this.shield <= 0) {
          const first=!this.broken;
          if(!first && this.fugue)this.fugueStacks=Math.min(this.p(this.fugue,"SkillP01",3),(this.fugueStacks||0)+1);
          if (this.boothill?.duel) {
            this.boothill.history=Math.min(this.p(this.boothill,"SkillP01",4),this.boothill.history+1);
            this.boothill.duel=false;
          }
          if (!this.broken) this.foeDist += 2500;
          this.broken = true;
          u.lightBreaks=(u.lightBreaks||0)+1;
          u.lastBreak = u.turns;
          LC.broken(this,u);
          if (u === this.fly && u.cfg.eid >= 2 && kind !== "ult" && u.extraAt !== u.turns) {
            u.extraAt = u.turns;
            this.cast(u, "额外回合");
          }
          const factor =
            { Physical: 2, Fire: 2, Wind: 1.5, Thunder: 1, Ice: 1, Imaginary: 0.5, Quantum: 0.5 }[u.r.element] ||
            1;
          const base = 3767.5535 * (1 + u.panel.be) * (0.5 + this.o.tough / 40);
          const breakOpts = u === this.fly && kind !== "ult" ? {
            vul: this.p(u, "Skill03", 0), ignore: kind === "skill" && u.cfg.eid >= 1 ? 0.15 : 0,
          } : {};
          this.hit(u, "break", base * factor, "弱点击破", breakOpts);
          if (!u.firstBreak) {
            u.firstBreak = true;
            for (const g of this.list(u, "200502")) this.hit(u, "true", this.o.hp * g.params[1], "击破星徽");
          }
          if (["Fire", "Thunder", "Wind", "Physical"].includes(u.r.element)) {
            this.dotVersion++;
            const b = 3767.5535 * (1 + u.panel.be),
              brBase = {
                Fire: b,
                Thunder: 2 * b,
                Wind: b * (this.o.enemyType === "boss" ? 3 : 1),
                Physical: Math.min(
                  base * 2,
                  this.o.hp * (this.o.enemyType === "boss" ? 0.07 : 0.16) * (1 + u.panel.be),
                ),
              }[u.r.element];
            this.dot.set("break:" + u.r.element, {
              u,
              name: { Fire: "击破灼烧", Thunder: "击破触电", Wind: "击破风化", Physical: "击破裂伤" }[u.r.element],
              ele: u.r.element,
              breakBase: brBase,
              power: u.panel[u.side === "Front" ? "front" : "back"],
              life: 2,
            });
          }
          if (this.levels[200502]) {
            const m = { Physical: 2, Fire: 2, Wind: 1.5, Thunder: 1, Ice: 1, Imaginary: 0.5, Quantum: 0.5 };
            const avg = sum([...this.weak], (k) => m[k] || 1) / Math.max(1, this.weak.size);
            this.hit(u, "break", base * avg, "击破羁绊追加", { ...breakOpts, trigger: "随机有效弱点期望" });
            const par = this.levels[200502].params;
            const scale=Math.min(par[3], par[1] * Math.pow(par[2], Math.min(this.red++, 30)));
            this.shield = this.o.tough * scale * (this.fugue?1-this.p(this.fugue,"SkillP01",4):1);
          } else if(first && this.fugue) {
            this.extraBar=true;this.shield=this.o.tough*this.p(this.fugue,"SkillP01",0);
          } else { this.shield = 0;this.extraBar=false; }
          if (this.set(u, 111)) u.energy += 3;
        }
      }
      if (canSuper || this.broken) {
        let ratio = this.field ? this.p(this.dahlia, "SkillP01", 4, 1) : 0;
        if(this.broken && this.fugue)ratio+=this.p(this.fugue,"SkillP01",1);
        if (this.field && this.dahlia.cfg.eid >= 1) ratio += 0.4;
        if (u === this.fly) {
          const trace = u.r.trial.talents?.Point07?.params;
          if (trace) ratio += u.panel.be >= trace[1] ? trace[3] : u.panel.be >= trace[0] ? trace[2] : 0;
          if (kind === "ult") ratio += this.p(u, "Skill32", 3);
        }
        if (u === this.dahlia && kind === "follow" && this.broken) ratio += this.p(u, "SkillP01", 2);
        if (ratio > 0)
          this.hit(u, "super", ((3767.5535 * (1 + u.panel.be) * effective) / 10) * ratio, "超击破", {
            vul: u === this.fly && kind !== "ult" ? this.p(u, "Skill03", 0) : 0,
            ignore: u === this.fly && kind === "skill" && u.cfg.eid >= 1 ? 0.15 : 0,
          });
      }
    }
    simple(u, s, kind, multi = 1) {
      if (!s) return false;
      const prog = (u.side === "Back" ? u.r.backHits : u.r.frontHits)?.[s.key];
      const evalExpr = (x) => {
        if (typeof x === "number") return x;
        if (typeof x[0] === "string") return u.modes[x[0]]?.params[x[1]] ?? NaN;
        const a = evalExpr(x[1]),
          b = evalExpr(x[2]);
        return { 2: a + b, 3: a - b, 4: a * b, 5: a / b }[x[0]];
      };
      let did = false;
      if (prog?.length) {
        const parts = prog.map(([expr, split, type, ele, basis]) => [
          evalExpr(expr) * split, ele, basis, { DOT: "dot", Insert: "follow", Normal: "basic", Ultra: "ult", BPSkill: "skill" }[type] || kind,
        ]);
        if (parts.every(([x]) => Number.isFinite(x) && x >= 0)) {
          for (const [x, ele, basis, hitKind] of parts)
            this.hit(u, hitKind, u.panel[basis || "atk"] * x, s.name, { element: ele || u.r.element, amp: multi });
          did = true;
        }
      }
      if (!did && s.direct) {
        const d = s.direct;
        this.hit(u, kind, u.panel[d.stat] * s.params[d.i] * d.n, s.name, { amp: multi });
        did = true;
        u.notes.add("按主目标技能倍率估算：" + s.name);
      }
      if (!did && s.text.includes("伤害")) u.notes.add("未解析此技能的完整出伤：" + s.name);
      if (did) this.toughness(u, Math.max(0, ...s.stance.slice(0, 2)), kind);
      return did;
    }
    resolve(u, tag) {
      if(tag==="渐冻寒潮"){
        const n=u.stormCount||0, a=this.lights.get(u.id).params, base=this.o.baseAttack;
        u.stormAccum-=base*(a[0]+n*a[2]);
        u.stormCount=n+1;
        const packet=base*(a[1]+n*a[3])/5;
        for(let i=0;i<5;i++){
          u.damage+=packet;this.teamDmg+=packet;this.pamStore+=packet;
          this.row(u,"渐冻寒潮 · 第 "+(i+1)+" 段",packet,"follow","主角光环");
        }
        this.updateLeader(u);
        this.queueStorm(u);
        return;
      }
      if (tag === "派发") {
        this.row(this.dancers[0], "梦境交织 · 共舞");
        for (const v of this.dancers) {
          if (v.gear.some((g) => g.func === "OriginEmblem" && g.args.includes(101002))) v.emblem = true;
          if(v===this.night){
            this.nightCharge+=this.dream[15]*(this.dancers.includes(this.dahlia)?1+this.dream[10]:1);
            v.danceAuraEnd=(v.lc.finished||0)+this.dream[7];
          }
          if(v.aid===1306){
            const target=this.dancers.find(z=>z!==v);
            target.danceSkillEnd=(target.lc.finished||0)+this.dream[9];
          }
          this.cast(v, "共舞");
        }
        this.panels();
        return;
      }
      const beforeDot = this.dotVersion;
      const beforeShave=u.shaved||0;
      const natural = tag === "自然",
        forced = tag === "共舞",
        pet = tag === "召唤物行动",
        ult = tag === "终结技" || tag === "永动机终结技" || (forced && u === this.ach);
      if (natural) {
        u.turns++;
        LC.startTurn(this,u);
        if(u===this.feixiao) {
          if(u.turns>1 && !u.feixiaoFollow) this.feixiaoHalf++;
          u.feixiaoFollow=false;
        }
        if(u===this.anaxa && this.weak.size<this.p(u,"SkillP01",2)) u.energy+=u.r.trial.talents?.Point06?.params[1]||0;
        if (u === this.dahlia) this.dahliaLeft = this.p(u, "SkillP01", 6, 1);
        if (u === this.hys) this.zone = Math.max(0, this.zone - 1);
        if (u === this.ach && u.cfg.eid >= 2) {
          this.charge++;
          this.crimson++;
        }
        for (const g of this.list(u, "0108")) u.energy += u.maxSP * g.params[2];
        for (const g of this.list(u, "020702")) this.sp = Math.min(this.spCap, this.sp + g.params[3]);
      }
      this.panels();
      let kind = ult
        ? "ult"
        : pet ||
            tag.includes("追击") ||
            ((natural || forced) && u === this.dahlia && u.side === "Back") ||
            (forced && u === this.swan)
          ? "follow"
          : "skill";
      let s,
        attacked = false,
        applied = false,
        free = forced || !natural || u.side === "Back";
      if (ult) {
        u.lc.spentEnergy=!forced && !specialResources.has(u.aid)?Math.min(u.energy,u.maxSP):0;
        if (!forced) {
          if (u===this.feixiao) u.energy=Math.max(0,u.energy-this.p(u,"SkillP01",2));
          else if(u.aid===1221 && u.side==="Front") u.energy=Math.max(0,u.energy-this.p(u,"Skill03",7))+5*u.panel.err;
          else u.energy = u.side==="Front" && specialResources.has(u.aid) ? 0 : 5;
          if (u === this.ach) this.charge = 0;
        }
        u.ults++;
        u.turnLastUlt = u.turns;
        s = u.modes.Skill03;
      } else if (kind === "follow") {
        u.follow++;
        u.lastFollow = u.turns;
        s = u.modes.SkillP01;
      } else {
        const preferBasic =
          u.cfg.policy === "basic" || (u.cfg.policy === "auto" && !u.modes.Skill02 && !u.modes.Skill21);
        if (
          natural &&
          u.side === "Front" &&
          (preferBasic || (this.sp < 1 && u !== this.serv && !(u === this.fly && u.cfg.eid >= 1)))
        )
          kind = "basic";
        s =
          kind === "basic"
            ? u.modes.Skill01 || u.modes.Skill11
            : u.modes.Skill02 || u.modes.Skill21 || u.modes.Skill11 || u.modes.Skill01;
        if (u.side === "Back") s=u.modes[backSkill(u.aid)];
        if (u.side === "Back" && s && ["Skill01", "Skill11"].includes(s.key)) kind = "basic";
      }
      if (u===this.boothill && !ult && !u.duel && kind==="skill") {
        u.duel=true;u.duelUntil=u.turns+this.p(u,"Skill02",2);
        if(!free){this.sp=Math.max(0,this.sp-1);u.spent++;}
      }
      if(u===this.boothill && !ult && u.duel) {kind="basic";s=u.modes.Skill11;free=true;}
      if (kind === "basic") {
        u.basics++;
        u.lastBasic = u.turns;
        if (!free) this.sp = Math.min(this.spCap, this.sp + 1);
      }
      if (kind === "skill" && tag !== "开场结界") {
        u.skills++;
        u.turnLastSkill = u.turns;
        if (!free && u !== this.serv && !(u === this.fly && u.cfg.eid >= 1)) {
          this.sp = Math.max(0, this.sp - 1);
          u.spent++;
          u.sinceBasic = (u.sinceBasic || 0) + 1;
        }
      }
      this.coneActor=u;u.lc.inAction=true;u.lc.applied=false;u.lc.contacted=false;
      LC.before(this,u,kind,pet);
      if(u.coneId && [20020,20022,23004,23015,23037,23045,23049,23062].includes(u.coneId))this.panels();
      u.casts[tag] = (u.casts[tag] || 0) + 1;
      this.row(u, tag + " · " + (s?.name || skillName[kind] || "行动"));
      if (pet) {
        if (u === this.jing) {
          const n = this.jingStacks;
          for (let j = 0; j < n; j++)
            this.hit(u, "follow", u.panel.atk * this.p(u, "SkillP01", 1), "神君", {
              cd: n >= this.p(u, "SkillP01", 7, 6) ? this.p(u, "SkillP01", 8, 0.25) : 0,
            });
          this.toughness(u, n * 5, "follow");
          this.jingStacks = this.p(u, "SkillP01", 3);
          u.dist = Math.max(0, u.dist - 10000 * this.p(u, "SkillPC01", 2));
          this.sp = Math.min(this.spCap, this.sp + this.p(u, "SkillPC01", 3));
        } else if (u === this.topaz) {
          this.hit(
            u,
            "follow",
            u.panel.atk * (this.p(u, "SkillP01", 1) + (u.enhancedPet ? this.p(u, "Skill03", 0) : 0)),
            "账账",
            { cd: u.enhancedPet ? this.p(u, "Skill03", 1) : 0 },
          );
          u.enhancedPet = Math.max(0, (u.enhancedPet || 0) - 1);
          this.toughness(u, 15, "follow");
        } else if (u === this.ling) {
          this.hit(u, "follow", u.panel.atk * (this.p(u, "SkillP01", 1) + this.p(u, "SkillP01", 7)), "浮元");
          this.toughness(u, 15, "follow");
        } else if (u === this.night) {
          const p = u.pet.Skill01?.params,
            extra = u.pet.Skill11?.params;
          if (p && extra) {
            const charged = this.nightCharge >= extra[2],
              mv = charged ? this.nightCharge * extra[0] : p[0] + Math.floor(this.nightCharge / p[2]) * p[1];
            this.hit(
              u,
              "follow",
              u.panel.hp * this.p(u, "SkillP01", 4) * mv,
              charged ? "长夜 · 迷梦" : "长夜 · 追忆",
            );
            this.toughness(u, 10, "follow");
            if (charged) {
              this.petDist.delete(u.id);LC.petLost(this,u);
              this.nightCharge = 0;
              this.darkTurns = Math.max(0, this.darkTurns - 1);
            } else this.nightCharge += p[3];
          }
        }
        if (u !== this.jing && this.jing)
          this.jingStacks = Math.min(
            this.p(this.jing, "SkillP01", 5),
            this.jingStacks + this.p(this.jing, "SkillPC02", 0),
          );
        attacked = true;
      } else if (u === this.dahlia && u.side === "Back") {
        if (tag === "开场结界") {
          this.field = true;
          attacked = this.simple(u, u.modes.Skill02, "skill");
        } else if (ult) {
          this.setStatus(this.dahlia,"败谢", this.p(u, "Skill03", 1, 4));
          this.u.forEach((a) => this.implant(a.r.element, this.debuff.get("败谢")));
          attacked = this.simple(u, s, kind);
          applied = true;
        } else {
          if (u.cfg.eid >= 4) this.setStatus(this.dahlia,"大丽花易伤", 2);
          const n = this.p(u, "SkillP01", 1, 5);
          for (let i = 0; i < n; i++) {
            this.hit(u, "follow", u.panel.atk * this.p(u, "SkillP01", 0), "大丽花追击");
            this.toughness(u, 3, "follow");
          }
          u.energy += this.p(u, "Skill03", 3);
          attacked = true;
          if (u.cfg.eid >= 6) {
            const lead = this.u.filter((x) => x.side === "Front").sort((a, b) => b.damage - a.damage)[0];
            if (lead) lead.dist = Math.max(0, lead.dist - 2000);
          }
        }
      } else if (u===this.feixiao) {
        if(ult) {
          const pc=u.modes.SkillPC01.params, history=u.history;
          const extra=(history>=pc[6]?pc[1]:0)+(history>=pc[8]?pc[2]:0);
          const amp=1+Math.floor(Math.max(0,history-pc[8])/pc[4])*pc[5];
          for(let i=0;i<this.p(u,"Skill03",2)+extra;i++){
            this.hit(u,"ult",u.panel.atk*(this.p(u,"Skill11",0)+this.p(u,"Skill11",1))*amp,"飞霄 · 终结技连段");
            this.toughness(u,5,"ult");
          }
          this.hit(u,"ult",u.panel.atk*this.p(u,"Skill03",0)*amp,"飞霄 · 终结技末段");
          u.history++;
        } else if(kind==="follow"){
          this.hit(u,"follow",u.panel.atk*this.p(u,"SkillP01",0),"雷狩");
          this.toughness(u,5,"follow");u.buffUntil=u.turns+this.p(u,"SkillP01",5);
        } else {this.simple(u,s,kind);if(kind==="skill")this.cast(u,"战技追击");}
        attacked=true;
      } else if(u===this.anaxa) {
        const elements=["Physical","Fire","Ice","Thunder","Wind","Quantum","Imaginary"];
        const addWeak=()=>{
          const fresh=elements.filter(e=>!this.weak.has(e)),pool=fresh.length?fresh:elements;
          this.skillRng=(Math.imul(this.skillRng,1664525)+1013904223)>>>0;
          this.implant(pool[Math.floor(this.skillRng/4294967296*pool.length)],this.p(u,"SkillP01",1));
        };
        if(ult){for(const e of elements)this.implant(e,1);this.simple(u,s,kind);}
        else if(kind==="skill") {
          for(let i=0;i<1+s.params[1];i++) {
            this.hit(u,kind,u.panel.atk*s.params[0],s.name,{bonus:s.params[2]});addWeak();
          }
          this.toughness(u,Math.max(0,...s.stance),kind);
          const pc=u.modes.SkillPC01.params;
          for(let i=0;i<Math.floor(u.history/pc[1]);i++) {
            this.skillRng=(Math.imul(this.skillRng,1664525)+1013904223)>>>0;
            this.hit(u,"skill",u.panel.atk*pc[2],"魔术技巧",{element:elements[Math.floor(this.skillRng/4294967296*elements.length)]});
          }
          if(u.skills%pc[0]===0) u.history++;
        } else {this.simple(u,s,kind);addWeak();u.energy+=u.r.trial.talents?.Point06?.params[0]||0;}
        if(!ult && tag!=="质性揭露" && this.weak.size>=this.p(u,"SkillP01",2)) this.cast(u,"质性揭露");
        attacked=true;
      } else if(u===this.boothill) {
        if(ult){this.implant("Physical",s.params[2]);this.foeDist+=10000*s.params[1];}
        const enhanced=s===u.modes.Skill11;
        if(enhanced) {
          this.hit(u,"basic",u.panel.atk*s.params[0],s.name);
          this.toughness(u,Math.max(...s.stance)*(1+this.p(u,"SkillP01",3)),"basic");
          if(this.broken && u.history>0) {
            const top=Math.min(this.o.tough,Math.max(...s.stance)*this.p(u,"SkillP01",5));
            this.hit(u,"break",3767.5535*(1+u.panel.be)*(0.5+top/40)*2*this.p(u,"SkillP01",Math.min(3,u.history)-1),"优势口袋");
          }
          if(u.turns>=u.duelUntil)u.duel=false;
        } else this.simple(u,s,kind);
        attacked=true;
      } else if(u===this.embers && u.side==="Front") {
        if(ult) {
          u.transformed=true;u.extraLeft=this.p(u,"Skill03",3);u.dist=0;u.ruin=this.p(u,"SkillP02",0);
          u.ownedPhysical=!this.weak.has("Physical");this.weak.add("Physical");
          this.prowlerDist=10000;
        } else if(u.transformed) {
          if(--u.extraLeft<=0) {
            this.hit(u,"ult",u.panel.atk*this.p(u,"Skill03",0),"卡厄斯兰那 · 最后一击");
            if(u.ownedPhysical && !this.implants.has("Physical")) this.weak.delete("Physical");
            u.transformed=false;u.energy=u.r.trial.talents?.Point06?.params[0]||0;
          } else if(u.ruin>=4) {
            const p=u.modes.Skill22.params;
            this.hit(u,"skill",u.panel.atk*(p[0]+p[1]*p[2]*p[3]),"支柱 · 死星天裁");u.ruin=0;
          } else {
            const p=u.modes.Skill11.params;this.hit(u,"basic",u.panel.atk*p[0],"创生 · 血棘渡亡");u.ruin+=p[2];
          }
          attacked=true;
        } else {attacked=this.simple(u,s,kind);if(kind==="skill")u.energy+=this.p(u,"Skill02",2);}
      } else if(u===this.xueyi && kind==="follow") {
        const p=u.modes.SkillP01.params;
        for(let i=0;i<6;i++)this.hit(u,"follow",u.panel.atk*p[1],"恶报 · 弹射");
        this.hit(u,"follow",u.panel.atk*p[3],"恶报 · 末段");
        this.toughness(u,Math.max(0,...u.modes.SkillP01.stance),"follow");attacked=true;
      } else if(u===this.tribbie) {
        if(ult) {
          u.fieldUntil=u.turns+this.p(u,"Skill03",u.side==="Back"?4:3);
          this.tribbieUsed.clear();
          this.rocket=Math.min(this.p(u,"SkillPC01",1),this.rocket+this.p(u,"SkillP01",1));
          this.hit(u,"ult",u.panel.hp*this.p(u,"Skill03",0),"缇宝 · 终结技");attacked=true;
        } else if(kind==="follow") {
          this.hit(u,"follow",u.panel.hp*this.p(u,"SkillP01",0),"缇宝 · 追加攻击");
          const p=u.modes.SkillPC01.params;
          for(let i=0;i<Math.floor(this.rocket/p[2]);i++)this.hit(u,"follow",u.panel.hp*p[3],"火箭零件");
          this.rocket=0;attacked=true;
        } else if(kind==="skill")u.oracleUntil=u.turns+this.p(u,"Skill02",1);
        else attacked=this.simple(u,s,kind);
      } else if(u===this.welt) {
        if(ult) {
          this.setStatus(this.welt,"失重",s.params[6]);this.weltDelayCount=0;
          if(this.chance(u,s.params[2])) {this.setStatus(this.welt,"禁锢",1);this.foeDist+=10000*s.params[1];}
        }
        const count=kind==="skill"?5:1;
        for(let i=0;i<count;i++) {
          const slowed=["虚数减速","失重","禁锢"].some(n=>this.debuff.has(n));
          this.hit(u,kind,u.panel.atk*s.params[0],s.name);
          if(slowed)this.hit(u,kind,u.panel.atk*this.p(u,"SkillP01",0),"时空扭曲");
          if(kind==="skill" && this.chance(u,s.params[1]))this.setStatus(this.welt,"虚数减速",s.params[3]);
        }
        if(u.side==="Back" && kind==="skill")this.hit(u,kind,u.panel.atk*s.params[0]*s.params[5],"虚空断界 · 附加伤害");
        this.toughness(u,Math.max(0,...s.stance),kind);
        attacked=true;
      } else if(u===this.blade && u.side==="Back") {
        if(ult) {
          this.hit(u,kind,u.panel.hp*(s.params[0]+s.params[4]*Math.min(s.params[6],u.bladeLoss)),"大辟万死");
          u.bladeLoss=0;
        } else if(kind==="follow") {
          this.hit(u,"follow",u.panel.hp*this.p(u,"SkillP01",1),"倏忽恩赐");
          u.hpFraction=Math.min(1,u.hpFraction+this.p(u,"SkillP01",5));
        } else {
          const lost=Math.min(Math.max(0,u.hpFraction-1/u.panel.hp),this.p(u,"Skill11",0));
          u.hpFraction-=lost;u.bladeLoss+=lost;u.bladeCharge++;u.armorStacks=(u.armorStacks||0)+1;
          this.hit(u,"basic",u.panel.hp*this.p(u,"Skill11",1),"无间剑树");
          if(u.hpFraction<=.01){u.hpFraction=1;u.rebirth=(u.rebirth||0)+1;this.cast(u,"终结技",true);}
          if(u.bladeCharge>=this.p(u,"SkillP01",4)){u.bladeCharge=0;this.cast(u,"天赋追击");}
        }
        this.toughness(u,Math.max(0,...(s?.stance||[])),kind);attacked=true;
      } else if(u===this.myd && u.side==="Back") {
        const special=tag==="弑神登神", action=u.modes[special?"Skill22":"Skill21"],p=action.params;
        this.hit(u,"skill",u.panel.hp*p[0],action.name);this.toughness(u,Math.max(0,...action.stance),"skill");
        if(special) {u.hpFraction=Math.min(1,u.hpFraction+p[3]);u.mydSpecial=(u.mydSpecial||0)+1;}
        else {
          const lost=Math.min(Math.max(0,u.hpFraction-1/u.panel.hp),u.hpFraction*p[2]);
          u.hpFraction-=lost;u.mydCharge=Math.min(200,u.mydCharge+lost*100*this.p(u,"SkillP01",5));
          if(lost>0)u.armorStacks=(u.armorStacks||0)+1;
          if(u.mydCharge>=this.p(u,"Skill22",2)){u.mydCharge-=this.p(u,"Skill22",2);this.cast(u,"弑神登神");}
        }
        attacked=true;
      } else if(u===this.forge && u.side==="Back") {
        const action=ult?u.modes.Skill31:u.modes.Skill02;
        const p=action.params;
        this.hit(u,kind,u.panel.hp*p[0],action.name);
        if(!ult)for(let i=0;i<p[1];i++)this.hit(u,kind,u.panel.hp*p[2],action.name);
        this.toughness(u,Math.max(0,...action.stance),kind);
        attacked=true;
      } else if (u===this.ranger) {
        if(kind==="follow") {
          const enhanced=tag==="强化追击";
          const mult=this.p(u,"SkillP01",3);
          this.hit(u,"follow",u.panel.atk*mult,"宿怨 · 追击");
          if(enhanced) {
            const enhancedHit=u.modes.Skill03;
            for(let n=Math.floor(this.rangerGreed/enhancedHit.params[2]);n>0;n--)
              this.hit(u,"follow",u.panel.atk*enhancedHit.params[3],"婪酣 · 额外伤害");
            const removed=this.rangerGreed-this.rangerGreed%enhancedHit.params[2];
            this.rangerGreed-=removed;
            if(u.cfg.eid>=2)this.rangerGreed+=Math.floor(removed*u.ranks.find(r=>r.n===2).params[0]);
            this.hit(u,"follow",u.panel.atk*mult,"宿怨 · 强化追击末段");
          }
          this.rangerGreed=Math.min(this.p(u,"SkillP01",5),this.rangerGreed+this.p(u,"SkillP01",4));
          this.rangerCollected=(this.rangerCollected||0)+this.p(u,"SkillP01",4);
        } else {
          this.hit(u,kind,u.panel.atk*(s.params[0]+(ult?0:s.params[2])),s.name);
          this.rangerGreed=Math.min(this.p(u,"SkillP01",5),this.rangerGreed+this.p(u,"SkillP01",ult?9:8));
          this.rangerCollected=(this.rangerCollected||0)+this.p(u,"SkillP01",ult?9:8);
          if(ult) {
            this.rangerCharge=Math.min(this.p(u,"SkillP01",1),this.rangerCharge+s.params[1]);
            this.cast(u,"强化追击");
          }
        }
        this.toughness(u,Math.max(0,...(s?.stance||[])),kind);
        attacked=true;
      } else if (u===this.jade && kind==="follow") {
        this.hit(u,"follow",u.panel.atk*(this.p(u,"SkillP01",1)+(u.jadeEnhanced?this.p(u,"Skill03",1):0)),"剔烁之牙");
        u.jadeEnhanced=Math.max(0,(u.jadeEnhanced||0)-1);
        this.jadePawn=Math.min(this.p(u,"SkillP01",4),this.jadePawn+this.p(u,"SkillP01",2));
        attacked=true;
      } else if(u===this.march) {
        const p=u.modes.Skill11.params, master=this.chosen.get(u.id);
        let n=p[2];
        for(let i=0;i<p[3];i++) {
          this.skillRng=(Math.imul(1664525,this.skillRng)+1013904223)>>>0;
          if(this.skillRng/4294967296>=p[1]) break;
          n++;
        }
        for(let i=0;i<n;i++) {
          this.hit(u,"basic",u.panel.atk*p[0],"三月七 · 强化普攻");
          if(master) this.hit(u,"basic",u.panel.atk*this.p(u,"Skill02",3),"师父属性附加伤害",{element:master.r.element});
        }
        if(master) master.marchUntil=master.turns+p[7];
        this.toughness(u,Math.max(0,...u.modes.Skill11.stance)*(master?1+this.p(u,"Skill02",4):1),kind);
        attacked=true;
      } else if (u === this.fly) {
        s = ult ? u.modes.Skill32 : kind === "basic" ? u.modes.Skill11 : u.modes.Skill21;
        const mv = ult
          ? this.p(u, "Skill32", 1) + this.p(u, "Skill32", 0) * u.panel.be
          : kind === "basic"
            ? this.p(u, "Skill11", 0)
            : this.p(u, "Skill21", 0) +
              this.p(u, "Skill21", 4) * Math.min(this.p(u, "Skill21", 6, 3.6), u.panel.be);
        if (kind !== "basic") this.implant("Fire", 2);
        const shave = (kind === "basic" ? 15 : 30) + Math.floor(u.panel.speed / this.p(u, "SkillPC01", 0, 25));
        for (const frac of ult ? [0.4, 0.6] : [0.15, 0.15, 0.15, 0.15, 0.4]) {
          this.hit(u, kind, mv * frac * u.panel.atk, s?.name || "完全燃烧");
          this.toughness(u, shave * frac, kind);
        }
        if (!ult) u.energy += this.p(u, "SkillPC01", kind === "basic" ? 2 : 3);
        attacked = true;
      } else if (u === this.ach && ult) {
        const mult = forced ? (this.dream?.[12] || 1) * (this.dancers.includes(this.dahlia) ? 2 : 1) : 1;
        const knots = this.crimson;
        this.crimson = 0;
        const p = u.modes.Skill03.params,
          trace = u.r.trial.talents?.Point08?.params || [],
          hitOpts = { amp: mult, pen: this.p(u, "SkillP01", 1) };
        let left = knots;
        for (let i = 0; i < 3; i++) {
          const rm = Math.min(3, left);
          this.hit(u, kind, u.panel.atk * p[0], "啼泽雨斩", hitOpts);
          if (rm) {
            u.thunder = Math.min(trace[2] || 0, (u.turns < (u.thunderUntil || 0) ? u.thunder || 0 : 0) + 1);
            u.thunderUntil = u.turns + (trace[1] || 0);
            this.hit(u, kind, u.panel.atk * Math.min(p[4], p[1] * (1 + rm)), "集真赤", hitOpts);
          }
          left -= rm;
        }
        this.hit(u, kind, u.panel.atk * p[2], "黄泉返渡", hitOpts);
        for (let j = 0; j < (trace[3] || 0); j++) this.hit(u, kind, u.panel.atk * trace[4], "雷心", hitOpts);
        this.toughness(u, 20 + 5 * Math.min(3, Math.ceil(knots / 3)), kind);
        attacked = true;
      } else if (u === this.swan && u.side === "Back") {
        if (forced || kind === "follow") {
          if (!forced) this.memory -= this.p(u, "SkillPC01", 0, 5);
          if (forced) this.setStatus(this.swan,"共舞易伤", 2);
          this.hit(u, "follow", u.panel.atk * this.p(u, "SkillPC01", 1), "归忆追击");
          this.swanArc += Math.floor(this.swanArc * this.p(u, "SkillPC01", 2));
          this.detonate(this.p(u, "SkillPC01", 3), "黑天鹅追击", "Wind");
          this.toughness(u, 20, "follow");
        } else {
          this.simple(u, u.modes.Skill02, "skill");
          this.memory++;
          this.setStatus(this.swan,"天鹅减防", 3);
        }
        if (this.chance(u, this.p(u, "SkillP01", 9, 1))) {
          this.swanArc += this.p(u, "SkillP01", 11, 5);
          this.swanSnap = [u.panel.atk, u.panel.back];
          this.dotVersion++;
        }
        attacked = applied = true;
      } else if (u === this.hys) {
        if (ult) {
          this.zone = 3;
          if (u.side === "Back") this.sp = Math.min(this.spCap, this.sp + 1);
        } else if (kind === "skill") this.setStatus(this.hys,"海瑟音易伤", 3);
        attacked = this.simple(u, s, kind);
        if (attacked) applied = this.hysApply();
        if (ult) {
          this.detonate(u.side === "Back" ? this.p(u, "Skill03", 6) : 1.5, "海瑟音终结技");
          this.growth++;
        }
      } else if (u === this.kafka) {
        attacked = this.simple(u, kind === "follow" ? u.modes.SkillP01 : s, kind);
        if (u.cfg.eid >= 1 && attacked) this.setStatus(this.kafka,"卡芙卡持续易伤", 2);
        if ((kind === "follow" || ult) && this.chance(u, 1)) {
          this.applyDot(
            u,
            "触电",
            this.p(u, "Skill03", 3, 2) + (u.cfg.eid >= 6 ? 1.56 : 0),
            "Thunder",
            u.cfg.eid >= 6 ? 3 : 2,
          );
          applied = attacked = true;
        }
        if (ult || kind === "follow" || kind === "skill")
          this.detonate(
            ult ? this.p(u, "Skill03", 4, 1) : kind === "follow" ? 0.8 : this.p(u, "Skill02", 1, 0.75),
            "卡芙卡" + skillName[kind],
          );
        if (ult || natural) this.kafkaLeft = Math.min(2, this.kafkaLeft + 1);
        if (kind === "follow") u.energy += 10;
      } else if (u === this.serv) {
        attacked = this.simple(u, s, kind);
        if (kind === "skill") {
          if (this.chance(u, this.p(u, "Skill02", 2))) {
            this.applyDot(u, "触电", this.p(u, "Skill02", 4), "Thunder", 2);
            applied = true;
          }
          for (let i = 0; i < this.scales; i++)
            this.hit(u, "dot", u.panel.atk * this.p(u, "Skill02", 5), "磁流音阶");
          const old = this.dot.get(u.id + ":电音摇滚")?.ratio || 0,
            unit = this.p(u, "Skill02", 6);
          this.applyDot(
            u,
            "电音摇滚",
            Math.min(unit * this.p(u, "Skill02", 7), old + unit * this.scales),
            "Thunder",
            this.p(u, "Skill02", 8),
          );
          applied = true;
          this.scales = Math.min(this.scales + 1, this.p(u, "SkillPC01", 0));
        } else if (ult) {
          for (const d of this.dot.values()) if (d.ele === "Thunder") d.life += this.p(u, "Skill03", 1);
          this.detonate(this.p(u, "Skill03", 2), "希露瓦终结技");
        }
        if (attacked && [...this.dot.values()].some((d) => d.ele === "Thunder"))
          this.hit(u, "skill", u.panel.atk * this.p(u, "SkillP01", 0), "燃情和弦");
      } else if((u.aid===1306 || u.aid===1313) && (kind==="skill" || ult)){
        const v=this.supportTarget(u),p=s?.params||[];
        if(u.aid===1306 && kind==="skill" && v){
          v.sparkleCdEnd=(v.lc.finished||0)+p[2];v.sparkleCd=u.panel.cd*p[0]+p[1];
          if(v!==u)v.dist=Math.max(0,v.dist-10000*p[3]);
        }else if(u.aid===1306 && ult){
          this.sparkleSp=Math.min(p[4],(this.sparkleSp||0)+Math.max(0,this.sp+p[1]-this.spCap));this.sp=Math.min(this.spCap,this.sp+p[1]);
          if(u.coneId===23021){u.lc.sparks+=p[1];if(u.lc.sparks>=u.coneParams[3]){u.lc.sparks=0;u.lc.mask=(u.lc.finished||0)+u.coneParams[2];}}
        }else if(v && kind==="skill"){
          if(v.r.path!=="Shaman"){v.dist=0;if(this.petDist.has(v.id))this.petDist.set(v.id,0);}
          v.sundayDmgEnd=(v.lc.finished||0)+p[2];v.sundayDmg=p[1]+(this.petDist.has(v.id)?p[3]:0);
          if(u.side==="Front" && this.blessed?.target===v && u.turns<this.blessed.until)this.sp=Math.min(this.spCap,this.sp+1);
        }else if(v && ult){
          LC.energy(v,Math.max(v.maxSP*p[0],u.side==="Back"?p[6]:0),true);
          this.blessed={caster:u,target:v,until:u.turns+p[2],cd:u.panel.cd*p[1]+p[3],speed:p[4]};
        }
      } else if (u === this.pepper) {
        if (ult) {
          u.fieldUntil = u.turns + this.p(u, "Skill03", 3);
          u.fieldProc = 0;
        }
        attacked = this.simple(u, s, kind);
        if (attacked) applied = this.ashApply();
        if (kind === "skill") applied = this.ashApply() || applied;
      } else if (u === this.night) {
        if (u.side === "Back") {
          const p = u.modes.Skill01.params,
            petHP = u.panel.hp * this.p(u, "SkillP01", 4);
          this.hit(u, "basic", petHP * (p[0] + Math.floor(this.nightCharge / p[2]) * p[1]), "长夜 · 追忆");
          this.nightCharge += this.p(u, "SkillP01", 1);
          if (this.nightCharge >= this.p(u, "SkillP01", 2)) {
            this.hit(u, "basic", petHP * this.nightCharge * this.p(u, "Skill11", 0), "长夜 · 迷梦");
            this.nightCharge = 0;
            this.darkTurns = Infinity;
          }
          attacked = true;
        } else if (kind === "basic") attacked = this.simple(u, s, kind);
        else {
          if (!this.petDist.has(u.id)) {this.petDist.set(u.id, 0);LC.summon(this,u);}
          if (ult) {
            this.darkTurns = this.p(u, "Skill03", 1);
            this.hit(
              u,
              "ult",
              u.panel.hp * this.p(u, "SkillP01", 4) * this.p(u, "Skill03", 0),
              "晚安，全世界无眠",
            );
            attacked = true;
          } else
            this.nightCharge +=
              this.p(u, "Skill02", 2) + this.p(u, "SkillP01", 0) + (this.darkTurns ? this.p(u, "Skill02", 4) : 0);
          if (this.nightCharge >= this.p(u, "SkillP01", 5)) this.petDist.set(u.id, 0);
        }
      } else if (u.aid === 1408 && u.side === "Back") {
        const p = s.params;
        this.hit(u, "skill", u.panel.atk * (p[1] * p[2] * p[3] + p[0]), s.name);
        attacked = true;
      } else if (u.aid === 1317 && u.side === "Back") {
        this.hit(u, "basic", u.panel.atk * (s.params[0] * 2 + s.params[2]), s.name);
        this.toughness(u, 20, "basic");
        attacked = true;
      } else {
        attacked = this.simple(u, s, kind);
        if (u === this.gui && attacked && this.chance(u, this.p(u, "SkillPC01", 0, 1.2))) {
          const old = this.dot.get(u.id + ":燎印")?.ratio || 0,
            delta = this.p(u, "SkillPC01", 1);
          this.applyDot(u, "燎印", Math.min(delta * this.p(u, "SkillPC01", 3), old + delta), "Fire", 3);
          applied = true;
        }
        if (u === this.nat && u.side === "Back" && attacked && this.chance(u, this.p(u, "Skill01", 3))) {
          this.applyDot(
            u,
            "裂伤",
            Math.min(this.p(u, "Skill01", 5), (this.p(u, "Skill01", 4) * this.o.hp) / Math.max(1, u.panel.atk)),
            "Physical",
            3,
          );
          applied = true;
        }
        if (u === this.pam && attacked) {
          if (ult) {
            this.hit(
              u,
              "true",
              Math.min(this.pamStore, this.o.hp) *
                (this.p(u, "SkillP01", 0) + sum(this.list(u, "353201"), (g) => g.params[1])),
              "帕姆王记录释放",
            );
            this.pamStore = 0;
          } else this.setStatus(this.pam,"帕姆易伤", 2);
        }
      }
      if (kind === "basic") u.sinceBasic = 0;
      if (kind === "skill") u.flagSkills = (u.flagSkills || 0) + 1;
      if (ult) {
        u.flagSkills = 0;
        for (const g of this.list(u, "200902"))
          if (this.t >= (u.emblemUntil || 0)) {
            u.emblemUntil = this.t + g.params[1];
            for (const z of this.u) z.energy = Math.min(z.maxSP, z.energy + z.maxSP * g.params[0]);
          }
        if (tag !== "永动机终结技")
          for (const g of this.list(u, "0808")) {
            u.perpetual = (u.perpetual || 0) + 1;
            if (u.perpetual >= g.params[0]) {
              u.perpetual = 0;
              this.cast(u, "永动机终结技", true);
            }
          }
      }
      for (const g of this.list(u, "353201")) u.energy += g.params[2];
      if (!pet && u === this.jing && (kind === "skill" || ult))
        this.jingStacks = Math.min(
          this.p(u, "SkillP01", 5),
          this.jingStacks + this.p(u, ult ? "Skill03" : "Skill02", 1) + this.p(u, "SkillPC01", ult ? 1 : 0),
        );
      if (!pet && u === this.ling) {
        if (ult) {
          this.setStatus(this.ling,"醇醉", this.p(u, "Skill03", 4));
          this.petDist.set(u.id, 0);
        } else if (kind === "skill")
          this.petDist.set(u.id, Math.max(0, this.petDist.get(u.id) - 10000 * this.p(u, "Skill02", 3)));
      }
      if (!pet && u === this.topaz && ult) u.enhancedPet = this.p(u, "Skill03", 3);
      if (ult && u === this.huohuo)
        for (const ally of this.u)
          if (ally !== u) {
            ally.hhUntil = ally.turns + this.p(u, "Skill03", 2);
            ally.energy = Math.min(ally.maxSP, ally.energy + this.p(u, "Skill03", 0) * ally.maxSP);
          }
      if (
        ult &&
        this.levels[200902] &&
        !this.energyActive &&
        ++this.energyCount >= this.levels[200902].params[0]
      ) {
        this.energyActive = true;
        let candidates = this.u.filter(
          (x) => (x.modes.Skill03 || x.modes.Skill32) && (this.levels[200902].n >= 6 || x.traits.has(200902)),
        );
        if (this.levels[200902].n === 2) candidates = candidates.slice(0, 2);
        for (const z of candidates) this.cast(z, "终结技", true);
      }
      if (kind === "ult") {
        u.extraSkill = true;
        
      }
      if (kind === "skill") {
        u.extraSkill = false;
        if (u.coneId === 21007)
          for (const ally of this.u) LC.energy(ally,u.coneParams[1],true);
      }
      if (!ult && ["skill", "basic"].includes(kind) && u !== this.fly && tag !== "开场结界")
        if (u.side==="Back" || !specialResources.has(u.aid))
          u.energy += (u.side === "Back" && s?.sp ? s.sp : kind === "basic" ? 20 : 30) * u.panel.err;
      if (ult) for (const g of this.list(u, "010602")) this.sp = Math.min(this.spCap, this.sp + g.params[3]);
      if (ult && this.set(u, 110)) u.dist = Math.max(0, u.dist - 2500);
      if (attacked) {
        if(this.xueyi && !(u===this.xueyi && kind==="follow")) {
          const v=this.xueyi,shaved=(u.shaved||0)-beforeShave;
          v.karma=(v.karma||0)+(u===v?Math.ceil(shaved/10):1+Number(shaved>0));
          if(v.karma>=this.p(v,"SkillP01",0)){v.karma=0;this.cast(v,"恶报追击",true);}
        }
        if(this.tribbie) {
          const v=this.tribbie;
          this.rocket=Math.min(this.p(v,"SkillPC01",1),this.rocket+this.p(v,"SkillPC01",0));
          if(v.turns<(v.fieldUntil||0))this.hit(v,"skill",v.panel.hp*this.p(v,"Skill03",2),"缇宝结界附加伤害");
        }
        if(this.welt && this.debuff.has("失重")){
          if((this.weltDelayCount||0)<this.p(this.welt,"Skill03",5)){
            this.foeDist+=10000*this.p(this.welt,"Skill03",4);this.weltDelayCount=(this.weltDelayCount||0)+1;
          }
          if(this.welt.side==="Back"){
            u.weltStacks=Math.min(this.p(this.welt,"SkillP01",4),(u.turns<(u.weltUntil||0)?u.weltStacks:0)+1);
            u.weltUntil=u.turns+this.p(this.welt,"SkillP01",5);
          }
        }
        if(this.fugue?.side==="Back" && this.chance(this.fugue,this.p(this.fugue,"Skill02",2)))this.setStatus(this.fugue,"狐祈减防",this.p(this.fugue,"Skill02",4));
        if(this.forge && u===this.tempered && this.gearCount>0) {
          const v=this.forge,base=this.p(v,"SkillPC01",2)+this.gearCount*this.p(v,"SkillPC01",3);
          this.hit(v,"skill",v.panel.hp*base,"淬刀附加伤害",{element:u.r.element});
        }
        if(this.forge?.side==="Back") {
          const v=this.forge;
          v.forgeCharge=(v.forgeCharge||0)+1;
          if(v.forgeCharge>=this.p(v,"SkillP01",0)){
            v.forgeCharge-=this.p(v,"SkillP01",0);
            v.energy=Math.min(v.maxSP,v.energy+this.p(v,"SkillP01",1));this.cast(v,"千冶追击");
          }
        }
        if(this.yunli?.side==="Back" && u!==this.yunli)
          this.yunli.energy=Math.min(this.yunli.maxSP,this.yunli.energy+this.p(this.yunli,"Skill03",0));
        if(this.hanya && this.burden>0 && ["basic","skill","ult"].includes(kind)){
          u.burdenUntil=u.turns+this.p(this.hanya,"SkillP01",1);
          if(++this.burdenHits%2===0) {this.sp=Math.min(this.spCap,this.sp+this.p(this.hanya,"Skill02",5));this.burden--;}
        }
        if(this.feixiao && !(u===this.feixiao && ult)) {
          this.feixiaoHalf+=u.side==="Back"?2:1;
          this.feixiao.energy=Math.min(this.feixiao.maxSP,this.feixiao.energy+Math.floor(this.feixiaoHalf/2));
          this.feixiaoHalf%=2;
          if(u!==this.feixiao && !this.feixiao.feixiaoFollow) {this.feixiao.feixiaoFollow=true;this.cast(this.feixiao,"天赋追击");}
        }
        if (this.ranger && u.side==="Front") {
          const v=this.ranger;
          v.energy=Math.min(v.maxSP,v.energy+this.p(v,"SkillP01",6));
          if(this.rangerCharge>=1) {this.rangerCharge--;this.cast(v,"天赋追击");}
        }
        if(this.jade) {
          const v=this.jade, debtor=this.chosen.get(v.id);
          if(u===v && ult) v.jadeEnhanced=this.p(v,"Skill03",2);
          if(u===debtor) this.hit(v,"skill",v.panel.atk*this.p(v,"Skill02",2),"收债人附加伤害");
          if(u===v || u===debtor) {
            this.jadeCharge++;
            if(this.jadeCharge>=this.p(v,"SkillP01",0)) {
              this.jadeCharge-=this.p(v,"SkillP01",0);
              this.cast(v,"天赋追击");
            }
          }
        }
        u.attacks++;
        if(this.strategies.has(350501) && this.damageLeader && this.damageLeader!==u)
          this.hit(u,"true",this.damageLeader.damage*this.strategies.get(350501)[2],"榜样的力量·彩",{trigger:"攻击后"});
        u.firstHit = true;
        if (this.weak.has("Fire")) u.turnLastFire = u.turns;
        if (this.topaz && !(pet && u === this.topaz) && (kind === "follow" || this.topaz.enhancedPet))
          this.petDist.set(this.topaz.id, Math.max(0, this.petDist.get(this.topaz.id) - 5000));
        if (u.coneId === 21015 && !this.debuff.has("攻陷") && this.chance(u, u.coneParams[0])) {
          this.ensnare = u.coneParams[1];
          this.setStatus(u,"攻陷", u.coneParams[2]);applied=true;
        }
        if (this.swan?.cfg.eid >= 6 && u !== this.swan && this.chance(this.swan, 0.65)) this.swanArc += 2;
        if (u !== this.hys) applied = this.hysApply() || applied;
        for (const g of [...this.list(u, "0104"), ...this.list(u, "0708")]) {
          const active = this.debuff.has("脆弱") ? Math.max(this.firewall, this.fragile || 0) : 0;
          if (g.params[2] > active) {
            this.fragile = g.params[2];
            this.debuff.set("脆弱", g.params[3]);
          }
          applied = true;
        }
        for (const g of this.list(u, "200102")) this.hit(u, "skill", u.panel.atk * g.params[0], "追击星徽附加");
        for (const g of this.list(u, "200202")) {
          this.applyDot(u, "冻伤", g.params[0], "Ice", Infinity);
          applied = true;
        }
        if (this.list(u, "0507").length && u.lastTrueTurn !== u.turns) {
          u.lastTrueTurn = u.turns;
          for (const g of this.list(u, "0507")) this.hit(u, "true", this.o.hp * g.params.at(-1), "物质分解液");
        }
      }
      applied=LC.after(this,u,kind,attacked,applied,pet,natural,s);
      this.coneActor=null;
      if (this.dotVersion > beforeDot && this.thorn) {
        this.thornCount++;
        this.thornDist = Math.max(0, this.thornDist - 10000 * this.thorn[4]);
      }
      if (applied) u.lastDebuff = u.turns;
      if (this.ach && !(u === this.ach && ult)) {
        const n = +(u === this.ach && kind === "skill") + (applied ? 1 : 0);
        this.charge = Math.min(9, this.charge + n);
        this.crimson += n;
      }
      if (attacked && u !== this.dahlia && this.field && this.dahliaLeft > 0) {
        this.dahliaLeft--;
        this.cast(this.dahlia, "追加追击");
      }
      if (attacked && this.kafka && u !== this.kafka && this.kafkaLeft > 0) {
        this.kafkaLeft--;
        this.cast(this.kafka, "追加追击");
      }
      if (!pet && this.dream && this.dancers.includes(u) && ++this.counter >= this.dream[0]) {
        this.counter -= this.dream[0];
        this.cast(null, "派发");
      }
      for (const g of this.list(u, "0305"))
        if (natural)
          for (const ally of this.u.filter((x) => x.side === "Front")) ally.shield = u.panel.hp * g.params[2];
      u.energy = cap(u.energy, 0, u.maxSP || 0);
      if(ult) {
        const light=this.lights.get(u.id);
        if(u===this.hys && this.garden[503])LC.energy(u,this.garden[503][1],true);
        if(light?.id===100301)for(let i=0;i<light.params[0]+(u.finishedUlts||0);i++)
          this.hit(u,"follow",u.panel.atk*light.params[1],"终结火铳",{element:"Fire",trigger:"终结技"});
        if(this.tribbie && u.side==="Front" && u!==this.tribbie && !this.tribbieUsed.has(u.id)){
          this.tribbieUsed.add(u.id);this.cast(this.tribbie,"天赋追击");
        }
        u.finishedUlts=(u.finishedUlts||0)+1;
        if(!specialResources.has(u.aid)) for(const g of this.list(u,"0508"))u.energy=Math.min(u.maxSP,u.energy+g.params[3]*u.panel.err);
      }
      if(natural){u.lc.finished=(u.lc.finished||0)+1;if(u.coneId===23031)u.lc.beam=Math.max(0,(u.lc.beam||0)-1);}
      if(natural && this.sparkleSp){const refill=Math.min(this.sparkleSp,this.spCap-this.sp);this.sp+=refill;this.sparkleSp-=refill;}
      if(!pet)u.lightActions=(u.lightActions||0)+1;
      if(this.cloud && !pet && u.traits.has(100702))this.cloudDist=Math.max(0,this.cloudDist-10000*this.cloud[2]);
      if(u===this.hanya) {
        if(kind==="skill") {this.burden=this.p(u,"Skill02",1);this.burdenHits=0;this.setStatus(this.hanya,"寒鸦易伤",this.p(u,"Skill02",4));}
        if(ult) for(const ally of this.u) {
          ally.hanyaUntil=ally.turns+this.p(u,"Skill03",2);
          ally.hanyaSpeed=u.panel.speed*this.p(u,"Skill03",ally===this.u.find(v=>v.side==="Front")?0:3);
        }
      }
      if(ult && u.aid===1214 && !this.foeLockedUntil)this.foeLockedUntil=this.t+this.p(u,"Skill03",3);
      this.check();
    }
    drain() {
      let n = 0;
      while (this.pending.length) {
        if (++n > 500) throw Error("同一行动值的触发队列未收敛。");
        const [u, t] = this.pending.shift();
        this.resolve(u, t);
      }
    }
    dummyAttack() {
      const pattern = this.db.scenario.dummy[this.o.dummyAttack];
      if (!pattern || this.t < (this.foeLockedUntil || 0)) return;
      let targets = this.u.filter(u => u.side === "Front" && (!this.embers?.transformed || u===this.embers));
      if (!targets.length) return;
      if (this.o.dummyAttack === "single") {
        this.targetRng = (Math.imul(1664525, this.targetRng) + 1013904223) >>> 0;
        const weight = u => this.db.numeric.growth[u.aid].values.BaseAggro*(1+([21009,23005].includes(u.coneId)?u.coneParams[0]:u.coneId===23030?u.coneParams[3]:0));
        let draw = this.targetRng / 4294967296 * sum(targets, weight);
        targets = [targets.find(u => (draw -= weight(u)) < 0) || targets.at(-1)];
      }
      for (const u of targets) {
        u.hitsTaken++;
        LC.struck(this,u);
        u.armorStacks=(u.armorStacks||0)+1;
        let gain = 0, fuel = 0;
        if (!specialResources.has(u.aid)) {
          const base = pattern.base * pattern.hitRatio + (u.aid === 1221 ? this.p(u, "SkillP01", 2) : 0);
          gain = Math.max(0, Math.min(u.maxSP - u.energy, base * u.panel.err));
          u.energy += gain;
          u.hitEnergy += gain;
        } else if (u.aid === 1408 && !u.transformed) {
          fuel = Math.min(1, Math.max(0, u.maxSP - u.energy));
          u.energy += fuel;
        }
        this.row(u, "木桩受击 · " + (u.aid === 1408 ? "火种 +" + fuel : "能量 +" + +gain.toFixed(4)), 0, "", "首领木桩");
      }
      if(this.yunli?.side==="Back")this.yunli.energy=Math.min(this.yunli.maxSP,this.yunli.energy+this.p(this.yunli,"Skill03",1));
    }
    enemy() {
      if (
        this.pepper &&
        this.pepper.turns < (this.pepper.fieldUntil || 0) &&
        this.pepper.fieldProc < this.p(this.pepper, "Skill03", 4) &&
        this.chance(this.pepper, this.p(this.pepper, "Skill03", 1))
      ) {
        this.pepper.fieldProc++;
        this.ashApply();
      }
      this.detonate(1, "敌方自然回合", "all", true);
      if (this.kafka) {
        const ratio = this.p(this.kafka, "SkillPC01", 2);
        if (ratio) {
          this.hit(this.kafka, "dot", this.p(this.kafka, "SkillPC01", 1) * this.kafka.panel.atk, "自妨", {
            element: "Thunder",
            trigger: "敌方自然回合",
          });
          this.detonate(ratio, "卡芙卡自妨", "all", false, false);
        }
      }
      if (this.swan) {
        if (this.chance(this.swan, this.p(this.swan, "SkillPC01", 4, 0.7))) this.memory++;
        if (this.swan.cfg.eid >= 4) this.swan.dist = Math.max(0, this.swan.dist - 600);
      }
      for (const [k, s] of this.dot) if (--s.life < 1) this.dot.delete(k);
      for (const [k, t] of this.debuff) t > 1 ? this.debuff.set(k, t - 1) : this.debuff.delete(k);
      if (!this.debuff.has("脆弱")) {
        this.fragile = 0;
        if (this.firewall) this.debuff.set("脆弱", Infinity);
      }
      for (const [element, life] of this.implants) {
        if (life > 1) this.implants.set(element, life - 1);
        else {
          this.implants.delete(element);
          if (!this.baseWeak.has(element)) this.weak.delete(element);
        }
      }
      if (this.broken) {
        this.broken = false;
        this.extraBar=false;
        this.shield = this.o.tough;
        this.red = 0;
      }
      this.enemyTurns++;
      this.weltDelayCount=0;
      this.foeDist = 10000;
      this.dummyAttack();
      this.check();
    }
    thorns() {
      const par = this.thorn,
        ratio = par[2] + this.thornCount * par[3];
      this.row(null, "荆棘引爆 · " + this.thornCount + "层");
      this.neutral(this.o.baseAttack * par[1], "深红荆棘直击", "Wind", "羁绊行动");
      for (const [el, name] of [
        ["Thunder", "触电"],
        ["Wind", "风化"],
        ["Fire", "灼烧"],
        ["Physical", "裂伤"],
      ]) {
        if (!this.chance(null, par[6])) continue;
        const key = "thorn:" + el,
          stacks = el === "Wind" ? Math.min(5, (this.dot.get(key)?.stacks || 0) + 1) : 1;
        const base =
          el === "Physical"
            ? Math.min(this.o.hp * par[9], this.o.baseAttack * par[10])
            : this.o.baseAttack * par[8] * stacks;
        this.dot.set(key, { u: null, name: "荆棘" + name, base, stacks, ele: el, life: par[7] });
      }
      for (const w of par[5] ? [0.3, 0.3, 0.4, 1] : [0.2, 0.2, 0.2, 0.4])
        this.detonate(ratio * w, "深红荆棘", "all", false, this.o.thornZone === "nested");
      this.thornCount = 0;
      this.thornDist = 10000;
      this.check();
    }
    strategyOpening() {
      const stars=sum(this.u,u=>u.cfg.star);
      for(const [id,a] of this.strategies){
        let count=1, packet=0;
        if(id===150901){
          packet=this.o.baseAttack*a[1];
          this.firewall=Math.max(this.firewall,a[2]);this.debuff.set("脆弱",Infinity);
        } else if(id===350701){
          count=stars+a[2];packet=this.o.baseAttack*a[1];
        } else if(id===351901){
          count=5;packet=this.o.baseAttack*a[1];
          if(this.o.enemyType==="boss")packet=Math.min(packet,this.o.hp*a[2]);
          packet/=count;
        } else continue;
        for(let i=0;i<count && packet>0;i++){
          const name=this.db.scenario.investments.strategy[id].name;
          this.strategyDmg+=packet;this.teamDmg+=packet;this.pamStore+=packet;
          this.row(null,name,packet,"strategy","首波开场","投资策略",-2);
        }
      }
    }
    merchantOpening() {
      const rule = this.db.scenario.merchantLaser;
      if (this.threeStarMerchants < rule.threshold || !this.levels[100602]) return;
      const hp = this.o.merchantHP ?? (rule.baseHP * rule.hpRatio);
      const packet = hp * this.levels[100602].params[6];
      for (let i = 1; i <= rule.hits; i++) {
        this.laserDamage += packet;
        this.sideDmg += packet;
        this.teamDmg += packet;
        this.row(null, "千星商会激光 · 第 " + i + " 段", packet, "true", "首波开场", "千星商会");
      }
    }
    run() {
      this.merchantOpening();
      this.strategyOpening();
      LC.opening(this);
      for (const u of this.u) {
        if(this.strategies.has(250601))u.dist=Math.max(0,u.dist-10000*this.strategies.get(250601)[1]);
        if(this.garden[307])u.dist=Math.max(0,u.dist-10000*this.garden[307][0]);
        if(this.garden[503])LC.energy(u,this.garden[503][0],true);
        if(!specialResources.has(u.aid))u.energy=Math.min(u.maxSP,u.energy+
          (this.strategies.get(230301)?.[2]||0)+u.maxSP*(this.strategies.get(150301)?.[1]||0));
        if(this.lights.get(u.id)?.id===100207){
          u.energy=u.maxSP;
          if(u===this.ach)this.charge=9;
        }
        for(const g of this.list(u,"201102"))for(const ally of this.u.filter(v=>v.side==="Front"))ally.shield=Math.max(ally.shield,u.panel.def*g.params[0]);
        u.energy = Math.min(u.maxSP, u.energy + sum(u.gear, (g) => g.stats.ExtraInitSP || 0));
        if (this.list(u, "0808").length && (u.modes.Skill03 || u.modes.Skill32))
          this.cast(u, "永动机终结技", true);
        for (const g of this.list(u, "010302")) u.dist = Math.max(0, u.dist - 10000 * g.params[2]);
        if (this.set(u, 308) && u.panel.speed >= 120) u.dist = Math.max(0, u.dist - 4000);
        if (this.set(u, 329)) {
          const p = this.db.sets[329].rules[0].params;
          if (u.panel.elation >= p[1]) u.dist = Math.max(0, u.dist - 10000*p[2]);
        }
        if (this.set(u, 101)) this.sp = Math.min(this.spCap, this.sp + 1);
      }
      if (this.dahlia?.side === "Back") {
        const u = this.dahlia;
        u.energy = Math.min(u.maxSP, u.energy + this.p(u, "SkillP01", 3));
        this.cast(u, "开场结界");
      }
      if (this.fly) {
        this.fly.energy = this.fly.maxSP;
        this.fly.dist = 0;
      }
      if(this.embers?.side==="Front") this.embers.energy+=this.embers.r.trial.talents?.Point06?.params[1]||0;
      if (this.thorn) this.warn.add("荆棘按所选关卡基础攻击结算；中立事件的目标侧乘区与同帧顺序尚待实战校验");
      this.check();
      this.drain();
      this.snapshot();
      let count = 0;
      while (this.t < this.o.av + 1e-9) {
        const canAct=u=>u.side==="Back" ? !!backSkill(u.aid) : !this.embers?.transformed || u===this.embers;
        const speed=u=>u.panel.speed*(u===this.embers && u.transformed?this.p(u,"Skill03",2):1);
        const due = this.u.map((u) => canAct(u)?u.dist / Math.max(0.01,speed(u)):Infinity);
        const rates = this.u.map((u) => sum(this.list(u, "0308"), (g) => g.params[3]));
        const energyDue = this.u.map((u, i) =>
          rates[i] > 0 &&
          u !== this.ach &&
          u.maxSP > 5 &&
          u.energy < u.maxSP - 1e-8 &&
          (u.modes.Skill03 || u.modes.Skill32)
            ? (u.maxSP - u.energy) / rates[i]
            : Infinity,
        );
        const pets = [...this.petDist].map(([id, dist]) => [this.u.find((v) => v.id === id), dist]);
        const prowler=this.embers && (this.embers.side==="Back" || this.embers.transformed) ? this.levels[300202].params : null;
        const prowlerSpeed=prowler?prowler[5]*(1+Math.floor(this.embers.history/prowler[6])*prowler[7]):0;
        const enemySpeed=this.o.enemySpeed*Math.max(.01,1-LC.slow(this)-
          (this.debuff.has("失重")?this.p(this.welt,"SkillP01",2):0)-
          (this.debuff.has("禁锢")?this.p(this.welt,"Skill03",3):0)-
          (this.debuff.has("虚数减速")?this.p(this.welt,"Skill02",2):0));
        const timers = [
          ...due,
          this.foeDist / enemySpeed,
          this.thorn ? this.thornDist / this.thorn[0] : Infinity,
          ...energyDue,
          ...pets.map(([u, dist]) => dist / Math.max(0.01, this.petSpeed(u))),
          prowler?this.prowlerDist/prowlerSpeed:Infinity,
          this.cloud?this.cloudDist/(this.cloud[4]||this.cloud[1]):Infinity,
        ];
        const ruleTime=I.nextTick(this), combatDelay=Math.min(...timers);
        const ruleFirst=ruleTime<=this.o.av && ruleTime-this.t<=combatDelay;
        const dt = Math.max(0,ruleFirst?ruleTime-this.t:combatDelay);
        if (this.t + dt > this.o.av + 1e-9) break;
        if (++count > 12000) throw Error("行动过密，已达到单次可计算的事件数。请缩短观察窗口。");
        const which = timers.indexOf(Math.min(...timers));
        this.t = Math.min(this.o.av, this.t + dt);
        this.foeDist = Math.max(0, this.foeDist - dt * enemySpeed);
        if (this.thorn) this.thornDist = Math.max(0, this.thornDist - dt * this.thorn[0]);
        for (const u of this.u) {
          if(canAct(u)) u.dist = Math.max(0, u.dist - dt * speed(u));
          for (const g of this.list(u, "0308")) u.energy = Math.min(u.maxSP, u.energy + dt * g.params[3]);
        }
        if(prowler) this.prowlerDist=Math.max(0,this.prowlerDist-dt*prowlerSpeed);
        if(this.cloud)this.cloudDist=Math.max(0,this.cloudDist-dt*(this.cloud[4]||this.cloud[1]));
        for (const [u, dist] of pets) this.petDist.set(u.id, Math.max(0, dist - dt * this.petSpeed(u)));
        if(ruleFirst){this.panels();this.check();this.drain();this.snapshot();continue;}
        if (this.planner && this.lastPreAction!==this.t) {
          this.lastPreAction=this.t;
          this.check();
          if(this.pending.length) { this.drain(); this.snapshot(); continue; }
        }
        if (which < this.u.length) {
          const u = this.u[which];
          u.dist = 10000;
          this.cast(u, "自然");
        } else if (which === this.u.length) this.enemy();
        else if (which === this.u.length + 1) this.thorns();
        else if (which < 2 * this.u.length + 2) {
          this.u[which - this.u.length - 2].energy = this.u[which - this.u.length - 2].maxSP;
          this.check();
        } else if(which===timers.length-1) {
          this.cloudDist=10000;
          for(const [element,ratio] of [["Imaginary",.15],["Thunder",.1],["Wind",.05],["Wind",.15],["Ice",.2],["Imaginary",.35]])
            this.neutral(this.o.baseAttack*this.cloud[3]*ratio,"五骁连携",element,"羁绊行动",false,"五骁连携");
          this.cloudTurns++;this.panels();this.check();
        } else if(which===timers.length-2) {
          this.prowlerDist=10000;
          this.hit(this.embers,"follow",this.embers.panel.atk*(prowler[8]+Math.floor(this.embers.history/prowler[9])*prowler[10]),"盗火行者",{trigger:"盗火行者行动"});
        } else {
          const [u] = pets[which - 2 * this.u.length - 2];
          this.petDist.set(u.id, 10000);
          this.cast(u, "召唤物行动");
        }
        this.drain();
        this.snapshot();
      }
      const remain = Math.max(0, this.o.av - this.t);
      for (const u of this.u)
        for (const g of this.list(u, "0308")) u.energy = Math.min(u.maxSP, u.energy + remain * g.params[3]);
      this.t = this.o.av;
      if(this.planner) {this.check();this.drain();}
      this.snapshot();
      return {
        line: this.line,
        logs: this.logs,
        units: this.u.map((u) => ({ id: u.id, notes: [...u.notes], casts: u.casts })),
        warnings: [...this.warn],
        merchant:this.levels[100602]?{stars:this.threeStarMerchants,luck:this.merchantLuck,laser:this.laserDamage}:null,
        traitStats:{traveler:this.traveler,cap:this.teamCap,gearCount:this.gearCount,fleet:this.fleetBonus,
          gardenTeam:this.gardenTeam,gardenStars:this.gardenStars,
          scriptTeam:this.scriptTeam,scriptOwners:this.scriptOwners,
          counterKing:this.counterKing?.id,counterSupports:this.counterSupports,bandDotLuck:this.bandDotLuck},
        dancers:this.dream?this.dancers.map(u=>u.id):[],
        traits: Object.entries(this.counts).map(([id, n]) => ({ id: +id, n, tier: this.levels[id]?.n || 0, members:this.u.filter(u=>u.traits.has(+id)).map(u=>u.id) })),
        total: this.teamDmg,
      };
    }
  }
  function optimize(db,team,settings,opts,budget) {
    // Every prefix fixes earlier choices. A sibling first differs from its parent at
    // exactly one decision, so exhausting the frontier proves the discrete optimum.
    let best=new Battle(db,team,settings,opts).run();
    const immediate=best.total, frontier=[{prefix:[],score:immediate}];
    let trials=0, generated=1;
    while(frontier.length && trials<budget) {
      const {prefix}=frontier.shift(), trace=[];
      const planner={choose(ready,t) {
        const i=trace.length, choice=i<prefix.length?prefix[i]:ready[0];
        if(choice!==0 && !ready.includes(choice)) throw Error("终结技排程无法重放。");
        trace.push({ready,choice,t});
        return choice;
      }};
      const r=new Battle(db,team,settings,opts,planner).run();
      trials++;
      if(r.total>best.total) best=r;
      const path=trace.map(c=>c.choice);
      for(let i=prefix.length;i<trace.length;i++) {
        for(const choice of [0,...trace[i].ready]) {
          if(choice===path[i]) continue;
          generated++;
          if(frontier.length>=budget*4 && frontier.at(-1).score>=r.total) continue;
          frontier.push({prefix:[...path.slice(0,i),choice],score:r.total});
        }
      }
      frontier.sort((a,b)=>b.score-a.score || a.prefix.length-b.prefix.length);
      if(frontier.length>budget*4) frontier.length=budget*4;
    }
    best.search={immediate,trials,complete:trials===generated,generated};
    return best;
  }
  function run(db, team, settings, opts = {}) {
    const budget={quick:16,deep:128}[opts.ultPolicy];
    return budget ? optimize(db,team,settings,opts,budget) : new Battle(db,team,settings,opts).run();
  }
  function at(line, t) {
    let lo = 0,
      hi = line.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (line[mid].t <= t) lo = mid + 1;
      else hi = mid;
    }
    return line[Math.max(0, lo - 1)];
  }
  return {
    run,
    defaults,
    optionDefaults,
    metrics,
    pct,
    at,
    sheet,
    byId,
    validate,
    wornGems,
    population,occupied,
    danceSlots,danceCandidates,
    appointments,historyNames,backSkill,
    implementedGear,
    implementedSets,
  };
})();
if (typeof module !== "undefined") module.exports = Simulator;
