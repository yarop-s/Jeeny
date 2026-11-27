# Final verification — 27 November 2026

## Delivered content

- Exactly **8 slides**, in requested order, with unchanged supplied logo, exact team names, Track 01 and scorecard identity.
- Scorecard mapping and claim ledger were written before visual design.
- Current runtime evidence: 75kg, ASU Main Gate → Shafa Badran, dry vs wet. Dry A/B both eligible; wet A disabled, B eligible. Both show 0.54 JOD / 5.2min; no speed or price advantage claimed.
- Full script: **284 spoken words**, 210-second presentation plan, separate 30-second discussion buffer. Individual speaking windows require roughly 94–110 words/minute, leaving 14 seconds of slide 4 actions and 31 seconds for video startup + playback.
- 20 skeptical judge Q&As, 30-second explanation, team introduction, offline/live fallbacks, source/claim audit, supporting research and conservative official-scale mock review.
- No workbook found; old numerical survey claims omitted.

## Checks actually performed

| Check | Result |
|---|---|
| Slide manifest validation | Passed: eight entries / eight slides |
| TypeScript check | Passed; an unused scaffold chart needed an explicit numeric reduction type |
| Production build | Passed with known bundle-size advisory; shell invocation supplied the same PORT/BASE_PATH as the managed preview |
| Workflow | Restarted after completed slide changes; serving the deck |
| Source slide rendering | All eight at 1920×1080; each visually reviewed for branding, readability, bounds and consistency |
| Cover preview | Checked at 1600×900; original logo and required cover text visible |
| PDF export | Eight pages, every page 1440×810 (16:9), extractable text on every page |
| PDF visual review | All eight rendered and reviewed; matches source slides, including static video poster |
| Editable PowerPoint | Native editable text on all eight slides: 7, 13, 17, 13, 9, 25, 14, 21 text runs respectively |
| Speaker notes | Eight notes parts, exact script and cues from slide manifest |
| Full MP4 decoding | ffmpeg decoded the complete original without reported errors |
| Original media identity | Uploaded MP4 and archive MP4 SHA-256 identical; supplied PNG and archive logo SHA-256 identical |
| PPTX archive integrity | ZIP CRC test passed |
| Native media packaging | Slide 5 has native movie shape, internal video/media relationships, poster and byte-identical original embedded MP4 |
| Video geometry | Shape ratio 1.016949 vs original 960/944 = 1.016949; no stretch or crop |
| Video duration/speed | Original 29.080 seconds, 24fps, H.264/AAC; no altered-speed timing node |
| Rehearsal PDF | Generated as 10 A4 pages; first page visually checked |
| App changes | No mobile source, rules, inventory or creator records modified; no booking/payment started |

## Media package versus playback — separate findings

**Verified:** the final PPTX includes the original local MP4, not a URL. Its bytes, slide-5 relationships, poster, geometry and full-file decoding were checked. The browser source has controls, no autoplay and no playback-rate change.

**Not verified:** actual interactive playback in desktop PowerPoint, event-laptop codec behavior, projector/audio output, or a complete live team rehearsal. This environment has no desktop PowerPoint. Package integrity is not a claim that those tests passed. The source slide was rendered as a poster; no browser video-play interaction was performed.

The PDF intentionally cannot play video and visibly says it uses a static poster. Keep the original MP4 as the explicit local-file fallback; do not pretend a separately opened file is embedded playback.

## Visual and product limitations retained

- The full phone screenshot provides journey context; its tiny UI text is not relied on for projection. Enlarged genuine route-card crops carry the contrast.
- The app truncates its unavailable message visually. The slide caption provides the observed full wording.
- The UI does not expose per-gate reasons; the gate explanation is source-derived.
- No completed booking or trip was runtime-tested. Implemented wallet/booking/history/rewards are local simulations only.
- A dev-only preview banner emitted an asset/MIME warning under the proxy; deck content, exports and production build were unaffected. No product error was hidden.
- The official event time limit remains unverified. Filenames and team plans are not organizer rules.
- The mock review's **18/30** is a conservative rehearsal judgment, not an official grade or an advancement prediction.

## Event-laptop handoff

Open the final delivered PPTX, click slide 5 and time the full 29.08-second clip at 1×. Confirm audio, presenter notes, aspect ratio and advance behavior on the actual projector. Then rehearse the full 210 seconds including the 39-second app segment and separate 30-second discussion. Record that result separately; do not amend this report to imply it already happened.

Machine-readable media hashes, text counts, timing and word counts are in `package-verification.json` in the complete delivery bundle.
