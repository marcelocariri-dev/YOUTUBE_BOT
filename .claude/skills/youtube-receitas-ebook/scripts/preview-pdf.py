"""Converte paginas de um PDF em PNG para conferencia visual.
Uso: python preview-pdf.py <arquivo.pdf> <pastaSaida> [paginas, ex.: 1,3,5-8 (1-based; padrao: todas)] [--zoom 1.3]
Requer: pip install pymupdf
"""
import sys, os
import pymupdf

args = [a for a in sys.argv[1:]]
zoom = 1.3
if '--zoom' in args:
    i = args.index('--zoom'); zoom = float(args[i + 1]); del args[i:i + 2]
pdf_path, out_dir = args[0], args[1]
doc = pymupdf.open(pdf_path)
sel = range(1, len(doc) + 1)
if len(args) > 2:
    sel = []
    for part in args[2].split(','):
        a, _, b = part.partition('-')
        sel += range(int(a), int(b or a) + 1)
os.makedirs(out_dir, exist_ok=True)
base = os.path.splitext(os.path.basename(pdf_path))[0]
for n in sel:
    out = os.path.join(out_dir, f'{base}-p{n:02d}.png')
    doc[n - 1].get_pixmap(matrix=pymupdf.Matrix(zoom, zoom)).save(out)
    print(out)
print(f'{len(doc)} paginas no PDF')
