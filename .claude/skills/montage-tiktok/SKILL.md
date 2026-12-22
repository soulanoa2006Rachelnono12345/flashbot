---
name: montage-tiktok
description: Monte une vidéo au format TikTok/Reels (9:16, 1080x1920) à partir de fichiers vidéo fournis par l'utilisateur — recadrage vertical, découpe, accroche FLASHBOT affichée au début, sous-titres, musique. À utiliser dès que l'utilisateur demande de monter, couper, recadrer ou sous-titrer une vidéo pour TikTok, Instagram ou Shorts.
---

# Montage TikTok

## Avant de commencer
1. Repérer les fichiers vidéo fournis (pièces jointes ou chemins). S'il n'y en a pas, les demander : je ne peux pas récupérer de vidéo sur TikTok/Instagram.
2. `ffprobe -v error -show_entries format=duration:stream=width,height -of default=nw=1 FICHIER` pour connaître durée et format.
3. Demander seulement ce qui manque : passages à garder (ex. « 0:05 à 0:20 »), texte d'accroche (ou en proposer 5 via l'onglet HOOK de FLASHBOT), musique éventuelle.

## Règles de style (par défaut)
- Format 1080x1920, 30 i/s, H.264 + AAC, durée idéale 20–60 s.
- Accroche en haut de l'écran pendant les 3 premières secondes, texte blanc gras sur bandeau noir semi-transparent.
- Sous-titres en bas, grands, blancs avec contour noir, 1 à 2 lignes courtes.
- Jamais de chiffre ou d'affirmation dans le texte qui ne vient pas de la source (règle FLASHBOT : ne rien inventer).

## Outil
`scripts/montage.sh ENTREE SORTIE [DEBUT] [FIN] [FICHIER_ACCROCHE.txt] [SOUS_TITRES.srt]`
- DEBUT/FIN au format `00:00:05` (mettre `-` pour ne pas couper).
- L'accroche est lue depuis un fichier texte (évite les problèmes d'apostrophes).
- Recadre au centre en 9:16 ; si la source est déjà verticale, elle est juste mise à l'échelle.

Pour plusieurs morceaux : monter chaque morceau avec le script, puis les assembler :
`printf "file '%s'\n" part1.mp4 part2.mp4 > liste.txt && ffmpeg -f concat -safe 0 -i liste.txt -c copy final.mp4`

Musique de fond (volume 15 %, voix gardée) :
`ffmpeg -i video.mp4 -i musique.mp3 -filter_complex "[1:a]volume=0.15[m];[0:a][m]amix=inputs=2:duration=first[a]" -map 0:v -map "[a]" -c:v copy -shortest final.mp4`

## Fin
Extraire une image à 1 s (`ffmpeg -ss 1 -i final.mp4 -frames:v 1 apercu.jpg`), la regarder pour vérifier cadrage et lisibilité, puis envoyer la vidéo à l'utilisateur.
