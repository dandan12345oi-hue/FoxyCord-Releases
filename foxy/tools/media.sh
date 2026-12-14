#!/usr/bin/env bash
set -euo pipefail
# Local files only. Never overwrites input or output.
if (( $# != 3 )); then echo 'Uso: media.sh {normalize|equalize|voice|noise|compress|resize|gif|sticker|transcription} entrada saída'; exit 2; fi
mode=$1; input=$2; output=$3
[[ -f "$input" && ! -e "$output" ]] || { echo 'Entrada inexistente ou saída já existe'; exit 2; }
command -v ffmpeg >/dev/null || { echo 'Instale ffmpeg'; exit 1; }
case "$mode" in
normalize) opts=(-vn -af loudnorm=I=-16:TP=-1.5:LRA=11);;
equalize) opts=(-vn -af 'equalizer=f=100:t=q:w=1:g=4,equalizer=f=3000:t=q:w=1:g=2');;
voice) opts=(-vn -af 'aresample=48000,asetrate=57600,atempo=0.833333,aresample=48000');;
noise) opts=(-vn -af afftdn);;
compress) opts=(-vf 'scale=min(1280\,iw):-2' -c:v libx264 -crf 28 -c:a aac -b:a 96k);;
resize) opts=(-vf 'scale=min(1080\,iw):-1' -frames:v 1);;
gif) opts=(-t 10 -vf 'fps=12,scale=480:-1:flags=lanczos' -an);;
sticker) opts=(-t 5 -vf 'scale=512:512:force_original_aspect_ratio=decrease,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=0x00000000' -an -c:v libwebp -loop 0 -quality 75);;
transcription) opts=(-t 25 -vn -ac 1 -ar 16000 -b:a 32k -f mp3);;
*) echo 'Modo inválido'; exit 2;;
esac
ffmpeg -nostdin -hide_banner -loglevel error -n -i "$input" "${opts[@]}" "$output"
