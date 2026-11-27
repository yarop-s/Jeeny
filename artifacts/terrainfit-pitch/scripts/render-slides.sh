#!/usr/bin/env bash
# Render slides to PNG at 1920x1080 and rebuild montage. Requires the deck workflow running.
# Usage: bash artifacts/terrainfit-pitch/scripts/render-slides.sh [slide numbers...]   (default: 1-8)
set -euo pipefail
cd "$(dirname "$0")/../../.."
O=generated-artifacts/terrainfit-pitch/rendered; mkdir -p "$O"
S=${*:-1 2 3 4 5 6 7 8}
for i in $S; do
  timeout 60 chromium --headless --no-sandbox --hide-scrollbars --window-size=1920,1080 \
    --virtual-time-budget=6000 --screenshot="$O/slide$i.png" "http://localhost:80/terrainfit-pitch/slide$i" >/dev/null 2>&1
done
python3 - "$O" <<'P'
import sys; from PIL import Image
O=sys.argv[1]; M=Image.new('RGB',(1300,1500),'#FFF0F7')
for k in range(8): M.paste(Image.open(f'{O}/slide{k+1}.png').resize((640,360)),(10+(k%2)*650,10+(k//2)*372))
M.save(f'{O}/montage.png')
P
echo "rendered: $S -> $O"
