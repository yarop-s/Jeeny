---
name: Terrain modeling authorization
description: Why unsupported destinations must remain unknown and what calibration means for route transitions.
---

Only the supplied ASU A/B demo climb profiles authorize modeled terrain. A connected cached street or an endpoint's old aggregate height is not evidence of its slopes. It is intentional that some previously selectable journeys can no longer assign a scooter.

**Why:** The rider task explicitly requires missing or unreliable elevation to fail terrain-dependent safety checks closed, without adding an elevation provider or inventing terrain to retain availability.

**How to apply:** Extend modeled coverage only with explicit product authorization or reliable elevation data. Preserve booking charges/history when current eligibility changes; do not invent elevations to keep an old booking startable.

Distance-calibrated transition points must use the same horizontal-distance convention as grade calculations. Preserve tiny negative grades as downhill rather than rounding them to flat.

**Why:** Tiny interpolation differences at an exact 8% boundary can change the displayed band. Broad rounding can hide real signs or threshold distinctions.

**How to apply:** Keep numerical-noise handling narrowly scoped, and test exact boundaries independently from modeled-route calibration.

Proximity in the campus demo must be checked along supported connected streets,
not inferred from visual closeness on the map.

**Why:** Nearby street nodes around Sports Centre can require a long network
detour; straight-line seed placement initially left reserves outside the promised
walking range despite appearing beside the station.

**How to apply:** Check both supported connectivity and network walking distance
when changing demo zones, seed locations or pickup coverage. Never create a
shortcut across an unconnected edge to make a reserve count as nearby.
