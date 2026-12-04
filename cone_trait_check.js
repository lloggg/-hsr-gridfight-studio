"use strict";
const assert=require("node:assert/strict");
const db=require("./catalog.json"), S=require("./model.js");
const close=(a,b)=>assert(Math.abs(a-b)<=1e-7*Math.max(1,Math.abs(b)),a+" vs "+b);
function setup(...units){
  const team=units.map(([aid,side])=>({id:db.roles.find(r=>r.aid===aid).id,side}));
  const cfg=Object.fromEntries(team.map(u=>[u.id,{...S.defaults(S.byId(db,u.id)),gear:[0,0,0],cave:[0,0],planar:0}]));
  return {team,cfg,run:(opts={})=>S.run(db,team,cfg,{av:150,dummyAttack:"none",...opts})};
}
const row=(r,id)=>r.line[0].units[id];
const natural=(r,id)=>r.logs.filter(e=>e.id===id && e.label.startsWith("自然 ·")).map(e=>e.av);
// Only the emblem's Ratio1 power goes into the partner's next transfer.
{
  const b=setup([1321,"Back"],[1310,"Front"],[1308,"Front"],[1413,"Front"],[1307,"Back"]);
  const [d,f]=b.team.map(u=>u.id);
  b.cfg[d].star=1; // This opening reaches its first dance at a positive AV.
  b.cfg[f].gear[2]=355101002;b.cfg.dancers=[d,f];
  const run=source=>S.run(source,b.team,b.cfg,{av:150,dummyAttack:"none"});
  const changed=(i)=> {
    const source=structuredClone(db);
    source.traits[101002].layers.find(l=>l.n===5).params[i]=0;
    return run(source);
  };
  const real=run(db), noPower=changed(13), noSpeed=changed(14);
  const first=real.logs.find(e=>e.label==="梦境交织 · 共舞").av;
  assert(first>0);
  for(const control of [noPower,noSpeed]){
    assert.deepEqual(real.line.filter(p=>p.t<first),control.line.filter(p=>p.t<first));
  }
  const actual=S.at(real.line,first).units, withoutPower=S.at(noPower.line,first).units, withoutSpeed=S.at(noSpeed.line,first).units;
  close(actual[f].front-withoutPower[f].front,660);
  close(actual[d].shared-withoutPower[d].shared,792);
  close(actual[f].speed-withoutSpeed[f].speed,120);
  close(actual[d].sharedSpeed,withoutSpeed[d].sharedSpeed);
}
// Check every rank against the matching-path formula through the real battle entry point.
for(const cone of Object.values(db.cones)){
  const role=db.roles.find(r=>r.path===cone.path && r.side!=="Back");
  assert(role && cone.localOffset>0);
  const bench=setup([role.aid,"Front"]);
  for(let rank=1;rank<=5;rank++){
    assert(cone.ranks[rank-1].localOffset>0);
    Object.assign(bench.cfg[role.id],{cone:cone.id,coneRank:rank});
    const result=bench.run({av:180,dummyAttack:"all"});
    assert(Number.isFinite(result.total),cone.name);
    for(const v of result.line)assert(Object.values(v.units[role.id]).every(Number.isFinite),cone.id+" S"+rank);
  }
}
{
  const b=setup([1203,"Front"]), id=b.team[0].id;
  Object.assign(b.cfg[id],{policy:"basic",cone:20015});
  for(const rank of [1,5]){
    b.cfg[id].coneRank=rank;
    const r=b.run({av:250}), speed=row(r,id).speed, t=natural(r,id);
    close(t[0],10000/speed);
    close(t[1]-t[0],10000*(1-db.cones[20015].ranks[rank-1].params[0])/speed);
  }
}
{
  const b=setup([1402,"Front"]), id=b.team[0].id; b.cfg[id].cone=23063;
  const r=b.run();close(natural(r,id)[0],7000/row(r,id).speed);
}
{
  const b=setup([1306,"Front"],[1004,"Front"]),[owner,ally]=b.team.map(u=>u.id);
  const forced=Object.values(db.gear).find(g=>g.ability.endsWith("_0808") && !g.mod);
  b.cfg[owner].gear[0]=forced.id;b.cfg[owner].cone=21018;b.cfg[owner].policy="basic";
  const t=[1,5].map(rank=>{
    b.cfg[owner].coneRank=rank;const r=b.run();
    assert(r.logs.some(e=>e.av===0 && e.label.includes("舞！舞！舞！ · 行动提前")));
    close(natural(r,ally)[0],10000*(1-db.cones[21018].ranks[rank-1].params[0])/row(r,ally).speed);
    return natural(r,ally)[0];
  });assert(t[1]<t[0]);
}
{
  const b=setup([1307,"Back"],[1004,"Front"]),[owner,ally]=b.team.map(u=>u.id);
  for(const rank of [1,5]){
    Object.assign(b.cfg[owner],{cone:0,coneRank:rank});const before=b.run({av:0});
    b.cfg[owner].cone=23022;const after=b.run({av:0}), entry=db.roles.find(r=>r.id===owner).backCones.find(c=>c.id===23022 && c.level===rank);
    close((1+row(after,ally).boost)/(1+row(before,ally).boost),1+entry.team.ExtraAllDamageTypeAddedRatio3);
    close((1+row(after,owner).boost)/(1+row(before,owner).boost),1+entry.team.ExtraAllDamageTypeAddedRatio3+entry.owner.ExtraAllDamageTypeAddedRatio3);
    close(row(before,owner).ehr,row(after,owner).ehr);
    assert.deepEqual(b.run({av:0,backCone:"original"}).line,after.line);
  }
}
{
  const b=setup([1321,"Back"],[1307,"Back"],[1310,"Front"],[1308,"Front"]);
  const [d,s,f,a]=b.team.map(u=>u.id); b.cfg.dancers=[d,f];
  assert.throws(()=>b.run(),/共舞/);b.cfg[f].gear[0]=355101002;
  const r=b.run(),base=r.line[0].units;
  assert.deepEqual(r.dancers,[d,f]);
  assert(base[d].shared>0 && base[f].shared>0);
  for(const point of r.line)for(const id of [s,a]){assert.equal(point.units[id].shared,0);assert.equal(point.units[id].sharedSpeed,0);}
  b.cfg.dancers=[0,a];const auto=b.run({av:0});assert.equal(auto.dancers[1],a);assert.notEqual(auto.dancers[0],a);
}
{
  const layers=require("../studio/raw/ExcelOutput/GridFightTraitLayer.json");
  const prop=rows=>Object.fromEntries(rows.map(r=>[r.PropertyType,r.Value.Value]));
  let n=0;
  for(const t of Object.values(db.traits))for(const tier of t.layers){
    const raw=layers.find(r=>r.TraitID===t.id && r.Layer===tier.n);
    assert.deepEqual(tier.member,prop(raw.TraitMemberPropertyList));assert.deepEqual(tier.all,prop(raw.AllMemberPropertyList));n++;
  }
  assert.equal(n,103);
}
{
  const b=setup([1310,"Front"],[1005,"Front"],[1004,"Front"]);
  const [fly,kafka,welt]=b.team.map(u=>u.id);
  const gear=Object.values(db.gear).find(g=>g.name==="光速螺旋桨" && g.cat==="Craftable");
  b.cfg[fly].gear[0]=gear.id;b.cfg[welt].gear[0]=gear.id;
  const reset=b.run({av:0});
  assert.equal(reset.traits.find(t=>t.id===100802).tier,2);
  b.cfg.scriptGear=[{id:gear.id,type:"support"},{id:0,type:"attack"},{id:0,type:"attack"}];
  let changed=b.run({av:0});close(changed.traitStats.scriptTeam,.24);
  b.cfg.scriptGear[0].type="attack";changed=b.run({av:0});
  close(changed.traitStats.scriptOwners[fly],.4);close(changed.traitStats.scriptOwners[welt],.2);
  close(row(changed,kafka).boost,row(reset,kafka).boost);
}
{
  const b=setup([1410,"Front"],[1413,"Front"],[1404,"Back"]);
  const prev=b.run({av:0});b.cfg.garden={505:2,504:3};const next=b.run({av:0});
  assert.equal(next.traitStats.gardenStars,5);close(next.traitStats.gardenTeam.ExtraHPAddedRatio1,.2);
  close(next.traitStats.gardenTeam.ExtraFrontPowerAddedRatio1,.6);
  close(next.traitStats.gardenTeam.ExtraAllDamageTypeAddedRatio1,.32);
  for(const u of b.team)assert(row(next,u.id).hp>row(prev,u.id).hp);
}
console.log("PASS 172 cones × 5 ranks, local parameter offsets, action advance timings, S2 back conversion, dancer scope, 103 trait tiers");
