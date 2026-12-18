"""Build the offline announcement and its section index from CHANGELOG.md."""
from html import escape
import re


def inline(text):
    return re.sub(r"\*\*([^*]+)\*\*", r"<strong>\1</strong>", escape(text))


def render_notes(root):
    version = (root / "VERSION").read_text(encoding="utf8").strip()
    lines = (root / "CHANGELOG.md").read_text(encoding="utf8").splitlines()
    if not lines[0].startswith("# ") or "v" + version not in lines[0]:
        raise ValueError("CHANGELOG.md must start with the release title and version")
    title = escape(lines[0][2:])
    headings = []
    body = []
    in_list = False
    for line in lines[1:] + [""]:
        line = line.strip()
        if in_list and not line.startswith("- "):
            body.append("</ul>")
            in_list = False
        if line.startswith("## "):
            n = len(headings) + 1
            label = escape(line[3:])
            number = f'<span aria-hidden="true">{n:02}</span>'
            headings.append(f'<button data-jump="note{n}">{number}{label}</button>')
            body.append(f'<h3 id="note{n}" tabindex="-1">{number}{label}</h3>')
        elif line.startswith("- "):
            if not in_list:
                body.append("<ul>")
                in_list = True
            body.append(f"<li>{inline(line[2:])}</li>")
        elif line:
            body.append(f"<p>{inline(line)}</p>")
    return f"""
    <div class="notes-layout">
      <div class="notes-index" role="navigation" aria-label="公告目录">
        <b>本次更新</b>
        {''.join(headings)}
        <button class="notes-back" data-jump="simulation">← 回到配队与曲线</button>
      </div>
      <div class="notes-paper">
        <h2 id="notesTitle" tabindex="-1">{title}</h2>
        {''.join(body)}
        <div class="notes-end">
          <button data-jump="notesTitle">回到公告顶部 ↑</button>
          <button class="blue" data-jump="simulation">回到配队与曲线</button>
        </div>
      </div>
    </div>"""
