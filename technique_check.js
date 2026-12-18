function verifyOpeningTechniques(S,db){
  const ok=(value,message)=>{if(!value)throw Error(message);};
  const close=(a,b)=>Math.abs(a-b)<1e-8*Math.max(1,Math.abs(b));
  function run(formation,opts={},build={}){
    const rs=formation.map(([aid])=>db.roles.find(r=>r.aid===aid));
    const team=rs.map((r,i)=>({id:r.id,side:formation[i][1]||"Front"}));
    const cfg=Object.fromEntries(rs.map(r=>[r.id,{...S.defaults(r),policy:"basic",...build[r.aid]}]));
    return S.run(db,team,cfg,{av:0,dummyAttack:"none",...opts});
  }
  const entries=(r,aid)=>r.logs.filter(x=>x.id===aid*100+2 && x.kind==="maze" && x.label.startsWith("进场秘技") && !x.amount);
  const inserted=r=>r.logs.filter(x=>x.label.startsWith("秘技插入战技"));
  const state=(r,aid)=>r.line[0].units[aid*100+2];
  const duo=[[1103],[1412]];
  const on=run(duo,{av:80}),off=run(duo,{av:80,techniques:"off"});
  const first=(r,aid)=>r.logs.find(x=>x.id===aid*100+2 && x.label.startsWith("自然 · ")).av;
  ok(inserted(on).length===1 && inserted(on)[0].av===0 && inserted(on)[0].label.endsWith("希露瓦"),"军功目标或释放次数");
  ok(inserted(off).length===0 && !inserted(run([[1103],[1412,"Back"]])).length,"关闭／后台仍释放");
  ok(on.line[0].sp===off.line[0].sp && state(on,1412).turns===0 && state(on,1412).distance===10000,"免费战技占用战技点或自然行动");
  ok(state(on,1103).atk>state(off,1103).atk && first(on,1103)<first(off,1103),"军功加攻、加速未传到队友");
  ok(close(first(on,1103),10000/state(on,1103).actionSpeed),"首动距离");
  ok(inserted(run(duo,{mazeLeader:141202}))[0].label.endsWith("刻律德菈"),"显式队长标记");
  ok(inserted(run([[1412]]))[0].label.endsWith("刻律德菈"),"单前台队长标记");
  for(const aid of [1414,1502,1510])ok(inserted(run([[aid],[1103]])).filter(x=>x.id===aid*100+2).length===1,"插入战技 "+aid);
  for(const [left,right] of [[1103,1310],[1310,1103],[1218,1403]]){
    const z=run([[left],[right]]);
    ok(entries(z,left).length>0,"左侧秘技 "+left);
    ok(Boolean(entries(z,right).length)===(right===1403),"攻击互斥或独立增益 "+right);
  }
  for(const pair of [[1218,1410],[1410,1218]]){
    const z=run(pair.map(a=>[a]));ok(entries(z,pair[0]).length && !entries(z,pair[1]).length,"领域交换站位");
  }
  const fly=run([[1310]]);
  ok(entries(fly,1310).map(e=>e.trigger).join(",")==="入战优先级 -80,入战优先级 -60","流萤先植弱后攻击");
  ok(fly.logs.some(e=>e.kind==="maze" && e.amount>0 && e.formula?.baseParts?.length),"秘技伤害缺少代入数值");
  ok(!entries(run([[1103],[1310,"Back"]]),1310).length,"后台触发开战秘技");
  ok(!run([[1415]]).logs.some(x=>x.av===0 && x.amount>0),"昔涟开场生命比例伤害");
  for(const r of db.roles.filter(r=>r.technique)){
    const z=S.run(db,[{id:r.id,side:"Front"}],{[r.id]:S.defaults(r)},{av:5});
    ok(z.logs.some(x=>x.kind==="maze") && Number.isFinite(z.total),"未运行秘技 "+r.id);
  }
  return {catalogue:db.roles.filter(r=>r.technique).length,firstOn:first(on,1103),firstOff:first(off,1103)};
}
if(typeof module!=="undefined" && require.main===module)console.log(verifyOpeningTechniques(require("./model.js"),require("./catalog.json")));
