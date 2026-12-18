// All drill-downs use the battle snapshot that produced the selected row.
const foeNum=v=>typeof v==='number'?v.toLocaleString('zh-CN',{maximumSignificantDigits:14,useGrouping:false}):String(v);
const foeMul=a=>a.map(foeNum).join(' × ');
function baseButton(id,star,diff,key,val){
  return '<button class="math-link" data-base-math="'+id+'" data-star="'+star+'" data-diff="'+diff+'" data-key="'+key+'">'+number(val,3)+'</button>';
}
function canInspect(x){
  return x.formula||x.advance||x.speedChange||x.changes||x.penaltyDetail||x.enemyAction||x.ops||x.aiDetail||
    ['pending','openingPending','enemy','enemyInsert','summon','shield','revive','phase'].includes(x.kind);
}
function callbackSources(id,key){
  const rows=DB.enemyAudit?.sources[id]?.[key];
  if(!rows?.length)return '';
  return '<details class="math-flow"><summary>配置回调与参数来源 · '+rows.length+' 条</summary>'+
    '<p>以下列出条件、候选任务与参数索引。互斥分支可能同时列出，不代表本场全部执行。同名配置有多个候选时保留各来源。</p>'+
    rows.map(([name,event,file,body])=>'<div class="math-op"><b>'+esc(event)+'</b>　'+esc(name)+'<p>'+esc(body)+'</p><small>'+esc(file)+'</small></div>').join('')+'</details>';
}
function enemyTestReport(id){
  const t=DB.enemyAudit?.audit[id];if(!t)return '';
  const scene=t.scene;
  return '<details><summary>本实例的自动测试与未核条件</summary><p>配置绑定 '+Object.keys(t.skills).length+' 项。主动技能单测使用独立场景和指定顺序。被动只核对配置入口及入场行为。</p>'+
    (scene?'<p>另以三星、前台试用黄泉在 3-7 观察 300 AV。实际出手　'+esc(scene.actions.join('、')||'本场未轮到行动')+'</p><p>涉及推定　'+esc(scene.inferred.join('、')||'未记录')+'</p>':'<p>召唤或词缀单位，独立检查不代表召唤条件成立。</p>')+
    '<p>需继续核实　'+esc((scene?.pending||t.entry).join(' / ')||'本场未触及未解条件，未触发的分支另验')+'</p>'+callbackSources(id,'opening')+'</details>';
}
function skillProof(m,s){
  const para=s.params?.length?'配置参数 '+s.params.join(' / '):'无独立参数，读取动作或状态配置';
  const id=Object.keys(DB.encounters.monsters).find(id=>DB.encounters.monsters[id]===m);
  const audit=DB.enemyAudit?.audit[id]?.skills[s.id];
  return '<p>'+esc(s.desc||s.name||s.key)+'</p><p>'+esc(para)+' · 受击回能基数 '+foeNum(s.energy)+' · 行动间隔系数 '+foeNum(s.delay)+'</p>'+
    s.packets.map(([target,ratio,sp,el],i)=>'<p>第 '+(i+1)+' 段 · '+esc(target)+' · '+esc(names[el]||el||'默认属性')+'　攻击 × '+foeNum(ratio)+'，受击回能 '+s.energy+' × '+sp+'</p>').join('')+
    (s.effects?.length?'<details><summary>技能配置中的效果与目标 · '+s.effects.length+' 项</summary>'+s.effects.map(([op,k,v])=>'<p>'+esc(op+'　'+k+'　'+(v?.name||'')+'　'+JSON.stringify(v??{}))+'</p>').join('')+'</details>':'')+
    '<p class="footnote">'+esc(m.source+' · '+(s.entry?.join(' / ')||s.key))+'</p>'+
    (audit?'<details><summary>该技能的独立核验记录</summary><p>'+esc(audit.result)+'。独立试验中记录来伤 '+audit.damage+' 段。</p><p>'+esc(audit.issues.join(' / ')||'当前路径无待核标记，未触发条件另验')+'</p></details>':'')+
    callbackSources(id,s.id)+(s.pending.length?'<p class="notice">配置中仍有待核分支　'+esc(s.pending.join('、'))+'</p>':'');
}
function packetProof(x){
  const build=results.findIndex(r=>r.logs?.includes(x)),r=results[build],hist=r?.enemyHistory||[],idx=r?.logs.indexOf(x);
  const fi=x.enemyFrame??hist.findIndex(f=>f.log>idx);
  const f=hist[fi],action=x.enemyAction;
  const focus=f?.units.find(e=>e.slot===(action?.slot||x.slot)||e.name===x.actor||e.name===x.trigger)||f?.units[0];
  const jump=(e,key,title)=>'<button type="button" class="math-link" data-math="'+e.slot+'" data-math-build="'+build+'" data-frame="'+fi+'" data-key="'+key+'">'+esc(title)+'</button>';
  let html=focus?'<p>'+jump(focus,'current','查看结算节点的敌方属性 ›')+'　'+esc(f.title)+' · '+number(f.av,4)+' AV</p>':'';
  if(action){
    const m=DB.encounters.monsters[action.id],s=m.skills.find(v=>v.id===action.skill);
    html+='<h3>敌方行动 #'+action.skill+'</h3><p>第 '+action.phase+' 阶段 · 自然回合 '+action.turn+' · '+esc(action.mode)+' · 主目标 '+esc(action.main||'由技能指定')+'</p>';
    if(s)html+=skillProof(m,s);
  }
  if(x.aiDetail)html+='<h3>行动选择</h3>'+x.aiDetail.map(v=>'<p>'+esc(v)+'</p>').join('');
  if(x.kind==='pending'||x.kind==='openingPending'){
    html+='<p class="notice">此行仅记录待核分支，未给缺失的执行条件或伤害指定数值。其余可解析分支独立结算。</p>';
    if(focus){
      const m=DB.encounters.monsters[focus.id];
      const s=m.skills.find(v=>v.name===x.trigger);
      if(x.kind==='openingPending')html+=callbackSources(focus.id,'opening');
      else if(s)html+=skillProof(m,s);
    }
  }
  const first=action?.from??x.auditStart,end=action?.end??idx;
  const operations=x.ops||(x.enemyFrame!=null?f?.ops:null)||[];
  if(x.changes){
    const keyMap={'生命':'current','本阶段生命':'current','阶段':'all','生命上限':'hp','有效速度':'speed','韧性':'tough','行动距离':'dist','攻击':'atk','防御':'def','增伤':'AllDamageTypeAddedRatio','易伤':'AllDamageTypeTakenRatio','减伤层数':'reduce'};
    html+='<h3>受影响单位</h3>'+(x.changes.length?x.changes.map(([u,k,a,b])=>{
      const unit=f?.units.find(y=>y.name===u),calc=operations.filter(v=>v[0]===u&&v[1]===k);
      const delta=typeof a==='number'&&typeof b==='number'?'<p>本次净变化　'+foeNum(b)+' − '+foeNum(a)+' = '+foeNum(b-a)+'</p>':'';
      return '<details class="math-change"><summary>'+esc(u+' · '+(mNames[k]||k)+'　'+foeNum(a)+' → '+foeNum(b))+'</summary>'+foeOps(calc)+delta+
        (unit?jump(unit,keyMap[k]||'current','展开该单位结算后面板 ›'):'')+'</details>';
    }).join(''):'<p>本次行动没有已结算的数值变化。</p>');
  }
  if(operations.length)html+='<details class="math-flow" '+(operations.length<=6?'open':'')+'><summary>逐项代入 · '+operations.length+' 项</summary>'+foeOps(operations)+'</details>';
  if(first!=null){
    const children=r.logs.slice(first,end).map((row,i)=>[row,first+i]).filter(([row])=>canInspect(row));
    if(children.length)html+='<details open class="math-flow"><summary>本次行动内的结算 · '+children.length+' 条</summary>'+children.map(([v,i])=>'<p><button data-sub-log="'+i+'" data-owner-build="'+build+'" class="math-link">'+esc('#'+(i+1)+' '+v.actor+' · '+v.label)+' ›</button></p>').join('')+'</details>';
  }
  return html;
}
$('packetBody').addEventListener('click',ev=>{
  const a=ev.target.closest('[data-sub-log]')?.dataset;
  if(a)packetDetail(results[+a.ownerBuild].logs[+a.subLog]);
});
const foeOps=rows=>(rows||[]).map(([u,k,rule,expression,result])=>
  '<div class="math-op"><small>'+esc(u+' · '+k+'　'+rule)+'</small><div>'+esc(expression)+' = <b>'+esc(foeNum(result))+'</b></div></div>').join('');
let mathResult=null,mathKey='hp';
function mathButton(slot,key,label){
  return '<button type="button" class="math-link" data-math="'+slot+'" data-key="'+key+'">'+esc(String(label))+'</button>';
}
function showMath(r,index,slot,key){
  if(!r?.enemyHistory?.length)return;
  mathResult=r;mathKey=key||'hp';
  $('mathTools').hidden=!!r.reference;
  const time=$('mathTime');
  time.innerHTML=r.enemyHistory.map((f,i)=>'<option value="'+i+'">'+esc('#'+(i+1)+' · '+number(f.av,4)+' AV　'+f.title)+'</option>').join('');
  time.value=String(Math.max(0,Math.min(index||0,r.enemyHistory.length-1)));
  renderMath(slot);
  if(!$('enemyMath').open)$('enemyMath').showModal();
  $('enemyMath').scrollTop=0;
}
function showBaseMath(id,star,key,diff){
  const f=Encounters.rows(DB,state.options),trace=[],m=DB.encounters.monsters[id],p=Encounters.stats(DB,f,{id,star},diff,trace);
  const c={id,star,level:p.level,difficulty:diff,chapter:f.chapter,key:f.key,stageGroup:f.stageGroup,base:f.base,branch:f.branch,
    division:state.options.division,report:results[active]?.difficultyReport,trace,additions:[],hpFactor:1,speedFactor:1,entryHP:p.hp*m.phases[0],entryLoss:0};
  const e={...p,id,slot:1,name:m.name,phase:1,baseHP:p.hp,maxHP:c.entryHP,hp:c.entryHP,remainingHP:p.hp*m.phases.reduce((a,v)=>a+v,0),
    liveSpeed:p.speed,slow:0,weak:m.weak,protected:[],props:{},sources:[],mitigation:[],dist:10000*m.delay,shield:p.tough};
  showMath({reference:true,enemySources:{1:c},enemyHistory:[{av:0,units:[e],ops:[]}]},0,1,key);
}
function renderMath(slot){
  const r=mathResult,frame=r.enemyHistory[+$('mathTime').value],select=$('mathUnit');
  const e=frame.units.find(x=>x.slot===+slot)||frame.units[0];
  select.innerHTML=frame.units.map(x=>'<option value="'+x.slot+'">'+esc(x.name)+'</option>').join('');
  select.value=e.slot;
  const c=r.enemySources[e.slot],d=DB.encounters,m=d.monsters[c.id],di=c.difficulty,table=d.difficulty[c.chapter],diff=table[di],hard=d.hard[m.hard+'/'+c.level],rep=c.report;
  const n=foeNum,txt=s=>'<p>'+esc(s)+'</p>',eq=(expr,v)=>'<div class="equation">'+esc(expr)+' = <b>'+esc(n(v))+'</b></div>';
  const format=(v,pct)=>pct?n(v*100)+'%':n(v);
  const prop=k=>e.props[k]||0;
  const source=(...keys)=>e.sources.filter(([k])=>keys.includes(k)).map(([k,label,rate,layers,v])=>txt(label+' · '+k+'　'+n(rate)+' × '+layers+' = '+n(v))).join('');
  const chips=[],panes={};
  function item(key,title,val,body,pct=false){
    const label=format(val,pct);
    const preview=pct?number(val*100,3)+'%':Math.abs(val)>=1e5?compact(val):number(val,4);
    chips.push('<button class="math-stat" title="'+esc(label)+'" data-property="'+key+'" aria-pressed="'+(key===mathKey)+'"><small>'+esc(title)+'</small><b>'+esc(preview)+'</b></button>');
    panes[key]='<h3>'+esc(title)+'　'+esc(label)+'</h3>'+body;
  }
  const prefix='第 '+c.chapter+' 位面 · 难度 '+di;
  const origin=c.stageGroup?'推定关卡组 #'+c.stageGroup:'未套用关卡组';
  const manual=c.summoner?'召唤物继承施放者 #'+c.summoner+' 的实际难度':c.slotDifficulty!=null?'单只手填，覆盖本关难度':rep?.manual?'关卡手填，覆盖自动难度':'';
  const levels=[...new Set([c.base,di-1,di,di+1].filter(x=>table[x]))].sort((a,b)=>a-b);
  const difficultyBody=txt('段位 #'+c.division+' 基础 '+c.base+'，遭遇分支 +'+c.branch+'。策略品质、光环、策略效果先加到难度，再按位面查表。')+
    (manual?txt(manual+' → '+di):rep?eq('clamp(min(300, '+c.base+' + '+c.branch+') + '+rep.quality+' + '+rep.lights+' + '+rep.direct+', 0, 300)',di):txt('图鉴取本关难度 '+di))+
    (rep?.parts||[]).map(([k,v])=>txt(k+'　'+(v>=0?'+':'')+v+(manual?'（本项被覆盖）':''))).join('')+
    (rep?.disabled?.length?txt('禁用词缀　'+rep.disabled.join('、')):'')+
    '<table><tr><th>难度</th><th>生命倍率</th><th>攻击倍率</th><th>速度倍率</th><th>关卡减伤</th></tr>'+
    levels.map(v=>'<tr class="'+(v===di?'math-selected':'')+'"><td>'+v+'</td>'+[2,0,3].map(i=>'<td>'+n(table[v][i])+'</td>').join('')+'<td>'+format(table[v][5],true)+'</td></tr>').join('')+'</table>';
  const chain=i=>{
    const t=c.trace[i],gid=m.stars[c.star-1];
    return txt('模板 #'+m.template+' × 实例修正 + 固定修正，再乘等级表 #'+m.hard+' / Lv.'+c.level)+
      eq('max(0, '+n(t.base)+' × '+n(t.instance)+' + '+n(t.flat)+') × '+n(t.level),t.local)+
      txt('等级面板 × 星级组 '+(d.groups[gid]?'#'+gid:'（无独立组）')+' × '+prefix+' × '+origin)+
      eq(foeMul([t.local,t.star,t.difficulty,t.wave]),t.value)+
      (t.flat?txt('固定修正先于等级倍率，按实例间的速度比例推断。'):'');
  };
  const extras=key=>c.additions.map(a=>{
    const label=DB.scenario.investments.affixes[a.id]?.name||'狂化候选';
    return txt(label+' #'+a.id+'　'+format(a[key],true)+' × '+a.count+' = '+format(a[key]*a.count,true));
  }).join('');
  const hp=c.trace[2].value,ph=m.phases[e.phase-1],hmod=prop('HPAddedRatio');
  const ratios=txt('生命加成同区相加，之后乘阶段倍率。')+extras('h')+source('HPAddedRatio')+
    (c.firstHP!=null?txt('首管手填覆盖自动上限与生命词缀，按首管倍率反推。')+eq(c.firstHP+' ÷ '+m.phases[0],e.baseHP):
      eq('max(1, '+n(hp)+' × (1'+c.additions.map(a=>' + '+n(a.h*a.count)).join('')+' + '+n(hmod)+'))',e.baseHP));
  const hpBody=chain(2)+ratios+txt('基础上限 × 第 '+e.phase+' 管倍率')+eq(foeMul([e.baseHP,ph]),e.maxHP)+
    txt('开场只扣当前生命。减伤不改变生命上限。')+eq(n(c.entryHP/(1-c.entryLoss))+' × (1 − '+n(c.entryLoss)+')',c.entryHP)+
    '<details><summary>难度来源和相邻档位</summary>'+difficultyBody+'</details>';
  item('hp','本管生命上限',e.maxHP,hpBody);
  const history=mathKey==='current'||mathKey==='teamShield'?r.enemyHistory.slice(0,+$('mathTime').value+1).flatMap(f=>f.ops.filter(x=>mathKey==='current'?x[0]===e.name&&x[1]==='生命':x[0]==='敌方全队'&&x[1]==='共有护盾').map(x=>[number(f.av,4)+' AV',...x.slice(1)])):[];
  const ledger=history.length?'<details open><summary>截至此刻的变化 · '+history.length+' 笔，最近在前</summary>'+foeOps(history.reverse())+'</details>':'';
  item('current','当前生命',e.hp,txt('入场当前生命 '+n(c.entryHP)+'。切换阶段时重新取本管上限，自损、回复与吸盾分开处理。')+ledger+hpBody);
  item('all','各管上限合计',e.baseHP*m.phases.reduce((a,v)=>a+v,0),ratios+eq(n(e.baseHP)+' × ('+m.phases.join(' + ')+')',e.baseHP*m.phases.reduce((a,v)=>a+v,0))+txt('剩余本体生命 = 本管当前生命 + 后续各管上限')+eq(n(e.hp)+' + '+n(e.baseHP)+' × ('+(m.phases.slice(e.phase).join(' + ')||0)+')',e.remainingHP));
  item('difficulty','难度',di,difficultyBody);
  if(!r.reference){
    item('turns','回合内行动次数',e.turns,txt('自然回合开始计一次回合。同一回合中追加的行动可增加行动次数。')+
      eq('截至本节点累计自然回合',e.foeTurns)+eq('累计回合内行动次数',e.turns));
    item('teamShield','敌方共有护盾',e.teamShield,txt('开盾取施放者本管上限 × 每名存活单位的系数 × 存活人数。先扣盾，再处理余量。入场默认 0。')+ledger);
    item('damageTaken','累计有效承伤',e.damageTaken,txt('各次实际扣血与吸盾之和。排除已截断的溢出、免死挡下的伤害和敌方自损。')+
      (mathKey==='damageTaken'?(()=>{let hp=0,shield=0;for(let j=0;j<frame.log;j++){const x=r.logs[j];if(x.slot===e.slot&&x.effective!=null){hp+=x.hpLoss;shield+=x.absorbed;}}return eq(n(hp)+' + '+n(shield),e.damageTaken);})():''));
  }
  for(const [i,key,label,modifier] of [[0,'atk','攻击','AttackAddedRatio'],[1,'def','防御','DefenceAddedRatio']])
    item(key,label,e[key],chain(i)+source(modifier)+eq(n(c.trace[i].value)+' × (1 + '+n(prop(modifier))+')',e[key]));
  const speedBody=chain(3)+txt('（基础速度 + 基础修正）×（1 + 词缀速度 + 状态速度 − 减速）+ 固定速度。')+extras('v')+
    source('BaseSpeed','SpeedAddedRatio','SpeedDelta')+
    eq('max(0, ('+n(c.trace[3].value)+' + '+n(prop('BaseSpeed'))+') × ('+n(c.speedFactor)+' + '+n(prop('SpeedAddedRatio'))+' − '+n(e.slow)+') + '+n(prop('SpeedDelta'))+')',e.liveSpeed);
  item('speed','当前速度',e.liveSpeed,speedBody);
  item('dist','行动距离',e.dist,txt('初始距离 = 10000 × 入场系数，召唤或拉条可改写。')+eq('10000 × '+m.delay,10000*m.delay)+
    (e.locked||!e.liveSpeed||!e.hp?txt('当前处于锁定、停滞或退场状态，不预测下次出手。'):txt('不再变速或拉条时的剩余 AV')+eq(n(e.dist)+' ÷ '+n(e.liveSpeed),e.dist/e.liveSpeed))+speedBody);
  item('tough','韧性上限',c.trace[4].value/3,chain(4)+txt('配置点数折算为白韧。当前剩余 '+n(e.shield)+(e.broken?'，已击破。':'。')+'韧性条数 '+(e.stancesLeft??m.stanceCount??1)+' / '+(m.stanceCount||1))+eq(n(c.trace[4].value)+' ÷ 3',c.trace[4].value/3));
  const kept=e.mitigation.reduce((a,x)=>a*x[1],1-diff[5]);
  const mitigationBody=txt(prefix+'，读取 GridFightEnemyDifficultyLv.AllDamageReduce。普通伤害在结算时乘剩余比例。')+
    eq('1 − '+n(diff[5]),1-diff[5])+source('AllDamageReduce')+
    txt('同一状态按配置层数计入。不同状态的保留比例相乘，击破后跳过韧性减伤。当前模型对状态保留比例设 1% 下限，再乘关卡保留比例。此下限及分区仍需实战核验。')+
    (e.broken?txt('当前已击破，韧性状态不参与乘算。'):'')+
    e.mitigation.map(([k,v])=>txt(k+'　× '+n(v))).join('')+eq(foeMul([1-diff[5],...e.mitigation.map(x=>x[1])]),kept);
  item('reduce','关卡减伤',diff[5],mitigationBody,true);
  if(!r.reference)item('damageFactor','减伤后保留比例',kept,mitigationBody+txt('仅计以上减伤区，防御、抗性与易伤另计。')+eq('每 100 点适用伤害 × '+n(kept),100*kept),true);
  item('res','效果抵抗',e.effectRes,txt('模板抵抗 + 等级抵抗，另计状态修正。')+source('StatusResistanceBase')+eq('clamp(min(1, '+m.effectRes+' + '+hard[5]+') + '+prop('StatusResistanceBase')+', 0, 1)',e.effectRes)+txt('特定控制抗性独立判定，成功模式与随机命中模式有区别。'),true);
  item('ehr','效果命中',e.ehr,txt('模板效果命中 + 等级修正 + 状态修正。')+source('StatusProbabilityBase')+eq([m.ehr||0,hard[6]||0,prop('StatusProbabilityBase')].join(' + '),e.ehr),true);
  for(const [key,title,v] of [['CriticalChanceBase','暴击率',m.crit||0],['CriticalDamageBase','暴击伤害',m.critDamage||0],['AllDamageTypeAddedRatio','状态增伤',0],['AllDamageTypeTakenRatio','状态易伤',0]]){
    item(key,title,v+prop(key),txt('模板值加状态项。仅具备对应判定的技能使用本属性，条件词条在单段伤害中另计。')+source(key)+eq(v+' + '+prop(key),v+prop(key)),true);
  }
  for(const k of ['Physical','Fire','Ice','Thunder','Wind','Quantum','Imaginary']){
    const delta=k+'ResistanceDelta',base=m.res[k]||0,res=base+prop(delta);
    item(k,(names[k]||k)+'抗性',res,txt('模板抗性 + 状态修正。初始弱点 '+(m.weak.includes(k)?'是':'否')+'，当前弱点 '+(e.weak.includes(k)?'是':'否')+'，弱点保护 '+(e.protected.includes(k)||e.protected.includes('AllType')?'是':'否')+'。')+
      source(delta)+eq(n(base)+' + '+n(prop(delta)),res)+txt('抗性区 = 1 − clamp(抗性 − 穿透及减抗, −1, 0.9)。以穿透为 0 为例')+eq('1 − clamp('+n(res)+' − 0, −1, 0.9)',1-Math.max(-1,Math.min(.9,res))),true);
  }
  for(const [k,v] of Object.entries(m.immunities))item(k,k+' 抗性',v,txt('MonsterTemplateConfig / MonsterConfig 控制抗性。适用的异常命中概率另乘')+eq('1 − '+v,1-v),true);
  for(const [k,v] of Object.entries(e.props))if(!panes[k]&&k!=='AllDamageReduce'){
    const labels={HPAddedRatio:'状态生命加成',AttackAddedRatio:'状态攻击加成',DefenceAddedRatio:'状态防御加成',SpeedAddedRatio:'状态速度加成',SpeedDelta:'固定速度修正',BaseSpeed:'基础速度修正',StatusResistanceBase:'抵抗修正',StatusProbabilityBase:'命中修正',ControlResistanceBase:'控制抵抗',...Object.fromEntries(Object.entries(names).map(([key,name])=>[key+'ResistanceDelta',name+'抗性修正']))};
    item(k,labels[k]||k,v,txt(k+' · 各状态实际值合计')+source(k)+eq(e.sources.filter(x=>x[0]===k).map(x=>n(x[4])).join(' + ')||'0',v));
  }
  if(!panes[mathKey]){mathKey='hp';return renderMath(e.slot);}
  const ops=frame.ops.filter(x=>x[0]===e.name||x[0]==='敌方全队');
  $('mathTitle').textContent=e.name+'　'+c.star+' 星 · Lv.'+c.level;
  $('mathBody').innerHTML='<p class="math-sub">'+esc(c.key+'　'+prefix+'　'+origin+(r.reference?'　图鉴基础值，未计战斗状态':'　'+number(frame.av,4)+' AV · 第 '+e.phase+' 管'))+'</p>'+
    '<div class="math-split"><div class="math-grid">'+chips.join('')+'</div><section id="mathProof">'+panes[mathKey]+'</section></div>'+
    (ops.length?'<details open><summary>本节点的结算顺序 · '+ops.length+' 项</summary>'+foeOps(ops)+'</details>':'')+
    (r.reference?'':'<details><summary>当前状态与技能变量</summary>'+txt(e.mods||'无附加状态')+txt(Object.entries(e.vars).map(([k,v])=>k+' = '+v).join('　')||'无额外变量')+
    (e.assist?txt('场地行动距离 '+n(e.assist.dist)+'，复制速度 '+n(e.assist.speed)):'' )+'</details>')+
    txt('配置可核对各组倍率。关卡组归属按本路线战斗序号推定，未得到服务器波次确认。');
}
$('mathBody').onclick=ev=>{
  const key=ev.target.closest('[data-property]')?.dataset.property;
  if(key){const old=$('mathBody').querySelector('.math-grid').scrollTop;mathKey=key;renderMath($('mathUnit').value);$('mathBody').querySelector('.math-grid').scrollTop=old;$('mathProof').scrollIntoView({block:'nearest'});}
};
$('mathUnit').onchange=$('mathTime').onchange=()=>renderMath($('mathUnit').value);
$('closeMath').onclick=()=>$('enemyMath').close();
document.addEventListener('click',ev=>{
  const btn=ev.target.closest('[data-math],[data-base-math]');
  if(!btn)return;
  const a=btn.dataset;
  if(a.baseMath)return showBaseMath(+a.baseMath,+a.star,a.key,+a.diff);
  showMath(results[+(a.mathBuild??active)],+a.frame||0,+a.math,a.key);
});
