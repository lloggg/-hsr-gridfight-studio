"use strict";
const assert=require("node:assert/strict"), S=require("./model.js"),db=require("./catalog.json");
const close=(v,w)=>assert.ok(Math.abs(v-w)<1e-8*Math.max(1,Math.abs(w)),v+" ≠ "+w);
const role=aid=>db.roles.find(r=>r.aid===aid);
function battle(aid,side,cfg,opts={}){
  const r=role(aid);
  return S.run(db,[{id:r.id,side}],{[r.id]:{...S.defaults(r),...cfg}},{av:100,dummyAttack:"none",...opts});
}
const turns=z=>z.logs.filter(e=>e.label.startsWith("自然 · "));
for(const speed of [100,125]){
  const z=battle(1203,"Front",{panel:{speed},policy:"basic"},{teamLevel:1}),id=role(1203).id;
  const initial=z.line[0].units[id], final=z.line.at(-1).units[id];
  close(turns(z)[0].av,10000/initial.actionSpeed);
  close(final.distance,10000-(100-turns(z).at(-1).av)*final.actionSpeed);
  assert.equal(final.turns,speed===100?1:2);
}
for(const [count,expected] of [[2,13],[1,9],[0,6]]){
  const cfg={star:3,eid:0,panel:{speed:141},gear:[...Array(count).fill(47030101),...Array(3-count).fill(35030107)]};
  const z=battle(1321,"Back",cfg), events=turns(z), id=role(1321).id;
  assert.equal(events.length,expected);
  let previous=0,q=z.line[0].units[id];
  for(const event of events){
    close(event.av,previous+10000/q.actionSpeed);
    q=S.at(z.line,event.av).units[id];previous=event.av;
  }
  close(z.line.at(-1).units[id].waitAV,10000/q.actionSpeed-(100-previous));
}
{
  const roleId=role(1004).id, spark=role(1306), team=[{id:spark.id,side:"Front"},{id:roleId,side:"Front"}];
  const c={[spark.id]:{...S.defaults(spark),panel:{speed:200},supportTarget:roleId},[roleId]:{...S.defaults(role(1004)),panel:{speed:115},policy:"basic"}};
  const r=S.run(db,team,c,{av:120,dummyAttack:"none"}),a=r.logs.find(x=>x.id===roleId && x.advance && x.av>0);
  assert(a);close(a.advance.after,Math.max(0,a.advance.before-10000*a.advance.rate));
  close(a.advance.saved,(a.advance.before-a.advance.after)/a.advance.speed);
  assert(turns(r).some(x=>x.id===roleId && Math.abs(x.av-a.advance.to)<1e-7));
}
{
  const c={policy:"basic",panel:{atk:2500}};
  const a=battle(1004,"Front",c), b=battle(1004,"Front",{...c,panel:{atk:3500}});
  const x=a.logs.find(p=>p.amount>0),y=b.logs.find(p=>p.label===x.label && p.amount>0);
  assert(y.amount>x.amount);
  close(y.amount/x.amount,y.formula.factors[0][1]/x.formula.factors[0][1]);
  const health=battle(1212,"Front",{panel:{hp:8000}},{av:0}),higher=battle(1212,"Front",{panel:{hp:9000}},{av:0});
  assert(higher.total>health.total);close(turns(health)[0].av,0);
}
{
  const cfg={eid:6,policy:"basic",panel:{speed:240,hp:8500}};
  const low=battle(1415,"Front",cfg,{av:240,hp:1000000,weak:"Fire"});
  const high=battle(1415,"Front",cfg,{av:240,hp:10000000000,weak:"Fire"});
  assert(low.total>0);
  close(low.total,high.total);
  assert.equal(low.logs.filter(e=>e.amount && (e.av===0||e.label.includes("史诗，如你我所书"))).length,0);
  assert.deepEqual(low.logs.filter(e=>e.amount).map(e=>[e.av,e.label,e.amount]),high.logs.filter(e=>e.amount).map(e=>[e.av,e.label,e.amount]));
}
{
  const cfg={policy:"basic",panel:{speed:180,atk:2500,bonus:0,elation:.5}};
  const hit=c=>battle(1511,"Front",c).logs.find(e=>e.amount>0 && e.formula?.origin?.includes("欢愉等级表"));
  const a=hit(cfg),b=hit({...cfg,panel:{...cfg.panel,atk:4000,bonus:1}}),c=hit({...cfg,panel:{...cfg.panel,elation:1.5}});
  assert(a && b && c);close(a.amount,b.amount);
  const fact=e=>e.formula.baseParts.find(([k])=>k==="1 + 欢愉度")[1];
  close(c.amount/a.amount,fact(c)/fact(a));assert(c.amount>a.amount);
  const natural=battle(1511,"Front",cfg,{ahaSpeed:200,av:101});
  const moments=natural.logs.filter(e=>e.label.startsWith("自然阿哈时刻 · "));
  assert.equal(moments.length,2);close(moments[0].av,50);close(moments[1].av,100);
}
{
  const members=[role(1510),role(1004)],team=members.map(r=>({id:r.id,side:"Front"}));
  const cfg=Object.fromEntries(members.map(r=>[r.id,S.defaults(r)]));cfg[members[0].id].cone=23060;
  const result=S.run(db,team,cfg,{av:250,dummyAttack:"all"});
  for(const name of ["开拓，与你同行 · 弹射","超频粒子光束","轨道歼灭脉冲","拓星者 · 最后一击"])
    assert(result.logs.some(e=>e.label===name && e.amount>0),name);
}
console.log("PASS speed and advance timing, boot stacks, ATK / HP / elation substitutions, Cyrene opening exclusion and Himeko assists");
