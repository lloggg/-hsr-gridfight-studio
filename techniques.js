/* First wave, single boss. Priorities and entry names come from bind_techniques.py. */
const OpeningTechniques=(()=>{
  function buff(target,stat,value,turns){
    (target.mazeBuffs??=[]).push({stat,value,end:(target.lc.finished||0)+turns});
  }
  function opening(b,lc,frontTraces){
    if(b.o.techniques==="off")return;
    const front=b.u.filter(v=>v.side==="Front" && !v.inactive);
    const leader=front.find(v=>v.id===Number(b.o.mazeLeader))||front[0];
    const exclusive=new Map(), events=[], active=[];
    for(const u of front){
      const bindings=u.r.technique;
      if(!bindings?.length || !u.modes.SkillMaze)continue;
      const use=bindings[0].use;
      const group=use.startsWith("TriggerBattle")?"开战攻击":use==="SummonUnit"?"特殊领域":"";
      if(group && exclusive.has(group)){
        b.row(u,"秘技互斥 · "+u.modes.SkillMaze.name,0,"maze",group+"已由"+exclusive.get(group).name+"触发");
        continue;
      }
      if(group)exclusive.set(group,u);
      active.push(u);
      // A skill may bind distinct modifiers to different phases (e.g. Firefly).
      for(const priority of new Set(bindings.flatMap(v=>v.priorities)))events.push({u,priority});
    }
    events.sort((a,c)=>a.priority-c.priority);
    for(const {u,priority} of events){
      const skill=u.modes.SkillMaze,p=skill.params,P=(key,i)=>b.p(u,key,i);
      const label="进场秘技 · "+skill.name;
      const entry=u.r.technique.map(v=>v.entry).join(" / ");
      const note=msg=>u.notes.add("进场秘技 · "+msg);
      const squadStat=(key,value,turns)=>{for(const v of front)buff(v,key,value,turns);};
      const energy=(v,n)=>lc.energy(v,n);
      const points=n=>{b.sp=Math.min(b.spCap,b.sp+n);};
      const hit=(rate,stat="atk",opts={})=>{
        b.hit(u,"maze",()=>b.damageBase([[stat==="hp"?"生命上限":"攻击力",u.panel[stat]],["秘技倍率",rate]]),label,{origin:entry,...opts});
      };
      const shave=(ignore=0)=>b.toughness(u,Math.max(0,...skill.stance),"maze",false,ignore);
      const dotBefore=b.dotVersion,statusBefore=b.statusVersion||0;
      b.row(u,label,0,"maze","入战优先级 "+priority);
      switch(u.aid){
        case 1412: case 1414: case 1502: case 1510:
          b.resolve(u,"秘技插入战技",leader);
          break;
        case 1004:
          if(b.chance(u,p[0],"STAT_Confine")){b.setStatus(u,"禁锢",1);b.imprisonSlow=p[2];b.foeDist+=10000*p[1];}
          break;
        case 1005:
          hit(p[2]);shave();
          if(b.chance(u,p[0],"STAT_DOT_Electric"))b.applyDot(u,"触电",P("Skill03",3)+(u.cfg.eid>=6?b.rank(u,6,0):0),"Thunder",p[1]+Number(u.cfg.eid>=6));
          break;
        case 1103:
          hit(p[3]);shave();if(b.chance(u,p[0],"STAT_DOT_Electric"))b.applyDot(u,"触电",p[1],"Thunder",p[2]);break;
        case 1105:
          hit(p[3]);shave();if(b.chance(u,p[0]))b.setStatus(u,"虚弱",p[2]);break;
        case 1107:u.mazeAggro=p[1];u.mazeAggroEnd=p[0];break;
        case 1112:u.numbyEnergy=p[0];break;
        case 1203:break; // Season talent already opens the permanent field; its insert has a field-absent guard.
        case 1204:b.jingStacks=Math.min(P("SkillP01",5),b.jingStacks+p[0]);break;
        case 1205:b.consumeHP(u,p[1],u);hit(p[0],"hp");shave();break;
        case 1208:u.matrix=p[1];break;
        case 1210:
          for(let i=0;i<p[1];i++){
            hit(p[0]);if(b.chance(u,p[2])){b.fireKiss=Math.min(P("SkillP01",5),b.fireKiss+1);b.setStatus(u,"吞火",P("SkillP01",4));}
          }
          shave();break;
        case 1211:
          for(const v of front){v.invigorated=p[0];v.invigorateHits=P("SkillP01",4)+u.r.trial.talents.Point07.params[0];}
          break;
        case 1212:
          energy(u,p[5]);u.moon=Math.min(P("SkillP01",7)+Number(u.cfg.eid>=6),u.moon+p[0]);
          if(b.chance(u,p[1],"STAT_CTRL_Frozen")){b.setStatus(u,"秘技冻结",p[3]);b.frozenByMaze=u;}
          break;
        case 1213:if(priority===-80)b.addScale(p[0]);else{hit(p[2]);shave();}break;
        case 1214:hit(p[0]);shave();break;
        case 1215:u.burden=P("Skill02",1);u.burdenHits=0;break;
        case 1217:if(b.chance(u,p[0]))b.setStatus(u,"魄散",p[2]);break;
        case 1218:hit(p[0]);b.ashApply(p[2]);break;
        case 1220:u.energy+=p[3];hit(p[2],"atk",{fixedCrit:1});shave();break;
        case 1221:{
          buff(u,"AttackAddedRatio",u.r.trial.talents.Point08.params[0],1);
          b.panels();
          const strike=(ratio,segment)=>b.hit(u,"follow",()=>b.damageBase([["攻击力",u.panel.atk],["勘破·灭倍率",ratio]]),label+" · "+segment,{origin:entry,bonus:p[0]+b.rank(u,1,0)});
          strike(P("Skill03",0),"主目标");
          for(let n=0;n<P("Skill03",3)+b.rank(u,1,1);n++)strike(P("Skill03",6),"弹射");
          b.toughness(u,Math.max(...u.modes.Skill03.stance)*(1+.25*(P("Skill03",3)+b.rank(u,1,1))),"follow");
          break;
        }
        case 1222:b.setStatus(u,"醇醉",p[0]);break; // The season talent has already summoned Fuyuan.
        case 1224:energy(u,p[1]);u.charge=(u.charge||0)+Math.min(p[0],active.length-1);break;
        case 1225:b.advance(u,p[3],label,u);if(b.chance(u,p[1]))b.setStatus(u,"狐祈减防",p[2]);break;
        case 1304:squadStat("DefenceAddedRatio",p[2],p[3]);break;
        case 1306:points(p[0]);energy(u,p[1]);break;
        case 1307:{
          // Always sample this repeat-until-failure mechanic, even in the hit-success scenario.
          let chance=p[0]*(1+u.panel.ehr)*(1-b.o.effectRes);
          while(chance>0){
            b.skillRng=(Math.imul(1664525,b.skillRng)+1013904223)>>>0;
            if(b.skillRng/4294967296>=chance)break;
            frontTraces.nativeArcana(b,u,1);chance*=p[1];
          }
          break;
        }
        case 1308:hit(p[0]);shave(1);u.mazeKnots=p[1];break;
        case 1309:energy(u,p[1]);break;
        case 1310:
          b.targets("all",()=>{
            if(priority===-80)b.implant("Fire",p[2]);
            else{hit(p[1]);shave();}
          });
          break;
        case 1313:u.sundayTechnique=true;break;
        case 1314:hit(p[1]);u.pawns=Math.min(P("SkillP01",1),(u.pawns||0)+p[2]);break;
        case 1315:u.mazeImplant=p[0];break;
        case 1317:
          if(priority===-80)energy(u,p[3]);
          else{
            b.toughness(u,p[4],"maze",true,1);
            b.hit(u,"break",()=>b.damageBase([["等级击破基数",3767.5535],["击破特攻",1+u.panel.be],["韧性系数",.5+b.o.tough/40],["虚数系数",.5],["秘技倍率",p[1]]]),label,{origin:entry});
          }
          break;
        case 1321:
          if(priority===-80){b.field=true;u.flowerUntil=P("Skill02",1);}
          else if(b.broken)note("开战削韧转化的超击破基数待核验");
          break;
        case 1401:buff(u,"AttackAddedRatio",p[0],p[1]);break;
        case 1402:
          energy(u,p[1]);hit(p[0]);shave();b.setStatus(u,"间隙织线",Infinity);b.stitched=u;
          u.garmentLayers=0;b.advancePet(u,1,label);lc.summon(b,u);
          note("衣匠独立行动与叠速已计，至高之姿的倒计时及连携待核验");break;
        case 1403:u.oracleUntil=p[0];break;
        case 1404:hit(p[1],"hp");u.mydCharge=(u.mydCharge||0)+p[4];b.setStatus(u,"嘲讽",p[3]);break;
        case 1405:b.implant((exclusive.get("开战攻击")||leader).r.element,p[1]);break;
        case 1406:{
          const before=u.tally||0;hit(p[2]);u.tally+=((u.tally||0)-before)*p[1];break;
        }
        case 1407:{
          const maxHP=P("SkillP01",4)*P("Skill03",2);
          let dragonHP=P("SkillP01",4)*p[1];
          for(const v of front)dragonHP+=b.consumeHP(v,(v.hpFraction??1)*p[0],u);
          u.openingDragon=Math.min(1,dragonHP/maxHP);
          b.dragonFieldPen=P("Skill03",3);
          squadStat("AllDamageTypeAddedRatio",u.pet.SkillP03.params[0],u.pet.SkillP03.params[1]);
          b.advancePet(u,1,label);lc.summon(b,u);
          if(u.cfg.eid>=2)b.advance(u,1,"遐蝶星魂二",u);
          note("秘技死龙首动按连续吐息至离场计算，首动前额外治疗与再次召唤的资源循环待核验");break;
        }
        case 1408:
          if(priority===-80){for(const v of front)if(v!==u)lc.energy(v,p[2],true);points(p[3]);u.mazeRuin=p[1];}
          else{hit(p[0]);shave();}
          break;
        case 1409:
          for(const v of front)b.heal(u,v,(u.panel.hp*p[0]+p[1])*(1+(u.panel.healAmp||0)));
          squadStat("HPAddedRatio",p[2],p[3]);break;
        case 1410:{
          for(let i=0;i<p[2];i++){
            const all=["Physical","Thunder","Fire","Wind"];
            const missing=all.filter(el=>!b.dot.has(u.id+":天赋"+el+"0"));
            const pool=missing.length?missing:all;
            b.skillRng=(Math.imul(1664525,b.skillRng)+1013904223)>>>0;
            const el=pool[Math.floor(b.skillRng/4294967296*pool.length)];
            b.hysApply(u.cfg.eid>=1?2:1,p[1],el);
          }
          break;
        }
        case 1413:{
          b.nightCharge+=p[0];u.petCritEnd=P("Skill02",1);
          const n=front.filter(v=>v.r.path==="Memory").length;
          u.petCritBonus=u.panel.cd*P("Skill02",0)+u.r.trial.talents.Point08.params[Math.min(4,n)-1];
          break;
        }
        case 1415:u.fieldUntil=P("Skill02",1);break;
        case 1501:hit(p[1]);points(p[0]);break;
        case 1503:
          b.addEcho(u,p[1]);if(leader!==u){u.model=leader;u.copies=p[0];}break;
        case 1504:hit(p[1]);u.charges=Math.min(P("SkillP01",1),u.charges+p[2]);break;
        case 1505:hit(p[0]);shave();b.addEcho(u,p[1]);break;
        case 1506:b.joyHit(u,"elation",P("Skill03",2),label+" · 怪怪怪味豆",p[0],{trigger:label});b.addPunch(P("Skill03",5));break;
        case 1507:b.setStatus(u,"嘲讽",1);buff(u,"ExtraAllDamageReduce",p[0],p[1]);break;
        case 1511:b.ahaTurn(p[0],label,false);break;
        case 1512:b.advance(u,p[2],label,u);b.addAtmosphere(p[0]);squadStat("AllDamageTypeAddedRatio",p[1],2);break;
        case 1513:hit(p[0]);shave();u.heat=(u.heat||0)+p[1];b.addEcho(u,p[2]);break;
        case 8009:
          // Both outcomes have a default binding. Keep the common outcome until the draw is calibrated.
          squadStat("ElationDamageAddedRatioBase",p[2],p[4]);note("默认忍俊不禁，小概率开怀大笑的抽取权重待核验");break;
        default:note("已找到入战入口，效果待核验");
      }
      if(b.ach && ![1412,1414,1502,1510].includes(u.aid) && !u.mazeCharged && (b.dotVersion>dotBefore || (b.statusVersion||0)>statusBefore)){
        b.charge=Math.min(9,b.charge+1);b.crimson++;u.mazeCharged=true;
      }
      b.panels();
    }
  }
  return {opening,buff};
})();
if(typeof module!=="undefined")module.exports=OpeningTechniques;
