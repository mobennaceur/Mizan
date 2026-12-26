#!/bin/bash
# Paints the woods, builds the oud and photographs it: the icon, and the pictures behind the headings.
# Needs Python with bpy (Blender as a module), numpy, opencv, shapely and cairocffi. About twenty minutes on two cores.
#   tools/oud3d/make.sh [python with bpy]
set -e
S=$(cd "$(dirname "$0")" && pwd); B=${1:-python3}; mkdir -p "$S/.work"; cd "$S/.work"
python3 "$S/rose.py"; python3 "$S/face.py"; python3 "$S/ribs.py"; python3 "$S/girih.py"
export BG=night EV=0.3 LOOK='AgX - High Contrast' BGC='#0A303A' HALO=120
FIT=.045 $B "$S/shot.py" "$PWD/icon.png" 1536 128 27 20 -47 1 0 0
FIT=.135 $B "$S/shot.py" "$PWD/mask.png" 1024 110 27 20 -47 1 0 0
FIT=.30 $B "$S/shot.py" "$PWD/splash.png" 1600 64 27 20 -47 1 0 0
unset BG LOOK BGC HALO; export EV=.2
$B "$S/hero.py" tile tile.png 440 440 96
SHIFT=.1168 SPIN=-80 PX=-.12 PY=-1.0 LENS=67 FSTOP=.6 $B "$S/hero.py" home home.png 1284 1110 72
SPIN=-84 PX=-2.2 PY=-.95 LENS=62 FSTOP=.6 $B "$S/hero.py" home home-wide.png 2000 620 64
SHIFT=.1207 PX=0 PY=0 LENS=66 $B "$S/hero.py" gate gate.png 1284 1060 64
PX=0 PY=.1 LENS=84 $B "$S/hero.py" gate gate-wide.png 1100 1400 56
python3 "$S/install.py"
