"""Add native embedded video and verified notes to an editable deck export.

Run from the workspace root:
python artifacts/terrainfit-pitch/scripts/finalize-pptx.py INPUT.pptx OUTPUT.pptx
"""
import hashlib
import json
from pathlib import Path
import re
import subprocess
import sys
from zipfile import ZipFile
from lxml import etree
from pptx import Presentation
from pptx.enum.shapes import MSO_SHAPE_TYPE

ROOT = Path(__file__).resolve().parents[3]
ART = ROOT / "artifacts/terrainfit-pitch"
OUT = ROOT / "generated-artifacts/terrainfit-pitch"
VIDEO = ROOT / "attached_assets/WhatsApp_Video_2026-11-27_at_10.06.37_PM_1795814950002.mp4"
POSTER = ART / "public/campus-poster.jpg"


def digest(data):
    return hashlib.sha256(data).hexdigest()


def finalize(source, target):
    deck = Presentation(source)
    assert len(deck.slides) == 8, "Deck must contain exactly eight slides"
    manifest = json.loads((ART / "src/data/slides-manifest.json").read_text())
    assert len(manifest) == 8
    for slide, item in zip(deck.slides, manifest):
        slide.notes_slide.notes_text_frame.text = item["speakerNotes"]

    slide = deck.slides[4]
    # Replace any exported media with the exact original, keeping editable text
    # and the static poster underneath. No linked-video substitution is allowed.
    for shape in list(slide.shapes):
        if shape.shape_type == MSO_SHAPE_TYPE.MEDIA:
            slide.shapes._spTree.remove(shape._element)
    height = int(deck.slide_height * 0.84)
    width = int(height * 960 / 944)
    x = int(deck.slide_width * 0.94) - width
    y = int(deck.slide_height * 0.08)
    movie = slide.shapes.add_movie(
        str(VIDEO), x, y, width, height,
        poster_frame_image=str(POSTER), mime_type="video/mp4",
    )
    movie.name = "Original campus context — 29.08 seconds — click to play at 1x"
    target = Path(target)
    target.parent.mkdir(parents=True, exist_ok=True)
    deck.save(target)

    original_hash = digest(VIDEO.read_bytes())
    probe = json.loads(subprocess.check_output([
        "ffprobe", "-v", "error", "-show_entries",
        "format=duration:stream=width,height,codec_name,r_frame_rate",
        "-of", "json", str(VIDEO)
    ]))
    video_stream = next(s for s in probe["streams"] if "width" in s)
    assert abs(float(probe["format"]["duration"]) - 29.08) < 0.001
    assert (video_stream["width"], video_stream["height"]) == (960, 944)
    with ZipFile(target) as z:
        assert z.testzip() is None
        videos = [n for n in z.namelist() if n.startswith("ppt/media/") and n.endswith(".mp4")]
        matching = [n for n in videos if digest(z.read(n)) == original_hash]
        assert matching, "Original video must be embedded byte for byte"
        rels = etree.fromstring(z.read("ppt/slides/_rels/slide5.xml.rels"))
        media_rels = [dict(r.attrib) for r in rels if
                      r.get("Type", "").endswith(("/video", "/media"))]
        assert media_rels and all(r.get("TargetMode") != "External" for r in media_rels)
        slide_xml = etree.fromstring(z.read("ppt/slides/slide5.xml"))
        ns = {"p": "http://schemas.openxmlformats.org/presentationml/2006/main",
              "a": "http://schemas.openxmlformats.org/drawingml/2006/main"}
        assert slide_xml.findall(".//a:videoFile", ns), "Native video shape missing"
        # No speed-changing nodes or links to an external video.
        assert not slide_xml.xpath("//*[local-name()='cTn' and @spd and @spd!='100000']")
        notes = [n for n in z.namelist() if re.fullmatch(r"ppt/notesSlides/notesSlide\d+\.xml", n)]
        assert len(notes) == 8
        text_counts = []
        for i in range(1, 9):
            t = etree.fromstring(z.read(f"ppt/slides/slide{i}.xml"))
            text_counts.append(len(t.findall(".//a:t", ns)))
        assert all(n >= 3 for n in text_counts), "Editable text must remain on every slide"

    durations = [14, 24, 23, 39, 31, 31, 25, 23]
    spoken = []
    for i, item in enumerate(manifest):
        text = item["speakerNotes"]
        match = re.search(r"\*\*Say:\*\* “(.*?)”", text, re.S)
        words = len(re.findall(r"\b[\w]+(?:[’'-][\w]+)*\b", match.group(1))) if match else 0
        speech_seconds = durations[i] - (14 if i == 3 else 0)
        spoken.append({"slide": i + 1, "seconds": durations[i], "spoken_words": words,
                       "words_per_minute_in_speaking_window": round(words / speech_seconds * 60, 1)})
    assert sum(durations) == 210
    report = {
        "slides": 8, "editable_text_runs_per_slide": text_counts, "notes_slides": len(notes),
        "embedded_original_video_sha256": original_hash, "embedded_video_parts": matching,
        "media_relationships_slide5": media_rels, "original_video_probe": probe,
        "video_shape_aspect_ratio": width / height,
        "original_aspect_ratio": 960 / 944, "poster_present": True,
        "presentation_seconds": 210, "discussion_buffer_seconds": 30,
        "video_seconds": 29.08, "video_start_allowance_seconds": 1.92,
        "timing_is_official_limit": False, "script": spoken,
        "total_spoken_words": sum(s["spoken_words"] for s in spoken),
        "desktop_powerpoint_playback_tested": False,
        "playback_limitation": "Native package integrity verified; desktop PowerPoint and event-laptop playback not available in this environment.",
    }
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / "package-verification.json").write_text(json.dumps(report, indent=2))
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    if len(sys.argv) != 3:
        raise SystemExit(__doc__)
    finalize(sys.argv[1], sys.argv[2])
