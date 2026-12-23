# usage: push.sh tag file...   (writes into the running Studio's content folder, else the newest version that has Studio)
V=$(powershell -NoProfile -Command '$p=(Get-Process RobloxStudioBeta -EA 0|select -First 1).Path; if($p){Split-Path $p}else{Get-ChildItem "$env:LOCALAPPDATA\Roblox\Versions\*\RobloxStudioBeta.exe"|sort LastWriteTime -Desc|select -First 1|%{$_.DirectoryName}}' | tr -d '\r' | tr '\\' '/')
C="$V/content/_swordtmp"; mkdir -p "$C"; t=$1; shift
for f in "$@"; do py -I "$(dirname "$0")/vfxstudy.py" wrap src/$f.lua "$C/$f$t.rbxm" $f; done; echo "$C"; ls "$C"
