/* Run with node blade_check.js. No local save or installed game required. */
'use strict';
const assert = require('node:assert/strict');
const S = require('./model'), db = require('./catalog.json'), r = S.byId(db,120502);
const run = (eid,options={},cfg={}) => S.run(db,[{id:r.id,side:'Front'}],
  {[r.id]:{...S.defaults(r),eid,...cfg}},
  {av:200,enemyMode:'dummy',dummyAttack:'none',ultPolicy:'immediate',techniques:'off',...options});
const near = (x,y) => assert.ok(Math.abs(x-y)<1e-7*Math.max(1,Math.abs(y)),x+' ≠ '+y);
const entries = (z,label) => z.logs.filter(x=>x.label===label);
const part = (row,name) => Object.fromEntries(row.formula.baseParts)[name];
const z = run(0), hp = z.line[0].units[r.id].hp;
const basic = entries(z,'无间剑树');
assert.equal(z.units[0].casts['地狱变续招'],2);
assert.equal(z.units[0].casts['自然'],4);
assert.equal(basic.length,8);
near(entries(z,'自然 · 地狱变')[0].av,basic[0].av);
near(z.line.find(x=>x.units[r.id].turns===1).units[r.id].currentHP,.6*hp);
near(part(basic[0],'生命与累计损血合计'),hp*1.17);
near(part(basic[0],'分段'),.5);
const e1=run(1), e2=run(2), e4=run(4), e6=run(6);
near(part(entries(e1,'无间剑树')[0],'生命与累计损血合计'),hp*(1.17+.4*1.5));
const crit = result => entries(result,'无间剑树')[0].formula.inputs.find(([key])=>key==='有效暴击率')[1];
near(crit(e2)-crit(e1),.15);
assert.ok(e4.line.at(-1).units[r.id].hp>e4.line[0].units[r.id].hp);
assert.ok(entries(e6,'倏忽恩赐 · 充能 4/4').length>=1);
const normal = entries(z,'倏忽恩赐'), free = entries(z,'此身未尽 · 倏忽恩赐');
for(const [rows,multiplier] of [[normal,1],[free,2.34]]){
  assert.equal(rows.length,3);
  assert.deepEqual(rows.map(x=>part(x,'分段')),[.33,.33,.34]);
  near(rows.reduce((sum,x)=>sum+x.formula.factors[0][1],0),hp*2.0475*multiplier);
}
const firstLossAfterUlt=z.logs.slice(z.logs.findIndex(x=>x.label==='大辟万死')+1)
  .find(x=>x.label.startsWith('倏忽恩赐 · 充能'));
assert.equal(firstLossAfterUlt.changes[0][2],0);
const emblem=run(0,{av:50},{gear:[355201102,0,0]});
const converted=emblem.logs.find(x=>x.label.includes('护盾转为耗血'));
near(converted.ops.at(-1)[4],emblem.line[0].units[r.id].def*2*.5);
near(emblem.line[0].units[r.id].shield,0);
const battle=run(0,{av:100,enemyMode:'encounter',techniques:'auto'});
assert.ok(battle.logs.some(x=>x.kind==='incoming'));
assert.ok(battle.logs.some(x=>x.label.startsWith('此身未尽 · 生命重置')));
assert.ok(entries(battle,'此身未尽 · 倏忽恩赐').length>0);
assert.ok(battle.logs.every(x=>!x.label.includes('致命伤害 · 行动值惩罚')));
for(const hit of battle.logs.filter(x=>x.kind==='incoming'&&x.id===r.id))
  assert.ok(hit.changes.find(c=>c[1]==='当前生命')[3]>=hp*.01-1e-6);
console.log('前台刃专项通过 · 地狱变续招、累计损血、星魂 1/2/4/6、两种三段追击、护盾转化、实敌锁血与复起');

const h=S.byId(db,140902);
const withHyacine=(eid=0,star=2,options={})=>S.run(db,[{id:r.id,side:'Front'},{id:h.id,side:'Back'}],
  {[r.id]:S.defaults(r),[h.id]:{...S.defaults(h),star,eid}},
  {av:100,enemyMode:'dummy',dummyAttack:'none',ultPolicy:'immediate',...options});
const petName='小伊卡 · 乌云乌云快走开！';
for(const star of [1,2,3]){
  const fight=withHyacine(0,star),owner=fight.units.find(u=>u.id===h.id);
  const hits=entries(fight,petName);
  assert.equal(hits.length,owner.casts['自然']+(owner.casts['终结技']||0));
  assert.ok(hits.every(x=>x.amount>0 && x.kind==='servant'));
  const first=hits[0],a=fight.line[0].units[h.id],rates=[0,.1,.14,.18],flat=[0,200,280,360];
  near(first.av,10000/a.speed);
  const tree=a.speed>=180?.20:a.speed>=135?.12:0;
  near(part(first,'风堇与小伊卡累计治疗'),(a.hp*rates[star]+flat[star])*(1.25+tree));
  near(part(first,'忆灵技倍率'),[0,.2,.25,.35][star]);
  const firstCycle=fight.logs.filter(x=>x.av===first.av);
  assert.equal(firstCycle.filter(x=>x.label.includes('小伊卡 · 损血治疗')).length,1);
  assert.equal(firstCycle.filter(x=>x.label.includes('小伊卡 · 群体治疗')).length,1);
  assert.equal(firstCycle.filter(x=>x.label.includes('治疗转为耗血')).length,3);
  const charge=firstCycle.filter(x=>x.label.includes('倏忽恩赐 · 充能'));
  assert.equal(new Set(charge.map(x=>x.label)).size,1);
}
const rank1=withHyacine(1),rank2=withHyacine(2),rank4=withHyacine(4),rank6=withHyacine(6);
assert.ok(rank1.line[0].units[r.id].hp>withHyacine().line[0].units[r.id].hp);
assert.ok(rank2.line.some(x=>x.units[r.id].speed>rank1.line[0].units[r.id].speed));
assert.ok(rank4.line[0].units[h.id].cd>rank2.line[0].units[h.id].cd);
const preserved=rank6.logs.find(x=>x.label.startsWith('小伊卡 · 保留累计治疗'));
near(preserved.ops[0][4],part(entries(rank6,petName)[0],'风堇与小伊卡累计治疗')*.88);
const field=withHyacine(0,2,{enemyMode:'encounter'});
assert.ok(field.logs.some(x=>x.label.includes('初霁的虹彩 · 剩余')));
assert.ok(field.logs.some(x=>x.label.includes('暖阳之虹 → 刃')));
assert.ok(field.logs.every(x=>!x.label.includes('致命伤害 · 行动值惩罚')));
assert.ok(field.logs.filter(x=>x.label===petName&&x.av===entries(field,petName)[0].av).length>=3);
console.log('风堇后台专项通过 · 三档星级、召唤和回能、双重治疗、刃转化去重、虹彩、星魂 1/2/4/6、敌群结算');
