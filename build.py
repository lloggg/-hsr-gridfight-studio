"""Build the portable simulator using only the standard library."""
import argparse
import base64
import html
import json
from pathlib import Path
from release_notes import render_notes

ROOT=Path(__file__).resolve().parent

def render(destination):
    catalog=json.loads((ROOT/"catalog.json").read_bytes())
    catalog["targeting"]=json.loads((ROOT/"targeting.json").read_bytes())
    catalog["encounters"]=json.loads((ROOT/"encounters.json").read_bytes())
    catalog["enemyAudit"]=json.loads((ROOT/"enemy_coverage.json").read_bytes())
    catalog["enemyAudit"]["sources"]=json.loads((ROOT/"enemy_sources.json").read_bytes())
    template=(ROOT/"studio.html").read_text(encoding="utf8")
    season=(ROOT/"season.css").read_text(encoding="utf8").replace("__SEASON_ART__",base64.b64encode((ROOT/"season-art.webp").read_bytes()).decode("ascii"))
    def embedded(value):
        return json.dumps(value,ensure_ascii=False,separators=(",",":")).replace("<","\\u003c")
    assets={p.stem:"data:image/webp;base64,"+base64.b64encode(p.read_bytes()).decode("ascii")
            for p in sorted((ROOT/"portraits").glob("*.webp"))}
    assets.update({"gear"+p.stem:"data:image/webp;base64,"+base64.b64encode(p.read_bytes()).decode("ascii") for p in sorted((ROOT/"gear-icons").glob("*.webp"))})
    assets.update({"enemy"+p.stem:"data:image/webp;base64,"+base64.b64encode(p.read_bytes()).decode("ascii") for p in sorted((ROOT/"enemy-icons").glob("*.webp"))})
    content={"__RELEASE_NOTES__":render_notes(ROOT),
             "__WEBVIEW_LICENSE__":html.escape((ROOT/"desktop/WebView2-LICENSE.txt").read_text(encoding="utf8")),
             "__CALIBRATION__":embedded(json.loads((ROOT/"calibration.json").read_bytes())),
             "__ARCHIVED__":embedded(json.loads((ROOT/"calibration_v020_archive.json").read_bytes())),
             "/*__CALIBRATION_UI__*/":(ROOT/"calibration.js").read_text(encoding="utf8"),
             "/*__CSS__*/":(ROOT/"studio.css").read_text(encoding="utf8")+"\n"+season+"\n"+(ROOT/"release_notes.css").read_text(encoding="utf8"),
             "/*__UI__*/":(ROOT/"ui.js").read_text(encoding="utf8").replace("/*__ENCOUNTER_UI__*/","\n".join((ROOT/f).read_text(encoding="utf8") for f in ("enemy_formula_ui.js","encounter_ui.js"))).replace("/*__REPLAY_UI__*/",(ROOT/"replay_ui.js").read_text(encoding="utf8")),
             "/*__MODEL__*/":"\n".join((ROOT/f).read_text(encoding="utf8") for f in ("lightcones.js","investments.js","turn_order.js","enemy_effects.js","enemy_pam.js","enemy_belobog.js","enemy_listeners.js","encounters.js","front_traces.js","techniques.js","supports47.js","model.js")),
             "/*__INVEST_UI__*/":(ROOT/"investment_ui.js").read_text(encoding="utf8"),
             "__MECHANISM_AUDIT__":embedded(json.loads((ROOT/"mechanism-audit.json").read_text(encoding="utf8"))),
             "__DATA__":embedded(catalog),
             "__IMAGES__":embedded(assets)}
    for key,value in content.items():
        template=template.replace(key,value)
    destination.parent.mkdir(exist_ok=True,parents=True)
    destination.write_text(template,encoding="utf8")
    handbook_template=(ROOT/"handbook/reader.html").read_text(encoding="utf8")
    book=embedded(json.loads((ROOT/"handbook/data.json").read_bytes()))
    (destination.parent/"入画奇航4.7机制核验手册.html").write_text(handbook_template.replace("__HANDBOOK_DATA__",book),encoding="utf8")
    print(destination.name,destination.stat().st_size,"bytes")

if __name__=="__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("destination",type=Path,nargs="?",default=ROOT/"入画奇航配队计算器.html")
    render(parser.parse_args().destination)
