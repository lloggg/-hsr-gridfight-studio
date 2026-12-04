"use strict";
const fs=require("node:fs"), path=require("node:path"), assert=require("node:assert/strict");
const db=require("./catalog.json"), S=require("./model.js"), LC=require("./lightcones.js");
const all={}, totals={configurations:0,packets:0,coneCombinations:0};
const close=(x,y)=>assert.ok(Math.abs(x-y)<=1e-9*Math.max(Math.abs(y),1),x+" vs "+y);
function check(result) {
  let total=0;
  for(const e of result.logs){
    if(!e.formula){assert.equal(e.amount,0,e.label);continue;}
    const mult=rows=>rows.reduce((v,[,x])=>v*x,1);
    if(e.formula.baseParts)close(mult(e.formula.baseParts),e.formula.factors[0][1]);
    close(mult(e.formula.factors),e.amount);total+=e.amount;totals.packets++;
  }
  close(total,result.total);
}
for(const r of db.roles){
  all[r.id]={};
  for(const side of ["Front","Back"]){
    const team=[{id:r.id,side}], other=db.roles.find(v=>v.aid===(r.aid===1004?1203:1004));
    team.push({id:other.id,side:"Front"});
    const cfg={[r.id]:S.defaults(r),[other.id]:S.defaults(other)}, c=cfg[r.id];
    const out={configs:0,packets:0,estimated:[],unresolved:[],zero:true,cones:0};
    const estimated=new Set(),unresolved=new Set();
    for(const star of Object.keys(r.stars))for(let eid=0;eid<=6;eid++){
      Object.assign(c,{star:+star,eid});
      const res=S.run(db,team,cfg,{av:165,dummyAttack:"all"});check(res);
      const notes=res.units.find(u=>u.id===r.id).notes;
      for(const n of notes){
        if(n.startsWith("按主目标技能倍率估算"))estimated.add(n.split("：").at(-1));
        if(n.startsWith("未解析此技能的完整出伤")||n.startsWith("未匹配独立被动入口"))unresolved.add(n);
      }
      const owned=res.logs.filter(e=>e.id===r.id && e.amount>0).length;
      out.zero&&=!owned;out.packets+=owned;
      out.configs++;totals.configurations++;
    }
    out.estimated=[...estimated];out.unresolved=[...unresolved];
    c.star=S.defaults(r).star;c.eid=0;
    for(const cone of Object.values(db.cones).filter(x=>x.rarity===5 && x.path===r.path)){
      for(const rank of [1,5]){
        c.cone=cone.id;c.coneRank=rank;
        const res=S.run(db,team,cfg,{av:100,dummyAttack:"all"});check(res);
        out.cones++;totals.coneCombinations++;
      }
    }
    all[r.id][side]=out;
  }
}
const target=path.join(__dirname,"mechanism-audit.json");
fs.writeFileSync(target,JSON.stringify({totals,roles:all}));
console.log(totals);
