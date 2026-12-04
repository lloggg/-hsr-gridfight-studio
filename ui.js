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
const colors = ["#087982", "#c27a23", "#7956ad", "#bf4c63", "#4577c7", "#6c792d", "#855333", "#577688"];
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
function emptyState(){return {version:1,team:[],builds:[{name:"方案 A",cfg:{}}],options:{...S.optionDefaults,dancers:[],ultPolicy:"quick"}};}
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
    x.builds.length > 8
  )
    throw Error("文件需要包含 1 至 8 个同阵容方案。");
  x.options = { ...S.optionDefaults, ...x.options };
  S.stageBasis(DB,x.options);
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
function showTab(tab) {
  for (const s of ["simulation", "library", "events","calibration"]) $(s).hidden = s !== tab;
  document.querySelectorAll("nav [data-tab]").forEach((b) => b.classList.toggle("active", b.dataset.tab === tab));
  if (tab === "library") library();
  if (tab === "events") eventFilters();
  if (tab === "simulation") draw();
}
document.querySelector("nav").onclick = (e) => {
  if (e.target.dataset.tab) showTab(e.target.dataset.tab);
};
const replayCache=new Map();
function replay(b) {
  const key=JSON.stringify([state.team,b.cfg,state.options]);
  if (replayCache.has(key)) return replayCache.get(key);
  const result=S.run(DB,state.team,b.cfg,state.options);
  if(replayCache.size>=12) replayCache.delete(replayCache.keys().next().value);
  replayCache.set(key,result);
  return result;
}
function render() {
  message();
  if (!state.team.some((u) => u.id === selected)) selected = state.team[0]?.id || 0;
  active = Math.max(0, Math.min(active, state.builds.length - 1));
  cursor = Math.min(finite(cursor), state.options.av);
  results = state.builds.map((b) => {
    if (!state.team.length) return { error: "请先添加角色。" };
    try {
      return replay(b);
    } catch (e) {
      return { error: e.message };
    }
  });
  $("av").value = state.options.av;
  $("cursor").max = state.options.av;
  $("cursor").value = cursor;
  baseline = Math.min(baseline, state.builds.length - 1);
  const plans = state.builds.map((b, i) => [i, b.name]);
  $("baseline").innerHTML = opts(plans, baseline);
  $("statbuild").innerHTML = opts(plans, active);
  $("scale").options[1].textContent = "相对" + state.builds[baseline].name;
  $("chips").innerHTML = state.builds
    .map(
      (b, i) =>
        '<span class="chip"><i class="dot" style="background:' + colors[i] + '"></i>' + esc(b.name) + "</span>",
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
  $("clone").disabled = state.builds.length >= 8;
  const worn = S.wornGems(state.team, state.builds[active].cfg);
  const owned = state.options.gems ?? worn;
  $("population").innerHTML = "<h3>上阵人口 " + S.occupied(DB,state.team,state.builds[active].cfg) + " / " + S.population(DB,state.options,worn,state.builds[active].cfg) +
    "</h3><div class='fields'>" + sel("teamLevel","团队等级",Object.keys(DB.scenario.levels).map(v=>[v,v+" 级"]),state.options.teamLevel) +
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
              '</b><span class="rmeta">' +
              c.star +
              " 星 · E" +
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
    (z.search?'<p>与就绪即放相比，全队终点总伤害'+(z.search.immediate>0?'提升 '+number((z.total/z.search.immediate-1)*100,3)+'%':'由 '+compact(z.search.immediate)+' 变为 '+compact(z.total))+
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
function gearImpact(before, after, roleName, oldId, newId, relic) {
  const a=before?.total, b=after?.total, box=$("gearImpact");
  const item=id=>(relic?DB.sets:DB.gear)[id]?.name || "空槽";
  let text="无法计算该方案";
  if (Number.isFinite(a) && Number.isFinite(b)) {
    const delta=b-a;
    let change="持平（0%）";
    if (a===0 && b>0) change="从 0 增至 " + compact(b) + "（原伤害为零）";
    else if (delta) {
      const pct=Math.abs(delta/a)*100;
      change=(delta>0?"提升 ":"降低 ")+(pct < .001 ? "不足 0.001" : number(pct,3))+"%";
    }
    text="全队总伤害" + change;
  }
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
  }else if (k === "bname") b.name = t.value.trim() || "方案 " + (active + 1);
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
      const change=now-a;
      const diff=a>0?(change===0?"持平":(change>0?"提升 ":"降低 ")+number(Math.abs(change/a)*100,3)+"%"):compact(a)+" → "+compact(now);
      const box=$("gearImpact");box.textContent=r.name+" · "+label+" · "+state.options.av+" AV 全队总伤害"+diff;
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
    for (const b of state.builds) {
      delete b.cfg[selected];
      for(const v of Object.values(b.cfg)){if(v.target===selected)v.target=0;if(v.supportTarget===selected)v.supportTarget=0;}
      const p=b.cfg.investments;
      if(p){for(const l of p.lights)if(l.owner===selected)l.owner=0;if(p.leader===selected)p.leader=0;if(p.rewardOwner===selected)p.rewardOwner=0;if(p.visits)delete p.visits[selected];}
    }
    state.options.dancers = state.options.dancers.map((v) => (v === selected ? 0 : v));
    globalChange();
  }
};
$("buildbar").onclick = (e) => {
  const b = e.target.closest("[data-build]");
  if (b) {
    active = +b.dataset.build;
    render();
  }
};
$("clone").onclick = () => {
  if (state.builds.length >= 8) return;
  const b = clone(state.builds[active]);
  b.name = b.name + " 副本";
  state.builds.push(b);
  active = state.builds.length - 1;
  globalChange();
};
$("removebuild").onclick = () => {
  if (state.builds.length < 2) return;
  state.builds.splice(active, 1);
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
  if (!choices.some(([k]) => String(k) === String(subject))) subject = "team";
  $("actor").innerHTML = opts(choices, subject);
  const mets =
    subject === "team"
      ? [["total", "累计伤害"]]
      : subject === "trait"
        ? [["trait", "羁绊自身累计伤害"]]
        : subject==="strategy" ? [["strategy","策略自身累计伤害"]]
        : Object.entries(mNames).sort(([a], [b]) => Number(b === "damage") - Number(a === "damage"));
  if (!mets.some(([k]) => k === metric)) metric = mets[0][0];
  $("metric").innerHTML = opts(mets, metric);
  $("scale").value = axis;
}
function value(r, t, who = subject, m = metric) {
  if (!r?.line) return NaN;
  const z = S.at(r.line, t);
  if (who === "team") return z.total;
  if (who === "trait") return z.trait;
  if (who === "strategy") return z.strategy;
  const u = z.units[who];
  if (!u) return NaN;
  if (m === "energy" && u.chargeRate) return Math.min(u.energyCap, u.energy + u.chargeRate * (t - z.t));
  if(m==="distance")return u.actionSpeed?Math.max(0,u.distance-u.actionSpeed*(t-z.t)):NaN;
  if(m==="waitAV")return u.actionSpeed?Math.max(0,u.waitAV-(t-z.t)):NaN;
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
function sample(t) {
  return results.map((r) => value(r, t));
}
function compact(v) {
  const a = Math.abs(v);
  return a >= 1e8 ? number(v / 1e8, 2) + "亿" : a >= 1e4 ? number(v / 1e4, 2) + "万" : number(v, 2);
}
function readout() {
  const vs = sample(cursor),
    base = vs[baseline];
  $("cursor").value = Number(cursor.toFixed(5));
  $("readouts").innerHTML =
    "<thead><tr><th>方案</th><th>" +
    esc($("metric").selectedOptions[0]?.textContent) +
    "</th><th>相对基准</th><th>差值</th></tr></thead><tbody>" +
    vs
      .map(
        (v, i) =>
          '<tr><td><i class="dot" style="background:' +
          colors[i] +
          '"></i>' +
          esc(state.builds[i].name) +
          (i === baseline ? ' <small class="subtle">基准</small>' : "") +
          "</td><td>" +
          pretty(v, metric) +
          "</td><td>" +
          (Number.isFinite(ratio(v, base)) ? number(ratio(v, base) * 100, 3) + "%" : "—") +
          "</td><td>" +
          pretty(v - base, metric) +
          "</td></tr>",
      )
      .join("") +
    "</tbody>";
  $("resultnote").innerHTML =
    '单目标参考场，仅合计已实现的机制。暴击取期望，同一行动值包含全部已结算事件。 <button id="scopejump" style="border:0;color:var(--blue);padding:0">查看本队缺项</button>';
  const gaps=state.team.filter(u=>mechanismAudit.roles[u.id]?.[u.side]?.zero);
  if(gaps.length)$("resultnote").append(document.createTextNode("　参考回归中未观测到个人出伤："+gaps.map(u=>nameOf(u.id)).join("、")+"。可在角色覆盖提示查看。"));
  if ($("teamstats").open) teamTable();
  if($("actionsView").open) actionTimeline();
}
function actionTimeline(){
  const id=Number(subject)||selected;
  $("actionRows").innerHTML=results.map((r,i)=>{
    const rows=(r.logs||[]).filter(x=>x.id===id && x.label.startsWith("自然 · "));
    return '<div class="action-lane"><b style="color:'+colors[i]+'">'+esc(state.builds[i].name)+'</b><span>'+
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
          ]);
  download(
    "全员行动值曲线.csv",
    "\ufeff" + rows.map((r) => r.map((v) => '"' + String(v).replaceAll('"', '""') + '"').join(",")).join("\r\n"),
    "text/csv;charset=utf-8",
  );
};
function draw() {
  const p = $("plot"),
    wrap = $("plotwrap");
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
    maxT = state.options.av;
  p.setAttribute("viewBox", "0 0 " + w + " " + h);
  let ts = [...new Set([0, maxT, ...results.flatMap((r) => r.line?.map((z) => z.t) || [])])].sort(
    (a, b) => a - b,
  );
  if(["waitAV","distance"].includes(metric)){
    const knots=ts;
    ts=knots.flatMap((t,i)=>i && t>knots[i-1]?[
      ...(axis==="ratio"?Array.from({length:7},(_,j)=>knots[i-1]+(t-knots[i-1])*(j+1)/8):[]),
      t-Math.min(1e-8,(t-knots[i-1])/2),t]:[t]);
  }
  const series = results.map((r) =>
    ts.map((t) => {
      const v = value(r, t);
      return axis === "ratio" ? ratio(v, value(results[baseline], t)) * 100 : v;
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
        fill: "#547078",
        "font-size": 11,
        "font-family": "Bahnschrift, Microsoft YaHei UI, sans-serif",
      },
      s,
    );
  for (let j = 0; j < 5; j++) {
    let v = min + ((max - min) * j) / 4,
      y = Y(v);
    shape(p, "line", {
      x1: L,
      y1: y,
      x2: w - R,
      y2: y,
      stroke: "#dbe5e3",
      "stroke-dasharray": j ? "3 4" : "none",
    });
    txt(
      L - 6,
      y + 4,
      axis === "ratio" ? number(v, 1) + "%" : S.pct.has(metric) ? number(v * 100, 1) + "%" : compact(v),
    );
  }
  for (let j = 0; j <= (maxT ? 5 : 0); j++) {
    const t = (maxT * j) / 5;
    txt(X(t), h - 9, number(t, 2), j === 5 ? "end" : "middle");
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
        path += "M" + x + " " + y;
        on = true;
      } else if(["waitAV","distance"].includes(metric)){path+="L"+x+" "+y;
      } else if (metric === "energy" && axis === "value" && subject !== "team" && subject !== "trait") {
        const prev = S.at(results[i].line, ts[j - 1]),
          u = prev.units[subject];
        path +=
          "L" + x + " " + Y(Math.min(u.energyCap, last + u.chargeRate * (ts[j] - ts[j - 1]))).toFixed(2) + "V" + y;
      } else path += "H" + x + "V" + y;
      last = v;
    });
    shape(p, "path", {
      d: path,
      fill: "none",
      stroke: colors[i],
      "stroke-width": 2.5,
      "stroke-linejoin": "round",
      "stroke-dasharray": i === 0 ? "none" : i % 3 === 1 ? "7 3" : i % 3 === 2 ? "2 3" : "10 2 2 2",
    });
  }
  const marker = shape(p, "line", {
    x1: X(cursor),
    y1: T,
    x2: X(cursor),
    y2: h - B,
    stroke: "#566a70",
    "stroke-dasharray": "2 3",
  });
  const update = (e) => {
    const b = p.getBoundingClientRect();
    cursor = Number(
      Math.max(0, Math.min(maxT, ((((e.clientX - b.left) * w) / b.width - L) / W) * maxT)).toFixed(4),
    );
    marker.setAttribute("x1", X(cursor));
    marker.setAttribute("x2", X(cursor));
    readout();
  };
  p.onpointermove = (e) => {
    if (e.pointerType === "mouse" || e.buttons) update(e);
  };
  p.onpointerdown = update;
  readout();
}
$("resultnote").onclick = (e) => {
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
  cursor = state.options.av;
  draw();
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
    [["all", "所有来源"], ["0", "羁绊本体"], ["-2","投资策略本体"], ...combatTeam().map((x) => [x.id, nameOf(x.id)])],
    a,
  );
  if (!$("events").hidden) eventList();
}
function filteredLog() {
  const z = results[+$("eventbuild").value],
    a = $("eventactor").value,
    q = $("eventfilter").value.trim();
  return (z?.logs || []).filter(
    (x) => (a === "all" || String(x.id) === a) && (!q || [x.label, x.trigger, x.actor].some((v) => v.includes(q))),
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
          esc(x.label) +
          "</td><td>" +
          esc(x.trigger || "—") +
          "</td><td>" +
          number(x.power, 2) +
          "</td><td>" +
          (x.formula || x.advance || x.speedChange?'<button type="button" class="packet" data-log="'+(page*size+i)+'">'+(x.advance?"拉条明细":x.speedChange?"变速明细":number(x.amount,2))+'</button>':number(x.amount,2)) +
          "</td></tr>",
      )
      .join("") +
    "</tbody></table></div>";
}
for (const k of ["eventbuild", "eventactor", "eventfilter"])
  $(k).oninput = () => {
    page = 0;
    eventList();
  };
$("closePacket").onclick=()=>$("packetDialog").close();
function packetDetail(x) {
  const n=v=>Number(v).toLocaleString("zh-CN",{maximumSignificantDigits:13});
  const list=parts=>'<dl class="factors">'+(parts||[]).map(([k,v])=>'<dt>'+esc(k)+'</dt><dd>'+n(v)+'</dd>').join("")+'</dl>';
  $("packetTitle").textContent=x.actor+" · "+x.label;
  let body="<p>"+number(x.av,6)+" AV"+(x.trigger?" · "+esc(x.trigger):"")+"</p>";
  if(x.speedChange){
    const a=x.speedChange;
    body+=list([["原行走速度",a.before],["新行走速度",a.after],["事件结算后剩余距离",a.distance],["按原速度预计出手 AV",a.from],["按新速度预计出手 AV",a.to],["单独变速折合提前 AV",a.saved]])+"<p>两次预测使用相同剩余距离。后续变速和拉条会继续改变出手时刻。</p>";
  }else if(x.advance){
    const a=x.advance;
    body+=list([["当前行走速度",a.speed],["提前比例",a.rate],["原距离",a.before],["剩余距离",a.after],["原预计行动 AV",a.from],["新预计行动 AV",a.to],["本次折合提前 AV",a.saved]])+
      "<p>新距离 = max(0, 原距离 − 10000 × 提前比例)。折合提前 AV = 实际扣除距离 ÷ 当前行走速度。</p>";
  }else{
    const f=x.formula;
    if(f.origin)body+="<p class=footnote>"+esc(f.origin)+"</p>";
    body+=(f.baseParts?.length?"<h3>基数</h3>"+list(f.baseParts)+'<p class="equation">'+f.baseParts.map(p=>n(p[1])).join(" × ")+' = '+n(f.factors[0][1])+"</p>":"")+
      "<h3>本次结算</h3>"+list(f.factors)+'<p class="equation">'+f.factors.map(p=>n(p[1])).join(" × ")+" = <b>"+n(x.amount)+"</b></p>"+
      (f.inputs?.length?'<details><summary>查看乘区输入</summary>'+list(f.inputs)+'<p>防御区 = (攻击方等级 + 20) ÷ [(攻击方等级 + 20) + (目标等级 + 20) × max(0, 1 − 减防及无视防御)]。抗性区 = 1 − clamp(目标抗性 − 穿透及减抗, −1, 0.9)。</p></details>':"");
  }
  $("packetBody").innerHTML=body;$("packetDialog").showModal();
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
  const cells = (v) => '"' + String(v).replaceAll('"', '""') + '"';
  download(
    "战斗记录.csv",
    "\ufeff" +
      [
        ["行动值", "归属", "动作", "类型", "触发者", "有效强度", "伤害","公式或行动提前明细"],
        ...z.logs.map((x) => [x.av, x.actor, x.label, x.kind, x.trigger, x.power, x.amount,JSON.stringify(x.formula||x.advance||x.speedChange||null)]),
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
    const slots=state.builds[active].cfg.scriptGear||Array.from({length:3},()=>({id:0,type:"attack"}));
    detail+=row("本阵容实际获得","全队伤害增幅 +"+number(100*runtimeStats.scriptTeam,2)+"%。"+
      Object.entries(runtimeStats.scriptOwners).map(([uid,v])=>nameOf(+uid)+" 自身另加 "+number(100*v,2)+"%").join("，"))+
      "<p>按本局揭示的装备与类型填写。同名普通与特权装备均参与计算。</p><div class='fieldgrid'>"+
      slots.map((x,i)=>sel("scriptItem"+i,"剧本装备 "+(i+1),list,x.id)+sel("scriptType"+i,"效果",[['attack','输出 · 装备者'],['support','辅助 · 全队']],x.type)).join("")+"</div>";
  }
  if(id===100702)detail+=row("当前连携",number(cursor,3)+" AV 已行动 "+S.at(result.line,cursor).cloudTurns+" 次，全队伤害增幅 +"+number(S.at(result.line,cursor).cloudTurns*tier.params[5]*100,2)+"%");
  if(id===200802 && runtimeStats.counterKing)detail+=row("反击王",nameOf(runtimeStats.counterKing)+"，获得后台 "+runtimeStats.counterSupports+" 位反击成员加成，伤害增幅 +"+number(100*tier.params[0]*runtimeStats.counterSupports,2)+"%，生命增幅 +"+number(100*tier.params[1]*runtimeStats.counterSupports,2)+"%");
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
  const cfg=state.builds[active].cfg,slots=clone(cfg.scriptGear||Array.from({length:3},()=>({id:0,type:"attack"})));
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
  if (type === "scope") {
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
      "<h3>当前战斗场景</h3><p>单个无限生命首领，独立行动条，可削韧。参考生命供百分比伤害读取。木桩按基础仇恨从前台抽取单体，或按设置攻击全体前台。普通受击回能乘能量恢复效率，满能时可以在同一行动值施放终结技。选敌与状态命中各有独立随机序列。此场景模拟受击事件，省略扣血、反击、击杀回能和跨波换怪。暴击与幸运按期望计算。</p>" +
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
render();
