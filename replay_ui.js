// Keep the sequence of actions at one AV separate from the curve's final snapshot.
function packetAmounts(x){
  const incoming=x.kind==="incoming";
  const formula=incoming?0:x.amount;
  return {formula,total:x.effective??formula,incoming:incoming?x.amount:0};
}
const replayIndexes=new WeakMap();
function replayIndex(result){
  if(replayIndexes.has(result))return replayIndexes.get(result);
  const logs=result.logs,ends=new Map(),frames=[];
  for(const [i,x] of logs.entries()){
    if(x.auditStart!=null)ends.set(x.auditStart,i);
    if(x.actionEnd!=null)ends.set(i,x.actionEnd);
  }
  let cumulative=0,frame;
  for(let start=0;start<logs.length;){
    const head=logs[start];
    let end=ends.get(start)??start;
    // Opening techniques can run before the first audited action.
    if(head.kind==="maze" && !head.amount && !ends.has(start)){
      while(end+1<logs.length && !ends.has(end+1)){
        const next=logs[end+1];
        if(!next.amount || next.id!==head.id || next.kind==="incoming")break;
        end++;
      }
    }
    const audited=logs[end].auditStart===start;
    const title=audited?logs[end]:head;
    for(let i=start;i<=end;){
      const av=logs[i].av;
      if(!frame || frame.av!==av){
        frame={av,groups:[],formula:0,total:0,hpLoss:0,absorbed:0,excess:0,incoming:0};
        frames.push(frame);
      }
      const group={start:i,actor:title.actor,label:title.label+(i!==start?" · 续":""),total:0,incoming:0,notes:[],kind:title.kind};
      while(i<=end && logs[i].av===av){
        const x=logs[i++],p=packetAmounts(x);
        group.total+=p.total;group.incoming+=p.incoming;
        frame.formula+=p.formula;frame.total+=p.total;frame.incoming+=p.incoming;
        frame.hpLoss+=x.hpLoss||0;frame.absorbed+=x.absorbed||0;frame.excess+=x.excess||0;
        cumulative+=p.total;
        if(x.phaseEnd)group.notes.push("第 "+x.phase+" 管耗尽 · "+x.label);
        if(x.kind==="phase" || x.kind==="enemyInsert")group.notes.push((x.kind==="enemyInsert"?"转场插入 · ":"")+x.label+" · "+x.actor);
        if(x.kind==="enemy" && x.trigger!=="OneMorePerTurn"){group.kind="enemy";group.notes.push(x.label);}
        if(x.kind==="turnOrder" || x.kind==="penalty")group.notes.push(x.trigger);
        if(x.kind==="pending" || x.kind==="openingPending" || x.kind==="enemy"&&x.trigger.includes("待核"))group.pending=true;
      }
      group.end=i-1;group.cumulative=frame.cumulative=cumulative;
      frame.groups.push(group);
    }
    start=end+1;
  }
  replayIndexes.set(result,frames);
  return frames;
}
function replayResult(){return results[+$("replayBuild").value];}
function openReplay(build,logIndex){
  const valid=state.builds.map((b,i)=>[i,b.name]).filter(([i])=>results[i].logs?.length);
  if(!valid.length)return;
  $("replayBuild").innerHTML=opts(valid,build);
  $("replayDialog").showModal();
  chooseReplayTime(replayResult().logs[logIndex]?.av??(hitSeries?0:cursor),logIndex);
}
function chooseReplayTime(av,logIndex){
  const frames=replayIndex(replayResult());
  let selected=0;
  const items=frames.map((f,i)=>{
    if(f.av<=av)selected=i;
    return [i,number(f.av,8)+" AV · "+f.groups.length+" 项"];
  });
  $("replayTime").innerHTML=opts(items,selected);
  renderReplay(logIndex);
}
function renderShare(f){
  const track=$("shareTrack"),label=$("shareLabel");
  $("replayShare").hidden=f.total<=0;
  track.replaceChildren();
  if(!f.total)return;
  let peak=0,largest="",color=0;
  for(const [j,g] of f.groups.entries()){
    if(!g.total)continue;
    const btn=document.createElement("button");
    const share=g.total/f.total*100;
    btn.title="第 "+(j+1)+" 项 · "+g.actor+" · "+g.label+"　"+number(g.total,2)+"（"+number(share,2)+"%）";
    btn.setAttribute("aria-label",btn.title);
    btn.dataset.jump=j;
    btn.style.flex=share+" 1 0%";
    btn.style.background=colors[color++%colors.length];
    if(g.total>peak){largest=btn.title;peak=g.total;}
    track.append(btn);
  }
  const reset=()=>label.textContent="此刻伤害占比 · 点击色块定位　｜　最高为"+largest;
  track.onpointerover=track.onfocusin=e=>{if(e.target.title)label.textContent=e.target.title;};
  track.onpointerleave=track.onfocusout=reset;
  reset();
}
$("shareTrack").onclick=e=>{
  const j=e.target.dataset.jump;
  if(j!=null)locateGroup(+j);
};
function renderReplay(logIndex){
  const r=replayResult(),frames=replayIndex(r),index=+$("replayTime").value,f=frames[index];
  $("replayTime").dataset.av=f.av;
  $("replayPrev").disabled=index===0;
  $("replayNext").disabled=index===frames.length-1;
  const stats=[["此刻队伤",f.total],["累计队伤",f.cumulative]];
  if(r.enemyMode==="encounter")stats.push(["此刻扣血",f.hpLoss],["共有盾吸收",f.absorbed],["溢出与免死",f.excess],["此刻公式伤害",f.formula],["敌方来伤",f.incoming]);
  $("replayStats").innerHTML=stats.map(([k,v])=>'<span title="'+number(v,6)+'">'+k+'<b>'+(v>=1e9 || innerWidth<580?compact(v):number(v,1))+'</b></span>').join("");
  renderShare(f);
  const body=$("replayBody");
  body.innerHTML=f.groups.map((g,j)=>{
    const style=g.kind==="enemy"?"foe":g.kind==="turnOrder"?"ruling":"";
    const notes=g.notes.map(esc).join(" → ")+(g.pending?"　含待核分支":"");
    return '<details class="'+style+'" data-group="'+j+'"><summary><span>▸ '+(j+1)+'</span><span>'+
      esc(g.actor)+" · "+esc(g.label)+(notes?'<small><strong>'+notes+'</strong></small>':'')+
      '</span><span class="r-amount">'+(g.total?"+"+number(g.total,2):"—")+
      '<small>'+(g.incoming?"来伤 "+compact(g.incoming)+" · ":"")+'累计 '+compact(g.cumulative)+'</small></span></summary></details>';
  }).join("");
  body.scrollTop=0;
  if(logIndex!=null){
    const j=f.groups.findIndex(g=>logIndex>=g.start && logIndex<=g.end);
    if(j>=0)locateGroup(j,logIndex);
  }
}
function locateGroup(j,logIndex){
  const body=$("replayBody"),d=body.children[j];
  body.querySelector(".focus")?.classList.remove("focus");
  body.querySelector(".selected")?.classList.remove("selected");
  $("shareTrack").querySelector("[aria-pressed]")?.removeAttribute("aria-pressed");
  $("shareTrack").querySelector('[data-jump="'+j+'"]')?.setAttribute("aria-pressed","true");
  fillReplayGroup(d);
  d.open=true;
  d.classList.add("selected");
  const line=logIndex!=null?d.querySelector('[data-event="'+logIndex+'"]'):d.firstElementChild;
  if(logIndex!=null)line.classList.add("focus");
  line.scrollIntoView({block:logIndex!=null?"center":"start"});
}
function fillReplayGroup(d){
  if(d.children.length>1)return;
  const r=replayResult(),f=replayIndex(r)[+$("replayTime").value],g=f.groups[+d.dataset.group];
  let rows="",hp=0,absorbed=0,excess=0;
  for(let i=g.start;i<=g.end;i++){
    const x=r.logs[i],p=packetAmounts(x);
    hp+=x.hpLoss||0;absorbed+=x.absorbed||0;excess+=x.excess||0;
    const action=x.kind==="state"?"数值变化":x.kind==="incoming"?"来伤 "+number(p.incoming,2):
      x.amount?"+"+number(p.total,2):x.advance?"拉条明细":x.speedChange?"变速明细":"明细";
    const canOpen=canInspect(x);
    const note=[x.actor,x.label,x.trigger,x.target && x.target+" 第 "+x.phase+" 管",x.phaseEnd && "该管耗尽",x.excess && "未计入 "+number(x.excess,2)].filter(Boolean).join(" · ");
    rows+='<div class="r-event" data-event="'+i+'"><span>#'+(i+1)+'　'+esc(note)+'</span>'+
      (canOpen?'<button data-packet="'+i+'">'+action+' ›</button>':x.amount?number(p.total,2):"")+'</div>';
  }
  if(r.enemyMode==="encounter" && (g.total || excess)){
    rows='<div class="r-tally">本项扣血 '+number(hp,2)+'　吸盾 '+number(absorbed,2)+'　溢出与免死 '+number(excess,2)+'　公式伤害 '+number(g.total+excess,2)+'</div>'+rows;
  }
  d.insertAdjacentHTML("beforeend",rows);
}
$("replayBody").addEventListener("toggle",e=>{
  if(e.target.open && e.target.dataset.group!=null)fillReplayGroup(e.target);
},true);
$("replayBody").onclick=e=>{
  if(e.target.dataset.packet!=null)packetDetail(replayResult().logs[+e.target.dataset.packet]);
};
$("openReplay").onclick=()=>openReplay(active,hitSeries?.[active]?.[hitCursor]?.index);
$("closeReplay").onclick=()=>$("replayDialog").close();
$("replayBuild").onchange=()=>chooseReplayTime(+$("replayTime").dataset.av);
$("replayTime").onchange=()=>renderReplay();
$("replayPrev").onclick=()=>{$("replayTime").selectedIndex--;renderReplay();};
$("replayNext").onclick=()=>{$("replayTime").selectedIndex++;renderReplay();};
