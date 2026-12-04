/* Original avatar kits used when a back-empowered unit occupies the front line. */
const FrontTraces=(()=>{
  const trace=(u,n)=>u.r.trial.talents["Point0"+n]?.params||[];
  const skill=(u,k)=>u.modes[k]?.params||[];
  const live=(u,k)=>u.turns<(u[k]||0);
  const front=b=>b.u.filter(v=>v.side==="Front");
  const target=(b,u)=>b.chosen.get(u.id)||b.supportTarget(u)||u;
  function energy(u,n,fixed=false){
    if(u && ![1220,1308,1407,1408,1415,1506,1511].includes(u.aid))
      u.energy=Math.min(u.maxSP,u.energy+n*(fixed?1:u.panel.err||1));
  }
  function heal(b,u,v,value){
    if(!v)return;
    const before=v.hpFraction??1;
    const low=u.aid===1105 && before<=skill(u,"SkillP01")[0]?skill(u,"SkillP01")[1]:0;
    const amount=value*(1+(u.panel.healAmp||0)+low);
    b.heal(u,v,amount);
    if(u.aid===1211 && amount>(1-before)*v.panel.hp)v.bailuUntil=v.turns+trace(u,6)[1];
  }
  function nativeArcana(b,u,layers){
    if(!layers)return;
    let gained=layers*(1+b.rank(u,6,0));
    if(b.debuff.has("揭露")){
      const rate=skill(u,"Skill03")[3];
      for(let i=0;i<layers;i++){
        b.skillRng=(Math.imul(1664525,b.skillRng)+1013904223)>>>0;
        if(b.skillRng/4294967296<rate)gained++;
      }
    }
    b.swanArc+=gained;
    b.swanSnap=[u.panel.atk,u.panel.front];
    b.dotVersion++;
  }
  function open(b){
    for(const u of b.native.values()){
      if(u.aid===1217){energy(u,trace(u,6)[0],true);u.wardUntil=trace(u,6)[1];}
      if(u.aid===1307){
        const t=trace(u,7);
        b.swanArc=0;
        if(b.chance(u,t[0]))nativeArcana(b,u,t[1]);
        if(u.cfg.eid>=2 && b.chance(u,b.rank(u,2,0)))nativeArcana(b,u,b.rank(u,2,1));
        if(b.chance(u,1))b.setStatus(u,"天鹅减防",t[2]);
      }
      if(u.aid===1504){u.greed=0;u.charges=skill(u,"SkillP01")[0];}
      if(u.aid===1314)u.pawns=trace(u,6)[1];
      if(u.aid===1503)u.pearlEnergy=true;
    }
    b.panels();
  }
  function start(b,actor){
    if(actor.nativeFront && actor.aid===1406)actor.cipherFollow=false;
    const jade=b.native.get(1314);
    if(jade && actor===jade.debtor && live(jade,"debtUntil"))jade.pawns=Math.min(skill(jade,"SkillP01")[1],jade.pawns+trace(jade,6)[0]);
    const nat=b.native.get(1105),hh=b.native.get(1217),pearl=b.native.get(1503);
    if(nat && actor.hotTicks>0){actor.hotTicks--;heal(b,nat,actor,nat.panel.hp*skill(nat,"Skill02")[1]+skill(nat,"Skill02")[4]);}
    if(hh && live(hh,"wardUntil") && actor.side==="Front")wardHeal(b,hh,actor);
    if(pearl && actor.side==="Front"){
      if(pearl===actor)pearl.turnEcho=0;
      const t=trace(pearl,7),n=Math.min(t[0],t[1]-(pearl.turnEcho||0));
      pearl.inkEcho=Math.min(skill(pearl,"SkillP01")[2],(pearl.inkEcho||0)+n);pearl.turnEcho=(pearl.turnEcho||0)+n;
    }
  }
  function wardHeal(b,u,v){
    const a=skill(u,"SkillP01"),amt=u.panel.hp*a[2]+a[4];
    const targets=front(b),low=targets.reduce((x,y)=>(y.hpFraction??1)<(x.hpFraction??1)?y:x,v);
    for(const ally of [v,low,...targets.filter(x=>(x.hpFraction??1)<=a[5])])heal(b,u,ally,amt);
    energy(u,trace(u,8)[0]);
  }
  function struck(b,u){
    const bailu=b.native.get(1211);
    if(bailu && live(u,"invigorated") && u.invigorateHits>0){
      u.invigorateHits--;const p=skill(bailu,"SkillP01");heal(b,bailu,u,bailu.panel.hp*p[0]+p[1]);
    }
  }
  function stat(u,key,panel,value){
    u.stat[key]=(u.stat[key]||0)+value;
    u.panel[panel]+=value;
  }
  function speedBonus(b,v,st){
    const jade=b.native.get(1314),march=b.native.get(1224),cer=b.native.get(1412);
    let speed=0;
    if(march?.master===v)speed+=(v.base.Speed+(st.BaseSpeed||0))*skill(march,"Skill02")[0];
    if(jade?.debtor===v && jade!==v && live(jade,"debtUntil"))speed+=skill(jade,"Skill02")[0];
    if(cer && live(v,"conquest"))speed+=trace(cer,8)[1];
    return speed;
  }
  function panels(b){
    const allies=b.u,sw=b.native.get(1307),fu=b.native.get(1208),hh=b.native.get(1217);
    const jade=b.native.get(1314),march=b.native.get(1224),hanya=b.native.get(1215),cer=b.native.get(1412);
    const pearl=b.native.get(1503),yao=b.native.get(1502),ranger=b.native.get(1504),cipher=b.native.get(1406);
    const warder=b.native.get(1414),bailu=b.native.get(1211);
    const fuHP=fu?.panel.hp||0,swBonus=sw?Math.min(trace(sw,8)[1],sw.panel.ehr*trace(sw,8)[0]):0;
    if(yao){
      const t=trace(yao,6),p=yao.panel;
      if(p.speed>=t[0])p.elation+=t[1]+Math.floor(Math.min(t[4],p.speed-t[0])/t[2])*t[3];
      p.cd+=trace(yao,7)[3];if(!live(yao,"fieldEnd"))yao.joyField=false;
    }
    const field=yao?.joyField?yao.panel.elation*skill(yao,"Skill02")[1]:0;
    if(pearl){const t=trace(pearl,6),p=pearl.panel;
      if(p.def>=t[0])p.elation+=t[1]+Math.floor(Math.min(t[4],p.def-t[0])/t[2])*t[3];}
    for(const v of allies){
      const p=v.panel;
      if(fu){p.reduction+=skill(fu,"SkillP01")[0];if(live(fu,"matrix")){p.hp+=fuHP*skill(fu,"Skill02")[3];p.crit+=skill(fu,"Skill02")[4];}}
      if(bailu && live(v,"bailuUntil"))p.hp+=v.base.HP*trace(bailu,6)[0];
      if(bailu && live(v,"invigorated"))p.reduction+=trace(bailu,8)[0];
      if(hh && live(v,"divineBuff"))p.atk+=v.base.Attack*(skill(hh,"Skill03")[1]+(v.maxSP>=trace(hh,7)[1]?trace(hh,7)[2]:0));
      if(sw)stat(v,"AllDamageTypeAddedRatio","bonus",swBonus);
      if(ranger)p.cd+=trace(ranger,8)[0];
      if(jade && v===jade){p.cd+=(v.pawns||0)*skill(v,"SkillP01")[0];p.atk+=v.base.Attack*(v.pawns||0)*trace(v,8)[0];}
      if(march?.master===v && live(v,"marchTrace")){p.cd+=trace(march,8)[0];p.be+=trace(march,8)[1];}
      if(hanya){if(live(v,"nativeHanyaEnd"))p.atk+=v.base.Attack*skill(hanya,"Skill03")[0];
        if(live(v,"hanyaATK"))p.atk+=v.base.Attack*trace(hanya,6)[0];
        if(live(v,"hanyaDmg"))stat(v,"AllDamageTypeAddedRatio","bonus",skill(hanya,"SkillP01")[0]);}
      if(cipher===v){const t=trace(v,6);p.crit+=p.speed>=170?t[1]:p.speed>=140?t[0]:0;if(live(v,"cipherAtk"))p.atk+=v.base.Attack*skill(v,"Skill02")[4];}
      if(cer===v)p.crit+=trace(cer,7)[0];
      if(v.nativeFront && v.aid===1105)p.healAmp+=trace(v,7)[0];
      p.elation+=field;
      if(pearl && pearl.inkEcho>0)p.resist+=trace(pearl,7)[2];
      if(b.native.has(1317) && v.aid===1317 && v.ink>0){p.be+=skill(v,"Skill03")[1];p.breakEff+=skill(v,"Skill03")[0];}
      p.crit=Math.max(0,Math.min(1,p.crit));
    }
    if(cer){const t=trace(cer,6);cer.panel.cd+=Math.min(t[3],Math.floor(Math.max(0,cer.panel.atk-t[0])/t[1])*t[2]);
      if(cer.merit)cer.merit.panel.atk+=cer.panel.atk*skill(cer,"SkillP01")[1];}
    if(warder?.partner)warder.partner.panel.atk+=warder.panel.atk*trace(warder,6)[0];
    if(pearl)pearl.panel.healAmp+=pearl.panel.elation*trace(pearl,6)[5];
  }
  function damage(b,u,kind){
    const cf=b.native.get(1406),r=b.native.get(1504),sw=b.native.get(1307),rap=b.native.get(1317),cer=b.native.get(1412);
    let cd=0,bonus=0,pen=0,vul=cf?trace(cf,8)[0]:0;
    if(sw && b.debuff.has("揭露"))vul+=skill(sw,"Skill03")[2]+b.rank(sw,4,0);
    if(rap && b.debuff.has("忍法帖·枯叶") && ["break","super"].includes(kind))vul+=rap.breakVul;
    if(kind==="follow"){
      if(cf && cf===u)cd+=trace(cf,8)[1];
      if(r){cd+=trace(r,8)[1];if(r===u)bonus+=trace(r,7)[0]+(r.greed||0)*trace(r,7)[2];}
    }
    if(cer && cer.merit===u && (cer.charge>=skill(cer,"Skill02")[3] || cer.ambush) && kind==="skill"){cd+=skill(cer,"Skill02")[0];pen+=skill(cer,"Skill02")[4];}
    return {cd,bonus,pen,vul,def:r?skill(r,"Skill02")[3]:0};
  }
  function record(b,n){
    const u=b.native.get(1406),t=trace(u,6);
    u.tally=(u.tally||0)+n*skill(u,"SkillP01")[1]*(1+(u.panel.speed>=170?t[3]:u.panel.speed>=140?t[2]:0));
  }
  function broken(b){
    const u=b.native.get(1317);if(!u)return;
    const t=trace(u,8),elite=b.o.enemyType==="boss";
    u.charge=Math.min(skill(u,"SkillP01")[0],(u.charge||0)+1+(elite?trace(u,6)[1]:0));
    if(elite)energy(u,trace(u,6)[0]);
    u.breakVul=t[0]+Math.min(t[3],Math.floor(Math.max(0,u.panel.atk-t[1])/100)*t[2]);
    b.setStatus(u,"忍法帖·枯叶",t[4]);
  }
  function select(b,u,kind,s,tag){
    let free=false;
    if(!['ult','follow'].includes(kind) && tag!=="召唤物行动"){
      if(u.aid===1224 && ((u.charge||0)>=skill(u,"SkillP01")[0] || u.master && kind==="skill")){kind="basic";s=u.modes[(u.charge||0)>=skill(u,"SkillP01")[0]?"Skill11":"Skill01"];free=s.key==="Skill11";}
      if(u.aid===1314 && live(u,"debtUntil") && kind==="skill"){kind="basic";s=u.modes.Skill01;}
      if(u.aid===1317 && u.ink>0){kind="basic";s=u.modes.Skill14;free=true;}
      if(u.aid===1503 && u.copies>0 && kind==="basic")s=u.modes[u.model?.r.path==="Elation"?"Skill11":"Skill12"];
    }
    return {kind,skill:s,free};
  }
  function action(b,u,s,kind,tag){
    if(!s && tag!=="召唤物行动")return false;
    const a=s?.params||[],p=skill(u,"SkillP01"),v=target(b,u),ult=kind==="ult",cast=kind==="skill",follow=kind==="follow";
    const hit=(rate,label=s.name,k=kind,owner=u,basis="atk",element=owner.r.element)=>b.hit(owner,k,()=>b.damageBase([[basis==="hp"?"生命上限":basis==="def"?"防御力":"攻击力",owner.panel[basis]],["技能倍率",rate]]),label,{element});
    const basic=()=>b.simple(u,s,kind);
    const groupHeal=(amount)=>front(b).forEach(x=>heal(b,u,x,amount));
    b.statsDirty=true;
    switch(u.aid){
      case 1105:
        if(ult)groupHeal(u.panel.hp*a[0]+a[1]);
        else if(cast){heal(b,u,v,u.panel.hp*a[0]+a[3]);v.hotTicks=a[2]+trace(u,8)[0];}
        else return basic();return false;
      case 1208:
        if(cast){if(live(u,"matrix"))energy(u,trace(u,6)[0]);u.matrix=u.turns+a[2];return false;}
        if(ult)for(const x of front(b))if(x!==u)heal(b,u,x,u.panel.hp*trace(u,7)[0]+trace(u,7)[1]);return basic();
      case 1211:
        if(ult){for(const x of front(b)){x.invigorated=live(x,"invigorated")?x.invigorated+1:x.turns+a[2];x.invigorateHits=p[4]+trace(u,7)[0];}groupHeal(u.panel.hp*a[0]+a[1]);}
        else if(cast){const party=front(b);let amount=u.panel.hp*a[0]+a[1];heal(b,u,v,amount);
          for(let i=0;i<a[3];i++){b.skillRng=(Math.imul(1664525,b.skillRng)+1013904223)>>>0;amount*=1-a[2];heal(b,u,party[b.skillRng%party.length],amount);}}
        else return basic();return false;
      case 1217:
        if(ult){for(const x of front(b))if(x!==u){energy(x,x.maxSP*a[0],true);x.divineBuff=x.turns+a[2];}}
        else if(cast){const party=front(b);for(const x of party.filter(x=>Math.abs(party.indexOf(x)-party.indexOf(v))<=1))heal(b,u,x,u.panel.hp*a[x===v?0:2]+a[x===v?1:3]);}
        else return basic();u.wardUntil=u.turns+p[0];return false;
      case 1224:{
        if(cast){u.master=v===u?null:v;return false;}
        if(ult){u.enhancedUlt=true;return basic();}
        const enhanced=s.key==="Skill11",offensive=u.master && !["Shaman","Warlock","Knight","Priest"].includes(u.master.r.path);
        let n=1;
        if(enhanced){n=a[2]+(u.enhancedUlt?skill(u,"Skill03")[1]:0);
          for(let i=0;i<a[3];i++){b.skillRng=(Math.imul(1664525,b.skillRng)+1013904223)>>>0;if(b.skillRng/4294967296>=a[1]+(u.enhancedUlt?skill(u,"Skill03")[2]:0))break;n++;}
          u.charge-=p[0];u.enhancedUlt=false;
        }else {
          const prev=u.charge||0;u.charge=Math.min(p[2],prev+a[1]);
          if(prev<p[0] && u.charge>=p[0])b.advance(u,1,"七点充能");
        }
        const mult=enhanced?1+p[1]:1;
        for(let i=0;i<n;i++){hit(a[0]*mult);if(offensive)hit(skill(u,"Skill02")[1]*mult,"师父属性附加","additional",u,"atk",u.master.r.element);}
        b.toughness(u,Math.max(0,...s.stance.slice(0,2))*n*(u.master&&!offensive?1+skill(u,"Skill02")[2]:1),kind,false,u.master && b.weak.has(u.master.r.element)?1:0);
        if(enhanced && u.master)u.master.marchTrace=u.master.turns+trace(u,8)[2];return true;
      }
      case 1307:{
        if(ult)b.setStatus(u,"揭露",a[1]);
        if(b.chance(u,cast?a[2]:1))b.setStatus(u,"天鹅减防",skill(u,"Skill02")[1]);
        const did=basic();
        if(did && b.chance(u,trace(u,6)[0]))nativeArcana(b,u,trace(u,6)[1]);
        return did;
      }
      case 1317:
        if(ult){u.ink=a[2];b.cast(u,"额外回合");return false;}
        if(s.key==="Skill14"){
          for(let i=0;i<3;i++)hit(a[i===2?2:0]);
          const wasBroken=b.broken,basePoints=Math.max(0,...s.stance.slice(0,2));
          const points=basePoints*(1+u.panel.breakEff)*(b.weak.has(u.r.element)?1:a[3]);
          b.toughness(u,basePoints,kind,false,a[3]);
          b.toughness(u,p[3]+(u.charge||0)*p[5],kind,false,1);
          if(wasBroken)b.hit(u,"super",()=>b.damageBase([["等级击破基数",3767.5535],["击破特攻",1+u.panel.be],["有效削韧",points/10],["忍法帖·海鸣",trace(u,7)[0]]]),"忍法帖·海鸣");
          const rate=p[2]+(u.charge||0)*p[4];b.hit(u,"break",()=>b.damageBase([["等级击破基数",3767.5535],["击破特攻",1+u.panel.be],["韧性系数",.5+b.o.tough/40],["虚数系数",.5],["技能倍率",rate]]),"忍具·降魔花弁");
          u.ink--;u.charge=0;return true;
        }return basic();
      case 1406:
        if(follow){hit(p[0],"老主顾 · 追加","follow");return true;}
        if(cast)u.cipherAtk=u.turns+a[3];
        if(ult){const tally=u.tally||0;u.tally=0;hit(a[0]);for(const ratio of [a[1],a[2]])b.hit(u,"true",()=>b.damageBase([["天赋记录值",tally],["兑现比例",ratio]]),"老主顾 · 记录兑现");hit(a[3]);b.toughness(u,Math.max(...s.stance),kind);return true;}
        return basic();
      case 1412:
        if(cast){if(u.merit!==v)u.charge=0;u.merit=v;u.charge=Math.min(a[2],(u.charge||0)+a[1]);for(const x of [u,v])x.conquest=x.turns+trace(u,8)[2];return false;}
        if(ult){u.merit??=front(b)[0];u.charge=Math.min(skill(u,"Skill02")[2],(u.charge||0)+a[1]);u.extraCount=0;}
        return basic();
      case 1414:{
        const dragon=tag==="召唤物行动",partner=u.partner;
        if(dragon){
          for(const x of front(b))b.shieldAlly(u,x,u.panel.atk*p[0]+p[1]);
          const weakest=front(b).reduce((x,y)=>x.shield<=y.shield?x:y);
          b.shieldAlly(u,weakest,weakest.shield+u.panel.atk*trace(u,8)[1]+trace(u,8)[2]);
          if(partner && u.enhanced>0){hit(skill(u,"Skill03")[1],"龙灵 · 强化追击","follow");hit(skill(u,"Skill03")[7],"龙灵 · 同袍附加","additional",partner);hit(trace(u,8)[0],"峥嵘 · 同袍附加","additional",partner);u.enhanced--;return true;}return false;
        }
        if(cast){u.partner=v;if(!b.petDist.has(u.id))b.petDist.set(u.id,10000);}
        if(ult)u.enhanced=a[2];
        if(cast||ult){const amount=u.panel.atk*a[ult?3:0]+a[ult?4:1];
          for(const x of front(b))b.shieldAlly(u,x,Math.min(amount*a[ult?6:3],x.shield+amount));if(cast)return false;}
        return basic();
      }
      case 1502:
        if(ult){b.addPunch(a[0]);u.penUntil=u.turns+a[2];b.panels();b.ahaTurn(a[3]+b.rank(u,1,1),s.name,false);return false;}
        if(cast){u.joyField=true;u.fieldEnd=u.turns+a[0];}
        if(u.joyField)b.addPunch(skill(u,"Skill02")[2]);if(!cast)energy(u,10);return cast?false:basic();
      case 1503:{
        const n=b.u.filter(x=>x.r.path==="Elation" && x.side==="Front").length;
        if(ult){u.model=v;u.copies=a[0];u.inkEcho=Math.min(p[2],(u.inkEcho||0)+a[2]);if(v.r.path==="Elation")u.pearlEnergy=true;
          if(n>=4)b.cast(v,"额外回合");else b.advance(v,a[2+Math.min(3,n)],s.name,u);return false;}
        if(cast){u.inkEcho=Math.min(p[2],(u.inkEcho||0)+a[0]);groupHeal(u.panel.def*a[1]+a[2]);return false;}
        if(s.key!=="Skill01"){u.copies--;groupHeal(u.panel.def*a[1]+a[3]);if(s.key==="Skill11" && u.inkEcho)b.joyHit(u,"basic",a[4],s.name,u.inkEcho);}
        return basic();
      }
      case 1504:
        if(follow){hit(p[3],"宿怨 · 追击","follow");if(tag==="强化追击"){const a3=skill(u,"Skill03");while(u.greed>=a3[2]){u.greed-=a3[2];hit(a3[3],"宿怨 · 强化追击","follow");}}u.greed=Math.min(p[5],u.greed+p[4]);return true;}
        if(ult||cast){u.greed=Math.min(p[5],u.greed+trace(u,6)[ult?1:0]);if(ult){u.charges=Math.min(p[1],u.charges+a[1]);b.cast(u,"强化追击");}else b.sp=Math.min(b.spCap,b.sp+a[1]);}
        if(cast){hit(a[0]+a[2]);b.toughness(u,Math.max(...s.stance),kind);return true;}return basic();
      case 1215:
        if(ult){v.hanyaSpeed=(u.panel.speed-u.convertSpeed)*a[2];v.nativeHanyaEnd=v.turns+a[1];return false;}
        if(cast){u.burden=a[1];u.burdenHits=0;}return basic();
      case 1314:
        if(cast){u.debtor=v;u.debtUntil=u.turns+a[3];return false;}
        if(ult){u.enhanced=a[1];hit(a[2]);b.toughness(u,Math.max(...s.stance),kind);return true;}
        if(follow){hit(p[4]+(u.enhanced?skill(u,"Skill03")[0]:0),"翡翠 · 追加","follow");u.enhanced=Math.max(0,(u.enhanced||0)-1);u.pawns=Math.min(p[1],u.pawns+p[3]);return true;}return basic();
      default:return basic();
    }
  }
  function after(b,actor,kind,attacked,tag){
    const hh=b.native.get(1217),pearl=b.native.get(1503),march=b.native.get(1224),cer=b.native.get(1412);
    if(hh && kind==="ult" && live(hh,"wardUntil") && actor.side==="Front")wardHeal(b,hh,actor);
    if(pearl && actor===pearl.model && kind==="ult" && pearl.pearlEnergy){energy(pearl,trace(pearl,8)[0],true);pearl.pearlEnergy=false;}
    if(march?.master===actor && (attacked||kind==="ult")){
      const p=skill(march,"SkillP01"),previous=march.charge||0;march.charge=Math.min(p[2],previous+1);
      if(previous<p[0] && march.charge>=p[0])b.advance(march,1,"师父 · 七点充能");
    }
    if(cer?.merit===actor){
      const p=skill(cer,"Skill02"),a=skill(cer,"SkillP01");
      if(tag==="奇袭")cer.ambush=false;
      if(kind==="skill" && cer.charge>=p[3] && tag!=="奇袭"){cer.charge-=p[3];cer.ambush=true;b.cast(actor,"奇袭");}
      if(tag!=="奇袭" && (["basic","skill"].includes(kind)||kind==="ult" && !cer.ultCharge)){if(kind==="ult")cer.ultCharge=true;cer.charge=Math.min(p[2],(cer.charge||0)+1);}
      if(["basic","skill"].includes(kind))energy(cer,trace(cer,8)[0]);
      if(attacked && (cer.extraCount||0)<a[3]){cer.extraCount=(cer.extraCount||0)+1;b.hit(cer,"additional",()=>b.damageBase([["攻击力",cer.panel.atk],["天赋倍率",a[2]]]),"军功 · 附加伤害");}
    }
    if(!attacked)return;
    const cipher=b.native.get(1406),r=b.native.get(1504),h=b.native.get(1215),j=b.native.get(1314),w=b.native.get(1414);
    if(cipher && actor!==cipher && !cipher.cipherFollow){cipher.cipherFollow=true;b.cast(cipher,"天赋追击");}
    if(r && actor!==r){energy(r,skill(r,"SkillP01")[6],true);if(r.charges>0){r.charges--;b.cast(r,"天赋追击");}}
    if(h && h.burden>0 && ["basic","skill","ult"].includes(kind)){
      actor.hanyaDmg=actor.turns+skill(h,"SkillP01")[1];
      if(++h.burdenHits%2===0){h.burden--;b.sp=Math.min(b.spCap,b.sp+1);actor.hanyaATK=actor.turns+trace(h,6)[1];energy(h,trace(h,8)[0]);}
    }
    if(w?.partner===actor && tag!=="召唤物行动"){energy(w,trace(w,7)[1]);b.petDist.set(w.id,Math.max(0,b.petDist.get(w.id)-10000*trace(w,7)[2]));}
    if(j && (actor===j || live(j,"debtUntil") && actor===j.debtor) && !(actor===j && kind==="follow")){
      const p=skill(j,"SkillP01");j.charge=(j.charge||0)+1;
      if(live(j,"debtUntil") && actor===j.debtor && actor!==j){const a=skill(j,"Skill02");b.consumeHP(actor,a[1],j);b.hit(j,"additional",()=>b.damageBase([["攻击力",j.panel.atk],["收债人倍率",a[2]]]),"收债人附加伤害",{element:actor.r.element});}
      if(j.charge>=p[2]){j.charge-=p[2];b.cast(j,"天赋追击");}
    }
  }
  return {speedBonus,panels,open,start,after,action,select,record,struck,damage,broken,nativeArcana};
})();
if(typeof module!=="undefined" && module.exports)module.exports=FrontTraces;
