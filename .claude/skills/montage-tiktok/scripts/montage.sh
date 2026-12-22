#!/usr/bin/env bash
# Usage: montage.sh ENTREE SORTIE [DEBUT|-] [FIN|-] [ACCROCHE.txt|-] [SOUS_TITRES.srt|-]
set -euo pipefail
in="$1"; out="$2"; start="${3:--}"; end="${4:--}"; hook="${5:--}"; subs="${6:--}"
font=/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf
trim=()
[ "$start" != "-" ] && trim+=(-ss "$start")
[ "$end" != "-" ] && trim+=(-to "$end")
vf="scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,setsar=1,fps=30"
if [ "$hook" != "-" ]; then
  vf+=",drawtext=fontfile=$font:textfile='$hook':fontsize=64:fontcolor=white:box=1:boxcolor=black@0.6:boxborderw=24:line_spacing=12:x=(w-text_w)/2:y=h*0.12:enable='lt(t,3)'"
fi
if [ "$subs" != "-" ]; then
  vf+=",subtitles='$subs':force_style='FontName=DejaVu Sans,FontSize=14,Bold=1,PrimaryColour=&H00FFFFFF,OutlineColour=&H00000000,Outline=3,Alignment=2,MarginV=90'"
fi
ffmpeg -y -loglevel error "${trim[@]}" -i "$in" -vf "$vf" \
  -c:v libx264 -preset veryfast -crf 21 -pix_fmt yuv420p -c:a aac -b:a 160k -movflags +faststart "$out"
echo "OK → $out ($(ffprobe -v error -show_entries format=duration -of csv=p=0 "$out") s)"
