#!/usr/bin/env bash
# Render every page of a .docx to PNG using LibreOffice only (no extra deps).
#
# LibreOffice's PNG export always writes page 1, so we export a one-page PDF
# per page (writer_pdf_Export honours PageRange) and convert each of those.
#
# Usage: bash render_docx_pages.sh <file.docx> <outdir> [dpi_width]

set -e
SOFFICE="/c/Program Files/LibreOffice/program/soffice.exe"
DOCX="$1"
OUTDIR="$2"
W="${3:-1240}"
H="${4:-1754}"

if [ -z "$SOFFICE" ] || [ ! -f "$SOFFICE" ]; then
  echo "LibreOffice not found at $SOFFICE" >&2
  exit 1
fi

rm -rf "$OUTDIR"
mkdir -p "$OUTDIR/_pdf"

# 1) full PDF, to learn the page count
"$SOFFICE" --headless --norestore --convert-to pdf --outdir "$OUTDIR/_pdf" "$DOCX" >/dev/null 2>&1
FULL=$(ls "$OUTDIR/_pdf"/*.pdf | head -1)

PAGES=$(python - "$FULL" <<'PY'
import re, sys
d = open(sys.argv[1], 'rb').read()
print(len(re.findall(rb'/Type\s*/Page[^s]', d)))
PY
)
echo "pages: $PAGES"

# 2) one single-page PDF per page
i=1
while [ "$i" -le "$PAGES" ]; do
  OUT="$OUTDIR/_pdf/single$i"
  mkdir -p "$OUT"
  "$SOFFICE" --headless --norestore \
    --convert-to "pdf:writer_pdf_Export:{\"PageRange\":{\"type\":\"string\",\"value\":\"$i\"}}" \
    --outdir "$OUT" "$DOCX" >/dev/null 2>&1
  i=$((i+1))
done

# 3) each single-page PDF -> PNG
i=1
while [ "$i" -le "$PAGES" ]; do
  SRC=$(ls "$OUTDIR/_pdf/single$i"/*.pdf | head -1)
  "$SOFFICE" --headless --norestore \
    --convert-to "png:draw_png_Export:{\"PixelWidth\":{\"type\":\"long\",\"value\":$W},\"PixelHeight\":{\"type\":\"long\",\"value\":$H}}" \
    --outdir "$OUTDIR/_png" "$SRC" >/dev/null 2>&1
  BASE=$(basename "$SRC" .pdf)
  if [ -f "$OUTDIR/_png/$BASE.png" ]; then
    mv "$OUTDIR/_png/$BASE.png" "$OUTDIR/page$(printf '%02d' "$i").png"
  fi
  i=$((i+1))
done

rm -rf "$OUTDIR/_pdf" "$OUTDIR/_png"
ls -la "$OUTDIR"/*.png | awk '{print $5, $9}'
