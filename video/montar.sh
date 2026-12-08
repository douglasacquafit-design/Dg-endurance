#!/usr/bin/env bash
# Monta o vídeo final: ./montar.sh <video_original.mp4> <saida.mp4>
# Reaproveita só a tela do celular do vídeo original; fundo, textos e música são novos.
set -euo pipefail
ORIG="$1"; SAIDA="$2"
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

# Trechos da tela do celular no original -> passos 1 a 4 do vídeo novo
TELA="crop=812:1348:134:486,scale=730:1213,setsar=1"
ffmpeg -loglevel error -y -i "$ORIG" -loop 1 -i "$TMP/mascara.png" -filter_complex "
 [0:v]trim=12.6:16.6,setpts=PTS-STARTPTS,$TELA[a];
 [0:v]trim=16.85:21.7,setpts=PTS-STARTPTS,$TELA[b];
 [0:v]trim=21.85:25.5,setpts=PTS-STARTPTS,$TELA[c];
 [0:v]trim=25.65:30.5,setpts=PTS-STARTPTS,$TELA[d];
 [a][b][c][d]concat=n=4,fps=30,format=rgba[t];
 [1:v]format=gray,trim=0:17.35[m];
 [t][m]alphamerge,fade=t=in:st=0:d=0.4:alpha=1,fade=t=out:st=16.95:d=0.4:alpha=1[s]
" -map "[s]" -c:v qtrle -t 17.35 "$TMP/tela.mov"

ffmpeg -loglevel error -y -framerate 30 -pattern_type glob -i "$TMP/quadros/*.jpg" \
  -itsoffset 11.9 -i "$TMP/tela.mov" -i "$TMP/musica.wav" -filter_complex "
 [0:v][1:v]overlay=x=175:y='540+160*pow(1-min(max((t-11.9)/0.6\,0)\,1)\,3)':eval=frame:eof_action=pass,format=yuv420p[v]
" -map "[v]" -map 2:a -c:v libx264 -preset slow -crf 20 -profile:v high -r 30 \
  -c:a aac -b:a 160k -movflags +faststart -shortest "$SAIDA"
echo "Pronto: $SAIDA"
