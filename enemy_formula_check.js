// The artificial slot is only used to reach every instance/skill. It is never used by the editor.
const assert=require('node:assert/strict'),fs=require('node:fs');
const S=require('./model'),E=require('./encounters'),I=require('./investments'),d=require('./encounters.json');
const db={...require('./catalog.json'),encounters:d};
function near(a,b,label){
  assert(Number.isFinite(a)&&Math.abs(a-b)<=1e-7+Math.abs(b)*1e-10,label+' '+a+' / '+b);
}
const actor=130802,team=[{id:actor,side:'Front'}],cfg={[actor]:{...S.defaults(S.byId(db,actor)),panel:{hp:1e8}}};
const direct=new Set(Object.values(d.camps).flatMap(c=>c.ids));
const normal={enemyMode:'encounter',chapterNode:'3-7',division:20920,ultPolicy:'immediate',av:100};
const run=(affixes,edit={})=>S.run(db,team,{...cfg,investments:{...I.defaults(),affixes}},
  {...normal,encounter:{planes:{3:2},nodes:{'1800/3-7/2':{slots:[{id:100402301,star:2},{id:100204030,star:2}],...edit}}}});
const base=run([]),combined=run([1001,1005,4017]);
for(const [i,k,v] of [[0,1.6,2.2],[1,1.3,1.6]]){
  const before=base.enemyHistory[0].units[i],after=combined.enemyHistory[0].units[i];
  near(after.maxHP,before.maxHP*k,'HP 同区加算');
  near(after.hp,after.maxHP*.8,'4017 仅减当前生命');
  near(after.liveSpeed,before.liveSpeed*v,'Speed 同区加算');
}
const conflict=run([1006]);
for(let i=0;i<2;i++)near(conflict.enemyHistory[0].units[i].maxHP,base.enemyHistory[0].units[i].maxHP*(i?1:1.3),'1006 配置优先');
const fixed=run([1001,1005],{difficulty:113,slots:[{id:100402301,star:2,difficulty:94,firstHP:4e9}]});
near(fixed.enemyHistory[0].units[0].maxHP,4e9,'手动首管');
assert.equal(fixed.enemySources[1].difficulty,94);
assert.equal(fixed.difficultyReport.adjusted,113);
near(E.liveSpeed({rawSpeed:200,speedFactor:1.6,mods:new Map([['x',{props:{SpeedAddedRatio:.3,SpeedDelta:17}}]])},.1),377,'同区速度与固定速度');
const c=E.rows(db,normal);
near(E.stats(db,c,{id:800210901,star:1},94).speed/(d.groups[d.monsters[800210901].stars[0]]?.[3]||1)/d.difficulty[3][94][3]/d.groups[1815][3],237.6,'速度固定修正');
let frames=0,packets=0,ops=0;
function verify(r,id){
  for(const f of r.enemyHistory){
    frames++;
    assert(Number.isFinite(f.av));
    for(const e of f.units){
      const {trace,firstHP,hpFactor,speedFactor}=r.enemySources[e.slot],m=d.monsters[e.id],p=e.props;
      near(e.maxHP,(firstHP!=null?firstHP/m.phases[0]:Math.max(1,trace[2].value*(hpFactor+(p.HPAddedRatio||0))))*m.phases[e.phase-1],id+'上限');
      near(e.liveSpeed,Math.max(0,(trace[3].value+(p.BaseSpeed||0))*(speedFactor+(p.SpeedAddedRatio||0)-e.slow)+(p.SpeedDelta||0)),id+'速度');
      near(e.atk,trace[0].value*(1+(p.AttackAddedRatio||0)),id+'攻击');
      near(e.def,trace[1].value*(1+(p.DefenceAddedRatio||0)),id+'防御');
      for(const k of ['hp','shield','dist','ehr','effectRes','remainingHP'])assert(Number.isFinite(e[k]),id+' '+k);
      assert(e.hp>=0&&e.hp<=(e.maxHP+1e-4),id+' HP');
    }
    for(const row of f.ops){
      assert.equal(row.length,5);ops++;
      assert(!/NaN|undefined/.test(row[3]),id+JSON.stringify(row));
      if(typeof row[4]==='number')assert(Number.isFinite(row[4]));
    }
  }
  for(const x of r.logs){
    if(x.enemyAction&&x.enemyAction.end!=null)assert(r.enemyHistory[x.enemyFrame]);
    if(!x.formula?.factors)continue;
    near(x.formula.factors.reduce((a,t)=>a*t[1],1),x.formula.result??x.amount,id+' '+x.label);
    packets++;
  }
}
for(const r of [base,combined,fixed,conflict])verify(r,'组合');
const rows=[['实例','名称','身份','技能编号','技能','类型','运行结果','来伤段数','条件及回调缺口','配置入口','绑定文件']];
const audit={};
let active=0,passive=0,hit=0,instances=0,pending=0,missing=0,noStep=0,noEntry=0,tempSpeed=0;
for(const [key,m] of Object.entries(d.monsters)){
  const id=+key;instances++;
  const custom={...db,encounters:{...d,camps:{...d.camps,2:{...d.camps[2],ids:[id]}},monsters:{...d.monsters,[key]:{...m,delay:0}}}};
  const test=rotation=>S.run(custom,team,cfg,{...normal,av:15,encounter:{planes:{3:2},nodes:{'1800/3-7/2':{slots:[{id,star:3,rotation}]}}}});
  const opening=test([]);verify(opening,key);
  const entry=opening.logs.filter(x=>x.kind==='openingPending'&&x.actor.endsWith(' #1')).map(x=>x.label);
  const record=audit[id]={entry,skills:{}};
  for(const s of m.skills){
    const auto=/^(Passive|SkillP)/.test(s.key);
    let result,problems,damage=0;
    if(auto){
      passive++;result='入场执行与被动绑定检查，后续条件另验';problems=[...entry,...s.pending];
    }else{
      const zeroSpeed=E.stats(db,c,{id,star:3}).speed===0;
      if(zeroSpeed)tempSpeed++;
      if(!s.steps.some(step=>step[0]!=='pending')){
        noStep++;
        if(!s.entry.length)noEntry++;
      }
      // Zero-speed entities act only by scripted inserts. Grant speed in this isolated test, never in a battle.
      if(zeroSpeed)custom.encounters.monsters[key].base=m.base.map((v,i)=>i===3?100:v);
      const next=m.skills.find(v=>v.key==='Skill01'&&v.id!==s.id);
      active++;const r=test(next?[s.id,next.id]:[s.id]);verify(r,id+' '+s.key);
      const a=r.logs.find(x=>x.enemyAction?.slot===1&&x.enemyAction.skill===s.id)?.enemyAction;
      if(!a){missing++;result='未到出手节点，检查行动锁定、速度或召唤前置';problems=s.pending;}
      else{
        hit++;const packets=r.logs.slice(a.from,a.end);
        damage=packets.filter(x=>x.kind==='incoming').length;
        problems=[...packets.filter(x=>x.kind==='pending').map(x=>x.label),...s.pending];
        const hasStep=s.steps.some(step=>step[0]!=='pending');
        result=(zeroSpeed?'零速单位，仅测试临时赋速。':'')+'已指定技能。'+(hasStep?'已进入配置判定，独立试验不代表自然触发。':
          !s.entry.length?'配置未声明独立入口，不能据此计算。':'未解析出独立效果步骤，需核对联动、插入或外部回调。');
        if(!hasStep)problems.push(!s.entry.length?'未声明独立入口':'本入口无独立效果步骤');
      }
    }
    if(problems.length)pending++;
    record.skills[s.id]={result,damage,issues:[...new Set(problems)]};
    rows.push([id,m.name,direct.has(id)?'可编入':'召唤或词缀单位',s.id,s.name,s.key,result,damage,
      [...new Set(problems)].join(' / ')||'本次未触及未解条件，未覆盖分支不作推断',s.entry.join(' / ')||'被动或配置占位，未指定单独入口',m.source]);
  }
}
if(process.argv[2]){
  const quote=v=>'"'+String(v).replaceAll('"','""')+'"';
  fs.writeFileSync(process.argv[2],'\ufeff'+rows.map(row=>row.map(quote).join(',')).join('\r\n'));
}
assert.equal(missing,0);
if(process.argv[3]){
  const scenarios=[];
  const summary=require('./encounter_sweep')(S,db,E,scenarios);
  for(const scene of scenarios)audit[scene.id].scene=scene;
  fs.writeFileSync(process.argv[3],JSON.stringify({summary,audit,tests:{instances,active,passive,hit,missing,pending,noStep,noEntry,tempSpeed,frames,packets,ops}}));
}
console.log({instances,active,passive,hit,missing,pending,noStep,noEntry,tempSpeed,frames,packets,ops});
