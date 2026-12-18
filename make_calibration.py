"""Index disclosed uncertainties against this release's catalog, handbook and simulator."""
import hashlib
import json
import re
import subprocess
from pathlib import Path

def collect(root, book):
    db=json.loads((root/"catalog.json").read_bytes())
    audit=json.loads((root/"mechanism-audit.json").read_bytes())["roles"]
    runtime=json.loads(subprocess.check_output(["node","-e","""
const S=require('./model'),L=require('./lightcones'),I=require('./investments'),D=require('./catalog');
const inv={};for(const [k,items] of Object.entries(D.scenario.investments))if(['light','strategy','portal'].includes(k))
  for(const id of Object.keys(items))inv[k+'-'+id]=I.coverage(k,+id);
console.log(JSON.stringify({gear:[...S.implementedGear],sets:[...S.implementedSets],cones:L.limits,inv}));
"""],cwd=root))
    articles={v["key"]:v for v in book["entries"]}
    rows={}
    def add(key,ref,group,level,title,current,ask):
        assert ref in articles and key not in rows,(key,ref)
        rows[key]=dict(id=key,ref=ref,group=group,level=level,title=title,current=current,ask=ask)
    def code(s):return hashlib.sha256(s.encode()).hexdigest()[:12]
    def manual(key,ref,level,title,current,ask):
        add(key,ref,"通用结算" if ref in ("stage","damage","time","limits","compare") else "专属机制",level,title,current,ask)
    for args in [
        ("stage-write","stage",1,"关卡基数写入事件的时点","按章节原值 × 段位倍率读取。","关卡、机制名、开场与触发时的基础伤害及最终伤害分别是多少？"),
        ("dot-snapshot","dot",1,"持续伤害的快照窗口","默认结算时读面板，可切换到施加时锁定。","列出施加与引爆 AV、两次攻击力和强度、实际单跳值。"),
        ("thorn-neutral","trait-200202",1,"荆棘的目标侧乘区与同帧归属","使用关卡基础攻击，按中立事件归属。","改变一种减防、易伤或抗性后，两次荆棘伤害及记录归属是谁？"),
        ("thorn-zone","trait-200202",1,"荆棘引爆海瑟音结界","默认按攻击者筛选，可对照逐段触发。","记录同一 AV 的荆棘、引爆和结界触发顺序、段数及归属。"),
        ("queue-order","time",1,"同一行动值内的触发顺序与抢破","按事件队列结算，同速自然行动依编队次序。","列出同 AV 的行动、破韧段、插队、终结技和各笔伤害。"),
        ("break-average","trait-200502",2,"追加击破的弱点选择","对所有有效弱点取属性系数均值。","不同弱点组合下，各属性被选中的次数及逐笔伤害是多少？"),
        ("dream-timing","trait-101002",2,"共舞计数与插队时点","按非召唤物舞伴行动结算计数，首次共舞后更新星徽属性。","记录连续追击／终结技前后计数、首次共舞 AV 和两人即时面板。"),
        ("crit-average","damage",2,"期望暴击与条件触发","普通伤害使用期望暴击，部分按实际暴击结果叠层的效果需逐段观察。","固定面板并记录各段暴击标记、叠层和额外伤害。"),
        ("ult-search","time",2,"终点队伤与终结技时机","搜索预算为 16 或 128 条，保存已见最高值。","给出终点 AV、手动大招次序与队伤，以及计算器同阵容队伤。"),
        ("aha-clock","time",1,"阿哈的自然排序速度","默认仅调度指定触发，可填实测速度。","比较两组欢愉阵容的速度、首次和第二次自然阿哈 AV。"),
        ("aha-inherit","damage",1,"羁绊阿哈的装备继承与升格","部分装备和升格行为仍待逐事件校准。","记录受益装备、升格前后面板、同一欢愉事件伤害与 AV。"),
        ("assist-timing","role-151002",1,"姬子助战调用","自然回合有次数时调用，优先维持旗语。","特殊队友额外助战、非同行手动呼叫的时点和次数？"),
        ("cyrene-poems","role-141502",1,"黄金裔诗篇与变身终结技","部分诗篇及变身分支尚待核验。","哪篇诗、哪位队友、能量和变身状态如何变化？"),
        ("dahlia-weak","role-132102",1,"前台大丽花的葬礼与弱点植入","续期取已接入的治疗或护盾事件。","给出治疗或护盾的来源、弱点种类、出现和消失 AV。"),
        ("dragon-emblem","trait-100602",2,"腾荒继承商会星徽","模型按一名成员计算，脚本排除事件 62545。","召唤前后商会人数、档位和幸运率分别多少？"),
        ("forge-tie","role-150702",2,"千冶·刃 · 淬刀的并列装备目标","可手选，自动按编队次序取首位。","记录站位、穿戴顺序、最后移动、实际标记持有者及首次附伤。"),
        ("summon-schedule","time",1,"召唤物的独立行动与属性继承","部分召唤物和特殊倒计时已调度，其他实体仍缺少逐角色战报。","写下召唤物名称、出现与消失 AV、行走速度、继承属性及伤害归属。"),
        ("gear-random","panels",2,"随机装备效果的抽取与叠加","部分随机效果缺少完整分支，单场模型仅调度已接入事件。","逐次记录装备名、候选效果、命中次数、是否可重复与实际收益。"),
        ("support-target","team",2,"辅助角色的自动选人及特殊资源","前台支持按可用的指定目标和默认规则运行，仍有专属行为待逐角色对照。","记录角色与队友站位、目标、资源或层数，以及手动指定前后的差异。"),
        ("maze-leader","techniques",1,"秘技入战队长与同帧次序","可指定队长标记，默认最左前台。同优先级按站位。","记录站位、入战角色、军功／同袍持有人和同 AV 战技次序。"),
        ("maze-exclusion","techniques",1,"秘技互斥类别","按默认增益 UseType 区分开战攻击、领域和可叠加增益。","请写两名角色及前台左右次序，交换后分别有哪些秘技生效？"),
        ("maze-pets","techniques",1,"秘技召唤物与开战削韧","死龙首动按连续吐息，衣匠按独立行动；开战削韧转超击破仍需单测。","记录入场韧性、召唤物生命与速度、逐段伤害及动作次序。"),
        ("maze-mc","techniques",2,"欢愉开拓者默认秘技增益","有大、小两种默认绑定，模型暂取忍俊不禁。","记录不同开场队伍的欢愉度增量、触发次数及是否有两档同时出现。"),
        ("garden-actions","trait-100202",1,"奇美拉小队独立攻击及角色专属资源","已计部分队伍属性和开场效果。","提供入住种类、星级、行动 AV、伤害归属与资源变化。"),
        ("embers-value","role-140802",2,"白厄的跨战斗薪火与队友价值","依阵营和费用／星级查价值表；缺少的组合会提示。","记录对应队友、星级、入战前后薪火与增加量。"),
        ("merchant-stock","trait-100602",3,"千星宝库与商店奖励","以入战前实际持有物和星级手动配置。","记录人数、奖励、得到物品和该物品的入战效果。"),
        ("svarog","trait-300502",3,"史瓦罗改装与反击","记录改装表，木桩受击和反击链覆盖有限。","提供改装编号、受击次序、反击次数与实际伤害。"),
        ("dummy-scope","limits",3,"木桩以外的伤害与回复条件","实战模式已接入逐敌生命、击杀、召唤与部分转场，多目标分摊、转波、濒死及实际治疗仍有待核分支。","记录敌人数、血量、波次和受击／击杀触发。"),
        ("encounter-formation","encounter",1,"实际布阵与狂化节点","已知节点难度与候选实例。起始编成用参考槽，能力 35509002 可手动开启对照，实际绑定未确定。","填写章节节点、星级、实例、投资策略品质、词缀、狂化标记、生命与首次行动 AV。"),
        ("encounter-lock","encounter",1,"枷锁灵柩与转阶段插入动作","已冻结敌方行动条、新生敌人及关卡倒计时。零位插入、锁定期间特殊推拉和转阶段的优先关系仍需实机验证。","填写雪衣星级、释放 AV、阶段转换、插入技能和解除后的首动 AV。"),
        ("encounter-stage-group","encounter",1,"关卡倍率组与随从继承","15 场和 9 场各有三列候选。按战斗顺序推定，标准 3-7 暂用 1815。服务器下发的实际分组仍缺证据。","填写路线、关卡、难度、星级、词条、首管上限或扣血与百分比、白韧、速度、随从是否同组。"),
        ("encounter-total","encounter",1,"游戏结算画面的伤害统计","并列提供实际扣血及吸盾、公式伤害两种统计。记录类技能排除溢出，战后展示口径仍待核。","填写同一局逐管击杀前的剩余生命、末击公式伤害、随从伤害、共盾吸收和战后统计。"),
        ("encounter-gepard","encounter",1,"杰帕德破盾单段的回调顺序","共盾吸收计入输出，破盾自损独立记录。模型先处理破盾回调，再将该段余量扣入目标生命。","填写阶段、敌人数、命中谁、破盾前后盾量、生命及行动距离。"),
        ("encounter-reduction","encounter",1,"多个敌方减伤状态的聚合","逐项读取状态属性与层数，当前实现将不同状态的保留系数相乘。","固定相同目标与技能，填写分别持有两种状态与同时持有时的三次伤害、韧性及关卡减伤。"),
        ("encounter-ai","encounter",1,"敌方未解析行动与插入事件","本季手册收录逐实例 300 AV 测试，含入场被动、回退序列和未解析条件。","填写实例编号、技能名、前后行动次序、阶段、在场单位及触发的状态。"),
        ("pam-phase-order","encounter",1,"同刻自然到零、群体拉条与额外回合并列","首领换管和我方重拉都按最后一次归零裁定。纯自然同刻到零沿用稳定队列。群拉逐目标登记，额外回合按申请顺序等待且保留自然行动条。后三项仍待独立实机校准。","填写关卡、AV、双方站位和原距离、拉条作用目标、额外回合来源、实际开回合顺序。"),
        ("pam-friendly-part","encounter",1,"我方合金保姆与长效抗菌","已接入 20032 的充能与抗菌拆层。其量子伤害的生命等级倍率及首领优先索敌仍属推定。","填写场地行动 AV、笑点和充能、双方保姆行动、抗菌层及首领生命变化。"),
        ("affix-1006-rank","encounter",1,"侵蚀·随从强化与首领筛选","4.7 的 1006 指向 35301001，受益等级与文案相反。采用直接引用。","对照有无词缀的同组首领和随从，分别记录速度、生命与首动 AV。"),
        ("firefly-super-ult","role-131002",1,"超新星过载的额外超击破包","按攻击结束后各目标的合格削韧结算，三星取技能表第四参数 120%。已导出的动作脚本未定位到该参数的直接调用。","填写星级、目标韧性、结界、两段直伤后的超击破笔数和每笔伤害。"),
        ("flower-segments","role-132102",1,"弹射选敌、结界逐段记录与星魂一","弹射按固定种子在存活目标间等概率抽取，追击逐段转化，天赋按目标汇总。星魂一按目标和阶段处理。","填写追击各段的目标、结界、削韧量和转化次数，记录换阶段后固定削韧是否再次出现。"),
        ("payout-overkill","damage",1,"记录伤害的多目标分摊与共有护盾","昔涟与我方帕姆王记录合格的有效非真实伤害，排除溢出，包含吸盾。兑现按存活目标分摊。","填写记录开始与兑现时的敌人数、扣血、护盾吸收、溢出、目标退场时点和每个目标的兑现值。"),
        ("acheron-execute","role-130802",3,"黄泉的当前生命处决","木桩比较排除处决分支。","如需扩展，记录敌方当前生命、处决门槛与记录归属。"),
    ]:manual(*args)
    role_ask="填写星级、星魂、队友与站位、触发前后 AV、面板或资源、技能各段值及归属。"
    for r in db["roles"]:
        rid=str(r["id"]);ref="role-"+rid
        if r["name"]=="晴歌" or "晴歌" in r["name"]:manual("tune-charge",ref,1,"晴歌的律动与六魂储能","治疗及护盾触发与储能上限待逐事件校准。",role_ask)
        if not r["trial"]["sourceOK"]:add(ref+"-growth",ref,"角色面板",1,r["name"]+" · 试用成长","试用成长表缺行。",role_ask)
        for side,label in [("Front","前台"),("Back","后台")]:
            prefix=ref+"-"+side; title=r["name"]+" · "+label+" · "
            stats=audit[rid][side]
            for kind,level,tag in [("estimated",2,"主目标倍率估算"),("unresolved",1,"未解析入口")]:
                for note in stats[kind]:
                    if note.startswith("未匹配独立被动入口"):continue # named per skill and star below
                    add(prefix+"-"+kind+"-"+code(note),ref,"角色技能",level,title+note,tag,role_ask)
            skillset="fs" if side=="Front" else "bs"
            if not any(st[skillset] for st in r["stars"].values()):continue
            for sk in sorted({k for st in r["stars"].values() for k in st[skillset]}):
                s=db["skills"][sk]
                if re.search(r"#\d+\[",s["text"]):
                    add(prefix+"-text-"+sk,ref,"配置证据",2,title+s["name"]+" Lv."+str(s["level"]),"技能描述保留配置占位符，技能行 "+sk+"。","请填本季对应技能等级、游戏完整说明、各占位符的数值与单位。")
            if stats["zero"]:
                add(prefix+"-sample",ref,"回归观察",2,title+"样本中无个人伤害","165 AV 参考场未观察到个人伤害，辅助收益可能体现在队友。","补充可触发个人出伤的阵容，或记录纯辅助受益者与前后差值。")
            missing={}
            for n,st in r["stars"].items():
                v=r["behaviorVariants"][st["behavior"][side.lower()]]
                bykey={db["skills"][k]["key"]:db["skills"][k] for k in st[skillset]}
                for p in v["passives"]:
                    if not p["found"] and p["key"] in bykey:missing.setdefault((p["key"],bykey[p["key"]]["name"]),[]).append(n)
            for (k,name),ns in missing.items():
                add(prefix+"-passive-"+k+"-"+code(name),ref,"角色技能",1,title+name,"独立被动入口未匹配，部分效果可能由共用行为处理；涉及 "+"/".join(ns)+" 星。",role_ask)
            for e in r["fr" if side=="Front" else "br"]:
                if e["text"] and not any(e[k] for k in ("levels","owner","team")):
                    add(prefix+"-e"+str(e["n"]),ref,"角色星魂",2,title+"E"+str(e["n"])+" "+e["name"],"专属事件分支需对照；配置效果为 "+e["text"],"保持其他条件相同，对照前一星魂与此星魂。"+role_ask)
            if (r["side"] in (side,"Both") and r["aid"] not in (1321,1310,1308,1410,1307,1005,1210,1105,6042)) or (side=="Front" and r["side"]=="Back"):
                for k,t in r["trial"]["talents"].items():
                    add(prefix+"-trace-"+k,ref,"角色行迹",2,title+t["name"],"逐事件核验；本体行迹原文 "+t["text"],role_ask)
                add(prefix+"-empower",ref,"角色技能",2,title+"站位联动","需联测天赋、行迹、星魂与站位赋能。",role_ask)
    checks=json.loads((root/"enemy_coverage.json").read_bytes())["audit"]
    monsters=json.loads((root/"encounters.json").read_bytes())["monsters"]
    for mid,report in checks.items():
        monster=monsters[mid]
        issues=[s["name"]+" #"+str(s["id"]) for s in monster["skills"] if report["skills"][str(s["id"])]["issues"]]
        scene=report.get("scene",{})
        pending=scene.get("pending",[]) or report["entry"]
        if not (issues or pending or scene.get("inferred")):continue
        text=("技能与被动　"+"、".join(issues)+"。" if issues else "")+("条件推定　"+"、".join(scene.get("inferred",[])) if scene.get("inferred") else "")
        add("foe-"+mid,"encounter","敌方行动",1 if monster["tier"]>=5 else 2,monster["name"]+" #"+mid,
            text+"　"+" / ".join(pending[:2])+"　完整记录见资料与机制中的对应敌人。","填写关卡、星级、阶段、行动前后数值、技能、索敌、触发状态及回调顺序。")
    for t in db["traits"].values():
        ref="trait-"+str(t["id"])
        for l in t["layers"]:
            if l["ability"] and t["id"] not in (100402,101002,200202,200502,300202,300302,100602):
                add(ref+"-"+str(l["n"]),ref,"羁绊",2,t["name"]+" · "+str(l["n"])+" 档","静态属性已读入，专属行为需对照。"+l["text"],"记录有效成员、档位、受益者、触发前后属性与伤害。")
        for path in t["external"]:
            add(ref+"-external-"+code(path),ref,"配置证据",2,t["name"]+" · "+path.split("/")[-1],"缺少引用正文 "+path,"补充本季文件版本、脚本条件、参数位置或对应实测。")
    for g in db["gear"].values():
        if (g["ability"] and g["ability"].split("_")[-1] not in runtime["gear"]) or (not g["ability"] and g["text"] and not g["func"] and g["cat"]!="Basic"):
            ref="gear-"+str(g["id"]);add(ref,ref,"装备与改件",1,g["name"],"条件效果／备战奖励待核验。"+g["text"],"同一持有者在穿戴前后，何时触发、叠几层、持续多久、改变哪项数值？")
    for s in db["sets"].values():
        for q in s["rules"]:
            if q["ability"] and s["id"] not in runtime["sets"]:
                ref="set-"+str(s["id"]);add(ref+"-"+str(q["count"]),ref,"遗器与位面",2,s["name"]+" · "+str(q["count"])+" 件","静态差值已计，条件能力待核验。"+q["text"],"记录件数、触发门槛、变动属性及持续回合。")
    for i,note in runtime["cones"].items():
        ref="cone-"+i;add(ref,ref,"光锥",2,articles[ref]["name"],note,"记录持有人、站位、叠影、触发顺序、属性／行动条／伤害差值。")
    for ref,status in runtime["inv"].items():
        a=articles[ref]; group=book["groups"][a["group"]];i=ref.split("-")[1]
        if status not in ("战斗面板已接入。","单场效果已接入。"):
            scope=any(v in status for v in ["备战","手动","槽","填写","木桩"])
            add(ref,ref,group,3 if scope else 2,a["name"],status+" "+db["scenario"]["investments"][a["group"]][i]["text"],"记录获得条件、实际数值、受益对象及进战前后差值。")
        if a["group"]=="light" and "尚缺本季单项掉落" in a["body"]:
            add(ref+"-drop",ref,"配置证据",3,a["name"]+" · 本季掉落资格","4.7 总表存在，缺少入画奇航单项掉落证据。","记录赛季、关卡、掉落界面与获取条件。")
    for a in articles.values():
        if a["group"] in ("talent","pal"):
            add(a["key"],a["key"],book["groups"][a["group"]],3,a["name"],"手册已收录，单场模型没有此项独立选择器。","记录解锁等级、效果编号、触发条件、局内前后读数。")
    return sorted(rows.values(),key=lambda x:(x["level"],x["group"],x["id"]))

if __name__=="__main__":
    import argparse
    parser=argparse.ArgumentParser()
    parser.add_argument("handbook",type=Path,help="handbook/data.json or generated handbook HTML")
    args=parser.parse_args()
    root=Path(__file__).resolve().parent
    source=args.handbook.read_text(encoding="utf8")
    if args.handbook.suffix.lower()==".html":
        source=re.search(r'id="bookData">(.*?)</script>',source,re.S)[1]
    rows=collect(root,json.loads(source))
    (root/"calibration.json").write_text(json.dumps(rows,ensure_ascii=False,separators=(",",":")),encoding="utf8")
    print(len(rows),"calibration items")
