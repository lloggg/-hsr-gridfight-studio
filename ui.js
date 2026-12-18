"use strict";
const DB = JSON.parse(document.querySelector("#database").textContent),
  IMG = JSON.parse(document.querySelector("#images").textContent);
const mechanismAudit=JSON.parse(document.querySelector("#mechanismAudit").textContent);
const S = Simulator,
  $ = (id) => document.getElementById(id),
  role = (id) => S.byId(DB, id);
const esc = (s) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
  );
const option = (id, label, sel) =>
  '<option value="' +
  esc(id) +
  '"' +
  (String(id) === String(sel) ? " selected" : "") +
  ">" +
  esc(label) +
  "</option>";
const opts = (pairs, v) => pairs.map(([k, n]) => option(k, n, v)).join("");
const nameOf = (id) => role(id)?.name || "全队",
  sideName = (s) => (s === "Back" ? "后台" : s === "Front" ? "前台" : "前 / 后台");
const portrait = (r) =>
  IMG[r.aid]
    ? '<img class="portrait" alt="" src="' + IMG[r.aid] + '">'
    : '<span class="fallback">' + esc(r.name.slice(0, 1)) + "</span>";
const colors = ["#a8265d","#007c80","#a2690d","#6942b1","#3266c4","#657916","#ba4530","#745e49"];
const plotColors = ["#ff87b1","#61e7e0","#ffd47d","#bfabff","#7dbbff","#bcf092","#ffa083","#f1e9d5"];
const mNames = { ...S.metrics, shared: "共舞转入强度", sharedSpeed:"共舞转入速度", damage: "个人累计伤害" };
const names = {
  Thunder: "雷",
  Fire: "火",
  Ice: "冰",
  Physical: "物理",
  Wind: "风",
  Imaginary: "虚数",
  Quantum: "量子",
};
const dream=355101002;
const storeKey = "gridfight47-public-v1",
  clone = (v) => JSON.parse(JSON.stringify(v));
const finite = (x, f = 0) => (Number.isFinite(x) ? x : f);
const number = (v, n = 2) =>
  Number.isFinite(v) ? v.toLocaleString("zh-CN", { maximumFractionDigits: n, minimumFractionDigits: 0 }) : "—";
function pretty(v, metric) {
  if (!Number.isFinite(v)) return "—";
  return S.pct.has(metric) ? number(v * 100, 3) + "%" : number(v, 3);
}
function emptyState(){return {version:1,team:[],builds:[{name:"方案 A",cfg:{}}],options:{...S.optionDefaults,enemyMode:"encounter",dancers:[],ultPolicy:"quick"}};}
let state = emptyState(),
  active = 0,
  baseline = 0,
  selected = 0,
  subject = "team",
  metric = "total",
  axis = "value",
  cursor = 100,
  results = [],
  page = 0;
function checkFile(x) {
  if (
    x?.version !== 1 ||
    !Array.isArray(x.team) ||
    x.team.length > 20 ||
    !Array.isArray(x.builds) ||
    x.builds.length < 1 ||
    x.builds.length > 40 || x.builds.filter(b=>!b.rollParent).length>8
  )
    throw Error("同阵容最多 8 个基础方案，每个可展开 5 个随机结果。");
  x.options = { ...S.optionDefaults, ...x.options };
  S.stageBasis(DB,x.options);
  if(x.options.enemyMode==="encounter")Encounters.rows(DB,x.options);
  delete x.options.backCone;
  x.options.ultPolicy ??= "quick";
  x.options.gems ??= Math.max(0, ...x.builds.map(b => S.wornGems(x.team, b.cfg || {})));
  S.population(DB, x.options, Math.max(0, ...x.builds.map(b => S.wornGems(x.team, b.cfg || {}))));
  if (!Array.isArray(x.options.dancers) || typeof x.options.weak !== "string") throw Error("战斗条件损坏。");
  for (const b of x.builds) {
    if (typeof b.name !== "string" || !b.cfg) throw Error("缺少方案名称或配置。");
    if (b.cfg.dancers!==undefined && (!Array.isArray(b.cfg.dancers) || b.cfg.dancers.length!==2 ||
        !b.cfg.dancers.every(k=>Number.isSafeInteger(k) && k>=0))) throw Error("共舞者配置损坏。");
    if(b.cfg.dancers)b.cfg.dancers=S.danceSlots(DB,x.team,b.cfg,x.options).slots;
    if (x.team.length) S.validate(DB, x.team, b.cfg, x.options);
  }
  return x;
}
try {
  const saved = localStorage.getItem(storeKey);
  if (saved) state = checkFile(JSON.parse(saved));
} catch {}
function persist() {
  try {
    localStorage.setItem(storeKey, JSON.stringify(state));
  } catch {}
}
function message(msg = "", bad = false) {
  $("message").innerHTML = msg ? '<div class="notice ' + (bad ? "error" : "") + '">' + esc(msg) + "</div>" : "";
}
function globalChange() {
  for(const b of state.builds){
    if(b.cfg.dancers)b.cfg.dancers=S.danceSlots(DB,state.team,b.cfg,state.options).slots;
    const forge=state.team.find(u=>role(u.id).aid===1507);
    if(forge && !S.forgeCandidates(state.team,b.cfg).includes(b.cfg[forge.id].forgeTarget))delete b.cfg[forge.id].forgeTarget;
  }
  page = 0;
  render();
  persist();
}
function openBook(ref){
  const frame=$("handbookFrame");
  if(ref || !frame.hasAttribute("src")) frame.src=(location.protocol==="file:"?"入画奇航4.7机制核验手册.html":"handbook.html")+(ref?"#"+encodeURIComponent(ref):"");
  $("handbookDialog").showModal();
};
$("openHandbook").onclick=()=>openBook();
$("closeHandbook").onclick=()=>$("handbookDialog").close();
window.addEventListener("message",e=>{if(e.source===$("handbookFrame").contentWindow && e.data==="close-handbook" && $("handbookDialog").open)$("handbookDialog").close();});
$("releaseNotes").addEventListener("click", e => {
  const jump = e.target.closest("[data-jump]");
  if (!jump) return;
  if (jump.dataset.jump === "simulation") {
    showTab("simulation");
    document.querySelector('nav [data-tab="simulation"]').focus({preventScroll:true});
    window.scrollTo(0,0);
  } else {
    const dest = $(jump.dataset.jump);
    dest.focus({preventScroll:true});
    dest.scrollIntoView({block:"start"});
  }
});
function showTab(tab) {
  for (const s of ["simulation", "library", "events","calibration","releaseNotes"]) $(s).hidden = s !== tab;
  document.querySelectorAll("nav [data-tab]").forEach((b) => b.classList.toggle("active", b.dataset.tab === tab));
  if (tab === "library") library();
  if (tab === "events") eventFilters();
  if (tab === "simulation") draw();
}
document.querySelector("nav").onclick = (e) => {
  const tab=e.target.closest("[data-tab]")?.dataset.tab;
  if(tab)showTab(tab);
};
const replayCache=new Map();
function visibleHorizon(){return Math.max(state.options.av,...results.map(r=>r.line?.at(-1)?.t||0));}
function replay(b) {
  const key=JSON.stringify([state.team,b.cfg,state.options]);
  if (replayCache.has(key)) return replayCache.get(key);
  const result=S.run(DB,state.team,b.cfg,state.options);
  if(replayCache.size>=12) replayCache.delete(replayCache.keys().next().value);
  replayCache.set(key,result);
  return result;
}
function render() {
  openingChoice=null;hitCursor=Infinity;
  message();
  try{syncBranches();}catch(e){message(e.message,true);}
  if (!state.team.some((u) => u.id === selected)) selected = state.team[0]?.id || 0;
  active = Math.max(0, Math.min(active, state.builds.length - 1));
  results = state.builds.map((b) => {
    if (!state.team.length) return { error: "请先添加角色。" };
    try {
      if(b.rollCount>5&&!b.rollConfirmed)return {error:"请在角色配置上方选择本次随机结果。"};
      return replay(b);
    } catch (e) {
      return { error: e.message };
    }
  });
  $("av").value = state.options.av;
  cursor=Math.min(finite(cursor),visibleHorizon());
  $("cursor").max = visibleHorizon();
  $("cursor").value = cursor;
  baseline = Math.min(baseline, state.builds.length - 1);
  const plans = state.builds.map((b, i) => [i, b.name]);
  $("baseline").innerHTML = opts(plans, baseline);
  $("statbuild").innerHTML = opts(plans, active);
  $("scale").options[1].textContent = "相对" + state.builds[baseline].name;
  $("firstStep").hidden=!!state.team.length;
  $("simulation").classList.toggle("new-team",!state.team.length);
  $("chips").innerHTML = state.builds
    .map(
      (b, i) =>
        '<button class="chip" data-series="'+i+'" aria-pressed="'+(i===active)+'" title="切换方案 · '+esc(b.name)+'" style="--series:'+plotColors[i%plotColors.length]+'"><i aria-hidden="true"></i>'+esc(b.name)+'</button>',
    )
    .join("");
  $("buildbar").innerHTML = state.builds
    .map(
      (b, i) =>
        '<button class="' +
        (active === i ? "active" : "") +
        '" data-build="' +
        i +
        '">' +
        esc(b.name) +
        "</button>",
    )
    .join("");
  $("removebuild").disabled = state.builds.length < 2;
  $("clone").disabled = state.builds.filter(b=>!b.rollParent).length >= 8;
  const worn = S.wornGems(state.team, state.builds[active].cfg);
  const owned = state.options.gems ?? worn;
  const occupied=S.occupied(DB,state.team,state.builds[active].cfg),cap=S.population(DB,state.options,worn,state.builds[active].cfg);
  $("population").innerHTML = "<h3>上阵人口 " + occupied + " / " + cap +
    '<span class="capacity" aria-hidden="true">'+Array.from({length:cap},(_,i)=>i<occupied?'<i class="filled"></i>':'<i></i>').join('')+
    "</span></h3><div class='fields'>" + sel("teamLevel","团队等级",Object.keys(DB.scenario.levels).map(v=>[v,v+" 级"]),state.options.teamLevel) +
    input("gems","财富宝钻 · 共持有",owned,0,Number.MAX_SAFE_INTEGER,1) + "</div><p class='footnote'>本方案穿戴 " + worn + " 枚，背包 " + (owned-worn) + " 枚。</p>";
  $("roster").innerHTML = ["Front", "Back"]
    .map((side) => {
      const list = state.team.filter((u) => u.side === side);
      return (
        '<section class="formation-lane" data-side="'+side+'"><h3>' +
        sideName(side) +
        " · " +
        list.length +
        '</h3><div class="rlist">' +
        (list
          .map((u) => {
            const r = role(u.id),
              c = state.builds[active].cfg[u.id];
            return (
              '<button class="rslot ' +
              (selected === u.id ? "active" : "") +
              '" draggable="true" data-unit="' +
              u.id +
              '">' +
              portrait(r) +
              "<b>" +
              esc(r.name) +
              '</b><span class="rmeta"><span aria-label="'+c.star+' 星" title="'+c.star+' 星">' +
              '★'.repeat(Math.min(5,Math.max(0,c.star))) +
              "</span> E" +
              c.eid +
              "</span></button>"
            );
          })
          .join("") || '<span class="subtle">空位</span>') +
        '</div><div class="formation-drop">拖到此处排在队尾</div></section>'
      );
    })
    .join("");
  const z = results[active];
  const records=z.logs?.filter(e=>e.label.startsWith("终结技 ·") && state.team.some(u=>u.side==="Front" && u.id===e.id)) || [];
  $("ultplan").innerHTML='<summary>前台终结技时机 · '+records.length+' 次</summary>'+
    (z.search?'<p>与就绪即放相比，'+damageComparison({total:z.search.immediate,clearAV:z.search.immediateClear},z)+
    '。已搜索 '+z.search.trials+' 条时序，'+(z.search.complete?'已穷尽模型内事件时点。':'显示预算内最高值。')+'</p>':'')+
    (records.map(e=>number(e.av,3)+' AV · '+esc(e.actor)).join('　/　') || '观察窗口内没有前台主动终结技。');
  $("traits").innerHTML =
    '<div class="tags">' +
    (z.traits || [])
      .filter((x) => x.tier)
      .map(t => '<button type="button" class="trait-chip" data-trait="'+t.id+'" aria-haspopup="dialog">'+esc(DB.traits[t.id].name)+" · "+t.tier+" 档</button>")
      .join("") +
    "</div>" + (z.merchant?"<p class='footnote'>千星商会 · 三星及以上 "+z.merchant.stars+
      " 人，商会成员幸运率与幸运伤害各 +"+number(z.merchant.luck*100,2)+"%。"+
      (z.merchant.laser?"开场激光合计 "+number(z.merchant.laser,2)+"。":"")+"</p>":"");
  if (results.some((x) => x.error) && state.team.length)
    message(
      results
        .map((r, i) => (r.error ? state.builds[i].name + " · " + r.error : ""))
        .filter(Boolean)
        .join(" / "),
      true,
    );
  conditions();
  encounterForm();renderRoll();bossCheck();
  investmentForm();
  editor();
  actorControls();
  eventFilters();
  draw();
}
const input = (id, title, v, min = 0, max = 10000, step = "any") =>
  "<label>" +
  title +
  '<input id="' +
  id +
  '" type="number" value="' +
  esc(v) +
  '" min="' +
  min +
  '" max="' +
  max +
  '" step="' +
  step +
  '"></label>';
const sel = (id, label, pairs, v, cl = "") =>
  '<label class="' + cl + '">' + esc(label) + '<select id="' + id + '">' + opts(pairs, v) + "</select></label>";
function conditions() {
  const o = state.options, basis = S.stageBasis(DB,o);
  $("conditions").innerHTML =
    sel("ultPolicy","前台终结技 · 终点队伤",[["quick","搜索 16 条时序"],["deep","搜索 128 条时序"],["immediate","就绪即放"]],o.ultPolicy || "quick","full") +
    input("enemySpeed", "敌方速度", o.enemySpeed, 1, 2000) +
    sel("techniques","进场秘技",[["on","启用 · 按前台站位"],["off","关闭 · 对照或未解锁"]],o.techniques)+
    sel("mazeLeader","入战队长标记",[[0,"默认取最左前台"],...state.team.filter(v=>v.side==="Front").map(v=>[v.id,nameOf(v.id)])],o.mazeLeader||0)+
    (state.team.some(v=>role(v.id)?.path==="Elation" || state.builds.some(b=>b.cfg[v.id]?.gear.includes(355200702)))?input("ahaSpeed","阿哈局内实测速度（留空仅计算指定触发）",o.ahaSpeed??"",0.01,5000,0.01):"") +
    input("level", "敌方等级", o.level, 1, 200) +
    input("res", "基础抗性（%）", o.res * 100, -100, 100) +
    input("tough", "白韧上限", o.tough, 1, 10000) +
    input("enemyhp", "生命比例伤害参考生命", o.hp, 1, 1e18) +
    (results.some(r=>r.merchant?.laser)?input("merchantHP","激光事件生命（留空按关卡表）",o.merchantHP??"",0.001,1e18):"") +
    sel("dummyAttack", "木桩出手", [["single","单攻 · 基础回能 10"],["all","群攻 · 每人基础 15"],["none","仅推进敌方回合"]], o.dummyAttack) +
    input("reduce", "全伤害减免（%）", o.reduce * 100, 0, 100) +
    sel(
      "enemyType",
      "目标类型",
      [
        ["boss", "精英 / 首领"],
        ["normal", "普通"],
      ],
      o.enemyType,
    ) +
    sel("division","段位与进度",Object.entries(DB.scenario.divisions).map(([id,d])=>[id,d.rank+" · "+d.name+" "+d.step]),o.division) +
    sel("chapterNode","章节节点",DB.chapters.map(s=>{const key=s.ChapterID+"-"+s.SectionID;return [key,key];}),o.chapterNode) +
    '<p class="full subtle">关卡基础伤害　'+number(basis.node.LevelBaseAttack)+' × '+number(basis.division.attack,4)+' = <strong>'+number(basis.attack)+'</strong>。切换段位或节点会恢复自动取值。</p>' +
    sel("basisMode","基础伤害取值",[["auto","按关卡自动"],["manual","手动覆盖"]],o.baseAttack==null?"auto":"manual") +
    input("baseAttack","实际使用的关卡基础伤害",o.baseAttack??basis.attack,0,1e10) +
    sel(
      "hitMode",
      "状态命中",
      [
        ["success", "符合条件时成功"],
        ["seeded", "按概率与种子抽样"],
      ],
      o.hitMode,
    ) +
    input("effectRes", "敌效果抵抗（%）", o.effectRes * 100, 0, 100) +
    input("seed", "随机种子", o.seed, 1, 4294967295, 1) +
    sel(
      "dotTiming",
      "角色持续伤害的攻击 / 强度口径",
      [
        ["trigger", "结算时读取"],
        ["apply", "对照：施加或刷新时锁定"],
      ],
      o.dotTiming,
      "full",
    ) +
    sel("thornZone", "荆棘引爆与海瑟音结界", [
      ["attacker", "按攻击者筛选"],
      ["nested", "对照：荆棘每段亦可触发结界"],
    ], o.thornZone || "attacker", "full") +
    '<div class="full"><span class="subtle">有效弱点</span><div class="tags">' +
    Object.entries(names)
      .map(
        ([k, v]) =>
          '<label style="display:flex;align-items:center;gap:3px"><input style="height:17px" type="checkbox" data-weak="' +
          k +
          '" ' +
          (o.weak.split(",").includes(k) ? "checked" : "") +
          ">" +
          v +
          "</label>",
      )
      .join("") +
    "</div></div>";
  if(o.enemyMode==="encounter"){
    for(const k of ["enemySpeed","level","res","tough","enemyhp","dummyAttack","reduce","enemyType","effectRes","chapterNode"])$(k)?.closest("label")?.remove();
    $("conditions").querySelector("[data-weak]")?.closest(".full")?.remove();
  }
}
$("conditions").onchange = (e) => {
  const t = e.target,
    k = t.id,
    o = state.options,
    old = clone(o);
  if (t.type === "number" && ((!t.value && !["merchantHP","ahaSpeed"].includes(k)) || !t.checkValidity())) {
    t.reportValidity();
    return;
  }
  if (t.dataset.weak)
    o.weak = [...$("conditions").querySelectorAll("[data-weak]:checked")].map((x) => x.dataset.weak).join(",");
  else if(k==="merchantHP" || k==="ahaSpeed")o[k]=t.value?+t.value:null;
  else if(k==="mazeLeader")o[k]=Number(t.value);
  else if (k === "division" || k === "chapterNode") {
    o[k]=k==="division"?Number(t.value):t.value;
    o.baseAttack=null;
  } else if (k==="basisMode") o.baseAttack=t.value==="auto"?null:S.stageBasis(DB,o).attack;
  else if (["res", "reduce", "effectRes"].includes(k)) o[k] = +t.value / 100;
  else if (k === "enemyhp") o.hp = +t.value;
  else o[k] = t.type === "number" ? +t.value : t.value;
  globalChange();
};
function gearList(r, mod) {
  return [
    [0, "空槽位"],
    ...Object.values(DB.gear)
      .filter(
        (g) =>
          g.mod === mod &&
          (!g.rule.includes("RoleOnly") || g.restrict.includes(r.id)) &&
          (!g.rule.includes("TraitOnly") || g.restrict.some((v) => r.traits.includes(v))) &&
          (!g.rule.includes("ExclusiveTrait") || !g.args.some((v) => r.traits.includes(v))),
      )
      .sort((a, b) => a.cat.localeCompare(b.cat) || a.name.localeCompare(b.name, "zh-CN"))
      .map((g) => [g.id, g.name]),
  ];
}
function statsHTML(sh) {
  return (
    '<div class="statgrid">' +
    Object.entries(sh)
      .filter(([k]) => S.metrics[k])
      .map(([k, v]) => '<div class="stat"><span>' + S.metrics[k] + "</span><b>" + pretty(v, k) + "</b></div>")
      .join("") +
    "</div>"
  );
}
function noteList(notes) {
  return notes.length
    ? "<ul>" + notes.map((x) => "<li>" + esc(x) + "</li>").join("") + "</ul>"
    : "<p>当前选择无逐项提示。通用模拟范围见资料页。</p>";
}
let panelOpen=false;
function roleAudit(r,side){
  const item=mechanismAudit.roles[r.id]?.[side];
  if(!item)return "";
  return row("该站位的回归检查",item.configs+" 组星级 × 星魂配置，"+item.cones+" 组同命途五星光锥叠影一／五。搭配一名前台队友运行，以分段乘积核对记录。")+
    (item.estimated.length?row("触发过的估算技能",item.estimated.join("、")):"")+
    (item.unresolved.length?row("本轮遇到的待核对入口",item.unresolved.join("；")):"")+
    (item.zero?row("参考场表现","165 AV 回归中没有记录到该角色个人伤害。辅助收益可计入队友，未调度的专属伤害也会影响结果。"):"");
}
function editablePanel(r,u,c) {
  const trial=S.sheet(r);
  return '<details id="customPanel" '+(panelOpen?'open':'')+'><summary>自定义局外面板 · 当前方案</summary><p class="footnote">按原试用配装填写。更换光锥、遗器和局内装备后，模拟器在此基础上叠加差额。留空沿用试用值或全方案速度。</p><div class="fieldgrid">'+
    Object.keys(S.panelKeys).map(k=>{
      const mul=S.pct.has(k)?100:1, fallback=k==="speed"?(u.speed??trial.speed):trial[k];
      return '<label>'+esc(S.metrics[k])+(mul===100?"（%）":"")+'<input type="number" step="any" min="'+(["hp","speed"].includes(k)?"0.000001":"0")+'" '+(k==="speed"?'max="2000"':'')+
        ' data-panel="'+k+'" placeholder="'+Number((fallback*mul).toFixed(5))+'" value="'+(c.panel?.[k]!=null?Number((c.panel[k]*mul).toFixed(8)):"")+'"></label>';
    }).join("")+'</div><button type="button" id="resetPanel">恢复默认面板</button></details>';
}
function gearSlot(id,label,choices,current) {
  const g=DB.gear[current], pic=IMG["gear"+current];
  return '<div class="gear-slot">'+(pic?'<img alt="" src="'+pic+'">':'')+sel(id,label,choices,current)+
    '<button type="button" data-gear-pick="'+esc(id)+'" aria-label="图鉴选择'+esc(label)+'">图鉴</button></div>';
}
function editor() {
  if (!selected) {
    $("editor").innerHTML = '<p class="empty">选一位角色开始配置。</p>';
    return;
  }
  const r = role(selected),
    u = state.team.find((u) => u.id === selected),
    b = state.builds[active],
    c = b.cfg[selected],
    reg = gearList(r, false),
    mods = gearList(r, true);
  const sets = (type) => [
    [0, "空槽位"],
    ...Object.values(DB.sets)
      .filter((s) => s.type === type)
      .map((s) => [s.id, s.name]),
  ];
  const sideOpts = ["Front","Back"].map(s=>[s,sideName(s)]);
  const eligible=r.aid===1507?S.forgeCandidates(state.team,b.cfg):[];
  const recipient=eligible.includes(c.forgeTarget)?c.forgeTarget:0;
  const notes = (results[active].units || []).find((v) => v.id === selected)?.notes || [];
  const coneId=c.cone ?? r.trial.coneId, rank=c.coneRank??1, cone=DB.cones[coneId];
  const coneList=Object.values(DB.cones).sort((a,b)=>Number(b.path===r.path)-Number(a.path===r.path) || b.rarity-a.rarity || a.id-b.id);
  const back=u.side==="Back";
  const converted=r.backCones.find(x=>x.id===coneId && x.level===rank);
  const coneRule=back ? (converted?"后台转化 · "+[propertyList(converted.owner,"自身"),propertyList(converted.team,"全队")].filter(Boolean).join("，"):"后台转化表无对应条目，仅计基础生命、攻击和防御。") :
    cone?.path!==r.path?"命途不符，仅计基础生命、攻击和防御。":coneDescription(cone,rank);
  $("editor").innerHTML =
    '<div class="identity">' +
    portrait(r) +
    "<div><h3>" +
    esc(r.name) +
    '</h3><div class="subtle">' +
    r.cost +
    " 费 · " +
    esc(names[r.element]) +
    " · " +
    r.traits.map((i) => esc(DB.traits[i]?.name)).join(" / ") +
    '</div></div><div class="actions"><button id="unassign">移出队伍</button></div></div>' +
    '<div class="fieldgrid"><label>方案名称<input id="bname" maxlength="28" value="' +
    esc(b.name) +
    '"></label>' +
    sel("position", "站位 · 全方案", sideOpts, u.side) +
    '<p class="footnote">'+(S.empowered(r,u.side)?"当前站位赋能生效。":back?"羁绊计数生效；前台技能、行迹与赋能停用。":r.stars[c.star].fs.length?"使用本体前台技能、行迹与星魂；后台赋能停用。":"本季无本体前台技能，仍计入羁绊。")+'</p>' +
    (r.aid===1507?(eligible.length>1?sel("forgeTarget","淬刀 · 并列最多装备者",[[0,"自动 · "+nameOf(eligible[0])],...eligible.map(id=>[id,nameOf(id)])],recipient):
       '<p class="footnote">淬刀 · '+(eligible.length?"唯一受益者 "+esc(nameOf(eligible[0])):"全队未穿戴装备")+'</p>'):"") +
    '<label>局外速度 · 全方案<input id="speedfix" type="number" min="0.01" max="2000" step="any" value="' +
    (u.speed ?? "") +
    '" placeholder="试用 ' +
    number(S.sheet(r).speed, 2) +
    '"></label>' +
    sel(
      "star",
      "币战星级",
      Object.keys(r.stars).map((i) => [i, i + " 星"]),
      c.star,
    ) +
    sel(
      "eid",
      "星魂",
      Array.from({ length: 7 }, (_, i) => [i, "E" + i]),
      c.eid,
    ) +
    (u.side==="Front"?sel(
      "policy",
      "前台轮转",
      [
        ["auto", "优先战技，缺点普攻"],
        ["basic", "优先普攻"],
      ],
      c.policy,
    ):S.empowered(r,u.side)?'<p class="footnote">后台自动行动 · '+esc(starBackText(r,c))+'</p>':"") +
    (r.aid===1415?'<p class="footnote">木桩比较已排除整次首波伤害「史诗，如你我所书」，包括按敌方生命上限结算的真实伤害与伴随冰伤。</p>':"")+
    (r.aid===1213 && !back?sel("dragonTrait","双龙吟 · 加入羁绊",[[200602,"召唤"],[200402,"连击"],[201002,"治疗"],[200802,"反击"]],c.dragonTrait||200602):"")+
    (S.historyNames[r.aid]?input("history",S.historyNames[r.aid],c.history||0,0,r.aid===1315?99:Number.MAX_SAFE_INTEGER,1):"")+
    (S.appointments[r.aid]?sel("appointed",S.appointments[r.aid]+" · 前台",
       [[0,"默认 · "+(role(state.team.find(v=>v.side==="Front" && v.id!==u.id)?.id)?.name || "无前台")],
        ...state.team.filter(v=>v.side==="Front" && v.id!==u.id).map(v=>[v.id,nameOf(v.id)])],c.target||0):"")+
    (r.aid===1415 || (u.side==="Front"?r.stars[c.star].fs:r.stars[c.star].bs).some(id=>LightCones.singleSupport(DB.skills[id]))?
      sel("supportTarget",r.aid===1415?"德谬歌目标（选择昔涟施放花与箭）":"单体辅助技能目标",[[0,"自动 · 优先指定对象或前台队友"],...state.team.filter(v=>v.side==="Front").map(v=>[v.id,nameOf(v.id)])],c.supportTarget||0):"")+
    (results[active]?.dancers?.includes(selected)?sel("receiveDancePower", "此方案 · 接收舞伴强度", [["1","按羁绊转化"],["0","对照：仅关闭转入强度"]], c.receiveDancePower === false ? "0" : "1"):"") +
    sel("cone","光锥 · 80 级",[[0,"空光锥"],...coneList.map(x=>[x.id,x.name+(x.id===r.trial.coneId?" · 试用":"")+(x.path!==r.path?" · 异命途":"")])],coneId) +
    (cone?sel("coneRank","光锥叠影",[1,2,3,4,5].map(i=>[i,"叠影 "+i]),rank):"") +
    (cone?'<div class="full cone-rule">'+row(cone.name+" · 叠影 "+rank,coneRule)+
      (!back && cone.path===r.path && LightCones.limits[coneId]?row("模型覆盖",LightCones.limits[coneId]):"")+
      '<details><summary>光锥数值与出处</summary>'+row("80 级白值","生命 "+number(cone.base.HP,2)+"　攻击 "+number(cone.base.Attack,2)+"　防御 "+number(cone.base.Defence,2))+
      row("光锥原始效果",coneDescription(cone,rank))+row("本机 4.7.0 设计表","成长行偏移 "+cone.localOffset+"，叠影 "+rank+" 参数偏移 "+cone.ranks[rank-1].localOffset+"。后台转化另查 GridFightBackEquipment 本季角色行。")+"</details></div>":"") +
    c.gear.map((id, i) => gearSlot("gear" + i, "局内装备 " + (i + 1), reg, id)).join("") +
    (results[active].traits?.find(t=>t.id===100102 && t.tier)?.members.includes(u.id)?
      c.gear.map((id,i)=>["Craftable","Radiant"].includes(DB.gear[id]?.cat)?'<label><span><input type="checkbox" data-fleet="'+i+'" '+(c.fleetTransformed?.includes(i)?"checked":"")+'> 装备 '+(i+1)+' 由舰队变化</span></label>':"").join(""):"")+
    gearSlot("mod", "改件", mods, c.mod) +
    c.cave.map((v, i) => sel("cave" + i, "隧洞遗器 · 两件 " + (i + 1), sets("cave"), v)).join("") +
    sel("planar", "位面饰品 · 两件", sets("planar"), c.planar) +
    "</div>" +
    editablePanel(r,u,c) +
    "<details><summary>已选装备效果</summary>" +
    [...c.gear, c.mod]
      .filter(Boolean)
      .map((i) => row(DB.gear[i].name, DB.gear[i].text))
      .join("") +
    "</details>" +
    "<details><summary>本角色覆盖提示（" +
    notes.length +
    "）</summary>" +
    roleAudit(r,u.side)+noteList(notes) +
    "</details>";
}
let gearToastTimer;
function starBackText(r,c){return r.stars[c.star].backText;}
function damageComparison(before, after) {
  const a=before?.total,b=after?.total;
  if(!Number.isFinite(a)||!Number.isFinite(b))return "无法计算该方案";
  let change="持平（0%）";
  if(Math.abs(b-a)>32*Number.EPSILON*Math.max(a,b,1)){
    const pct=Math.abs(b/a-1)*100;
    change=a===0?"从 0 增至 "+compact(b):(b>a?"提升 ":"降低 ")+(pct<.001?"不足 0.001":number(pct,3))+"%";
  }
  const finish=r=>r.clearAV??(r.victory?r.line.at(-1).t:Infinity);
  const time=t=>Number.isFinite(t)?number(t,4)+" AV":"未清场";
  const oldAV=finish(before),newAV=finish(after);
  return "全队总伤害"+change+(oldAV<Infinity||newAV<Infinity?" · 清场 "+time(oldAV)+" → "+time(newAV):"");
}
function gearImpact(before, after, roleName, oldId, newId, relic) {
  const box=$("gearImpact");
  const item=id=>(relic?DB.sets:DB.gear)[id]?.name || "空槽";
  const text=damageComparison(before,after);
  const partial=[oldId,newId].filter(Boolean).some(id=>{
    if(relic)return !S.implementedSets.has(id) && DB.sets[id].rules.some(r=>r.ability);
    const g=DB.gear[id];
    return g.ability ? !S.implementedGear.has(g.ability.split("_").at(-1)) : !!(g.text && !g.func && g.cat!=="Basic");
  });
  box.textContent=roleName+" · "+item(oldId)+" → "+item(newId)+" ｜ "+state.options.av+" AV "+text+
    (partial?"。此换装涉及尚未完整建模的条件效果。":"");
  box.hidden=false;
  clearTimeout(gearToastTimer);
  gearToastTimer=setTimeout(()=>box.hidden=true,6500);
}
$("editor").onchange = (e) => {
  const t = e.target,
    k = t.id,
    r = role(selected),
    u = state.team.find((u) => u.id === selected),
    b = state.builds[active],
    c = b.cfg[selected],
    before = clone(state), previousResult=results[active],
    relic=k.startsWith("cave") || k==="planar",
    gearChange=k.startsWith("gear") || k==="mod" || relic,
    oldItem=k==="mod"?c.mod:k==="planar"?c.planar:k.startsWith("cave")?c.cave[+k.slice(-1)]:k.startsWith("gear")?c.gear[+k.slice(-1)]:0;
  if(gearChange) $("gearImpact").hidden=true;
  if(t.dataset.panel){
    const key=t.dataset.panel;
    if(!t.checkValidity()){t.reportValidity();return;}
    c.panel??={};
    if(t.value==="")delete c.panel[key];else c.panel[key]=Number(t.value)/(S.pct.has(key)?100:1);
    panelOpen=true;
  }else if (k === "bname") (state.builds.find(x=>x.rollId===b.rollParent)||b).rollName = t.value.trim() || "方案 " + (active + 1);
  else if (k === "speedfix") {
    if (t.value && !t.checkValidity()) {
      t.reportValidity();
      return;
    }
    u.speed = t.value ? +t.value : null;
  } else if (k === "position") {
    moveRole(u.id,t.value,0);return;
  }
  else if (k.startsWith("gear")) {
    c.gear[+k.slice(-1)] = +t.value;
    if(c.fleetTransformed)c.fleetTransformed=c.fleetTransformed.filter(i=>i!==+k.slice(-1));
    state.options.gems = Math.max(state.options.gems || 0, S.wornGems(state.team,b.cfg));
  }
  else if (k.startsWith("cave")) c.cave[+k.slice(-1)] = +t.value;
  else if (k==="cone" || k==="coneRank") c[k]=Number(t.value);
  else if (["star", "eid", "mod", "planar"].includes(k)) c[k] = +t.value;
  else if (k === "policy") c.policy = t.value;
  else if (k==="history") {
    if (!t.value || !t.checkValidity()) { t.reportValidity(); return; }
    c.history=Number(t.value);
  }
  else if(k==="dragonTrait")c.dragonTrait=Number(t.value);
  else if(k==="appointed") c.target=Number(t.value);
  else if(k==="forgeTarget")c.forgeTarget=Number(t.value);
  else if(k==="supportTarget") c.supportTarget=Number(t.value);
  else if(t.dataset.fleet!==undefined){
    const i=Number(t.dataset.fleet);c.fleetTransformed=(c.fleetTransformed||[]).filter(x=>x!==i);
    if(t.checked)c.fleetTransformed.push(i);
  }
  else if (k === "receiveDancePower") c.receiveDancePower = t.value === "1";
  else return;
  try {
    checkFile(state);
  } catch (err) {
    state = before;
    render();
    message(err.message, true);
    return;
  }
  globalChange();
  if (gearChange && oldItem!==Number(t.value)) gearImpact(previousResult,results[active],r.name,oldItem,Number(t.value),relic);
  if(k==="cone" || k==="coneRank"){
    const label=DB.cones[c.cone??r.trial.coneId]?.name||"空光锥",a=previousResult.total,now=results[active].total;
    if(Number.isFinite(now) && Number.isFinite(a)){
      const box=$("gearImpact");box.textContent=r.name+" · "+label+" · "+state.options.av+" AV "+damageComparison(previousResult,results[active]);
      box.hidden=false;clearTimeout(gearToastTimer);gearToastTimer=setTimeout(()=>box.hidden=true,6500);
    }
  }
};
$("population").onchange = e => {
  const t=e.target, old=state.options[t.id];
  if (!t.value || !t.checkValidity()) { t.reportValidity(); return; }
  state.options[t.id]=Number(t.value);
  try { checkFile(state); }
  catch (err) { state.options[t.id]=old; render(); message(err.message,true); return; }
  globalChange();
};
$("editor").addEventListener("toggle",e=>{if(e.target.id==="customPanel")panelOpen=e.target.open;},true);
let gearField="";
function drawGearPicker() {
  const select=$(gearField);if(!select)return;
  const needle=$("gearSearch").value.trim();
  $("gearGrid").innerHTML=Array.from(select.options).filter(o=>o.text.includes(needle)).map(o=>{
    const img=IMG["gear"+o.value];
    return '<button type="button" data-choice="'+esc(o.value)+'" '+(o.selected?'aria-pressed="true"':'')+'>'+
      (img?'<img loading="lazy" alt="" src="'+img+'">':'')+'<span>'+esc(o.text)+'</span></button>';
  }).join("");
}
$("gearSearch").oninput=drawGearPicker;
$("gearGrid").onclick=e=>{const b=e.target.closest("[data-choice]");if(!b)return;
  const select=$(gearField);$("gearDialog").close();select.value=b.dataset.choice;select.dispatchEvent(new Event("change",{bubbles:true}));};
$("closeGear").onclick=()=>$("gearDialog").close();
$("editor").onclick = (e) => {
  if(e.target.dataset.gearPick){gearField=e.target.dataset.gearPick;$("gearSearch").value="";drawGearPicker();$("gearDialog").showModal();return;}
  if(e.target.id==="resetPanel"){delete state.builds[active].cfg[selected].panel;panelOpen=true;globalChange();return;}
  if (e.target.id === "unassign") {
    state.team = state.team.filter((x) => x.id !== selected);
    if(state.options.mazeLeader===selected)state.options.mazeLeader=0;
    for (const b of state.builds) {
      delete b.cfg[selected];
      for(const v of Object.values(b.cfg)){if(v.target===selected)v.target=0;if(v.supportTarget===selected)v.supportTarget=0;}
      const p=b.cfg.investments;
      if(p){
        for(const l of p.lights){if(l.owner===selected)l.owner=0;if(l.master===selected)delete l.master;}
        for(const k of ['leader','rewardOwner','badgeOwner'])if(p[k]===selected)p[k]=0;
        for(const k of ['visits','diamonds'])if(p[k])delete p[k][selected];
        if(p.blueStars)p.blueStars=p.blueStars.filter(id=>id!==selected);
        for(const item of p.ahaLoans||[])if(item.owner===selected)item.owner=0;
      }
    }
    state.options.dancers = state.options.dancers.map((v) => (v === selected ? 0 : v));
    globalChange();
  }
};
$("chips").onclick = (e) => {
  const b=e.target.closest("[data-series]");
  if(!b || +b.dataset.series===active)return;
  active=+b.dataset.series;
  render();
  $("chips").children[active]?.focus({preventScroll:true});
};
$("buildbar").onclick = (e) => {
  const b = e.target.closest("[data-build]");
  if (b) {
    active = +b.dataset.build;
    render();
  }
};
$("clone").onclick = () => {
  if (state.builds.filter(b=>!b.rollParent).length >= 8) return;
  const b = clone(state.builds[active]);
  b.name=(b.rollName||b.name)+" 副本";for(const k of Object.keys(b))if(k.startsWith("roll"))delete b[k];
  state.builds.push(b);
  active = state.builds.length - 1;
  globalChange();
};
$("removebuild").onclick = () => {
  if (state.builds.length < 2) return;
  const b=state.builds[active],id=b.rollParent||b.rollId;
  if(state.builds.every(x=>x.rollId===id||x.rollParent===id))return;
  state.builds=state.builds.filter(x=>x!==b && x.rollParent!==id && x.rollId!==id);
  active = Math.max(0, active - 1);
  globalChange();
};
function moveRole(id,side,swapId) {
  const from=state.team.findIndex(u=>u.id===id), to=state.team.findIndex(u=>u.id===swapId);
  if(from<0 || from===to || !["Front","Back"].includes(side))return;
  const before=clone(state),u=state.team[from],oldSide=u.side;
  if(to>=0){
    const v=state.team[to];u.side=v.side;v.side=oldSide;
    state.team[from]=v;state.team[to]=u;
  }else{
    if(oldSide!==side && state.team.filter(v=>v.side===side).length>=DB.scenario[side.toLowerCase()]){
      render();message(sideName(side)+"已满。拖到角色标签上可交换两人的位置。",true);return;
    }
    state.team.splice(from,1);u.side=side;
    let index=state.team.findLastIndex(v=>v.side===side);
    if(index<0)index=side==="Front"?-1:state.team.length-1;
    state.team.splice(index+1,0,u);
  }
  const front=new Set(state.team.filter(v=>v.side==="Front").map(v=>v.id));
  if(!front.has(state.options.mazeLeader))state.options.mazeLeader=0;
  for(const b of state.builds)for(const v of state.team){
    const c=b.cfg[v.id];if(c.target && !front.has(c.target))c.target=0;
    if(c.supportTarget && !front.has(c.supportTarget))c.supportTarget=0;
  }
  try{checkFile(state);}catch(err){state=before;render();message(err.message,true);return;}
  selected=id;globalChange();
}
let dragged=0;
const board=$("roster");
function clearPreview(){
  for(const el of board.querySelectorAll(".swap-preview,.lane-preview"))el.classList.remove("swap-preview","lane-preview");
}
function stopDrag(){
  clearPreview();dragged=0;board.classList.remove("dragging");
  $("formationHint").textContent="拖到角色上交换位置，拖到区域底部移到队尾。";
}
board.addEventListener("dragstart",e=>{
  const slot=e.target.closest("[data-unit]");if(!slot)return;
  dragged=+slot.dataset.unit;e.dataTransfer.effectAllowed="move";e.dataTransfer.setData("text/plain",String(dragged));
  board.classList.add("dragging");
});
board.addEventListener("dragover",e=>{
  const lane=e.target.closest("[data-side]");if(!dragged || !lane)return;
  const slot=e.target.closest("[data-unit]"), side=lane.dataset.side;
  const full=state.team.filter(v=>v.side===side).length>=DB.scenario[side.toLowerCase()];
  const denied=!slot && full && state.team.find(v=>v.id===dragged).side!==side;
  e.preventDefault();e.dataTransfer.dropEffect=denied?"none":"move";
  clearPreview();
  if(slot)slot.classList.add("swap-preview");else if(!denied)lane.classList.add("lane-preview");
  $("formationHint").textContent=denied?sideName(side)+"已满，可与队员交换。":slot?
    nameOf(dragged)+" ↔ "+nameOf(+slot.dataset.unit):nameOf(dragged)+" → "+sideName(side)+"队尾";
});
board.addEventListener("dragleave",e=>{if(!board.contains(e.relatedTarget))clearPreview();});
board.addEventListener("drop",e=>{
  const lane=e.target.closest("[data-side]");if(!dragged||!lane)return;
  e.preventDefault();const id=dragged,other=+(e.target.closest("[data-unit]")?.dataset.unit||0);
  stopDrag();moveRole(id,lane.dataset.side,other);
});
board.addEventListener("dragend",stopDrag);
$("roster").onclick = (e) => {
  const b = e.target.closest("[data-unit]");
  if (b) {
    selected = +b.dataset.unit;
    render();
  }
};
function choices() {
  const q = $("search").value.toLowerCase().trim(),
    own = new Set(state.team.map((u) => role(u.id).aid));
  $("choices").innerHTML =
    DB.roles
      .filter((r) =>
        [r.name, r.id, ...r.traits.map((i) => DB.traits[i]?.name)].join(" ").toLowerCase().includes(q),
      )
      .map(
        (r) =>
          '<button class="choice" ' +
          (own.has(r.aid) ? "disabled" : "") +
          ' data-choose="' +
          r.id +
          '">' +
          portrait(r) +
          "<div><b>" +
          esc(r.name) +
          "</b><small>" +
          "赋能 · "+sideName(r.side) +
          " · " +
          r.cost +
          " 费" +
          (own.has(r.aid) ? " · 已上阵" : "") +
          "</small></div></button>",
      )
      .join("") || '<span class="empty">无匹配角色</span>';
}
$("startTeam").onclick=()=>$("add").click();
$("startLoad").onclick=()=>$("load").click();
$("add").onclick = () => {
  $("search").value = "";
  choices();
  $("picker").showModal();
  $("search").focus();
};
$("close").onclick = () => $("picker").close();
$("search").oninput = choices;
$("choices").onclick = (e) => {
  const el = e.target.closest("[data-choose]");
  if (!el || el.disabled) return;
  const r = role(+el.dataset.choose);
  const preferred=r.side==="Back"?"Back":"Front",other=preferred==="Back"?"Front":"Back";
  const side=state.team.filter(u=>u.side===preferred).length<DB.scenario[preferred.toLowerCase()]?preferred:other;
  const bfr = clone(state);
  state.team.push({ id: r.id, side });
  for (const b of state.builds) b.cfg[r.id] = S.defaults(r);
  try {
    checkFile(state);
  } catch (err) {
    state = bfr;
    $("picker").close();
    message(err.message, true);
    return;
  }
  selected = r.id;
  $("picker").close();
  globalChange();
};
function combatTeam(){
  const summoned=(results[active]?.units||[]).filter(u=>u.summoned);
  return [...state.team,...summoned];
}
function actorControls() {
  const choices = [["team", "全队"], ["trait", "羁绊本体"], ["strategy","投资策略本体"], ...combatTeam().map((u) => [u.id, nameOf(u.id)+(u.summoned?" · 召入":"")])];
  const enemies=new Map();
  for(const r of results)for(const e of r.line?.at(-1)?.enemies||[])enemies.set('foe/'+e.slot+'/'+e.id,'敌方 · '+e.name);
  choices.push(...enemies);
  if (!choices.some(([k]) => String(k) === String(subject))) subject = "team";
  $("actor").innerHTML = opts(choices, subject);
  const mets =
    subject === "team"
      ? [["total", "累计伤害"],...(state.options.enemyMode==="encounter"?[["mainDamage","仅对 1 号敌人的有效伤害"],["otherDamage","仅对其余敌人的有效伤害"],["hpLoss","累计扣血"],["absorbed","共有护盾吸收"],["excess","溢出与免死挡下"],["formulaDamage","已结算公式伤害（含溢出）"]]:[])]
      : subject === "trait"
        ? [["trait", "羁绊自身累计伤害"]]
        : subject==="strategy" ? [["strategy","策略自身累计伤害"]]
        : String(subject).startsWith("foe/")?[["remainingHP","剩余总生命（含后续血条）"],["currentHP","本阶段生命"],["damageTaken","累计有效承伤"],["phase","当前阶段"],["foeTough","当前白韧"],["foeTurns","自然回合次数"],["turns","回合内行动次数"],["maxHP","本管生命上限"],["atk","敌方攻击"],["def","敌方防御"],["liveSpeed","敌方当前速度"],["dist","行动距离"],["foeWait","距自然行动的有效 AV"],["stancesLeft","剩余韧性条"],["damageFactor","关卡及状态减伤后保留比例"]]:Object.entries(mNames).sort(([a], [b]) => Number(b === "damage") - Number(a === "damage"));
  if (!mets.some(([k]) => k === metric)) metric = mets[0][0];
  $("metric").innerHTML = opts(mets, metric);
  $("scale").value = axis;
}
function value(r, t, who = subject, m = metric) {
  if (!r?.line) return NaN;
  const z = S.at(r.line, t);
  const delta=r.skips?.some(s=>t>=s.start && t<s.end)||t>r.line.at(-1).t?0:Math.max(0,t-z.t);
  if(String(who).startsWith("foe/")){
    const [,slot,id]=who.split('/'),e=z.enemies?.find(v=>v.slot===+slot&&v.id===+id);
    if(e && (m==='dist'||m==='foeWait')){
      const speed=e.hp>0&&!e.locked?e.liveSpeed:0;
      const distance=Math.max(0,e.dist-speed*delta);
      return m==='dist'?distance:speed?distance/speed:NaN;
    }
    return e?e[({currentHP:'hp',foeTough:'shield'})[m]||m]:NaN;
  }
  if (who === "team") return z[m];
  if (who === "trait") return z.trait;
  if (who === "strategy") return z.strategy;
  const u = z.units[who];
  if (!u) return NaN;
  if (m === "energy" && u.chargeRate) return Math.min(u.energyCap, u.energy + u.chargeRate * delta);
  if(m==="distance")return u.actionSpeed?Math.max(0,u.distance-u.actionSpeed*delta):NaN;
  if(m==="waitAV")return u.actionSpeed?Math.max(0,u.waitAV-delta):NaN;
  return u[m];
}
function ratio(v, base) {
  return Number.isFinite(v) && base > 0 ? v / base : NaN;
}
const svgNS = "http://www.w3.org/2000/svg";
function shape(parent, tag, attrs, str) {
  const n = document.createElementNS(svgNS, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  if (str != null) n.textContent = str;
  parent.append(n);
  return n;
}
let openingChoice=null,hitCursor=Infinity,hitSeries=null;
const openingCache=new WeakMap();
function openingPoints(r){
  if(!r.logs)return [];
  if(openingCache.has(r))return openingCache.get(r);
  const series=[{total:0,mainDamage:0,otherDamage:0,hpLoss:0,absorbed:0,excess:0,formulaDamage:0}];
  for(const [index,x] of r.logs.entries()){
    if(x.av>0)break;
    if(!x.amount || x.kind==='incoming')continue;
    const prev=series.at(-1);
    series.push({index,total:prev.total+(x.effective??x.amount),formulaDamage:prev.formulaDamage+x.amount,
      mainDamage:prev.mainDamage+(x.slot===1?x.effective??x.amount:0),otherDamage:prev.otherDamage+(x.slot!==1?x.effective??x.amount:0),
      hpLoss:prev.hpLoss+(x.hpLoss||0),absorbed:prev.absorbed+(x.absorbed||0),excess:prev.excess+(x.excess||0)});
  }
  openingCache.set(r,series);
  return series;
}
function plotInfo(){
  const valid=results.filter(r=>r.line?.length),r=results[active],end=r?.line?.at(-1);
  const encounter=state.options.enemyMode==='encounter';
  const canExpand=encounter && subject==='team' && valid.some(r=>openingPoints(r).length>1);
  const instant=valid.length>0 && valid.every(r=>r.line.at(-1).t===0);
  hitSeries=canExpand && (openingChoice??instant)?results.map(openingPoints):null;
  $("curveInfo").hidden=!encounter || !valid.length;
  $("avQuery").hidden=!!hitSeries;$("hitQuery").hidden=!hitSeries;
  $("toggleOpening").hidden=!canExpand;
  $("toggleOpening").textContent=hitSeries?'返回 AV 曲线':'展开 0 AV';
  const fullClock=Math.max(0,...valid.filter(v=>!v.victory).map(v=>v.fieldClock||0));
  $("showFullBattle").hidden=fullClock<=state.options.av || fullClock>2000;
  $("showFullBattle").dataset.clock=fullClock;
  $("showFullBattle").textContent='看完整关卡 · '+number(fullClock)+' AV';
  const g=r?.difficultyReport?.stageGroup;
  const foe=end?.enemies?.[0];
  const group=g?'推定组 #'+g+' · 生命 ×'+number(DB.encounters.groups[g][2],6):'未套用关卡组';
  const locked=foe && Encounters.rows(DB,state.options).slots[0]?.firstHP!=null;
  $("curveScope").textContent=hitSeries?'0 AV 内逐笔累计 · 横轴为各方案的出伤序号':
    foe?'首个敌人 · 难度 '+foe.difficulty+' · '+(locked?'首管生命手填':group):'行动值 AV';
  const lastSkip=r?.skips?.at(-1);
  let hint='';
  if(hitSeries)hint=(instant?'本次模拟在行动条首次推进前结束。':'')+'开场共 '+(hitSeries[active].length-1)+' 笔伤害。不同方案的同一序号可能来自不同动作。';
  else if(end && r.victory)hint='估计 '+number(end.t,4)+' AV 清场'+(lastSkip?'，实际走条 '+number(end.effectiveAV,3)+' AV，罚时 '+number(end.t-end.effectiveAV,3)+' AV':'')+'。曲线到此结束。';
  else if(end && lastSkip && lastSkip.end>=end.t-1e-8)hint=lastSkip.actor+' 触发致命罚时。橙色区间不走条，当前窗口实际推进 '+number(end.effectiveAV,3)+' AV。';
  else if(end)hint='当前方案已模拟至 '+number(end.t,3)+' AV，仍有敌人存活。';
  $("curveHint").textContent=hint;
  if(hitSeries){
    const max=Math.max(...hitSeries.map(a=>a.length-1));
    hitCursor=Math.min(hitCursor,max);$("hitNumber").max=max;
    return max;
  }
  return visibleHorizon();
}
function sample(t) {
  if(hitSeries)return hitSeries.map(a=>a[Math.min(hitCursor,a.length-1)]?.[metric]??NaN);
  return results.map((r) => value(r, t));
}
function compact(v) {
  const a = Math.abs(v);
  return a >= 1e8 ? number(v / 1e8, 2) + "亿" : a >= 1e4 ? number(v / 1e4, 2) + "万" : number(v, 2);
}
function readout() {
  const encounter=state.options.enemyMode==='encounter';
  const current=results[active],history=current?.enemyHistory;
  const inspect=$("inspectEnemy"),[,slot,id]=String(subject).split('/');
  inspect.hidden=true;
  if(encounter && !hitSeries && history?.length){
    const index=history.findLastIndex(f=>f.av<=cursor+1e-9);
    const frame=history[index],unit=frame?.units.find(x=>x.slot===+slot&&x.id===+id)??(!id?frame?.units[0]:null);
    if(unit){
      inspect.hidden=false;
      inspect.title=unit.name+' · 最近结算节点 '+number(frame.av,5)+' AV';
      const key=id?({
        remainingHP:'all',currentHP:'current',maxHP:'hp',liveSpeed:'speed',foeTough:'tough',stancesLeft:'tough',
        foeWait:'dist',damageFactor:'damageFactor',phase:'all',foeTurns:'turns',turns:'turns',
        atk:'atk',def:'def',damageTaken:'damageTaken',dist:'dist'
      })[metric]:'current';
      inspect.onclick=()=>showMath(current,index,unit.slot,key);
    }
  }
  const secondary=i=>{
    if(!encounter || subject!=='team' || !['total','formulaDamage'].includes(metric) || !results[i].line)return '';
    const z=hitSeries?hitSeries[i][Math.min(hitCursor,hitSeries[i].length-1)]:S.at(results[i].line,cursor);
    return '<br><small class="subtle">'+(metric==='total'?'含溢出 '+compact(z.formulaDamage):'有效 '+compact(z.total))+
      (Number.isFinite(z.mainDamage)?'<br>1 号 '+compact(z.mainDamage)+' · 其余 '+compact(z.otherDamage):'')+'</small>';
  };
  $("openReplay").disabled=!results.some(r=>r.logs?.length);
  const vs = sample(cursor),
    base = vs[baseline];
  $("cursor").value = Number(cursor.toFixed(5));
  if(hitSeries)$("hitNumber").value=hitCursor;
  $("readouts").innerHTML =
    "<thead><tr><th>方案</th><th>" +
    esc($("metric").selectedOptions[0]?.textContent) +
    "</th><th>相对基准</th><th>差值</th>"+(encounter?"<th>清场 AV</th>":"")+"</tr></thead><tbody>" +
    vs
      .map(
        (v, i) =>
          '<tr><td><i class="dot" style="background:' +
          colors[i%colors.length] +
          '"></i>' +
          esc(state.builds[i].name) +
          (i === baseline ? ' <small class="subtle">基准</small>' : "") +
          "</td><td>" +
          pretty(v, metric) + secondary(i) +
          "</td><td>" +
          (Number.isFinite(ratio(v, base)) ? number(ratio(v, base) * 100, 3) + "%" : "—") +
          "</td><td>" +
          pretty(Math.abs(v-base)<=32*Number.EPSILON*Math.max(1,Math.abs(v),Math.abs(base))?0:v-base, metric) +
          "</td>"+(encounter?"<td>"+(results[i].victory?number(results[i].line.at(-1).t,4):results[i].error?"—":"未清场")+"</td>":"")+"</tr>",
      )
      .join("") +
    "</tbody>";
  $("resultnote").innerHTML =
    (encounter?'队伤 = 实际扣血 + 共有护盾吸收。公式伤害含溢出和免死挡下的部分，仅统计至战斗结束。橙色区间为致命罚时。':'单目标木桩对照。')+'暴击取期望。 <button id="scopejump" style="border:0;color:var(--blue);padding:0">查看本队缺项</button>';
  const phases=results[active]?.phaseEvents||[];
  if(phases.length)$("resultnote").insertAdjacentHTML("beforeend",'<ol class="phase-list">'+phases.map(x=>'<li><button data-phase-log="'+x.logIndex+'">'+esc(phaseCaption(x))+' ›</button></li>').join('')+'</ol>');
  const gaps=state.team.filter(u=>mechanismAudit.roles[u.id]?.[u.side]?.zero);
  if(gaps.length)$("resultnote").append(document.createTextNode("　参考回归中未观测到个人出伤："+gaps.map(u=>nameOf(u.id)).join("、")+"。可在角色覆盖提示查看。"));
  if ($("teamstats").open) teamTable();
  if($("actionsView").open) actionTimeline();
}
function phaseCaption(x){
  return number(x.av,4)+' AV　'+x.target+' 第 '+x.phase+' 管耗尽 · '+x.actor+' '+(x.action?x.action+' / ':'')+x.label;
}
function actionTimeline(){
  const id=Number(subject)||selected;
  $("actionRows").innerHTML=results.map((r,i)=>{
    const rows=(r.logs||[]).filter(x=>x.id===id && x.label.startsWith("自然 · "));
    return '<div class="action-lane"><b style="color:'+colors[i%colors.length]+'">'+esc(state.builds[i].name)+'</b><span>'+
      (rows.map(x=>'<button data-time="'+x.av+'" title="'+esc(x.label)+'">'+number(x.av,3)+'</button>').join(" ")||"窗口内无自然行动")+"</span></div>";
  }).join("");
  $("actionOwner").textContent=nameOf(id)+" · 自然行动时刻（AV）";
}
$("actionsView").ontoggle=()=>{if($("actionsView").open)actionTimeline();};
$("actionRows").onclick=e=>{const v=e.target.dataset.time;if(v!=null){cursor=Number(v);draw();}};
function teamTable() {
  const z = results[+$("statbuild").value],
    keys = ["damage", "front", "back", "shared", "speed","actionSpeed","waitAV","turns", "atk", "hp", "def", "energy", "be", "crit", "cd"];
  $("teamtable").innerHTML =
    "<thead><tr><th>角色</th>" +
    keys.map((k) => "<th>" + mNames[k] + "</th>").join("") +
    "</tr></thead><tbody>" +
    combatTeam()
      .map(
        (u) =>
          "<tr><td>" +
          esc(nameOf(u.id)) +
          "</td>" +
          keys.map((k) => "<td>" + pretty(value(z, cursor, u.id, k), k) + "</td>").join("") +
          "</tr>",
      )
      .join("") +
    "</tbody>";
}
$("teamstats").ontoggle = () => {
  if ($("teamstats").open) teamTable();
};
$("statbuild").onchange = teamTable;
$("baseline").onchange = (e) => {
  baseline = +e.target.value;
  $("scale").options[1].textContent = "相对" + state.builds[baseline].name;
  draw();
};
$("exportcurves").onclick = () => {
  const keys = ["damage", "shared","sharedSpeed", ...Object.keys(S.metrics)],
    rows = [
      [
        "方案",
        "行动值",
        "队伍累计伤害",
        "羁绊自身累计伤害",
        "投资策略自身累计伤害",
        "角色ID",
        "角色",
        "站位",
        ...keys.map((k) => mNames[k]),
        "累计公式伤害","累计扣血","累计吸盾","累计溢出与免死","实际推进 AV",
      ],
    ];
  for (const [i, z] of results.entries())
    if (z.line)
      for (const step of z.line)
        for (const u of z.units)
          rows.push([
            state.builds[i].name,
            step.t,
            step.total,
            step.trait,
            step.strategy,
            u.id,
            nameOf(u.id),
            sideName(u.side),
            ...keys.map((k) => step.units[u.id][k]),
            step.formulaDamage??step.total,step.hpLoss??"",step.absorbed??"",step.excess??"",step.effectiveAV,
          ]);
  download(
    "全员行动值曲线.csv",
    "\ufeff" + rows.map((r) => r.map((v) => '"' + String(v).replaceAll('"', '""') + '"').join(",")).join("\r\n"),
    "text/csv;charset=utf-8",
  );
};
function draw() {
  const tip=$("plotTip");tip.hidden=true;
  const p = $("plot"),
    wrap = $("plotwrap");
  if(!state.team.length){
    p.replaceChildren();hitSeries=null;$("curveInfo").hidden=true;
    $("readouts").replaceChildren();$("resultnote").replaceChildren();
    return;
  }
  if (!wrap.clientWidth) return;
  p.replaceChildren();
  const w = Math.max(260, wrap.clientWidth),
    h = wrap.clientHeight || 244,
    L = w < 500 ? 50 : 65,
    R = 15,
    T = 16,
    B = 32,
    W = w - L - R,
    H = h - T - B,
    maxT = plotInfo();
  p.setAttribute("aria-label",hitSeries?"0 AV 按出伤序号累计":"不同方案的行动值曲线");
  p.setAttribute("viewBox", "0 0 " + w + " " + h);
  let ts = hitSeries?Array.from({length:maxT+1},(_,j)=>j):[...new Set([0, maxT, ...results.flatMap((r) => r.line?.map((z) => z.t) || [])])].sort(
    (a, b) => a - b,
  );
  const continuous=["waitAV","distance","dist","foeWait"].includes(metric);
  if(continuous){
    const knots=ts;
    ts=knots.flatMap((t,i)=>i && t>knots[i-1]?[
      ...(axis==="ratio"?Array.from({length:7},(_,j)=>knots[i-1]+(t-knots[i-1])*(j+1)/8):[]),
      t-Math.min(1e-8,(t-knots[i-1])/2),t]:[t]);
  }
  const plotValue=(i,t)=>hitSeries?hitSeries[i][t]?.[metric]??NaN:
    t>results[i].line?.at(-1).t?NaN:value(results[i],t);
  const series = results.map((r,i) =>
    ts.map((t) => {
      const v = plotValue(i,t);
      return axis === "ratio" ? ratio(v, plotValue(baseline,t)) * 100 : v;
    }),
  );
  let sampledMin = Infinity,
    sampledMax = -Infinity;
  for (const s of series)
    for (const v of s)
      if (Number.isFinite(v)) {
        sampledMin = Math.min(sampledMin, v);
        sampledMax = Math.max(sampledMax, v);
      }
  let min = Math.min(0, sampledMin),
    max = Math.max(0, sampledMax);
  if (axis === "ratio" && Number.isFinite(sampledMax)) {
    min = Math.min(sampledMin, 100);
    max = Math.max(sampledMax, 100);
    const pad = Math.max((max - min) * 0.12, 0.5);
    min = Math.max(0, min - pad);
    max += pad;
  } else max = max ? max * 1.05 : 1;
  const X = (t) => L + (maxT ? t / maxT : 0) * W,
    Y = (v) => T + H - ((v - min) / (max - min)) * H;
  const txt = (x, y, s, an = "end") =>
    shape(
      p,
      "text",
      {
        x,
        y,
        "text-anchor": an,
        fill: "#ddd9f2",
        "font-size": 12,
        "font-family": "Bahnschrift, Microsoft YaHei UI, sans-serif",
      },
      s,
    );
  if(!hitSeries)for(const gap of results[active]?.skips||[]){
    const width=Math.max(1,X(gap.end)-X(gap.start));
    const band=shape(p,"rect",{x:X(gap.start),y:T,width,height:H,fill:"#d8854b",opacity:.18});
    shape(band,"title",{},gap.actor+" 致命罚时 "+number(gap.start)+"–"+number(gap.end)+" AV");
    if(width>=48){
      const span=gap.end-gap.start;
      const label=(width>100 && gap.actor.length<=5?gap.actor+" ":"")+"罚时 "+number(span,1);
      const text=shape(p,"text",{x:X(gap.start)+width/2,y:T+16,"text-anchor":"middle",fill:"#ffca93","font-size":11},label);
      if(text.getComputedTextLength()>width-4)text.textContent="罚时";
    }
  }
  for (let j = 0; j < 5; j++) {
    let v = min + ((max - min) * j) / 4,
      y = Y(v);
    shape(p, "line", {
      x1: L,
      y1: y,
      x2: w - R,
      y2: y,
      stroke: "#665c81",
      "stroke-dasharray": j ? "3 4" : "none",
    });
    txt(
      L - 6,
      y + 4,
      axis === "ratio" ? number(v, 1) + "%" : S.pct.has(metric) ? number(v * 100, 1) + "%" : compact(v),
    );
  }
  const ticks=hitSeries?Math.min(maxT,5):5;
  for (let j = 0; j <= (maxT ? ticks : 0); j++) {
    const t = hitSeries?Math.round(maxT*j/ticks):(maxT*j)/ticks;
    txt(X(t), h - 9, number(t, 2), j === ticks ? "end" : "middle");
  }
  if (axis === "ratio" && min <= 100 && max >= 100)
    shape(p, "line", { x1: L, y1: Y(100), x2: w - R, y2: Y(100), stroke: "#8d9e9c", "stroke-dasharray": "6 3" });
  for (let i = series.length - 1; i >= 0; i--) {
    let path = "",
      on = false,
      last = NaN;
    series[i].forEach((v, j) => {
      if (!Number.isFinite(v)) {
        on = false;
        return;
      }
      const x = X(ts[j]).toFixed(2),
        y = Y(v).toFixed(2);
      if (!on) {
        const opening=j===0 && axis==="value" && ["total","mainDamage","otherDamage","damage","trait","strategy","damageTaken","hpLoss","absorbed","excess","formulaDamage"].includes(metric);
        path += "M" + x + " " + (opening?Y(0).toFixed(2)+"V":"") + y;
        if(!hitSeries && opening && v>0 || maxT===0)shape(p,"circle",{cx:x,cy:y,r:4,fill:plotColors[i%plotColors.length]});
        on = true;
      } else if(continuous){path+="L"+x+" "+y;
      } else if (metric === "energy" && axis === "value" && subject !== "team" && subject !== "trait") {
        const prev = S.at(results[i].line, ts[j - 1]),
          u = prev.units[subject];
        path +=
          "L" + x + " " + Y(Math.min(u.energyCap, last + u.chargeRate * (ts[j] - ts[j - 1]))).toFixed(2) + "V" + y;
      } else path += "H" + x + "V" + y;
      if((j===series[i].length-1 || !Number.isFinite(series[i][j+1])) && (hitSeries || results[i].victory)){
        const dot=shape(p,"circle",{cx:x,cy:y,r:3.5,fill:plotColors[i%plotColors.length],stroke:"white"});
        shape(dot,"title",{},state.builds[i].name+" · "+(hitSeries?"第 "+ts[j]+" 笔":number(ts[j],5)+" AV 清场"));
      }
      last = v;
    });
    shape(p, "path", {
      d: path,
      fill: "none",
      stroke: plotColors[i%plotColors.length],
      "stroke-width": i===active?2.8:2.25,
      "stroke-linejoin": "round",
      "stroke-dasharray": i === 0 ? "none" : i % 3 === 1 ? "7 3" : i % 3 === 2 ? "2 3" : "10 2 2 2",
    });
  }
  const phaseTimes=new Map();
  for(const e of results[active]?.phaseEvents||[]){
    const position=hitSeries?hitSeries[active].findIndex(p=>p.index===e.logIndex):e.av;
    if(position<0)continue;
    if(!phaseTimes.has(position))phaseTimes.set(position,[]);
    phaseTimes.get(position).push(phaseCaption(e));
  }
  for(const [av,labels] of phaseTimes){
    const x=X(av),mark=shape(p,"polygon",{points:`${x-5},${T-7} ${x+5},${T-7} ${x},${T}`,fill:"#fed083"});
    shape(mark,"title",{},labels.join("\n"));
  }
  const marker = shape(p, "line", {
    x1: X(hitSeries?hitCursor:cursor),
    y1: T,
    x2: X(hitSeries?hitCursor:cursor),
    y2: h - B,
    stroke: "#f0ddba",
    "stroke-dasharray": "2 3",
  });
  const update = (e) => {
    const b = p.getBoundingClientRect();
    const pos = Number(
      Math.max(0, Math.min(maxT, ((((e.clientX - b.left) * w) / b.width - L) / W) * maxT)).toFixed(4),
    );
    if(hitSeries)hitCursor=Math.round(pos);else cursor=pos;
    marker.setAttribute("x1", X(hitSeries?hitCursor:cursor));
    marker.setAttribute("x2", X(hitSeries?hitCursor:cursor));
    readout();
    if(!state.team.length)return;
    const t=hitSeries?hitCursor:cursor,x=X(t);
    tip.innerHTML='<b>'+(hitSeries?'0 AV · 第 '+t+' 笔':number(t,3)+' AV')+'</b>'+state.builds.map((build,i)=>{
      const v=plotValue(i,t),rel=ratio(v,plotValue(baseline,t));
      const label=!Number.isFinite(v)?(results[i].victory && !hitSeries && t>results[i].line.at(-1).t?'已清场':'—'):
        axis==='ratio'?(Number.isFinite(rel)?number(rel*100,3)+'%':'—'):pretty(v,metric);
      return '<div style="color:'+plotColors[i%plotColors.length]+'"><span>'+esc(build.name)+'</span><strong>'+label+'</strong></div>';
    }).join('');
    tip.hidden=false;
    tip.style.left=Math.max(4,Math.min(w-tip.offsetWidth-4,x+tip.offsetWidth+16>w?x-tip.offsetWidth-12:x+12))+'px';
  };
  p.onpointerleave=()=>{tip.hidden=true;};
  p.onpointercancel=()=>{tip.hidden=true;};
  p.onpointerup=e=>{if(e.pointerType!=='mouse')tip.hidden=true;};
  p.onpointermove = (e) => {
    if (e.pointerType === "mouse" || e.buttons) update(e);
  };
  p.onpointerdown = update;
  readout();
}
$("resultnote").onclick = (e) => {
  if(e.target.dataset.phaseLog!=null)return openReplay(active,+e.target.dataset.phaseLog);
  if (e.target.id === "scopejump") {
    $("libtype").value = "scope";
    showTab("library");
  }
};
$("actor").onchange = (e) => {
  subject = e.target.value;
  metric = subject === "team" ? "total" : subject === "trait" || subject==="strategy" ? subject : "damage";
  actorControls();
  draw();
};
$("metric").onchange = (e) => {
  metric = e.target.value;
  draw();
};
$("scale").onchange = (e) => {
  axis = e.target.value;
  draw();
};
$("av").onchange = (e) => {
  const t = e.target;
  if (!t.value || !t.checkValidity()) {
    t.reportValidity();
    return;
  }
  const old = state.options.av;
  state.options.av = +t.value;
  if (cursor === old || cursor > state.options.av) cursor = state.options.av;
  globalChange();
};
$("endpoint").onclick = () => {
  if(hitSeries)hitCursor=Infinity;else cursor = visibleHorizon();
  draw();
};
$("toggleOpening").onclick=()=>{openingChoice=!hitSeries;hitCursor=Infinity;draw();};
$("hitNumber").onchange=e=>{hitCursor=e.target.checkValidity()&&e.target.value!==""?+e.target.value:Infinity;draw();};
$("showFullBattle").onclick=()=>{
  const end=Number($("showFullBattle").dataset.clock);
  if(end>0){state.options.av=cursor=end;globalChange();}
};
$("cursor").onchange = (e) => {
  if (!e.target.value || !e.target.checkValidity()) {
    e.target.reportValidity();
    return;
  }
  cursor = +e.target.value;
  draw();
};
new ResizeObserver(() => draw()).observe($("plotwrap"));
function download(name, body, type) {
  const a = document.createElement("a"),
    url = URL.createObjectURL(new Blob([body], { type }));
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 3000);
}
$("save").onclick = () => download("入画奇航-方案.json", JSON.stringify(state, null, 2), "application/json");
$("load").onclick = () => $("file").click();
$("file").onchange = async (e) => {
  try {
    const f = e.target.files[0];
    if (!f) return;
    if (f.size > 1024 * 1024) throw Error("方案文件过大。");
    const loaded = checkFile(JSON.parse(await f.text()));
    state = loaded;
    active = 0;
    cursor = state.options.av;
    render();
    persist();
  } catch (err) {
    message("导入失败 · " + err.message, true);
  }
  e.target.value = "";
};
function eventFilters() {
  const b = $("eventbuild").value || 0,
    a = $("eventactor").value || "all";
  $("eventbuild").innerHTML = opts(
    state.builds.map((x, i) => [i, x.name]),
    b,
  );
  $("eventactor").innerHTML = opts(
    [["all", "所有来源"], ...[...new Set((results[+b]?.logs||[]).filter(e=>["enemy","enemyInsert","phase"].includes(e.kind)).map(e=>e.actor))].map(n=>["enemy-"+n,n]), ["0", "羁绊或场地"], ["-2","投资策略本体"], ...combatTeam().map((x) => [x.id, nameOf(x.id)])],
    a,
  );
  if (!$("events").hidden) eventList();
}
function filteredLog() {
  const z = results[+$("eventbuild").value],
    a = $("eventactor").value,
    q = $("eventfilter").value.trim();
  return (z?.logs || []).filter(
    (x) => (a === "all" || String(x.id) === a || a==="enemy-"+x.actor || a==="enemy-"+x.trigger) && (!q || [x.label, x.trigger, x.actor, x.phaseEnd?'第 '+x.phase+' 管耗尽':''].some((v) => v.includes(q))),
  );
}
function eventList() {
  const list = filteredLog(),
    size = 120,
    count = Math.max(1, Math.ceil(list.length / size));
  page = Math.min(page, count - 1);
  $("log").innerHTML =
    '<div class="readline"><span>' +
    number(list.length) +
    " 条记录 · " +
    (page + 1) +
    " / " +
    count +
    '</span><span><button id="prev" ' +
    (!page ? "disabled" : "") +
    '>上一页</button> <button id="next" ' +
    (page >= count - 1 ? "disabled" : "") +
    '>下一页</button></span></div><div class="logwrap"><table><thead><tr><th>行动值</th><th>归属</th><th>动作 / 伤害包</th><th>触发者</th><th>有效强度</th><th>伤害</th></tr></thead><tbody>' +
    list
      .slice(page * size, (page + 1) * size)
      .map(
        (x,i) =>
          "<tr><td>" +
          number(x.av, 4) +
          "</td><td>" +
          esc(x.actor) +
          "</td><td>" +
          esc(x.label)+(x.phaseEnd?' · 第 '+x.phase+' 管耗尽':'') +
          "</td><td>" +
          esc(x.trigger || "—") +
          "</td><td>" +
          number(x.power, 2) +
          "</td><td>" +
          (canInspect(x)?'<button type="button" class="packet" data-log="'+(page*size+i)+'">'+(x.penaltyDetail?"罚时明细":x.advance?"拉条明细":x.speedChange?"变速明细":x.enemyAction?"行动计算":x.kind==="state"||x.kind==="phase"?"数值变化":!x.amount?"计算明细":number(x.effective??x.amount,2))+'</button>':number(x.amount,2)) +
          "</td></tr>",
      )
      .join("") +
    "</tbody></table></div>";
}
for (const k of ["eventbuild", "eventactor", "eventfilter"])
  $(k).oninput = () => {
    page = 0;
    if(k==="eventbuild")eventFilters();else eventList();
  };
$("closePacket").onclick=()=>$("packetDialog").close();
function packetDetail(x) {
  const n=v=>Number(v).toLocaleString("zh-CN",{maximumSignificantDigits:13});
  const list=parts=>'<dl class="factors">'+(parts||[]).map(([k,v])=>'<dt>'+esc(k)+'</dt><dd>'+n(v)+'</dd>').join("")+'</dl>';
  $("packetTitle").textContent=x.actor+" · "+x.label;
  let body="<p>"+number(x.av,6)+" AV"+(x.trigger?" · "+esc(x.trigger):"")+"</p>";
  if(x.penaltyDetail){
    const d=x.penaltyDetail;
    const before=d.override!=null?n(d.override):n(d.node)+' + '+n(d.division);
    const formula=d.exempt?'免罚 → 0':'max(0, '+before+' − '+n(d.layout)+' − '+n(d.trauma)+') = '+n(d.total);
    body+=list([['节点基础罚时',d.node],['段位加罚',d.division],...(d.override!=null?[['手填减免前总额',d.override]]:[]),['行动复苏',-d.layout],['创伤小组',-d.trauma],['实际罚时 AV',d.total]])+
      '<p class="equation">'+formula+' AV</p>';
  }
  if(Number.isFinite(x.effective))body+="<p>公式伤害 "+number(x.amount,4)+"。对 "+esc(x.target)+(x.phase?' 第 '+x.phase+' 管':'')+" 扣血 "+number(x.hpLoss??x.effective,4)+"，共有护盾吸收 "+number(x.absorbed||0,4)+"。本笔计入曲线 "+number(x.effective,4)+"，溢出或被免死挡下 "+number(x.excess||0,4)+"。破盾引发的敌方自损单独记录。</p>";
  body+=packetProof(x);
  if(x.speedChange){
    const a=x.speedChange;
    body+=list([["原行走速度",a.before],["新行走速度",a.after],["事件结算后剩余距离",a.distance],["按原速度预计出手 AV",a.from],["按新速度预计出手 AV",a.to],["单独变速折合提前 AV",a.saved]])+"<p>两次预测使用相同剩余距离。后续变速和拉条会继续改变出手时刻。</p>";
  }else if(x.advance){
    const a=x.advance;
    body+=list([["当前行走速度",a.speed],["提前比例",a.rate],["原距离",a.before],["剩余距离",a.after],["原预计行动 AV",a.from],["新预计行动 AV",a.to],["本次折合提前 AV",a.saved]])+
      "<p>新距离 = max(0, 原距离 − 10000 × 提前比例)。折合提前 AV = 实际扣除距离 ÷ 当前行走速度。</p>";
    if(a.zeroOrder)body+="<p>此次拉至零位的顺序为 #"+n(a.zeroOrder)+"。"+(a.before===0?"拉条前已就绪，本次节省 0 AV，仍刷新下回合的优先顺序。":"与其他零位单位竞争时，最后一次拉至零位的单位优先。")+"</p>";
  }else if(x.formula){
    const f=x.formula;
    if(f.origin)body+="<p class=footnote>"+esc(f.origin)+"</p>";
    body+=(f.baseParts?.length?"<h3>基数</h3>"+list(f.baseParts)+'<p class="equation">'+f.baseParts.map(p=>n(p[1])).join(" × ")+' = '+n(f.factors[0][1])+"</p>":"")+
      "<h3>本次结算</h3>"+list(f.factors)+'<p class="equation">'+f.factors.map(p=>n(p[1])).join(" × ")+" = <b>"+n(f.result??x.amount)+"</b></p>"+
      (f.inputs?.length?'<details><summary>查看乘区输入</summary>'+list(f.inputs)+'<p>防御区 = (攻击方等级 + 20) ÷ [(攻击方等级 + 20) + 目标当前防御 ÷ 10 × max(0, 1 − 减防及无视防御)]。抗性区 = 1 − clamp(目标抗性 − 穿透及减抗, −1, 0.9)。</p></details>':"");
  }
  $("packetBody").innerHTML=body;$("packetDialog").showModal();$("packetDialog").scrollTop=0;
}
$("log").onclick = (e) => {
  if(e.target.dataset.log!==undefined){const x=filteredLog()[Number(e.target.dataset.log)];if(x)packetDetail(x);return;}
  if (e.target.id === "prev" || e.target.id === "next") {
    page += e.target.id === "prev" ? -1 : 1;
    eventList();
  }
};
$("exportlog").onclick = () => {
  const z = results[+$("eventbuild").value];
  if (!z?.logs) return;
  let total=0;
  const cells = (v) => '"' + String(v).replaceAll('"', '""') + '"';
  download(
    "战斗记录.csv",
    "\ufeff" +
      [
        ["行动值", "归属", "动作", "类型", "触发者", "有效强度", "伤害","公式或行动提前明细",
          "序号","目标","敌方槽位","阶段","公式伤害","实际扣血","共有护盾吸收","计入曲线","溢出与免死","敌方来伤","累计队伤","行动首行序号","数值变化","敌方决策","数值计算过程"],
        ...z.logs.map((x,i) => {
          const p=packetAmounts(x);total+=p.total;
          return [x.av,x.actor,x.label,x.kind,x.trigger,x.power,x.amount,JSON.stringify(x.formula||x.advance||x.speedChange||x.penaltyDetail||null),
            i+1,x.target??(x.kind==="incoming"?x.actor:""),x.slot??"",x.phase??"",p.formula,x.hpLoss??"",x.absorbed??"",p.total,x.excess??"",p.incoming,total,
            x.auditStart==null?"":x.auditStart+1,JSON.stringify(x.changes||null),JSON.stringify(x.aiDetail||x.enemyAction||null),JSON.stringify(x.ops||z.enemyHistory?.[x.enemyFrame]?.ops||null)];
        }),
      ]
        .map((row) => row.map(cells).join(","))
        .join("\r\n"),
    "text/csv;charset=utf-8",
  );
};
function row(n, description) {
  return '<div class="refrow"><b>' + esc(n) + "</b><p>" + esc(description || "—") + "</p></div>";
}
function coneDescription(cone,rank) {
  const p=cone.ranks[rank-1].params;
  return cone.description.replace(/#(\d+)\[(i|f\d)\](%?)/g,(_,i,f,pct)=>{
    const value=p[i-1]*(pct?100:1);
    return Number(value.toFixed(f==="i"?0:Number(f.slice(1))))+pct;
  });
}
function propertyList(stats, scope="") {
  const labels={ExtraLuckChance:"幸运率",ExtraLuckDamage:"幸运伤害",ExtraAllDamageReduce:"减伤",ExtraHealAddedRatio:"治疗增幅",
    ExtraShieldAddedRatio:"护盾增幅",ExtraDOTDamageAddedRatio1:"持续伤害增幅",ExtraFrontPowerAddedRatio1:"前台强度",
    ExtraBackPowerAddedRatio1:"后台强度",ExtraHPAddedRatio1:"生命增幅",ExtraSpeedAddedRatio1:"速度增幅",
    ExtraAllDamageTypeAddedRatio1:"伤害增幅",ExtraAllDamageTypeAddedRatio3:"独立伤害增幅",ExtraElementDamageAddedRatio1:"击破伤害增幅"};
  return Object.entries(stats||{}).map(([k,v])=>(scope?scope+" ":"")+(labels[k]||k)+" "+(v>=0?"+":"")+number(v*100,3)+"%").join("，");
}
function readableMechanic(text) {
  return (text||"").replaceAll("前台强度后台强度前/后台强度","前/后台强度").replaceAll("前台强度后台强度","前/后台强度")
    .replaceAll("持续伤害增幅持续伤害增幅","持续伤害增幅").replaceAll("ExtraHealAddedRatio","治疗增幅")
    .replaceAll("ExtraShieldAddedRatio","护盾增幅").replaceAll("ExtraHeight","身高").replaceAll("ExtraComboRate","连击率");
}
$("traits").onclick=e=>{
  const button=e.target.closest("[data-trait]");
  if(!button)return;
  const id=Number(button.dataset.trait),result=results[active],runtime=result.traits.find(t=>t.id===id);
  const t=DB.traits[id],tier=t.layers.find(l=>l.n===runtime.tier);
  const memberNames=runtime.members.map(nameOf).join("、");
  $("traitTitle").textContent=t.name+" · "+tier.n+" 档";
  let detail=row(state.builds[active].name,"计入羁绊 "+runtime.n+" 点　｜　当前成员 "+(memberNames||"无"))+
    row("激活机制",readableMechanic(t.text))+(tier.text?row("当前档位",readableMechanic(tier.text)):"");
  if(Object.keys(tier.all).length)detail+=row("全队属性",propertyList(tier.all));
  if(Object.keys(tier.member).length)detail+=row("仅羁绊成员",propertyList(tier.member));
  if(id===101002){
  const {eligible,slots,pair}=S.danceSlots(DB,state.team,state.builds[active].cfg,state.options);
  const dancers=i=>[[0,"自动"+(pair[i]?" · "+nameOf(pair[i]):"")],...eligible.filter(id=>id!==slots[1-i]).map(id=>[id,nameOf(id)])];
    detail+='<div class="fieldgrid">'+sel("dance0", "本方案 · 第一位共舞者", dancers(0), slots[0]) +
    sel("dance1", "本方案 · 第二位共舞者", dancers(1), slots[1])+'</div>';
    if(result.dancers.length){
      const p=S.at(result.line,cursor),[a,b]=result.dancers;
      detail+=row("当前共舞者",nameOf(a)+" ↔ "+nameOf(b))+
        row(number(cursor,3)+" AV · 实际转入",[[a,b],[b,a]].map(([from,to])=>nameOf(from)+" → "+nameOf(to)+"　前台与后台各 +"+number(p.units[to].shared,2)+" 强度，速度 +"+number(p.units[to].sharedSpeed,2)).join("\n"));
      if ([a,b].some(uid=>state.builds[active].cfg[uid].gear.includes(dream)))
        detail+=row("星徽与互供","首次共舞后，星徽提高持有者自身的前后台强度，这部分会参与向另一位舞伴的强度转化。星徽提供的固定速度只加给持有者。");
    }else detail+=row("共舞者","当前可共舞成员不足两位。");
  }
  if(id===100602 && result.merchant)detail+=row("本阵容商会加成",result.merchant.stars+" 名三星及以上成员，各商会成员幸运率、幸运伤害各 +"+number(result.merchant.luck*100,2)+"%");
  const runtimeStats=result.traitStats;
  if(id===100202){
    const cfg=state.builds[active].cfg, garden=cfg.garden||{};
    detail+=row("已入住 "+runtimeStats.gardenStars+" 星",propertyList(runtimeStats.gardenTeam)||"尚未配置奇美拉")+
      '<details id="gardenEditor"><summary>配置本局入住的奇美拉</summary><div class="fieldgrid">'+
      Object.entries(DB.scenario.garden).map(([key,c])=>sel("garden"+key,c.name,[[0,"未入住"],...Object.keys(c.stars).map(n=>[n,n+" 星"])],garden[key]||0)).join("")+
      (garden[409]?input("freedStars","自由之角 · 此前提供加成的释放星级",cfg.freedStars||0,0,Number.MAX_SAFE_INTEGER,1):"")+"</div></details>";
    for(const [key,n] of Object.entries(garden))if(n){
      const c=DB.scenario.garden[key],v=c.stars[n];
      detail+=row(c.name+" · "+n+" 星",v.text+(v.extra?"\n"+v.extra:""));
    }
    detail+=row("覆盖","已计全队属性、开场行动提前与初始能量等。奇美拉小队独立攻击及部分角色专属资源待校准。");
  }
  if(id===100402 && Object.keys(runtimeStats.traveler).length)
    detail+=row("本阵容实际获得",propertyList(runtimeStats.traveler,"全队")+"。旅人成员再获得同额加成。");
  if(id===100102)detail+=row("按当前已穿装备折算","仙舟成员伤害增幅 +"+number(runtimeStats.fleet*100,2)+"%。队员装备栏可标记舰队变化来源，对应进阶与特权装备分别按 3 件与 6 件计数。");
  if(id===100802){
    const list=[[0,"未指定"],...Object.values(DB.gear).filter(g=>g.cat==="Craftable").map(g=>[g.id,g.name])];
    const slots=runtimeStats.scriptGear?.length?runtimeStats.scriptGear:Array.from({length:3},()=>({id:0,type:"attack"}));
    detail+=row("本阵容实际获得","全队伤害增幅 +"+number(100*runtimeStats.scriptTeam,2)+"%。"+
      Object.entries(runtimeStats.scriptOwners).map(([uid,v])=>nameOf(+uid)+" 自身另加 "+number(100*v,2)+"%").join("，"))+
      "<p>这里显示当前方案揭示的三件装备。可手动覆盖，同名普通与特权装备均参与计算。</p><button type='button' id='autoScriptGear'>从本季剧本模板选择</button><div class='fieldgrid'>"+
      slots.map((x,i)=>sel("scriptItem"+i,"剧本装备 "+(i+1),list,x.id)+sel("scriptType"+i,"效果",[['attack','输出 · 装备者'],['support','辅助 · 全队']],x.type)).join("")+"</div>";
  }
  if(id===101202 && runtimeStats.menuTemplate){
    const items=DB.encounters.equipTemplates[101202][runtimeStats.menuTemplate][0];
    detail+=row('本局菜单 '+runtimeStats.menuTemplate,items.map((id,i)=>DB.gear[id].name+(i===0||tier.n>=3?'（已解锁）':'（三人解锁）')).join('、')+'。在角色改件栏指定实际穿戴者。');
  }
  if(id===100702)detail+=row("当前连携",number(cursor,3)+" AV 已行动 "+S.at(result.line,cursor).cloudTurns+" 次，全队伤害增幅 +"+number(S.at(result.line,cursor).cloudTurns*tier.params[5]*100,2)+"%");
  if(id===200802 && runtimeStats.counterKing)detail+=row("反击王",nameOf(runtimeStats.counterKing)+"，获得后台 "+runtimeStats.counterSupports+" 位反击成员加成，伤害增幅 +"+number(100*tier.params[0]*runtimeStats.counterSupports,2)+"%，生命增幅 +"+number(100*tier.params[1]*runtimeStats.counterSupports,2)+"%");
  if(id===200802 && runtimeStats.counterKing)detail+=row("本次模拟", "后台星徽提供 "+number(100*runtimeStats.counterIgnore,1)+"% 无视防御。挑衅触发 "+runtimeStats.tauntCount+" 次，结束时充能 "+runtimeStats.counterCharge+" 点。攻击前已有 "+tier.params[3]+" 点才消耗，命中目标中生命上限最高者立即行动。");
  if(id===200102 && tier)detail+=row("本次模拟","触发 KO "+runtimeStats.koCount+" 次。每个目标按血条分别累计 "+number(100*tier.params[1],1)+"% 非真实有效伤害，追击成员每次攻击命中额外加 "+number((state.options.baseAttack??S.stageBasis(DB,state.options).attack)*tier.params[0],0)+"。战斗记录可检索 KO。共盾和共享生命在同帧的判定仍待实测。");
  if(id===101102){
    const p=tier.params,s=state.builds[active].cfg, list=[];
    if(s[130902])list.push("知更鸟 · 全队伤害增幅 +"+number(100*p[14]*(p[5]+p[4]*runtimeStats.cap),2)+"%");
    if(s[131702])list.push("乱破 · 全队前后台强度各 +"+number(100*p[14]*(p[6]+p[7]*runtimeStats.gearCount),2)+"%");
    if(s[110302])list.push("希露瓦 · 持续伤害幸运一击固定概率 "+number(100*runtimeStats.bandDotLuck,2)+"%");
    if(s[150102])list.push("火花 · "+state.team.map(v=>nameOf(v.id)+" 速度增幅 +"+number(100*p[0]*p[14]*(s[v.id].star===1?1:p[s[v.id].star-1]),2)+"%").join("、"));
    if(list.length)detail+=row("本阵容加成",list.join("\n"));
  }
  if(id===100602)for(const [k,desc] of Object.entries(DB.scenario.merchantRewards))
    if(+k<=result.merchant.stars)detail+=row("已达 "+k+" 名三星商会成员",readableMechanic(desc));
  for(const r of t.remarks||[]) {
    if(r.condition==="RoleActivate" && !r.ids.some(i=>state.team.some(x=>x.id===i)))continue;
    if(r.condition==="EquipActivate" && !r.ids.some(i=>state.team.some(x=>state.builds[active].cfg[x.id].gear.includes(i))))continue;
    if(r.condition==="LayerGreaterEqual" && tier.n<r.ids[0])continue;
    if(id===101002 && r.condition.startsWith("Effect") && !r.ids.some(x=>result.dancers.includes(x) || result.dancers.some(u=>state.builds[active].cfg[u].gear.includes(x))))continue;
    detail+=row("触发条件",readableMechanic(r.tierText?.[tier.n] ?? r.text));
  }
  if(result.warnings.some(w=>w==="羁绊专属行为："+t.name))detail+=row("模拟覆盖","已读取该档成员与全队属性，部分专属行为仍待校准。");
  detail+=recordEvidence("tiers",id+"/"+tier.n,"核对当前档属性")+recordEvidence("traits",id+"/"+tier.n,"核对当前档行为参数");
  $("traitDetail").innerHTML=detail;$("traitDialog").showModal();
};
$("closeTrait").onclick=()=>$("traitDialog").close();
$("traitDetail").onclick=e=>{
  if(e.target.id!=='autoScriptGear')return;
  const b=state.builds[active];delete b.cfg.scriptGear;b.rollConfirmed=false;shownRoll='';
  $("traitDialog").close();globalChange();
};
$("traitDetail").onchange=e=>{
  if(/^dance[01]$/.test(e.target.id)){
    const cfg=state.builds[active].cfg, {slots,eligible}=S.danceSlots(DB,state.team,cfg,state.options);
    const id=e.target.id,value=Number(e.target.value);if(value && !eligible.includes(value))return;
    slots[Number(id.slice(-1))]=value;cfg.dancers=slots;globalChange();
    $("traits").querySelector('[data-trait="101002"]')?.click();$(id)?.focus();return;
  }
  if(e.target.id==="freedStars" || /^garden\d+$/.test(e.target.id)){
    const cfg=state.builds[active].cfg;
    if(e.target.id==="freedStars"){if(!e.target.checkValidity())return;cfg.freedStars=Number(e.target.value);}
    else (cfg.garden??={})[e.target.id.slice(6)]=Number(e.target.value);
    const focus=e.target.id;globalChange();$("traits").querySelector('[data-trait="100202"]').click();
    $("gardenEditor").open=true;$(focus)?.focus();return;
  }
  const m=/^script(Item|Type)([0-2])$/.exec(e.target.id);if(!m)return;
  const cfg=state.builds[active].cfg,slots=clone(cfg.scriptGear||results[active]?.traitStats?.scriptGear||Array.from({length:3},()=>({id:0,type:"attack"})));
  const i=Number(m[2]);
  if(m[1]==="Item"){
    const id=Number(e.target.value);
    if(id && slots.some((v,j)=>j!==i && v.id===id)){e.target.value=String(slots[i].id);return;}
    slots[i].id=id;
  }else slots[i].type=e.target.value;
  cfg.scriptGear=slots;globalChange();
  $("traits").querySelector('[data-trait="100802"]')?.click();
  $(m[0])?.focus();
};
function sourceLink(p) {
  const url = "https://github.com/DimbreathBot/TurnBasedGameData/blob/" + DB.info.sha + "/" + p;
  return '<a target="_blank" rel="noreferrer" href="' + esc(url) + '">' + esc(p) + "</a>";
}
function recordEvidence(group, key, label) {
  const rec = DB.numeric[group]?.[key];
  if (!rec) return "";
  const list = (data) => Array.isArray(data) ? data.join(" / ") :
    Object.entries(data).map(([field, v]) => field + " = " + v).join("\n");
  return "<details><summary>" + esc(label) + " · 本机记录</summary>" +
    row("文件内字节偏移（从 0 起）", "行 ID " + rec.idOffset + "　参数 " + rec.paramOffset) +
    row(group === "tiers" ? "羁绊成员属性" : "二进制解码原值", list(rec.values) || "无") +
    (rec.operations ? row("参数改写", rec.indices.map((v,i) => "第 " + v + " 项 " + rec.operations[i]).join(" / ")) : "") +
    (rec.properties ? row((group === "tiers" ? "全队属性" : "常驻属性") + " · 偏移 " + rec.propertyOffset, list(rec.properties) || "无") : "") + "</details>";
}
function scriptEvidence(path) {
  const bin = DB.scripts[path]?.binary;
  const link = '<div class="code">' + sourceLink(path) + "</div>";
  if (!bin?.count) return link;
  return link + "<details><summary>本机匹配的运算表达式 · " + bin.count + " 条</summary>" +
    bin.examples.map((x) => row(x.ability, "表达式偏移 " + x.offset + "　能力名偏移 " + x.anchorOffset +
      "\n运算码（Base64） " + x.opcodes + "\n变量编号 " + x.hashes.join(" / ") +
      "\n常数 " + (x.constants.join(" / ") || "无"))).join("") + "</details>";
}
function library() {
  const category = $("libtype").value,
    q = $("libfilter").value.trim().toLowerCase(),
    old = $("libitem").value;
  const values =
    category === "role"
      ? DB.roles
      : category==="enemy"?Object.entries(DB.encounters.monsters).map(([id,m])=>({id,name:m.name+" #"+id}))
      : category === "gear"
        ? Object.values(DB.gear)
        : category === "trait"
          ? Object.values(DB.traits)
          : ["portal","strategy","light"].includes(category)
            ? Object.entries(DB.scenario.investments[category]).map(([id,x])=>({id,...x}))
          : category === "set"
            ? Object.values(DB.sets)
            : [];
  const list = values.filter((x) => (x.name + " " + x.id).toLowerCase().includes(q));
  $("libitem").innerHTML = opts(
    list.map((x) => [x.id, x.name]),
    old,
  );
  $("libitem").disabled = category === "scope";
  $("libfilter").disabled = category === "scope";
  reference();
}
function reference() {
  const type = $("libtype").value,
    k = $("libitem").value,
    r = DB.roles.find((x) => x.id === +k);
  let out = "";
  if(type==="enemy"){
    const m=DB.encounters.monsters[k];
    if(!m){$("reference").textContent="无匹配的敌方实例。";return;}
    const field=Encounters.rows(DB,state.options),diff=results[active]?.difficultyReport?.adjusted??field.diff,
      rows=[1,2,3,4].map(star=>Encounters.stats(DB,field,{id:+k,star},diff));
    const camp=Object.values(DB.encounters.camps).filter(c=>c.ids.includes(+k)).map(c=>c.name);
    out='<div class="enemy-head"><img alt="'+esc(m.name)+'" src="'+IMG['enemy'+m.pic]+'"><div><h2>'+esc(m.name)+'</h2><p>实例 '+esc(k)+' · 模板 '+m.template+' · '+esc(camp.join('、')||'召唤物或词条单位')+'</p></div></div>'+
      '<p>当前关卡 '+esc(field.key)+'，难度 '+diff+'。'+(field.stageGroup?'含推定关卡组 #'+field.stageGroup+'。':'未计关卡组。')+'不含词条和单体手填值。</p><table><tr><th>星级</th><th>生命</th><th>攻击</th><th>防御</th><th>速度</th><th>白韧</th></tr>'+
      rows.map((r,i)=>'<tr><th>'+(i+1)+'</th>'+[r.hp,r.atk,r.def,r.speed,r.tough].map((v,j)=>'<td>'+baseButton(k,i+1,diff,['hp','atk','def','speed','tough'][j],v)+'</td>').join('')+'</tr>').join('')+'</table>'+
      '<p>弱点 '+esc(m.weak.map(x=>names[x]).join('、'))+'。属性抗性 '+esc(Object.entries(m.res).map(([k,v])=>names[k]+' '+number(v*100)+'%').join('、')||'0%')+'。</p>'+
      '<p>状态抗性 '+esc(Object.entries(m.immunities).map(([k,v])=>k+' '+number(v*100)+'%').join('、')||'无单列抗性')+'。阶段生命倍率 '+esc(m.phases.join(' / '))+'。</p>'+
      '<h3>技能与行动</h3>'+enemyTestReport(k)+m.skills.map(x=>'<details><summary>'+esc(x.name)+' · '+esc(x.key)+'</summary>'+skillProof(m,x)+'</details>').join('')+
      '<h3>客户端绑定</h3><p>AI '+esc(m.ai)+' · '+esc(m.source)+'</p><p>召唤表 '+esc(m.summon.map(id=>(DB.encounters.monsters[id]?.name||'未知实例')+' #'+id).join('、')||'空')+'</p>';
  }else if (type === "scope") {
    const files = DB.info;
    const counts = Object.fromEntries(Object.entries(DB.numeric).filter(([,v]) => typeof v === "object").map(([k,v]) => [k,Object.keys(v).length]));
    const binary = Object.values(DB.scripts).map((s) => s.binary).filter((b) => b?.count);
    out =
      "<h3>本机与版本</h3><p>国服 " +
      esc(files.version) +
      " 安装包的中文表解出 " +
      number(files.localKeys) +
      " 项，其中 " +
      number(files.matchedText) +
      " 项与固定版本的公开导出完全相同。" +
      files.locallyIndexed +
      " 个行为文件的路径匹配本机索引。脚本的可读形式来自同版本公开客户端导出。</p>" +
      "<h3>本机数值与运算指令</h3>" +
      row("赛季来源", "入画奇航 4.7.0，赛季 2、子赛季 1，活动模块 7110101。打包时核对赛季角色、星级与站位、后台星魂、装备、羁绊档位、投资环境和策略。主角光环使用本版本共用表。") +
      row("设计数据包", counts.stars + " 个星级行、" + counts.growth + " 个角色成长模板、" + counts.cones +
        " 个光锥成长模板、" + counts.main + " 套试用主词条和 " + counts.sub + " 套副词条。" +
        counts.skills + " 个技能等级参数行、" + counts.gear + " 件装备与改件、" + counts.sets + " 条套装规则、" +
        counts.traits + " 个羁绊行为参数行、" + counts.tiers + " 个羁绊分层记录、" + counts.attachments + " 条星级与星魂组合的附加属性和 " +
        counts.edits + " 条星魂技能参数改写。引擎按公开字段的小数精度使用解码值。\n" + DB.numeric.file + "\nSHA-256 " + DB.numeric.sha256) +
      row("行为数据包", binary.length + " 个文件中的 " + number(binary.reduce((n,b) => n+b.count,0),0) +
        " 条表达式在本机匹配了运算码、常数及变量编号。同一能力内按表达式去重；匹配位置在能力名附近 32 KiB 范围。事件分支和先后另外依行为树建模。\n" +
        files.behavior.file + "\nSHA-256 " + files.behavior.sha256) +
      "<h3>战场模式</h3><p>新建阵容默认使用「敌方与关卡」选择的本季敌人，各自拥有生命、韧性与行动条。可展开敌人卡片检查技能，或录入实战行动顺序。以下为木桩对照模式。</p><p>单个无限生命首领，独立行动条，可削韧。参考生命供百分比伤害读取。木桩按基础仇恨从前台抽取单体，或按设置攻击全体前台。普通受击回能乘能量恢复效率，满能时可以在同一行动值施放终结技。选敌与状态命中各有独立随机序列。此场景模拟受击事件，省略扣血、反击、击杀回能和跨波换怪。暴击与幸运按期望计算。</p>" +
      "<h3>伤害与归属</h3><p>昔涟的首波被动伤害整次排除。战斗中触发的昔涟结界真实伤害随触发角色记录。欢愉按等级伤害基数、欢愉度、增笑、笑点系数及适用乘区结算。</p><p>可解析的普攻、战技和终结技按主目标分段，其他有明确数值的技能采用技能表倍率估算。直伤乘入有效攻击或技能指定属性、增伤、期望暴击、等级防御、抗性、易伤、韧性状态、对应站位强度与独立倍率。持续伤害按施加者记账。击破与超击破使用等级基数、韧性和击破特攻。多数持续效果取触发时的面板；部分技能在游戏中的快照、逐段抢破及同帧优先级可能改变名次。</p>" +
      "<h3>已接入的数据与执行差异</h3><p>63 个角色条目、34 项羁绊、146 件装备与改件、64 套遗器与位面。" +
      DB.roles.reduce(
        (n, r) => n + Object.values(r.stars).reduce((v,star)=>v+Object.values(star.behavior||{}).reduce((k,i)=>k+Object.keys(r.behaviorVariants[i].hits).length,0),0),
        0,
      ) +
      " 个按角色、星级及站位绑定的单目标动作序列及 " +
      DB.roles.filter((r) => r.backSpeedParam).length +
      " 处后台速度绑定从行为树编译。羁绊通用队伍和成员属性、装备常驻属性、套装静态差值、星魂表内属性与技能改写分别读取。专属处理包括梦境交织、深红荆棘、击破、后台大丽花、黄泉及流萤等。目前另调度神君、账账、浮元、长夜、晴空乐手和协奏倒计时。其他召唤物、欢愉、部分随机装备与支持角色的专属行为仍有缺项。方案曲线是已实现部分的合计，未获得逐角色游戏战报校验。</p>" +
      '<details><summary>全部角色的机制检查（按站位）</summary><p>下列检查使用同一单目标木桩。每档星级依次测试 E0 至 E6，另在试用星级测量同命途五星光锥的叠影一与五。数字展示运行覆盖范围，实机误差需同阵容战报校准。</p>'+
      DB.roles.map(r=>'<details><summary>'+esc(r.name)+'</summary>'+Object.keys(mechanismAudit.roles[r.id]||{}).map(side=>'<h4>'+sideName(side)+'</h4>'+roleAudit(r,side)).join("")+'</details>').join("")+'</details>'+
      "<h3>本阵容各方案</h3>" +
      state.builds
        .map(
          (b, i) =>
            "<details><summary>" +
            esc(b.name) +
            "</summary>" +
            noteList(results[i]?.warnings || []) +
            (results[i]?.units || []).map((u) => "<b>" + esc(nameOf(u.id)) + "</b>" + noteList(u.notes)).join("") +
            "</details>",
        )
        .join("") +
      '<h3>来源与重建</h3><p class="code">' +
      esc(files.localeFile) +
      "<br>SHA-256 " +
      esc(files.localeSha256) +
      "<br>公开版本 " +
      esc(files.sha) +
      "</p>" +
      [
        "ExcelOutput/ElationBasicLevelDamage.json · 普通欢愉公式参照 Fribbels/hsr-optimizer 2924a887 的 ElationDamageFunction",
        "ExcelOutput/GridFightRoleStar.json",
        "ExcelOutput/ActivityAvatarPromotion.json",
        "ExcelOutput/GridFightRankSkillModify.json",
        "ExcelOutput/GridFightStageLevelValue.json",
        ...Object.keys(DB.scripts).filter(
          (s) => s.includes("200202_StageAbility") || s.includes("101002_StageAbility"),
        ),
      ]
        .map(scriptEvidence)
        .join("");
  } else if (!k) {
    out = '<p class="empty">无匹配条目</p>';
  } else if (["portal","strategy","light"].includes(type) && k) {
    const entry=DB.scenario.investments[type][k];
    const text=entry.text.replace(/〔(\d+)〕/g,(v,n)=>DB.gear[n]?.name || DB.traits[n]?.name || role(+n)?.name || v);
    out=row(entry.name,text)+row("当前结算范围",Investments.coverage(type,+k))+
      row("效果参数",entry.params.join(" / ") || "无参数")+
      row("来源表",({portal:"GridFightPortalBuff",strategy:"GridFightAugment",light:"GridFightSpotLight"})[type]+" · "+k)+
      row("配置引用",entry.path);
    if(entry.offset!=null)out+=row("本机参数位置",entry.pack+"，文件内字节偏移 "+entry.offset);
    if(entry.recommended.length)out+=row("配置表推荐人选",entry.recommended.map(id=>DB.roles.find(r=>r.id===id)?.name||id).join("、"));
  } else if (type === "role" && r) {
    const c = state.builds[active]?.cfg[r.id] || S.defaults(r),
      star = r.stars[c.star],
      sh = S.sheet(r);
    out =
      '<div class="identity">' +
      portrait(r) +
      "<h3>" +
      esc(r.name) +
      "</h3><span>" +
      sideName(r.side) +
      " · " +
      r.cost +
      " 费</span></div>" +
      statsHTML(sh) +
      (star.frontResource ? row("前台特殊资源 · "+c.star+" 星", "上限 "+number(star.frontResource.max,0)+"，来自 GridFightFrontSpecialSP。"+
        (r.aid===1407?"当前模拟仍缺少完整的新蕊获取与终结技触发。":"")) : "") +
      recordEvidence("growth", r.aid, "角色六突破成长") +
      recordEvidence("cones", r.trial.coneId, "试用光锥六突破成长") +
      recordEvidence("main", r.trial.mainId, "试用主词条") + recordEvidence("sub", r.trial.subId, "试用副词条") +
      row(
        "试用模板",
        r.trial.id +
          " · 等级 " +
          r.trial.level +
          " · " +
          r.trial.template +
          " · " +
          r.trial.cone +
          "\n" +
          r.trial.coneText,
      ) +
      row(
        "试用套装",
        Object.entries(r.trial.sets)
          .map(([i, n]) => DB.sets[i]?.name + " × " + n)
          .join(" / "),
      ) +
      "<h3>各星级基础强度</h3><p>" +
      Object.entries(r.stars)
        .map(([n, s]) => n + " 星　前 " + s.front + " / 后 " + s.back)
        .join("　｜　") +
      "</p>" +
      Object.keys(r.stars).map((n) => recordEvidence("stars", r.id + "/" + n, n + " 星基础属性")).join("") +
      '<div class="cols2">' +
      [
        ["前台", star.fs, r.fr, r.behaviorVariants?.[star.behavior?.front]?.hits??r.frontHits],
        ["后台", star.bs, r.br, r.behaviorVariants?.[star.behavior?.back]?.hits??r.backHits],
      ]
        .filter(([,skills])=>skills.length)
        .map(
          ([name, skills, ranks, hits]) =>
            "<div><h3>" +
            name +
            " · " +
            c.star +
            " 星技能</h3>" +
            skills
              .map((key) => DB.skills[key])
              .filter((s) => s.text || s.params.length)
              .map(
                (s) =>
                  "<details><summary>" +
                  esc(s.name) +
                  " · Lv." +
                  s.level +
                  "</summary>" +
                  row(hits?.[s.key] ? "行为树主目标分段 " + hits[s.key].length + " 段" : "技能配置", s.text) +
                  '<span class="code">' +
                  s.id +
                  "　" +
                  esc(s.params.join(" / ")) +
                  "</span>" + recordEvidence("skills", (name === "前台" ? "f" : "b") + s.id + "_" + s.level, "技能倍率") + "</details>",
              )
              .join("") +
            "<h3>星魂</h3>" +
            ranks.map((e) => row("E" + e.n + " " + e.name, e.text) +
              recordEvidence("attachments", r.id + "/" + e.n + "/" + c.star, c.star + " 星 E" + e.n + " 档位属性") +
              e.edits.map((m) => recordEvidence("edits", e.id + "/" + m.skill, "星魂改写技能 " + m.skill)).join("")).join("") +
            "</div>",
        )
        .join("") +
      "</div><h3>专属被动入口与回调</h3>" +
      [["前台",r.behaviorVariants?.[star.behavior?.front]?.passives??r.frontPassives],["后台",r.behaviorVariants?.[star.behavior?.back]?.passives??r.backPassives]].flatMap(([label,ps])=>(ps||[]).map(p=>
        row(label+" · "+p.key,(p.entry||"未匹配入口")+"\n"+
        (p.found?"行为回调："+(p.events.join("、")||"无本地回调"):"入口行为未解析")+"\n直接执行的常驻属性："+(p.rules.map(v=>v.property+(v.scope==="team"?"（全队）":"（自身）")).join("、")||"无自动绑定")))).join("")+
      "<p class='footnote'>回调名称供查源码。带条件的触发与角色专属处理需结合战斗记录核对。</p><h3>行为文件</h3>" +
      r.files.map(scriptEvidence).join("");
  } else if (type === "gear") {
    const g = DB.gear[k];
    out =
      row(g.name, g.text) +
      row("类型", g.mod ? "改件" : "装备 · " + g.cat) +
      row("常驻属性", JSON.stringify(g.stats)) +
      row("行为键 / 参数", g.ability + "　" + g.params.join(" / ")) +
      row("穿戴规则", g.rule + " " + g.restrict.join(" / ")) +
      recordEvidence("gear", g.id, "物品参数及常驻属性");
    if (g.ability) out += Object.keys(DB.scripts).filter((p) => DB.scripts[p].abilities.includes(g.ability)).map(scriptEvidence).join("");
  } else if (type === "trait") {
    const t = DB.traits[k];
    out =
      row(t.name, t.text) +
      t.layers
        .map((l) =>
          row(
            l.n + " 人档",
            l.text +
              "\n脚本参数　" +
              l.params.join(" / ") +
              "\n成员属性　" +
              JSON.stringify(l.member) +
              "\n全队属性　" +
              JSON.stringify(l.all),
          ) + recordEvidence("tiers", t.id + "/" + l.n, l.n + " 人档生效属性") +
            recordEvidence("traits", t.id + "/" + l.n, l.n + " 人档行为参数"),
        )
        .join("");
    out += Object.keys(DB.scripts).filter((p) => t.layers.some((l) => l.ability && DB.scripts[p].abilities.includes(l.ability))).map(scriptEvidence).join("");
    if(t.id===100602)out+=Object.entries(DB.scenario.merchantRewards).map(([n,title])=>row(n+" 名三星及以上商会成员",title)).join("")+
      row("首波激光","六名三星及以上成员时创建中立事件 62620。单目标五段，各取事件自身生命上限的 1000 倍。参考关卡第 1 难度组、90 级，基础生命 90，生命倍率 236.53471。");
    if (t.remarks?.length) out += "<h3>羁绊说明表中的触发条件</h3>" + t.remarks.map((r) => {
      const label=r.ids.map((i) => role(i)?.name || DB.gear[i]?.name || "").filter(Boolean).join(" / ") || "羁绊说明";
      if(!r.tierText)return row(label,readableMechanic(r.text));
      return Object.entries(r.tierText).filter(([n])=>r.condition!=="LayerGreaterEqual" || +n>=r.ids[0])
        .map(([n,text])=>row(label+" · "+n+" 档",readableMechanic(text))).join("");
    }).join("");
    if (t.external?.length) out += row("引用的外部规则 · 正文待取得", t.external.join("\n"));
  } else if (type === "set") {
    const s = DB.sets[k];
    out =
      "<h3>" +
      esc(s.name) +
      "</h3>" +
      s.rules
        .map((l) => row(l.count + " 件套", l.text + "\n" + l.ability + "　" + JSON.stringify(l.stats)) +
          recordEvidence("sets", s.id + "/" + l.count, l.count + " 件套规则"))
        .join("");
  }
  if (type === "role" && r && r.side !== "Front") {
    const rows = (r.backCones || []).filter((x) => x.level === 1);
    out +=
      "<h3>后台光锥转化</h3>" +
      row(
        "试用光锥 · " + r.trial.cone,
        rows.some((x) => x.id === r.trial.coneId)
          ? "匹配后台转化表。"
          : "这把试用光锥在此角色的后台站位提供光锥基础生命、攻击与防御。",
      ) +
      rows
        .map((x) =>
          row("后台适用光锥 " + x.id, "佩戴者 " + JSON.stringify(x.owner) + "　全队 " + JSON.stringify(x.team)),
        )
        .join("");
  }
  if (type === "role" && r && Object.keys(r.trial.talents || {}).length) {
    out +=
      "<h3>试用已激活的大行迹</h3>" +
      Object.values(r.trial.talents)
        .map((t) => row(t.name, t.text + "\n" + t.params.join(" / ")))
        .join("");
  }
  if (type === "role" && r) {
    const cfg = state.builds[active]?.cfg[r.id] || S.defaults(r);
    const pets = r.stars[cfg.star].pet || [];
    if (pets.length)
      out +=
        "<h3>前台试用忆灵技能</h3>" +
        pets
          .map((k) => DB.skills[k])
          .map((s) => row(s.name + " · Lv." + s.level, s.text + "\n" + s.params.join(" / ")))
          .join("");
  }
  if(type==="scope")out+=row("装备图像","本版收录可逐项对应的游戏装备图像。来源：23swccp/CurrencyWarsKit，提交 e11e7ca792a04301ece47c0999a7bddcd3e805ba。")+$("desktopLicense").innerHTML;
  if(type==="gear" && IMG["gear"+$("libitem").value])out='<img width="60" height="60" alt="装备图标" src="'+IMG["gear"+$("libitem").value]+'">'+out;
  $("reference").innerHTML = out;
}
$("libfilter").oninput = library;
$("libtype").onchange = () => {
  $("libfilter").value = "";
  library();
};
$("libitem").onchange = reference;
/*__ENCOUNTER_UI__*/
/*__REPLAY_UI__*/
render();
