"use strict";
const assert=require("node:assert/strict"),db=require("./catalog.json"),S=require("./model.js");
function battle(eid=0,opts={},extra=[]){
  const team=[110302,130602,140302,...extra].map(id=>({id,side:id===140302?"Back":"Front"}));
  // Synthetic panel keeps the group alive and exercises multiple turns in one wave.
  const cfg=Object.fromEntries(team.map(({id})=>[id,{...S.defaults(db.roles.find(r=>r.id===id)),panel:{def:90000,speed:500},star:id===140302?2:3,eid}]));
  return S.run(db,team,cfg,{av:175,enemyMode:"encounter",division:20920,chapterNode:"3-7",ultPolicy:"immediate",...opts});
}
const first=battle(),t=first.logs.filter(x=>x.id===140302);
const open=t.filter(x=>x.av===0);
const val=(x,k)=>x.formula?.inputs?.find(([label])=>label===k)?.[1];
assert.equal(S.backSkill(1403),null);
assert(!t.some(x=>x.label.startsWith("自然 · ")));
assert(open.some(x=>x.label==="开场 · 神启"));
assert.equal(open.filter(x=>x.label==="缇宝 · 终结技").length,3);
const field=open.filter(x=>x.label==="缇宝结界附加伤害");
assert.equal(field.length,3);
assert(field.every(x=>x.target.startsWith("杰帕德")&&x.kind==="additional"));
assert(t.some(x=>x.kind==="energy"&&x.label.includes("基础回能")));
assert.equal(val(field[0],"抗性穿透及减抗"),.30);
assert(first.logs.some(x=>val(x,"花火 · 幻相与谜诡易伤")>0));
assert(first.logs.some(x=>val(x,"花火 · 谜语易伤")>=.18));
assert.equal(first.line[0].sp,7);
const six=battle(6,{av:0}).logs;
assert.equal(six.filter(x=>x.label==="缇宝结界附加伤害"&&x.trigger==="缇宝").length,8);
assert(six.some(x=>x.label.includes("拾起砂糖的祭典")&&x.amount>0));
assert(six.some(x=>x.label.includes("星魂六 · 天赋追击")));
assert.equal(val(six.find(x=>x.label==="缇宝 · 终结技"),"减防及无视防御"),.18);
assert.equal(six.filter(x=>x.label==="火箭零件").length,12);
const duo=battle(0,{av:300},[130902,141502]);
assert(duo.logs.some(x=>x.label==="协奏 · 物理附加伤害"));
assert(!duo.logs.some(x=>x.id===141502&&x.av===0&&x.kind==="true"&&x.amount));
assert(duo.logs.some(x=>x.label.endsWith("· 群攻")&&x.actor==="昔涟"&&x.target?.includes("银鬃")));
console.log("PASS Sparkle stacks and SP, Tribbie opening/targets/energy/E1/E2/E4/E6, Robin concerto, Cyrene AoE");
for(const eid of [0,6]){
  const team=[110302,130602,122102].map(id=>({id,side:id===122102?"Back":"Front"}));
  const cfg=Object.fromEntries(team.map(({id})=>[id,{...S.defaults(db.roles.find(r=>r.id===id)),panel:{def:90000},star:3,eid}]));
  const battle=S.run(db,team,cfg,{av:90,enemyMode:"encounter",division:20920,chapterNode:"3-7",ultPolicy:"immediate"});
  const rows=battle.logs.filter(x=>x.actor==="云璃"),first=rows.findIndex(x=>x.label==="勘破·灭 · 锋还至 3 层");
  assert(first>0);
  const before=rows.slice(0,first),packets=rows.slice(first,rows.findIndex(x=>x.label==="终结技"));
  assert.equal(before.filter(x=>x.label==="锋还反击 · 主目标").length,1);
  assert(before.some(x=>x.label==="锋还反击 · 主目标"&&x.target.startsWith("银鬃炮手")));
  assert.equal(before.filter(x=>x.trigger==="极寒瀑流"&&x.kind==="energy").length,1);
  assert(before.some(x=>x.label.startsWith("敌方攻击 · 基础回能 "+(eid?18:15))));
  const main=packets.filter(x=>x.label==="勘破·灭 · 主目标");
  assert.deepEqual(main.map(x=>x.formula.baseParts[2][1]),[.12,.12,.12,.12,.12,.12,.12,.16]);
  assert.equal(main[0].formula.baseParts[1][1],10.8);
  assert.equal(packets.filter(x=>x.label==="勘破·灭 · 相邻").length,8);
  assert.equal(packets.filter(x=>x.label==="勘破·灭 · 弹射").length,eid?9:6);
  assert.equal(val(main[0],"减防及无视防御"),eid?.2:0);
  assert.equal(val(main[0],"抗性穿透及减抗"),eid?.2:0);
}
console.log("PASS Yunli backline counter target, one reaction per skill, 8+6/9 ultimate packets and E2/E6");
