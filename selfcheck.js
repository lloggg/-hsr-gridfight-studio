"use strict";
const assert = require("node:assert/strict"),
  db = require("./catalog.json"),
  S = require("./model.js");
let battles = 0,
  snapshots = 0;
function verify(team, build, options = { av: 120 }) {
  const res = S.run(db, team, build, options);
  battles++;
  assert.equal(res.line[0].t, 0);
  assert.equal(res.line.at(-1).t, options.av);
  let total = 0,
    neutral = 0, strategy = 0,
    last = -1,
    idx = 0;
  for (const point of res.line) {
    snapshots++;
    assert(point.t > last);
    last = point.t;
    while (idx < res.logs.length && res.logs[idx].av <= point.t) {
      const p = res.logs[idx++];
      assert(Number.isFinite(p.amount) && p.amount >= 0);
      total += p.amount;
      if (!p.id) neutral += p.amount;
      if (p.id===-2) strategy += p.amount;
    }
    const tolerance = Math.max(1e-7, Math.abs(total) * 1e-11);
    assert(Math.abs(point.total - total) <= tolerance);
    assert(Math.abs(point.trait - neutral) <= tolerance);
    assert(Math.abs(point.strategy - strategy) <= tolerance);
    assert(
      Math.abs(point.trait + point.strategy + Object.values(point.units).reduce((n, u) => n + u.damage, 0) - point.total) <=
        tolerance,
    );
    for (const p of Object.values(point.units)) {
      assert(Object.entries(p).every(([k,v])=>Number.isFinite(v) || k==="waitAV" && v===null && p.actionSpeed===0),JSON.stringify(p));
      assert(p.speed > 0);
    }
  }
  assert.equal(idx, res.logs.length);
  assert.equal(res.total, res.line.at(-1).total);
  return res;
}
const sides = () => ["Front", "Back"];
for (const r of db.roles) {
  assert(r.trial.sourceOK && S.sheet(r).speed > 0);
  for (const side of sides(r))
    for (const star of Object.keys(r.stars))
      for (const eid of [0, 6]) {
        const build = { [r.id]: { ...S.defaults(r), star: +star, eid } };
        verify([{ id: r.id, side }], build, { av: 180 });
      }
}
for (const g of Object.values(db.gear)) {
  const allowed = db.roles.filter(
    (r) =>
      (g.rule !== "DressRuleRoleOnly" || g.restrict.includes(r.id)) &&
      (g.rule !== "DressRuleTraitOnly" || g.restrict.some((t) => r.traits.includes(t))) &&
      (!g.rule.includes("ExclusiveTrait") || !g.args.some((t) => r.traits.includes(t))),
  );
  assert(allowed.length, "装备缺少合法穿戴者 " + g.name);
  const r = allowed.find((v) => v.aid === 1321) || allowed[0],
    cfg = S.defaults(r);
  if (g.mod) cfg.mod = g.id;
  else cfg.gear[0] = g.id;
  verify([{ id: r.id, side: sides(r).at(-1) }], { [r.id]: cfg }, { av: 120 });
}
const r = S.byId(db, 130802),
  outside = S.sheet(r);
for (const suit of Object.values(db.sets)) {
  const cfg = S.defaults(r);
  if (suit.type === "cave") cfg.cave = [suit.id, suit.id];
  else cfg.planar = suit.id;
  verify([{ id: r.id, side: "Front" }], { [r.id]: cfg }, { av: 120 });
  assert.deepEqual(S.sheet(r), outside);
}
const team = [130802, 141002, 100502, 141302, 132102, 130702, 121002, 110502].map((id, i) => ({
  id,
  side: i < 4 ? "Front" : "Back",
  ...(id === 132102 ? { speed: 141 } : {}),
}));
const cfg = Object.fromEntries(team.map((u) => [u.id, S.defaults(S.byId(db, u.id))]));
cfg[141002].gear[0] = 355101002;
cfg[100502].star = 2;
const o = { av: 100, dancers: [132102, 130802], hitMode: "seeded", seed: 47 },
  copy = structuredClone(cfg);
const a = verify(team, cfg, o),
  b = verify(team, copy, o);
assert.deepEqual(a, b);
assert(a.traits.some((t) => t.id === 200202 && t.tier === 5));
assert(a.traits.some((t) => t.id === 101002 && t.tier === 5));
assert(a.line.at(-1).trait > 0 && a.logs.some((l) => l.trigger === "深红荆棘" && l.id > 0 && l.amount > 0));
for (const count of [0, 1, 2]) {
  cfg[132102].gear = Array.from({ length: 3 }, (_, i) => (i < count ? 47030101 : 35030107));
  verify(team, cfg, { ...o, dotTiming: "apply" });
  verify(team, cfg, { ...o, av: 0 });
}
// A front/back exchange changes timing while preserving the shared roster.
const t = structuredClone(team);
t.find((v) => v.id === 141002).side = "Back";
t.find((v) => v.id === 121002).side = "Front";
verify(t, cfg, { ...o, dancers: [132102, 141002] });
assert.throws(() => S.run(db, [], {}, {}));
assert.throws(() => S.run(db, [team[0], team[0]], cfg, {}));
const bad = structuredClone(cfg);
bad[130802].gear = [355101002, 0, 0];
assert.throws(() => S.run(db, team, bad, o));
// End-point inclusivity and the propeller's lower-back vs. upper-front share.
const at0 = S.at(a.line, 0);
assert(at0.units[130802].shared > 0);
assert(at0.units[130802].front > at0.units[130802].shared);
assert.equal(S.at(a.line, a.line[1].t), a.line[1]);
// On a non-acting five-Dream opening, 141 is the fixed trial-sheet speed. Only
// persistent equipment, the star's speed group and backstage multiplier enter
// the propeller's floor, before receiving speed from the OTHER dancer.
const dancers = [
  { id: 110502, side: "Back" },
  { id: 141302, side: "Front" },
  { id: 130802, side: "Front" },
  { id: 130702, side: "Back" },
  { id: 132102, side: "Back", speed: 141 },
];
const opening = Object.fromEntries(dancers.map((u) => [u.id, S.defaults(S.byId(db, u.id))]));
opening[110502].gear = [355101002, 0, 0];
for (const shoes of [0, 1, 2]) {
  const propellers = 3 - shoes;
  opening[132102].gear = Array.from({ length: 3 }, (_, i) => (i < shoes ? 47030101 : 35030107));
  const zero = verify(dancers, opening, { av: 0, dancers: [132102, 130802] }).line[0].units[130802];
  const expected =
    1.2 *
    330 *
    (1 + propellers * 0.02 * Math.floor((141 * (1 + shoes * 0.25 + propellers * 0.1) * 1.44 * 2.4) / 10));
  assert(Math.abs(zero.shared - expected) < 1e-8, `opening transfer: ${zero.shared} vs ${expected}`);
  const control = structuredClone(opening);
  control[130802].receiveDancePower = false;
  const disabled = verify(dancers, control, { av: 0, dancers: [132102, 130802] }).line[0].units[130802];
  assert.equal(disabled.shared, 0);
  assert.equal(disabled.speed, zero.speed);
  assert(Math.abs(zero.front - disabled.front - expected) < 1e-8);
}
// The displayed speed increase from Luocha's one-member Traveler tier is
// double for a native Traveler. Both values use the same trial sheets.
const luo = S.byId(db, 120302);
const tr = [{ id: luo.id, side: "Back" }, { id: r.id, side: "Front" }];
const trCfg = Object.fromEntries(tr.map((u) => [u.id, S.defaults(S.byId(db,u.id))]));
const traveler = verify(tr,trCfg,{av:0}).line[0].units;
const tier = db.traits[100402].layers[0];
const rate = tier.params[0] * tier.params[5];
const travelerControl = structuredClone(db);
travelerControl.traits[100402].remarks = [];
const zeroTraveler = S.run(travelerControl,tr,trCfg,{av:0}).line[0].units;
assert(Math.abs(traveler[luo.id].speed / zeroTraveler[luo.id].speed - 1 - 2*rate) < 1e-8);
assert(Math.abs(traveler[r.id].speed / zeroTraveler[r.id].speed - 1 - rate) < 1e-8);
for (const role of db.roles) {
  assert(db.numeric.growth[role.aid] && db.numeric.cones[role.trial.coneId]);
  for(const star of Object.keys(role.stars)) assert(db.numeric.stars[role.id+"/"+star].properties);
}
for (const [key,skill] of Object.entries(db.skills))
  if (skill.params.length) assert.equal(db.numeric.skills[key].values.length,skill.params.length);
assert.equal(Object.keys(db.numeric.gear).length,Object.keys(db.gear).length);
// The fourth backstage Eidolon changes skill parameter #2 (five hits to ten).
const da = S.byId(db, 132102);
const solo = [{ id: da.id, side: "Back" }];
for (const eid of [0, 4]) {
  const z = verify(solo, { [da.id]: { ...S.defaults(da), eid } }, { av: 50 });
  assert(z.logs.some((e) => e.id === da.id && e.av === 0 && e.label.startsWith("终结技 ·")));
  const hits = z.logs.filter((x) => x.label === "大丽花追击").length;
  assert.equal(hits, (z.units[0].casts["自然"] || 0) * (eid === 4 ? 10 : 5));
}
let seed = 47;
function pick(items) {
  seed = (Math.imul(seed,1664525) + 1013904223) >>> 0;
  return items[Math.floor(items.length * seed / 4294967296)];
}
for (let i=0; i<160; i++) {
  const roster=[], settings={}, used=new Set();
  for (let j=0; j<8; j++) {
    const side=j<4 ? "Front" : "Back";
    const r=pick(db.roles.filter((a) => !used.has(a.aid)));
    used.add(r.aid);
    roster.push({id:r.id,side});
    settings[r.id]={...S.defaults(r),star:+pick(Object.keys(r.stars)),eid:pick([0,1,2,3,4,5,6])};
  }
  verify(roster,settings,{av:240,seed:i+1,hitMode:"seeded"});
}
// Shared inventory counts equipped and unequipped copies exactly once.
const roster=[...team], settings=structuredClone(cfg);
for(const id of [150402,140802,122402]) {
  roster.push({id,side:"Back"});
  settings[id]=S.defaults(S.byId(db,id));
}
verify(roster.slice(0,10),settings,{av:0,gems:0});
assert.throws(()=>S.run(db,roster,settings,{av:0,gems:0}),/10 人/);
verify(roster,settings,{av:0,gems:1});
settings[150402].gear[0]=350701;
assert.equal(S.population(db,{teamLevel:10,gems:1},S.wornGems(roster,settings)),11);
verify(roster,settings,{av:0,gems:1});
assert.throws(()=>S.run(db,roster,settings,{av:0,gems:0}),/穿戴/);
const soloRun=(id,side,opts,changes={})=>verify([{id,side}],{[id]:{...S.defaults(S.byId(db,id)),...changes}},opts);
const env={av:125,enemySpeed:160,weak:"",tough:10000};
const hit=soloRun(100502,"Front",env);
const hits=hit.logs.filter(x=>x.trigger==="首领木桩");
assert.deepEqual(hits.map(x=>Math.round(x.av*1e6)/1e6),[62.5,125]);
assert.equal(hit.line.at(-1).units[100502].hitsTaken,2);
assert(hit.line.at(-1).units[100502].hitEnergy>0);
assert.equal(soloRun(100502,"Front",{...env,dummyAttack:"none"}).line.at(-1).units[100502].hitEnergy,0);
assert.equal(soloRun(130802,"Front",env).line.at(-1).units[130802].hitEnergy,0);
assert.equal(soloRun(130702,"Back",env).line.at(-1).units[130702].hitsTaken,0);
const pair=(ids,env,edits={})=>{
  const t=ids.map(([id,side])=>({id,side}));
  const b=Object.fromEntries(t.map(u=>[u.id,{...S.defaults(S.byId(db,u.id)),...edits[u.id]}]));
  return verify(t,b,env);
};
const lineup=[[100502,"Front"],[130802,"Front"],[150402,"Back"],[140802,"Back"]];
const aa=pair(lineup,{av:0},{150402:{target:100502},140802:{history:0}});
const bb=pair(lineup,{av:0},{150402:{target:130802},140802:{history:10}});
assert(aa.line[0].units[100502].speed>bb.line[0].units[100502].speed);
assert(aa.line[0].units[130802].speed<bb.line[0].units[130802].speed);
assert(Math.abs((1+bb.line[0].units[140802].boost)/(1+aa.line[0].units[140802].boost)-1.3)<1e-10);
assert(bb.traits.some(t=>t.id===300302 && t.tier===2));
assert.throws(()=>pair(lineup,{av:1},{150402:{target:140802}}),/无效/);
const merchants=[[111202,"Front"],[150202,"Back"],[150302,"Back"]];
const gold=pair(merchants,{av:0}), silver=pair(merchants,{av:0},{150302:{star:2}});
assert(Math.abs(gold.line[0].units[111202].luck-silver.line[0].units[111202].luck-.28)<1e-7);
const backR=soloRun(150402,"Back",{av:120},{policy:"basic"});
assert.deepEqual(backR,soloRun(150402,"Back",{av:120},{policy:"auto"}));
const face=pair([[131002,"Front"],[150402,"Back"]],{av:65,ultPolicy:"quick"});
assert(face.search.trials>0 && face.total>=face.search.immediate);
const exact=soloRun(100502,"Front",{av:0,ultPolicy:"quick"});
assert(exact.search.complete);
const snapRun=(id,side,x)=>soloRun(id,side,{av:0},x).line[0].units[id];
assert(Math.abs(snapRun(131502,"Front",{history:10}).be-snapRun(131502,"Front",{}).be-.9)<1e-7);
const plus=soloRun(150502,"Back",{av:0},{history:10}).line[0].units[150502];
const initial=snapRun(150502,"Back",{});
assert(plus.boost>initial.boost);
const marchPair=pair([[122402,"Back"],[100502,"Front"]],{av:0},{122402:{history:100}});
const marchZero=pair([[122402,"Back"],[100502,"Front"]],{av:0});
assert(Math.abs(marchPair.line[0].units[100502].front-marchZero.line[0].units[100502].front-60)<1e-6);
const mage=soloRun(140502,"Front",{av:160},{history:15});
assert(mage.logs.some(e=>e.label==="魔术技巧" && e.amount>0));
const rangerFull=pair(lineup,{av:150},{150402:{target:130802}});
assert(rangerFull.logs.some(e=>e.label==="宿怨 · 追击" && e.amount>0));
const onlyPassive=soloRun(122102,"Back",{av:500});
assert.equal(onlyPassive.units[0].casts["自然"]||0,0);
const slow=soloRun(100402,"Back",{av:250,weak:""});
assert(slow.logs.some(e=>e.label==="时空扭曲" && e.amount>0));
// The same random enemy selection is independent of the combat-status RNG.
const targets=z=>z.logs.filter(e=>e.trigger==="首领木桩").map(e=>e.id);
const pickTeam=[[100502,"Front"],[130802,"Front"]];
assert.deepEqual(targets(pair(pickTeam,{...env,hitMode:"seeded"})),targets(pair(pickTeam,{...env,hitMode:"success"})));
const fire=soloRun(140802,"Back",{av:50},{history:10});
assert(fire.logs.some(e=>e.label==="盗火行者" && e.amount>0 && Math.abs(e.av-10000/220)<1e-7));
for(const id of [122002,122402,131502,140502,140802,141002,150502]) {
  const r=S.byId(db,id);
  const v=soloRun(id,sides(r).at(-1),{av:0},{history:17});
  assert.equal(v.line[0].units[id].history,17);
}
// Replays isolate each new contribution and validate the numbers at the event boundary.
const I = require("./investments.js");
const unitPlan=(lines,adjust={},edits={},env={})=>{
  const units=lines.map(([id,side])=>({id,side}));
  const build=Object.fromEntries(units.map(u=>[u.id,{...S.defaults(S.byId(db,u.id)),...edits[u.id]}]));
  build.investments={...I.defaults(),...adjust};
  return verify(units,build,{av:100,...env});
};
const allMerchants=[...merchants,[151202,"Front"],[151302,"Front"],[131402,"Back"]];
const laser=unitPlan(allMerchants,{}, {},{merchantHP:12345});
const laserHits=laser.logs.filter(e=>e.actor==="千星商会");
assert.deepEqual(laserHits.map(e=>[e.av,e.amount,e.id]),Array(5).fill([0,12345000,0]));
assert.equal(laser.merchant.laser,61725000);
assert.equal(unitPlan(allMerchants,{}, {131402:{star:2}}).merchant.laser,0);
const standardLaser=unitPlan(allMerchants,{}, {},{av:0,hp:12345}).merchant.laser;
assert(Math.abs(standardLaser-106440619.5)<.001);
const one=[[100502,"Front"]];
const putLight=(id,owner=100502)=>[{id,owner,stacks:0},...I.defaults().lights.slice(1)];
const before=unitPlan(one);
const mirror=unitPlan(one,{lights:putLight(120401)});
const extras=mirror.logs.filter(x=>x.label==="灵魂打击者");
assert(extras.length>0);
assert(Math.abs(mirror.total/before.total-1.5)<1e-9);
const ice=unitPlan(one,{lights:putLight(100302)}, {},{av:190,baseAttack:2000});
const storms=ice.logs.filter(x=>x.label.startsWith("渐冻寒潮 ·"));
assert(storms.length>=5 && storms.length%5===0);
for(let i=0;i<storms.length;i++)assert.equal(storms[i].amount,2000*(6+Math.floor(i/5)*3)/5);
const frozenBase=unitPlan(one,{lights:putLight(100302)}, {},{av:190,baseAttack:0});
assert(!frozenBase.logs.some(e=>e.label.includes("渐冻寒潮")));
const rankRun=unitPlan([[100502,"Front"],[130702,"Back"]],{strategies:[350501]});
assert(rankRun.logs.some(e=>e.label==="榜样的力量·彩" && e.amount>0));
const strategyOpening=unitPlan(one,{strategies:[150901,350701,351901]}, {},{baseAttack:20000,hp:100000,av:0});
const stageHit=options=>unitPlan(one,{strategies:[150901]}, {},{av:0,...options}).line[0].strategy;
assert.equal(S.stageBasis(db,S.optionDefaults).attack,2688000);
assert.equal(stageHit({}),stageHit({baseAttack:2688000}));
assert.equal(stageHit({baseAttack:0}),0);
assert.equal(stageHit({division:20101,chapterNode:"1-1"}),stageHit({baseAttack:5880}));
assert.notEqual(stageHit({}),stageHit({division:20101,chapterNode:"1-1"}));
assert.equal(strategyOpening.line[0].strategy,200000+(3+8)*320000+50000);
const delayed=unitPlan(one,{strategies:[200701]});
assert(Math.abs((1+delayed.line.find(v=>v.t===60).units[100502].boost)/(1+S.at(before.line,60).units[100502].boost)-1.4)<1e-8);
const early=unitPlan(one,{strategies:[250601]});
assert(early.line.some(v=>v.t===1) && early.line.some(v=>v.t===60));
const nativeMoon=[[131302,"Front"],[150102,"Front"],[150302,"Back"],[150402,"Back"],[150502,"Front"]];
const threeLights=[{id:100400,owner:131302,stacks:0},{id:100406,owner:150102,stacks:0},{id:120401,owner:150302,stacks:0}];
const withMoon=unitPlan(nativeMoon,{lights:threeLights,moon:true});
const noMoon=unitPlan(nativeMoon,{lights:threeLights,moon:false});
assert(withMoon.logs.some(e=>e.label==="灵魂打击者" && e.id===150302));
assert(!noMoon.logs.some(e=>e.label==="灵魂打击者"));
const fourMoon=unitPlan(nativeMoon.slice(0,4),{lights:threeLights,moon:true});
assert(!fourMoon.logs.some(e=>e.label==="灵魂打击者"));
const growthRun=unitPlan(one,{portal:145,nodes:5,visits:{100502:2}}, {},{av:0});
const emptyStats=before.line[0].units[100502], grown=growthRun.line[0].units[100502];
assert(Math.abs(grown.front-emptyStats.front-db.roles.find(r=>r.id===100502).stars[3].front*.08)<1e-8);
const trials=[...I.strategies].map(id=>({strategies:[id]})).concat([...I.lights].map(id=>({lights:putLight(id)})));
for(const p of trials)unitPlan(one,{...p,nodes:4,lostHP:32,coins:58,refreshes:12}, {},{av:150});
console.log(
  "PASS",
  battles,
  "battles,",
  snapshots,
  "snapshots; all role/star/side combinations at E0/E6,",
  Object.keys(db.gear).length,
  "items,",
  Object.keys(db.sets).length,
  "sets",
);
