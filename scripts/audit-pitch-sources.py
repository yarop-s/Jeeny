"""Extract supplied pitch evidence without touching the rider application."""
from pathlib import Path
import json
import zipfile
import xml.etree.ElementTree as ET
import fitz
from PIL import Image, ImageOps, ImageDraw

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "generated-artifacts/terrainfit-pitch/source-audit"
OUT.mkdir(parents=True, exist_ok=True)
pdfs = list((ROOT / "attached_assets").glob("*.pdf"))
pdfs += list(OUT.rglob("*.pdf"))
for path in pdfs:
    doc = fitz.open(path)
    stem = path.stem
    text = "\n\n".join(f"--- PAGE {i+1} ---\n{p.get_text()}" for i, p in enumerate(doc))
    (OUT / f"{stem}.txt").write_text(text)
    thumbs = []
    for i, page in enumerate(doc):
        pix = page.get_pixmap(matrix=fitz.Matrix(min(1, 900/page.rect.width), min(1, 900/page.rect.width)))
        image = Image.frombytes("RGB", [pix.width, pix.height], pix.samples)
        if len(doc) <= 15:
            image.save(OUT / f"{stem}-page-{i+1}.png")
        thumb = ImageOps.contain(image, (390, 255))
        tile = Image.new("RGB", (410, 285), "white")
        tile.paste(thumb, ((410-thumb.width)//2, 20))
        ImageDraw.Draw(tile).text((10, 5), f"Page {i+1}", fill="black")
        thumbs.append(tile)
    montage = Image.new("RGB", (410*3, 285*((len(thumbs)+2)//3)), "#dddddd")
    for i, image in enumerate(thumbs):
        montage.paste(image, ((i%3)*410, (i//3)*285))
    montage.save(OUT / f"{stem}-montage.jpg")
    print(path.name, "pages", len(doc), "text", len(text))

ns = {"a": "http://schemas.openxmlformats.org/drawingml/2006/main"}
for path in (ROOT / "attached_assets").glob("*.pptx"):
    with zipfile.ZipFile(path) as z:
        slides = sorted((n for n in z.namelist() if __import__("re").match(r"ppt/slides/slide\d+\.xml$", n)), key=lambda n: int(__import__("re").search(r"(\d+)\.xml", n).group(1)))
        content = []
        for name in slides:
            tree = ET.fromstring(z.read(name))
            content.append(name + "\n" + "\n".join(e.text or "" for e in tree.findall(".//a:t", ns)))
        (OUT / f"{path.stem}.txt").write_text("\n\n".join(content))
        print(path.name, len(slides), "slides")
print("Spreadsheet candidates:", [str(p.relative_to(ROOT)) for p in ROOT.rglob("*") if p.suffix in (".xlsx", ".xls", ".ods") and "node_modules" not in str(p) and ".pythonlibs" not in str(p)])
