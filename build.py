"""Build the portable simulator using only the standard library."""
import argparse
import base64
import html
import json
from pathlib import Path

ROOT=Path(__file__).resolve().parent

def render(destination):
    catalog=json.loads((ROOT/"catalog.json").read_bytes())
    template=(ROOT/"studio.html").read_text(encoding="utf8")
    def embedded(value):
        return json.dumps(value,ensure_ascii=False,separators=(",",":")).replace("<","\\u003c")
    assets={p.stem:"data:image/webp;base64,"+base64.b64encode(p.read_bytes()).decode("ascii")
            for p in sorted((ROOT/"portraits").glob("*.webp"))}
    assets.update({"gear"+p.stem:"data:image/webp;base64,"+base64.b64encode(p.read_bytes()).decode("ascii") for p in sorted((ROOT/"gear-icons").glob("*.webp"))})
    content={"__WEBVIEW_LICENSE__":html.escape((ROOT/"desktop/WebView2-LICENSE.txt").read_text(encoding="utf8")),
             "__CALIBRATION__":embedded(json.loads((ROOT/"calibration.json").read_bytes())),
             "/*__CALIBRATION_UI__*/":(ROOT/"calibration.js").read_text(encoding="utf8"),
             "/*__CSS__*/":(ROOT/"studio.css").read_text(encoding="utf8"),
             "/*__UI__*/":(ROOT/"ui.js").read_text(encoding="utf8"),
             "/*__MODEL__*/":(ROOT/"lightcones.js").read_text(encoding="utf8")+"\n"+(ROOT/"investments.js").read_text(encoding="utf8")+"\n"+(ROOT/"front_traces.js").read_text(encoding="utf8")+"\n"+(ROOT/"model.js").read_text(encoding="utf8"),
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
