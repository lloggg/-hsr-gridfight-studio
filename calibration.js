(() => {
  const current=JSON.parse($("calibrationData").textContent);
  const archive=JSON.parse($("archivedData").textContent).map(x=>({
    ...x,group:"v0.2.0 归档",current:"【旧版口径】"+x.current,archived:true
  }));
  const index=new Map([...archive,...current].map(x=>[x.id,x]));
  let items=current;
  const key="gridfight-calibration-4.7-v1";
  const fields={conditions:"复现条件与行动值",observed:"实测值或规则（含单位）",evidence:"证据出处／录像时间点",conclusion:"与模型的差异或结论"};
  const stages=["未填写","采集中","待复核","已复核"];
  let records={},selected,offset=0,matches=[],storageBlocked=false;
  function note(s){$("calNotice").textContent=s;}
  function valid(records){
    if(!records || typeof records!=="object" || Array.isArray(records))throw Error("记录格式无效。");
    for(const [id,v] of Object.entries(records)){
      if(!index.has(id))throw Error("此版本没有条目 "+id);
      if(!v || typeof v!=="object" || !stages.includes(v.status) || Object.keys(v).some(k=>k!=="status"&&!Object.hasOwn(fields,k)) || Object.keys(fields).some(k=>v[k]!=null && typeof v[k]!=="string"))throw Error("填写字段无效："+id);
    }
    return records;
  }
  try{records=valid(JSON.parse(localStorage.getItem(key)||"{}"));}catch{storageBlocked=true;note("本地记录无法读取。请先导出新填写的 JSON，以免遗失。");}
  function save(){
    if(storageBlocked)return;
    try{localStorage.setItem(key,JSON.stringify(records));note("已保存在本机");}
    catch{note("本机保存失败，请立即导出 JSON 备份。");}
  }
  const status=id=>records[id]?.status||stages[0];
  const level=["","优先实测","逐项复核","范围与来源"];
  const options=list=>list.map(x=>option(x,x,false)).join("");
  function refreshArchive(){
    const previous=$("calGroup").value;
    items=current.concat(archive.filter(x=>Object.hasOwn(records,x.id) && index.get(x.id)===x));
    $("calGroup").innerHTML='<option value="">全部分类</option>'+options([...new Set(items.map(x=>x.group))]);
    $("calGroup").value=previous;
  }
  refreshArchive();
  $("calState").innerHTML='<option value="">全部进度</option>'+options(stages);
  function detail(){
    const x=index.get(selected);
    if(!x){$("calDetail").innerHTML="<p>没有符合条件的条目。</p>";return;}
    const rec=records[x.id]||{};
    $("calDetail").innerHTML='<div class="secttitle"><h3>'+esc(x.title)+'</h3><button id="calBook">查核验手册</button></div><p class="subtle">'+esc(level[x.level]+" · "+x.group+" · "+x.id)+'</p><h4>当前计算口径</h4><p>'+esc(x.current)+'</p><h4>需要核实</h4><p>'+esc(x.ask)+'</p>'+
      '<label>核验进度<select data-answer="status">'+opts(stages.map(s=>[s,s]),status(x.id))+'</select></label>'+
      Object.entries(fields).map(([k,label])=>'<label>'+label+'<textarea rows="2" data-answer="'+k+'">'+esc(rec[k]||"")+'</textarea></label>').join("");
    $("calBook").onclick=()=>openBook(x.ref);
  }
  function list(){
    const query=$("calSearch").value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    matches=items.filter(x=>(!$("calGroup").value || x.group===$("calGroup").value) && (!$("calLevel").value || x.level===+$("calLevel").value) && (!$("calState").value || status(x.id)===$("calState").value) && query.every(w=>(x.title+" "+x.id+" "+x.current+" "+x.ask+" "+Object.values(records[x.id]||{}).join(" ")).toLowerCase().includes(w)));
    offset=Math.max(0,Math.min(offset,Math.ceil(matches.length/30)-1));
    const slice=matches.slice(offset*30,offset*30+30);
    if(!slice.some(x=>x.id===selected))selected=slice[0]?.id;
    const oldCount=items.length-current.length;
    $("calCount").textContent="本版 "+current.length+" 项 · 已复核 "+current.filter(x=>status(x.id)==="已复核").length+" 项"+
      (oldCount?" · 另有 v0.2.0 归档 "+oldCount+" 项":"")+" · 筛选结果 "+matches.length+" 项";
    $("calList").innerHTML=slice.map(x=>'<button data-cal="'+esc(x.id)+'" aria-pressed="'+(x.id===selected)+'"><small>'+esc(level[x.level]+" · "+status(x.id))+'</small>'+esc(x.title)+'</button>').join("");
    $("calPage").textContent=(matches.length?offset+1:0)+" / "+Math.ceil(matches.length/30);
    $("calPrev").disabled=!offset;$("calNext").disabled=(offset+1)*30>=matches.length;
    detail();
  }
  $("calSearch").oninput=()=>{offset=0;list();};
  for(const id of ["calGroup","calLevel","calState"])$(id).onchange=()=>{offset=0;list();};
  $("calPrev").onclick=()=>{offset--;list();};$("calNext").onclick=()=>{offset++;list();};
  $("calList").onclick=e=>{const b=e.target.closest("[data-cal]");if(b){selected=b.dataset.cal;list();}};
  $("calDetail").oninput=e=>{
    const k=e.target.dataset.answer;if(!k)return;
    const rec=records[selected]??={status:stages[0]};
    rec[k]=e.target.value;
    if(k!=="status" && rec.status===stages[0] && rec[k].trim())rec.status="采集中";
    if(k!=="status")$("calDetail").querySelector("select").value=rec.status;
    save();
    const b=$("calList").querySelector('[aria-pressed="true"] small');
    if(b)b.textContent=level[index.get(selected).level]+" · "+rec.status;
    if(k==="status")list();
  };
  $("calExport").onclick=()=>download("入画奇航-校准记录.json",JSON.stringify({format:"gridfight-calibration",version:1,season:"4.7",records},null,2),"application/json");
  $("calLoad").onclick=()=>$("calFile").click();
  $("calFile").onchange=async e=>{
    try{
      const f=e.target.files[0];if(!f)return;
      const data=JSON.parse((await f.text()).replace(/^\uFEFF/,""));
      if(data.format!=="gridfight-calibration" || data.version!==1 || data.season!=="4.7")throw Error("请选择本赛季的校准记录 JSON。");
      const incoming=valid(data.records),clashes=Object.keys(incoming).filter(id=>records[id] && JSON.stringify(records[id])!==JSON.stringify(incoming[id]));
      if(clashes.length && !confirm("导入将替换 "+clashes.length+" 条已有填写。继续导入？"))return;
      records={...records,...incoming};storageBlocked=false;save();refreshArchive();list();
    }catch(err){note("导入失败。"+err.message);}finally{e.target.value="";}
  };
  $("calMarkdown").onclick=()=>{
    const lines=["# 入画奇航 4.7 待校准清单","",items.length+" 项。填写内容供复核，计算公式需经修订后生效。"];
    for(const x of items){const r=records[x.id]||{};lines.push("","## "+x.title,"",level[x.level]+" · "+x.group+" · "+x.id+" · "+status(x.id),"","当前口径："+x.current,"","核实问题："+x.ask,"",...Object.entries(fields).map(([k,v])=>"- "+v+"："+(r[k]||"________")));}
    download("入画奇航-完整待校准清单.md",lines.join("\n"),"text/markdown;charset=utf-8");
  };
  list();
})();
