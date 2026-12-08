#!/usr/bin/env bash
# Monta o vídeo final: [APP=pasta/relatorios-ima] ./montar.sh <saida.mp4>
set -euo pipefail
SAIDA="$1"
AQUI="$(cd "$(dirname "$0")" && pwd)"
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT

node "$AQUI/render.js" "$TMP/quadros" 30 41.2
python3 "$AQUI/musica.py" "$TMP/musica.wav" 41.2
python3 - "$TMP/mascara.png" <<'PY'
import sys
from PIL import Image, ImageDraw
im = Image.new('L', (730, 1213), 0)
ImageDraw.Draw(im).rounded_rectangle((0, 0, 729, 1212), radius=42, fill=255)
im.save(sys.argv[1])
PY

# Tela do celular: gravada de novo a partir do app (precisa da pasta do relatorios-ima)
APP="${APP:-$AQUI/../../relatorios-ima}"
node "$AQUI/gravar_tela.js" "$APP" "$TMP/tela"
ffmpeg -loglevel error -y -framerate 30 -pattern_type glob -i "$TMP/tela/*.png" -loop 1 -i "$TMP/mascara.png" -filter_complex "
 [0:v]scale=730:1213:flags=lanczos,setsar=1,format=rgba[t];
 [1:v]format=gray,trim=0:17.35[m];
 [t][m]alphamerge,fade=t=in:st=0:d=0.4:alpha=1,fade=t=out:st=16.95:d=0.4:alpha=1[s]
" -map "[s]" -c:v qtrle -t 17.35 "$TMP/tela.mov"

ffmpeg -loglevel error -y -framerate 30 -pattern_type glob -i "$TMP/quadros/*.jpg" \
  -itsoffset 11.9 -i "$TMP/tela.mov" -i "$TMP/musica.wav" -filter_complex "
 [0:v][1:v]overlay=x=175:y='540+160*pow(1-min(max((t-11.9)/0.6\,0)\,1)\,3)':eval=frame:eof_action=pass,format=yuv420p[v]
" -map "[v]" -map 2:a -c:v libx264 -preset slow -crf 20 -profile:v high -r 30 \
  -c:a aac -b:a 160k -movflags +faststart -shortest "$SAIDA"
echo "Pronto: $SAIDA"
