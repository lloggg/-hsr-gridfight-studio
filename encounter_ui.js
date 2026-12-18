const equipmentMemo=new Map();
function rollSignature(resolved){return JSON.stringify(resolved.prompts.map(p=>[p.label,p.options.map(o=>o.id)]));}
function branchInfo(b){
  const cfg={...b.cfg};delete cfg.equipmentPath;
  const key=JSON.stringify([state.team,cfg]);
  if(!equipmentMemo.has(key)){
    const cases=Investments.equipmentCases(DB,state.team,cfg);
    if(equipmentMemo.size>80)equipmentMemo.clear();
    equipmentMemo.set(key,cases);
  }
  return {key,cases:equipmentMemo.get(key)};
}
function syncBranches(){
  if(!state.team.length)return;
  const chosen=state.builds[active],base=state.builds[baseline];
  // A user may edit any member of a linked comparison. Carry its base settings to the family.
  if(chosen?.rollParent){
    const parent=state.builds.find(b=>b.rollId===chosen.rollParent);
    if(parent){const copy=clone(chosen.cfg);delete copy.equipmentPath;parent.cfg={...copy,equipmentPath:parent.cfg.equipmentPath};}
  }
  const roots=state.builds.filter(b=>!b.rollParent),next=[];
  for(const b of roots){
    const info=branchInfo(b),cases=info.cases;
    b.rollId??=crypto.randomUUID();b.rollName??=b.name;
    next.push(b);
    if(cases.length>5){
      b.name=b.rollName;
      const resolved=Investments.resolveEquipment(DB,state.team,b.cfg,b.cfg.equipmentPath||[]);
      const path=resolved.prompts.map(p=>p.selected);
      // Re-open only when a real choice or its candidate pool has changed.
      const signature=rollSignature(resolved);
      if(b.rollSignature!==signature)b.rollConfirmed=false;
      b.rollSignature=signature;b.cfg.equipmentPath=path;b.rollCount=6;
    }else{
      b.rollCount=cases.length;b.rollConfirmed=true;delete b.rollSignature;
      for(const [i,c] of cases.entries()){
        const name=b.rollName+(cases.length>1?' · '+(i+1)+'/'+cases.length:'');
        if(!i){b.name=name;b.cfg.equipmentPath=c.path;b.rollResult=c.labels.join('、');continue;}
        next.push({name,rollParent:b.rollId,rollIndex:i,rollCount:cases.length,rollResult:c.labels.join('、'),cfg:{...clone(b.cfg),equipmentPath:c.path}});
      }
    }
  }
  state.builds=next;
  function locate(build){
    if(!build)return 0;
    if(build.rollParent){
      const child=next.findIndex(b=>b.rollParent===build.rollParent && b.rollIndex===build.rollIndex);
      if(child>=0)return child;
      return Math.max(0,next.findIndex(b=>b.rollId===build.rollParent));
    }
    return Math.max(0,next.indexOf(build));
  }
  active=locate(chosen);baseline=locate(base);
}
let rollDraft=[],shownRoll='';
function rollForm(){
  const b=state.builds[active],r=Investments.resolveEquipment(DB,state.team,b.cfg,rollDraft);
  rollDraft=r.prompts.map(p=>p.selected);
  $('rollFields').innerHTML=r.prompts.map((p,i)=>sel('roll-'+i,p.label,p.options.map(v=>[v.id,v.name]),p.selected)).join('');
}
function openRoll(){
  const b=state.builds[active];rollDraft=[...(b.cfg.equipmentPath||[])];rollForm();
  if(!$('rollDialog').open)$('rollDialog').showModal();
}
$('rollFields').onchange=e=>{const i=+e.target.id.slice(5);rollDraft=rollDraft.slice(0,i);const current=Investments.resolveEquipment(DB,state.team,state.builds[active].cfg,rollDraft);
  rollDraft.push(current.prompts[i].options.find(v=>String(v.id)===e.target.value).id);rollForm();};
$('applyRoll').onclick=()=>{const b=state.builds[active];b.cfg.equipmentPath=[...rollDraft];b.rollSignature=rollSignature(Investments.resolveEquipment(DB,state.team,b.cfg,rollDraft));b.rollConfirmed=true;$('rollDialog').close();globalChange();};
$('laterRoll').onclick=()=>$('rollDialog').close();
function renderRoll(){
  const b=state.builds[active],large=b.rollCount>5;
  $('rollTools').hidden=!(large||b.rollResult);
  $('rollTools').innerHTML=large?'<b>准备阶段随机结果超过 5 种</b> <button id="editRoll">选择或修改随机结果</button><p>'+esc(b.rollConfirmed?Investments.resolveEquipment(DB,state.team,b.cfg,b.cfg.equipmentPath).prompts.map(p=>p.label+' '+p.options.find(v=>v.id===p.selected).name).join('；'):'等待选择，本方案的曲线尚未计算。')+'</p>':
    '<b>已生成 '+(b.rollCount||1)+' 个随机结果方案</b><p>'+esc(b.rollResult||'')+'</p>';
  if(large){
    if(state.team.some(v=>b.cfg[v.id].gear.some(id=>[35030404,35040404].includes(id)))){
      $('rollTools').insertAdjacentHTML('beforeend','<label><input type="checkbox" id="diceRepeat" '+(b.cfg.diceRepeat?'checked':'')+'> 骰子允许重复非唯一装备（抽样规则对照）</label>');
      $('diceRepeat').onchange=e=>{b.cfg.diceRepeat=e.target.checked;globalChange();};
    }
    $('editRoll').onclick=openRoll;
    const token=b.rollId+b.rollSignature;
    if(!b.rollConfirmed && shownRoll!==token){shownRoll=token;openRoll();}
  }
}
// Construct counterfactuals on copies. Do not convert missing inputs into saved game choices.
function bossContext(){
  const r=results[active],o=state.options,end=r?.line?.at(-1);
  if(!end?.enemies?.length||o.enemyMode!=='encounter')return;
  const field=Encounters.rows(DB,o);
  if(field.node[0]!=='Boss')return;
  const i=field.slots.findIndex(s=>DB.encounters.monsters[s.id].tier>=4);
  if(i<0)return;
  const cfg=state.builds[active].cfg,p=cfg.investments||Investments.defaults();
  const boss=end.enemies.find(e=>e.slot===i+1),slot=field.slots[i],m=DB.encounters.monsters[slot.id];
  const portal=Investments.portalOf(p);
  const expected=field.strategyCount+Number((portal===122 && field.key>='2-6')||(portal===147 && field.key>='3-5'));
  const entered=p.strategies.filter(Boolean).length,grades=p.strategies.filter((v,j)=>!v&&p.strategyQuality?.[j]).length;
  const missing=Math.max(0,expected-entered-grades);
  const affixes=(p.affixes||[]).filter(Boolean).length;
  return {r,end,o,field,i,slot,m,boss,cfg,p,expected,entered,grades,missing,affixes,portal};
}
function bossCheck(){
  const c=bossContext();
  $('bossCheck').hidden=!c;
  $('bossScenarios').hidden=true;
  $('bossScenarios').replaceChildren();
  $('compareBoss').textContent='试算首领差异';
  if(!c)return;
  const {r,end,field,boss,m,slot,expected,entered,grades,missing,affixes,portal}=c;
  const hp=boss.baseHP*m.phases.reduce((a,b)=>a+b,0);
  $('bossName').textContent=slot.star+' 星 '+m.name+' · 本体 '+m.phases.length+' 管共 '+compact(hp)+(slot.firstHP!=null?'（首管手填）':'（估算）');
  const gaps=[];
  if(!portal)gaps.push('环境未选');
  if(missing)gaps.push('策略少填 '+missing+' 项');
  if(affixes<field.affixCount)gaps.push('词缀少填 '+(field.affixCount-affixes)+' 项');
  $('bossInputs').className=gaps.length?'incomplete':'';
  $('bossInputs').textContent=(gaps.length?gaps.join(' · ')+'，空项未计入。':'策略 '+entered+' 项 · 词缀 '+affixes+' 项。')+
    (grades?'另有 '+grades+' 项仅计品质。':'')+(field.fury?'启用狂化候选。':'');
  const others=Math.max(0,r.total-boss.damageTaken);
  $('bossLedger').textContent='当前方案终点 · 本体有效承伤 '+compact(boss.damageTaken)+' · 其他敌人 '+compact(others)+
    ' · 本体剩余 '+compact(boss.remainingHP)+'（含后续阶段）'+(end.effectiveAV<end.t?' · 实际走条 '+number(end.effectiveAV,2)+' AV':'');
}
$('editStageInputs').onclick=()=>{
  const c=bossContext();if(!c)return;
  $('investmentSettings').open=true;
  $('affixSettings').open=c.affixes<c.field.affixCount;
  const target=c.missing?$('strategy-'+c.p.strategies.findIndex((v,i)=>!v&&!c.p.strategyQuality?.[i])):
    c.affixes<c.field.affixCount?$('affix-0'):$('investmentPortal');
  (target||$('investmentSettings')).scrollIntoView({block:'center'});
  target?.focus({preventScroll:true});
};
function bossTrials(c){
  const {field,i,slot,p,missing,portal,cfg,o}=c,scenes=[];
  const av=Math.max(o.av,Math.min(field.edit.clock??field.clockAV??0,2000));
  function add(label,adjust){
    const options=clone(o),settings=clone(cfg);
    options.av=av;
    if(adjust)adjust(settings,options);
    scenes.push({label,settings,options});
  }
  add('当前条件');
  const grades=settings=>{
    const plan=settings.investments??=clone(p);
    plan.strategyQuality??=[];
    return plan;
  };
  if(missing && portal!==112 && !p.strategies.includes(303601) && slot.difficulty==null && field.edit.difficulty==null){
    for(const [grade,name] of [['Gold','黄金'],['Prismatic','棱彩']]){
      if(!field.investmentDifficulty.quality[field.investmentDifficulty.levels[o.division||20920]+'/'+grade])continue;
      add('补 '+missing+' 项'+name+'品质',settings=>{
        const plan=grades(settings);
        for(let k=0;k<missing;k++){
          let j=plan.strategies.findIndex((id,j)=>!id&&!plan.strategyQuality[j]);
          if(j<0)j=plan.strategies.push(0)-1;
          plan.strategyQuality[j]=grade;
        }
      });
    }
  }
  if(field.affixCount>c.affixes && !p.affixes?.includes(1001) && portal!==146 && !p.strategies.includes(260601)){
    add('增加首领强化',settings=>{
      const plan=settings.investments??=clone(p);
      plan.affixes=[...(plan.affixes||[]).filter(Boolean),1001];
    });
  }
  if(slot.firstHP==null){
    const star=slot.star===4?3:slot.star+1;
    add('本体改为 '+star+' 星',(_,options)=>{
      const setup=options.encounter??={},nodes=setup.nodes??={},key=field.route+'/'+field.key+'/'+field.camp;
      const entry=nodes[key]??={};
      entry.slots=clone(field.slots);entry.slots[i].star=star;
    });
  }
  return scenes;
}
$('compareBoss').onclick=async()=>{
  const box=$('bossScenarios'),btn=$('compareBoss'),c=bossContext();
  if(!c)return;
  box.hidden=!box.hidden;
  btn.textContent=box.hidden?'试算首领差异':'收起对照';
  if(box.hidden||box.querySelector('table[data-complete]'))return;
  const scenes=bossTrials(c);
  box.innerHTML='<p>同队逐项重算至 '+number(scenes[0].options.av)+' AV，保留当前方案和终结技策略。各行独立，只补品质时不附带策略战斗效果。关卡倍率组仍按当前选择，所有对照均不写入存档。</p>'+
    '<table><thead><tr><th>对照条件</th><th>难度</th><th>本体总生命</th><th>全队有效伤害</th><th>本体剩余</th><th>结果</th></tr></thead><tbody></tbody></table><p id="bossProgress"></p>';
  const table=box.querySelector('table'),progress=$('bossProgress');
  for(const [index,scene] of scenes.entries()){
    progress.textContent='正在重算 '+(index+1)+' / '+scenes.length+' · '+scene.label;
    await new Promise(resolve=>setTimeout(resolve,30));
    if(!table.isConnected||box.hidden)return;
    const row=table.tBodies[0].insertRow();
    row.insertCell().textContent=scene.label;
    try{
      const r=index===0 && scene.options.av===c.o.av?c.r:S.run(DB,state.team,scene.settings,scene.options);
      const end=r.line.at(-1),boss=end.enemies.find(e=>e.slot===c.boss.slot);
      const hp=boss.baseHP*c.m.phases.reduce((a,b)=>a+b,0);
      for(const val of [boss.difficulty,compact(hp),compact(end.total),compact(boss.remainingHP)])row.insertCell().textContent=val;
      const result=row.insertCell();
      result.textContent=r.victory?number(end.t,2)+' AV 清场':boss.hp>0?'第 '+boss.phase+' 管未清':'仍有其他敌人';
      if(!r.victory)result.className='survives';
    }catch(error){const cell=row.insertCell();cell.colSpan=5;cell.textContent=error.message;}
  }
  progress.textContent='本体剩余包含以后各管。全队有效伤害还包含随从与共盾。敌方回血、召唤和免死都可能改变清场所需伤害。';
  table.dataset.complete='1';
};
function encounterForm(){
  const o=state.options,setting=o.encounter||{},real=o.enemyMode==='encounter';
  let html=sel('enemyMode','战场', [['encounter','本季关卡模拟'],['dummy','无限生命木桩对照']],real?'encounter':'dummy');
  if(!real){$('enemyForm').innerHTML=html;return;}
  const f=Encounters.rows(DB,o),d=DB.encounters,c=d.camps[f.camp],z=results[active];
  html+=sel('fieldNode','章节节点',Object.keys(d.routes[f.route]).map(k=>[k,k+' · '+Encounters.types[d.routes[f.route][k][0]]]),f.key);
  html+=sel('fieldRoute','客户端路线模板',Object.keys(d.routes).filter(k=>d.routes[k][f.key]).map(k=>[k,k+' · '+Object.keys(d.routes[k]).length+' 节点']),f.route);
  html+=sel('fieldCamp','第 '+f.chapter+' 位面系列',Object.entries(d.camps).map(([id,v])=>[id,v.name+' #'+id]),f.camp);
  const bosses=c.ids.filter(id=>d.monsters[id].tier>=4);
  if(bosses.length)html+=sel('fieldBoss','本位面首领实例',[[0,'按本位面选择'],...bosses.map(id=>[id,d.monsters[id].name+' #'+id])],setting.bosses?.[f.chapter]||0);
  if(f.node[0]==='EliteBranch')html+=sel('fieldQuality','遭遇分支品质',[1,2,3,4].map(q=>[q,q]),f.quality);
  if(f.node[0]==='Monster')html+=sel('rewardField','奖励节点 · 战前压制',[[1,'启用（特殊环境自动排除）'],[0,'关闭']],f.reward?1:0);
  const report=z?.difficultyReport,actualDiff=report?.adjusted??f.diff;
  const signed=n=>(n>=0?'+':'')+number(n);
  html+=input('fieldDiff','本关最终难度（清空恢复自动）',actualDiff,0,300,1)+'<button id="resetField">恢复此关参考配置</button>'+
    sel('fieldLayout','局外优势布局',[[1,'全满'],[0,'关闭 · 对照']],o.fullLayout===false?0:1);
  html+='<p class="full footnote" id="difficultyBreakdown">'+(f.edit.difficulty!=null?'手填最终难度 '+f.diff+'，不再叠加策略和光环。':
    report?'自动难度 '+actualDiff+'　｜　段位与节点 '+f.diff+'，策略品质 '+signed(report.quality)+'，光环 '+signed(report.lights)+'，策略效果 '+signed(report.direct)+'。':'自动按段位、节点与本方案的策略和光环计算。')+'</p>';
  if(f.candidates.length){
    const group=d.groups[f.stageGroup];
    html+=sel('fieldGroup','关卡倍率组（推定）',[[0,'关闭 · 仅用基础面板'],...f.candidates.map((k,i)=>[k,(i?'候选':'默认推定')+' #'+k+' · 生命 ×'+d.groups[k][2]])],f.stageGroup,'full')+
      '<p class="full footnote" id="groupNote">'+(group?'本组攻击 ×'+group[0]+'，速度 ×'+group[3]+'，韧性 ×'+group[4]+'。':'当前不计关卡组。')+'倍率来自 4.7 客户端，按路线的战斗顺序匹配。客户端没有给出本局实际分组，可切换候选或填入实测生命。</p>';
  }
  html+='<p class="full footnote">节点 '+esc(f.key)+' · '+Encounters.types[f.node[0]]+' · Stage '+f.node[1]+'。阵营候选取自本季配置。初始敌人是参考阵容，可按实际波次修改。难度和敌人调整按路线、节点及系列保存。</p>';
  if(f.canFury && f.slots.length)html+=sel('furyCandidate','狂化节点基础效果（推定）',[[0,'关闭'],[1,'试算 #35509002']],f.fury?1:0,'full')+
    (f.fury?'<p class="full footnote">模拟首波随机 1 名敌人行动提前到零，敌方生命 +25%、速度和增伤各 +10%。本关是否狂化及效果编号待实测。已选恶意狂化时另计附加效果。</p>':'');
  if(!f.fury && state.builds.some(b=>b.cfg.investments?.affixes?.includes(4036)))html+=sel('frenzyField','仅计恶意狂化附加效果',[[0,'否'],[1,'是']],f.edit.frenzy?1:0);
  if(f.rule?.finite)html+=input('fieldClock','原始关卡倒计时 AV（默认 '+number(f.clockAV)+'）',f.edit.clock??'',1,10000,.01)+
    '<details class="full"><summary>关卡倒计时与致命罚时</summary>'+input('reviveAV','手填减免前总额 AV（含段位，默认 '+number(f.reviveAV)+'）',f.edit.reviveAV??'',0,2000,.01)+
    '<p>节点模板 '+f.node[4]+' → 结算规则 '+f.rule.rule+' → 计时器 '+f.rule.timer+'，速度 '+f.rule.speed+'。节点基础 '+f.rule.revive+' 条 × '+number(10000/f.rule.speed)+' AV = '+number(f.baseReviveAV)+' AV。当前段位加罚 '+number(f.divisionReviveAV)+' AV，减免前合计 '+number(f.reviveAV)+' AV。</p><p>本季 A3 开始出现「致命攻击时行动值惩罚提高」。满布局「行动复苏」减 10 AV；「创伤小组」另减 20 AV。每名受到致命伤的前台独立结算，实际数值见战斗记录的「罚时明细」。</p><p>倒计时按本关 TotalTurn（'+f.rule.turns+'）代入客户端的十分之一轮换算。实测值可在上方覆盖。</p></details>';
  else if(f.rule)html+='<p class="full">本关绑定无限倒计时 '+f.rule.timer+'。角色受到致命伤时恢复生命，计时器不扣行动值。</p>';
  if(f.slots.length)html+=sel('enemyCount','在场敌人数',[1,2,3,4,5].map(n=>[n,n]),f.slots.length);
  for(const [i,slot] of f.slots.entries()){
    const live=z?.enemyHistory?.[0]?.units?.find(e=>e.slot===i+1&&e.id===slot.id);
    const diff=live?.difficulty??slot.difficulty??actualDiff;
    const m=d.monsters[slot.id],p=Encounters.stats(DB,f,slot,diff);
    const hp=live?.baseHP??(slot.firstHP!=null?slot.firstHP/m.phases[0]:p.hp);
    html+='<article class="enemy-card full"><div class="enemy-head">'+(IMG['enemy'+m.pic]?'<img alt="'+esc(m.name)+'" src="'+IMG['enemy'+m.pic]+'">':'')+'<div><b>'+esc(m.name)+'</b><p>#'+slot.id+' · '+slot.star+' 星 · Lv.'+p.level+'</p></div></div><div class="fields">'+
      sel('monster-'+i,'敌人种类',f.ids.map(id=>[id,d.monsters[id].name+' #'+id]),slot.id)+sel('star-'+i,'星级',[1,2,3,4].map(n=>[n,n+' 星']),slot.star)+input('difficulty-'+i,'单独难度（留空随本关）',slot.difficulty??'',0,300,1)+'</div>'+
      input('firstHP-'+i,'首管生命上限（留空自动，按点数填写）',slot.firstHP??'',1,1e15,'any')+
      (m.tier>=4?'<details id="hpEstimate-'+i+'" data-hp-slot="'+i+'"><summary>用一次实战扣血反推首管上限</summary>'+
        '<p>取首管内一段只伤及本体的记录。排除护盾、随从、治疗、转阶段和溢出。伤害只填实际扣血点数。</p>'+
        input('hpBefore-'+i,'命中前剩余 %',100,0,100)+input('hpAfter-'+i,'命中后剩余 %','',0,100)+
        input('hpTaken-'+i,'本体实际扣血（点）','',1,1e15)+
        '<p id="hpResult-'+i+'" aria-live="polite"></p><button id="useEstimate-'+i+'" type="button" disabled>应用到本关所有方案</button></details>':'')+
      '<div class="math-bar"><b>入场属性</b> '+(live?mathButton(i+1,'difficulty','难度 '+diff+' · 查看行动后面板 ›'):'图鉴基础值')+'</div>'+
      '<dl class="factors">'+[['第一阶段生命',hp*m.phases[0],'hp'],['各阶段本体生命合计',hp*m.phases.reduce((a,n)=>a+n,0),'all'],['攻击',live?.atk??p.atk,'atk'],['防御',live?.def??p.def,'def'],['速度',live?.liveSpeed??p.speed,'speed'],['白韧',p.tough,'tough'],['关卡减伤 %',p.reduce*100,'reduce'],['效果抵抗 %',(live?.effectRes??p.effectRes)*100,'res']].map(([k,v,key])=>'<dt>'+k+'</dt><dd>'+(live?mathButton(i+1,key,number(v,3)):baseButton(slot.id,slot.star,diff,key,v))+'</dd>').join('')+'</dl>'+
      '<p>'+ (slot.firstHP!=null?'手填首管上限已覆盖生命倍率和词条。':'')+'各阶段参考生命 '+m.phases.map((v,i)=>'第 '+(i+1)+' 段 '+compact(hp*v)).join(' / ')+'。关卡减伤独立影响适用伤害，护盾、回复及随从另计。</p>'+
      '<p>弱点 '+m.weak.map(x=>names[x]||x).join('、')+' · 属性抗性 '+Object.entries(m.res).map(([k,v])=>(names[k]||k)+number(v*100)+'%').join('、')+'</p>'+
      '<details><summary>面板取值链</summary><p>模板值乘实例修正，加固定值后乘等级、星级组、难度和关卡倍率。固定修正的顺序与关卡组归属为推定。韧性显示为三分之一。下表不含词条及手填生命。</p>'+
      '<p>关卡组 '+(f.stageGroup?'#'+f.stageGroup+'（推定）':'关闭')+'，生命 '+number(p.hp,2)+' × 阶段倍率 '+m.phases.join(' / ')+'。</p>'+
      '<table><tr><th>属性</th><th>基础</th><th>实例倍率</th><th>等级倍率</th><th>固定值</th><th>星级倍率</th><th>难度倍率</th></tr>'+
      ['攻击','防御','生命','速度','韧性'].map((k,j)=>'<tr><th>'+k+'</th>'+[m.base[j],m.modify[j],d.hard[m.hard+'/'+p.level][j],m.flat[j],d.groups[m.stars[slot.star-1]]?.[j]??1,d.difficulty[f.chapter][diff][j]].map(v=>'<td>'+number(v,4)+'</td>').join('')+'</tr>').join('')+'</table></details>'+
      (p.group?'':'<p>此实例无独立星级倍率，面板仅含实例和难度修正。</p>')+
      (live?'<p>当前方案实效难度 '+number(live.difficulty)+' · 首管上限 '+compact(hp*m.phases[0])+'</p>':'')+
      '<details><summary>技能、出手顺序与来源 · '+m.skills.length+' 项</summary><p>'+esc(m.ai)+' · '+esc(m.source)+'</p>'+
      enemyTestReport(slot.id)+
      sel('appendSkill-'+i,'追加实测行动',[[0,'选择技能'],...m.skills.map(s=>[s.id,s.name+' · '+s.key])],0)+
      '<p>'+esc(slot.rotation?.length?slot.rotation.map(id=>m.skills.find(s=>s.id===id)?.name).join(' → ')+'（循环）':'按客户端 AI 条件 / 技能序列')+' <button data-clear="'+i+'">恢复自动</button></p>'+
      m.skills.map(s=>'<details><summary>'+esc(s.name||s.key)+' · '+esc(s.tag||s.key)+' · '+s.id+'</summary>'+skillProof(m,s)+'</details>').join('')+
      '<p>可召唤实例 '+m.summon.map(id=>esc(d.monsters[id]?.name||id)).join('、')+'</p>'+
      (m.openingPending?.length?'<p>入场被动待核 · '+esc(m.openingPending.join('、'))+'</p>':'')+'</details></article>';
  }
  if(z?.line?.length&&z.enemyMode==='encounter')html+='<p class="full"><b>'+ (z.victory?'已击败全部敌人':'观察终点仍有敌人在场')+'</b> · '+number(z.line.at(-1).t,3)+' AV　'+(z.line.at(-1).enemies||[]).map(e=>esc(e.name)+' 第 '+e.phase+' 段 '+number(e.hp)+' HP').join(' / ')+' · 敌方共有护盾 '+number(z.line.at(-1).teamShield||0)+'</p>';
  const pending=z?.logs?.filter(r=>r.kind==='pending'||r.kind==='openingPending'||r.label==='未解析行动'||r.kind==='enemy'&&r.trigger.includes('待核'))||[];
  if(pending.length)html+='<p class="full notice">本次有 '+pending.length+' 条敌方分支待核验。战斗记录可检索「待核」和「未解析行动」。</p>';
  html+='<details class="full"><summary>优势布局与计算范围</summary><p>单场计算包含面板、开场战技点、秘技、奖励节点压制和致命罚时。金币、补给、刷新及跨关奖励用于说明局外进度。怪物的技能目录包含客户端动作，部分条件、召唤和跨阶段机制仍待实战校准。</p>'+d.talents.map(([id,n,desc,p])=>'<p><b>'+esc(n)+'</b> · '+id+'<br>'+esc(desc.replace(/<[^>]*>/g,'').replace(/#(\d+)\[[^\]]+\](%?)/g,(_,i,pct)=>number(p[i-1]*(pct?100:1))+pct))+'</p>').join('')+'</details>';
  const affixes=state.builds[active].cfg.investments?.affixes||[];
  if(affixes.some(Boolean)){
    html+='<details class="full"><summary>本方案所选敌方词条</summary>'+affixes.filter(Boolean).map(id=>{
      const v=DB.scenario.investments.affixes[id],text=(v.text||'').replace(/<[^>]*>/g,'').replace(/#(\d+)\[[^\]]+\](%?)/g,(_,i,pct)=>number(v.params[i-1]*(pct?100:1))+pct);
      const status=z?.activeAffixes && !z.activeAffixes.includes(id)?'已被禁用':Encounters.affixStatus(id);
      return '<p><b>'+esc(v.name)+'</b> · '+esc(status)+'<br>'+esc(text)+'</p>';
    }).join('')+'</details>';
  }
  $('enemyForm').innerHTML=html;
}
function estimateHP(i){
  const before=$('hpBefore-'+i).valueAsNumber,after=$('hpAfter-'+i).valueAsNumber,damage=$('hpTaken-'+i).valueAsNumber;
  const delta=before-after,hp=Math.round(100*damage/delta);
  const ok=before<=100&&after>0&&delta>0&&damage>=1&&hp<=1e15;
  $('useEstimate-'+i).disabled=!ok;
  $('hpResult-'+i).textContent=ok?'首管约 '+compact(hp)+'（'+number(hp)+' 点）。若两次读数均为整数百分比，按降幅误差 1 个百分点，'+
    (delta<=1?'降幅太小，无法估计上界。':'约为 '+compact(100*damage/Math.min(100,delta+1))+' 至 '+compact(100*damage/(delta-1))+'。')+
    '应用后会覆盖自动生命，清空首管上限可恢复。':'请填写有效扣血量和下降前后的血量百分比，命中后须仍有剩余生命。';
  return ok?hp:null;
}
$('enemyForm').oninput=e=>{
  const estimate=e.target.closest('[data-hp-slot]');
  if(estimate)estimateHP(estimate.dataset.hpSlot);
};
$('enemyForm').onchange=e=>{
  if(e.target.closest('[data-hp-slot]'))return;
  const o=state.options,k=e.target.id,v=e.target.value;
  if(k==='enemyMode'){o.enemyMode=v;globalChange();return;}
  const config=o.encounter??={},f=Encounters.rows(DB,o);
  if(k==='fieldLayout')o.fullLayout=Number(v)===1;
  else if(k==='fieldRoute')config.route=+v;
  else if(k==='fieldNode'){o.chapterNode=v;o.baseAttack=null;}
  else if(k==='fieldCamp'){(config.planes??={})[f.chapter]=+v;delete (config.bosses??={})[f.chapter];}
  else {
    const key=f.route+'/'+f.key+'/'+f.camp,entry=(config.nodes??={})[key]??={};
    if(k==='fieldBoss'){(config.bosses??={})[f.chapter]=+v;if(f.node[0]==='Boss')delete entry.slots;}
    else if(k==='fieldQuality')entry.quality=+v;
    else if(k==='rewardField')entry.reward=+v===1;
    else if(k==='frenzyField')entry.frenzy=+v===1;
    else if(k==='furyCandidate')entry.furyCandidate=+v===1;
    else if(k==='fieldClock'){if(!e.target.checkValidity()){encounterForm();return;}if(v==='')delete entry.clock;else entry.clock=+v;}
    else if(k==='reviveAV'){if(!e.target.checkValidity()){encounterForm();return;}if(v==='')delete entry.reviveAV;else entry.reviveAV=+v;}
    else if(k==='fieldGroup')entry.stageGroup=+v;
    else if(k==='fieldDiff'){if(!e.target.checkValidity()){encounterForm();return;}if(v==='')delete entry.difficulty;else entry.difficulty=+v;}
    else{
      const slots=entry.slots??=clone(f.slots),[kind,i]=k.split('-');
      if(k==='enemyCount'){while(slots.length<+v)slots.push({...slots[0],firstHP:undefined,rotation:[]});slots.length=+v;}
      if(kind==='monster')slots[i]={...slots[i],firstHP:undefined,id:+v,rotation:[]};
      if(kind==='star')slots[i].star=+v;
      if(kind==='difficulty'){if(!e.target.checkValidity()){encounterForm();return;}if(v==='')delete slots[i].difficulty;else slots[i].difficulty=+v;}
      if(kind==='firstHP'){if(!e.target.checkValidity()){encounterForm();return;}if(v==='')delete slots[i].firstHP;else slots[i].firstHP=+v;}
      if(kind==='appendSkill' && +v && (slots[i].rotation?.length||0)<40)(slots[i].rotation??=[]).push(+v);
    }
  }
  globalChange();
};
$('enemyForm').onclick=e=>{
  const estimate=e.target.closest('[data-hp-slot]');
  if(estimate){
    const i=estimate.dataset.hpSlot;
    if(e.target.id==='useEstimate-'+i){
      const hp=estimateHP(i);
      if(hp!=null){const input=$('firstHP-'+i);input.value=hp;input.dispatchEvent(new Event('change',{bubbles:true}));}
    }
    return;
  }
  if(e.target.id!=='resetField'&&e.target.dataset.clear==null)return;
  const config=state.options.encounter??={},f=Encounters.rows(DB,state.options),key=f.route+'/'+f.key+'/'+f.camp;
  if(e.target.id==='resetField'){if(config.nodes)delete config.nodes[key];globalChange();}
  if(e.target.dataset.clear!=null){const entry=(config.nodes??={})[key]??={};(entry.slots??=clone(f.slots))[+e.target.dataset.clear].rotation=[];globalChange();}
};
