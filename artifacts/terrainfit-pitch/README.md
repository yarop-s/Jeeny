# JEENY TERRAINFIT — competition pitch

Exactly eight editable source slides. No mobile-product changes are part of this artifact.

## Use

The registered slides preview is `/terrainfit-pitch/`. All media paths respect its base path. Video on slide 5 is the original supplied MP4 imported from `attached_assets`, not a linked video service.

```sh
pnpm --filter @workspace/terrainfit-pitch run validate-slides
pnpm --filter @workspace/terrainfit-pitch run typecheck
# The managed artifact workflow supplies PORT and BASE_PATH.
bash artifacts/terrainfit-pitch/scripts/render-slides.sh
python artifacts/terrainfit-pitch/scripts/build-rehearsal.py
```

## Regenerate final files

1. Run the registered preview and export this artifact as PPTX and PDF.
2. Add the original local video as a native PowerPoint movie and attach the exact notes:

```sh
python artifacts/terrainfit-pitch/scripts/finalize-pptx.py exported.pptx final.pptx
```

3. Inspect `generated-artifacts/terrainfit-pitch/package-verification.json`; render the PDF with PyMuPDF for an eight-page check. The finalization script asserts exactly eight slides, editable text on every slide, eight notes sections, native local video relationships and byte-identical original media. It does not assert that desktop PowerPoint was tested.
4. Test slide 5 on the actual event laptop. PowerPoint playback is a separate compatibility check.

Python dependencies are managed in the root `pyproject.toml`: PyMuPDF, Pillow and python-pptx. Chromium and ffmpeg/ffprobe are system tools. The original source video must exist at `attached_assets/WhatsApp_Video_2026-11-27_at_10.06.37_PM_1795814950002.mp4`; do not replace or accelerate it.

## Package contents

- `src/pages/slides/`: eight editable JSX slides.
- `src/data/slides-manifest.json`: ordering, titles and full speaker notes.
- `public/`: unchanged original logo, extracted poster and authentic runtime captures.
- `docs/evidence-matrix.md`: completed before visual design, all six official categories.
- `docs/source-and-claim-audit.md`: source precedence, implementation ledger and exclusions.
- `docs/problem-research.md`: cited context and missing local evidence.
- `docs/runtime-evidence.md`: exact observed inputs, results and non-observations.
- `docs/rehearsal.md`: 210-second script, separate 30-second discussion, 30-second explanation, team introduction, 20 Q&As and offline/live fallback.
- `docs/skeptical-scorecard-review.md`: conservative official-scale mock review, not an outcome prediction.
- `docs/verification.md`: final visual, export and media checks.
- `scripts/`: render, notes/video packaging and rehearsal generation.
- Root `scripts/audit-pitch-sources.py`: extraction and reference contact sheets.

## Editorial rules

The official six-category scorecard governs evaluation; the latest app governs features. Keep deterministic physics, local simulation, modeled terrain and unverified fixture flags explicit. No numerical survey claim without original row-level evidence. No invented individual roles, competitor assertions, live Jeeny integrations or implemented FleetOS. Pilot and revenue are proposals.

210 seconds is a rehearsal target, not an established official limit. Source/reference filenames are not timing evidence.
