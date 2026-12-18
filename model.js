/* Single-target, deterministic reference battle for the 4.7 client catalogue. */
const Simulator = (() => {
  const E = typeof Encounters !== "undefined" ? Encounters : require("./encounters.js");
  const I = typeof Investments !== "undefined" ? Investments : require("./investments.js");
  const F = typeof FrontTraces !== "undefined" ? FrontTraces : require("./front_traces.js");
  const T = typeof OpeningTechniques !== "undefined" ? OpeningTechniques : require("./techniques.js");
  const LC = typeof LightCones !== "undefined" ? LightCones : require("./lightcones.js");
  const Support = typeof Supports47 !== "undefined" ? Supports47 : require("./supports47.js");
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
    speed: "面板速度", actionSpeed:"行走速度", distance:"剩余行动距离", waitAV:"距下次自然行动（AV）",
    turns:"累计自然行动次数", savedAV:"累计拉条折合 AV",
    front: "前台强度",
    back: "后台强度",
    atk: "攻击力",
    currentHP:"当前生命", hp: "生命上限",
    def: "防御力",
    energy: "能量 / 专属资源",
    hitsTaken: "累计受击次数",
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
    "040602",
    "0506",
    "0508",
    "200802",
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
    106, 114, 115, 125, 132, 320,
    101, 102, 104, 105, 108, 109, 110, 111, 113, 116, 117, 119, 120, 122, 124, 134, 301, 302, 303, 304, 305, 306, 307,
    308, 309, 310, 311, 312, 313, 314, 315, 316, 317, 319, 322, 325, 326, 328, 329, 330,
  ]);
  // Saved values displayed in the season's GridFightRoleRemark table, in game units.
  const historyNames = {
    1220:"入场前累计战勋", 1224:"此前累计增加的后台强度", 1315:"入场前优势口袋",
    1405:"入场前魔术技巧", 1408:"备战阶段累计薪火", 1410:"此前结界倍率强化次数", 1505:"此前落英缤纷生效次数"
  };
  const appointments = {1504:"巡海游侠",1224:"师父",1314:"收债人"};
  const backPrimary = {1105:"Skill01",1205:"Skill11",1208:null,1212:"Skill21",1221:null,
    1224:"Skill11",1225:"Skill11",1317:"Skill14",1321:"SkillP01",1403:null,1404:"Skill21",1408:"Skill22",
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
    const active=build.investments?I.selections(db,team,build).activeLights:[];
    return team.filter(u => {
      const light=active.find(l=>l.owner===u.id)?.id;
      return light!==120902 && (byId(db,u.id)?.traits.includes(101002) || light!==100203 &&
        I.awardGear(db,u,build[u.id],build.investments).some(id=>db.gear[id]?.func==="OriginEmblem" && db.gear[id].args.includes(101002)));
    });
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
  const empowered = (r,side) => r.side==="Both" || r.side===side;
  function forgeCandidates(team,settings) {
    const counts=team.map(u=>settings[u.id].gear.filter(Boolean).length);
    const max=Math.max(0,...counts);
    return team.filter((u,i)=>counts[i]===max).map(u=>u.id);
  }
  function population(db, opts, worn, build={}) {
    const owned = opts.gems ?? worn, level = db.scenario.levels[build.investments?.strategies.includes(302901)?Math.min(7,opts.teamLevel):opts.teamLevel];
    if (!level || !Number.isInteger(opts.teamLevel)) throw Error("团队等级无效。");
    if (!Number.isSafeInteger(owned) || owned < worn) throw Error("宝钻持有数须为非负整数，且须包含已穿戴的宝钻。");
    const expansion=build.investments?.strategies.includes(352901) ? db.scenario.investments.strategy[352901].params[0] : 0;
    return Math.min(db.scenario.front + db.scenario.back, level.cap + owned * db.gear[gemId].args[0] + expansion);
  }
  function occupied(db,team,build) {
    return team.length + (build.investments ? I.selections(db,team,build).activeLights.filter(l=>l.id===100110).length : 0);
  }
  function stageBasis(db, opts) {
    const division = db.scenario.divisions[opts.division ?? optionDefaults.division];
    const key = opts.chapterNode ?? optionDefaults.chapterNode;
    const node = db.chapters.find(s => s.ChapterID+"-"+s.SectionID === key);
    if (!division || !node) throw Error("关卡或段位不属于入画奇航 4.7。");
    return {division,node,attack:Math.round(node.LevelBaseAttack*division.attack*1e6)/1e6,
      hp:Math.round(node.LevelBaseHP*division.hp),counter:Math.round(node.LevelBaseCounter*division.counter)};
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
      if(cfg.dragonTrait!=null && (r.aid!==1213 || ![200602,200402,201002,200802].includes(cfg.dragonTrait)))throw Error("双龙吟羁绊选择无效。");
      if(cfg.panel != null && (typeof cfg.panel !== "object" || Array.isArray(cfg.panel) ||
        Object.entries(cfg.panel).some(([k,v])=>!Object.hasOwn(panelKeys,k) || !Number.isFinite(v) ||
          v<0 || (["speed","hp"].includes(k) && !v) || (k==="speed" && v>2000))))
        throw Error("自定义局外面板数值无效。");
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
      if(cfg.forgeTarget!=null && (r.aid!==1507 || !Number.isSafeInteger(cfg.forgeTarget) || cfg.forgeTarget<0))
        throw Error("淬刀目标编号无效。");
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
    if(opts.ahaSpeed!=null && (!Number.isFinite(opts.ahaSpeed)||opts.ahaSpeed<=0||opts.ahaSpeed>5000))throw Error("阿哈实测行走速度须在 0 至 5000 之间。");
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
      const v = k==="baseAttack" ? opts.baseAttack ?? stageBasis(db,opts).attack : opts[k];
      if (!Number.isFinite(v) || v < min || v > max) throw Error("敌人参数或行动值超出范围。");
    }
  }
  const product = parts => parts.reduce((v,part)=>v*part[1],1);
  function scaled(label,value,rate,rateLabel="本段倍率") {
    return {value:value*rate,parts:[[label,value],[rateLabel,rate]]};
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
      elation:s.ElationDamageAddedRatioBase||0, bonus:s.AllDamageTypeAddedRatio || 0, elemental:s[r.element+"AddedRatio"] || 0,
    };
  }
  const panelKeys = {hp:"HPDelta",atk:"AttackDelta",def:"DefenceDelta",speed:"SpeedDelta",
    crit:"CriticalChanceBase",cd:"CriticalDamageBase",be:"BreakDamageAddedRatioBase",
    ehr:"StatusProbabilityBase",elation:"ElationDamageAddedRatioBase",resist:"StatusResistanceBase",err:"SPRatioBase",elemental:null,bonus:"AllDamageTypeAddedRatio"};
  function paramExpression(u, x) {
    if (typeof x === "number") return x;
    if (!Array.isArray(x)) return NaN;
    if (typeof x[0] === "string") return u.modes[x[0]]?.params[x[1]] ?? NaN;
    const a=paramExpression(u,x[1]), b=paramExpression(u,x[2]);
    return ({2:a+b,3:a-b,4:a*b,5:a/b})[x[0]];
  }
  function unit(db, u, cfg) {
    const r = byId(db, u.id),
      isBack = u.side === "Back",
      star = r.stars[cfg.star],
      sets = pieces(cfg),
      native = r.trial.sets;
    const effective = add({}, r.trial.stats),
      gear = [...cfg.gear, cfg.mod].filter(Boolean).map((i) => db.gear[i]);
    const trialSheet=sheet(r);
    for(const [key,value] of Object.entries({...(u.speed!=null?{speed:u.speed}:{}), ...cfg.panel})) {
      const stat=panelKeys[key] || r.element+"AddedRatio";
      effective[stat]=(effective[stat]||0)+value-trialSheet[key];
    }
    if (gear.some((g) => g.ability.endsWith("_353202"))) {
      const i = gear.findIndex((g) => g.cat === "Craftable"),
        special = i >= 0 && Object.values(db.gear).find((g) => g.name === gear[i].name + "·特权");
      if (special) gear[i] = special;
    }
    const equipped = cfg.cone ?? r.trial.coneId, rank=cfg.coneRank ?? 1;
    const cone=db.cones[equipped], nativeCone=db.cones[r.trial.coneId];
    const coneId = !isBack && cone?.path===r.path ? equipped : 0;
    const base={...r.trial.base};
    for(const key of ["HP","Attack","Defence"]) base[key]+=(cone?.base[key]||0)-nativeCone.base[key];
    add(effective,r.trial.coneStatic,-1);
    if(coneId) add(effective,cone.ranks[rank-1].stats);
    const backCone = isBack ? r.backCones?.find(c=>c.id===equipped && c.level===rank) : null;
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
      if (isBack) for (const rank of ranks)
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
      savedAV:0,
      cfg,
      star, empowered:empowered(r,u.side), nativeFront:!isBack && r.side==="Back",
      inactive:isBack && r.side==="Front" || !isBack && !star.fs.length,
      behavior:r.behaviorVariants[star.behavior[isBack?"back":"front"]] || {passives:[],hits:{},entries:{}},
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
    techniques: "on", mazeLeader: 0,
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
    division: 20920,
    chapterNode: "3-7",
    baseAttack: null,
    merchantHP: null,
    ahaSpeed: null,
    reduce: 0,
    effectRes: 0.3,
    hitMode: "success",
    dotTiming: "trigger",
    thornZone: "attacker",
    seed: 47,
  };
  class Battle {
    constructor(db, team, settings, opts, planner=null, record=true) {
      this.db = db;
      this.planner=planner;this.record=record;this.turnOrder=new E.TurnOrder();
      this.o = { ...optionDefaults, ...opts };
      this.o.baseAttack ??= stageBasis(db,this.o).attack;
      validate(db, team, settings, this.o);
      const field=this.o.enemyMode==='encounter'?E.rows(db,this.o):null;
      if(field && !field.slots.length)throw Error("本节点为补给，没有战斗。");
      this.penalty=0;
      this.layoutStats=this.o.fullLayout===true || field&&this.o.fullLayout!==false ? E.layout(db):null;
      if(field){
        const first=E.stats(db,field,field.slots[0]);
        Object.assign(this.o,{hp:first.hp,tough:first.tough,enemySpeed:first.speed,effectRes:first.effectRes,reduce:first.reduce,
          level:first.level,weak:E.data(db).monsters[field.slots[0].id].weak.join(','),enemyType:field.node[0]==='Boss'?'boss':'normal'});
        this.fieldSetup=field;
      }
      if(settings.investments?.strategies.includes(302901))this.o.teamLevel=Math.min(7,this.o.teamLevel);
      const selection=I.selections(db,team,settings);
      this.investSeed=this.o.seed>>>0;
      const saved=settings;
      if(Array.isArray(settings.equipmentPath)){
        const branch=I.resolveEquipment(db,team,settings,settings.equipmentPath);
        settings=branch.cfg;this.lightspeedTarget=branch.lightspeed;
      }else settings=I.battleBuild(this,team,settings,selection);
      this.u=team.map(u=>unit(db,u,settings[u.id]));
      for(const l of selection.activeLights){
        const u=this.u.find(v=>v.id===l.owner);
        if(l.id===120902)u.traits.clear();
        if(I.specialTraits[l.id])u.traits.add(I.specialTraits[l.id]);
        if(l.id===110302 && (u.side==='Back'||!specialResources.has(u.aid))){
          // All normal energy writers (hits, gear, allies and continuous recharge) share this reservoir.
          let stored=u.energy;
          Object.defineProperty(u,'energy',{get:()=>stored,set:n=>{stored=Math.min(stored,n);}});
          u.energyLocked=true;
        }
      }
      this.native=new Map(this.u.filter(v=>v.nativeFront && !v.inactive).map(v=>[v.aid,v]));
      this.aeon=this.find(1511);this.yao=this.find(1502)||this.native.get(1502);this.summer=this.find(1513);this.punch=0;this.ahaDist=10000;
      if(this.yao)this.yao.joyField=!this.yao.nativeFront;
      if(this.aeon)this.aeon.vow=this.rank(this.aeon,1,0);
      this.cyrene=this.find(1415);this.navigator=this.find(1510);
      if(this.navigator){
        this.assistCap=this.navigator.cfg.eid>=2?2:1;this.assists=1;
        this.navigator.notes.add("默认开拓同行在自然回合有次数时呼叫助战。姬子优先维持领航旗语。特殊队友的额外助战与前台非同行的手动助战时机待校准。");
      }
      this.drinker=this.find(1213);this.warder=this.find(1414);
      const dragonMember=this.u.find(u=>u.aid===1213);
      if(dragonMember){
        const u=dragonMember;
        if(u===this.drinker)u.traits.add(u.cfg.dragonTrait||200602);
        if(!this.warder && !this.native.has(1414)){
          const r=db.roles.find(x=>x.aid===1414);
          this.warder=unit(db,{id:r.id,side:"Back"},{...defaults(r),star:u.cfg.star});
          this.warder.summoned=true;this.u.push(this.warder);
        }
        for(const g of (this.warder||this.native.get(1414)).gear.filter(g=>!g.mod).slice(0,u.cfg.star))u.gear.push(g);
        this.scalesIL=0;
      }
      this.t = 0;
      this.sp = this.layoutStats?4:3;
      this.foeDist = 10000;
      this.baseWeak = new Set(this.o.weak.split(",").filter(Boolean));
      this.weak = new Set(this.baseWeak);
      this.implants = new Map();
      this.shield = this.o.tough;
      this.broken = false;
      this.red = 0;
      this.enemyTurns = 0;
      this.teamDmg = 0;
      this.settlement={formulaDamage:0,hpLoss:0,absorbed:0,excess:0};
      this.nonTrueDmg=0;
      if(this.cyrene){
        const u=this.cyrene,others=this.u.filter(v=>v!==u && (db.scenario.chrysos.includes(v.id) || v.r.path==="Memory")).length;
        u.memories=this.rank(u,2,0)+(others?u.r.trial.talents.Point07.params[Math.min(3,others)-1]:0);
        u.poems=new Set();u.contributors=new Set();u.future=new Set();u.story=0;this.renewFuture();
        u.notes.add("木桩比较排除「史诗，如你我所书」的整次开场伤害。德谬歌默认优先前台队友，可在角色设置选择目标。");
        u.notes.add("黄金裔的部分专属诗篇、激活变身类终结技的交互仍待校准。");
      }
      this.sideDmg = 0;
      this.strategyDmg=0;
      this.logs = [];
      this.line = [];
      this.pending = [];
      this.warn = new Set();
      for(const u of this.u.filter(v=>saved[v.id])){
        const base=saved[u.id], changes=[];
        if(base.star!==u.cfg.star)changes.push(u.cfg.star+'星');
        if(base.eid!==u.cfg.eid)changes.push('星魂 '+u.cfg.eid);
        if(base.gear.join()!==u.cfg.gear.join()||base.mod!==u.cfg.mod)changes.push([...u.cfg.gear,u.cfg.mod].filter(Boolean).map(id=>db.gear[id].name).join('、'));
        if(changes.length)this.row(u,'入场配置 · '+changes.join(' / '));
      }
      this.dot = new Map();
      this.debuff = new Map();
      this.statusOwners=new Map();
      this.rng = this.o.seed >>> 0;
      this.targetRng = this.o.seed >>> 0;
      this.bounceRng = this.o.seed >>> 0;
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
      if(this.blade?.side==="Front")Object.assign(this.blade,{bladeLoss:0,bladeCharge:0,bladeFree:this.p(this.blade,'SkillPC01',9),hellUntil:0});
      if(this.blade?.side==="Back"){this.blade.hpFraction=1-this.p(this.blade,"SkillP01",2);this.blade.bladeLoss=1-this.blade.hpFraction;this.blade.bladeCharge=1;}
      this.gearCount=sum(this.u,u=>u.cfg.gear.filter(Boolean).length);
      if(this.forge){
        const eligible=forgeCandidates(team,saved);
        const id=eligible.includes(this.forge.cfg.forgeTarget)?this.forge.cfg.forgeTarget:eligible[0];
        this.tempered=this.u.find(u=>u.id===id);
      }
      if(this.myd?.side==="Back") {this.myd.hpFraction=1;this.myd.mydCharge=0;}
      this.feixiaoHalf=0;
      if(this.feixiao) this.feixiao.energy=this.feixiao.r.trial.talents?.Point06?.params[0]||0;
      this.chosen=new Map();
      for (const u of [this.ranger||this.native.get(1504),this.march||this.native.get(1224),this.jade||this.native.get(1314)].filter(Boolean)) {
        const target=this.u.find(v=>v.id===u.cfg.target && v.side==="Front") || this.u.find(v=>v.side==="Front" && v!==u);
        if(target) this.chosen.set(u.id,target);
        else u.notes.add("没有可指定的前台"+appointments[u.aid]);
      }
      const appointing=this.ranger||this.native.get(1504);
      if(appointing && this.chosen.has(appointing.id))this.chosen.get(appointing.id).traits.add(300302);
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
        for(const rule of u.behavior.passives.flatMap(p=>p.rules)) {
          const ref=rule.expr;
          const val=paramExpression(u,ref);
          if (Number.isFinite(val)) add(rule.scope==="team"?this.staticPassives.team:mine,{[rule.property]:val});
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
        if(u===this.blade&&u.side==='Front'){
          u.notes.add('本赛季大辟万死按 Skill03_Phase02 清空累计损血。通用行迹保留 50% 和额外回能，以及六魂追击附加倍率，仍需复核。');
        }else if(u.aid===1409&&u.side==='Back'){
          u.notes.add('小伊卡记录治疗含溢出。刃将治疗转为耗血后按零治疗记录，跨回调先后及可驱散负面效果的顺序仍需实测。');
        }
        if (u.cfg.eid > 0)
          for (const e of u.ranks)
            if (
              !(u===this.blade&&u.side==='Front'&&[1,2,4].includes(e.n)) &&
              !(u.aid===1409&&u.side==='Back'&&[1,2,4,6].includes(e.n)) &&
              e.text &&
              !Object.keys(e.levels).length &&
              !Object.keys(e.owner).length &&
              !Object.keys(e.team).length
            )
              u.notes.add("需核对星魂 " + e.n + " 的专属分支");
        const passives=u.behavior.passives;
        const missing=passives.filter(p=>!p.found && u.modes[p.key]).map(p=>u.modes[p.key].name||p.key);
        if(missing.length)u.notes.add("未匹配独立被动入口："+missing.join("、")+"，部分效果由羁绊或共用行为处理");
        if(!u.empowered)u.notes.add(u.inactive?"羁绊计数生效；此站位没有主动技能或角色赋能。":"使用角色本体前台技能、行迹及星魂，后台赋能关闭。");
        else if (![1321,1310,1308,1410,1307,1005,1210,1105,6042].includes(u.aid))
          u.notes.add("该站位的天赋、行迹和星魂尚未全部逐事件校准。赛季赋能："+(u.side==="Front"?u.star.frontText:u.star.backText));
      }
      for(const g of I.petEmblems(db,selection.plan))for(const id of g.args)this.counts[id]=(this.counts[id]||0)+1;
      for (const [id, n] of Object.entries(this.counts)) {
        const tr = db.traits[id];
        if (!tr) continue;
        const effective=selection.plan.strategies.includes(330801)?Math.min(4,n):n;
        const active = tr.layers.filter((l) => (tr.activation === "Equal" ? effective === l.n : effective >= l.n)).at(-1);
        if (active) this.levels[id] = active;
      }
      this.teamCap=population(db,this.o,wornGems(team,saved),saved);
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
      // Borrow only active regular effects after counting. Borrowed memberships never increase a tier.
      for(const l of selection.activeLights.filter(l=>[100705,120902].includes(l.id))){
        const u=this.u.find(v=>v.id===l.owner), peers=l.id===120902?this.u.filter(v=>v.side==='Front'&&v!==u):
          [this.u.find(v=>v.id===l.master&&v!==u)||this.u.find(v=>v!==u)].filter(Boolean);
        for(const v of peers)for(const trait of v.traits)
          if(this.levels[trait] && db.scenario.investments.regularTraits.includes(trait))u.traits.add(trait);
      }
      this.bandDotLuck=this.band && this.u.some(v=>v.aid===1103)?Math.min(1,this.band[10+Math.min(3,this.u.find(v=>v.aid===1103).cfg.star)]*this.band[14]):0;
      this.cloud=this.levels[100702]?.params;this.cloudDist=10000;this.cloudTurns=0;
      this.counterKing=this.levels[200802] && this.u.filter(v=>v.traits.has(200802) && v.side==="Front")
        .sort((a,b)=>b.cfg.gear.filter(Boolean).length-a.cfg.gear.filter(Boolean).length)[0];
      this.counterSupports=this.u.filter(v=>v.traits.has(200802) && v.side==="Back").length;
      this.counterIgnore=sum(this.u.filter(v=>v.side==='Back'),v=>sum(this.list(v,'200802'),g=>g.params[4]));
      this.counterCharge=0;
      this.heatSources=this.u.filter(v=>this.list(v,'0508').length);
      const fleet=this.levels[100102]?.params;
      if(fleet){
        const weight={Basic:1,Craftable:2,Radiant:4};
        const count=sum(this.u,v=>sum(v.cfg.gear,(id)=>weight[db.gear[id]?.cat]||0)+sum((v.cfg.fleetTransformed||[]),i=>{
          const item=db.gear[v.cfg.gear[i]];return v.traits.has(100102) ? ({Craftable:1,Radiant:2}[item?.cat]||0) : 0;
        }));
        const tier=[5,6,7,8,9].filter(i=>count>=fleet[i]).length-1;
        this.fleetBonus=count*fleet[0]*fleet[10+2*Math.max(0,tier)];
        if(field){
          const index=[2,4,6,9].indexOf(this.levels[100102].n);
          this.ship={speed:(index===3?400:200)+fleet[4]*count,rate:[3,5,8,15][index]*fleet[11+2*Math.max(0,tier)],share:[0,.6,1,1][index],dist:10000};
        }
      }
      this.scriptTeam=0;this.scriptOwners={};
      this.scriptGear=settings.scriptGear||[];
      this.menuTemplate=settings.menuTemplate;
      if(this.levels[100802]){
        const p=this.levels[100802].params;
        for(const v of this.u)for(const g of v.gear){
          const match=(settings.scriptGear||[]).find(x=>x.id && db.gear[x.id].name===g.name.replace(/·特权$/,""));
          if(!match)continue;
          if(match.type==='unconfirmed'){this.warn.add('剧本装备「'+g.name+'」的局内输出／辅助标记待指定');continue;}
          const factor=v.traits.has(100802)?2:1;
          if(match.type==="support")this.scriptTeam+=p[1]*factor;
          else this.scriptOwners[v.id]=(this.scriptOwners[v.id]||0)+p[0]*factor;
        }
      }
      const dancers=this.u.filter(u=>u.traits.has(101002)), requested=settings.dancers??this.o.dancers??[];
      const slots=[0,1].map(i=>dancers.find(u=>u.id===requested[i] && (!i||requested[i]!==requested[0])));
      const remaining=dancers.filter(u=>!slots.includes(u));
      this.dancers=slots.map(u=>u||remaining.shift()).filter(Boolean);
      this.dream = this.dancers.length === 2 ? this.levels[101002]?.params : null;
      if(this.dream)this.counter=this.dream[16];
      this.thorn = this.levels[200202]?.params;
      for (const [id, l] of Object.entries(this.levels))
        if (![100402, 101002, 200202, 200502,300202,300302,100602,200102,200802,100902].includes(+id) && l.ability)
          this.warn.add("羁绊专属行为：" + db.traits[id].name);
      if(this.levels[200102])this.warn.add('追击 KO 按非真实有效伤害累计，攻击结束时检查。共盾未破时暂缓斩杀，特殊共享生命和同帧触发顺序待实测。');
      if(this.levels[200802])this.warn.add('反击按命中对象挑衅，生命上限并列按敌方站位优先。挑衅与转阶段同帧的先后仍需实战核对。');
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
      this.swan = this.find(1307) || this.native.get(1307);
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
      if(this.hyacine?.side==='Back'){
        const h=this.hyacine;
        // The servant and its summoner both have a SkillP01. The second
        // entry in modes would otherwise replace the pet's recovery data.
        const talent=h.star.bs.map(k=>this.db.skills[k]).find(s=>s.key==='SkillP01'&&String(s.id).startsWith('11409'));
        this.ica={talent,charges:this.p(h,'SkillPC01',4),total:0,marked:new Set(),life:1,layers:0};
      }
      this.preservation = this.find(1304);
      this.luo = this.find(1203);
      this.fuxuan = this.find(1208);
      if(this.fuxuan){
        this.fuxuan.rescues=this.p(this.fuxuan,'SkillPC02',0);
        this.fuxuan.teamLoss=0;
        this.fuxuan.notes.add('穷观万界按分摊后的各自防御与减伤结算。与守阵者同时触发时先分摊穷观，乘区先后仍需实测。');
      }
      this.tune=this.find(1512);
      this.atmosphere=0;this.musicians=0;this.fever=false;this.tuneStore=0;this.turnSerial=0;
      if(this.tune)this.tune.notes.add("晴歌的治疗／护盾触发、律动与六魂储能上限仍待逐事件校准");
      this.robin=this.find(1309);
      if(this.robin)this.robin.ariaUntil=this.p(this.robin,"SkillPC01",1);
      this.iceBlade=this.find(1212);
      if(this.iceBlade)this.enterMoon(this.iceBlade);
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
      if (this.night?.side === "Front") this.advancePet(this.night,1,"长夜月入场");
      if (this.pepper)
        this.pepper.energy = Math.min(this.pepper.maxSP, this.pepper.energy + this.p(this.pepper, "SkillPC01", 0));
      if (this.night?.side === "Back") this.night.backSpeed = this.p(this.night, "SkillP01", 3);
      if (this.swan?.cfg.eid >= 2 && !this.swan.nativeFront) this.swanArc += 30;
      if (this.pam) this.pam.backSpeed = this.requiredParam(this.pam, "Skill02", 3);
      if (this.ach) this.ach.notes.add("黄泉当前生命固定伤害的处决分支未计");
      if(this.dahlia?.side==="Front")this.dahlia.notes.add("葬礼随已接入的治疗／护盾事件续期。弱点植入行迹仍待逐事件对齐");
      if(this.u.some(v=>v.r.path==="Elation"))
        this.warn.add((this.o.ahaSpeed?"自然阿哈时刻按输入的局内最终速度排程。":"阿哈时刻的币战排序速度权重待校准。可在战场设置填入局内实测速度以计算自然阿哈时刻，留空仅计算指定触发。")+"羁绊阿哈的装备继承及部分升格行为仍待校准。");
      if (this.hys?.side === "Front") this.zone = 3;
      if (this.dahlia?.cfg.eid >= 2) {
        this.setStatus(this.dahlia,"败谢", 3);
        for (const ally of this.u) this.implant(ally.r.element, 3);
      }
      I.prepare(this,selection);
      for(const u of this.u){
        if(this.lights.get(u.id)?.id===100205||u.gear.some(g=>g.ability.endsWith('_0607')||g.ability.endsWith('_060702')))this.debuff.set('虚弱',Infinity);
        if(this.lights.get(u.id)?.id===100307 && [...this.statusOwners.values()].includes(u.id))this.deconstruct(u);
        if(this.lights.get(u.id)?.id===100304 && u.r.path==='Memory' && (u.petHere||this.petDist.has(u.id)))u.lightSummons=1;
      }
      if(field)E.init(this,field);
      LC.init(this);
      Support.setup(this);
      if(this.drinker)this.spCap+=this.p(this.drinker,"SkillPC02",5);
      this.dragonCharge=this.levels[300102]?.params[7]||0;
      this.panels();
      if(this.strategies.has(351101)){this.grantFast();this.panels();}
      if(this.strategies.has(350101)) {
        this.initialLucky=new Set(this.u.filter(u=>u.panel.luck>=1).map(u=>u.id));
        this.panels();
      }
      if(field)E.remember(this,'入场被动后 · 我方开战动作前');
    }
    rank(u,n,i){return u?.ranks.find(e=>e.n===n)?.params[i]||0;}
    summonPower(){
      const tier=this.levels[200602];
      return tier?tier.params[0]+(this.strategies.has(240701)?(this.invest.nonMembers??1)*this.strategies.get(240701)[1]:0):0;
    }
    grantFast(){
      const candidates=this.u.filter(u=>!this.fastRecipients.has(u.id));
      const u=this.fastRecipients.size?I.sample(this,candidates)[0]:candidates.sort((a,b)=>b.panel.speed-a.panel.speed)[0];
      if(u){this.fastRecipients.add(u.id);this.row(u,'更快，更幸运 · 速度及幸运率提高');}
      this.nextFast=candidates.length>1?this.t+this.strategies.get(351101)[3]:null;
    }
    trainCrash(){
      const stage=this.invest.trainStage??(this.levels[100502].n>=10?3:0);
      const [speed,base,perPower=0]=this.db.scenario.investments.train[stage];
      const strategy=[240401,240402].reduce((n,id)=>n+(this.strategies.get(id)?.[2]||0),0)||1;
      for(const weight of [.15,.15,.15,.15,.15,.25]){
        const factors=[['关卡基础攻击',this.o.baseAttack],['列车倍率（含累计花费开拓力）',base+perPower*this.trainPower],['全速开拓',strategy],['分段比例',weight]];
        const dmg=product(factors);
        const credited=this.row(null,'列车撞击',dmg,'follow','开拓银轨','星穹列车');
        if(this.record)this.logs.at(-1).formula={factors};
        this.neutralDeconstruction(credited,'列车撞击','星穹列车');
      }
      this.nextTrain=stage?this.t+10000/(speed+(this.invest.trainSpeedBonus||0)):null;
    }
    addPunch(n){
      const old=this.punch;this.punch+=n;
      if(this.enemies)E.pamPunch(this,n);
      if(this.aeon && !this.aeon.punchGranted && old<this.p(this.aeon,"SkillP01",1) && this.punch>=this.p(this.aeon,"SkillP01",1)){
        this.addVow(this.p(this.aeon,"SkillP01",2));this.aeon.punchGranted=true;
        this.aeon.vowCdUntil=this.aeon.turns+this.p(this.aeon,"SkillP01",9);this.statsDirty=true;
      }
    }
    addVow(n){const u=this.aeon;if(u)u.vow=Math.min(this.p(u,"SkillP01",10),u.vow+n);}
    echo(u){if(u.nativeFront && u.aid===1503)return u.inkEcho||0;return (u.echoBuffs||[]).filter(v=>u.turns<v.end).reduce((a,b)=>a+b.n,0);}
    addEcho(u,n){
      if(u.nativeFront && u.aid===1503){u.inkEcho=Math.min(this.p(u,"SkillP01",2),(u.inkEcho||0)+n);return;}
      (u.echoBuffs??=[]).push({n,end:u.turns+2+Number(u===this.summer)+(u.nativeFront && u.aid===1502?u.r.trial.talents.Point08.params[1]:0)});
    }
    joyHit(u,kind,rate,label,points=this.echo(u),opts={}){
      if(!rate)return;
      this.hit(u,kind,()=>{
        const echo=points+(u===this.aeon && u.cfg.eid>=4?sum(this.u.filter(v=>v!==u),v=>this.echo(v))*this.rank(u,4,0):0);
        return this.damageBase([["欢愉等级基数",this.db.scenario.elationBase[u.r.trial.level]],["技能倍率",rate],
          ["1 + 欢愉度",1+Math.max(u.panel.elation,opts.minElation||0)],["1 + 增笑",1+this.rank(this.aeon,1,1)+this.rank(this.yao,6,1)+(u===this.summer?this.rank(u,6,1):0)],
          ["笑点系数（1 + 5 × "+echo+" ÷ ("+echo+" + 240)）",1+5*echo/(echo+240)]]);
      },label,{...opts,joy:true,origin:"4.7 欢愉等级表 × 技能倍率 × 欢愉度 × 增笑 × 笑点系数"});
    }
    ahaAdvance(rate,source){
      const speed=this.o.ahaSpeed;if(!speed)return;
      const before=this.ahaDist,after=Math.max(0,before-10000*rate);this.ahaDist=after;
      if(rate>0)this.turnOrder.distance("aha",after,source);
      this.row(null,source+" · 阿哈行动提前",0,"advance",source,"阿哈时刻");
      if(this.record)this.logs.at(-1).advance={rate,speed,before,after,saved:(before-after)/speed,from:this.elapsed()+before/speed,to:this.elapsed()+after/speed,zeroOrder:rate>0?this.turnOrder.zero.get("aha")?.sequence:undefined};
    }
    ahaTurn(points,source,natural){
      for(const l of this.lights.values())if(l.id===100303)points+=l.params[1];
      const before=this.nonTrueDmg;
      if(natural)this.punch=0;
      const emblem=v=>this.list(v,"200702")[0];
      const priority=v=>v===this.aeon?Infinity:(this.db.scenario.elationPriority[v.aid]??200);
      const cast=this.u.filter(v=>!v.inactive && (v.modes.Skill04||emblem(v))).sort((a,b)=>priority(a)-priority(b));
      this.inAhaTurn=true;
      this.row(null,source+" · "+points+" 笑点",0,"elation","","阿哈时刻");
      let ahaUsed=false;
      for(const v of cast){
        if(!ahaUsed && priority(v)>199){this.ahaTraitHit(points,source);ahaUsed=true;}
        if(v.modes.Skill04)this.joySkill(v,points,source,this.nonTrueDmg-before,true);
        else this.joyHit(v,"elation",emblem(v).params[1],"极乐漩涡",points,{trigger:source,amp:natural?1:this.rank(this.yao,4,0)||1});
      }
      if(!ahaUsed)this.ahaTraitHit(points,source);
      for(const v of cast)this.addEcho(v,points);
      if(this.aeon){
        this.aeon.punchGranted=false;
        if(natural && this.aeon.turns<(this.aeon.formUntil||0))this.addPunch(Math.floor(points*this.p(this.aeon,"SkillAha",0)));
      }
      this.statsDirty=true;
      this.inAhaTurn=false;
    }
    joySkill(u,points,source,tally=null,ahaTurn=false){
      const skill=u.modes.Skill04;if(!skill)return;
      const p=skill.params,label=skill.name, kind=u===this.summer?"follow":"elation",before=this.nonTrueDmg;
      const hit=(rate,n=1)=>{for(let i=0;i<n;i++)this.joyHit(u,kind,rate,label,points,{trigger:source,ahaSkill:true,amp:ahaTurn && source!=="自然阿哈时刻"?(this.rank(this.yao,4,0)||1):1});};
      this.row(u,"欢愉技 · "+label,0,"elation",source);
      if(u.aid===1501){hit(p[1]);hit(p[0],p[2]);}
      if(u.aid===1502){this.setStatus(u,"凶星低语",p[3]);if(u.side==="Back" || u.nativeFront)this.sp=Math.min(this.spCap,this.sp+1);hit(p[1]*(1+this.rank(u,6,0)));hit(p[5]*(1+this.rank(u,6,0)),p[4]);}
      if(u.aid===1505){hit(p[1]);this.addEcho(u,p[0]);}
      if(u.aid===1506)u.energy=Math.min(this.p(u,"SkillP01",1),u.energy+p[0]);
      if(u.aid===1513){
        const upgraded=(ahaTurn && u.upgradeJoy) || (u.cfg.eid>=6 && (u.joyCasts||0)>=this.rank(u,6,0));
        if(upgraded){
          const a=u.modes.Skill41.params;hit(a[0]);hit(a[3],a[2]);hit(a[1],u.heat||0);
          if(ahaTurn){u.heat=0;u.heatTriggers=0;u.upgradeJoy=false;}
        }else{hit(p[0]);hit(p[2],p[1]);}
        u.joyCasts=(u.joyCasts||0)+1;u.heat=Math.min(this.rank(u,2,0)||this.p(u,"SkillP01",3),(u.heat||0)+this.rank(u,2,1));
      }
      if(u.aid===8009){hit(p[1],p[0]);hit(p[2]);}
      if(u.aid===1503){
        const n=this.u.filter(v=>v.r.path==="Elation").length;
        for(const ally of this.u)ally.pearlRate=p[Math.min(3,n-1)];
      }
      if(u===this.aeon){
        hit(p[0]);this.addVow(this.p(u,"SkillP01",0));
        const recorded=(tally||0)+this.nonTrueDmg-before;
        this.hit(u,"true",()=>scaled("本次参演已记录伤害",recorded,p[1]*(1+this.rank(u,4,1))),"阿哈 · 欢愉技记录",{trigger:source});
      }
    }
    ahaTraitHit(points,source){
      const tier=this.levels[200702];if(!tier)return;
      const [skill,base]=this.db.scenario.investments.ahaSkill[tier.n];
      const p=this.invest;
      const factors=[['80级欢愉基数',this.db.scenario.elationBase[80]],['1 + 欢愉度',1+base[3]+(p.ahaJoy||0)],
        ['1 + 增笑',1+base[4]],['笑点系数',1+5*points/(points+240)],['暴击期望',1+base[1]*base[2]],
        ['阿哈伤害增幅（含阿哈大悦）',1+(this.strategies.get(240901)?.[0]||0)+(p.ahaAmp||0)],['阿哈强度系数',p.ahaPower??1]];
      for(const rate of [...Array(skill[0]).fill(skill[1]),skill[4]]){
        const parts=[...factors,['欢愉技倍率',rate]];
        this.neutral(product(parts),'羁绊阿哈 · 欢愉技','Random',source,false,'羁绊阿哈',parts);
      }
      this.addPunch(skill[10]);
    }
    navigatorAssist(user,free=false){
      const h=this.navigator,p=h.modes.Skill51.params,self=user===h;
      if(!free && !self){if(this.assists<=0)return;this.assists--;}
      if(!self){LC.energy(user,this.p(h,"SkillP01",2),true);h.beams=Math.min(this.p(h,"SkillP01",3),(h.beams||0)+1);}
      if(!self && user.r.traits.includes(100502))h.protocol=true;
      if(h.coneId===23060){
        const a=h.coneParams;LC.energy(h,a[1]);h.sail=Math.min(a[2],(h.turns<(h.sailUntil||0)?h.sail||0:0)+1);h.sailUntil=h.turns+2;
      }
      if(h.cfg.eid>=6)h.reactor=Math.min(this.rank(h,6,1),(h.reactor||0)+1);
      this.panels();this.row(h,"开拓，与你同行 · 助战",0,"skill",user.name);
      const options={trigger:user.name,assist:true,amp:this.rank(h,2,0)||1};
      const hit=(rate,phase)=>this.hit(h,"ult",()=>scaled("姬子攻击力",h.panel.atk,rate),"开拓，与你同行 · "+phase,options);
      hit(p[self?3:0],"群攻");
      for(let i=0;i<p[self?4:1]+this.rank(h,1,3);i++)hit(p[self?5:2],"弹射");
      this.toughness(h,Math.max(...h.modes.Skill51.stance), "skill",true);
    }
    navigatorUlt(h){
      const a=h.r.trial.talents.Point08.params,beam=h.modes.Skill11.params,pulse=h.modes.Skill21.params,fin=h.modes.Skill31.params;
      const cap=this.rank(h,6,1)||beam[2],shots=6+(h.beams||0);
      let charge=Math.min(cap,(h.reactor||0)+a[0]);
      const hit=(rate,label)=>this.hit(h,"ult",()=>scaled("姬子攻击力",h.panel.atk,rate),label,{amp:this.rank(h,2,0)||1});
      const fire=()=>{
        if(!charge)return;
        hit(pulse[0],h.modes.Skill21.name);
        if(charge>1)for(let i=0;i<charge;i++)hit(pulse[2]*(charge>=a[1]?1+a[2]:1),"轨道歼灭脉冲 · 弹射");
        if(h.cfg.eid>=6 && charge>=this.rank(h,6,3))hit(this.rank(h,6,4),"轨道歼灭脉冲 · 星魂六");
        charge=0;
      };
      for(let i=0;i<shots;i++){
        if(charge===cap)fire();
        hit(beam[0],h.modes.Skill11.name);charge=Math.min(cap,charge+beam[1]+Number(h.cfg.eid>=6));
      }
      fire();for(let i=0;i<fin[0];i++)hit(fin[1],"拓星者 · 最后一击");
      h.reactor=0;this.toughness(h,Math.max(...h.modes.Skill03.stance),"ult",true);
    }
    renewFuture(){
      for(const v of this.u)if(v!==this.cyrene)this.cyrene.future.add(v.id);
    }
    addMemory(n){
      const u=this.cyrene;u.memories=Math.min(this.p(u,"SkillP01",2),u.memories+n);
    }
    cyrenePet(automatic=false){
      const u=this.cyrene,v=automatic?u:this.supportTarget(u)||u;
      if(v===u){
        const hit=(rate,label)=>this.hit(u,"pet",()=>scaled("德谬歌生命上限",u.panel.hp,rate),label,{trigger:"德谬歌额外回合"});
        this.row(u,"德谬歌 · 花与箭的舞曲",0,"pet",automatic?"献予「真我」之诗":"额外回合");
        this.targets("all",()=>{hit(u.pet.Skill01.params[0],u.pet.Skill01.name);this.toughness(u,u.pet.Skill01.stance[1],"pet");});
        const count=u.contributors.size+(automatic?this.rank(u,1,1):0);
        const rate=u.pet.SkillCY14.params[0]+Math.min(u.flowers||0,this.rank(u,4,1))*this.rank(u,4,0);
        for(let i=0;i<count;i++)Support.randomHit(this,()=>{hit(rate,"花与箭的舞曲 · 弹射");this.toughness(u,u.pet.Skill01.stance[0],"pet");});
        u.contributors.clear();u.flowers=(u.flowers||0)+1;
        if(automatic){
          this.addMemory(this.rank(u,1,0));u.selfPoems=(u.selfPoems||0)+1;
          if(u.cfg.eid>=6 && u.selfPoems>=2)for(const ally of this.u)this.advance(ally,this.rank(u,6,2),"昔涟星魂六",u);
        }
      }else{
        const key={1402:"02",1403:"03",1404:"04",1407:"05",1405:"06",1409:"07",1406:"08",1408:"09",1410:"10",1412:"11",1413:"12",1414:"13"}[v.aid];
        const skill=key?u.pet["SkillCY"+key]:u.pet.Skill02;u.poems.add(v.id);
        this.row(u,"德谬歌 · "+skill.name,0,"pet",v.name);
        if(!key)v.poemUntil=v.turns+skill.params[2];
        if(v===this.hys)v.warmCurrent=true;
        if(v===this.myd && !v.transformed)this.advance(v,skill.params[1],skill.name,u);
        if(v===this.anaxa){this.sp=Math.min(this.spCap,this.sp+skill.params[3]);this.advance(v,1,skill.name,u);}
        if(v===this.hyacine)LC.energy(v,skill.params[1],true);
        if(v===this.warder && this.petDist.has(v.id))this.advancePet(v,1,skill.name);
      }
      this.panels();u.petTurns=(u.petTurns||0)+1;
      const tier=this.levels[200602];
      if(tier && u.petTurns%this.p(u,"SkillPC03",1)===0){
        const past=u.recorded||0;u.recorded=0;
        const ratio=this.p(u,"SkillPC03",0)+this.summonPower()*this.p(u,"SkillPC03",2);
        const count=this.livingCount();
        for(let i=0;i<3;i++)this.targets("all",()=>{
          this.hit(u,"additional",()=>this.damageBase([["昔涟生命上限",u.panel.hp],["冰伤倍率",this.p(u,"SkillPC03",3)],["三段均分",1/3]]),"英雄，如群星永燃 · 冰伤",{noRecord:true});
          this.hit(u,"true",()=>this.damageBase([["上次释放以来的有效非真实伤害",past],["召唤力记录比例",ratio],["三段均分",1/3],["目标均分",1/count]]),"英雄，如群星永燃 · 记录");
        });
      }
    }
    dragonShield(u,amount){
      if(this.enemies)amount*=1+(this.warder.panel.shieldAmp||0);
      const cap=this.warder.panel.atk*this.p(this.warder,"Skill02",0)+this.p(this.warder,"Skill02",1);
      const prior=u.dragonShield||0;
      u.dragonShield=Math.min(prior+amount,cap*this.p(this.warder,"Skill02",3));
      u.shield=Math.max(0,u.shield-prior)+u.dragonShield;u.dragonShieldUntil=u.turns+this.p(this.warder,"Skill02",2);
      LC.shielded(this.warder);this.flowerRefresh(this.warder,u);this.statsDirty=true;
    }
    addScale(n){
      const u=this.drinker;
      this.scalesIL=Math.min(this.p(u,"Skill03",3)+this.p(u,"SkillPC02",6),this.scalesIL+n);
    }
    // Avatar_GridFight_S2_Ren_00_Ability: AntiHealShield, MaxHPCompensate and
    // MWAvatar_Ren_Passive are independent of the generic wave-timer revival.
    fuxuanScan(){
      const f=this.fuxuan;
      if(!f||!f.rescues||f.frozenTurns)return;
      const threshold=this.p(f,'SkillPC02',1);
      const target=this.u.filter(v=>v.side==='Front'&&v.hpFraction>0&&v.hpFraction<threshold-1e-10)
        .sort((a,b)=>a.hpFraction-b.hpFraction)[0];
      if(target)this.cast(f,'太卜 · 回天',true);
      return target;
    }
    fuxuanHeal(v,base,label){
      const f=this.fuxuan,rate=1+(f.stat.HealRatioBase||0),amp=Math.max(0,1+f.panel.healAmp);
      const amount=base*rate*amp,old=(v.hpFraction??1)*v.panel.hp;
      this.heal(f,v,amount);
      if(this.record){
        this.row(f,label+' → '+v.name+' · 治疗 '+Math.round(amount),0,'heal',v===this.blade?'转化为耗血':'');
        Object.assign(this.logs.at(-1),{changes:[[v.name,'当前生命',old,v.hpFraction*v.panel.hp]],ops:[
          [v.name,'治疗量','基础治疗 × 提供治疗倍率 × 币战治疗增幅',base+' × '+rate+' × '+amp,amount]
        ]});
      }
    }
    fuxuanRescue(){
      const f=this.fuxuan,p=f.modes.SkillPC02.params;
      const front=this.u.filter(v=>v.side==='Front');
      // ActivePredicate rechecks HP when the insert actually resolves.
      const target=front.filter(v=>v.hpFraction>0&&v.hpFraction<p[1]-1e-10)
        .sort((a,b)=>a.hpFraction-b.hpFraction)[0];
      if(!target||!f.rescues||f.frozenTurns)return;
      f.rescues--;
      this.row(f,'太卜 · 回天 → '+target.name+'，剩余 '+f.rescues+' 点',0,'heal','生命比例最低且低于 '+p[1]*100+'%');
      for(const [i,v] of front.entries())if(Math.abs(i-front.indexOf(target))<=1)
        this.fuxuanHeal(v,v.panel.hp*p[2],'回天');
      for(const v of this.u)v.fuxuanBuffEnd=(v.lc.finished||0)+p[5];
      this.statsDirty=true;
      this.row(f,'回天 · 全队增伤 '+Math.round(100*p[4])+'%，持续 '+p[5]+' 回合',0,'buff','刷新持续时间，不叠层');
      this.check();
    }
    fuxuanRevive(){
      const f=this.fuxuan;
      if(!f||f.cfg.eid<2||f.savedTeam||!this.lethalTargets.size)return;
      for(const v of this.lethalTargets){
        if(v.hpFraction>0||v.side!=='Front')continue;
        f.savedTeam=true;
        v.hpFraction=this.rank(f,2,0);
        this.row(f,'柔兆 · 阻止致命伤害 → '+v.name,0,'revive','同一行动内生效一次');
        if(this.record)this.logs.at(-1).changes=[[v.name,'当前生命',0,v.panel.hp*v.hpFraction]];
        this.lethalTargets.delete(v);
      }
    }
    fuxuanUltimate(f,s){
      const p=s.params,hp=f.panel.hp;
      const lost=Math.min(f.teamLoss,hp*this.rank(f,6,1)),extra=lost*this.rank(f,6,0);
      this.targets('all',()=>this.hit(f,'ult',()=>this.damageBase([['生命倍率与累计损失合计',hp*p[0]+extra]]),s.name,{
        origin:hp+' × '+p[0]+' + min('+f.teamLoss+', '+hp+' × '+this.rank(f,6,1)+') × '+this.rank(f,6,0)
      }));
      f.rescues=Math.min(this.p(f,'SkillPC02',3),f.rescues+p[1]);
      this.row(f,'天律大衍 · 回天 '+f.rescues+' 点',0,'state',s.name);
      // Any HP lost from the ensuing heals belongs to the NEXT ultimate.
      f.teamLoss=0;
      for(const v of this.u.filter(v=>v.side==='Front'))this.fuxuanHeal(v,hp*p[3]+p[4],s.name);
    }
    hyacineLoss(u){
      const pet=this.ica,h=this.hyacine;
      if(!pet||u.side!=='Front')return;
      if(h.cfg.eid>=2){u.rainSpeedUntil=(u.lc.finished||0)+this.rank(h,2,1);this.statsDirty=true;}
      if(pet.busy==='rainbow')return;
      if(h.petHere&&!pet.busy)pet.marked.add(u);
      if(pet.charges>0&&u.hpFraction<=this.p(h,'SkillPC01',2)+1e-9&&!h.frozenTurns)this.cast(h,'初霁的虹彩',true);
    }
    hyacineHeal(target,base,label){
      const h=this.hyacine,pet=this.ica,p=h.modes.SkillP01.params;
      const rate=1+(h.stat.HealRatioBase||0)+this.p(h,'SkillPC02',4);
      const boost=Math.max(0,1+h.panel.healAmp);
      const amount=base*rate*boost,old=pet.total;
      if(h.petHere){pet.layers=Math.min(p[4],pet.layers+1);pet.duration=p[3];}
      // Ren's OnBeforeBeingHeal subtracts Task_HealValue before the
      // summoner/servant OnAfterDealHeal counter is sampled.
      if(target!==this.blade)pet.total+=amount;
      if(target)this.heal(h,target,amount);
      else pet.life=Math.min(1,pet.life+amount/Math.max(1,h.panel.hp*p[0]));
      if(this.record){
        const name=target?.name||'小伊卡';
        this.row(h,label+' → '+name+' · 治疗 '+Math.round(amount),0,'heal','风堇与小伊卡');
        Object.assign(this.logs.at(-1),{changes:[['小伊卡','累计治疗',old,pet.total]],ops:[
          [name,'治疗量','基础治疗 × 提供治疗倍率 × 币战治疗增幅',base+' × '+rate+' × '+boost,amount],
          ['小伊卡','累计治疗',target===this.blade?'刃治疗转耗血后原治疗归零':'OnAfterDealHeal · 含溢出',old+' + '+(pet.total-old),pet.total]
        ]});
      }
    }
    hyacineSettle(){
      const pet=this.ica,h=this.hyacine;
      if(!pet?.marked.size||pet.busy||!h.petHere)return;
      const p=pet.talent.params,hp=h.panel.hp;
      // One LoseHpFlag per affected target. Clear the flags as a batch:
      // converted healing cannot start another copy of this same callback.
      const marked=[...pet.marked];pet.marked.clear();
      pet.busy=true;
      const before=pet.life;pet.life=Math.max(.001,pet.life-p[0]);
      this.row(h,'小伊卡 · 扣血并治疗 '+marked.length+' 名损血前台',0,'heal',pet.talent.name);
      if(this.record)this.logs.at(-1).changes=[['小伊卡','生命占比',before,pet.life]];
      try{
        for(const v of marked)this.hyacineHeal(v,hp*p[1]+p[2],'小伊卡 · 损血治疗');
        for(const v of this.u.filter(x=>x.side==='Front'))this.hyacineHeal(v,hp*p[3]+p[4],'小伊卡 · 群体治疗');
      }finally{pet.busy=false;}
    }
    hyacineSkill(h,s,ult){
      const pet=this.ica,p=s.params;
      if(!h.petHere){h.petHere=true;LC.summon(this,h);this.statsDirty=true;}
      for(const v of this.u.filter(x=>x.side==='Front')){
        this.hyacineHeal(v,h.panel.hp*p[0]+p[1],s.name);
        if(v.frozenTurns>0){v.frozenTurns=0;this.row(h,s.name+' · 解除冻结',0,'state',v.name);}
        else if(v.burns?.length){v.burns=[];this.row(h,s.name+' · 解除灼烧',0,'state',v.name);}
      }
      this.hyacineHeal(null,h.panel.hp*p[2]+p[3],s.name);
      if(ult){
        const a=h.modes.SkillPC01.params;
        pet.charges=Math.min(a[3],pet.charges+a[0]);
        this.row(h,'暖阳之虹 · 剩余 '+pet.charges+' 点',0,'state',s.name);
      }else LC.energy(h,this.p(h,'Skill03',4));
      this.cast(h,'召唤物行动');
    }
    icaAttack(h){
      const pet=this.ica,s=h.modes.Skill01,a=h.modes.SkillP01.params,stored=pet.total;
      const clear=this.rank(h,6,0)||s.params[1];
      pet.total=stored*(1-clear);
      const bonus=pet.layers*a[2];
      this.targets('all',()=>this.hit(h,'servant',()=>this.damageBase([
        ['风堇与小伊卡累计治疗',stored],['忆灵技倍率',s.params[0]]
      ]),'小伊卡 · '+s.name,{bonus,origin:'结算前累计治疗 × 忆灵技倍率，天赋增伤 '+pet.layers+' × '+a[2]}));
      this.row(h,'小伊卡 · 保留累计治疗 '+Math.round(pet.total),0,'state',s.name);
      if(this.record)this.logs.at(-1).ops=[['小伊卡','累计治疗','结算后保留',stored+' × (1 − '+clear+')',pet.total]];
      if(--pet.duration<=0)pet.layers=0;
      LC.energy(h,s.sp);
    }
    bladeOver(u){
      const p=u.modes.SkillPC01.params;
      return Math.max(0,Math.floor((u.panel.hp-p[4])/p[5]));
    }
    bladeTaken(u){
      return u===this.blade&&u?.side==="Front"?this.bladeOver(u)*this.p(u,'SkillPC01',7):0;
    }
    bladeInjured(u,amount,token=this.bladeActionToken){
      if(u!==this.blade || u.side!=="Front" || !(amount>0))return;
      // 4.7 OnStart explicitly sets MWRen_Qi_MaxLayer (43378444) to
      // 4 or 5. SkillP01[0] is not the layer limit in this mode.
      const hp=u.panel.hp,prior=u.bladeLoss,cap=u.cfg.eid>=6?4:5;
      u.bladeLoss+=amount;
      if(!token?.bladeCharged){
        if(token)token.bladeCharged=true;
        u.bladeCharge=Math.min(cap,u.bladeCharge+1);
      }
      if(u.cfg.eid>=4 && u.hpFraction<=.5+1e-10 && u.hpFraction+amount/hp>.5+1e-10){
        u.bladeGrowth=Math.min(this.rank(u,4,1),(u.bladeGrowth||0)+1);
        this.statsDirty=true;
      }
      if(this.record){
        this.row(u,'倏忽恩赐 · 充能 '+u.bladeCharge+'/'+cap,0,'state','每次行动最多充能一次');
        Object.assign(this.logs.at(-1),{changes:[[u.name,'累计损血',prior,u.bladeLoss]],ops:[
          [u.name,'累计损血','OnHPChange · 仅计实际损失',prior+' + '+amount,u.bladeLoss],
          [u.name,'技能可用损血','当前值与本管上限取较小值','min('+u.bladeLoss+', '+hp+' × '+this.p(u,'Skill03',6)+')',Math.min(u.bladeLoss,hp*this.p(u,'Skill03',6))]
        ]});
      }
    }
    flushBlade(){
      const u=this.blade;
      if(u?.side!=='Front' || !u.panel || this.applyingTechniques)return;
      const p=u.modes.SkillPC01.params;
      if(u.hpFraction<=.0101){
        const old=u.panel.hp*u.hpFraction;
        u.hpFraction=p[1];u.rebirth=(u.rebirth||0)+1;
        this.statsDirty=true;
        const free=u.bladeFree>0;
        if(free)u.bladeFree--;
        this.row(u,'此身未尽 · 生命重置，增伤 '+u.rebirth+' 层',0,'revive',free?'免费追击 · 剩余 '+u.bladeFree+' 次':'免费追击次数已用尽');
        if(this.record)Object.assign(this.logs.at(-1),{changes:[[u.name,'当前生命',old,u.panel.hp*p[1]]],ops:[
          [u.name,'当前生命','LockHP 1% · SetHP，不扣行动值',u.panel.hp+' × '+p[1],u.panel.hp*p[1]],
          [u.name,'增伤','ReviveBuff · 按层数叠加',u.rebirth+' × '+p[2],u.rebirth*p[2]]
        ]});
        if(free)this.cast(u,'此身未尽追击');
      }
      if(u.bladeCharge>=(u.cfg.eid>=6?4:5) && !u.frozenTurns)this.cast(u,'天赋追击',true);
    }
    bladeConvert(u,amount,type,source){
      if(!(amount>0))return;
      const p=u.modes.SkillPC01.params,levels=this.bladeOver(u);
      const rate=p[0]+levels*p[6],limit=p[8]*u.panel.hp,loss=Math.min(amount*rate,limit);
      const consumed=this.consumeHP(u,loss/u.panel.hp,u);
      this.row(u,'此身未尽 · '+type+'转为耗血 '+Math.round(consumed),0,'state',source?.name||type);
      if(this.record)this.logs.at(-1).ops=[
        [u.name,'转化率','每超过 '+p[5]+' 生命增加 '+p[6],p[0]+' + '+levels+' × '+p[6],rate],
        [u.name,'转化上限','单次消耗上限',u.panel.hp+' × '+p[8],limit],
        [u.name,'应消耗','取较小值，另受锁血限制','min('+amount+' × '+rate+', '+limit+')',loss],
        [u.name,'实际消耗','保留至少 1% 生命','min('+loss+', '+Math.max(0,consumed+u.panel.hp*(u.hpFraction-.01))+')',consumed]
      ];
    }
    bladeAction(u,s,kind,tag){
      const p=s.params,passive=u.modes.SkillP01,pc=u.modes.SkillPC01;
      const roster=this.enemies?.filter(e=>e.hp>0);
      const consume=ratio=>this.consumeHP(u,ratio,u);
      if(kind==='skill'){
        consume(p[0]);
        u.hellUntil=u.turns+p[1];
        this.statsDirty=true;
        this.flushBlade();
        // TurnInsertAction: the empowered basic is an action within this turn.
        this.cast(u,'地狱变续招');
        return false;
      }
      if(kind==='follow'){
        const free=tag==='此身未尽追击';
        // 999046385 × 644848458 in the free branch. Its 10% cost precedes the
        // hits. The ordinary branch removes Qi and pays the cost AFTER them.
        if(free)consume(passive.params[2]);
        const label=free?'此身未尽 · 倏忽恩赐':passive.name;
        for(const split of [.33,.33,.34]){
          this.targets('all',()=>this.hit(u,kind,()=>this.damageBase([
            ['生命上限',u.panel.hp],['倏忽恩赐倍率',passive.params[1]],['此身未尽倍率',free?pc.params[3]:1],['分段',split]
          ]),label,{origin:free?'4.7 Passive1Atk02_Ability_Free · SkillPC01[3] × SkillP01[1]':'4.7 Passive1Atk02_Ability_Normal · SkillP01[1]'}),roster);
        }
        this.targets('all',()=>this.toughness(u,passive.stance[1],kind),roster);
        if(!free){u.bladeCharge=0;consume(passive.params[2]);}
        LC.energy(u,passive.sp);
        return true;
      }
      if(s.key==='Skill01'){
        LC.energy(u,s.sp);
        return this.simple(u,s,kind);
      }
      const ult=kind==='ult';
      consume(ult?p[7]:p[0]);
      if(this.statsDirty)this.panels();
      const hp=u.panel.hp,limit=hp*this.p(u,'Skill03',6),lost=Math.min(limit,u.bladeLoss);
      const rank=this.rank(u,1,0),rate=ult?p[0]:p[1],lossRate=ult?p[4]:0;
      const deal=(main,split)=>{
        const baseRate=main?rate:p[2],lostRate=main?lossRate:ult?p[5]:0,e1=main?rank:0;
        const total=hp*baseRate+lost*(lostRate+e1);
        const expression=hp+' × '+baseRate+' + min('+u.bladeLoss+', '+limit+') × ('+lostRate+' + '+e1+')';
        this.hit(u,kind,()=>this.damageBase([['生命与累计损血合计',total],['分段',split]]),s.name+(main?'':' · 相邻'),
          {origin:(main?'主目标':'相邻目标')+'，生命 × 技能倍率 + 封顶损血 ×（损血倍率 + 一魂倍率） = '+expression});
      };
      if(!ult)deal(true,.5);
      deal(true,ult?1:.5);
      if(this.enemies)this.targets('adjacent',()=>deal(false,1),roster);
      this.toughness(u,s.stance[0],kind);
      if(this.enemies)this.targets('adjacent',()=>this.toughness(u,s.stance[2],kind),roster);
      if(ult){
        // The season-specific Skill03_Phase02 writes both lost-HP counters to zero.
        u.bladeLoss=0;
      }else LC.energy(u,s.sp);
      return true;
    }
    armorCharge(u,token=this.bladeActionToken){
      const armor=this.list(u,'040602'),longevous=this.set(u,113);
      if(!armor.length&&!longevous)return;
      if(token && u.lastArmorAction===token)return;
      if(token)u.lastArmorAction=token;
      const ops=[];
      if(armor.length){
        const step=sum(armor,g=>g.params[2]);
        u.armorStacks=(u.armorStacks||0)+1;
        ops.push([u.name,'前后台强度增幅','同一行动最多叠一层，逐件相加',u.armorStacks+' × ('+armor.map(g=>g.params[2]).join(' + ')+')',u.armorStacks*step]);
      }
      if(longevous){
        const [crit,life,cap]=this.db.sets[113].rules[1].params,now=u.lc.finished||0;
        u.longevousLayers=Math.min(cap,1+(now<(u.longevousEnd||0)?u.longevousLayers:0));
        u.longevousEnd=now+life;
        ops.push([u.name,'暴击率','宝命长存的莳者 · '+life+' 回合',u.longevousLayers+' × '+crit,u.longevousLayers*crit]);
      }
      this.statsDirty=true;
      if(this.record){
        this.row(u,[armor.length?'幻造巨铠 '+u.armorStacks+' 层':'',longevous?'宝命 '+u.longevousLayers+' 层':''].filter(Boolean).join(' · '),0,'state','受击 / 消耗生命');
        this.logs.at(-1).ops=ops;
      }
    }
    relicParty(key,life,source,label){
      for(const v of this.u)v[key]=(v.lc.finished||0)+life;
      this.statsDirty=true;
      if(this.record)this.row(source,label+' · 全队生效 '+life+' 回合',0,'state','同名效果刷新');
    }
    gearProtection(source,u){
      if(!source)return;
      const chips=this.list(source,'0506');
      if(!chips.length)return;
      const buffs=u.painChips??=new Map();
      for(const [i,g] of chips.entries()){
        const rate=g.params[3],life=g.params[4];
        buffs.set(source.id+'/'+i,{rate,end:(u.lc.finished||0)+life});
        this.statsDirty=true;
        if(this.record){
          this.row(source,g.name+' · '+u.name+' 减伤 '+Math.round(rate*100)+'%',0,'state','治疗或护盾 · 持续 '+life+' 回合');
          this.logs.at(-1).ops=[[u.name,'减伤','同一来源刷新持续时间',String(rate),rate]];
        }
      }
    }
    gearHeat(u){
      for(const v of this.heatSources){
        const g=this.list(v,'0508')[0],hp=v.panel.hp,boost=Math.max(0,1+(v.stat.HealRatioBase||0))*Math.max(0,1+v.panel.healAmp);
        const amount=hp*g.params[2]*boost,old=u.hpFraction*u.panel.hp;
        this.heal(v,u,amount);
        if(this.record){
          this.row(v,g.name+' · '+u.name+' 行动',0,'heal','技能开始');
          Object.assign(this.logs.at(-1),{changes:[[u.name,'当前生命',old,u.hpFraction*u.panel.hp]],ops:[
            [u.name,'治疗量','装备者生命上限 × 装备倍率 × 治疗修正',hp+' × '+g.params[2]+' × '+boost,amount]
          ]});
        }
      }
    }
    consumeHP(u,fraction,actor){
      const current=u.hpFraction??1, hp=u.panel.hp;
      const floor=u===this.blade&&u.side==='Front' ? .01 : 1/Math.max(1,hp);
      const loss=Math.max(0,Math.min(fraction,current-floor));
      u.hpFraction=current-loss;
      if(loss>0){
        LC.lostHP(this,u,actor);this.statsDirty=true;
        this.armorCharge(u);
        this.bladeInjured(u,loss*hp);
        if(this.fuxuan?.cfg.eid>=6&&u.side==='Front')this.fuxuan.teamLoss+=loss*hp;
        if(this.ica)this.hyacineLoss(u);
        if(this.iceBlade && (this.iceBlade.side==="Front" || u.side==="Front"))
          this.iceBlade.moonlight=Math.min(this.p(this.iceBlade,"SkillP01",3),this.iceBlade.moonlight+1);
      }
      this.recoverLight(u);
      return loss*hp;
    }
    heal(source,u,amount){
      this.gearProtection?.(source,u);
      if(u===this.blade && u.side==='Front'){
        this.bladeConvert(u,amount,'治疗',source);
        return;
      }
      if(source && source!==u && amount>0 && this.set(source,125) && source.rainTurn!==this.turnSerial){
        source.rainTurn=this.turnSerial;
        const p=this.db.sets[125].rules[1].params;
        source.rainEnd=(source.lc.finished||0)+p[2];
        this.relicParty('rainPartyEnd',p[2],source,'甘霖');
      }
      if(this.ica && source!==this.hyacine && this.levels[200602]){
        this.ica.total+=amount*this.summonPower()*this.p(this.hyacine,'SkillPC03',0);
      }
      u.hpFraction=Math.min(1,(u.hpFraction??1)+amount/Math.max(1,u.panel.hp));
      LC.healed(source,u);this.statsDirty=true;
      this.flowerRefresh(source,u);
    }
    flowerRefresh(source,target){
      if(target===this.aeon && source!==target && !target.healVow){this.addVow(target.r.trial.talents.Point07.params[0]);target.healVow=true;}
      const flower=this.dahlia;
      if(flower?.side!=="Front" || target!==flower || source===flower || this.flowerTurn===this.turnSerial)return;
      this.flowerTurn=this.turnSerial;
      for(const v of this.u)v.flowerBuffUntil=v.turns+flower.r.trial.talents.Point06.params[3];
    }
    shieldAlly(source,u,amount){
      this.gearProtection?.(source,u);
      if(this.enemies)amount*=1+(source.panel.shieldAmp||0);
      if(u===this.blade && u.side==='Front'){
        this.bladeConvert(u,amount,'护盾',source);
        return;
      }
      u.shield=Math.max(u.shield,amount);LC.shielded(source);this.flowerRefresh(source,u);this.statsDirty=true;
    }
    enterMoon(u){
      const pc=u.modes.SkillPC01.params;
      u.moon=pc[1]+(u.side==="Front"?this.rank(u,6,0):0);
      u.moonlight=0;
      for(const v of this.u)v.moonBuffUntil=v.turns+pc[3];
    }
    setStatus(owner,key,life){
      this.statusVersion=(this.statusVersion||0)+1;
      this.statsDirty=true;
      this.debuff.set(key,life);if(owner)this.statusOwners.set(key,owner.id);
      if(owner?.coneId===23047)LC.soul(this,owner);
      this.deconstruct(owner);
    }
    deconstruct(u){
      const l=u && this.lights?.get(u.id);
      if(l?.id===100307){this.deconstruction=l.params[0];this.debuff.set('解构',Infinity);}
    }
    recoverLight(u){
      const l=this.lights?.get(u.id);
      if(l?.id!==130501 || (u.hpFraction??1)>=l.params[0] || (u.lightRevives||0)>=l.params[2])return;
      u.lightRevives=(u.lightRevives||0)+1;this.heal(u,u,u.panel.hp);
      if(u.modes.Skill03||u.modes.Skill32)this.cast(u,'终结技',true);
      this.cast(u,'光环额外回合');this.row(u,'仰卧起坐 · 第 '+u.lightRevives+' 次');
    }
    find(aid) {
      return this.u.find(u=>u.aid===aid && u.empowered);
    }
    supportTarget(u){
      return this.u.find(v=>v.id===u.cfg.supportTarget && v.side==="Front") ||
        this.chosen.get(u.id) || (this.dream && this.dancers.includes(u)?this.dancers.find(v=>v!==u && v.side==="Front"):null) ||
        this.u.find(v=>v!==u && v.side==="Front") || this.u.find(v=>v.side==="Front");
    }
    implant(element, turns) {
      this.statsDirty=true;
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
    p(u, key, i) {
      return u?.modes[key]?.params[i] ?? 0;
    }
    requiredParam(u, key, i) {
      const value = u.modes[key]?.params[i];
      if (!Number.isFinite(value)) throw Error(u.name+" · "+u.cfg.star+" 星 · "+(u.side==="Front"?"前台":"后台")+"缺少入画奇航 "+key+" 参数 "+(i+1));
      return value;
    }
    chance(source, prob, status) {
      const resist=this.target?.m.immunities;
      if(status && resist){
        const control=['STAT_CTRL_Frozen','STAT_Confine','STAT_Entangle'].includes(status);
        if(control && this.target && E.property(this.target,'ControlResistanceBase')>=1)return false;
        prob*=1-(resist[status]??(control?resist.STAT_CTRL:0)??0);
      }
      if (this.o.hitMode === "success") return prob > 0;
      this.rng = (Math.imul(1664525, this.rng) + 1013904223) >>> 0;
      const res=cap(this.o.effectRes+(this.target?E.property(this.target,'StatusResistanceBase'):0),0,1);
      return this.rng / 4294967296 < cap(prob * (1 + (source?.panel.ehr || 0)) * (1 - res), 0, 1);
    }
    panels() {
      this.statsDirty=false;
      const team = { ...this.db.scenario.levels[this.o.teamLevel].stats };
      add(team,this.layoutStats);
      add(team,this.gardenTeam);
      if(this.navigator){
        const h=this.navigator;
        if(h.turns<(h.flagUntil||0))add(team,{AllDamageTypeAddedRatio:this.p(h,"Skill02",0)});
        if(h.protocol)add(team,{CriticalDamageBase:this.p(h,"SkillPC01",0)});
      }
      if(this.cyrene)add(team,{AllDamageTypeAddedRatio:this.p(this.cyrene,"SkillP01",1)});
      if(this.summer)add(team,{ElationDamageAddedRatioBase:this.p(this.summer,"SkillPC02",4)});
      if(this.yao && this.yao.turns<(this.yao.penUntil||0))add(team,{AllDamageTypePenetrate:this.p(this.yao,"Skill03",1)});
      if(this.aeon?.vowCdUntil>this.aeon?.turns)add(team,{CriticalDamageBase:this.p(this.aeon,"SkillP01",8)});
      if(this.aeon && this.aeon.turns<(this.aeon.formUntil||0) && this.summer)add(team,{SpeedAddedRatio:this.p(this.summer,"SkillAha",1)});
      if(this.robin){
        const u=this.robin;
        add(team,{CriticalDamageBase:this.p(u,"SkillP01",0)});
        if(u.turns<u.ariaUntil)add(team,{AllDamageTypeAddedRatio:this.p(u,"Skill02",0)});
        if(this.concerto)add(team,{SpeedAddedRatio:this.rank(u,2,0),StatusResistanceBase:this.rank(u,4,0),AllDamageTypePenetrate:this.rank(u,1,0)});
      }
      if(this.garden[501] && this.hyacine)add(team,{ExtraAllDamageTypeAddedRatio1:Math.min(this.garden[501][2],this.hyacine.attacks)*this.garden[501][1]});
      if(this.cloud)add(team,{ExtraAllDamageTypeAddedRatio1:this.cloudTurns*this.cloud[5]});
      if(this.night && this.dream && (this.night.lc.finished||0)<(this.night.danceAuraEnd||0)){
        const scale=this.dancers.includes(this.dahlia)?1+this.dream[10]:1;
        add(team,{ExtraHPAddedRatio1:this.dream[5]*scale,ExtraHealAddedRatio:this.dream[6]*scale});
      }
      if(this.band){
        const p=this.band, scale=p[14], serv=this.u.find(v=>v.aid===1103);
        if(this.u.some(v=>v.aid===1309))add(team,{ExtraAllDamageTypeAddedRatio1:(p[5]+this.teamCap*p[4])*scale});
        if(this.u.some(v=>v.aid===1317)){const n=(p[6]+p[7]*this.gearCount)*scale;add(team,{ExtraFrontPowerAddedRatio1:n,ExtraBackPowerAddedRatio1:n});}
        if(serv)add(team,{ExtraLuckChance:p[7+Math.min(3,serv.cfg.star)]*scale});
      }
      I.teamStats(this,team);
      if(this.embers?.side==="Back") add(team,{ExtraAllDamageTypeAddedRatio3:this.embers.history*this.levels[300202].params[4]});
      add(team,this.staticPassives.team);
      if(this.boothill) add(team,{BreakDamageAddedRatioBase:this.boothill.history*this.p(this.boothill,"SkillP01",6)});
      if(this.ranger) add(team,{CriticalDamageBase:this.p(this.ranger,"SkillPC01",4)});
      if(this.forge?.side==="Back") add(team,{AllDamageTypeAddedRatio:this.p(this.forge,"SkillP01",2)});
      if(this.tribbie && this.tribbie.turns<(this.tribbie.oracleUntil||0))
        add(team,{AllDamageTypePenetrate:this.p(this.tribbie,"Skill02",0),ExtraLuckDamage:this.p(this.tribbie,"Skill02",2)+Support.height(this)*this.p(this.tribbie,"Skill02",3)});
      if (this.gui) add(team, { AttackAddedRatio: this.p(this.gui, "SkillPC01", 4) });
      if (this.nat?.side === "Back") add(team, { AttackAddedRatio: this.p(this.nat, "SkillP01", 7) });
      if (this.luo)
        add(team, { AllDamageTypeAddedRatio: this.p(this.luo, "SkillP01", this.luo.side === "Back" ? 4 : 2) });
      if (this.hyacine) {
        if(this.levels[200602])add(team,{ExtraAllDamageTypeAddedRatio1:this.summonPower()*this.p(this.hyacine,"SkillPC03",1)});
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
          AllDamageTypeAddedRatio: this.p(this.fuxuan, "SkillPC01", 4)+Support.height(this)*this.p(this.fuxuan,'SkillPC01',5),
        });
      if (this.preservation) add(team, { ExtraLuckChance: this.p(this.preservation, "SkillPC01", 1) });
      if (this.find(1408)?.side === "Back")
        add(team, { ExtraLuckChance: this.p(this.find(1408), "SkillPC01", 0) });
      if(this.tune){
        const u=this.tune,petCount=this.petDist.size+Number(this.musicians>0 && !this.petDist.has(u.id));
        const crit=u.side==="Front"?this.p(u,"SkillP01",9)*(this.u.length+petCount):0;
        add(team,{AllDamageTypePenetrate:this.rank(u,2,2),CriticalDamageBase:crit+(this.levels[200602]?petCount*this.p(u,"SkillPC02",0):0)});
      }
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
      const emblemScale = this.dream && this.dancers.includes(this.dahlia) ? 1 + this.dream[10] : 1;
      for (const u of this.u) {
        const st = add({}, u.effective);
        for(const effect of u.mazeBuffs||[])if((u.lc.finished||0)<effect.end)add(st,{[effect.stat]:effect.value});
        if (u.emblem) add(st, {
          ExtraFrontPowerAddedRatio1: this.dream[13] * emblemScale,
          ExtraBackPowerAddedRatio1: this.dream[13] * emblemScale,
        });
        if(u===this.navigator && this.levels[100502]){
          const stars=sum(this.u.filter(v=>v.traits.has(100502)),v=>v.cfg.star);
          add(st,{ExtraFrontPowerAddedRatio1:stars*this.p(u,"SkillPC02",0)});
        }
        if(this.cyrene){
          const c=this.cyrene;
          if(u===c && c.petHere)add(st,{HPAddedRatio:c.pet.SkillP01.params[0],CriticalChanceBase:this.p(c,"Skill03",2)});
          if(u.turns<(u.poemUntil||0))add(st,{AllDamageTypeAddedRatio:c.pet.Skill02.params[1]});
          if(c.poems.has(u.id) && (u===this.hys || u.aid===1406))add(st,{AllDamageTypeAddedRatio:c.pet[u===this.hys?"SkillCY10":"SkillCY08"].params[0]});
        }
        if(this.iceBlade && u.turns<(u.moonBuffUntil||0))add(st,{AllDamageTypeAddedRatio:this.p(this.iceBlade,"SkillPC01",2)});
        if(u===this.summer){
          add(st,{ElationDamageAddedRatioBase:this.p(u,"SkillPC02",0),CriticalDamageBase:u.r.trial.talents.Point08.params[0]});
          if(u.turns<(u.waveUntil||0))add(st,{SpeedAddedRatio:this.p(u,"Skill03",3)});
        }
        if(u===this.emanator)add(st,{ElationDamageAddedRatioBase:this.p(this.aeon,"Skill02",0)+this.p(this.aeon,"SkillPC02",0),
          CriticalDamageBase:this.p(this.aeon,"SkillPC02",1)});
        if(this.summer && u.turns<(u.summerCdUntil||0))add(st,{CriticalDamageBase:this.summer.r.trial.talents.Point08.params[1]});
        if(u.turns<(u.mcJoyUntil||0))add(st,{CriticalDamageBase:u.mcJoyCd});
        if(u===this.aeon && u.turns<(u.formUntil||0))add(st,{CriticalChanceBase:this.p(u,"SkillAha",2)});
        if(u===this.tune)add(st,{CriticalChanceBase:u.side==="Front"?u.r.trial.talents.Point08.params[0]:this.p(u,"SkillP01",9),
          AllDamageTypeAddedRatio:this.fever?this.tunePetParams()[0]+this.atmosphere*this.tunePetParams()[1]:0});
        if(u===this.iceBlade){
          add(st,{CriticalChanceBase:this.p(u,"SkillP01",6),CriticalDamageBase:u.moonlight*(this.p(u,"SkillP01",2)+this.rank(u,4,0))+
            (u.turns<(u.moonCritUntil||0)?this.rank(u,1,0):0),
            StatusResistanceBase:u.side==="Front"?u.r.trial.talents.Point06.params[0]:0,
            AllDamageTypeAddedRatio:u.side==="Back"?this.rank(u,2,0):0});
        }
        if(u===this.warder && this.drinker?.cfg.dragonTrait===201002)add(st,{ExtraSpeedAddedRatio1:this.p(this.drinker,"SkillPC01",4)});
        if(u===this.dragonPartner && this.warder)add(st,{AllDamageTypePenetrate:this.rank(this.warder,1,1),ExtraAllDamageReduce:this.rank(this.warder,4,0)});
        if(this.garden[505] && u.aid===1404)add(st,{ExtraLuckDamage:this.garden[505][1]});
        if(this.garden[508] && u.aid===1402)add(st,{ExtraSpeedAddedRatio1:this.garden[508][1]});
        if(this.garden[510] && u.aid===1405)add(st,{ExtraSkillDamageAddedRatio1:this.garden[510][1]});
        if(this.levels[100802])add(st,{ExtraAllDamageTypeAddedRatio1:this.scriptTeam+(this.scriptOwners[u.id]||0)});
        if(this.sparkle)Support.stats(this,u,add,st);
        if(this.concerto&&u===this.robin)st.ControlResistanceBase=1;
        if((u.lc.finished||0)<(u.sparkleCdEnd||0))add(st,{CriticalDamageBase:u.sparkleCd});
        if((u.lc.finished||0)<(u.sundayDmgEnd||0))add(st,{AllDamageTypeAddedRatio:u.sundayDmg});
        if(this.blessed && this.blessed.caster.turns<this.blessed.until){
          add(st,{CriticalDamageBase:this.blessed.cd});if(u===this.blessed.target)add(st,{SpeedAddedRatio:this.blessed.speed});
        }
        if(this.band && this.u.some(v=>v.aid===1501))add(st,{ExtraSpeedAddedRatio1:this.band[0]*(u.cfg.star===1?1:this.band[u.cfg.star-1])*this.band[14]});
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
        if(u===this.tribbie && u.turns<(u.tribbieEnd||0))add(st,{AllDamageTypeAddedRatio:(u.side==="Back"?this.p(u,"SkillP01",2):u.r.trial.talents.Point06.params[0])*u.tribbieStacks});
        if(this.welt?.side==="Back" && u.turns<(u.weltUntil||0))
          add(st,{AllDamageTypeAddedRatio:(u.weltStacks||0)*this.p(this.welt,"SkillP01",3)});
        if(u===this.blade && u.side==='Front'){
          const hell=u.turns<u.hellUntil;
          add(st,{AllDamageTypeAddedRatio:(hell?this.p(u,'Skill02',3):0)+(u.rebirth||0)*this.p(u,'SkillPC01',2),
            CriticalChanceBase:hell?this.rank(u,2,0):0,HPAddedRatio:(u.bladeGrowth||0)*this.rank(u,4,0)});
        }
        if(this.blade?.side==="Back") {
          const blade=this.blade;
          if(u===blade)add(st,{AllDamageTypeAddedRatio:this.p(blade,"SkillP01",0)});
          if(u===blade || u===this.u.find(v=>v.side==="Front"))add(st,{AllDamageTypeAddedRatio:(blade.rebirth||0)*this.p(blade,"SkillPC01",2)});
        }
        if(u===this.embers && u.transformed) add(st,{AttackAddedRatio:this.p(u,"SkillP02",3),HPAddedRatio:this.p(u,"SkillP02",4)});
        if(u===this.feixiao && u.turns<(u.buffUntil||0)) add(st,{AllDamageTypeAddedRatio:this.p(u,"SkillP01",4)});
        if(u===this.tempered) add(st,{AllDamageTypeAddedRatio:this.p(this.forge,"SkillPC01",0)+this.gearCount*this.p(this.forge,"SkillPC01",1)});
        if(this.forge?.side==="Back" && u===this.forge) add(st,{CriticalChanceBase:this.p(u,"Skill03",1),CriticalDamageBase:this.p(u,"Skill03",2),AllDamageTypeAddedRatio:this.p(u,"SkillP01",4)});
        if(this.yunli?.side==="Back" && u===this.yunli) add(st,{AttackAddedRatio:this.p(u,"SkillP01",4),
          CriticalChanceBase:this.rank(u,6,0),AllDamageTypePenetrate:this.rank(u,6,1)});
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
        if(this.fuxuan){
          if(u.side==='Front')add(st,{AllDamageReduce:this.p(this.fuxuan,'SkillPC01',0)});
          if((u.lc.finished||0)<(u.fuxuanBuffEnd||0))add(st,{AllDamageTypeAddedRatio:this.p(this.fuxuan,'SkillPC02',4)});
        }
        if(this.ica && u.side==='Front'){
          const h=this.hyacine;
          add(st,{HPAddedRatio:this.rank(h,1,0),AllDamageTypePenetrate:h.petHere?this.rank(h,6,1):0});
          if((u.lc.finished||0)<(u.rainSpeedUntil||0))add(st,{SpeedAddedRatio:this.rank(h,2,0)});
        }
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
          const speed = sheet(u.r,u.effective,u.base).speed;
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
        if((u.lc.finished||0)<(u.longevousEnd||0))add(st,{CriticalChanceBase:u.longevousLayers*this.db.sets[113].rules[1].params[0]});
        if((u.lc.finished||0)<(u.emblemEnd||0))add(st,{AllDamageTypeAddedRatio:u.emblemBonus});
        const finished=u.lc.finished||0;
        if(this.set(u,106,2))add(st,{AllDamageReduce:this.db.sets[106].rules[0].params[0]});
        if(finished<(u.messengerEnd||0))add(st,{SpeedAddedRatio:this.db.sets[114].rules[1].params[0]});
        if(finished<(u.dukeEnd||0))add(st,{AttackAddedRatio:u.dukeStacks*this.db.sets[115].rules[1].params[0]});
        if(finished<(u.rainEnd||0))add(st,{SpeedAddedRatio:this.db.sets[125].rules[1].params[0]});
        if(finished<(u.rainPartyEnd||0))add(st,{CriticalDamageBase:this.db.sets[125].rules[1].params[1]});
        if(finished<(u.forgeSetEnd||0))add(st,{AllDamageTypeAddedRatio:this.db.sets[132].rules[1].params[2]});
        for(const v of u.painChips?.values()||[])if((u.lc.finished||0)<v.end)add(st,{ExtraAllDamageReduce:v.rate});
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
        if(u.affixSpeedDelta)add(st,{ExtraSpeedAddedRatio1:u.affixSpeedDelta});
        if(this.enemies && u.mods)for(const mod of u.mods.values())add(st,mod.props,mod.layers);
        const q = sheet(u.r, st, u.base);

        if (u === this.fly) q.speed += this.p(u, "Skill03", 2);
        if(this.native.size)q.speed+=F.speedBonus(this,u,st);
        q.speed =
          q.speed * (1 + (st.ExtraSpeedAddedRatio1 || 0)) * (1 + (st.ExtraSpeedAddedRatio2 || 0)) * u.backSpeed;
        u.convertSpeed=u.turns<(u.nativeHanyaEnd||0) || u.turns<(u.hanyaUntil||0) ? u.hanyaSpeed : 0;
        q.speed+=u.convertSpeed;
        if(this.set(u,320)){
          const p=this.db.sets[320].rules[0].params;
          add(st,{HealRatioBase:q.speed>=p[2]?p[4]:q.speed>=p[1]?p[3]:0});
        }
        if(u===this.hyacine&&this.ica&&u.cfg.eid>=4){
          const [step,rate,threshold]=u.ranks.find(e=>e.n===4).params;
          q.cd+=Math.max(0,Math.floor((q.speed-u.convertSpeed-threshold)/step))*rate;
        }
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
        q.hp *= (1 + (st.ExtraHPAddedRatio2 || 0)) * (1 + (st.ExtraHPAddedRatio1 || 0))*(1-(this.strategies.get(250801)?.[1]||0));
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
        if(u!==this.blade && st.AllDamageReduce)
          q.reduction=1-(1-q.reduction)*(1-st.AllDamageReduce);
        if(u===this.blade && u.side==="Front"){
          // AllDamageReduce_Convert: (1 - (1-A)(1-E)(1-C)) × 100 × SkillPC02[0].
          const converted=1-(1-(st.AllDamageReduce||0))*(1-q.reduction)*(1-(st.ExtraAllDamageReduceConvert||0));
          q.convertedReduce=converted;
          q.bladeBonus=converted>0&&converted<1?converted*100*this.p(u,'SkillPC02',0):0;
          if(converted>=1)u.notes.add('剑葬此身的合并减伤达到 100% 或以上。脚本要求在 0 与 1 之间才转增伤，运行时属性是否先钳制尚未核验。');
          add(st,{AllDamageTypeAddedRatio:q.bladeBonus});
          q.reduction=0;
        }
        q.healAmp = st.ExtraHealAddedRatio || 0;
        q.shieldAmp = st.ExtraShieldAddedRatio || 0;
        if(u===this.fuxuan){
          const base=this.db.numeric.stars[u.id+'/'+u.cfg.star].values.ExtraShieldBase||0;
          const p=u.modes.SkillPC03.params;
          q.err+=Math.floor(base*(1+q.shieldAmp)/p[0]+1e-9)*p[1];
        }
        q.breakEff = (st.StanceBreakAddedRatio || 0) + (this.field ? this.p(this.dahlia,"Skill02",this.dahlia.side==="Back"?1:2) : 0);
        q.elation = st.ElationDamageAddedRatioBase || 0;
        if (this.set(u, 318) && (this.petDist.has(u.id)||u.petHere)) q.cd += this.db.sets[318].rules[0].params[1];
        q.bonus = st.AllDamageTypeAddedRatio || 0;
        q.elemental = st[u.r.element + "AddedRatio"] || 0;
        q.energy = u.energy;
        q.shield = u.shield;
        u.stat = st;
        u.panel = q;
        u.shared = 0;
        u.sharedSpeed=0;
      }
      if(this.fuxuan){
        // HPConvert is a flat addition. The source reads MaxHP − HPConvert,
        // so derive it once from this panel pass before applying it to all.
        const f=this.fuxuan,p=f.modes.SkillPC01.params;
        const grant=f.panel.hp*(p[2]+Support.height(this)*p[3]);
        for(const v of this.u){v.panel.hp+=grant;v.stat.HPConvert=grant;}
      }
      const exchange=this.strategies.get(250901);
      const frontLead=this.u.find(u=>u.side==="Front"),backLead=this.u.find(u=>u.side==="Back");
      if(exchange && frontLead && backLead && !this.exchangeBonus)
        this.exchangeBonus={front:backLead.panel.back*exchange[1],back:frontLead.panel.front*exchange[2]};
      if (this.march && this.chosen.has(this.march.id))
        this.chosen.get(this.march.id).panel.front+=this.march.panel.back*this.p(this.march,"Skill02",2);
      if (this.dream) {
        const [x, y] = this.dancers;
        const take = this.dream[1],
          speed = this.dream[2];
        const sx = x.panel.speed-x.convertSpeed,
          sy = y.panel.speed-y.convertSpeed,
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
          // Buff_6 grants SpeedConvert. RefreshPowerShare explicitly subtracts
          // that property from Speed, so this fixed speed stays on its owner.
          const fixed=a.emblem?this.dream[14]*emblemScale:0;
          a.panel.speed+=fixed;
          a.convertSpeed+=a.sharedSpeed+fixed;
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
      const robinAtk=this.robin?this.robin.panel.atk+this.robin.base.Attack*((buffs.atk||0)+(this.set(this.robin,301)&&this.robin.panel.speed>=120?.12:0)):0;
      if(this.aeon){
        const q=this.aeon.panel,p=this.aeon.r.trial.talents.Point08.params;
        q.elation+=q.speed>=p[1]?p[3]:q.speed>=p[0]?p[2]:0;
      }
      if(this.summer){
        const u=this.summer,p=u.r.trial.talents.Point06.params,excess=u.panel.speed-p[0];
        if(excess>=0)u.panel.elation+=p[1]+Math.floor(Math.min(excess,p[3]))*p[2];
      }
      if(this.yao?.joyField && !this.yao.nativeFront){
        const gain=this.yao.panel.elation*this.p(this.yao,"Skill02",0);
        for(const v of this.u)v.panel.elation+=gain;
      }
      const flowerBE=this.dahlia?.side==="Front"?this.dahlia.panel.be+(buffs.be||0)+
        (this.set(this.dahlia,307) && this.dahlia.panel.speed>=145?.2:0)+this.rank(this.dahlia,6,0):0;
      const tuneAtk=this.tune?this.tune.panel.atk+this.tune.base.Attack*((buffs.atk||0)+(this.set(this.tune,301)&&this.tune.panel.speed>=120?.12:0)):0;
      const concertoAtk=this.concerto?robinAtk*this.p(this.robin,"Skill03",0)+this.p(this.robin,"Skill03",2):0;
      for (const u of this.u) {
        const q = u.panel,
          s = u.stat;
        q.atk += u.base.Attack * ((buffs.atk || 0) + (this.set(u, 301) && q.speed >= 120 ? 0.12 : 0));
        if(this.tune){
          const v=this.tune, offset=v.side==="Back"?1:0, a=v.modes[v.side==="Back"?"SkillPC01":"SkillPC03"].params;
          const scale=this.tuneShare(u);
          if(q.atk>tuneAtk)q.atk+=Math.min(v.panel.hp,a[offset+5])*(a[offset]+this.atmosphere*a[offset+1])*scale;
          else q.cd+=(a[offset+2]+this.atmosphere*a[offset+3])*scale;
        }
        if(u===this.dragonPartner)q.atk+=this.warder.panel.atk*this.p(this.warder,"Skill02",4);
        q.atk+=concertoAtk;
        q.cd += buffs.cd || 0;
        q.be += buffs.be || 0;
        if(this.set(u,325)){
          const a=this.db.sets[325].rules[0].params;
          u.maxElation=Math.max(u.maxElation||0,q.elation);
          q.cd+=u.maxElation>=a[2]?a[4]:u.maxElation>=a[1]?a[3]:0;
        }
        if(this.cyrene){
          const c=this.cyrene,a=c.r.trial.talents.Point08.params;
          if(c.panel.speed>=a[0]){s.AllDamageTypeAddedRatio=(s.AllDamageTypeAddedRatio||0)+a[3];q.bonus+=a[3];}
        }
        if (this.set(u, 307) && q.speed >= 145) q.be += 0.2;
        if (this.set(u, 305) && q.cd >= 1.2 && !u.firstHit) q.crit += 0.6;
        if (this.set(u, 319) && q.hp >= 5000) q.cd += 0.28;
        if (this.set(u, 315) && this.u.reduce((n, v) => n + v.follow, 0) >= 5) q.cd += 0.25;
        if (this.dahlia?.side === "Back")
          q.be += this.p(this.dahlia, "SkillP01", 8) + (this.dahlia.cfg.eid >= 6 ? 1.5 : 0);
        if(this.dahlia?.side==="Front"){
          if(this.dahlia.cfg.eid>=6)q.be+=this.rank(this.dahlia,6,0);
          if(u!==this.dahlia && u.turns<(u.flowerBuffUntil??1))q.be+=flowerBE*this.dahlia.r.trial.talents.Point06.params[0]+this.dahlia.r.trial.talents.Point06.params[2];
        }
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
        q.energy = u===this.cyrene?u.memories:u===this.aeon?u.vow:u===this.ach?this.charge:u.energy;
        q.shield = u.shield;
      }
      if(this.native.size)F.panels(this);
      if(this.tribbie?.side==="Front"&&this.tribbie.turns<(this.tribbie.fieldUntil||0)){
        const v=this.tribbie;
        v.panel.hp+=v.r.trial.talents.Point07.params[0]*sum(this.u,x=>x.side==="Front"?x.panel.hp:0);
      }
    }
    canAct(u) {
      if(u.inactive)return false;
      if(u===this.robin && this.concerto || u===this.tune && this.fever) return false;
      return u.side==="Back" ? !!backSkill(u.aid) : !this.embers?.transformed || u===this.embers;
    }
    actionSpeed(u) {
      return Math.max(.01,u.panel.speed*(u===this.embers && u.transformed?this.p(u,"Skill03",2):1));
    }
    advancePet(u,rate,source){
      if(!(rate>0))return;
      const after=Math.max(0,(this.petDist.get(u.id)??10000)-10000*rate);
      this.petDist.set(u.id,after);this.turnOrder.distance("pet/"+u.id,after,source);
    }
    advance(u,rate,source,actor=null) {
      if(!this.canAct(u) || (actor && actor!==u && actor.turns<(actor.guestUntil||0))) return;
      const speed=this.actionSpeed(u), before=u.dist;
      u.dist=Math.max(0,before-10000*rate);
      if(rate>0)this.turnOrder.distance(u,u.dist,source);
      const saved=(before-u.dist)/speed;
      if(rate>0 && this.affixes?.has(4008)){
        const delta=10000*this.affixes.get(4008)[0];
        if(this.enemies){
          const enemy=I.sample(this,this.enemies.filter(e=>e.hp>0 && E.eliteOrBoss(e.m)))[0];
          if(enemy && delta>0)E.setDistance(this,enemy,Math.max(0,E.readState(this,enemy,'foeDist')-delta),'敌方联动拉条');
        }else if(this.o.enemyType==='boss' && delta>0)E.setDistance(this,null,Math.max(0,this.foeDist-delta),'敌方联动拉条');
      }
      u.savedAV+=saved;
      const l=actor && this.lights?.get(actor.id);
      if(rate>0 && l?.id===100413){u.advanceAmp=l.params[0];this.statsDirty=true;}
      this.row(u,source+" · 行动提前",0,"advance",actor?.name||source);
      if(this.record)this.logs.at(-1).advance={rate,speed,before,after:u.dist,saved,from:this.elapsed()+before/speed,to:this.elapsed()+u.dist/speed,zeroOrder:rate>0?this.turnOrder.zero.get(u)?.sequence:undefined};
    }
    elapsed(){return this.t+(this.penalty||0);}
    enemySlow(){return LC.slow(this)+(this.debuff.has("失重")?this.p(this.welt,"SkillP01",2):0)+
      (this.debuff.has("禁锢")?this.imprisonSlow||0:0)+(this.debuff.has("虚数减速")?this.p(this.welt,"Skill02",2):0);}
    onEnemyHPLoss(u,lost=0){
      if(this.fuxuan?.cfg.eid>=6&&u.side==='Front')this.fuxuan.teamLoss+=lost;
      if(this.enemyDamageAction)this.bladeActionToken=this.enemyDamageAction;
      LC.lostHP(this,u,null);if(this.ica)this.hyacineLoss(u);this.statsDirty=true;
    }
    snapshot() {
      this.panels();
      if(!this.record)return;
      const z = { t: this.elapsed(), effectiveAV:this.t, total: this.teamDmg, trait: this.sideDmg, strategy:this.strategyDmg, sp:this.sp, units: {} };
      if(this.enemies){
        Object.assign(z,this.settlement);
        z.teamShield=this.teamShield?.hp||0;
        z.mainDamage=this.enemies[0]?.damageTaken||0;
        z.otherDamage=Math.max(0,z.total-z.mainDamage);
        z.koCount=this.koCount||0;z.tauntCount=this.tauntCount||0;z.counterCharge=this.counterCharge;
        z.enemies=this.enemies.map(e=>({id:e.id,slot:e.slot,name:e.name,hp:e.hp,maxHP:e.maxHP,baseHP:e.baseHP,speed:e.speed,remainingHP:E.remainingHP(e),phase:e.phase,difficulty:e.difficulty,shield:E.readState(this,e,'shield'),dist:E.readState(this,e,'foeDist'),turns:e.count,foeTurns:e.turnStarts,damageTaken:e.damageTaken||0}));
        for(const [i,e] of this.enemies.entries())Object.assign(z.enemies[i],{
          ko:e.ko||0,liveSpeed:E.clock(this,e),locked:this.t<this.foeLockedUntil,atk:e.atk*(1+E.property(e,'AttackAddedRatio')),def:e.def*(1+E.property(e,'DefenceAddedRatio')),
          stancesLeft:e.stancesLeft,damageFactor:E.mitigation(e,E.readState(this,e,'broken')).reduce((a,v)=>a*v[1],1-e.reduce)});
      }
      if(this.cloud)z.cloudTurns=this.cloudTurns;
      for (const u of this.u)
        z.units[u.id] = {
          ...u.panel, currentHP:(u.hpFraction??1)*u.panel.hp, actionSpeed:this.canAct(u)?this.actionSpeed(u):0,
          distance:u.dist, waitAV:this.canAct(u)?u.dist/this.actionSpeed(u):null,
          turns:u.turns, savedAV:u.savedAV,
          chargeRate: u.energyLocked || u.side==="Front" && specialResources.has(u.aid)?0:sum(this.list(u, "0308"), (g) => g.params[3]),
          energyCap: u===this.cyrene?this.p(u,"SkillP01",2):u===this.aeon?this.p(u,"SkillP01",10):u.maxSP,
          hitsTaken: u.hitsTaken,
          hitEnergy: u.hitEnergy,
          history: u===this.hys?this.growth:u.aid===1505?u.history+Math.min(u.finishedUlts||0,this.p(u,"SkillPC02",1)):u.history,
          shared: u.shared,
          sharedSpeed:u.sharedSpeed,
          damage: u.damage,
        };
      const prior=this.line.at(-1);
      if(prior)for(const u of this.u){
        const before=prior.units[u.id].actionSpeed,after=z.units[u.id].actionSpeed;
        if(before>0 && after>0 && Math.abs(before-after)>1e-8){
          const d=u.dist;this.row(u,"行走速度变化",0,"speed","本次事件结算后");
          this.logs.at(-1).speedChange={before,after,distance:d,from:this.elapsed()+d/before,to:this.elapsed()+d/after,saved:d/before-d/after};
        }
      }
      if (this.line.at(-1)?.t === z.t) this.line[this.line.length - 1] = z;
      else this.line.push(z);
    }
    row(u, label, amount = 0, kind = "", trigger = "", neutralActor = "深红荆棘", sourceId=0, noRecord=false, nonlethal=false) {
      const change=this.target && amount>0 ? E.taken(this,u,amount,kind,nonlethal):null;
      const credited=change?.effective??amount;
      if(amount>0){
        // Every outgoing packet goes through the same HP/shield cap before crediting its owner or a recording skill.
        this.teamDmg+=credited;
        if(u)u.damage+=credited;
        else if(kind==='strategy')this.strategyDmg+=credited;
        else this.sideDmg+=credited;
        if(change){
          this.settlement.formulaDamage+=amount;
          this.settlement.hpLoss+=change.hpLoss;
          this.settlement.absorbed+=change.absorbed;
          this.settlement.excess+=change.excess;
          if(u?.traits.has(100102))this.shipStored=(this.shipStored||0)+credited;
        }
        if(kind!=='true' && credited>0){
          if(change&&this.levels[200102]){
            const ratio=this.levels[200102].params[1],prior=this.target.ko||0;
            this.addKO(this.target,credited*ratio);
            if(this.record&&this.target.ko>prior)(change.ops??=[]).push([this.target.name,'KO 值','本阶段非真实有效伤害',prior+' + '+credited+' × '+ratio,this.target.ko]);
          }
          this.pamStore+=credited;
          if(kind!=='strategy')this.nonTrueDmg+=credited;
          if(this.tribbie&&u&&u===this.coneActor&&kind!=="additional"&&kind!=="dot")this.tribbieRecorded+=credited;
          if(this.native.has(1406))F.record(this,credited);
          if(u && this.cyrene && this.levels[200602] && !noRecord)this.cyrene.recorded=(this.cyrene.recorded||0)+credited;
          if(u && this.tune?.cfg.eid>=1 && this.musicians)this.tuneStore+=credited*this.rank(this.tune,1,2);
        }
      }
      if(!this.record)return credited;
      if (this.logs.length >= 150000) throw Error("本次超过十五万条事件，请缩短行动值窗口。");
      if(change?.phaseEnd)(this.phaseEvents??=[]).push({av:this.elapsed(),logIndex:this.logs.length,slot:this.target.slot,id:this.target.id,target:this.target.name,
        phase:change.phase,action:this.actionName||trigger,actor:u?.name||neutralActor,label});
      this.logs.push({
        av: this.elapsed(), ...change,
        id: u?.id || sourceId,
        actor: u?.name || neutralActor,
        label,
        amount,
        kind,
        trigger,
        power: u ? u.panel[u.side === "Front" ? "front" : "back"] : 0,
      });
      return credited;
    }
    gearVulnerability() {
      const fragile=Math.max(this.firewall,this.debuff.has("脆弱")?this.fragile||0:0,this.lightFragile||0,
        this.debuff.has('打人就打脸')?this.strategies.get(251401)[1]:0);
      const extra=(fragile||this.superFirewall)?sum(this.u,u=>this.lights.get(u.id)?.id===100205?u.r.cost*this.lights.get(u.id).params[1]:0):0;
      return (this.levels[100902]?.params[1]||0)+this.superFirewall+fragile+extra;
    }
    frostDefenseDown() {
      return sum(this.frostEmblems, e => this.dot.has(e.key) ? e.reduction : 0);
    }
    damageBase(parts){return {parts,value:product(parts)};}
    afterTraits(u,attacked){
      const victims=[...(this.attackTargets||[])].filter(e=>e&&e.hp>0);
      const ko=this.levels[200102]?.params;
      if(ko&&u.traits.has(200102))for(const e of victims){
        const previous=e.ko||0;
        this.addKO(e,this.o.baseAttack*ko[0]);
        if(this.record&&e.ko>previous){
          this.row(u,'追击 · 额外 KO 值 → '+e.name,0,'state','本次攻击每名命中目标一次');
          this.logs.at(-1).ops=[[e.name,'KO 值','追击成员额外积累',previous+' + '+this.o.baseAttack+' × '+ko[0],e.ko]];
        }
      }
      const p=this.levels[200802]?.params;
      if(!p || !u.traits.has(200802))return;
      const king=u===this.counterKing;
      if(king && this.counterCharge>=p[3] && (victims.length || !this.enemies&&attacked)){
        const target=victims.sort((a,b)=>b.maxHP-a.maxHP||a.slot-b.slot)[0];
        this.counterCharge-=p[3];
        this.tauntCount=(this.tauntCount||0)+1;
        if(target){
          for(const e of this.enemies)if(e.hp>0)e.mods.set('反击 · 挑衅',{name:'反击 · 挑衅',layers:1,life:p[6],props:{AllDamageTypeTakenRatio:p[5]}});
          E.setDistance(this,target,0,'反击王 · 挑衅');
        }else{
          this.tauntEnd=this.enemyTurns+p[6];
          E.setDistance(this,null,0,'反击王 · 挑衅');
        }
        this.row(u,'反击王 · 挑衅 → '+(target?.name||'木桩'),0,'state','本次命中中生命上限最高者立即行动');
        if(this.record)this.logs.at(-1).ops=[
          [u.name,'挑衅消耗','攻击前已满额',this.counterCharge+p[3]+' − '+p[3],this.counterCharge],
          ['敌方全体','受到伤害提高',p[6]+' 回合，同一效果刷新',String(p[5]),p[5]],
          [target?.name||'木桩','行动距离','立即行动','重置为 0',0]];
      }
      const gain=king?p[2]:1,old=this.counterCharge;
      this.counterCharge=Math.min(999,old+gain);
      if(this.record){
        this.row(u,'挑衅充能 '+this.counterCharge+'/'+p[3],0,'state','行动结束');
        this.logs.at(-1).ops=[['反击','挑衅充能',king?'反击王':'反击队员',old+' + '+gain,this.counterCharge]];
      }
    }
    addKO(e,value){
      if(!e||e.hp<=0||!(value>0)||e.id===3012033)return;
      if(e.koPhase!==e.phase){e.ko=0;e.koPhase=e.phase;}
      e.ko+=value;
    }
    settleKO(){
      const p=this.levels[200102]?.params;
      if(!p||this.teamShield||!this.enemies||this.inKO)return;
      this.inKO=true;
      const before=this.target,processed=new Set();
      try{
        for(;;){
          const e=this.enemies.find(x=>!processed.has(x)&&x.hp>0&&x.koPhase===x.phase&&x.ko>=x.hp&&
            !(x.graceUsed&&x.graceSerial===this.turnSerial&&x.graceTime===this.t));
          if(!e)break;
          processed.add(e);E.bind(this,e);
          const ko=e.ko,hp=e.hp,alive=this.enemies.filter(x=>x.hp>0),index=alive.indexOf(e);
          this.row(null,'追击 · KO',hp,'true','KO 值达到当前生命','追击羁绊');
          if(this.record)Object.assign(this.logs.at(-1),{formula:{factors:[['该阶段剩余生命',hp]],origin:'KO 值 '+ko+' ≥ '+hp+'，按当前生命结算固定伤害'},
            ops:[[e.name,'KO 值','非真实有效伤害 × '+p[1]+' + 追击队员命中额外值',String(ko),ko]]});
          if(e.hp>0)continue;
          this.koCount=(this.koCount||0)+1;
          for(const [ratio,targets,label] of [[p[2],[alive[index-1],alive[index+1]],'相邻'],[p[3],alive,'全体']]){
            if(!ratio)continue;
            for(const v of targets)if(v?.hp>0){
              E.bind(this,v);
              this.neutral(this.o.baseAttack*ratio,'追击 · KO '+label,'Quantum',e.name,false,'追击羁绊',[['关卡基础攻击',this.o.baseAttack],['KO 附加倍率',ratio]]);
            }
          }
        }
      }finally{E.bind(this,before);this.inKO=false;}
    }
    hit(u, kind, getBasis, label, opts = {}) {
      if(u.inactive || this.target?.hp<=0)return;
      if(this.attackTargets && u===this.coneActor && !["true","dot","super","break","additional"].includes(kind))this.attackTargets.add(this.target);
      const contactChanged=LC.contact(this,u,kind);
      if(contactChanged || this.statsDirty)this.panels();
      const basis=typeof getBasis==="function"?getBasis():getBasis;
      const base=typeof basis==="number"?basis:basis.value;
      if(!Number.isFinite(base))throw Error("无效的伤害基数："+u.name+" · "+label);
      if(base<=0)return;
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
      if(this.native.size){
        const m=F.damage(this,u,kind);
        def+=m.def;vul+=m.vul;bonus+=m.bonus;cd+=m.cd;pen+=m.pen;
      }
      pen+=this.dragonFieldPen||0;
      if(u===this.counterKing)def+=this.counterIgnore;
      if(!this.enemies&&this.enemyTurns<this.tauntEnd)vul+=this.levels[200802].params[5];
      if(u===this.tribbie&&kind==="follow")bonus+=this.rank(u,6,0);
      const supportMods=this.sparkle||this.tribbie?Support.targetStats(this,u):null;
      if(supportMods){def+=supportMods.def;vul+=supportMods.halo+supportMods.riddle;}
      if(this.stitched)vul+=this.rank(this.stitched,1,0);
      if(this.night?.petCritEnd>this.night?.turns && (kind==="servant" || this.coneActor===u && u.lc.pet && u.r.path==="Memory"))
        cd+=this.night.petCritBonus||0;
      const cone = u.coneId,
        cp = u.coneParams,
        negative = this.dot.size + this.debuff.size + (this.swan ? 1 : 0);
      const lc=LC.damage(this,u,kind,opts.element||u.r.element,negative);
      def+=lc.def;vul+=lc.vul;crit+=lc.crit;cd+=lc.cd;bonus+=lc.bonus;
      if(this.cyrene){
        const c=this.cyrene,a=c.r.trial.talents.Point08.params;
        if(c.panel.speed>=a[0]){
          if(u===c)pen+=Math.min(a[2],Math.floor(c.panel.speed-a[0]))*a[1];
        }
        if(c.poems.has(u.id) && u===this.tribbie)def+=c.pet.SkillCY03.params[1];
        if(this.u.some(v=>v.aid===1406 && c.poems.has(v.id)))def+=c.pet.SkillCY08.params[1];
        if(c.selfPoems && c.cfg.eid>=6)def+=this.rank(c,6,1);
      }
      if(opts.joy)def+=this.rank(this.yao,1,0);
      if(this.summer && this.summer.turns<(this.summer.defUntil||0))def+=this.rank(this.summer,4,0);
      if(u===this.summer)pen+=this.rank(u,1,0);
      if(u===this.aeon && u.turns<(u.formUntil||0))def+=this.p(u,"SkillAha",1);
      if(this.debuff.has("凶星低语"))vul+=this.p(this.yao,"Skill04",2);
      if(this.warder?.cfg.eid>=6 && this.dragonPartner){vul+=this.rank(this.warder,6,0);if(u===this.dragonPartner)def+=this.rank(this.warder,6,1);}
      if(this.navigator){
        const h=this.navigator;
        if(u===h){
          if(h.protocol)bonus+=this.p(h,"Skill52",7)+(kind==="ult"?this.p(h,"Skill52",9):0);
          if(u.cfg.eid>=6)pen+=this.rank(h,6,0);
          if(opts.assist){pen+=this.p(h,"SkillP01",1)+this.rank(h,4,0);cd+=this.p(h,"SkillP01",0);bonus+=this.rank(h,6,2);}
          if(h.coneId===23060 && h.turns<h.sailUntil){
            if(opts.assist)bonus+=h.sail*h.coneParams[3];
            if(kind==="ult" && h.sail>=h.coneParams[4])bonus+=h.sail*h.coneParams[5];
          }
        }
        if(h.protocol && (kind==="skill" || opts.assist))cd+=this.p(h,"SkillPC01",1);
      }
      if(u===this.drinker && this.weak.has("Imaginary"))cd+=u.r.trial.talents.Point08.params[0];
      if(this.tune && this.musicians)vul+=this.tunePetParams()[1+this.musicians];
      if(this.fever)def+=(this.p(this.tune,"SkillP01",7)+this.atmosphere*this.p(this.tune,"SkillP01",8))*this.tuneShare(u);
      const followHit=kind==="follow"||opts.counter;
      if(this.set(u,132) && LC.defDown(this))cd+=this.db.sets[132].rules[1].params[0];
      if(this.concerto && followHit)cd+=this.robin.r.trial.talents.Point07.params[0];
      if(u===this.blade&&u.side==='Front'&&kind==='follow')bonus+=u.r.trial.talents.Point08.params[0];
      if(u===this.iceBlade){
        if(u.side==="Back")def+=this.p(u,"SkillP01",9);
        if(u.cfg.eid>=6)pen+=this.rank(u,6,1);
        if(u.side==="Front" && kind==="ult")bonus+=u.r.trial.talents.Point06.params[1];
      }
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
        if (followHit) cd+=this.p(this.ranger,"SkillPC01",1);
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
          (followHit ? this.p(this.topaz, "Skill02", 1) : 0);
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
      if (cone === 21006 && followHit) bonus += cp[0];
      if (cone === 21008 && isDot) bonus += cp[1];
      if (cone === 21010) bonus += cp[0] * Math.min(cp[1], u.coneHits || 0);
      if (cone === 21013 && kind === "ult") bonus += cp[0];
      if (cone === 21043) bonus += cp[1] * this.u.filter((x) => x.shield > 0).length;
      if (cone === 21051 && kind === "basic" && u.turns - u.turnLastUlt < cp[2]) bonus += cp[1];
      if (cone === 22002 && u.turns - u.turnLastUlt < cp[2]) bonus += cp[1];
      if (cone === 22004) bonus += cp[1] * Math.min(7, this.weak.size);
      if (cone === 24000 && u.turns - (u.lastBreak ?? -100) < cp[3]) bonus += cp[2];
      if (this.set(u, 120) && kind === "ult" && (opts.counter||u.turns - (u.lastFollow ?? -100) < 1)) bonus += this.db.sets[120].rules[1].params[1];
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
      if (this.dahlia) {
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
      if (this.set(u, 115, 2) && followHit) bonus += 0.2;
      if (this.set(u, 306) && crit >= 0.5 && ["ult", "follow"].includes(kind)) bonus += 0.15;
      if (this.set(u, 309) && crit >= 0.7 && ["basic", "skill"].includes(kind)) bonus += 0.2;
      if (this.set(u, 311)) bonus += q.speed >= 160 ? 0.18 : q.speed >= 135 ? 0.12 : 0;
      if (this.set(u, 322) && isDot) bonus += q.atk >= 3600 ? 0.24 : q.atk >= 2400 ? 0.12 : 0;
      if (this.set(u, 328) && u.maxSP >= 200) bonus += Math.min(0.32, 0.002 * (u.maxSP - 200));
      if (this.set(u, 315) && followHit)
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
      if (u === this.swan && !this.swan.nativeFront && !br) bonus += Math.min(0.72, q.ehr * 0.6);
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
      if(this.jing && (kind==='servant'||kind==='pet'||u===this.coneActor && u.lc.pet))
        bonus+=this.p(this.jing,'SkillPC02',1)+this.summonPower()*this.p(this.jing,'SkillPC02',2);
      const bonusLuck =
        kind === "basic"
          ? sum(this.list(u, "353204"), (g) => Math.min(g.params[3], (u.sinceBasic || 0) * g.params[2]))
          : 0;
      const lvl=u.r.trial.level+20, foeLvl=this.o.level+20;
      const targetDefense=this.target?this.target.def*(1+E.property(this.target,"DefenceAddedRatio")):foeLvl*10;
      const defense=lvl/(lvl+targetDefense/10*Math.max(0,1-def));
      const fullPen=pen+(st.AllDamageTypePenetrate||0);
      const resistance=this.target?E.resistance(this.target,opts.element||u.r.element):this.o.res;
      const resist=1-cap(resistance-fullPen,-1,.9);
      const elementBonus=st[(opts.element || u.r.element)+"AddedRatio"]||0;
      const critRate=cap(opts.fixedCrit ?? crit,0,1), critDmg=opts.fixedCD ?? (cd+(opts.cd||0));
      const luck=isDot?this.bandDotLuck:q.luck;
      const factors=[["结算基数",base]];
      if(kind!=="true"){
        factors.push(["光锥击破修正",1+lc.breakBonus],
          ["常规增伤（1 + 通用及条件增伤 + 属性增伤）",(br||opts.joy)?1:1+bonus+elementBonus],
          ["暴击期望（1 + 有效暴击率 × 暴伤）",br || isDot?1:1+critRate*critDmg],
          ["防御区",defense],["抗性区",resist],["易伤区",Math.max(0,1+vul+(opts.vul||0)+(this.target?E.property(this.target,'AllDamageTypeTakenRatio'):0))],
          ...(this.target?E.mitigation(this.target,this.broken):[["韧性状态",this.broken?1:.9]]));
        for(const i of [1,3,4]){
          const weak=i===1 && this.debuff.has("虚弱")?sum([...this.lights.values()],l=>l.id===100204?l.params[1]:0):0;
          const inherits=this.levels[200702] && (this.inAhaTurn?u.traits.has(200702):opts.ahaSkill);
          const aha=i===1 && inherits?((this.strategies.get(240901)?.[0]||0)+(this.invest.ahaAmp||0))*this.db.scenario.investments.ahaSkill[this.levels[200702].n][1][0]:0;
          factors.push(["币战独立增幅 "+i+(weak?"（含脆弱杀手）":"")+(aha?"（含阿哈转移）":""),1+(st["ExtraAllDamageTypeAddedRatio"+i]||0)+weak+aha]);
        }
        factors.push(["币战伤害类型增幅",1+(st["Extra"+statKind+"DamageAddedRatio1"]||0)+(opts.counter&&kind==="ult"?st.ExtraInsertDamageAddedRatio1||0:0)],
          ["幸运一击期望",1+luck*(q.luckDmg+bonusLuck)],[u.side==="Front"?"前台强度 ÷ 100":"后台强度 ÷ 100",p/100],
          ["技能独立倍率",opts.amp??1]);
        if(opts.joy)factors.push(["币战欢愉伤害增幅",1+(st.ExtraElationDamageAddedRatio1||0)]);
        if(u===this.ach && !br && !isDot) {
          const allies=this.u.filter(z=>z!==u && z.r.path==="Warlock").length+Number(u.cfg.eid>=2);
          const params=u.r.trial.talents?.Point07?.params||[];
          factors.push(["黄泉 · 虚无队友",[1,params[0]||1,params[1]||1][Math.min(2,allies)]]);
        }
        if(this.hys?.cfg.eid>=1 && isDot)factors.push(["海瑟音星魂一",1.16]);
        if(this.yunli && u.cfg.gear.some(Boolean)){
          const n=u.cfg.gear.filter(Boolean).length;
          if(u===this.yunli && followHit)factors.push(["云璃追击",this.p(u,"SkillPC01",n-1,1)]);
          else if(u!==this.yunli && this.yunli.side==="Back")factors.push(["云璃后台加成",this.p(this.yunli,"SkillPC01",n+2,1)]);
        }
        for(const g of u.gear)if(["020202","030302"].includes(g.ability.split("_").at(-1)))factors.push([g.name,g.params[1]]);
        factors.push(["关卡减伤",1-this.o.reduce]);
        if(this.lights.get(u.id)?.id===100110)factors.push(["主角光环",this.lights.get(u.id).params[0]]);
      }
      if(kind!=='true' && this.lights.get(u.id)?.id===100412)factors.splice(0,factors.length,['薪火相传 · 固定结算',1]);
      if(kind!=='true' && this.affixes.size){
        const aff=this.affixes;
        if(aff.has(3003) && u.cfg.gear.filter(Boolean).length<3)factors.push(['装备词缀',aff.get(3003)[0]]);
        if(aff.has(3007) && this.damageLeader)factors.push(['伤害排名词缀',aff.get(3007)[Number(this.damageLeader!==u)]]);
        if(aff.has(4024))factors.push(['区别对待',aff.get(4024)[Math.min(3,u.cfg.star)-1]]);
        if(aff.has(4037))factors.push(['霸占舞台',aff.get(4037)[Number(!this.lights.has(u.id))]]);
        if(aff.has(4026))factors.push(['库藏生锈',1-aff.get(4026)[1]*Math.min(aff.get(4026)[2],this.invest.stock||0)]);
        if(u.attacks<(aff.get(u.side==='Front'?3001:3002)?.[0]||0) || u.affixMisfire || this.lights.get(u.id)?.id===100412)
          factors.splice(0,factors.length,['熄火 · 固定结算',1]);
      }
      const value=product(factors);
      if (!Number.isFinite(value) || value < 0) throw Error("伤害包数值无效：" + u.name + " " + label);
      if (!br && !isDot && kind !== "true") u.coneHits = (u.coneHits || 0) + 1;
      const priorElement=this.hitElement,priorJoy=this.hitJoy;this.hitElement=opts.element||u.r.element;this.hitJoy=!!opts.joy;
      const credited=this.row(u, label, value, kind, opts.trigger || "",undefined,0,opts.noRecord,opts.nonlethal);
      if(followHit && credited>0 && this.set(u,115)){
        const p=this.db.sets[115].rules[1].params;
        u.dukeStacks=Math.min(p[1],(u.dukeStacks||0)+1);
        u.dukeEnd=(u.lc.finished||0)+p[2];this.statsDirty=true;
      }
      this.hitElement=priorElement;this.hitJoy=priorJoy;
      if(this.record)Object.assign(this.logs.at(-1),{power:p,formula:{factors,baseParts:basis.parts,origin:opts.origin,
        inputs:kind==="true"?[]:[["攻击方等级 + 20",lvl],["目标等级 + 20",foeLvl],["目标当前防御",targetDefense],["减防及无视防御",def],
          ["目标抗性",resistance],["抗性穿透及减抗",fullPen],["常规及条件增伤",bonus],["当前属性增伤",elementBonus],
          ...(u===this.counterKing&&this.counterIgnore?[["后台反击星徽 · 已含于无视防御",this.counterIgnore]]:[]),
          ...(u===this.blade&&u.side==='Front'?[["剑葬此身 · 合并减伤",q.convertedReduce],["剑葬此身 · 已计入常规增伤",q.bladeBonus],["幻造巨铠层数",u.armorStacks||0],["此身未尽增伤层数",u.rebirth||0]]:[]),
          ...(this.target?.mods.has('反击 · 挑衅')?[["挑衅 · 已含于易伤",this.levels[200802].params[5]]]:[]),
          ...(this.sparkle?[["花火 · 幻相与谜诡易伤",supportMods.halo],["花火 · 谜语易伤",supportMods.riddle]]:[]),
          ["有效暴击率",critRate],["暴击伤害",critDmg],["幸运率",luck],["幸运伤害",q.luckDmg+bonusLuck]]}});
      if(this.target && this.affixes.has(4002) && u.side==="Front" && !["true","dot","break","super","additional"].includes(kind) && this.target.defendedSerial!==(this.bladeActionToken||this.turnSerial)){
        this.target.defendedSerial=this.bladeActionToken||this.turnSerial;
        const n=this.target.atk*(1+E.property(this.target,'AttackAddedRatio'))*this.affixes.get(4002)[0];
        const def=10*(this.target.level+20),raw=n*def/(def+u.panel.def)*Math.max(0,1-u.panel.reduction)*(1+this.bladeTaken(u));
        const shield=Math.min(raw,u.shield);u.shield-=shield;u.dragonShield=Math.min(u.shield,u.dragonShield||0);
        const hp=(u.hpFraction??1)*u.panel.hp;u.hpFraction=Math.min(hp,Math.max(u===this.blade?.01*u.panel.hp:1,hp-(raw-shield)))/u.panel.hp;
        this.row(u,'正当防卫 · 非致命反击',0,'incoming',this.target.name);
        if(this.record)Object.assign(this.logs.at(-1),{amount:raw,changes:[[u.name,'护盾',u.shield+shield,u.shield],[u.name,'当前生命',hp,u.hpFraction*u.panel.hp]],
          formula:{factors:[['反击基础伤害',n],['我方防御区',def/(def+u.panel.def)],['我方减伤区',Math.max(0,1-u.panel.reduction)],['此身未尽易伤',1+this.bladeTaken(u)]]}});
        const lost=hp-u.hpFraction*u.panel.hp;
        if(lost>0){this.onEnemyHPLoss(u,lost);this.bladeInjured(u,lost);}
      }
      this.updateLeader(u);
      if(kind!=="true"){
        const c=this.cyrene;
        if(c && (c.petHere || c.turns<(c.fieldUntil||0))){
          const ratio=this.p(c,"Skill02",0)+Math.min(this.rank(c,2,3),c.poems.size*this.rank(c,2,2));
          this.hit(u,"true",()=>scaled("触发命中的非真实伤害",value,ratio,"昔涟结界倍率"),"昔涟结界 · 真实伤害",{trigger:label});
        }
        const light=this.lights.get(u.id), pressure=this.strategies.get(201001);
        if(this.deconstruction)this.hit(u,"true",()=>scaled("触发伤害",value,this.deconstruction,"解构倍率"),"解构",{trigger:label});
        if(this.strategies.has(251401) && luck>0 && (luck>=1||I.draw(this)<luck))
          this.setStatus(u,'打人就打脸',this.strategies.get(251401)[2]);
        if(light?.id===120401)this.hit(u,"true",()=>(this.damageBase([["触发伤害",value],["主角光环倍率",light.params[0]]])),"灵魂打击者",{trigger:label});
        if(pressure && u.cfg.star>(this.target?.star??this.invest.enemyStar))this.hit(u,"true",()=>(this.damageBase([["触发伤害",value],["策略倍率",pressure[2]]])),"星级压制",{trigger:label});
        if(light?.id===100302 && kind==="dot"){
          u.stormAccum=(u.stormAccum||0)+credited;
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
      if(u?.inactive)return;
      if(tag==="额外回合" || tag==="光环额外回合" || tag==="弑神登神" || (tag==="共舞" && u.emblem && !u.r.traits.includes(101002))){
        this.turnOrder.extra.push({u,tag});return;
      }
      if (unique && this.pending.some((v) => v[0] === u && v[1] === tag)) return;
      this.pending.push([u, tag]);
    }
    applyDot(u, name, ratio, ele, life = 2) {
      this.deconstruct(u);
      this.statsDirty=true;
      this.dotVersion++;
      if(u.coneId===23047)LC.soul(this,u);
      this.dot.set(u.id + ":" + name, {
        u,
        name,
        ratio,
        ele,
        life,
        atk: u.panel.atk, hp:u.panel.hp, def:u.panel.def,
        power: u.panel[u.side === "Front" ? "front" : "back"],
      });
    }
    neutral(base, label, ele, trigger, dot = false, actor, baseParts) {
      if(this.target?.hp<=0)return;
      const resistance=this.target?E.resistance(this.target,ele):this.o.res;
      const lc=LC.targets(this,dot?"dot":"follow");
      let def = this.frostDefenseDown()+lc.def,
        vul = this.gearVulnerability()+lc.vul,
        pen = 0;
      if(this.sparkle||this.tribbie){const m=Support.targetStats(this,null);def+=m.def;vul+=m.halo+m.riddle;}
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
      if (this.swan?.side==="Back") vul += this.p(this.swan, "SkillP01", 8) + (this.swan.cfg.eid >= 4 ? 0.2 : 0);
      if (this.swan?.cfg.eid >= 1 && ["Fire", "Wind", "Thunder", "Physical"].includes(ele)) pen += 0.25;
      if (this.dahlia?.cfg.eid >= 2) pen += 0.2;
      if(this.native.size){const m=F.damage(this,null,dot?"dot":"follow");def+=m.def;vul+=m.vul;pen+=m.pen;}
      const targetDefense=this.target?this.target.def*(1+E.property(this.target,"DefenceAddedRatio")):10*(this.o.level+20);
      const factors=[["结算基数",base],["防御区",100/(100+targetDefense/10*Math.max(0,1-def))],
        ["抗性区",1-cap(resistance-pen,-1,.9)],["易伤区",Math.max(0,1+vul+(this.target?E.property(this.target,'AllDamageTypeTakenRatio'):0))],
        ...(this.target?E.mitigation(this.target,this.broken):[["韧性状态",this.broken?1:.9]]),["关卡减伤",1-this.o.reduce]];
      const value=product(factors);
      const priorElement=this.hitElement,priorJoy=this.hitJoy;this.hitElement=ele;this.hitJoy=false;
      const credited=this.row(null, label, value, dot ? "dot" : "follow", trigger,actor);
      this.hitElement=priorElement;this.hitJoy=priorJoy;
      if(this.record)this.logs.at(-1).formula={factors,baseParts,inputs:[["攻击方等级 + 20",100],["目标等级 + 20",this.o.level+20],["目标当前防御",targetDefense],["减防及无视防御",def],["目标抗性",resistance],["抗性穿透及减抗",pen]]};
      this.neutralDeconstruction(credited,label,actor);
    }
    neutralDeconstruction(value,source,actor){
      if(!this.deconstruction || !value || this.target?.hp<=0)return;
      const damage=value*this.deconstruction;
      this.row(null,'解构',damage,'true',source,actor);
      if(this.record)this.logs.at(-1).formula={factors:[['触发伤害',value],['解构倍率',this.deconstruction]]};
    }
    hysApply(count, probability, mazeElement) {
      if (!this.hys) return false;
      const types = ["Wind", "Physical", "Fire", "Thunder"];
      const copies = count ?? (this.hys.cfg.eid >= 1 ? 2 : 1);
      let applied = false;
      for (let k = 0; k < copies; k++) {
        const rate=mazeElement && k===1?this.rank(this.hys,1,1):probability ?? this.requiredParam(this.hys, "SkillP01", 0);
        if (!this.chance(this.hys, rate)) continue;
        const pool = types
          .map((el) => ({ el, key: "天赋" + el + k }))
          .sort(
            (a, b) =>
              (this.dot.get(this.hys.id + ":" + a.key)?.life || 0) -
              (this.dot.get(this.hys.id + ":" + b.key)?.life || 0),
          );
        const pick=mazeElement?pool.find(v=>v.el===mazeElement):pool[0];
        const el = pick.el,
          ratio =
            el === "Physical"
              ? Math.min(
                  this.p(this.hys, "SkillP01", 3),
                  (this.o.hp * this.p(this.hys, "SkillP01", 2)) / this.hys.panel.atk,
                )
              : this.p(this.hys, "SkillP01", 1);
        this.applyDot(this.hys, pick.key, ratio, el, mazeElement?this.p(this.hys,"SkillP01",4):2);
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
            ()=>(d.breakBase?scaled("击破持续伤害基数",d.breakBase,ratio,"引爆比例"):
              {value:(locked?d[d.basis||"atk"]:d.u.panel[d.basis||"atk"])*d.ratio*ratio,
                parts:[[(locked?"施加时":"结算时")+metrics[d.basis||"atk"],locked?d[d.basis||"atk"]:d.u.panel[d.basis||"atk"]],["持续伤害倍率",d.ratio],["引爆比例",ratio]]}),
            d.name,
            { element: d.ele, trigger, power: locked ? d.power : undefined },
          );
          if (d.u === this.kafka && this.kafka.cfg.eid >= 4 && d.name === "触电") this.kafka.energy += 2;
        } else this.neutral(d.base * ratio, d.name, d.ele, trigger, true,undefined,[["羁绊持续伤害基数",d.base],["引爆比例",ratio]]);
        n++;
        if (this.gui && d.ele === "Fire" && this.chance(this.gui, this.requiredParam(this.gui, "SkillP01", 0))) {
          this.fireKiss = Math.min(this.requiredParam(this.gui, "SkillP01", 5), this.fireKiss + 1);
          this.setStatus(this.gui,"吞火", 3);
        }
      }
      if (this.swan && (!this.swan.nativeFront || this.swanArc>0) && (scope === "all" || scope === "Wind")) {
        const u = this.swan,
          locked = this.o.dotTiming === "apply",
          snap = this.swanSnap || [u.panel.atk, u.panel[u.side==="Back"?"back":"front"]];
        this.hit(
          u,
          "dot",
          ()=>(this.damageBase([["攻击力",locked ? snap[0] : u.panel.atk],["技能及状态倍率",this.requiredParam(u, "SkillP01", 0) + this.requiredParam(u, "SkillP01", 2) * this.swanArc],["触发比例",ratio]])),
          "奥迹",
          { ignore: 0.2, trigger, power: locked ? snap[1] : undefined },
        );
        n++;
        this.swanArc = Math.min(this.swan.cfg.eid >= 6 ? 80 : 50, this.swanArc);
        if (natural && !(this.swan.nativeFront && this.debuff.has("揭露"))) this.swanArc = Math.max(1, Math.ceil(this.swanArc / 2));
      }
      if (this.hys && this.zone && zoneAllowed && n) {
        const count = Math.min(this.hys.cfg.eid >= 6 ? 12 : 8, n);
        this.hit(
          this.hys,
          "dot",
          ()=>(this.damageBase([["攻击力",this.hys.panel.atk],["触发层数",count],["技能及状态倍率",this.requiredParam(this.hys, "Skill03", 3) + this.growth * this.requiredParam(this.hys, "SkillPC01", 0)],["本段倍率",this.hys.cfg.eid >= 6 ? 1.2 : 1]])),
          "结界物理持续伤害",
          { element: "Physical", trigger },
        );
        this.hys.energy += count * this.requiredParam(this.hys, "SkillPC01", 1);
        n += count;
      }
      if (this.swan)
        for (let i = 0; i < n; i++)
          if (this.chance(this.swan, this.requiredParam(this.swan, "SkillP01", 1))) {
            if(this.swan.nativeFront){F.nativeArcana(this,this.swan,1);continue;}
            this.swanArc += this.swan.cfg.eid >= 6 ? 2 : 1;
            this.swanSnap = [this.swan.panel.atk, this.swan.panel[this.swan.side==="Back"?"back":"front"]];
            this.dotVersion++;
          }
    }
    fillUltimate(u,reason,perpetual=false){
      if(u.inactive || !(u.modes.Skill03||u.modes.Skill32))return;
      // ModifySPNew / ModifySpecialSP: two full refills before an ultimate do
      // not create two actions. The regular readiness and planner rules apply.
      const [owner,key,limit]=u===this.cyrene?[u,'memories',this.p(u,'SkillP01',2)]:
        u===this.ach?[this,'charge',9]:u===this.aeon?[u,'vow',this.p(u,'SkillP01',10)]:[u,'energy',u.maxSP];
      if(!(limit>0))return;
      const prev=owner[key];owner[key]=limit;
      if(perpetual)u.perpetualReady=true;
      if(this.record){
        this.row(u,reason+' · 补满终结技资源',0,'state','就绪后统一判定');
        Object.assign(this.logs.at(-1),{changes:[[u.name,'终结技资源',prev,limit]],
          ops:[[u.name,'终结技资源','补满至上限，重复补满不额外施放',prev+' → '+limit,limit]]});
      }
    }
    check() {
      if(this.applyingTechniques)return;
      if(this.ica)this.hyacineSettle();
      this.flushBlade();
      if(this.fuxuan)this.fuxuanScan();
      const ready=[];
      for (const u of this.u) {
        let threshold=u.maxSP;
        if(u===this.feixiao) threshold=this.p(u,"SkillP01",2);
        if(u.aid===1221 && u.side==="Front") threshold=this.p(u,"Skill03",7);
        if(u===this.cyrene)threshold=this.p(u,"SkillP01",u.petHere?4:3);
        const charge=u===this.cyrene?u.memories:u===this.aeon?u.vow:u===this.ach?this.charge:u.energy;
        if((u===this.robin && this.concerto) || !threshold || charge<threshold || !(u.modes.Skill03 || u.modes.Skill32) || u.transformed ||
           (u===this.blade && u.side==="Back") ||
           this.pending.some(([unit,tag])=>unit===u && tag==="终结技")) continue;
        if (this.planner && u.side==="Front") ready.push(u.id);
        else this.cast(u,"终结技",true);
      }
      if(ready.length) {
        const choice=this.planner.choose(ready,this.t);
        if(choice) this.cast(this.u.find(u=>u.id===choice),"终结技",true);
      }
      if (this.swan?.side === "Back" && this.memory >= this.requiredParam(this.swan, "SkillPC01", 0))
        this.cast(this.swan, "归忆追击", true);
    }
    tunePetParams(){
      return this.tune.side==="Back"?this.tune.modes.SkillP02.params:this.tune.pet.SkillP01.params;
    }
    tuneShare(u){return [...u.traits].some(t=>this.tune.traits.has(t))?2:1;}
    addAtmosphere(n){
      const u=this.tune, sameTurn=this.atmosTurn===this.turnSerial;
      if(!sameTurn){
        this.atmosTurn=this.turnSerial;
        n+=this.rank(u,2,1);
        if(u.side==="Back")LC.energy(u,this.p(u,"SkillPC01",0),true);
      }
      const limit=this.p(u,"SkillP01",4)+this.rank(u,2,0);
      this.atmosphere=Math.min(limit,this.atmosphere+n);
      if(this.musicians){
        const next=1+Number(this.atmosphere>=this.p(u,"SkillP01",5))+Number(this.atmosphere>=this.p(u,"SkillP01",6));
        if(next>this.musicians)LC.energy(u,(next-this.musicians)*(u.side==="Back"?this.tunePetParams()[10]:u.pet.SkillP03.params[0]));
        this.musicians=Math.max(this.musicians,next);
        if(this.musicians===3 && !this.fever){
          this.fever=true;this.feverDist=10000;this.petDist.set(u.id,10000);
          this.atmosphere=Math.min(limit,this.atmosphere+this.rank(u,4,0));
          if(!u.firstFever)LC.energy(u,this.rank(u,6,1),true);
          u.firstFever=true;LC.summon(this,u);this.row(u,"Fever · 全员登台");
        }
      }
      this.panels();
    }
    petSpeed(u) {
      if(u.aid===1407 && u.openingDragon)return this.p(u,"Skill03",0);
      if(u.aid===1402 && u.garmentLayers!=null)return u.panel.speed*this.p(u,"SkillP01",3)+u.garmentLayers*u.pet.SkillP01.params[0];
      if(u.nativeFront && u.aid===1414)return this.p(u,"SkillP01",4);
      if(u===this.warder)return this.p(u,"SkillP01",4);
      if(u===this.tune)return u.panel.speed*this.p(u,"SkillP01",1)*(1+this.rank(u,4,1)+this.atmosphere*this.rank(u,4,2));
      if (u === this.jing)
        return this.p(u, "SkillP01", 0) + (this.jingStacks - this.p(u, "SkillP01", 3)) * this.p(u, "SkillP01", 2);
      return this.p(u, "SkillP01", u === this.night ? 3 : 0);
    }
    ashApply(probability) {
      const u = this.pepper;
      if (!u || !this.chance(u, probability ?? this.p(u, "SkillP01", 0))) return false;
      this.ash = Math.min(this.p(u, "SkillP01", 3), (this.dot.has(u.id + ":烬煨") ? this.ash : 0) + 1);
      this.applyDot(u, "烬煨", this.p(u, "SkillP01", 5), "Fire", this.p(u, "SkillP01", 4));
      return true;
    }
    toughness(u, points, kind, fixed=false, ignoreWeak=0, attackStance=null) {
      if (points <= 0 || this.target?.hp<=0 || this.o.tough<=0 || this.teamShield || E.weaknessProtected(this.target,u.r.element)) return;
      if (
        !this.weak.has(u.r.element) &&
        u !== this.fly &&
        !(u===this.feixiao && kind==="ult") &&
        !(u===this.xueyi && kind==="ult") &&
        !(u === this.ach && (kind === "ult" || u.cfg.eid >= 6))
      ) {
        const weakIgnore=Math.max(ignoreWeak,this.fugue?.side==="Back"?this.p(this.fugue,"Skill02",1):0,
          u===this.xueyi?this.p(u,"SkillP01",5):0);
        if(!weakIgnore)return;
        points*=weakIgnore;
      }
      const enhanced=u===this.fly && (kind==="basic" || kind==="skill");
      const eff = fixed?1:
        1 +
        (u.stat.StanceBreakAddedRatio || 0) + (u.nativeFront && u.aid===1317 && u.ink>0?this.p(u,"Skill03",0):0) +
        (this.field ? this.p(this.dahlia,"Skill02",this.dahlia.side==="Back"?1:2) : 0) +
        (enhanced ? this.requiredParam(u,"Skill03",1)+this.rank(u,6,1) : 0);
      const effective = points * eff,
        canSuper = this.broken || this.field;
      if (!this.broken || this.levels[200502] || this.extraBar) {
        u.shaved=(u.shaved||0)+Math.min(this.shield,effective);
        if(this.target&&this.record)E.op(this,this.target.name,'韧性',u.name+' · 削韧（含弱点折算）','max(0, '+this.shield+' − '+points+' × '+eff+')',Math.max(0,this.shield-effective));
        this.shield -= effective;
        if (this.shield <= 0 && !(this.target && !this.broken && E.nextStance?.(this,this.target,u))) {
          const first=!this.broken;
          if(!first && this.fugue)this.fugueStacks=Math.min(this.p(this.fugue,"SkillP01",3),(this.fugueStacks||0)+1);
          if (this.boothill?.duel) {
            this.boothill.history=Math.min(this.p(this.boothill,"SkillP01",4),this.boothill.history+1);
            this.boothill.duel=false;
          }
          if (!this.broken) this.delayEnemy(2500);
          if(first && this.target && this.affixes.has(4030)){const a=this.affixes.get(4030);if(a[0]>0)E.setDistance(this,this.target,Math.max(0,this.foeDist-10000*a[0]),'击破触发敌方拉条');this.target.breakRage=a[1];}
          this.broken = true;
          if(this.target)E.breakEvent?.(this,this.target,first?'OnBeingBreak':'OnRedStanceBeingBreak');
          u.lightBreaks=(u.lightBreaks||0)+1;
          u.lastBreak = u.turns;
          LC.broken(this,u);
          if(this.native.size)F.broken(this);
          if(enhanced)this.fireflyExtra(u,"弱点击破");
          const factor =
            { Physical: 2, Fire: 2, Wind: 1.5, Thunder: 1, Ice: 1, Imaginary: 0.5, Quantum: 0.5 }[u.r.element] ||
            1;
          const base = 3767.5535 * (1 + u.panel.be) * (0.5 + this.o.tough / 40);
          const breakOpts = enhanced ? {
            vul: this.p(u, "Skill03", 0), ignore: kind === "skill" && u.cfg.eid >= 1 ? 0.15 : 0,
          } : {};
          this.hit(u, "break", ()=>({value:base*factor,parts:[["等级击破基数",3767.5535],["1 + 击破特攻",1+u.panel.be],["0.5 + 韧性上限 ÷ 40",.5+this.o.tough/40],["属性倍率",factor]]}), "弱点击破", breakOpts);
          if (!u.firstBreak) {
            u.firstBreak = true;
            for (const g of this.list(u, "200502")) this.hit(u, "true", ()=>(this.damageBase([["木桩生命上限",this.o.hp],["装备倍率",g.params[1]]])), "击破星徽");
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
            this.hit(u, "break", ()=>({value:base*avg,parts:[["等级击破基数",3767.5535],["1 + 击破特攻",1+u.panel.be],["0.5 + 韧性上限 ÷ 40",.5+this.o.tough/40],["属性倍率",avg]]}), "击破羁绊追加", { ...breakOpts, trigger: "随机有效弱点期望" });
            const par = this.levels[200502].params;
            const scale=Math.min(par[3], par[1] * Math.pow(par[2], Math.min(this.red++, 30)));
            this.shield = this.o.tough * scale * (this.fugue?1-this.p(this.fugue,"SkillP01",4):1);
          } else if(first && this.fugue) {
            this.extraBar=true;this.shield=this.o.tough*this.p(this.fugue,"SkillP01",0);
          } else { this.shield = 0;this.extraBar=false; }
          if(this.target&&this.shield>0){
            E.breakEvent?.(this,this.target,'OnEnterRedStance');
            if(this.record)E.op(this,this.target.name,'韧性','生成额外韧性',this.o.tough+' × '+(this.shield/this.o.tough),this.shield);
          }
          if (this.set(u, 111)) u.energy += 3;
        }
      }
      // BattleCommonRule samples Break / ForceSuperBreak before this segment removes toughness.
      if(!canSuper)return;
      if(attackStance){
        attackStance.set(this.target,(attackStance.get(this.target)||0)+effective);
        if(u===this.dahlia && kind==="follow")this.superBreak(u,kind,effective,true);
      }
      else this.superBreak(u,kind,effective);
    }
    fireflyExtra(u,reason){
      if(u.cfg.eid<2 || u.extraAt===u.turns)return;
      u.extraAt=u.turns;
      this.cast(u,"额外回合");
      this.row(u,"流萤星魂二 · 获得额外回合",0,"extra",reason);
    }
    superBreak(u,kind,effective,ownFollow=false) {
      const deal=(ratio,label,trigger)=>{
        if(ratio>0)this.hit(u,"super",()=>this.damageBase([["等级击破基数",3767.5535],["1 + 击破特攻",1+u.panel.be],["有效削韧 ÷ 10",effective/10],["超击破倍率",ratio]]),label,{
          trigger,vul:u===this.fly && (kind==="skill"||kind==="basic")?this.p(u,"Skill03",0):0,
          ignore:u===this.fly && kind==="skill" && u.cfg.eid>=1?this.rank(u,1,0):0,
        });
      };
      if(ownFollow){
        deal(this.requiredParam(u,"SkillP01",u.side==="Front"?6:2),"超击破 · 大丽花追击","逐段记录削韧");
        return;
      }
      if(this.dahlia)deal(this.requiredParam(this.dahlia,"SkillP01",4)+this.rank(this.dahlia,1,3),"超击破 · 大丽花天赋","攻击削韧");
      if(this.broken && this.fugue)deal(this.p(this.fugue,"SkillP01",1),"超击破 · 忘归人天赋","攻击削韧");
      if(u===this.fly){
        const trace=u.r.trial.talents.Point07.params;
        deal(u.panel.be>=trace[1]?trace[3]:u.panel.be>=trace[0]?trace[2]:0,"超击破 · 自限装甲","攻击结束");
        if(kind==="ult")deal(this.p(u,"Skill32",3),"超击破 · 超新星过载","攻击结束 · 取本季技能表倍率");
      }
    }
    livingCount(){
      return Math.max(1,this.enemies?.filter(e=>e.hp>0).length||0);
    }
    dahliaFollow(u,n){
      const primary=this.target,stance=new Map();
      for(let i=0;i<n;i++){
        if(primary){
          const alive=this.enemies.filter(e=>e.hp>0);
          if(!alive.length)break;
          if(alive.length>1)this.bounceRng=(Math.imul(1664525,this.bounceRng)+1013904223)>>>0;
          E.bind(this,alive[Math.floor(this.bounceRng/4294967296*alive.length)]);
        }
        this.hit(u,"follow",()=>scaled("攻击力",u.panel.atk,this.p(u,"SkillP01",0)),"大丽花追击");
        this.toughness(u,u.modes.SkillP01.stance[0],"follow",false,0,stance);
      }
      for(const [target,points] of stance){
        if(target)E.bind(this,target);
        this.superBreak(u,"follow",points);
      }
      if(primary)E.bind(this,primary);
    }
    withRandomLiving(pool,fn){
      if(!this.enemies)return fn();
      const list=[...pool].filter(x=>x?.hp>0),before=this.target;
      if(!list.length)return;
      const chosen=list.length===1?list[0]:list[Math.floor(I.draw(this)*list.length)];
      try{E.bind(this,chosen);fn();}finally{E.bind(this,before);}
    }
    selectBait(){
      if(this.bait?.hp>0 && this.bait.phase===this.baitPhase)return this.bait;
      this.bait=this.enemies?.filter(e=>e.hp>0).sort((a,b)=>a.hp-b.hp||a.slot-b.slot)[0];
      this.baitPhase=this.bait?.phase;
      if(this.bait && this.record)this.row(this.ranger,'饲饵 → '+this.bait.name,0,'state','存活敌人中当前生命最低者');
      return this.bait;
    }
    withBait(fn){
      if(!this.enemies)return fn();
      const before=this.target,v=this.selectBait();
      if(v)try{E.bind(this,v);fn();}finally{E.bind(this,before);}
    }
    addGreed(n,reason){
      if(!n||!this.ranger)return;
      const old=this.rangerGreed,max=this.p(this.ranger,'SkillP01',5);
      this.rangerGreed=Math.min(max,old+n);
      this.rangerCollected=(this.rangerCollected||0)+n;
      if(this.record){
        this.row(this.ranger,'婪酣 '+this.rangerGreed+'/'+max,0,'state',reason);
        this.logs.at(-1).ops=[[this.ranger.name,'婪酣',reason,'min('+max+', '+old+' + '+n+')',this.rangerGreed]];
      }
    }
    targets(scope,fn,roster){
      if(!this.target){fn(true);return;}
      const primary=this.target,alive=roster||this.enemies.filter(e=>e.hp>0),i=alive.indexOf(primary);
      const chosen=scope==='all'?alive:scope==='adjacent'?alive.filter((_,j)=>i>=0&&Math.abs(i-j)===1):scope==='blast'?alive.filter((_,j)=>i>=0&&Math.abs(i-j)<=1):[primary];
      try{for(const e of chosen){if(e.hp<=0)continue;E.bind(this,e);fn(e===primary);}}
      finally{E.bind(this,primary);}
    }
    simple(u, s, kind, multi = 1) {
      if (!s) return false;
      const roster=this.enemies?.filter(e=>e.hp>0);
      const targetPrograms=this.enemies && (this.db.targeting|| (typeof require==='function'?require('./targeting.json'):{}));
      const scoped=targetPrograms?.[u.id+'/'+u.cfg.star+'/'+u.side.toLowerCase()]?.[s.key];
      const prog = scoped || u.behavior.hits[s.key];
      let did = false;
      if (prog?.length) {
        const parts=prog.map(([expr,split,type,element,basis,scope])=>({scope,
          rate:paramExpression(u,expr),split,element,basis:basis||"atk",
          hitKind:({DOT:"dot",Insert:"follow",Normal:"basic",Ultra:"ult",BPSkill:"skill"})[type]||kind
        }));
        if(parts.every(part=>Number.isFinite(part.rate*part.split) && part.rate*part.split>=0)){
          for(const part of parts){
            this.targets(part.scope,()=>this.hit(u,part.hitKind,()=>this.damageBase([[metrics[part.basis],u.panel[part.basis]],["技能倍率",part.rate],["本段占比",part.split]]),
              s.name,{element:part.element||u.r.element,amp:multi,origin:"4.7 行为树分段 · "+(u.behavior?.entries[s.key]||s.key)+" · 技能 "+s.id+" Lv."+s.level}),roster);
          }
          did = true;
        }
      }
      if (!did && s.direct) {
        const d = s.direct;
        this.hit(u, kind, ()=>this.damageBase([[metrics[d.stat],u.panel[d.stat]],["技能表倍率",s.params[d.i]],["次数",d.n]]), s.name, { amp: multi,origin:"按技能表估算主目标 · 技能 "+s.id+" Lv."+s.level });
        did = true;
        u.notes.add("按主目标技能倍率估算：" + s.name);
      }
      if (!did && s.text.includes("伤害")) u.notes.add("未解析此技能的完整出伤：" + s.name);
      if(did){
        if(this.enemies){for(const [i,scope] of ['main','all','adjacent'].entries())if(s.stance[i])this.targets(scope,()=>this.toughness(u,s.stance[i],kind),roster);}
        else this.toughness(u, Math.max(0,...s.stance.slice(0,2)),kind);
      }
      return did;
    }
    resolve(u, tag, openingTarget) {
      this.bladeActionToken={};
      if(tag==='太卜 · 回天'){this.fuxuanRescue();return;}
      if(tag==='初霁的虹彩'){
        const pet=this.ica;
        if(!pet||!pet.charges||u.frozenTurns)return;
        pet.charges--;
        this.row(u,'初霁的虹彩 · 剩余 '+pet.charges+' 点',0,'heal','前台生命低于或等于阈值');
        pet.busy='rainbow';
        try{
          for(const v of this.u.filter(x=>x.side==='Front'))
            this.hyacineHeal(v,v.panel.hp*this.p(u,'SkillPC01',1),'暖阳之虹');
        }finally{pet.busy=false;}
        this.check();
        return;
      }
      if(tag==="渐冻寒潮"){
        const n=u.stormCount||0, a=this.lights.get(u.id).params, base=this.o.baseAttack;
        u.stormAccum-=base*(a[0]+n*a[2]);
        u.stormCount=n+1;
        const packet=base*(a[1]+n*a[3])/5;
        for(let i=0;i<5;i++){
          this.row(u,"渐冻寒潮 · 第 "+(i+1)+" 段",packet,"follow","主角光环");
          if(this.record)this.logs.at(-1).formula={factors:[["关卡基础攻击",base],["当前触发倍率",a[1]+n*a[3]],["五段均分",1/5]]};
        }
        this.updateLeader(u);
        this.queueStorm(u);
        return;
      }
      if (tag === "派发") {
        this.row(this.dancers[0], "梦境交织 · 共舞");
        for (const v of this.dancers) {
          if(!v.empowered)continue;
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
      const spentBefore=u.spent;
      const beforeShave=u.shaved||0;
      const natural = tag === "自然",
        forced = tag === "共舞",
        pet = tag === "召唤物行动",
        ult = tag === "终结技" || (forced && u === this.ach);
      if(this.cyrene && u!==this.cyrene){
        const c=this.cyrene;
        if(pet && u.r.path==="Memory" || !pet && c.future.delete(u.id)){
          this.addMemory(this.p(c,"SkillP01",0));c.contributors.add(u.id);
        }
        if(pet && u.side==="Back" && u.r.path==="Memory")this.addMemory(this.p(c,"SkillPC01",0));
      }
      if (natural) {
        u.turns++;
        if(this.set(u,106)){
          const p=this.db.sets[106].rules[1].params;
          if(u.hpFraction<=p[0]){this.heal(u,u,u.panel.hp*p[1]);LC.energy(u,p[2]);this.row(u,'铁卫 · 回合开始治疗与回能',0,'heal');}
        }
        if(u===this.blade&&u.side==='Front')u.bladeFree=Math.min(this.p(u,'SkillPC01',9),u.bladeFree+this.p(u,'SkillPC01',10));
        u.ticketAmp=0;
        const light=this.lights.get(u.id);
        if(light?.id===120901){
          const damage=u.panel.hp*light.params[1], blocked=Math.min(u.shield,damage);
          u.shield-=blocked;
          this.row(u,'风眼骑士 · 自伤 '+Math.round(damage)+'，护盾吸收 '+Math.round(blocked));
          this.consumeHP(u,(damage-blocked)/u.panel.hp,u);
        }
        if(this.native.size)F.start(this,u);
        if(this.navigator){
          const h=this.navigator;
          if(h.turns<(h.flagUntil||0))this.assists=Math.min(this.assistCap,this.assists+(h.cfg.eid>=2?2:1));
          if(u===h){h.beams=0;if(this.assists===this.assistCap)LC.energy(h,h.r.trial.talents.Point06.params[0]);}
          else if(u.r.traits.includes(100502))this.navigatorAssist(u);
        }
        if(u===this.emanator)this.addVow(this.p(this.aeon,"Skill02",4));
        if(u.dragonShield && u.turns>=u.dragonShieldUntil){u.shield=Math.max(0,u.shield-u.dragonShield);u.dragonShield=0;}
        if(u===this.drinker){this.sp=Math.min(this.spCap,this.sp+this.p(u,"SkillPC02",7));this.addScale(this.p(u,"SkillPC02",3));}
        LC.startTurn(this,u);
        if(u===this.feixiao) {
          if(u.turns>1 && !u.feixiaoFollow) this.feixiaoHalf++;
          u.feixiaoFollow=false;
        }
        if(u===this.anaxa && this.weak.size<this.p(u,"SkillP01",2)) u.energy+=u.r.trial.talents?.Point06?.params[1]||0;
        if (u===this.dahlia){
          this.dahliaLeft=this.p(u,"SkillP01",u.side==="Front"?2:6,1);
          if(u.side==="Front")this.field=u.turns<(u.flowerUntil||0);
        }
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
        free = forced || (!natural && tag!=="光环额外回合") || u.side === "Back";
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
          u.cfg.policy === "basic" || (u.cfg.policy === "auto" && (this.lights.get(u.id)?.id===100306 || !u.modes.Skill02 && !u.modes.Skill21));
        if (
          (natural || tag==='光环额外回合') &&
          u.side === "Front" &&
          (preferBasic || (this.sp < 1 && !(u===this.sparkle && u.freeSkill) && u !== this.serv && !(u === this.fly && u.cfg.eid >= 1)))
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
        if(u.mazeImplant){this.implant("Physical",u.mazeImplant);u.mazeImplant=0;}
        u.duel=true;u.duelUntil=u.turns+this.p(u,"Skill02",2);
        if(!free){this.sp=Math.max(0,this.sp-1);u.spent++;}
      }
      if(u===this.boothill && !ult && u.duel) {kind="basic";s=u.modes.Skill11;free=true;}
      if(u===this.drinker && !ult){
        kind="basic";free=true;const n=u.cfg.policy==="basic"?0:Math.floor(this.sp+this.scalesIL);
        u.ilCost=n;const used=Math.min(n,this.scalesIL);this.scalesIL-=used;this.sp-=n-used;u.spent+=n;
        if(!n)this.sp=Math.min(this.spCap,this.sp+1);
        if(n>=4)for(const v of this.coneUsers)if(v.coneId===23061){v.lc.royalUntil=(v.lc.finished||0)+v.coneParams[3];}
        s=u.modes[n>3?"Skill14":n?"Skill1"+n:"Skill01"];
      }
      if(u===this.cyrene && u.petHere){if(ult)s=u.modes.Skill31;else{kind="basic";free=true;s=u.modes.Skill11;}}
      if(u===this.navigator && kind==="skill" && u.turns<(u.flagUntil||0))free=true;
      if(u===this.iceBlade && !ult){kind="skill";s=u.modes.Skill21;free=true;}
      if(this.ica&&u===this.hyacine&&pet){kind='servant';s=u.modes.Skill01;}
      if(u===this.blade && u.side==="Front" && !ult && kind!=="follow" && u.turns<u.hellUntil){
        kind="basic";s=u.modes.Skill11;free=true;
      }
      if(u===this.fly)s=ult?u.modes.Skill32:kind==="basic"?u.modes.Skill11:u.modes.Skill21;
      if(u.nativeFront && !pet){
        const picked=F.select(this,u,kind,s,tag);kind=picked.kind;s=picked.skill;
        if(picked.free)free=true;
      }
      if (kind === "basic") {
        u.basics++;
        u.lastBasic = u.turns;
        if (!free) this.sp = Math.min(this.spCap, this.sp + 1);
      }
      if (kind === "skill" && tag !== "开场结界") {
        if(u===this.sparkle&&u.freeSkill&&!free){free=true;u.freeSkill=false;}
        u.skills++;
        u.turnLastSkill = u.turns;
        if (!free && u !== this.serv && !(u === this.fly && u.cfg.eid >= 1)) {
          this.sp = Math.max(0, this.sp - 1);
          u.spent++;
          u.sinceBasic = (u.sinceBasic || 0) + 1;
        }
      }
      if(this.sparkle&&u.spent>spentBefore)Support.spend(this,u,u.spent-spentBefore,LC);
      if(u.cfg.mod===353004 && u.spent>spentBefore){
        const a=this.db.gear[353004].params;
        const total=a[2]+a[3]+a[4]+((u.ticketCoins||0)<2?a[5]:0), roll=I.draw(this)*total;
        if(roll<a[2]+a[3])u.ticketAmp=(u.ticketAmp||0)+(roll<a[2]?a[0]:a[1]);
        else if(roll<a[2]+a[3]+a[4]){this.sp=Math.min(this.spCap,this.sp+a[6]);this.cast(u,'光环额外回合');}
        else {this.invest.coins++;u.ticketCoins=(u.ticketCoins||0)+1;}
        this.row(u,'战技点奖券 · '+(roll<a[2]+a[3]?'普攻及战技增幅':roll<a[2]+a[3]+a[4]?'战技点及额外回合':'获得金币'));
      }
      this.coneActor=u;u.lc.inAction=true;u.lc.applied=false;u.lc.contacted=false;
      if(this.set(u,115)&&(kind==='follow'||u===this.yunli&&ult)){u.dukeEnd=0;u.dukeStacks=0;}
      if(this.set(u,114)&&ult&&(LC.singleSupport(s)||/我方(?:全体|小队|前台)|队友/.test(s?.text||'')&& !/敌方/.test(s?.text||'')))
        this.relicParty('messengerEnd',this.db.sets[114].rules[1].params[1],u,'骇域漫游的信使');
      this.attackTargets=this.tribbie||this.dahlia?.cfg.eid>=1||this.counterKing||this.levels[200102]||this.forge||this.ranger?new Set():null;
      const baitAtStart=this.ranger&&this.enemies?this.selectBait():null;
      this.tribbieRecorded=0;
      LC.before(this,u,kind,pet);
      if(!pet&&this.heatSources.length)this.gearHeat(u);
      this.panels();
      u.casts[tag] = (u.casts[tag] || 0) + 1;
      const marked=openingTarget && [1412,1414].includes(u.aid)?openingTarget:null;
      this.row(u, tag + " · " + (s?.name || skillName[kind] || "行动")+(marked?" → "+marked.name:""),0,"",tag==="秘技插入战技"?"战技点消耗 0 · 自然行动条保留":"");
      if(u.nativeFront){
        attacked=F.action(this,u,s,kind,tag,marked);
      }else if (pet) {
        if(this.ica&&u===this.hyacine){
          this.icaAttack(u);
        }else if(u.aid===1407 && u.openingDragon){
          const breath=u.pet.Skill02, end=u.pet.SkillP04, trace=u.r.trial.talents.Point08.params;
          let charges=this.rank(u,2,0),n=0;
          while(u.openingDragon>0){
            const rate=breath.params[Math.min(3,1+n)];
            this.hit(u,"servant",()=>scaled("遐蝶生命上限",u.panel.hp,rate),breath.name,{bonus:trace[0]*Math.min(trace[1],n+1),trigger:"秘技死龙"});
            this.toughness(u,Math.max(...breath.stance),"servant");
            if(charges>0)charges--;else u.openingDragon=Math.max(0,u.openingDragon-breath.params[0]);
            n++;
          }
          const ratio=end.params[0]+this.summonPower()*(u.dragonSummons||1)*this.p(u,"SkillPC01",0);
          for(let i=0;i<end.params[1];i++){
            this.hit(u,"servant",()=>scaled("遐蝶生命上限",u.panel.hp,ratio),end.name,{trigger:"秘技死龙离场"});
            this.toughness(u,Math.max(...end.stance),"servant");
          }
          for(const v of this.u.filter(x=>x.side==="Front"))this.heal(u,v,u.panel.hp*end.params[2]+end.params[3]);
          this.dragonFieldPen=0;
          this.petDist.delete(u.id);LC.petLost(this,u);
        }else if(u.aid===1402 && u.garmentLayers!=null){
          const basic=u.pet.Skill01, talent=u.pet.SkillP01;
          this.hit(u,"servant",()=>scaled("衣匠继承攻击力",u.panel.atk,basic.params[0]),basic.name);
          this.toughness(u,Math.max(...basic.stance),"servant");
          u.garmentLayers=Math.min(talent.params[2],u.garmentLayers+1);
        }else if(u===this.warder){
          const v=this.dragonPartner, scale=u.dragonEmpowered?this.rank(u,2,0):1;
          const shield=(u.panel.atk*this.p(u,"SkillP01",0)+this.p(u,"SkillP01",1))*(u.dragonEmpowered?this.rank(u,2,1):1);
          for(const ally of this.u.filter(x=>x.side==="Front"))this.dragonShield(ally,shield);
          this.hit(u,"follow",()=>scaled("腾荒攻击力",u.panel.atk,this.p(u,"SkillP01",5)),"龙灵 · 物理伤害",{element:"Physical"});
          if(v)this.hit(v,"additional",()=>scaled("同袍攻击力",v.panel.atk,this.p(u,"SkillP01",6)*scale+(u.cfg.eid>=6?this.rank(u,6,2):0)),"龙灵 · 同袍附加",{trigger:u.name});
          u.dragonEmpowered=false;
        }else if(u===this.tune){
          const rate=u.side==="Back"?this.p(u,"Skill01",1):u.pet.Skill01.params[1];
          this.hit(u,"skill",()=>(scaled("晴空乐手生命上限",u.panel.hp*this.p(u,"SkillP01",0),rate*(1+this.rank(u,6,0)))),"晴空乐手 · 忆灵技");
          if(u.cfg.eid>=1){
            this.hit(u,"true",()=>(scaled("非真实伤害记录",this.tuneStore,this.rank(u,1,0)+this.atmosphere*this.rank(u,1,1))),"晴空乐手 · 星魂一");
            this.tuneStore*=1-this.rank(u,1,3);
          }
        } else if (u === this.jing) {
          const n = this.jingStacks;
          const [minHits, critDamage] = u.side==="Front" ? u.r.trial.talents.Point06.params : u.modes.SkillP01.params.slice(7,9);
          for (let j = 0; j < n; j++)
            this.hit(u, "follow", ()=>(this.damageBase([["攻击力",u.panel.atk],["SkillP01 参数 2",this.p(u, "SkillP01", 1)]])), "神君", {
              cd: n >= minHits ? critDamage : 0,
            });
          this.toughness(u, n * 5, "follow");
          this.jingStacks = this.p(u, "SkillP01", 3);
          this.advance(u,this.p(u,"SkillPC01",2),"召唤物行动",u);
          this.sp = Math.min(this.spCap, this.sp + this.p(u, "SkillPC01", 3));
        } else if (u === this.topaz) {
          if(u.numbyEnergy){LC.energy(u,u.numbyEnergy);u.numbyEnergy=0;}
          this.hit(
            u,
            "follow",
            ()=>(this.damageBase([["攻击力",u.panel.atk],["技能及状态倍率",this.p(u, "SkillP01", 1) + (u.enhancedPet ? this.p(u, "Skill03", 0) : 0)]])),
            "账账",
            { cd: u.enhancedPet ? this.p(u, "Skill03", 1) : 0 },
          );
          u.enhancedPet = Math.max(0, (u.enhancedPet || 0) - 1);
          this.toughness(u, 15, "follow");
        } else if (u === this.ling) {
          this.hit(u, "follow", ()=>(this.damageBase([["攻击力",u.panel.atk],["技能及状态倍率",this.p(u, "SkillP01", 1) + this.p(u, "SkillP01", 7)]])), "浮元");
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
              ()=>(this.damageBase([["生命上限",u.panel.hp],["SkillP01 参数 5",this.p(u, "SkillP01", 4)],["技能倍率",mv]])),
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
        if(this.night && u!==this.night && this.levels[200602]){
          const v=this.night, a=v.modes[v.side==='Front'?'SkillPC02':'SkillPC01'].params;
          const gain=a[0]+a[3]*this.summonPower();this.nightCharge+=gain;
          v.nightHealCharge=(v.nightHealCharge||0)+gain;
          while(v.nightHealCharge>=a[1]){
            v.nightHealCharge-=a[1];
            const pet=v.pet.SkillP01, hp=v.side==='Front'&&pet?v.panel.hp*pet.params[0]:v.panel.hp;
            for(const ally of this.u.filter(x=>x.side==='Front'))this.heal(v,ally,hp*a[2]);
          }
        }
        attacked = true;
      } else if(this.fuxuan===u&&ult){
        this.fuxuanUltimate(u,s);attacked=true;
      } else if(this.ica&&u===this.hyacine){
        this.hyacineSkill(u,s,ult);
      } else if(u===this.navigator){
        if(ult){this.navigatorUlt(u);attacked=true;}
        else if(kind==="skill" && u.turns>=(u.flagUntil||0)){u.flagUntil=u.turns+s.params[1];this.assists=this.assistCap;this.panels();}
        else if(kind==="skill"){this.navigatorAssist(u);attacked=true;}
        else attacked=this.simple(u,s,kind);
      } else if(u===this.cyrene){
        if(ult){
          const first=!u.petHere;
          u.memories=Math.max(0,u.memories-this.p(u,"SkillP01",first?3:4));u.petHere=true;
          if(first){
            LC.summon(this,u);for(const ally of this.u)if(ally!==u)this.fillUltimate(ally,'昔涟首次终结技');
            if(u.cfg.eid>=6)for(const ally of this.u)this.advance(ally,this.rank(u,6,0),"昔涟首次终结技",u);
          }
          this.panels();this.turnOrder.extra.push({u,tag:"德谬歌额外回合",automatic:false});u.story+=first?2:1;
          if(u.story>=u.pet.SkillCY14.params[1]){u.story=0;this.turnOrder.extra.push({u,tag:"德谬歌额外回合",automatic:true});}
        }else if(kind==="skill"){
          this.addMemory(s.params[2]);u.fieldUntil=u.turns+s.params[1];
        }else{
          this.addMemory(s.params[1]);
          this.hit(u,"basic",()=>scaled("昔涟生命上限",u.panel.hp,s.params[0]),s.name);
          this.toughness(u,s.stance[0],kind);
          if(u.petHere)this.targets("all",()=>{
            this.hit(u,"basic",()=>scaled("昔涟生命上限",u.panel.hp,s.params[2]),s.name+" · 群攻");
            this.toughness(u,s.stance[1],kind);
          });
          attacked=true;
        }
        this.renewFuture();
      } else if(u===this.aeon){
        if(ult){
          u.vow=Math.max(0,u.vow-s.params[0]);u.formUntil=u.turns+s.params[5];u.healVow=false;this.panels();
          this.ahaAdvance(s.params[4],s.name);
          this.joyHit(u,"ult",s.params[1],s.name);
          for(let i=0;i<s.params[2];i++)this.joyHit(u,"ult",s.params[3],s.name+" · 弹射");
          if(u.cfg.eid>=6 && !u.ahaFirst){this.addPunch(this.rank(u,6,1));this.ahaAdvance(1,"星神★阿哈星魂六");u.ahaFirst=true;}
        }else if(kind==="skill"){
          const v=this.supportTarget(u);if(v!==u)this.emanator=v;
          this.panels();this.joyHit(u,"follow",s.params[1],s.name);
          if(this.emanator){
            this.joyHit(this.emanator,"additional",u.r.trial.talents.Point06.params[0],"欢愉令使 · 附加",this.echo(this.emanator),{trigger:u.name});
            this.sp=Math.min(this.spCap,this.sp+u.r.trial.talents.Point06.params[2]);
          }
          this.addVow(this.p(u,"SkillP01",0));
        }else{this.joyHit(u,"basic",s.params[0],s.name);this.addVow(this.p(u,"SkillP01",0));}
        this.toughness(u,Math.max(0,...s.stance.slice(0,2)),kind);attacked=true;
      } else if(u===this.yao){
        if(ult){
          this.addPunch(s.params[0]);u.penUntil=u.turns+s.params[2];this.panels();this.ahaTurn(s.params[3]+this.rank(u,1,1),s.name,false);
        }else if(kind==="skill"){u.joyField=true;this.panels();}
        else {attacked=this.simple(u,s,kind);if(u.joyField)this.addPunch(this.p(u,"Skill02",1));}
      } else if(u.aid===8009 && ult){
        const v=this.supportTarget(u);
        this.addPunch(s.params[5]);
        if(v){
          v.mcJoyCd=s.params[0];v.mcJoyUntil=v.turns+s.params[1];this.panels();
          if(v.modes.Skill04){this.addEcho(v,s.params[3]);this.joySkill(v,s.params[4],s.name);}
          else this.advance(v,s.params[2],s.name,u);
        }
      } else if(u===this.summer){
        if(ult){this.addPunch(s.params[2]);u.heat=(u.heat||0)+s.params[1];u.waveUntil=u.turns+s.params[4];this.panels();}
        else if(kind==="skill"){this.addPunch(s.params[1]);u.heat=(u.heat||0)+s.params[2];u.partyTriggers=0;u.defUntil=u.turns+this.rank(u,4,1);}
        attacked=this.simple(u,s,kind);
        if(this.echo(u) && (ult||kind==="skill"))this.joyHit(u,kind,this.p(u,"SkillP01",ult?2:1),s.name+" · 附加欢愉");
      } else if(u===this.warder){
        const v=this.supportTarget(u);
        if(v){
          this.dragonPartner=v;
          if(!this.petDist.has(u.id))this.petDist.set(u.id,10000);
          for(const ally of this.u.filter(x=>x.side==="Front"))this.dragonShield(ally,u.panel.atk*s.params[0]+s.params[1]);
          this.panels();
        }
      } else if(u===this.drinker){
        const cost=ult?0:u.ilCost;
        const pro=u.behavior?.hits?.[s.key];
        const segments=cost>3?[.142,.142,.142,.142,.142,.142,.148].map(x=>x*(s.params[0]+(cost-3)*this.p(u,"SkillPC02",1))):
          pro?.map(([expr,split])=>paramExpression(u,expr)*split) || [s.params[0]/2,s.params[0]/2];
        let fervor=0;
        for(const [i,rate] of segments.entries()){
          if(!ult && cost>=2 && i>=3)u.roar=Math.min(this.p(u,"Skill02",1),(u.roar||0)+1);
          this.hit(u,kind,()=>scaled("饮月攻击力",u.panel.atk,rate),s.name+" · 第 "+(i+1)+" 段",{
            bonus:fervor*this.p(u,"SkillP01",0),cd:(u.roar||0)*this.p(u,"Skill02",0),
            pen:cost>=3?(u.dragonPen||0)*this.rank(u,6,0):0});
          fervor=Math.min(this.p(u,"SkillP01",1)+this.rank(u,1,0),fervor+(u.cfg.eid>=1?2:1));
        }
        this.toughness(u,Math.max(0,...s.stance.slice(0,2)),kind);
        if(!ult){
          if(cost>=3)u.dragonPen=0;
          if(u.cfg.eid<4 || u.roarEnd===u.turns){u.roar=0;u.roarEnd=null;}
          else if(u.roar)u.roarEnd=u.turns+1;
        }else{
          this.addScale(s.params[2]+this.p(u,"SkillPC02",0)+Number(u.cfg.eid>=2));
          if(u.cfg.eid>=2)this.advance(u,1,"饮月星魂二",u);
          if(this.warder?.cfg.eid>=1)this.sp=Math.min(this.spCap,this.sp+this.rank(this.warder,1,0));
          if(this.warder?.cfg.eid>=2 && this.petDist.has(this.warder.id)){this.advancePet(this.warder,1,"丹恒·腾荒星魂二");this.warder.dragonEmpowered=true;}
        }
        attacked=true;
      } else if(u===this.robin){
        if(ult){
          this.concerto=true;this.songDist=10000;this.songHaste=0;this.songHits=0;
          this.panels();
          for(const v of this.u)if(v!==u)this.advance(v,1,s.name,u);
        }else if(kind==="skill"){
          u.ariaUntil=u.turns+s.params[1];LC.energy(u,u.r.trial.talents.Point08.params[0]);this.panels();
        }else attacked=this.simple(u,s,kind);
      } else if(u===this.tune && kind==="skill"){
        if(!this.musicians){
          this.musicians=1;LC.energy(u,u.side==="Back"?this.tunePetParams()[10]:u.pet.SkillP03.params[0]);
          if(this.atmosphere>=this.p(u,"SkillP01",5))this.addAtmosphere(0);
        }else this.addAtmosphere(s.params[1]);
      } else if(u===this.tune && ult){
        const v=this.supportTarget(u);
        if(v && v!==u){
          this.advance(v,s.params[0],s.name,u);
          LC.energy(v,v.maxSP*s.params[2],true);v.guestUntil=v.turns+s.params[1];
        }
      } else if(u===this.iceBlade){
        const targets=this.u.filter(v=>v.side==="Front" && v!==u);
        const drain=this.p(u,"SkillP01",1),refund=this.p(u,"SkillPC01",4);
        for(const v of targets){
          const consumed=this.consumeHP(v,drain,u);
          if(consumed)this.heal(u,v,consumed*refund);
        }
        if(u.cfg.eid>=1)u.moonCritUntil=u.turns+1;
        this.panels();
        if(ult){
          this.hit(u,kind,()=>(scaled("生命上限",u.panel.hp,s.params[0])),s.name);
          u.moon=Math.min(this.p(u,"SkillP01",7)+(u.cfg.eid>=6?1:0),u.moon+s.params[1]);u.moonUlt=true;
        }else{
          this.skillRng=(Math.imul(1664525,this.skillRng)+1013904223)>>>0;
          const spent=this.skillRng/4294967296<s.params[3]?u.moon:Math.min(u.moon,s.params[2]+(u.side==="Back"?this.rank(u,6,0):0));
          u.moon-=spent;
          const bonus=u.side==="Front" && u.moonUlt?this.rank(u,2,0):0;
          this.hit(u,kind,()=>(scaled("生命上限",u.panel.hp,s.params[0]+spent*s.params[4]+(!u.moon && u.side==="Front"?s.params[5]:0))),s.name,{bonus});
          if(!u.moon && u.side==="Back")this.hit(u,kind,()=>(scaled("生命上限",u.panel.hp,s.params[5])),"朔望耗尽");
          if(u.side==="Front")LC.energy(u,u.r.trial.talents.Point07.params[1]);
          u.moonUlt=false;
        }
        if(u.cfg.eid>=1)this.hit(u,kind,()=>(scaled("生命上限",u.panel.hp,this.rank(u,1,1))),"镜流星魂一");
        this.toughness(u,Math.max(0,...s.stance.slice(0,2)),kind);
        if(!u.moon)this.enterMoon(u);
        attacked=true;
      } else if (u === this.dahlia) {
        if (tag === "开场结界" || (u.side==="Front" && kind==="skill")) {
          this.field = true;
          if(u.side==="Front")u.flowerUntil=u.turns+this.p(u,"Skill02",1);
          this.panels();
          attacked = this.simple(u, u.modes.Skill02, "skill");
        } else if (ult) {
          const count=this.livingCount(),duration=this.requiredParam(u,"Skill03",1);
          this.targets("all",()=>{
            this.setStatus(u,"败谢",duration);
            for(const ally of this.u)this.implant(ally.r.element,duration);
            this.hit(u,kind,()=>this.damageBase([["攻击力",u.panel.atk],["终结技倍率",s.params[0]],["存活目标均分",1/count]]),s.name);
            this.toughness(u,s.stance[1],kind);
          });
          attacked = true;
          applied = true;
        } else if(kind==="basic"){attacked=this.simple(u,s,kind);
        } else {
          if (u.cfg.eid >= 4)this.targets("all",()=>this.setStatus(u,"大丽花易伤",this.rank(u,4,1)));
          const n = this.requiredParam(u, "SkillP01", 1)+(u.side==="Front"?this.rank(u,4,2):0);
          this.dahliaFollow(u,n);
          u.energy += this.p(u, "Skill03", 3);
          if(u.side==="Front" && ++u.flowerFollows%2===0)this.sp=Math.min(this.spCap,this.sp+1);
          attacked = true;
          if (u.cfg.eid >= 6) {
            const lead = this.u.filter((x) => x.side === "Front").sort((a, b) => b.damage - a.damage)[0];
            if(u.side==="Front")for(const v of this.u)this.advance(v,this.rank(u,6,1),"大丽花星魂六",u);
            else if (lead) this.advance(lead,.2,"大丽花星魂六",u);
          }
        }
      } else if (u===this.feixiao) {
        if(ult) {
          const pc=u.modes.SkillPC01.params, history=u.history;
          const extra=(history>=pc[6]?pc[1]:0)+(history>=pc[8]?pc[2]:0);
          const amp=1+Math.floor(Math.max(0,history-pc[8])/pc[4])*pc[5];
          for(let i=0;i<this.p(u,"Skill03",2)+extra;i++){
            this.hit(u,"ult",()=>(this.damageBase([["攻击力",u.panel.atk],["技能及状态倍率",this.p(u,"Skill11",0)+this.p(u,"Skill11",1)],["独立系数",amp]])),"飞霄 · 终结技连段");
            this.toughness(u,5,"ult");
          }
          this.hit(u,"ult",()=>(this.damageBase([["攻击力",u.panel.atk],["Skill03 参数 1",this.p(u,"Skill03",0)],["独立系数",amp]])),"飞霄 · 终结技末段");
          u.history++;
        } else if(kind==="follow"){
          this.hit(u,"follow",()=>(this.damageBase([["攻击力",u.panel.atk],["SkillP01 参数 1",this.p(u,"SkillP01",0)]])),"雷狩");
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
            this.hit(u,kind,()=>(this.damageBase([["攻击力",u.panel.atk],["技能参数",s.params[0]]])),s.name,{bonus:s.params[2]});addWeak();
          }
          this.toughness(u,Math.max(0,...s.stance),kind);
          const pc=u.modes.SkillPC01.params;
          for(let i=0;i<Math.floor(u.history/pc[1]);i++) {
            this.skillRng=(Math.imul(this.skillRng,1664525)+1013904223)>>>0;
            this.hit(u,"skill",()=>(this.damageBase([["攻击力",u.panel.atk],["本段倍率",pc[2]]])),"魔术技巧",{element:elements[Math.floor(this.skillRng/4294967296*elements.length)]});
          }
          if(u.skills%pc[0]===0) u.history++;
        } else {this.simple(u,s,kind);addWeak();u.energy+=u.r.trial.talents?.Point06?.params[0]||0;}
        if(!ult && tag!=="质性揭露" && this.weak.size>=this.p(u,"SkillP01",2)) this.cast(u,"质性揭露");
        attacked=true;
      } else if(u===this.boothill) {
        if(ult){this.implant("Physical",s.params[2]);this.delayEnemy(10000*s.params[1]);}
        const enhanced=s===u.modes.Skill11;
        if(enhanced) {
          this.hit(u,"basic",()=>(this.damageBase([["攻击力",u.panel.atk],["技能参数",s.params[0]]])),s.name);
          this.toughness(u,Math.max(...s.stance)*(1+this.p(u,"SkillP01",3)),"basic");
          if(this.broken && u.history>0) {
            const top=Math.min(this.o.tough,Math.max(...s.stance)*this.p(u,"SkillP01",5));
            this.hit(u,"break",()=>(this.damageBase([["等级击破基数",3767.5535],["1 + 击破特攻",1+u.panel.be],["韧性修正",0.5+top/40],["固定系数",2],["技能及状态倍率",this.p(u,"SkillP01",Math.min(3,u.history)-1)]])),"优势口袋");
          }
          if(u.turns>=u.duelUntil)u.duel=false;
        } else this.simple(u,s,kind);
        attacked=true;
      } else if(u===this.embers && u.side==="Front") {
        if(ult) {
          u.transformed=true;u.extraLeft=this.p(u,"Skill03",3);this.advance(u,1,"白厄变身",u);u.ruin=this.p(u,"SkillP02",0)+(u.mazeRuin||0);u.mazeRuin=0;
          u.ownedPhysical=!this.weak.has("Physical");this.weak.add("Physical");
          this.prowlerDist=10000;
        } else if(u.transformed) {
          if(--u.extraLeft<=0) {
            this.hit(u,"ult",()=>(this.damageBase([["攻击力",u.panel.atk],["Skill03 参数 1",this.p(u,"Skill03",0)]])),"卡厄斯兰那 · 最后一击");
            if(u.ownedPhysical && !this.implants.has("Physical")) this.weak.delete("Physical");
            u.transformed=false;u.energy=u.r.trial.talents?.Point06?.params[0]||0;
          } else if(u.ruin>=4) {
            const p=u.modes.Skill22.params;
            this.hit(u,"skill",()=>(this.damageBase([["攻击力",u.panel.atk],["本段倍率",p[0]+p[1]*p[2]*p[3]]])),"支柱 · 死星天裁");u.ruin=0;
          } else {
            const p=u.modes.Skill11.params;this.hit(u,"basic",()=>(this.damageBase([["攻击力",u.panel.atk],["技能参数",p[0]]])),"创生 · 血棘渡亡");u.ruin+=p[2];
          }
          attacked=true;
        } else {attacked=this.simple(u,s,kind);if(kind==="skill")u.energy+=this.p(u,"Skill02",2);}
      } else if(u===this.xueyi && kind==="follow") {
        const p=u.modes.SkillP01.params;
        for(let i=0;i<6;i++)this.hit(u,"follow",()=>(this.damageBase([["攻击力",u.panel.atk],["技能参数",p[1]]])),"恶报 · 弹射");
        this.hit(u,"follow",()=>(this.damageBase([["攻击力",u.panel.atk],["技能参数",p[3]]])),"恶报 · 末段");
        this.toughness(u,Math.max(0,...u.modes.SkillP01.stance),"follow");attacked=true;
      } else if(u===this.yunli&&u.side==="Back"&&(ult||tag==="锋还追击")){
        Support.yunliStrike(this,u,ult);attacked=true;
      } else if(u===this.tribbie) {
        if(ult || kind==="follow") {
          Support.tribbieAttack(this,u,ult,LC);attacked=true;
        } else if(kind==="skill")u.oracleUntil=u.turns+this.p(u,"Skill02",1);
        else attacked=this.simple(u,s,kind);
      } else if(u===this.welt) {
        if(ult) {
          this.setStatus(this.welt,"失重",s.params[6]);this.weltDelayCount=0;
          if(this.chance(u,s.params[2],"STAT_Confine")) {this.setStatus(this.welt,"禁锢",1);this.imprisonSlow=s.params[3];this.delayEnemy(10000*s.params[1]);}
        }
        const count=kind==="skill"?5:1;
        for(let i=0;i<count;i++) {
          const slowed=["虚数减速","失重","禁锢"].some(n=>this.debuff.has(n));
          this.hit(u,kind,()=>(this.damageBase([["攻击力",u.panel.atk],["技能参数",s.params[0]]])),s.name);
          if(slowed)this.hit(u,kind,()=>(this.damageBase([["攻击力",u.panel.atk],["SkillP01 参数 1",this.p(u,"SkillP01",0)]])),"时空扭曲");
          if(kind==="skill" && this.chance(u,s.params[1]))this.setStatus(this.welt,"虚数减速",s.params[3]);
        }
        if(u.side==="Back" && kind==="skill")this.hit(u,kind,()=>(this.damageBase([["攻击力",u.panel.atk],["技能参数",s.params[0]],["技能参数",s.params[5]]])),"虚空断界 · 附加伤害");
        this.toughness(u,Math.max(0,...s.stance),kind);
        attacked=true;
      } else if(u===this.blade && u.side==="Front"){
        attacked=this.bladeAction(u,s,kind,tag);
      } else if(u===this.blade && u.side==="Back") {
        if(ult) {
          this.hit(u,kind,()=>(this.damageBase([["生命上限",u.panel.hp],["技能参数",s.params[0]+s.params[4]*Math.min(s.params[6],u.bladeLoss)]])),"大辟万死");
          u.bladeLoss=0;
        } else if(kind==="follow") {
          this.hit(u,"follow",()=>(this.damageBase([["生命上限",u.panel.hp],["SkillP01 参数 2",this.p(u,"SkillP01",1)]])),"倏忽恩赐");
          this.heal(u,u,u.panel.hp*this.p(u,"SkillP01",5));
        } else {
          const lost=Math.min(Math.max(0,u.hpFraction-1/u.panel.hp),this.p(u,"Skill11",0));
          this.consumeHP(u,lost,u);u.bladeLoss+=lost;u.bladeCharge++;
          this.hit(u,"basic",()=>(this.damageBase([["生命上限",u.panel.hp],["Skill11 参数 2",this.p(u,"Skill11",1)]])),"无间剑树");
          if(u.hpFraction<=.01){u.hpFraction=1;u.rebirth=(u.rebirth||0)+1;this.cast(u,"终结技",true);}
          if(u.bladeCharge>=this.p(u,"SkillP01",4)){u.bladeCharge=0;this.cast(u,"天赋追击");}
        }
        this.toughness(u,Math.max(0,...(s?.stance||[])),kind);attacked=true;
      } else if(u===this.myd && u.side==="Back") {
        const special=tag==="弑神登神", action=u.modes[special?"Skill22":"Skill21"],p=action.params;
        this.hit(u,"skill",()=>(this.damageBase([["生命上限",u.panel.hp],["技能参数",p[0]]])),action.name);this.toughness(u,Math.max(0,...action.stance),"skill");
        if(special) {this.heal(u,u,u.panel.hp*p[3]);u.mydSpecial=(u.mydSpecial||0)+1;}
        else {
          const lost=Math.min(Math.max(0,u.hpFraction-1/u.panel.hp),u.hpFraction*p[2]);
          this.consumeHP(u,lost,u);u.mydCharge=Math.min(200,u.mydCharge+lost*100*this.p(u,"SkillP01",5));
          if(u.mydCharge>=this.p(u,"Skill22",2)){u.mydCharge-=this.p(u,"Skill22",2);this.cast(u,"弑神登神");}
        }
        attacked=true;
      } else if(u===this.forge && u.side==="Back") {
        const action=ult?u.modes.Skill31:u.modes.Skill02,p=action.params;
        this.targets('all',()=>{
          this.hit(u,kind,()=>scaled("生命上限",u.panel.hp,p[0]),action.name);
          this.toughness(u,action.stance[1],kind);
        });
        if(!ult)for(let i=0;i<p[1];i++)this.withRandomLiving(this.enemies,()=>{
          this.hit(u,kind,()=>scaled("生命上限",u.panel.hp,p[2]),action.name+' · 弹射 '+(i+1));
          this.toughness(u,action.stance[0],kind);
        });
        attacked=true;
      } else if (u===this.ranger) {
        const talent=u.modes.SkillP01,enhanced=tag==='强化追击';
        const strike=(label,ratio,split=1)=>this.hit(u,kind,()=>this.damageBase([['攻击力',u.panel.atk],['技能倍率',ratio],['分段',split]]),label);
        if(kind==='follow'){
          const mult=talent.params[3],q=u.modes.Skill03.params;
          if(enhanced){
            this.targets('all',()=>strike('宿怨 · 追击',mult));
            let removed=0;
            while(this.rangerGreed>=q[2] && (!this.enemies||this.enemies.some(e=>e.hp>0))){
              this.rangerGreed-=q[2];removed+=q[2];
              for(let i=0;i<2;i++)this.targets('all',()=>strike('婪酣 · 额外伤害',q[3],.5));
            }
            if(u.cfg.eid>=2)this.addGreed(Math.floor(removed*this.rank(u,2,0)),'星魂二');
            for(const split of [.334,.333,.333])this.targets('all',()=>strike('宿怨 · 强化追击末段',mult,split));
            this.targets('all',()=>this.toughness(u,talent.stance[1]*2,kind));
          }else this.withBait(()=>{
            for(let i=0;i<10;i++)strike('宿怨 · 追击',mult,.1);
            this.toughness(u,talent.stance[0],kind);
          });
          this.addGreed(talent.params[4],'天赋追击');
        }else if(ult){
          for(let i=0;i<20;i++)this.targets('all',()=>strike(s.name,s.params[0],.05));
          this.targets('all',()=>this.toughness(u,s.stance[1],kind));
          this.addGreed(talent.params[9],'终结技');
          this.rangerCharge=Math.min(talent.params[1],this.rangerCharge+s.params[1]);
          this.cast(u,"强化追击");
        }else{
          this.bait=this.target;this.baitPhase=this.target?.phase;
          for(const split of [.6,.4])strike(s.name,s.params[0],split);
          strike(s.name+' · 饲饵',s.params[2]);
          this.toughness(u,s.stance[0],kind);
          this.addGreed(talent.params[8],'战技');
        }
        attacked=true;
      } else if (u===this.jade && kind==="follow") {
        this.hit(u,"follow",()=>(this.damageBase([["攻击力",u.panel.atk],["技能及状态倍率",this.p(u,"SkillP01",1)+(u.jadeEnhanced?this.p(u,"Skill03",1):0)]])),"剔烁之牙");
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
          this.hit(u,"basic",()=>(this.damageBase([["攻击力",u.panel.atk],["技能参数",p[0]]])),"三月七 · 强化普攻");
          if(master) this.hit(u,"basic",()=>(this.damageBase([["攻击力",u.panel.atk],["Skill02 参数 4",this.p(u,"Skill02",3)]])),"师父属性附加伤害",{element:master.r.element});
        }
        if(master) master.marchUntil=master.turns+p[7];
        this.toughness(u,Math.max(0,...u.modes.Skill11.stance)*(master?1+this.p(u,"Skill02",4):1),kind);
        attacked=true;
      } else if (u === this.fly) {
        const mv = ult
          ? this.p(u, "Skill32", 1) + this.p(u, "Skill32", 0) * u.panel.be
          : kind === "basic"
            ? this.p(u, "Skill11", 0)
            : this.p(u, "Skill21", 0) +
              this.p(u, "Skill21", 4) * Math.min(this.requiredParam(u, "Skill21", 6), u.panel.be);
        const scope=ult?'all':kind==='basic'?'main':'blast';
        const roster=this.enemies?.filter(e=>e.hp>0);
        const struck=new Set();
        if(this.enemies)this.heal(u,u,u.panel.hp*(ult?s.params[2]:kind==='basic'?s.params[1]:.25));
        if(kind!=="basic")this.targets(scope,()=>this.implant("Fire",2));
        const bonusStance=Math.floor(u.panel.speed/this.requiredParam(u,"SkillPC01",0))*this.requiredParam(u,"SkillPC01",1);
        const attackStance=new Map();
        for (const frac of ult ? [0.4, 0.6] : [0.15, 0.15, 0.15, 0.15, 0.4]) {
          this.targets(scope,main=>{
            if(this.target)struck.add(this.target);
            const ratio=!ult&&!main?s.params[1]+s.params[5]*Math.min(s.params[6],u.panel.be):mv;
            this.hit(u,kind,()=>this.damageBase([["技能倍率",ratio],["伤害占比",frac],["攻击力",u.panel.atk]]),s?.name||"完全燃烧");
            this.toughness(u,(s.stance[ult?1:main?0:2]+bonusStance)*frac,kind,false,0,attackStance);
          },roster);
        }
        this.targets(scope,()=>{
          const effective=attackStance.get(this.target);
          if(effective)this.superBreak(u,kind,effective);
        },roster);
        if(!ult && [...struck].some(e=>e.hp<=0))this.fireflyExtra(u,"强化普攻或战技 · 致命命中");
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
          this.hit(u, kind, ()=>(this.damageBase([["攻击力",u.panel.atk],["技能参数",p[0]]])), "啼泽雨斩", hitOpts);
          if (rm) {
            u.thunder = Math.min(trace[2] || 0, (u.turns < (u.thunderUntil || 0) ? u.thunder || 0 : 0) + 1);
            u.thunderUntil = u.turns + (trace[1] || 0);
            this.targets("all",()=>this.hit(u, kind, ()=>(this.damageBase([["攻击力",u.panel.atk],["本段倍率",Math.min(p[4], p[1] * (1 + rm))]])), "集真赤", hitOpts));
          }
          left -= rm;
        }
        this.targets("all",()=>this.hit(u, kind, ()=>(this.damageBase([["攻击力",u.panel.atk],["技能参数",p[2]]])), "黄泉返渡", hitOpts));
        for (let j = 0; j < (trace[3] || 0); j++) this.hit(u, kind, ()=>(this.damageBase([["攻击力",u.panel.atk],["本段倍率",trace[4]]])), "雷心", hitOpts);
        this.toughness(u, 20 + 5 * Math.min(3, Math.ceil(knots / 3)), kind);
        if(u.mazeKnots){this.charge+=u.mazeKnots;this.crimson+=u.mazeKnots;u.mazeKnots=0;}
        attacked = true;
      } else if (u === this.swan && u.side === "Back") {
        if (forced || kind === "follow") {
          if (!forced) this.memory -= this.requiredParam(u, "SkillPC01", 0);
          if (forced) this.setStatus(this.swan,"共舞易伤", 2);
          this.hit(u, "follow", ()=>(this.damageBase([["攻击力",u.panel.atk],["SkillPC01 参数 2",this.p(u, "SkillPC01", 1)]])), "归忆追击");
          this.swanArc += Math.floor(this.swanArc * this.p(u, "SkillPC01", 2));
          this.detonate(this.p(u, "SkillPC01", 3), "黑天鹅追击", "Wind");
          this.toughness(u, 20, "follow");
        } else {
          this.simple(u, u.modes.Skill02, "skill");
          this.memory++;
          this.setStatus(this.swan,"天鹅减防", 3);
        }
        if (this.chance(u, this.requiredParam(u, "SkillP01", 9))) {
          this.swanArc += this.requiredParam(u, "SkillP01", 11);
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
        if ((kind === "follow" || ult) && this.chance(u, 1,"STAT_DOT_Electric")) {
          this.applyDot(
            u,
            "触电",
            this.requiredParam(u, "Skill03", 3) + (u.cfg.eid >= 6 ? 1.56 : 0),
            "Thunder",
            u.cfg.eid >= 6 ? 3 : 2,
          );
          applied = attacked = true;
        }
        if (ult || kind === "follow" || kind === "skill")
          this.detonate(
            ult ? this.requiredParam(u, "Skill03", 4) : kind === "follow" ? 0.8 : this.requiredParam(u, "Skill02", 1),
            "卡芙卡" + skillName[kind],
          );
        if (ult || natural) this.kafkaLeft = Math.min(2, this.kafkaLeft + 1);
        if (kind === "follow") u.energy += 10;
      } else if (u === this.serv) {
        attacked = this.simple(u, s, kind);
        if (kind === "skill") {
          if (this.chance(u, this.p(u, "Skill02", 2),"STAT_DOT_Electric")) {
            this.applyDot(u, "触电", this.p(u, "Skill02", 4), "Thunder", 2);
            applied = true;
          }
          for (let i = 0; i < this.scales; i++)
            this.hit(u, "dot", ()=>(this.damageBase([["攻击力",u.panel.atk],["Skill02 参数 6",this.p(u, "Skill02", 5)]])), "磁流音阶");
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
          this.hit(u, "skill", ()=>(this.damageBase([["攻击力",u.panel.atk],["SkillP01 参数 1",this.p(u, "SkillP01", 0)]])), "燃情和弦");
      } else if((u.aid===1306 || u.aid===1313) && (kind==="skill" || ult)){
        const v=this.supportTarget(u),p=s?.params||[];
        if(u.aid===1313 && u.sundayTechnique && (kind==="skill" || ult) && v){
          T.buff(v,"AllDamageTypeAddedRatio",this.p(u,"SkillMaze",0),this.p(u,"SkillMaze",1));u.sundayTechnique=false;
        }
        if(u===this.sparkle){
          Support.sparkleAction(this,u,v,kind,LC);
        }else if(v && kind==="skill"){
          if(v.r.path!=="Shaman"){this.advance(v,1,s.name,u);if(this.petDist.has(v.id))this.advancePet(v,1,s.name);}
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
          this.hit(u, "basic", ()=>(this.damageBase([["忆灵生命上限",petHP],["本段倍率",p[0] + Math.floor(this.nightCharge / p[2]) * p[1]]])), "长夜 · 追忆");
          this.nightCharge += this.p(u, "SkillP01", 1);
          if (this.nightCharge >= this.p(u, "SkillP01", 2)) {
            this.hit(u, "basic", ()=>(this.damageBase([["忆灵生命上限",petHP],["忆质",this.nightCharge],["Skill11 参数 1",this.p(u, "Skill11", 0)]])), "长夜 · 迷梦");
            this.nightCharge = 0;
            this.darkTurns = Infinity;
          }
          attacked = true;
        } else if (kind === "basic") attacked = this.simple(u, s, kind);
        else {
          if (!this.petDist.has(u.id)) {this.advancePet(u,1,s.name);LC.summon(this,u);}
          if (ult) {
            this.darkTurns = this.p(u, "Skill03", 1);
            this.hit(
              u,
              "ult",
              ()=>(this.damageBase([["生命上限",u.panel.hp],["SkillP01 参数 5",this.p(u, "SkillP01", 4)],["Skill03 参数 1",this.p(u, "Skill03", 0)]])),
              "晚安，全世界无眠",
            );
            attacked = true;
          } else
            this.nightCharge +=
              this.p(u, "Skill02", 2) + this.p(u, "SkillP01", 0) + (this.darkTurns ? this.p(u, "Skill02", 4) : 0);
          if (this.nightCharge >= this.p(u, "SkillP01", 5)) this.advancePet(u,1,"长夜月充能");
        }
      } else if (u.aid === 1408 && u.side === "Back") {
        const p = s.params;
        this.hit(u, "skill", ()=>(this.damageBase([["攻击力",u.panel.atk],["本段倍率",p[1] * p[2] * p[3] + p[0]]])), s.name);
        attacked = true;
      } else if (u.aid === 1317 && u.side === "Back") {
        this.hit(u, "basic", ()=>(this.damageBase([["攻击力",u.panel.atk],["技能参数",s.params[0] * 2 + s.params[2]]])), s.name);
        this.toughness(u, 20, "basic");
        attacked = true;
      } else if(u===this.pam && ult){
        const count=this.livingCount();
        this.targets("all",()=>{
          this.hit(u,kind,()=>scaled("攻击力",u.panel.atk,s.params[0]),s.name);
          this.toughness(u,s.stance[1],kind);
        });
        const stored=this.pamStore;
        const rate=this.p(u,"SkillP01",0)+sum(this.list(u,"353201"),g=>g.params[1]);
        this.targets("all",()=>this.hit(u,"true",()=>this.damageBase([
          ["有效非真实伤害记录",stored],["天赋与改件倍率",rate],["目标均分",1/count]
        ]),"帕姆王记录释放"));
        this.pamStore=0;
        attacked=true;
      } else {
        attacked = this.simple(u, s, kind);
        if (u === this.gui && attacked && this.chance(u, this.requiredParam(u, "SkillPC01", 0))) {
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
        if(u===this.pam && attacked)this.targets("all",()=>this.setStatus(u,"帕姆易伤",s.params[2]));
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
        if(u.perpetualReady)u.perpetualReady=false;
        else
          for (const g of this.list(u, "0808")) {
            u.perpetual = (u.perpetual || 0) + 1;
            if (u.perpetual >= g.params[0]) {
              u.perpetual = 0;
              this.fillUltimate(u,g.name,true);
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
          this.advancePet(u,1,s.name);
        } else if (kind === "skill")
          this.advancePet(u,this.p(u,"Skill02",3),s.name);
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
        (this.energyActivations||0)<1+(this.strategies.get(240601)?.[1]||0) &&
        ++this.energyCount >= this.levels[200902].params[0]
      ) {
        this.energyActive = true;
        this.energyActivations=(this.energyActivations||0)+1;this.energyCount=0;
        this.row(null,'能量羁绊 · 第 '+this.energyActivations+' 次激活');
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
      if (!ult && ["skill", "basic"].includes(kind) && u !== this.fly && !(u===this.blade&&u.side==='Front') && !(this.ica&&u===this.hyacine) && tag !== "开场结界")
        if (u.side==="Back" || !specialResources.has(u.aid))
          u.energy += (u.side === "Back" && s?.sp ? s.sp : kind === "basic" ? 20 : 30) * u.panel.err;
      if(u===this.sparkle&&kind==="basic")Support.sparkleAction(this,u,null,kind,LC);
      if (ult) for (const g of this.list(u, "010602")) this.sp = Math.min(this.spCap, this.sp + g.params[3]);
      if (ult && this.set(u, 110)) this.advance(u,.25,this.db.sets[110].name,u);
      if(this.native.size)F.after(this,u,kind,attacked,tag);
      if (attacked) {
        if(this.ica&&u.side==='Front'&&this.hyacine.cfg.eid>=1){
          const h=this.hyacine;
          this.hyacineHeal(u,h.panel.hp*this.rank(h,1,1),'雨后晴空 · 星魂一');
        }
        u.affixMisfire=false;
        if(this.affixes.has(4001) && (this.affixAttacks=(this.affixAttacks||0)+1)%this.affixes.get(4001)[0]===0)E.setDistance(this,this.target,0,'敌方词条 4001');
        if(this.affixes.has(4003)&&u.energy<u.maxSP && (u.side==='Back'||!specialResources.has(u.aid)))u.energy=Math.max(0,u.energy-this.affixes.get(4003)[0]);
        const l=this.lights.get(u.id);
        if(l?.id===100204){this.lightFragile=Math.max(this.lightFragile||0,l.params[0]);this.debuff.set('脆弱',Infinity);}
        if(u===this.stitched){
          this.hit(u,"additional",()=>scaled("阿格莱雅攻击力",u.panel.atk,this.p(u,"SkillP01",0)),"间隙织线");
          if(u.cfg.eid>=1)LC.energy(u,this.rank(u,1,1));
        }
        if(this.cyrene?.poems.has(u.id) && u===this.hys){
          const p=this.cyrene.pet.SkillCY10.params;
          if(u.warmCurrent){LC.energy(u,p[3],true);u.warmCurrent=false;}
          if(["basic","skill"].includes(kind))this.detonate(p[kind==="basic"?1:2],"献予「海洋」之诗");
        }
        if(this.yao && this.echo(this.yao)>0)this.joyHit(u,"additional",this.p(this.yao,"SkillP01",0),"大吉大利",this.echo(this.yao),{minElation:this.yao.panel.elation,trigger:this.yao.name});
        if(u.pearlRate){this.joyHit(u,"additional",u.pearlRate,"真珠 · 对应属性欢愉伤害");u.pearlRate=0;}
        if(this.summer){
          const v=this.summer;
          this.addEcho(v,this.p(v,"SkillPC02",1));this.addPunch(this.p(v,"SkillPC02",3));
          if(v!==u){
            const a=v.r.trial.talents.Point08.params, party=(v.partyTriggers||0)<a[4];
            v.heat=(v.heat||0)+this.p(v,"SkillP01",5)+(party?a[3]:0);this.addPunch(this.p(v,"SkillP01",6));
            if(party){v.partyTriggers=(v.partyTriggers||0)+1;for(const ally of this.u)ally.summerCdUntil=ally.turns+a[2];}
          }
          v.heat=Math.min(this.rank(v,2,0)||this.p(v,"SkillP01",3),v.heat||0);
          const thresholds=Math.min(v.cfg.eid>=2?5:v.cfg.eid>=1?3:1,Math.floor(v.heat/this.p(v,"SkillP01",0)));
          while((v.heatTriggers||0)<thresholds){v.heatTriggers=(v.heatTriggers||0)+1;this.joySkill(v,this.p(v,"SkillP01",4),"热意触发");v.upgradeJoy=true;}
        }
        if(u.aid===8009 && kind==="skill")this.addEcho(u,s.params[1]);
        if(u===this.dragonPartner && this.petDist.has(this.warder.id))this.advancePet(this.warder,this.p(this.warder,"Skill02",6),"丹恒·腾荒战技");
        if(this.dahlia?.cfg.eid>=1&&this.attackTargets)this.targets("all",()=>{
          const owner=this.target||this;
          if(!this.attackTargets.has(this.target)||owner.flowerShaved||this.teamShield||E.weaknessProtected(this.target,u.r.element))return;
          owner.flowerShaved=true;
          const points=cap(this.o.tough*this.rank(this.dahlia,1,0),this.rank(this.dahlia,1,1),this.rank(this.dahlia,1,2));
          this.row(u,"大丽花星魂一 · 固定削韧 "+points,0,"stance",this.target?.name||"木桩");
          this.toughness(u,points,kind,true,1);
        });
        if(this.tune && (this.tune.side==="Front" || u.side==="Front"))
          this.addAtmosphere(1+(u.turns<(u.guestUntil||0)?this.p(this.tune,"Skill03",1):0));
        if(this.robin){
          const v=this.robin;
          LC.energy(v,this.p(v,"SkillP01",1)+this.rank(v,2,1));
          if(this.concerto){
            if(v.energy>=v.maxSP)this.songHaste=Math.min(this.songHaste+this.p(v,"Skill03",6),99*this.p(v,"Skill03",6));
            else LC.energy(v,this.p(v,"Skill03",7));
            const cd=this.p(v,"Skill03",5)+(this.songHits<this.rank(v,6,0)?this.rank(v,6,1):0);
            this.songHits++;
            this.hit(v,"additional",()=>(scaled("知更鸟攻击力",v.panel.atk,this.p(v,"Skill03",3))),"协奏 · 物理附加伤害",{fixedCrit:this.p(v,"Skill03",4),fixedCD:cd,trigger:u.name});
          }
        }
        if(this.tribbie)Support.afterAttack(this,u,kind,LC);
        if(this.xueyi && !(u===this.xueyi && kind==="follow")) {
          const v=this.xueyi,shaved=(u.shaved||0)-beforeShave;
          v.karma=(v.karma||0)+(u===v?Math.ceil(shaved/10):1+Number(shaved>0));
          if(v.karma>=this.p(v,"SkillP01",0)){v.karma=0;this.cast(v,"恶报追击",true);}
        }
        if(this.welt && this.debuff.has("失重")){
          if((this.weltDelayCount||0)<this.p(this.welt,"Skill03",5)){
            this.delayEnemy(10000*this.p(this.welt,"Skill03",4));this.weltDelayCount=(this.weltDelayCount||0)+1;
          }
          if(this.welt.side==="Back"){
            u.weltStacks=Math.min(this.p(this.welt,"SkillP01",4),(u.turns<(u.weltUntil||0)?u.weltStacks:0)+1);
            u.weltUntil=u.turns+this.p(this.welt,"SkillP01",5);
          }
        }
        if(this.fugue?.side==="Back" && this.chance(this.fugue,this.p(this.fugue,"Skill02",2)))this.setStatus(this.fugue,"狐祈减防",this.p(this.fugue,"Skill02",4));
        if(this.forge && u===this.tempered) {
          const v=this.forge,base=this.p(v,"SkillPC01",2)+this.gearCount*this.p(v,"SkillPC01",3);
          this.withRandomLiving(this.attackTargets,()=>this.hit(v,"additional",()=>(this.damageBase([["千冶·刃生命上限",v.panel.hp],["淬刀倍率（基础 + 每件 × 队伍装备数）",base]])),"淬刀附加伤害",{element:u.r.element,trigger:u.name}));
        }
        if(this.forge?.side==="Back") {
          const v=this.forge;
          v.forgeCharge=(v.forgeCharge||0)+1;
          if(v.forgeCharge>=this.p(v,"SkillP01",0)){
            v.forgeCharge-=this.p(v,"SkillP01",0);
            v.energy=Math.min(v.maxSP,v.energy+this.p(v,"SkillP01",1));this.cast(v,"千冶追击");
          }
        }
        if(this.yunli?.side==="Back" && u!==this.yunli)Support.yunliEnergy(this,u,LC);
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
        if (this.ranger && u.side==="Front" && (!this.enemies||this.attackTargets.has(baitAtStart))) {
          const v=this.ranger;
          v.energy=Math.min(v.maxSP,v.energy+this.p(v,"SkillP01",6));
          if(this.rangerCharge>=1) {this.rangerCharge--;this.cast(v,"天赋追击");}
        }
        if(this.jade) {
          const v=this.jade, debtor=this.chosen.get(v.id);
          if(u===v && ult) v.jadeEnhanced=this.p(v,"Skill03",2);
          if(u===debtor) this.hit(v,"skill",()=>(this.damageBase([["攻击力",v.panel.atk],["Skill02 参数 3",this.p(v,"Skill02",2)]])),"收债人附加伤害");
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
          this.hit(u,"true",()=>(this.damageBase([["主输出累计伤害",this.damageLeader.damage],["策略倍率",this.strategies.get(350501)[2]]])),"榜样的力量·彩",{trigger:"攻击后"});
        u.firstHit = true;
        if (this.weak.has("Fire")) u.turnLastFire = u.turns;
        if (this.topaz && !(pet && u === this.topaz) && (kind === "follow" || this.topaz.enhancedPet))
          this.advancePet(this.topaz,.5,"账账行动提前");
        if (u.coneId === 21015 && !this.debuff.has("攻陷") && this.chance(u, u.coneParams[0])) {
          this.ensnare = u.coneParams[1];
          this.setStatus(u,"攻陷", u.coneParams[2]);applied=true;
        }
        if (this.swan?.cfg.eid >= 6 && u !== this.swan && this.chance(this.swan, 0.65)){
          if(this.swan.nativeFront)F.nativeArcana(this,this.swan,1);
          else this.swanArc+=2;
        }
        if (u !== this.hys) applied = this.hysApply() || applied;
        for (const g of [...this.list(u, "0104"), ...this.list(u, "0708")]) {
          const active = this.debuff.has("脆弱") ? Math.max(this.firewall, this.fragile || 0) : 0;
          if (g.params[2] > active) {
            this.fragile = g.params[2];
            this.debuff.set("脆弱", g.params[3]);
          }
          applied = true;
        }
        for (const g of this.list(u, "200102")) this.hit(u, "skill", ()=>(this.damageBase([["攻击力",u.panel.atk],["装备倍率",g.params[0]]])), "追击星徽附加");
        for (const g of this.list(u, "200202")) {
          this.applyDot(u, "冻伤", g.params[0], "Ice", Infinity);
          applied = true;
        }
        if (this.list(u, "0507").length && u.lastTrueTurn !== u.turns) {
          u.lastTrueTurn = u.turns;
          for (const g of this.list(u, "0507")) this.hit(u, "true", ()=>(this.damageBase([["木桩生命上限",this.o.hp],["装备倍率",g.params.at(-1)]])), "物质分解液");
          const a=this.strategies.get(331801);
          if(a)for(const g of this.list(u,"0507"))for(let i=0;i<a[2];i++)
            this.hit(u,'true',()=>this.damageBase([['木桩生命上限',this.o.hp],['分解万物倍率',a[this.o.enemyType==='boss'?1:0]]]),'分解万物');
        }
      }
      this.statsDirty=true;
      if(this.enemies)E.pamEnd(this,u,kind,attacked,pet);
      applied=LC.after(this,u,kind,attacked,applied,pet,natural,s,marked);
      if(attacked&&this.set(u,132)&&(u===this.forge || u===this.ranger || applied&&LC.defDown(this)))
        this.relicParty('forgeSetEnd',this.db.sets[132].rules[1].params[1],u,'助燃');
      if(applied)this.deconstruct(u);
      const actionLight=this.lights.get(u.id);
      if(!pet && actionLight?.id===100206){
        const targets=marked?[marked]:LC.singleSupport(s)?[this.supportTarget(u)]:/我方(?:前台)?全体/.test(s?.text||'')?this.u.filter(v=>v.side==='Front'):[];
        for(const v of targets.filter(Boolean)){
          (v.confidence??=new Map()).set(u.id,{end:(v.lc.finished||0)+actionLight.params[2],power:actionLight.params[0],reduce:actionLight.params[1]});
        }
      }
      if(!pet && kind==='basic' && actionLight?.id===100306){
        u.lightBasics=(u.lightBasics||0)+1;
        if(tag!=='光环额外回合'){
          u.lightCombo=(u.lightCombo||0)+actionLight.params[0];
          if(I.draw(this)<u.lightCombo){u.lightCombo=0;this.cast(u,'光环额外回合');}
        }
      }
      this.recoverLight(u);
      this.afterTraits(u,attacked);
      this.coneActor=null;this.attackTargets=null;
      if (this.dotVersion > beforeDot && this.thorn) {
        this.thornCount++;
        this.thornDist = Math.max(0, this.thornDist - 10000 * this.thorn[4]);
        if(this.thorn[4]>0)this.turnOrder.distance("thorn",this.thornDist,"深红荆棘拉条");
      }
      if (applied) u.lastDebuff = u.turns;
      if (this.ach && !(u === this.ach && ult)) {
        const n = +(u === this.ach && kind === "skill") + (applied ? 1 : 0);
        this.charge = Math.min(9, this.charge + n);
        this.crimson += n;
      }
      if (attacked && u !== this.dahlia && (this.field || this.dahlia?.side==="Front") && this.dahliaLeft > 0) {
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
          for (const ally of this.u.filter((x) => x.side === "Front")) this.shieldAlly(u,ally,u.panel.hp*g.params[2]);
      u.energy = cap(u.energy, 0, u.maxSP || 0);
      if(ult) {
        if(this.navigator?.protocol && u!==this.navigator){
          const h=this.navigator;h.allyUlts=(h.allyUlts||0)+1;
          if(h.allyUlts>=this.p(h,"Skill52",8)-this.rank(h,1,0)){h.allyUlts=0;this.navigatorAssist(h,true);}
        }
        const light=this.lights.get(u.id);
        if(light?.id===100900 && (u.extended||0)<light.params[1]){
          u.extended=(u.extended||0)+1;
          if(this.enemies){
            if(this.fieldClock!=null){this.fieldClock+=light.params[0];this.o.av=Math.min(this.avLimit,this.fieldClock);}
          }else if(this.invest.extendClock)this.o.av+=light.params[0];
          this.row(u,'黑洞引力 · 倒计时延后 '+light.params[0]+' AV');
        }
        if(u===this.hys && this.garden[503])LC.energy(u,this.garden[503][1],true);
        if(light?.id===100301)for(let i=0;i<light.params[0]+(u.finishedUlts||0);i++)
          this.hit(u,"follow",()=>(this.damageBase([["攻击力",u.panel.atk],["主角光环倍率",light.params[1]]])),"终结火铳",{element:"Fire",trigger:"终结技"});
        if(u===this.tribbie&&u.cfg.eid>=6)this.cast(u,"星魂六 · 天赋追击");
        if(this.tribbie && u.side==="Front" && u!==this.tribbie && !this.tribbieUsed.has(u.id)){
          this.tribbieUsed.add(u.id);this.cast(this.tribbie,"天赋追击");
        }
        u.finishedUlts=(u.finishedUlts||0)+1;
        if(!specialResources.has(u.aid)) for(const g of this.list(u,"0508"))u.energy=Math.min(u.maxSP,u.energy+g.params[3]*u.panel.err);
      }
      if(this.drinker){
        if(u!==this.drinker && ult)this.drinker.dragonPen=Math.min(this.rank(this.drinker,6,1),(this.drinker.dragonPen||0)+1);
        this.skillRng=(Math.imul(1664525,this.skillRng)+1013904223)>>>0;
        if(this.skillRng/4294967296<this.p(this.drinker,"SkillPC02",4))this.addScale(1);
      }
      const dragonTier=this.levels[300102]?.params;
      if(dragonTier && (u===this.drinker || u===this.warder || u===this.native.get(1414))){
        this.dragonCharge+=dragonTier[u===this.drinker?3:pet?5:4];
        if(this.dragonCharge>=dragonTier[0]){
          this.dragonCharge-=dragonTier[0];
          const multiplier=this.drinker && (this.drinker.cfg.dragonTrait||200602)===200602?1+this.p(this.drinker,"SkillPC01",0):1;
          for(const [i,element] of [[1,"Imaginary"],[2,"Physical"]]){
            const parts=[["关卡基础攻击",this.o.baseAttack],["羁绊倍率",dragonTier[i]],["召唤分支",multiplier]];
            this.neutral(product(parts),"双龙吟 · 合击",element,u.name,false,"双龙吟",parts);
          }
          for(const a of this.u.filter(v=>v.side==="Front"))this.shieldAlly(u,a,a.panel.hp*dragonTier[6]*(multiplier>1?1+this.p(this.drinker,"SkillPC01",1):1));
        }
      }
      if(natural){u.lc.finished=(u.lc.finished||0)+1;if(u.coneId===23031)u.lc.beam=Math.max(0,(u.lc.beam||0)-1);}
      if(natural && this.sparkleSp){const refill=Math.min(this.sparkleSp,this.spCap-this.sp);this.sp+=refill;this.sparkleSp-=refill;}
      if(!pet)u.lightActions=(u.lightActions||0)+1;
      if(!pet && actionLight?.id===110301 && u.lightActions%actionLight.params[0]===0)this.advance(u,actionLight.params[1],'逐日',u);
      if(!pet && u.traits.has(400102)&&u.traits.has(200102) && I.draw(this)<this.levels[400102].params[0])this.advance(u,1,'连携追击',u);
      if(this.cloud && !pet && u.traits.has(100702) && this.cloud[2]>0){
        this.cloudDist=Math.max(0,this.cloudDist-10000*this.cloud[2]);
        this.turnOrder.distance("cloud",this.cloudDist,"五骁连携拉条");
      }
      if(u===this.hanya) {
        if(kind==="skill") {this.burden=this.p(u,"Skill02",1);this.burdenHits=0;this.setStatus(this.hanya,"寒鸦易伤",this.p(u,"Skill02",4));}
        if(ult) for(const ally of this.u) {
          ally.hanyaUntil=ally.turns+this.p(u,"Skill03",2);
          ally.hanyaSpeed=(u.panel.speed-u.convertSpeed)*this.p(u,"Skill03",ally===this.u.find(v=>v.side==="Front")?0:3);
        }
      }
      if(ult && u===this.xueyi && u.side==='Front')this.lockEnemies(u);
      this.check();
    }
    delayEnemy(distance){
      if(!(this.t<this.foeLockedUntil)){
        if(this.record&&this.target)E.op(this,this.target.name,'行动距离','行动延后',this.foeDist+' + '+distance,this.foeDist+distance);
        this.foeDist+=distance;
      }
    }
    lockEnemies(u){
      // Skill03_Field follows the caster. OnListenCharacterCreate also locks new enemies.
      const duration=this.p(u,"Skill03",3),limit=this.p(u,"Skill03",4);
      if(!(duration>0) || this.t<this.foeLockedUntil || (u.locks||0)>=limit)return;
      u.locks=(u.locks||0)+1;
      this.foeLockedUntil=this.t+duration;
      for(const e of this.enemies||[null]){
        if(e && e.hp<=0)continue;
        const dist=e?E.readState(this,e,'foeDist'):this.foeDist;
        if(dist<=0)E.setDistance(this,e,10000,'枷锁灵柩 · 跳过待行动回合');
      }
      if(this.fieldSetup?.rule?.timer===62200 && this.fieldClock!=null){
        this.fieldClock+=duration;
        this.o.av=Math.min(this.avLimit,this.fieldClock);
      }
      this.row(u,'枷锁灵柩 · 第 '+u.locks+' 次，锁定 '+duration+' AV',0,'lock','敌方行动条与关卡倒计时暂停');
    }
    drain() {
      let n = 0;
      while (this.pending.length && !this.cutInSkip) {
        if (++n > 500) throw Error("同一行动值的触发队列未收敛。");
        const [u, t] = this.pending.shift();
        if(this.enemies){if(E.done(this)){this.pending.length=0;break;}E.focus(this);}
        E.audit(this,t,u?.name||"羁绊",()=>this.resolve(u,t));
      }
    }
    pickDefender(targets){
        this.targetRng = (Math.imul(1664525, this.targetRng) + 1013904223) >>> 0;
        const weight = u => this.db.numeric.growth[u.aid].values.BaseAggro*(1+([21009,23005].includes(u.coneId)?u.coneParams[0]:u.coneId===23030?u.coneParams[3]:0)+((u.lc.finished||0)<u.mazeAggroEnd?u.mazeAggro:0)
          +(u===this.counterKing?this.levels[200802].params[7]:0)+(u===this.blade&&u.turns<(u.hellUntil||0)?this.p(u,"Skill02",4):0));
        let draw = this.targetRng / 4294967296 * sum(targets, weight);
        return targets.find(u => (draw -= weight(u)) < 0) || targets.at(-1);
    }
    queueYunliCounter(attacker,name){Support.yunliCounter(this,attacker,LC,name);}
    dummyAttack(actual=null) {
      const pattern = actual?{base:actual.base,hitRatio:1}:this.db.scenario.dummy[this.o.dummyAttack];
      if (!pattern || this.t < (this.foeLockedUntil || 0)) return;
      let targets=actual?.targets||this.u.filter(u=>u.side==="Front" && (!this.embers?.transformed||u===this.embers));
      if(!targets.length)return;
      if(!actual && this.o.dummyAttack==="single")targets=[this.pickDefender(targets)];
      for (const u of targets) {
        u.hitsTaken++;
        if(this.fuxuan){
          const f=this.fuxuan,start=f.energy,gain=this.p(f,'Skill03',2);
          LC.energy(f,gain);
          this.row(f,'穷观万界 · 受击回能 +'+ +(f.energy-start).toFixed(4),0,'state',u.name);
          if(this.record)this.logs.at(-1).ops=[[f.name,'能量','每名直接受击前台一次','min('+f.maxSP+', '+start+' + '+gain+' × '+f.panel.err+')',f.energy]];
        }
        if(this.affixes.has(2002) && this.canAct(u))u.dist+=10000*this.affixes.get(2002)[0];
        if(this.affixes.has(4005))u.healPenaltyEnd=(u.lc.finished||0)+this.affixes.get(4005)[1];
        if(u===this.counterKing){
          const a=this.strategies.get(240801), stacks=a?Math.min(u.hitsTaken,a[2]):0;
          const parts=[['关卡基础反击伤害',stageBasis(this.db,this.o).counter],['反伤倍率',this.levels[200802].params[4]+stacks*(a?.[1]||0)]];
          this.hit(u,'additional',()=>this.damageBase(parts),'反击王 · 反伤',{trigger:actual?.skill||'木桩受击',nonlethal:true});
        }
        if(this.native.size)F.struck(this,u);
        if(this.iceBlade)this.iceBlade.moonlight=Math.min(this.p(this.iceBlade,"SkillP01",3),this.iceBlade.moonlight+1);
        LC.struck(this,u);
        this.armorCharge(u,actual?this.enemyDamageAction:{});
        if(u.side==='Front')for(const g of this.list(u,'200802')){
          const p=g.params,now=u.lc.finished||0;
          u.emblemStacks=Math.min(p[3],1+(now<(u.emblemEnd||0)?u.emblemStacks:0));
          u.emblemEnd=now+p[2];u.emblemBonus=p[1]*u.emblemStacks;this.statsDirty=true;
          this.advance(u,p[0],g.name,u);
        }
        let gain = 0, fuel = 0;
        const initial=u.energy;
        if (!specialResources.has(u.aid)) {
          const base = pattern.base * pattern.hitRatio + (u.aid === 1221 ? this.p(u, "SkillP01", 2) : 0);
          gain = u.energyLocked?0:Math.max(0, Math.min(u.maxSP - u.energy, base * u.panel.err));
          u.energy += gain;
          u.hitEnergy += gain;
        } else if (u.aid === 1408 && !u.transformed) {
          fuel = Math.min(1, Math.max(0, u.maxSP - u.energy));
          u.energy += fuel;
        }
        this.row(u, (actual?actual.skill:"木桩受击")+" · " + (u.aid === 1408 ? "火种 +" + fuel : "能量 +" + +gain.toFixed(4)), 0, "", actual?.actor||"首领木桩");
        if(actual&&this.record){
          const extra=u.aid===1221?this.p(u,'SkillP01',2):0;
          const ops=[[u.name,'基础回能','各命中段回能倍率之和 × 技能回能','('+(actual.parts||[]).join(' + ')+') × '+actual.energy,pattern.base]];
          const rule=specialResources.has(u.aid)?(u.aid===1408&&!u.transformed?'min('+u.maxSP+', '+initial+' + 1)':initial+' + 0（特殊资源）'):
            u.energyLocked?initial+' + 0（能量锁定）':initial+' + max(0, min('+u.maxSP+' − '+initial+', ('+pattern.base+' + '+extra+') × '+u.panel.err+'))';
          ops.push([u.name,'资源','受击回能 / 火种',rule,u.energy]);
          Object.assign(this.logs.at(-1),{ops,changes:[[u.name,'资源',initial,u.energy]]});
          this.enemyOps.push(...ops);
        }
      }
      if(!actual && this.yunli?.side==="Back")this.queueYunliCounter(null,"木桩受击");
    }
    enemy() {
      if(this.enemies && this.affixes.has(4034))this.steamStacks=Math.min(this.affixes.get(4034)[1],(this.steamStacks||0)+1);
      const frozen=this.debuff.has("秘技冻结");
      if(frozen){
        const u=this.frozenByMaze;
        this.hit(u,"additional",()=>this.damageBase([["生命上限",u.panel.hp],["秘技冻结倍率",this.p(u,"SkillMaze",4)]]),"秘技冻结",{trigger:"敌方回合"});
      }
      if (
        this.pepper &&
        this.pepper.turns < (this.pepper.fieldUntil || 0) &&
        this.pepper.fieldProc < this.p(this.pepper, "Skill03", 4) &&
        this.chance(this.pepper, this.p(this.pepper, "Skill03", 1))
      ) {
        this.pepper.fieldProc++;
        this.ashApply();
      }
      if(this.swan?.nativeFront && this.debuff.has("揭露"))LC.energy(this.swan,this.rank(this.swan,4,1));
      this.detonate(1, "敌方自然回合", "all", true);
      if (this.kafka) {
        const ratio = this.p(this.kafka, "SkillPC01", 2);
        if (ratio) {
          this.hit(this.kafka, "dot", ()=>(this.damageBase([["SkillPC01 参数 2",this.p(this.kafka, "SkillPC01", 1)],["攻击力",this.kafka.panel.atk]])), "自妨", {
            element: "Thunder",
            trigger: "敌方自然回合",
          });
          this.detonate(ratio, "卡芙卡自妨", "all", false, false);
        }
      }
      if (this.swan?.side==="Back") {
        if (this.chance(this.swan, this.requiredParam(this.swan, "SkillPC01", 4))) this.memory++;
        if (this.swan.cfg.eid >= 4) this.advance(this.swan,.06,"黑天鹅星魂四",this.swan);
      }
      if(this.target?.hp<=0){this.check();return;}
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
        if(this.target)E.breakEvent?.(this,this.target,'OnEndBreak');
        this.extraBar=false;
        this.shield = this.o.tough;
        this.red = 0;
      }
      if(this.target&&this.record)E.op(this,this.target.name,'行动距离','自然回合重设基础行程','10000 × 1',10000);
      this.enemyTurns++;
      this.weltDelayCount=0;
      this.foeDist = 10000;
      if(this.enemyTurns===1 && this.affixes.has(2005))E.setDistance(this,this.target,Math.max(0,this.foeDist*(1-this.affixes.get(2005)[0])),'敌方首回合行动提前');
      this.allEnemyTurns=(this.allEnemyTurns||0)+1;
      if(this.affixes.has(4033)&&this.allEnemyTurns%this.affixes.get(4033)[0]===0)for(const u of this.u)u.affixMisfire=true;
      if(!frozen){
        if(this.enemies){
          const extra=this.target.mods.has('OneMorePerTurn');
          if(!this.deferredShieldBreak){
            if(extra)this.target.mods.set('OneMore',{name:'OneMore',props:{},layers:1});
            E.attack(this);
            if(extra)this.target.mods.delete('OneMore');
          }
          if(extra && !this.cutInSkip && !this.deferredShieldBreak && this.target.hp>0 && this.target.mods.has('OneMorePerTurn')){
            this.row(null,'同回合追加行动',0,'enemy','OneMorePerTurn',this.target.name);
            E.attack(this);
          }
          E.endTurn?.(this,this.target);
        }else this.dummyAttack();
      }
      if(this.deferredShieldBreak){this.deferredShieldBreak=false;E.shieldBreakTurn(this);}
      if(!frozen && this.affixes.has(4032) && (this.enemies || this.o.dummyAttack!=='none'))this.punch=Math.max(0,this.punch-this.affixes.get(4032)[0]);
      this.check();
    }
    thorns() {
      const par = this.thorn,
        ratio = par[2] + this.thornCount * par[3];
      this.row(null, "荆棘引爆 · " + this.thornCount + "层");
      this.neutral(this.o.baseAttack * par[1], "深红荆棘直击", "Wind", "羁绊行动",false,undefined,[["关卡基础攻击",this.o.baseAttack],["羁绊倍率",par[1]]]);
      for (const [el, name] of [
        ["Thunder", "触电"],
        ["Wind", "风化"],
        ["Fire", "灼烧"],
        ["Physical", "裂伤"],
      ]) {
        if (!this.chance(null, par[6],{Thunder:'STAT_DOT_Electric',Wind:'STAT_DOT_Poison',Fire:'STAT_DOT_Burn'}[el])) continue;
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
          this.row(null,name,packet,"strategy","首波开场","投资策略",-2);
          const limited=id===351901 && this.o.enemyType==="boss" && this.o.hp*a[2]<this.o.baseAttack*a[1];
          if(this.record)this.logs.at(-1).formula={factors:[limited?["木桩生命",this.o.hp]:["关卡基础攻击",this.o.baseAttack],
            ["策略倍率",limited?a[2]:a[1]],["分段系数",id===351901?1/count:1]]};
        }
      }
    }
    merchantOpening() {
      const rule = this.db.scenario.merchantLaser;
      if (this.threeStarMerchants < rule.threshold || !this.levels[100602]) return;
      const hp = this.o.merchantHP ?? (rule.baseHP * rule.hpRatio);
      const packet = hp * this.levels[100602].params[6];
      for (let i = 1; i <= rule.hits; i++) {
        this.laserDamage+=this.row(null, "千星商会激光 · 第 " + i + " 段", packet, "true", "首波开场", "千星商会");
        if(this.record)this.logs.at(-1).formula={factors:[["商会生命基准",hp],["单段激光倍率",this.levels[100602].params[6]]]};
      }
    }
    adjustSummonClock(u){if(this.enemies && this.affixes.has(4031))E.jump(this,this.affixes.get(4031)[0],u.name+' · 召唤忆灵');}
    run() {
      if(this.enemies && this.affixes.has(4015)){
        const ranked=[...this.u].sort((u,v)=>(u.stat.ExtraSpeedAddedRatio1||0)-(v.stat.ExtraSpeedAddedRatio1||0)),a=this.affixes.get(4015);
        for(const u of ranked.slice(0,2))u.affixSpeedDelta=a[1];
        for(const u of ranked.slice(-2))u.affixSpeedDelta=(u.affixSpeedDelta||0)-a[0];
        this.panels();
      }
      if(this.enemies && this.affixes.has(4016))for(const u of this.u.filter(u=>u.side==='Front')){
        this.skillRng=(Math.imul(1664525,this.skillRng)+1013904223)>>>0;
        const a=this.affixes.get(4016),chance=a[0]*(1-(u.stat.StatusResistanceBase||0));
        if(this.skillRng/4294967296<chance){u.dist+=10000*a[1];this.row(u,'入场控制 · 行动延后 '+Math.round(a[1]*100)+'%',0,'affix','敌方词条');}
      }
      if(this.enemies && this.layoutStats && this.fieldSetup.reward && ![105,119].includes(this.invest.portal)){
        for(const e of this.enemies){
          const before=e.hp;e.hp*=.01;
          this.row(null,'战前压制 · 奖励节点扣除 99% 生命',0,'layout','优势布局',e.name);
          if(this.record){
            E.op(this,e.name,'生命','战前压制',before+' × (1 − 0.99)',e.hp);
            Object.assign(this.logs.at(-1),{changes:[[e.name,'生命',before,e.hp]],ops:this.enemyOps.slice(-1)});
          }
        }
      }
      if(this.native.size)F.open(this);
      this.merchantOpening();
      if(this.enemies)E.flushPhases(this);
      this.strategyOpening();
      if(this.enemies)E.flushPhases(this);
      if(this.levels[100502])this.trainCrash();
      if(this.myd?.side==="Back")this.advance(this.myd,1,"万敌开场");
      LC.opening(this);
      Support.openTribbie(this,LC);
      Support.openYunli(this);
      for(const u of this.u)if(u.side==="Front"){
        const trace=Object.values(u.r.trial.talents||{}).find(t=>/战斗开始时[，。][^。]*?行动提前[0-9.]+%/.test(t.text));
        if(trace){const rate=Number(trace.text.match(/战斗开始时[，。][^。]*?行动提前([0-9.]+)%/)[1])/100;
          this.advance(u,rate,trace.name,u);}
      }
      if(this.drinker)LC.energy(this.drinker,this.drinker.r.trial.talents.Point06.params[0],true);
      if(this.iceBlade)this.advance(this.iceBlade,1,"首次转魄",this.iceBlade);
      for (const u of this.u) {
        if(this.strategies.has(250601))this.advance(u,this.strategies.get(250601)[1],this.db.scenario.investments.strategy[250601].name);
        if(this.garden[307])this.advance(u,this.garden[307][0],"奇兽花园");
        if(this.garden[503])LC.energy(u,this.garden[503][0],true);
        if(!specialResources.has(u.aid))u.energy=Math.min(u.maxSP,u.energy+
          (this.strategies.get(230301)?.[2]||0)+u.maxSP*(this.strategies.get(150301)?.[1]||0));
        if(this.lights.get(u.id)?.id===100207){
          u.energy=u.maxSP;
          if(u===this.ach)this.charge=9;
        }
        for(const g of this.list(u,"201102"))for(const ally of this.u.filter(v=>v.side==="Front"))this.shieldAlly(u,ally,u.panel.def*g.params[0]);
        u.energy = Math.min(u.maxSP, u.energy + sum(u.gear, (g) => g.stats.ExtraInitSP || 0));
        if (this.list(u, "0808").length && (u.modes.Skill03 || u.modes.Skill32))
          this.fillUltimate(u,'永动机',true);
        for (const g of this.list(u, "010302")) this.advance(u,g.params[2],g.name);
        if (this.set(u, 308) && u.panel.speed >= 120) this.advance(u,.4,this.db.sets[308].name);
        if (this.set(u, 329)) {
          const p = this.db.sets[329].rules[0].params;
          if (u.panel.elation >= p[1]) this.advance(u,p[2],this.db.sets[329].name);
        }
        if (this.set(u, 101)) this.sp = Math.min(this.spCap, this.sp + 1);
      }
      if (this.dahlia) {
        const u = this.dahlia;u.flowerFollows=0;this.dahliaLeft=this.p(u,"SkillP01",u.side==="Front"?2:6);
        u.energy = Math.min(u.maxSP, u.energy + this.p(u, "SkillP01", 3));
        if(u.side==="Back")this.cast(u,"开场结界");
      }
      if (this.fly) {
        this.fly.energy = this.fly.maxSP;
        this.advance(this.fly,1,"开场完全燃烧");
      }
      if(this.embers?.side==="Front") this.embers.energy+=this.embers.r.trial.talents?.Point06?.params[1]||0;
      if (this.thorn) this.warn.add("荆棘按所选关卡基础攻击结算；中立事件的目标侧乘区与同帧顺序尚待实战校验");
      this.applyingTechniques=true;
      for(const v of [this.forge,this.ranger])if(v?.side==='Back'&&this.set(v,132))
        this.relicParty('forgeSetEnd',this.db.sets[132].rules[1].params[1],v,'助燃');
      T.opening(this,LC,F);
      if(this.enemies)E.flushPhases(this);
      this.applyingTechniques=false;
      this.check();
      this.drain();
      this.snapshot();
      let count = 0;
      while (!this.cutInSkip && this.elapsed() < this.o.av + 1e-9 && !E.done(this)) {
        if(this.enemies)E.focus(this);
        const horizon=this.o.av-this.penalty;
        const canAct=u=>this.canAct(u);
        const speed=u=>this.actionSpeed(u);
        const due = this.u.map((u) => canAct(u)?u.dist / Math.max(0.01,speed(u)):Infinity);
        const rates = this.u.map((u) => sum(this.list(u, "0308"), (g) => g.params[3]));
        const energyDue = this.u.map((u, i) =>
          !u.energyLocked && rates[i] > 0 &&
          (u.side==="Back" || !specialResources.has(u.aid)) &&
          u.maxSP > 5 &&
          u.energy < u.maxSP - 1e-8 &&
          (u.modes.Skill03 || u.modes.Skill32)
            ? (u.maxSP - u.energy) / rates[i]
            : Infinity,
        );
        const pets = [...this.petDist].map(([id, dist]) => [this.u.find((v) => v.id === id), dist]);
        const prowler=this.embers && (this.embers.side==="Back" || this.embers.transformed) ? this.levels[300202].params : null;
        const prowlerSpeed=prowler?prowler[5]*(1+Math.floor(this.embers.history/prowler[6])*prowler[7]):0;
        const locked=this.t<this.foeLockedUntil;
        const enemySpeed=locked?0:this.o.enemySpeed*Math.max(.01,1-this.enemySlow());
        const enemyClocks=this.enemies?E.clocks(this):null;
        const songSpeed=this.concerto?this.p(this.robin,"Skill03",1)*(1+this.songHaste):0;
        const events=[];
        const offer=(kind,wait,clock,unit=null,beforeTurn=false)=>{
          if(Number.isFinite(wait))events.push({kind,wait:Math.max(0,wait),clock,unit,beforeTurn});
        };
        if(locked)offer('unlock',this.foeLockedUntil-this.t,'unlock',null,true);
        offer('rule',I.nextTick(this)-this.t,'rule',null,true);
        energyDue.forEach((wait,i)=>offer('energy',wait,null,this.u[i],true));
        if(this.fever)offer('fever',this.feverDist/this.tunePetParams()[8],'fever',null,true);
        if(songSpeed)offer('song',this.songDist/songSpeed,'song',null,true);
        const extra=this.turnOrder.extra[0];
        if(extra)offer('extra',0,extra,extra.u);
        if(this.ship)offer('ship',this.ship.dist/this.ship.speed,'ship');
        due.forEach((wait,i)=>offer('ally',wait,this.u[i],this.u[i]));
        if(enemyClocks){
          offer('listener',E.listenerWait?.(this),'listener');
          for(const {e,assist,wait} of enemyClocks)offer(assist?'assist':'enemy',wait,assist?e.assist:e,e);
        }else if(!locked)offer('enemy',this.foeDist/enemySpeed,'dummy');
        if(this.thorn)offer('thorn',this.thornDist/this.thorn[0],'thorn');
        for(const [u,dist] of pets)offer('pet',dist/Math.max(.01,this.petSpeed(u)),'pet/'+u.id,u);
        if(this.o.ahaSpeed && this.u.some(v=>v.modes.Skill04||this.list(v,"200702").length))offer('aha',this.ahaDist/this.o.ahaSpeed,'aha');
        if(prowler)offer('prowler',this.prowlerDist/prowlerSpeed,'prowler');
        if(this.cloud)offer('cloud',this.cloudDist/(this.cloud[4]||this.cloud[1]),'cloud');
        const next=this.turnOrder.choose(events);
        const eventDelay=next?.wait??Infinity;
        const atHorizon=this.t+eventDelay>horizon+1e-9;
        if(atHorizon && this.t===horizon && (!this.planner || this.endDecision))break;
        const dt=Math.min(eventDelay,Math.max(0,horizon-this.t));
        if (++count > 12000) throw Error("行动过密，已达到单次可计算的事件数。请缩短观察窗口。");
        if(dt>0)this.turnOrder.zero.clear();
        this.t = Math.min(horizon, this.t + dt);
        if(this.ship)this.ship.dist=Math.max(0,this.ship.dist-dt*this.ship.speed);
        if(enemyClocks)E.advance(this,enemyClocks,dt);else this.foeDist = Math.max(0, this.foeDist - dt * enemySpeed);
        if (this.thorn) this.thornDist = Math.max(0, this.thornDist - dt * this.thorn[0]);
        for (const u of this.u) {
          if(canAct(u)) u.dist = Math.max(0, u.dist - dt * speed(u));
          if(u.side==="Back" || !specialResources.has(u.aid))for (const g of this.list(u, "0308")) u.energy = Math.min(u.maxSP, u.energy + dt * g.params[3]);
        }
        if(this.o.ahaSpeed)this.ahaDist=Math.max(0,this.ahaDist-dt*this.o.ahaSpeed);
        if(this.fever)this.feverDist=Math.max(0,this.feverDist-dt*this.tunePetParams()[8]);
        if(songSpeed)this.songDist=Math.max(0,this.songDist-dt*songSpeed);
        if(prowler) this.prowlerDist=Math.max(0,this.prowlerDist-dt*prowlerSpeed);
        if(this.cloud)this.cloudDist=Math.max(0,this.cloudDist-dt*(this.cloud[4]||this.cloud[1]));
        for (const [u, dist] of pets) this.petDist.set(u.id, Math.max(0, dist - dt * this.petSpeed(u)));
        if(atHorizon){
          this.t=horizon;
          if(this.planner && !this.endDecision){this.endDecision=true;this.check();this.drain();this.snapshot();continue;}
          this.snapshot();break;
        }
        if(!next.beforeTurn){
          this.check();
          if(this.pending.length){this.drain();this.snapshot();continue;}
        }
        const {kind,unit}=next;
        const lastPull=this.turnOrder.zero.get(next.clock);
        if(!next.beforeTurn){
          if(this.record && events.some(e=>e!==next && e.wait===next.wait && !e.beforeTurn)){
            const actor=unit?.name||({aha:'阿哈',cloud:'五骁连携',ship:'仙舟舰队',thorn:'深红荆棘',listener:'月狂与召集狼群',enemy:'木桩',prowler:'盗火行者'})[kind]||kind;
            this.row(kind==='ally'||kind==='pet'||kind==='extra'?unit:null,'同刻回合裁定 · '+(kind==='extra'?extra.tag:kind==='pet'?'召唤物回合':'开始回合'),0,'turnOrder',
              lastPull?'最后拉至零位 #'+lastPull.sequence+' · '+lastPull.source:'同优先级就绪顺序',actor);
          }
          this.turnOrder.zero.delete(next.clock);
        }
        if(kind==='unlock'){
          this.foeLockedUntil=0;
          this.row(this.xueyi,'枷锁灵柩 · 解除锁定',0,'unlock','敌方继续走条');
          this.check();this.drain();this.snapshot();continue;
        }
        if(kind==='ship'){
          this.ship.dist=10000;const store=this.shipStored||0;this.shipStored=0;
          const n=this.enemies.filter(e=>e.hp>0).length;
          E.audit(this,'星槎行动','仙舟舰队',()=>this.targets('all',()=>{
            this.neutral(this.o.baseAttack*this.ship.rate,'星槎炮击','Fire','星槎行动',false,'仙舟舰队',[['关卡基础攻击',this.o.baseAttack],['星槎倍率',this.ship.rate]]);
            const share=n?store*this.ship.share/n:0;
            if(share && this.target.hp>0){
              this.row(null,'星槎 · 分摊真实伤害',share,'true','星槎行动','仙舟舰队');
              if(this.record)this.logs.at(-1).formula={factors:[['舰队累计记录',store],['转化倍率',this.ship.share],['存活目标均分',1/n]]};
            }
          }));this.drain();this.snapshot();continue;
        }
        if(kind==='rule'){
          E.audit(this,'定时效果结算','投资策略',()=>{
            if(this.t===this.nextFast)this.grantFast();
            if(this.t===this.nextTrain)this.trainCrash();
          });
          this.panels();this.check();this.drain();this.snapshot();continue;
        }
        const event=()=>{
          if (kind==='ally') {
            const u=unit;
            this.turnSerial++;if(this.enemies)E.tickMods(u,this);u.dist = 10000;
            if(!this.enemies || E.alliedStart(this,u))this.cast(u, "自然");
          } else if(kind==='extra'){
            this.turnOrder.extra.shift();this.turnSerial++;
            if(extra.tag==='德谬歌额外回合'){this.cyrenePet(extra.automatic);this.check();}
            else this.resolve(unit,extra.tag);
          } else if (kind==='enemy'||kind==='assist') {this.turnSerial++;
            if(unit){
              this.lastAllyActor=null;E.bind(this,unit);
              if(kind==='assist')E.audit(this,'场地行动',unit.name,()=>E.pamAssist(this,unit));
              else{
                this.enemyTurnOwner=unit;
                E.audit(this,'敌方回合',unit.name,()=>{unit.turnStarts++;E.tickMods(unit,this);this.enemy();});
                this.enemyTurnOwner=null;
              }
              E.focus(this);
            }
            else this.enemy();}
          else if(kind==='listener'){this.turnSerial++;E.audit(this,'狼群场地行动','月狂与召集狼群',()=>E.listenerTick(this));E.focus(this);}
          else if (kind==='thorn') this.thorns();
          else if (kind==='energy') {
            unit.energy=unit.maxSP;
            this.check();
          } else if(kind==='cloud') {
            this.cloudDist=10000;
            for(const [element,ratio] of [["Imaginary",.15],["Thunder",.1],["Wind",.05],["Wind",.15],["Ice",.2],["Imaginary",.35]])
              this.neutral(this.o.baseAttack*this.cloud[3]*ratio,"五骁连携",element,"羁绊行动",false,"五骁连携",[["关卡基础攻击",this.o.baseAttack],["连携倍率",this.cloud[3]],["本段权重",ratio]]);
            this.cloudTurns++;this.panels();this.check();
          } else if(kind==='aha') {
            this.ahaDist=10000;this.turnSerial++;this.ahaTurn(this.punch,"自然阿哈时刻",true);this.panels();this.check();
          } else if(kind==='fever') {
            const u=this.tune, a=this.tunePetParams();this.turnSerial++;
            this.atmosphere=Math.max(0,this.atmosphere-Math.max(a[5],Math.floor(this.atmosphere*a[9])));
            this.feverDist=10000;LC.energy(u,this.rank(u,6,1),true);
            if(!this.atmosphere){
              this.fever=false;this.musicians=0;this.petDist.delete(u.id);LC.petLost(this,u);
              this.advance(u,u.side==="Back"?a[11]:u.pet.SkillP04.params[0],"Fever 结束",u);
            }
            this.row(u,"Fever 倒计时 · 剩余气氛 "+this.atmosphere);this.check();
          } else if(kind==='song') {
            this.concerto=false;this.panels();this.advance(this.robin,1,"协奏结束",this.robin);
            this.row(this.robin,"协奏倒计时结束");this.check();
          } else if(kind==='prowler') {
            this.prowlerDist=10000;
            this.hit(this.embers,"follow",()=>(this.damageBase([["攻击力",this.embers.panel.atk],["跨战斗层数倍率",prowler[8]+Math.floor(this.embers.history/prowler[9])*prowler[10]]])),"盗火行者",{trigger:"盗火行者行动"});
          } else {
            const u=unit;
            this.turnSerial++;this.petDist.set(u.id, 10000);
            this.cast(u, "召唤物行动");
          }
        };
        if(this.enemies && kind!=='enemy' && kind!=='assist' && kind!=='listener'){
          const label=kind==='extra'?extra.tag:({ally:'自然回合开始',energy:'能量就绪',thorn:'深红荆棘',cloud:'五骁连携',prowler:'盗火行者',song:'协奏',fever:'晴空乐手',aha:'阿哈',pet:'召唤物走条'})[kind];
          E.audit(this,label,unit?.name||label,event);
        }else event();
        this.drain();
        this.snapshot();
      }
      if(!this.record)return {total:this.teamDmg,clearAV:this.enemies && E.done(this)?this.elapsed():Infinity};
      if(this.enemies)E.remember(this,E.done(this)?'战斗结束':'观察终点');
      return {
        activeAffixes:[...this.affixes.keys()],skips:this.skips||[],victory:this.enemies?E.done(this):null,enemyMode:this.enemies?'encounter':'dummy',
        line: this.line, phaseEvents:this.phaseEvents||[],difficultyReport:this.difficultyReport,fieldClock:this.fieldClock,
        logs: this.logs,enemySources:this.enemySources,enemyHistory:this.enemyHistory,
        units: this.u.map((u) => ({ id: u.id,side:u.side,summoned:!!u.summoned,star:u.cfg.star,eid:u.cfg.eid,gear:[...u.cfg.gear],mod:u.cfg.mod,notes: [...u.notes], casts: u.casts })),
        warnings: [...this.warn],
        merchant:this.levels[100602]?{stars:this.threeStarMerchants,luck:this.merchantLuck,laser:this.laserDamage}:null,
        traitStats:{tempered:this.tempered?.id||0,traveler:this.traveler,cap:this.teamCap,gearCount:this.gearCount,fleet:this.fleetBonus,
          gardenTeam:this.gardenTeam,gardenStars:this.gardenStars,
          scriptTeam:this.scriptTeam,scriptOwners:this.scriptOwners,scriptGear:this.scriptGear,menuTemplate:this.menuTemplate,
          counterKing:this.counterKing?.id,counterSupports:this.counterSupports,counterIgnore:this.counterIgnore,tauntCount:this.tauntCount||0,counterCharge:this.counterCharge,koCount:this.koCount||0,bandDotLuck:this.bandDotLuck},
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
    const immediateClear=best.victory?best.line.at(-1).t:Infinity;
    let trials=0, generated=1, winningPath=null,bestTotal=immediate,bestClear=immediateClear;
    while(frontier.length && trials<budget) {
      const {prefix}=frontier.shift(), trace=[];
      const planner={choose(ready,t) {
        const i=trace.length, choice=i<prefix.length?prefix[i]:ready[0];
        if(choice!==0 && !ready.includes(choice)) throw Error("终结技排程无法重放。");
        trace.push({ready,choice,t});
        return choice;
      }};
      const r=new Battle(db,team,settings,opts,planner,false).run();
      trials++;
      const path=trace.map(c=>c.choice);
      // Equivalent effective damage at the HP cap can differ only by packet summation order.
      const tolerance=32*Number.EPSILON*Math.max(1,r.total,bestTotal);
      if(r.total-bestTotal>tolerance || (Math.abs(r.total-bestTotal)<=tolerance && r.clearAV<bestClear-1e-9)){
        bestTotal=r.total;bestClear=r.clearAV;winningPath=path;
      }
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
    if(winningPath){
      let cursor=0;
      best=new Battle(db,team,settings,opts,{choose(ready){const id=winningPath[cursor++];if(id!==0 && !ready.includes(id))throw Error("终结技重放时序不一致");return id;}}).run();
      if(best.total!==bestTotal || (best.victory?best.line.at(-1).t:Infinity)!==bestClear)throw Error("终结技重放结果不一致");
    }
    best.search={immediate,immediateClear,trials,complete:trials===generated,generated};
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
    metrics, panelKeys,
    pct,
    at,
    sheet,
    byId,
    validate,
    wornGems,
    population,occupied,stageBasis,empowered,forgeCandidates,
    danceSlots,danceCandidates,
    appointments,historyNames,backSkill,
    implementedGear,
    implementedSets,
  };
})();
if (typeof module !== "undefined") module.exports = Simulator;
