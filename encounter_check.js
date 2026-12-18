function verifyEncounter(S,db,I,E){
  const check=(v,msg)=>{if(!v)throw Error(msg);};
  const field={enemyMode:'encounter',fullLayout:true,chapterNode:'3-7',division:20920,ultPolicy:'immediate',av:150};
  const ids=[130802,131002,130702],team=ids.map((id,i)=>({id,side:i===2?'Back':'Front'}));
  const settings=Object.fromEntries(team.map(u=>[u.id,S.defaults(S.byId(db,u.id))]));
  for(const id of ids)settings[id].panel={hp:1,def:0};
  const sail=Object.values(db.gear).find(g=>g.name==='蓄能帆');settings[ids[2]].gear[0]=sail.id;
  const d=E.data(db),enemy=d.monsters[100402301],aoe=enemy.skills.find(s=>s.tag==='群攻' && s.packets.some(p=>p[0]==='AllEnemy'));
  check(aoe&&aoe.packets[0][1]>0,'首领群攻倍率未解析');
  const setup=(slots,difficulty=300)=>({route:1800,planes:{3:2},nodes:{'1800/3-7/2':{slots,difficulty}}});
  const real={...field,encounter:setup([{id:100402301,star:4,rotation:[aoe.id]}])};
  const run=opts=>S.run(db,team,settings,opts);
  const r=run(real);
  check(r.skips.length>=2,'群攻应使至少两名前台进入罚时');
  const [a,b]=r.skips;check(a.end===b.start && a.actor!==b.actor && a.amount===35 && b.amount===35,'A8 满布局每名前台独立计算 35 AV');
  const detail=r.logs.find(x=>x.kind==='penalty').penaltyDetail;
  check(detail.node===25 && detail.division===20 && detail.layout===10 && detail.total===35,'罚时明细应分别记录节点、段位和布局');
  for(const gap of r.skips){
    const start=S.at(r.line,gap.start),end=S.at(r.line,gap.end);
    check(start.t===gap.start && end.t===gap.end,'连续罚时的区间和曲线必须使用同一时刻');
    check(Math.abs(start.effectiveAV-end.effectiveAV)<1e-7,'罚时导致有效时钟前进');
    const u=start.units[ids[2]],v=end.units[ids[2]];
    check(Math.abs(u.energy-v.energy)<1e-7 && Math.abs(u.distance-v.distance)<1e-7,'罚时触发蓄能帆或走条');
  }
  check(r.logs.some(e=>e.kind==='incoming'&&e.changes.some(([n,k])=>k==='当前生命')),'敌我数值日志');
  const cutoff=run({...real,av:a.start+7});check(Math.abs(cutoff.line.at(-1).t-a.start-7)<1e-7,'观察终点在罚时中间');
  check(cutoff.logs.filter(e=>e.kind==='penalty').length===1 && !cutoff.logs.some(e=>e.kind==='revive'),'截断在罚时中间不应提前执行插入治疗或第二段罚时');
  check(cutoff.line.at(-1).units[ids[0]].currentHP===0 && r.logs.find(e=>e.kind==='revive').av===a.end,'插入治疗在罚时结束后执行');
  const noLayout=run({...real,fullLayout:false});check(noLayout.skips[0].amount===45,'A8 无布局应扣 45 AV');
  check(run({...real,division:20301}).skips[0].amount===15,'A2 满布局应扣 15 AV');
  check(run({...real,division:20401}).skips[0].amount===35,'A3 段位加罚解锁');
  for(const [key,div] of Object.entries(db.scenario.divisions))if(div.rank==='A8'){
    check(E.rows(db,{...real,division:+key}).reviveAV===45,'A8 全进度的段位罚时 '+key);
  }
  const calibrated=structuredClone(real);calibrated.encounter.nodes['1800/3-7/2'].reviveAV=31;
  check(run(calibrated).skips[0].amount===21,'节点自定义基础罚时');
  const unbounded=structuredClone(real);unbounded.chapterNode='3-6';
  unbounded.encounter.nodes['1800/3-6/2']={...real.encounter.nodes['1800/3-7/2'],reward:false};
  const inf=run(unbounded);check(inf.logs.some(e=>e.kind==='revive')&&inf.skips.length===0,'62210 的复活不会移动计时器');
  const fieldData=E.rows(db,real);check(fieldData.rule.rule===90106&&fieldData.rule.timer===62200&&fieldData.clockAV===150,'节点倒计时配置绑定');
  const trauma=structuredClone(settings);trauma.investments=I.defaults();trauma.investments.strategies[0]=250801;
  const tr=S.run(db,team,trauma,real);check(tr.skips[0].amount===15,'A8 满布局与创伤小组叠加后为 15 AV');
  const low=S.run(db,team,trauma,{...real,division:20301});check(low.logs.some(e=>e.kind==='revive')&&!low.skips.length,'低段位创伤小组减罚最低为零');
  const immune=structuredClone(settings);immune.investments=I.defaults();immune.investments.lights[0]={id:100410,owner:ids[0],stacks:0};
  const g=S.run(db,team,immune,real);check(g.skips.every(v=>v.actor!==S.byId(db,ids[0]).name),'守阵者应免自身罚时');
  const two=setup([{id:100402301,star:1},{id:100204030,star:2}],89);
  const both=run({...field,encounter:two});
  check(both.line[0].enemies.map(e=>e.id).join()==='100402301,100204030,100203020,100204030'&&
    both.logs.filter(v=>v.kind==='summon'&&v.av===0).length===2,'两名原始敌人及两名开场召唤物，均在零位快照可见');
  check(both.logs.some(x=>x.actor.includes('近卫')&&x.kind==='enemy'),'普通敌人独立行动');
  const separate=structuredClone(two);separate.nodes['1800/3-7/2'].slots[1].difficulty=120;
  const [boss,minion]=run({...field,encounter:separate}).line[0].enemies;
  check(boss.difficulty===89&&minion.difficulty===120,'单独微调一名敌人的难度');
  check(!enemy.skills.find(s=>s.key==='Skill03').packets.length,'杰帕德防御技能不应立即造成破盾后的插入伤害');
  const shieldSkill=enemy.skills.find(s=>s.key==='Skill03'),near=(x,y)=>Math.abs(x-y)<Math.max(1e-7,Math.abs(y)*1e-11);
  const shieldOptions={...field,encounter:setup([{id:100402301,star:2,rotation:[shieldSkill.id]},{id:100204030,star:2}],89)};
  const scene=E.rows(db,shieldOptions),battle={db,o:{...shieldOptions},affixes:new Map(),u:[{side:'Front'}],debuff:new Map(),implants:new Map(),statusOwners:new Map(),logs:[],record:true,t:0,row(actor,label,amount,kind){this.logs.push({label,kind});}};
  E.init(battle,scene);
  const [gepard,guard]=battle.enemies;
  check(scene.stageGroup===1815 && near(gepard.hp,20284938.391518693*91.26) && gepard.reduce===.7,'二星杰帕德首管生命与独立关卡减伤');
  check(near(E.mitigation(gepard).reduce((v,f)=>v*f[1],1),.9) && E.mitigation(gepard,true).length===0,'通用韧性减伤只取一次');
  E.taken(battle,null,gepard.hp*2);check(gepard.pendingPhase && gepard.hp===0,'阶段插入前应锁定已打空的血条');
  check(E.taken(battle,null,200).effective===0,'同次攻击剩余分段不得穿透换血条');
  E.flushPhases(battle);check(gepard.phase===2 && gepard.hp===gepard.maxHP && battle.foeDist===0,'杰帕德转阶段和行动距离');
  E.attack(battle);
  const pool=battle.teamShield.hp,hp=gepard.hp,hp2=guard.hp;
  check(battle.enemies.filter(e=>e.hp>0&&e.summoner===gepard.slot&&e.id===100203020).length===2,'第二阶段召唤两名银鬃炮手');
  check(near(pool,hp*.5*4/3),'两名原队员和两名召唤物共同参与第二阶段共盾');
  E.bind(battle,guard);
  const first=E.taken(battle,null,pool*.25);
  check(guard.hp===hp2 && first.hpLoss===0 && near(first.absorbed,pool*.25),'打随从先消耗共有盾');
  E.bind(battle,gepard);const last=E.taken(battle,null,battle.teamShield.hp+100);
  check(!battle.teamShield && near(last.absorbed,pool*.75) && near(last.hpLoss,100) && last.excess===0,'打另一个目标耗尽同一个盾池');
  check(near(gepard.hp,hp*.85-100) && near(guard.hp,hp2*.5) && battle.broken && guard.state.broken,'破盾自损、穿盾余量与强制击破');
  E.taken(battle,null,gepard.hp);E.flushPhases(battle);E.attack(battle);
  check(battle.enemies.filter(e=>e.hp>0&&e.summoner===gepard.slot&&e.id===100301301).length===3,'原近卫保留，第三阶段按五槽上限只增援三名尉官');
  check(gepard.phase===3 && near(battle.teamShield.hp,hp*.5*5/5),'第三阶段共盾应读取第三段专属参数和五名存活单位');
  const fake={mods:new Map([['perLayer',{props:{AllDamageReduce:.05},layers:8,layerProps:['AllDamageReduce']}],['flat',{props:{AllDamageReduce:.3},layers:4}]])};
  check(near(E.mitigation(fake).reduce((v,f)=>v*f[1],1),.6*.7),'逐层属性与恒定属性使用各自的公式');
  const fixtureActor={id:130802,side:'Front'},fixtureCfg={[fixtureActor.id]:S.defaults(S.byId(db,fixtureActor.id))};
  for(const [id,camp,rate] of [[501203002,10,.7],[403401003,17,.6]]){
    const value=S.run(db,[fixtureActor],fixtureCfg,{...field,av:65,encounter:{planes:{3:camp},nodes:{['1800/3-7/'+camp]:{slots:[{id,star:3}]}}}});
    const factors=value.logs.find(r=>r.effective>0)?.formula?.factors||[];
    check(factors.some(([n,v])=>n.includes('状态减伤')&&near(v,rate)),id+' 固有减伤进入实际角色伤害');
    check(factors.filter(([n,v])=>n==='关卡减伤'&&near(v,.3)).length===1,id+' 关卡减伤仅计算一次');
  }
  const vessels=d.monsters[403401003].skills.find(s=>s.key==='Skill01').effects.filter(x=>x[0]==='summon');
  check(vessels.length && vessels.every(x=>x[1]===403202008 && d.monsters[x[1]]),'读取整数型自定义召唤编号');
  const original=gepard.m,beforeShield=battle.teamShield.hp;
  gepard.m={...original,skills:[{...shieldSkill,steps:[['if',{$type:'UnverifiedCondition'},[['effect',1]],[['effect',2]],null]]}]};
  E.attack(battle);gepard.m=original;
  check(battle.teamShield.hp===beforeShield && battle.logs.at(-1).label.includes('UnverifiedCondition'),'未知条件应记录且同时跳过两支');
  const vessel=guard,owner=gepard,name='MMonster_W4_FireProwler_00_AllDamageReduce';
  battle.teamShield=null;owner.mods.set(name,{props:{AllDamageReduce:.05},layers:8,layerProps:['AllDamageReduce']});
  vessel.mods.set('MMonster_W4_FireProwler_01_DeathRattle',{props:{},layers:1});vessel.summoner=owner.slot;
  E.bind(battle,vessel);E.taken(battle,null,vessel.hp);E.flushPhases(battle);
  check(owner.mods.get(name).layers===7,'消灭一名有亡语的容器扣除其召唤者一层减伤');
  const pamField={...field,encounter:{planes:{3:27},nodes:{'1800/3-7/27':{slots:[{id:5014021,star:2},{id:5014021,star:2}]}}}};
  const pb={...battle,o:{...pamField},target:null,teamShield:null,enemies:[],logs:[],u:[{side:'Front'}],debuff:new Map(),implants:new Map(),statusOwners:new Map()};
  E.init(pb,E.rows(db,pamField));
  for(const e of pb.enemies){
    E.bind(pb,e);const max=e.maxHP;
    const hit=E.taken(pb,null,max*4);
    check(near(hit.effective,max)&&near(hit.excess,max*3)&&E.taken(pb,null,max).effective===0,'帕姆王同一行动锁管及溢出');
    check(near(E.remainingHP(e),2*max),'未开始的血条计入剩余总生命');
  }
  check(!E.done(pb),'所有当前血条同时打空，仍有后续阶段');
  E.flushPhases(pb);
  check(pb.enemies.every(e=>e.phase===2&&e.hp===e.maxHP&&E.readState(pb,e,'foeDist')===0)&&!pb.logs.some(x=>x.kind==='enemyInsert'),'第二阶段恢复但不插入高温');
  const pam=pb.enemies[0];E.bind(pb,pam);
  E.taken(pb,null,pam.hp);E.flushPhases(pb);
  check(pam.phase===3&&pb.enemies[1].phase===2&&pam.count===0&&!pam.lastUsed,'同 AV 下一行动独立换管，转场不占自然技能计数');
  check(pb.logs.filter(x=>x.kind==='enemyInsert'&&x.label==='高温消毒模式').length===1&&near(E.property(pam,'AllDamageReduce'),.6),'第三阶段独立插入一次，两层抗菌及常驻韧性减伤');
  check(near(E.mitigation(pam,true).reduce((a,x)=>a*x[1],1),.5),'击破后两层抗菌保留一半伤害');
  const pamSolo={...pamField,encounter:{planes:{3:27},nodes:{'1800/3-7/27':{slots:[{id:5014021,star:2}]}}}};
  const pf=E.rows(db,pamSolo),ps=pf.slots[0];
  check(pf.candidates.join(',')==='1815,1870,1885' && pf.stageGroup===1815,'标准路线第十五场有三组候选');
  const short=E.rows(db,{...field,chapterNode:'3-5',encounter:{route:2800}});
  check(short.candidates.join(',')==='1913,1922,1931' && short.stageGroup===1913,'九场路线第九场候选');
  check(E.rows(db,{...field,chapterNode:'3-6'}).stageGroup===0&&E.rows(db,{...field,chapterNode:'3-3'}).stageGroup===0,'固定与补给节点不套用递增组');
  const base=E.stats(db,{...pf,stageGroup:0},ps);
  for(const id of pf.candidates){
    const s=E.stats(db,{...pf,stageGroup:id},ps),g=d.groups[id];
    check(near(s.hp,base.hp*g[2])&&near(s.atk,base.atk*4.4)&&near(s.speed,base.speed*2)&&near(s.tough,480)&&near(s.def,base.def),'关卡组合并一次 '+id);
  }
  const investments=I.defaults(),diffCfg={...fixtureCfg,investments};
  const difficultyRun=(o=pamSolo)=>S.run(db,[fixtureActor],diffCfg,{...o,av:0});
  investments.lights[0]={id:120401,owner:fixtureActor.id,stacks:0};
  const raised=difficultyRun();
  check(raised.difficultyReport.adjusted===94&&near(raised.line[0].enemies[0].maxHP,1162.5*236.53471*117.34904*91.26),'灵魂打击者提高五级难度，取相应生命行');
  check(pf.affixCount===4 && pf.strategyCount===3 && E.rows(db,{...field,chapterNode:'1-9'}).strategyCount===1,'按路线和段位核对可选次数');
  investments.strategyQuality=['Gold','Gold','Gold'];
  const grade=difficultyRun();
  check(grade.difficultyReport.adjusted===103 && Math.abs(grade.line[0].enemies[0].baseHP*3/1e8-134.19)<.001,'空槽仅计三黄金难度');
  investments.strategies=[200101,200301,201301];
  check(near(difficultyRun().line[0].enemies[0].baseHP,grade.line[0].enemies[0].baseHP),'选中策略时不叠加品质占位');
  investments.strategies=[0,0,0];investments.portal=112;
  check(difficultyRun().difficultyReport.adjusted===94,'环境豁免也覆盖仅品质的策略');
  investments.portal=0;delete investments.strategyQuality;
  const furySetup=structuredClone(pamSolo);furySetup.encounter.nodes['1800/3-7/27'].furyCandidate=true;
  const furious=difficultyRun(furySetup);
  check(near(furious.line[0].enemies[0].baseHP,raised.line[0].enemies[0].baseHP*1.25) &&
    furious.logs.some(x=>x.kind==='enemy' && x.av===0),'手动开启关卡效果 35509002 才会强化及首波拉条');
  const snow={id:121402,side:'Front'},lockCfg={121402:{...S.defaults(S.byId(db,121402)),star:1,gear:[35030808,35030308,0],panel:{hp:1e8}},
    investments:{...I.defaults(),affixes:[1005,2002,3007,4041]}};
  const frozen=S.run(db,[snow],lockCfg,{...pamSolo,av:230,ultPolicy:'immediate'});
  const releases=frozen.logs.filter(l=>l.kind==='unlock'),locks=frozen.logs.filter(l=>l.kind==='lock');
  check(frozen.fieldClock===200 && frozen.line.at(-1).t===200 && locks.length===2 && releases.length===2 &&
    locks.every((l,i)=>near(releases[i].av-l.av,25)),'雪衣冻结倒计时，每场两次，不重叠');
  const frozenUnits=S.at(frozen.line,25).enemies;
  check(frozenUnits.length>=3 && frozenUnits.every(x=>x.foeTurns===0) && frozenUnits[1].dist===2500 && frozenUnits[2].dist===7500,'锁场期间新召唤物保留距离，场地事件照常行动');
  check(frozen.activeAffixes.join()==='4041' && frozenUnits.every(x=>{
    const normal=E.stats(db,pf,{id:x.id,star:2},89);
    return near(x.baseHP,normal.hp*1.9)&&near(x.speed,normal.speed*1.9);
  })&&near(frozen.logs.find(l=>l.kind==='incoming').formula.factors.find(([k])=>k==='敌方增伤')[1],1.9),'吸星魔王对首领与后续召唤物加成生效');
  investments.exemptLightDifficulty=true;
  check(difficultyRun().difficultyReport.adjusted===89,'泡泡狼豁免光环难度');
  investments.exemptLightDifficulty=false;
  investments.strategies=[200701,300801,151001];
  check(difficultyRun().difficultyReport.adjusted===100,'A8 金 +3 棱彩 +6 简单模式 −3');
  investments.strategies=[303601,300801,0];
  check(difficultyRun().difficultyReport.adjusted===100,'远见后的品质不继续叠加');
  const override=structuredClone(pamSolo),entry=override.encounter.nodes['1800/3-7/27'];
  entry.difficulty=80;entry.slots[0].firstHP=5000000000;
  const locked=difficultyRun(override).line[0].enemies[0];
  check(locked.difficulty===80&&locked.maxHP===5000000000&&locked.remainingHP+locked.damageTaken===15000000000,'手填最终难度和首管上限不能再乘一次');
  investments.strategies=[151101,0,0];
  const elite={...field,chapterNode:'3-5'};
  check(difficultyRun(elite).difficultyReport.adjusted===E.rows(db,elite).diff+5-4,'难度修改器对遭遇生效');
  const lowDamage=S.run(db,[fixtureActor],fixtureCfg,{...pamSolo,av:50});
  const summ=lowDamage.logs.filter(x=>x.kind==='summon'&&x.trigger==='会场秩序维持');
  check(summ.length>=2&&near(summ[0].av,5500/(pam.speed*.6)),'会场秩序维持按首领速度、初始距离召唤两台保姆');
  check(lowDamage.logs.some(x=>x.kind==='enemy'&&x.actor.includes('合金保姆')),'召出的合金保姆独立走条、出手');
  // Keep the same enemy and opening skills. Only change whether Robin acts before or after the first transition.
  const orderTeam=[131002,130902].map(id=>({id,side:'Front'}));
  const orderCfg=Object.fromEntries(orderTeam.map(x=>[x.id,S.defaults(S.byId(db,x.id))]));
  orderCfg[131002].eid=0;orderCfg[131002].panel={atk:50000};
  orderCfg.investments=I.defaults();
  // Fixed low-HP controls isolate turn-order and timing behaviour from the stage-group hypothesis.
  const orderField={...field,av:0,techniques:'off',encounter:{planes:{3:27},nodes:{'1800/3-7/27':{stageGroup:0,difficulty:20,slots:[{id:5014021,star:1}]}}}};
  const noPull=S.run(db,orderTeam,orderCfg,orderField);
  orderCfg.investments.lights[0]={id:100207,owner:130902,stacks:0};
  const laterPull=S.run(db,orderTeam,orderCfg,orderField),earlierPull=S.run(db,[...orderTeam].reverse(),orderCfg,orderField);
  const phase2=r=>r.logs.findIndex(x=>x.kind==='phase'&&x.phase===2);
  const repull=r=>r.logs.findIndex(x=>x.id===131002&&x.advance?.before===0&&x.advance.after===0&&x.advance.saved===0&&x.advance.zeroOrder>0);
  for(const r of [noPull,earlierPull]){
    const p=phase2(r),decision=r.logs.findIndex((x,i)=>i>p&&x.kind==='turnOrder');
    const skills=r.logs.map((x,i)=>x.kind==='enemy'&&x.trigger!=='OneMorePerTurn'?i:-1).filter(i=>i>=0);
    const allyTurn=r.logs.findIndex(x=>x.kind==='state'&&x.label==='自然回合开始'&&x.actor==='流萤');
    check(p>=0&&decision>p&&r.logs[decision].actor.includes('帕姆王')&&r.logs[decision].trigger.includes('首领转阶段'),'转场是最后一次归零，首领先开回合');
    check(skills.length>=2&&decision<skills[0]&&skills[1]<allyTurn,'首领同回合的两个动作应在等待的我方自然回合之前完成');
    check(r.line.at(-1).enemies[0].foeTurns===1&&r.line.at(-1).enemies[0].turns===2,'首领的一回合双动单独计数');
  }
  check(repull(noPull)===-1&&repull(earlierPull)>=0&&repull(earlierPull)<phase2(earlierPull),'先重拉我方、后转场时由首领盖过');
  const p2=phase2(laterPull),pull=repull(laterPull);
  const decision=laterPull.logs.findIndex(x=>x.id===131002&&x.kind==='turnOrder'&&x.trigger.includes('千音迭奏'));
  const finish=laterPull.logs.findIndex(x=>x.kind==='state'&&x.actor==='流萤'&&x.label==='自然');
  const p3=laterPull.logs.findIndex(x=>x.kind==='phase'&&x.phase===3),firstEnemy=laterPull.logs.findIndex(x=>x.kind==='enemy');
  check(p2>=0&&p2<pull&&pull<decision&&decision<p3&&p3<finish&&finish<firstEnemy,'后重拉的流萤先行动，第三阶段首领须等流萤当前回合完成');
  check(laterPull.logs.slice(p2,decision).some(x=>x.kind==='state'&&x.label==='终结技'&&x.actor==='知更鸟'),'就绪终结技先于新回合裁定结算');
  const order=new E.TurnOrder(),aClock={wait:0,clock:'a'},boss1={wait:0,clock:'b1'},boss2={wait:0,clock:'b2'};
  const ties=[aClock,boss1,boss2],tick={wait:0,beforeTurn:true};
  check(order.choose(ties)===aClock,'纯自然同刻保留稳定顺序');
  order.distance(boss1.clock,0,'阶段');order.distance(boss2.clock,0,'阶段');
  check(order.choose(ties)===boss2,'两个首领依次转场，最后归零者优先');
  order.distance(boss1.clock,0,'重拉');
  check(order.choose(ties)===boss1&&order.choose([...ties,tick])===tick,'零位重拉更新顺位，已到期的无回合事件仍先结算');
  order.distance(boss1.clock,500,'退出零位');
  check(order.choose([aClock,{...boss1,wait:5},boss2])===boss2,'未到零位的拉条不抢回合');
  const ffTeam=[{id:131002,side:'Front'},{id:132102,side:'Back'}];
  const timingCfg=Object.fromEntries(ffTeam.map(x=>[x.id,S.defaults(S.byId(db,x.id))]));
  timingCfg[131002].eid=0;timingCfg[131002].panel={atk:14000};timingCfg.investments=I.defaults();
  const tie=S.run(db,ffTeam,timingCfg,{...orderField,av:140,ultPolicy:'quick',encounter:{planes:{3:27},nodes:{'1800/3-7/27':{stageGroup:0,difficulty:40,slots:[{id:5014021,star:1}]}}}});
  check(tie.victory && near(tie.total,tie.search.immediate) && tie.line.at(-1).t<tie.search.immediateClear-1,'有效伤害相同时应保留更早清场的时序');
  const ffCfg=Object.fromEntries(ffTeam.map(x=>[x.id,S.defaults(S.byId(db,x.id))]));ffCfg[131002].star=3;
  const ff=S.run(db,ffTeam,ffCfg,{enemyMode:'dummy',av:5,ultPolicy:'immediate'}).logs.filter(x=>x.id===131002);
  const ultHits=ff.filter(x=>x.kind==='ult'),after=ff.filter(x=>x.label==='超击破 · 超新星过载');
  check(ultHits.length===2&&near(ultHits[0].formula.baseParts[1][1],.4)&&near(ultHits[1].formula.baseParts[1][1],.6)
    &&after.length===1&&ff.indexOf(after[0])>ff.indexOf(ultHits[1])&&near(after[0].formula.baseParts.at(-1)[1],1.2),'流萤三星终结技两段直伤，攻后只转化一次专属倍率');
  const splitTeam=[...ffTeam,{id:604202,side:'Back'}],splitConfig=Object.fromEntries(splitTeam.map(x=>[x.id,S.defaults(S.byId(db,x.id))]));
  splitConfig[132102].eid=1;splitConfig[131002].eid=2;
  const splitScene={...field,av:90,encounter:setup(Array.from({length:3},()=>({id:100402301,star:4})),65)};
  splitScene.encounter.nodes['1800/3-7/2'].stageGroup=0;
  // The ability's explicit ByCheckCustomValueBool branch skips reinforcement.
  // Use a cloned test-only tag for the fixed three-target split coefficients;
  // also check the real unmodified roster with both starting summons.
  const reinforced=S.run(db,splitTeam,splitConfig,splitScene);
  check(new Set(reinforced.logs.filter(x=>x.av===0&&x.id===131002&&x.kind==='maze'&&x.amount>0).map(x=>x.slot)).size===5,
    '三个首领和两名召唤物均应被开场秘技命中');
  const isolated={...db,encounters:{...d,monsters:{...d.monsters,100402301:{...enemy,tags:[...enemy.tags,-491441018]}}}};
  const multi=S.run(isolated,splitTeam,splitConfig,splitScene),m=multi.logs;
  const opening=m.filter(x=>x.av===0 && x.id===131002 && x.kind==='maze' && x.amount>0);
  check(new Set(opening.map(x=>x.slot)).size===3,'流萤开场秘技全体命中');
  const flowers=m.filter(x=>x.av===0 && x.id===132102 && x.kind==='ult');
  check(new Set(flowers.map(x=>x.slot)).size===3 && flowers.every(x=>near(x.formula.baseParts.at(-1)[1],1/3)),'后台大丽花终结技按存活数均分');
  const stance=m.filter(x=>x.av===0 && x.kind==='stance');
  check(stance.length===3 && new Set(stance.map(x=>x.trigger)).size===3,'星魂一首次削韧应逐目标计数');
  const followEnd=m.findIndex(x=>x.actor==='大丽花' && x.kind==='state' && x.label==='追加追击');
  const segments=m.slice(m[followEnd].auditStart,followEnd);
  const own=segments.filter(x=>x.label==='超击破 · 大丽花追击'),talent=segments.filter(x=>x.label==='超击破 · 大丽花天赋');
  check(own.length===5 && new Set(own.map(x=>x.slot)).size===talent.length,'结界内逐段转化，攻后逐目标汇总');
  for(const x of talent)check(near(x.formula.baseParts[2][1],own.filter(v=>v.slot===x.slot).reduce((s,v)=>s+v.formula.baseParts[2][1],0)),'弹射每段与攻后削韧应守恒');
  const ultEnd=m.findIndex(x=>x.actor==='流萤'&&x.kind==='state'&&x.label==='终结技');
  check(ultEnd>=0&&!m.slice(m[ultEnd].auditStart,ultEnd).some(x=>x.kind==='extra'),'流萤星魂二不由终结技触发');
  const firstRecord=m.findIndex(x=>x.label==='帕姆王记录释放'),source=m.slice(0,firstRecord).filter(x=>x.kind!=='true'&&x.effective!=null);
  check(firstRecord>0 && source.some(x=>x.excess>1) && near(source.reduce((s,v)=>s+v.effective,0),m[firstRecord].formula.baseParts[0][1]),'我方帕姆王排除溢出与来伤');
  check(m.slice(firstRecord,firstRecord+3).every(x=>x.label==='帕姆王记录释放'&&near(x.formula.baseParts.at(-1)[1],1/3)),'我方帕姆王三目标分摊记录');
  const jing={id:121202,side:'Front'},jingCfg={[jing.id]:S.defaults(S.byId(db,jing.id))};
  for(const [camp,id,frozen] of [[1,100401201,false],[2,100402301,true]]){
    const r=S.run(db,[jing],jingCfg,{...field,av:50,hitMode:'success',encounter:{planes:{3:camp},nodes:{['1800/3-7/'+camp]:{slots:[{id,star:3}]}}}});
    check(r.logs.some(x=>x.label==='秘技冻结')===frozen,'符合条件时成功仍应尊重目标冻结免疫 '+id);
  }
  let invalid=false;try{run({...field,encounter:setup([{id:202401012,star:1}])});}catch{invalid=true;}check(invalid,'禁止跨系列');
  const actor=[team[0]],cfg={[ids[0]]:S.defaults(S.byId(db,ids[0]))};cfg.investments=I.defaults();cfg.investments.strategies[0]=332001;
  cfg[ids[0]].gear=[47030101,35030107,35030808];
  const branches=I.equipmentCases(db,actor,cfg);check(branches.length===3,'三件可升级装备应产生三个方案');
  for(const c of branches){const eff=I.resolveEquipment(db,actor,cfg,c.path).cfg;check(eff[ids[0]].gear.filter(id=>db.gear[id].cat==='Radiant').length===1,'升级结果');}
  cfg.investments=I.defaults();cfg[ids[0]].gear=[35030404,0,0];const large=I.equipmentCases(db,actor,cfg);
  check(large.length===6,'大于五种应短路枚举');check(I.resolveEquipment(db,actor,cfg,large[4].path).cfg[ids[0]].gear.every(Boolean),'骰子应实际填满空槽');
  check(cfg[ids[0]].gear.filter(Boolean).length===1,'战前物品被修改');
  const cheap=db.roles.filter(x=>x.cost===1).slice(0,3),cheapTeam=cheap.map(r=>({id:r.id,side:'Front'}));
  const cheapCfg=Object.fromEntries(cheap.map(r=>[r.id,{...S.defaults(r),star:1}]));
  cheapCfg.investments=I.defaults();cheapCfg.investments.strategies[0]=201601;
  const upgrades=I.equipmentCases(db,cheapTeam,cheapCfg);check(upgrades.length===3,'三个一费角色应各有一个晋升方案');
  check(upgrades.every(c=>c.path.length===1),'每次晋升只抽取一次目标');
  for(const size of [4,5,6]){
    const roster=db.roles.filter(x=>x.cost===1).slice(0,size);
    const team=roster.map(x=>({id:x.id,side:'Front'}));
    const cfg=Object.fromEntries(roster.map(r=>[r.id,{...S.defaults(r),star:1}]));
    cfg.scriptGear=[];cfg.menuTemplate=0;cfg.investments=I.defaults();cfg.investments.strategies[0]=201601;
    check(I.equipmentCases(db,team,cfg).length===size,size+' 个备选角色的方案阈值');
  }
  for(const [trait,name] of [[100802,'本局剧本'],[101202,'今日菜单']]){
    const team=db.roles.filter(x=>x.traits.includes(trait)).slice(0,2).map(x=>({id:x.id,side:'Front'}));
    const cfg=Object.fromEntries(team.map(x=>[x.id,S.defaults(S.byId(db,x.id))]));
    const result=I.resolveEquipment(db,team,cfg,[]);
    const prompt=result.prompts.find(x=>x.label.includes(name));
    check(prompt?.options.length===20,name+' 的二十份本季模板');
    check(I.equipmentCases(db,team,cfg).length===6,name+' 应进入选择框');
  }
  return {direct:new Set(Object.values(d.camps).flatMap(c=>c.ids)).size,instances:Object.keys(d.monsters).length,skips:r.skips.slice(0,2),branches:branches.length,cutoff:cutoff.line.at(-1).t};
}
if(typeof module!=='undefined')console.log(verifyEncounter(require('./model'),require('./catalog.json'),require('./investments'),require('./encounters')));
