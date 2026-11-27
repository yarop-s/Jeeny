"""Produce an offline, self-contained rehearsal HTML and printable PDF."""
from pathlib import Path
import html
import re
import subprocess

ROOT = Path(__file__).resolve().parents[3]
ART = ROOT / "artifacts/terrainfit-pitch"
OUT = ROOT / "generated-artifacts/terrainfit-pitch"
OUT.mkdir(parents=True, exist_ok=True)


def inline(text):
    text = html.escape(text)
    text = re.sub(r"\*\*(.+?)\*\*", r"<strong>\1</strong>", text)
    text = re.sub(r"`([^`]+)`", r"<code>\1</code>", text)
    return text


def markdown(text):
    result, rows, paragraph = [], [], []

    def flush():
        if paragraph:
            result.append("<p>" + inline(" ".join(paragraph)) + "</p>")
            paragraph.clear()
        if rows:
            result.append("<table>" + "".join(rows) + "</table>")
            rows.clear()

    for line in text.splitlines() + [""]:
        if not line.strip():
            flush()
        elif line.startswith("|"):
            if re.fullmatch(r"[\s|:-]+", line):
                continue
            cells = line.strip("|").split("|")
            rows.append("<tr>" + "".join("<td>" + inline(c.strip()) + "</td>" for c in cells) + "</tr>")
        elif line.startswith("#"):
            flush()
            n = len(line) - len(line.lstrip("#"))
            result.append(f"<h{n}>" + inline(line[n:].strip()) + f"</h{n}>")
        elif line.startswith("- ") or re.match(r"^\d+\. ", line):
            flush()
            result.append("<p class='list'>" + inline(line) + "</p>")
        else:
            paragraph.append(line)
    return "\n".join(result)


sections = ["rehearsal.md", "runtime-evidence.md", "skeptical-scorecard-review.md"]
body = "\n".join("<section>" + markdown((ART / "docs" / p).read_text()) + "</section>" for p in sections)
document = """<!doctype html><html lang="en"><meta charset="utf-8">
<title>TerrainFit — speaker notes and judge preparation</title>
<style>
@page{size:A4;margin:18mm}*{box-sizing:border-box}body{font:11pt/1.48 Arial,sans-serif;color:#281333;max-width:190mm;margin:auto}
h1{font-size:24pt;color:#360053;line-height:1.15}h2{font-size:17pt;color:#EC008C;margin-top:1.4em}
h3{font-size:13pt;color:#360053}h1,h2,h3{break-after:avoid}p{orphans:3;widows:3}
section+section{break-before:page}table{border-collapse:collapse;font-size:8.5pt;width:100%;overflow-wrap:anywhere}
td{border:1px solid #ddd;padding:6px;vertical-align:top}tr:first-child{background:#FFF0F7;font-weight:bold}
code{font-size:.88em;background:#FFF0F7;overflow-wrap:anywhere}.list{margin:.55em 0 0 1em}a{color:#EC008C}
</style><body>""" + body + "</body></html>"
out = OUT / "TerrainFit-Rehearsal-and-Judges.html"
out.write_text(document)
subprocess.run([
    "chromium", "--headless", "--no-sandbox", "--disable-gpu",
    "--no-pdf-header-footer", "--print-to-pdf=" + str(OUT / "TerrainFit-Rehearsal-and-Judges.pdf"),
    out.as_uri()
], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
print(OUT / "TerrainFit-Rehearsal-and-Judges.pdf")
