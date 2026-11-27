"""Add native embedded video and verified notes to an editable deck export.

Run from the workspace root:
python artifacts/terrainfit-pitch/scripts/finalize-pptx.py INPUT.pptx OUTPUT.pptx
"""
import hashlib
import json
import posixpath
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
    # PowerPoint uses 100000 as 100%. Write the default speed explicitly so
    # the package records natural-speed playback rather than relying on an
    # omitted timing attribute.
    timing = slide._element.xpath(".//p:timing")
    assert len(timing) == 1, "Native movie timing is missing"
    media_timing = timing[0].xpath(".//p:video/p:cMediaNode/p:cTn")
    assert len(media_timing) == 1, "Native movie playback timing is missing"
    media_timing[0].set("spd", "100000")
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
    decode = subprocess.run(
        ["ffmpeg", "-v", "error", "-i", str(VIDEO), "-f", "null", "-"],
        capture_output=True, text=True,
    )
    assert decode.returncode == 0, f"Original video failed full decode: {decode.stderr}"
    with ZipFile(target) as z:
        assert z.testzip() is None
        videos = [n for n in z.namelist() if n.startswith("ppt/media/") and n.endswith(".mp4")]
        matching = [n for n in videos if digest(z.read(n)) == original_hash]
        assert matching, "Original video must be embedded byte for byte"
        rels = etree.fromstring(z.read("ppt/slides/_rels/slide5.xml.rels"))
        rels_by_id = {r.get("Id"): dict(r.attrib) for r in rels}
        media_rels = [dict(r.attrib) for r in rels if
                      r.get("Type", "").endswith(("/video", "/media"))]
        assert media_rels and all(r.get("TargetMode") != "External" for r in media_rels)
        slide_xml = etree.fromstring(z.read("ppt/slides/slide5.xml"))
        ns = {"p": "http://schemas.openxmlformats.org/presentationml/2006/main",
              "a": "http://schemas.openxmlformats.org/drawingml/2006/main",
              "r": "http://schemas.openxmlformats.org/officeDocument/2006/relationships"}
        video_files = slide_xml.findall(".//a:videoFile", ns)
        assert len(video_files) == 1, "Native video shape missing or duplicated"
        embedded_video = slide_xml.xpath(
            "//*[local-name()='media' and namespace-uri()='http://schemas.microsoft.com/office/powerpoint/2010/main']/@r:embed",
            namespaces=ns,
        )
        assert len(embedded_video) == 1, "Embedded-media relationship missing"
        video_rel_ids = [video_files[0].get(f"{{{ns['r']}}}link"), embedded_video[0]]
        video_targets = []
        for rel_id in video_rel_ids:
            rel = rels_by_id.get(rel_id)
            assert rel and rel.get("TargetMode") != "External", "Video relationship must be internal"
            assert rel["Type"].endswith(("/video", "/media")), "Invalid video relationship type"
            video_targets.append(posixpath.normpath(posixpath.join("ppt/slides", rel["Target"])))
        assert video_targets[0] == video_targets[1], "Video relationships must target the same MP4"
        assert video_targets[0] in z.namelist(), "Embedded MP4 relationship target is missing"

        movie_pic = next(
            (pic for pic in slide_xml.findall(".//p:pic", ns)
             if pic.find(".//p:cNvPr", ns) is not None and
             pic.find(".//p:cNvPr", ns).get("name") ==
             "Original campus context — 29.08 seconds — click to play at 1x"),
            None,
        )
        assert movie_pic is not None, "Native movie picture shape is missing"
        movie_xfrm = movie_pic.find("./p:spPr/a:xfrm", ns)
        movie_ext = movie_xfrm.find("a:ext", ns) if movie_xfrm is not None else None
        assert movie_ext is not None, "Native movie geometry is missing"
        actual_ratio = int(movie_ext.get("cx")) / int(movie_ext.get("cy"))
        assert abs(actual_ratio - 960 / 944) < 0.000001, \
            "Native movie shape must preserve the original aspect ratio"
        click_action = movie_pic.find(".//a:hlinkClick", ns)
        assert click_action is not None and click_action.get("action") == "ppaction://media", \
            "Movie must start on user click"
        poster_blip = movie_pic.find(".//a:blip", ns)
        assert poster_blip is not None, "Movie poster frame is missing"
        poster_rel = rels_by_id.get(poster_blip.get(f"{{{ns['r']}}}embed"))
        assert poster_rel and poster_rel["Type"].endswith("/image") and \
            poster_rel.get("TargetMode") != "External", "Poster relationship must be local"
        poster_target = posixpath.normpath(posixpath.join("ppt/slides", poster_rel["Target"]))
        assert poster_target in z.namelist(), "Poster image target is missing"
        assert digest(z.read(poster_target)) == digest(POSTER.read_bytes()), \
            "Embedded poster must match the supplied local poster"

        timing_nodes = slide_xml.xpath(
            ".//p:timing/p:tnLst/p:par/p:cTn/p:childTnLst/p:video/p:cMediaNode/p:cTn",
            namespaces=ns,
        )
        assert len(timing_nodes) == 1, "Native video timing is missing"
        assert timing_nodes[0].get("spd") == "100000", "Video playback must be explicitly 1x"
        start_conditions = timing_nodes[0].find("p:stCondLst", ns)
        assert start_conditions is not None and start_conditions.find("p:cond", ns).get("delay") == \
            "indefinite", "Video must wait for user-initiated playback"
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
        "video_playback_speed_percent": 100000,
        "video_requires_user_click": True,
        "full_original_video_decode_passed": True,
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
