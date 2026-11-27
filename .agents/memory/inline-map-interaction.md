---
name: Inline rider map interaction
description: Why rider scrolling overrides older layout constraints and how resizing affects input.
---

The rider main page may scroll; interaction-driven map growth is inline, not an automatically opened fullscreen modal.

**Why:** The user explicitly superseded the earlier fixed, non-scrolling rider-page requirement while preserving secondary screens and the accepted slope legend.

**How to apply:** Do not restore the old fixed-height ride-card slot when integrating earlier layout work. Explicit fullscreen controls may remain.

Controls below a growing map must activate before triggering expansion; surface markers may trigger expansion at touch-down only when resize projection keeps them fixed.

**Why:** Expanding on pointer-down moved the compact parking toolbar away before pointer-up and silently lost its intended action. React Native Web also filters pointer/click capture props even though ordinary pointer and keyboard handlers are forwarded.

**How to apply:** Preserve the down/up target, and use real DOM capture listeners where capture is needed on web. Include button-release behavior, not just final expanded height, in regression checks.
