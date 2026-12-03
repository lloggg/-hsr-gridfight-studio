"""Build the portable simulator using only the standard library."""
import argparse
import base64
import html
import json
from pathlib import Path

ROOT=Path(__file__).resolve().parent

def render(destination):
    template=(ROOT/"studio.html").read_text(encoding="utf8")
    def embedded(value):
        return json.dumps(value,ensure_ascii=False,separators=(",",":")).replace("<","\\u003c")
    assets={p.stem:"data:image/webp;base64,"+base64.b64encode(p.read_bytes()).decode("ascii")
            for p in sorted((ROOT/"portraits").glob("*.webp"))}
    content={"__WEBVIEW_LICENSE__":html.escape((ROOT/"desktop/WebView2-LICENSE.txt").read_text(encoding="utf8")),
             "/*__CSS__*/":(ROOT/"studio.css").read_text(encoding="utf8"),
             "/*__UI__*/":(ROOT/"ui.js").read_text(encoding="utf8"),
             "/*__MODEL__*/":(ROOT/"lightcones.js").read_text(encoding="utf8")+"\n"+(ROOT/"investments.js").read_text(encoding="utf8")+"\n"+(ROOT/"model.js").read_text(encoding="utf8"),
             "/*__INVEST_UI__*/":(ROOT/"investment_ui.js").read_text(encoding="utf8"),
             "__DATA__":embedded(json.loads((ROOT/"catalog.json").read_text(encoding="utf8"))),
             "__IMAGES__":embedded(assets)}
    for key,value in content.items():
        template=template.replace(key,value)
    destination.parent.mkdir(exist_ok=True,parents=True)
    destination.write_text(template,encoding="utf8")
    print(destination.name,destination.stat().st_size,"bytes")

if __name__=="__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("destination",type=Path,nargs="?",default=ROOT/"入画奇航配队计算器.html")
    render(parser.parse_args().destination)
