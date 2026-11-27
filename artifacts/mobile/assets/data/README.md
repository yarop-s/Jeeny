# Bundled ASU street data

`asu-map.json` is the original reference demo's public street geometry:
https://terrainfit-fleetos-amman.happyotter25.chatgpt.site/asu-map.json

Downloaded for the rider app's geographic map and offline street fallback.
It is cached reference data, not live terrain, vehicle GPS, or a routing
certification. The five stations are demo station locations, not official
Jeeny inventory. OpenStreetMap attribution remains visible on the map.

## Terrain provenance

The cached roads contain geometry only, **no measured elevation**. No elevation
provider is called. The ASU → Shafa A/B paths use explicitly modeled, relative
elevation profiles: A starts with 400 m at 8% (32 m ascent); B starts with 600 m
at 5% (30 m ascent); the rest is flat. Transition points are inserted along
the existing roads, not new roads or benchmark-length replacements.

Reverse journeys reverse those samples, including the signed descent. Subpaths,
walking splits, and free-ride return paths reuse only covered modeled edges.
Other streets have unavailable terrain and cannot pass terrain-dependent safety
checks. Demo heights on A and B have independent relative datums, not surveyed
absolute altitudes. Connected recovery pieces preserve their signed changes
while rebasing that datum; travelled prefixes remain visible in their original
colors and future grade gates check the untravelled portion.
