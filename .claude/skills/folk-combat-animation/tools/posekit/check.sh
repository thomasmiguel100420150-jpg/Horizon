# builds a set and prints every check. bash check.sh [set.py] [weapon-head distance] [weapon module]   (run in a copy of this folder: it writes json and png files)
S=${1:-greataxe.py}; L=${2:-4}; M=${3:-axe}
OUT=h4.json py $S game gameR front > build.txt 2>&1 || { tail -5 build.txt; exit 1; }
py meas.py h4.json $L | grep "hit .* cancel" | cut -c1-190
py curve.py h4.json $L & py silk.py h4.json | grep acc & py larm.py h4.json | cut -c1-200 & py axlint.py h4.json $M & py join.py h4.json & wait
