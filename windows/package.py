"""Build a portable editor from the same assets used by the desktop installer."""
import base64
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
EDITOR = ROOT / "editor"

def embedded(path, mime):
    return "data:" + mime + ";base64," + base64.b64encode(path.read_bytes()).decode("ascii")

def package(destination):
    css = (EDITOR / "editor.css").read_text(encoding="utf-8")
    css = css.replace("assets/fa.woff", embedded(EDITOR / "assets/fa.woff", "font/woff"))
    html = (EDITOR / "index.html").read_text(encoding="utf-8")
    html = html.replace('<link rel="stylesheet" href="editor.css">', "<style>" + css + "</style>")
    for name, mime in [("studio.webp", "image/webp"), ("bitcap.ico", "image/x-icon")]:
        html = html.replace("assets/" + name, embedded(EDITOR / "assets" / name, mime))
    def script(match):
        code = (EDITOR / match[1]).read_text(encoding="utf-8")
        return "<script>" + code.replace("</script", r"<\/script") + "</script>"
    html = re.sub(r'<script src="([^"]+)"></script>', script, html)
    notices = "\n".join((EDITOR / "assets" / n).read_text(encoding="utf-8") for n in ("FONT-LICENSE.txt", "ICON-LICENSE.txt"))
    html = html.replace("</html>", "<!--\n" + notices.replace("--", "—") + "\n-->\n</html>")
    destination.parent.mkdir(parents=True, exist_ok=True)
    destination.write_text(html, encoding="utf-8")

if __name__ == "__main__":
    package(Path(sys.argv[1]))
