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
  if([136,137].includes(p.portal)){
    const cost=p.portal-135, eligible=state.team.filter(u=>role(u.id).cost===cost);
    html+=sel("portalOwner","获得随机属性的 "+cost+" 费角色",[[0,"未上阵"],...eligible.map(u=>[u.id,nameOf(u.id)])],p.rewardOwner||0);
    if(eligible.some(u=>u.id===p.rewardOwner))html+='<details><summary>填写已获得的局内属性</summary><div class="investment-light">'+
      Object.entries(Investments.randomStats).map(([k,name])=>input("reward-"+k,name+"（%）",(p.rewardStats?.[k]||0)*100,0,1e7)).join("")+'</div></details>';
  }
  html+='<h3>投资策略</h3>';
  p.strategies.forEach((id,i)=>{html+=choose("strategy",id,"策略 "+(i+1),"strategy-"+i);});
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
  }
  const used=new Set(p.strategies), ls=new Set(p.lights.slice(0,slots).map(l=>l.id));
  const fields=[
    ["nodes","效果已累计的节点数",p.portal===145 || [250201,351301,253901].some(id=>used.has(id))],
    ["coins","当前持有金币",ls.has(100108)||ls.has(110101)],
    ["refreshes","取得光环后刷新次数",ls.has(100100)||ls.has(100106)],
    ["lostHP","已损失小队生命",ls.has(100107)],
    ["difficulty","当前敌人难度",ls.has(100402)],
    ["enemyStar","木桩星级",used.has(201001)],
    ["progress","当前关卡进度（%）",used.has(150501)],
  ].filter(a=>a[2]);
  if(fields.length)html+='<h3>入场条件</h3><div class="investment-light">'+fields.map(([id,text])=>input("invest-"+id,text,p[id],0,id==="progress"?100:1e7,1)).join("")+'</div>';
  const growing=p.strategies.filter(id=>[250201,351301,253901].includes(id));
  if(growing.length)html+='<details><summary>各策略取得后的节点数</summary><div class="investment-light">'+
    growing.map(id=>input("strategyNodes-"+id,data.strategy[id].name+"（留空沿用上方）",p.strategyNodes?.[id]??"",0,1e7,1)).join("")+'</div></details>';
  if(p.portal===145 && state.team.length)html+='<details><summary>每人的进化算法节点数</summary><div class="investment-light">'+
    state.team.map(u=>input("visits-"+u.id,nameOf(u.id)+"（留空沿用上方）",p.visits?.[u.id]??"",0,1e7,1)).join("")+'</div></details>';
  box.innerHTML=html;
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
    if(e.target.id==="strategyMinus")change(n=>n.strategies.pop());
  };
  box.onchange=e=>{
    const el=e.target,k=el.id,v=Number(el.value);
    if(k==="investmentQuery")return;
    if(el.type==="number" && !el.checkValidity()){el.reportValidity();return;}
    change(n=>{
      const [prefix,index]=k.split("-");
      if(k==="investmentPortal"){
        if(n.portal!==v){delete n.rewardOwner;delete n.rewardStats;}
        n.portal=v;
        if([122,147].includes(v) && n.strategies.length===3)n.strategies.push(0);
      } else if(k==="moonRule")n.moon=!!v;
      else if(k==="moonLeader")n.leader=v;
      else if(k==="portalOwner")n.rewardOwner=v;
      else if(prefix==="strategy")n.strategies[index]=v;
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
