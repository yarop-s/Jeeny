# Final verification — 27 November 2026

## Delivered content

- Exactly **8 editable slides**, in the requested order, preserving the supplied logo, team names, Track 01 identity, palette and copy.
- The source JSX and slide manifest remain canonical. The uploaded PPTX was confirmed to have eight slides but no MP4 part and no slide-5 video relationship.
- Slide 3's four process labels were reduced from 5.4vw to 4.8vw so “Analyze” fits its grid column without crowding its neighbors. No other clear text-overlap or clipping defect was found.
- Runtime evidence remains: 75kg, ASU Main Gate → Shafa Badran, dry vs wet. Dry A/B both eligible; wet A disabled, B eligible. Both show 0.54 JOD / 5.2min; no speed or price advantage claimed.
- Full script: **284 spoken words**, 210-second presentation plan, separate 30-second discussion buffer. Individual speaking windows require roughly 94–110 words/minute, leaving 14 seconds of slide 4 actions and 31 seconds for video startup + playback.
- 20 skeptical judge Q&As, 30-second explanation, team introduction, offline/live fallbacks, source/claim audit, supporting research and conservative official-scale mock review.
- No workbook was found; old numerical survey claims remain omitted.

## Checks performed

| Check | Result |
|---|---|
| Slide manifest validation | Passed: eight entries / eight slides |
| TypeScript check | Passed |
| Production build | Passed with a known bundle-size advisory |
| Original upload comparison | Confirmed 8 slides, no MP4, no slide-5 video relationship |
| Source slide rendering | Rendered all eight at 1920×1080 and reviewed the montage and individual problem area |
| Cover preview | Checked at 1600×900; logo and cover copy visible |
| Preview framing | Checked at 1440×900 and 402×874; 16:9 content stays proportional and uncropped |
| PDF export | Eight pages, each 1440×810 (16:9), with extractable text on every page |
| PDF visual review | All eight pages rendered and reviewed; slide 5 correctly uses the static poster |
| Editable PowerPoint | Eight editable slides; text runs per slide: 7, 13, 17, 13, 9, 25, 14, 21 |
| Speaker notes | Eight notes parts; regenerated from the eight manifest entries |
| Video format | Original is H.264/AAC, 960×944, 24fps, 29.080 seconds |
| Full MP4 decoding | Passed for the complete original clip |
| Preview video URL | Served under `/terrainfit-pitch/`; production build returned `video/mp4` and a valid 206 byte-range response |
| Browser playback controls | Slide 5 exposes native controls, does not autoplay, reports 29.08 seconds and original dimensions, and uses playback rate 1. A simulated click on the native play control started playback in headless Chromium |
| Embedded media identity | Final PPTX contains byte-identical original MP4 at `ppt/media/media1.mp4` |
| Slide 5 relationships | Internal media and video relationships point to the embedded MP4; no external video URL |
| Poster frame | Embedded local poster matches `public/campus-poster.jpg` byte for byte |
| Video geometry and speed | Embedded shape ratio matches 960:944; timing explicitly records 100000 (100%) speed and indefinite click-to-start |
| PPTX archive | ZIP integrity passed |
| Rehearsal PDF | Generated as 10 A4 pages; first page visually checked |
| App changes | No mobile source, rules, inventory or creator records modified; no booking or payment started |

## Media package versus device playback

**Verified:** the final PPTX includes the original local MP4, not a URL. Its bytes, internal slide-5 relationships, poster, shape geometry, click-to-start timing, 1× speed and full-file decoding were checked. In the browser preview, the native controls are visible and a play-control click started playback.

**Not verified:** interactive playback in desktop PowerPoint, event-laptop codec behavior, projector/audio output, or a complete live team rehearsal. This environment has no desktop PowerPoint. Package integrity and browser preview playback do not establish event-device compatibility.

The PDF intentionally cannot play video and visibly says it uses a static poster. Keep the original MP4 as the explicit local-file fallback; do not present the PDF as video playback.

## Display and retained limitations

- Slides are authored for a fixed 16:9 frame. The viewer preserves that ratio and adds letterboxing in other viewport shapes rather than stretching or cropping content.
- At narrow portrait sizes (for example 402×874), the full slide remains visible but scales down enough that presentation text is not comfortably readable. Portrait phone presentation is unsupported; use a wide 16:9 display.
- The full phone screenshot provides journey context; its tiny UI text is not relied on for projection. Enlarged genuine route-card crops carry the contrast.
- The app truncates its unavailable message visually. The slide caption provides the observed full wording.
- The UI does not expose per-gate reasons; the gate explanation is source-derived.
- No completed booking or trip was runtime-tested. Implemented wallet/booking/history/rewards are local simulations only.
- The dev-only preview banner emitted an asset/MIME warning under the proxy; slide content, exports and production build were unaffected.
- The official event time limit remains unverified. Filenames and team plans are not organizer rules.
- The mock review's **18/30** is a conservative rehearsal judgment, not an official grade or an advancement prediction.

## Event-laptop handoff

Open the final delivered PPTX, click slide 5 and time the full 29.08-second clip at 1×. Confirm audio, presenter notes, aspect ratio and advance behavior on the actual projector. Then rehearse the full 210 seconds including the 39-second app segment and separate 30-second discussion. Record that result separately; do not amend this report to imply it already happened.

Machine-readable media hashes, text counts, timing and word counts are in `generated-artifacts/terrainfit-pitch/package-verification.json` after running `finalize-pptx.py`.
