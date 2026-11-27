"""Build the offline delivery bundle without committing generated binary output."""
from pathlib import Path
import json
from zipfile import ZipFile, ZIP_DEFLATED

ROOT = Path(__file__).resolve().parents[3]
ART = ROOT / "artifacts/terrainfit-pitch"
OUT = ROOT / "generated-artifacts/terrainfit-pitch"
SKIP = {"node_modules", "dist", "__pycache__", ".cache", ".vite", ".vite-temp"}
bundle = OUT / "TerrainFit-Complete-Competition-Package.zip"
with ZipFile(bundle, "w", ZIP_DEFLATED, compresslevel=6) as z:
    for path in ART.rglob("*"):
        if (path.is_file() and not path.name.endswith(".tsbuildinfo")
                and not any(part in SKIP for part in path.relative_to(ART).parts)):
            z.write(path, path.relative_to(ROOT))
    for path in [
        ROOT / "scripts/audit-pitch-sources.py",
        ROOT / "pyproject.toml", ROOT / "uv.lock",
        ROOT / "package.json", ROOT / "pnpm-lock.yaml",
        ROOT / "pnpm-workspace.yaml", ROOT / "tsconfig.base.json",
        ROOT / "attached_assets/WhatsApp_Video_2026-11-27_at_10.06.37_PM_1795814950002.mp4",
        ROOT / "attached_assets/Pasted-JUDGES-SCORECARD-MOBILITY-AI-HACKATHON-FROM-IDEA-TO-DEM_1795815200529.txt",
    ]:
        z.write(path, path.relative_to(ROOT))
    for name in ["JEENY-TERRAINFIT-Competition.pptx", "JEENY-TERRAINFIT-Competition.pdf",
                 "TerrainFit-Rehearsal-and-Judges.pdf", "TerrainFit-Rehearsal-and-Judges.html",
                 "package-verification.json"]:
        z.write(OUT / name, "deliverables/" + name)
    for path in (OUT / "rendered").glob("*.png"):
        z.write(path, "deliverables/rendered/" + path.name)
    for path in (OUT / "source-audit").glob("research-*.json"):
        z.write(path, "evidence/research/" + path.name)
    index = """JEENY TERRAINFIT — TEAM UNEXPECTED

Start with deliverables/JEENY-TERRAINFIT-Competition.pptx.
Matching PDF has a static poster instead of video playback.
Rehearsal PDF includes notes, 20 judge Q&As, runtime report and mock review.
Editable JSX source, documentation, genuine screenshots and generation scripts
are under artifacts/terrainfit-pitch/. Read its README.md for reproduction.
Original MP4 and official scorecard are included under attached_assets/.

210 seconds is a planning target, not a verified official time limit.
Native embedded media was inspected; desktop PowerPoint playback was not tested.
"""
    z.writestr("START-HERE.txt", index)
with ZipFile(bundle) as z:
    assert z.testzip() is None
print(json.dumps({"bundle": str(bundle.relative_to(ROOT)), "bytes": bundle.stat().st_size}))
