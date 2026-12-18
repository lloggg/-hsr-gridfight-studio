let investmentQuery = "";
function investmentForm() {
  const box=$("investmentForm"), cfg=state.builds[active].cfg, data=DB.scenario.investments;
  const {plan:p,slots,tier}=Investments.selections(DB,state.team,cfg);
  const owners=[[0,"选择持有人"],...state.team.map(u=>[u.id,nameOf(u.id)])];
  const items=(group,current)=>[[0,"未选择"],...Object.entries(data[group])
    .filter(([id,item])=>+id===current || (item.name+" "+id).includes(investmentQuery.trim()))
    .map(([id,item])=>[id,item.name])];
  const describe=(group,id)=>{
    if(!id)return "";
    const entry=data[group][id];
    const status=Investments.coverage(group,id);
    const desc=entry.text.replace(/〔(\d+)〕/g,(v,n)=>DB.gear[n]?.name || DB.traits[n]?.name || role(+n)?.name || v);
    const source=entry.offset!=null?'本机参数位于 '+entry.pack+'，字节偏移 '+entry.offset+'。':'使用固定版本的公开配置。';
    return '<p class="investment-note">'+esc(desc)+' <span>'+esc(status)+'</span></p>'+
      '<details class="investment-note"><summary>配置来源</summary><p>'+esc(source)+' 参数 '+esc(entry.params.join(" / ")||"无")+
      '</p><p>'+esc(entry.path)+'</p></details>';
  };
  const choose=(group,id,title,domId)=>sel(domId,title,items(group,id),id,"full")+describe(group,id);
  let html='<label class="investment-search">按名称或编号筛选选项<input type="search" id="investmentQuery" value="'+esc(investmentQuery)+'"></label>';
  html+='<h3>投资环境</h3>'+choose("portal",p.portal,"本局环境","investmentPortal");
  const portal=Investments.portalOf(p);
  if(p.portal===113)html+=sel("bluePortal","蓝海实际抽中的环境",items("portal",portal).filter(([id])=>+id!==113),portal)+describe("portal",portal);
  const badge=Investments.invitation(DB,p);
  if(badge)html+=sel('badgeOwner',badge.name+'的去向',[[0,'留在背包或已手动穿戴'],...state.team.filter(u=>
    cfg[u.id].gear.includes(0)&&!role(u.id).traits.includes(badge.args[0])&&!cfg[u.id].gear.includes(badge.id)).map(u=>[u.id,nameOf(u.id)])],p.badgeOwner||0);
  if([115,116].includes(portal)||p.strategies.includes(350601)){
    const emblems=[[0,'未穿戴'],...Object.values(DB.gear).filter(g=>g.cat==='Emblem').map(g=>[g.id,g.name])];
    html+='<details open><summary>佩佩实际穿戴的星徽</summary>'+[0,1,2].map(i=>sel('petGear-'+i,'星徽 '+(i+1),emblems,p.petGear?.[i]||0)).join('')+'</details>';
  }
  if([136,137].includes(portal)){
    const cost=portal-135, eligible=state.team.filter(u=>role(u.id).cost===cost);
    html+=sel("portalOwner","获得随机属性的 "+cost+" 费角色",[[0,"未上阵"],...eligible.map(u=>[u.id,nameOf(u.id)])],p.rewardOwner||0);
    if(eligible.some(u=>u.id===p.rewardOwner))html+='<details><summary>填写已获得的局内属性</summary><div class="investment-light">'+
      Object.entries(Investments.randomStats).map(([k,name])=>input("reward-"+k,name+"（%）",(p.rewardStats?.[k]||0)*100,0,1e7)).join("")+'</div></details>';
  }
  html+='<h3>投资策略</h3>';
  if(state.options.enemyMode==='encounter' && p.strategies.includes(0))html+='<p class="investment-note">记不清策略名称时，可以只填品质。此时仅计算敌方加难，留空不加难。选择具体策略后自动使用该策略的品质。</p>';
  p.strategies.forEach((id,i)=>{
    html+=choose("strategy",id,"策略 "+(i+1),"strategy-"+i);
    if(!id && state.options.enemyMode==='encounter')html+=sel('quality-'+i,'策略 '+(i+1)+' 仅计品质', [['','留空'],['Silver','白银'],['Gold','黄金'],['Prismatic','棱彩']],p.strategyQuality?.[i]||'');
  });
  html+='<div class="investment-tools"><button type="button" id="strategyPlus">＋ 策略槽</button>'+
    '<button type="button" id="strategyMinus" '+(p.strategies.length?'':'disabled')+'>移除末槽</button></div>';
  html+='<h3>主角光环</h3>'+sel("moonRule","幻月本局规则",[[0,"其他规则"],[1,"幻月游戏·唱名"]],Number(p.moon));
  if(p.moon){
    html+='<p class="investment-note">幻月 '+tier+' 人档 · '+slots+' 个生效光环槽。五人档获得幻造·主角光环。</p>';
    if(tier>=3)html+=sel("moonLeader","唱名的最强角色",[[0,"自动按装备数、星级、费用"],...owners.slice(1)],p.leader);
    if(slots===2 && p.lights[2].id)html+='<p class="investment-note">第三槽「'+esc(data.light[p.lights[2].id].name)+'」已保留，当前未生效。</p>';
  }
  for(let i=0;i<slots;i++){
    const l=p.lights[i];
    html+='<div class="investment-light">'+sel("light-"+i,(i===2?"幻造光环":"光环 "+(i+1)),items("light",l.id),l.id)+
      sel("lightOwner-"+i,"持有人",owners,l.owner)+'</div>'+describe("light",l.id);
    if(l.id && !l.owner)html+='<p class="investment-note">选择上阵角色后生效。</p>';
    if(l.id===100112 || l.id===100111)html+=input("lightStacks-"+i,l.id===100112?"入场势不可挡层数":"取得炼金术后已过节点",l.stacks,0,1e7,1);
    if(l.id===100705)html+=sel("master-"+i,"师父",[[0,"默认首位其他队员"],...owners.slice(1).filter(([id])=>id!==l.owner)],l.master||0);
  }
  const used=new Set(p.strategies), ls=new Set(p.lights.slice(0,slots).map(l=>l.id));
  if(state.options.enemyMode==='encounter' && [...ls].some(id=>DB.encounters.investmentDifficulty.lights[id]))
    html+=sel("exemptLightDifficulty","主角光环的敌人难度",[[0,"按光环配置增加"],[1,"泡泡狼事件 · 免加难度"]],Number(!!p.exemptLightDifficulty));
  if(used.has(104101))html+=sel('recast','片场解散后的光环',[[0,'原光环已失效'],[1,'当前槽位是重新取得的光环']],Number(!!p.recast));
  if(used.has(340401)){
    const gear=[[0,'无'],...Object.values(DB.gear).filter(g=>['Basic','Craftable','Radiant'].includes(g.cat)).map(g=>[g.id,g.name])];
    html+='<details open><summary>分给角色的阿哈装备（需要空装备栏）</summary>'+[0,1,2,3].map(i=>
      sel('loanItem-'+i,'装备 '+(i+1),gear,p.ahaLoans?.[i]?.id||0)+sel('loanOwner-'+i,'穿戴角色',owners,p.ahaLoans?.[i]?.owner||0)).join('')+'</details>';
  }
  if(used.has(240901)||used.has(340401)||state.team.some(u=>role(u.id).traits.includes(200702)))html+='<details><summary>羁绊阿哈 · 实际装备后的战斗属性</summary>'+
    input('aha-power','阿哈有效强度（100 为一倍）',100*(p.ahaPower??1),0,1e7)+
    input('aha-amp','装备额外伤害增幅（%，不含阿哈大悦）',100*(p.ahaAmp||0),0,1e7)+
    input('aha-joy','装备额外欢愉度（%）',100*(p.ahaJoy||0),0,1e7)+'</details>';
  const fields=[
    ["nodes","效果已累计的节点数",portal===145 || [250201,351301,253901].some(id=>used.has(id))],
    ["coins","当前持有金币",ls.has(100108)||ls.has(110101)],
    ["refreshes","取得光环后刷新次数",ls.has(100100)||ls.has(100106)],
    ["lostHP","已损失小队生命",ls.has(100107)],
    ["difficulty","策略调整前的敌人难度",state.options.enemyMode!=='encounter'&&!p.autoDifficulty&&(ls.has(100402)||[151001,151101,260601,302401].some(id=>used.has(id)))],
    ["wins","当前连胜数",used.has(302401)],
    ["nonMembers","上阵非角色成员数（含佩佩）",used.has(240701)],
    ["enemyStar","木桩星级",used.has(201001)],
    ["progress","当前关卡进度（%）",used.has(150501)],
  ].filter(a=>a[2]);
  if(fields.length)html+='<h3>入场条件</h3><div class="investment-light">'+fields.map(([id,text])=>input("invest-"+id,text,p[id]??(id==="nonMembers"?1:0),0,id==="progress"?100:id==="difficulty"?300:1e7,1)).join("")+'</div>';
  if(state.options.enemyMode!=='encounter'&&(ls.has(100402)||[151001,151101,260601,302401].some(id=>used.has(id))))html+=sel('autoDifficulty','敌人难度基准',[[1,'使用所选段位'],[0,'手填入场难度']],Number(!!p.autoDifficulty));
  html+='<details id="affixSettings"><summary>敌方词缀与失效顺序</summary><p>按实战从左到右选择。空栏不计算词缀效果。</p>'+
    [0,1,2,3].map(i=>sel('affix-'+i,'从左数第 '+(i+1)+' 个',[[0,'无'],...Object.entries(data.affixes).map(([id,a])=>[id,a.name])],p.affixes?.[i]||0)).join('');
  if(portal===146)html+=sel('disabledAffix','敌后破坏禁用',[[0,'首个已选词缀'],...(p.affixes||[]).filter(Boolean).map(id=>[id,data.affixes[id].name])],p.disabledAffix||0);
  if(state.options.enemyMode!=='encounter'&&(p.affixes||[]).some(Boolean))html+=sel('encounter','当前为遭遇节点',[[0,'否'],[1,'是']],Number(!!p.encounter));
  if(p.affixes?.includes(4026))html+=input('invest-stock','物品栏未穿戴装备件数',p.stock||0,0,1e7,1);
  html+='</details>';
  if(ls.has(110901))html+='<details open><summary>入场时已传播到的队员（主角自动获得）</summary>'+
    state.team.filter(u=>!p.lights.slice(0,slots).some(l=>l.id&&l.owner===u.id)).map(u=>'<label><input type="checkbox" id="blueStar-'+u.id+'" '+(p.blueStars?.includes(u.id)?'checked':'')+'>'+esc(nameOf(u.id))+'</label>').join('')+'</details>';
  if(ls.has(100900))html+=sel('extendClock','观察终点',[[0,'固定行动值'],[1,'按战斗倒计时计入延长']],Number(!!p.extendClock));
  if(used.has(251601))html+='<details open><summary>每位角色累计获得的钻石层数</summary>'+state.team.map(u=>input('diamond-'+u.id,nameOf(u.id)+'（历次节点所穿件数之和）',p.diamonds?.[u.id]||0,0,1e7,1)).join('')+'</details>';
  if(state.team.some(u=>role(u.id).traits.includes(100502)||cfg[u.id].gear.some(id=>DB.gear[id]?.args.includes(100502)))||used.has(240401)||used.has(240402))
    html+='<details><summary>开拓银轨 · 列车入场状态</summary>'+sel('trainStage','已取得的列车形态',[[-1,'按羁绊默认'],[0,'基础'],[1,'进化'],[2,'超级进化'],[3,'究极进化']],p.trainStage??-1)+
    input('invest-trailPower','累计已花费开拓力',p.trailPower||0,0,1e7,1)+input('invest-trainSpeedBonus','已获得的额外列车速度',p.trainSpeedBonus||0,0,1e5,1)+'</details>';
  const growing=p.strategies.filter(id=>[250201,351301,253901].includes(id));
  if(growing.length)html+='<details><summary>各策略取得后的节点数</summary><div class="investment-light">'+
    growing.map(id=>input("strategyNodes-"+id,data.strategy[id].name+"（留空沿用上方）",p.strategyNodes?.[id]??"",0,1e7,1)).join("")+'</div></details>';
  if(portal===145 && state.team.length)html+='<details><summary>每人的进化算法节点数</summary><div class="investment-light">'+
    state.team.map(u=>input("visits-"+u.id,nameOf(u.id)+"（留空沿用上方）",p.visits?.[u.id]??"",0,1e7,1)).join("")+'</div></details>';
  const affixOpen=$('affixSettings')?.open;
  box.innerHTML=html;
  $('affixSettings').open=!!affixOpen;
  box.oninput=e=>{
    if(e.target.id!=="investmentQuery")return;
    investmentQuery=e.target.value;
    for(const select of box.querySelectorAll("select")) {
      const group=select.id==="investmentPortal"?"portal":select.id.startsWith("strategy-")?"strategy":select.id.startsWith("light-")?"light":null;
      if(group){const v=+select.value;select.innerHTML=opts(items(group,v),v);}
    }
  };
  const change=(edit)=>{
    const prev=cfg.investments, next=structuredClone(prev || Investments.defaults());
    edit(next);cfg.investments=next;
    try {if(state.team.length)S.validate(DB,state.team,cfg,state.options);else Investments.validate(DB,[],cfg);}
    catch(err){if(prev)cfg.investments=prev;else delete cfg.investments;investmentForm();message(err.message,true);return;}
    globalChange();
  };
  box.onclick=e=>{
    if(e.target.id==="strategyPlus")change(n=>n.strategies.push(0));
    if(e.target.id==="strategyMinus")change(n=>{n.strategies.pop();if(n.strategyQuality)n.strategyQuality=n.strategyQuality.slice(0,n.strategies.length);});
  };
  box.onchange=e=>{
    const el=e.target,k=el.id,v=Number(el.value);
    if(k==="investmentQuery")return;
    if(el.type==="number" && !el.checkValidity()){el.reportValidity();return;}
    change(n=>{
      const [prefix,index]=k.split("-");
      if(k==="investmentPortal"){
        if(n.portal!==v){delete n.rewardOwner;delete n.rewardStats;delete n.badgeOwner;delete n.disabledAffix;}
        n.portal=v;
        if([122,147].includes(v) && n.strategies.length===3)n.strategies.push(0);
      } else if(k==="bluePortal"){n.bluePortal=v;delete n.rewardOwner;delete n.rewardStats;delete n.badgeOwner;delete n.disabledAffix;if([122,147].includes(v)&&n.strategies.length===3)n.strategies.push(0);}
      else if(k==="moonRule")n.moon=!!v;
      else if(['recast','autoDifficulty','encounter','exemptLightDifficulty'].includes(k))n[k]=!!v;
      else if(k==='badgeOwner'||k==='disabledAffix')n[k]=v;
      else if(prefix==='petGear'){n.petGear??=[0,0,0];n.petGear[index]=v;}
      else if(prefix==='affix'){n.affixes??=[0,0,0,0];n.affixes[index]=v;if(!n.affixes.includes(n.disabledAffix))delete n.disabledAffix;}
      else if(prefix==='loanItem'||prefix==='loanOwner'){
        n.ahaLoans??=Array.from({length:4},()=>({id:0,owner:0}));n.ahaLoans[index][prefix==='loanItem'?'id':'owner']=v;
      }
      else if(prefix==='aha')n[{power:'ahaPower',amp:'ahaAmp',joy:'ahaJoy'}[index]]=v/100;
      else if(k==="trainStage"){if(v<0)delete n.trainStage;else n.trainStage=v;}
      else if(k==="extendClock")n.extendClock=!!v;
      else if(prefix==="blueStar"){n.blueStars=(n.blueStars||[]).filter(id=>id!==+index);if(el.checked)n.blueStars.push(+index);}
      else if(prefix==="diamond"){n.diamonds??={};n.diamonds[index]=v;}
      else if(prefix==="master")n.lights[index].master=v;
      else if(k==="moonLeader")n.leader=v;
      else if(k==="portalOwner")n.rewardOwner=v;
      else if(prefix==="strategy"){n.strategies[index]=v;if(n.strategyQuality?.[index])n.strategyQuality[index]='';}
      else if(prefix==="quality"){n.strategyQuality??=[];n.strategyQuality[index]=el.value;}
      else if(prefix==="light")n.lights[index]={...n.lights[index],id:v,stacks:0};
      else if(prefix==="lightOwner")n.lights[index].owner=v;
      else if(prefix==="lightStacks")n.lights[index].stacks=v;
      else if(prefix==="invest")n[index]=v;
      else if(prefix==="reward"){n.rewardStats??={};n.rewardStats[index]=v/100;}
      else if(prefix==="strategyNodes"){n.strategyNodes??={};if(el.value==="")delete n.strategyNodes[index];else n.strategyNodes[index]=v;}
      else if(prefix==="visits"){n.visits??={};if(el.value==="")delete n.visits[index];else n.visits[index]=v;}
    });
  };
}
