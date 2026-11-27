---
name: Bounded rider layout
description: Superseding non-scrolling rider composition and stable map interaction contract.
---

The Instant and Route rider main composition must remain bounded and non-scrolling. The map takes remaining height, with more space in Instant; gestures never expand it or move the booking controls.

**Why:** The screen-polish brief explicitly superseded the previously accepted scrolling and interaction-expansion behavior. Destination and full booking action must be visible together at the smallest requested phone size.

**How to apply:** Preserve safe areas and readable content without screen scaling, clipping, or nested vertical scrolling. Use existing sheets/modals for complex confirmations. Explicit fullscreen and scrollable secondary screens remain available.

Map gestures and controls must keep their down/up targets stable.

**Why:** Earlier pointer-down expansion moved a parking control before pointer-up and silently lost the intended action.

**How to apply:** Keep single-finger pan and pinch inside the map without triggering layout growth. Regress actual completed button actions, not merely pointer-down effects.
