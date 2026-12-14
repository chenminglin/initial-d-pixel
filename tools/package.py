"""Pack dist-minitool/ into an uploadable minitool zip.

Compresses the *contents* of dist-minitool so index.html sits at the zip root
(never a wrapping folder). Only whitelisted static types are written.
"""

import os
import sys
import zipfile

SRC = sys.argv[1] if len(sys.argv) > 1 else 'dist-minitool'
OUT = sys.argv[2] if len(sys.argv) > 2 else os.path.join('dist', 'akina-downhill-minitool.zip')
ALLOWED = {'.html', '.css', '.js', '.png', '.jpg', '.jpeg', '.gif', '.webp', '.svg', '.woff', '.woff2', '.json'}
BANNED = {'node_modules', '.git', '.DS_Store'}

if not os.path.isfile(os.path.join(SRC, 'index.html')):
    sys.exit('missing %s/index.html' % SRC)

files = []
for root, dirs, names in os.walk(SRC):
    dirs[:] = [d for d in dirs if d not in BANNED]
    for name in names:
        if name in BANNED or name.endswith('.map'):
            continue
        ext = os.path.splitext(name)[1].lower()
        if ext not in ALLOWED:
            sys.exit('unsupported file type: %s%s' % (name, ext))
        full = os.path.join(root, name)
        files.append((full, os.path.relpath(full, SRC).replace(os.sep, '/')))

files.sort(key=lambda item: item[1])
os.makedirs(os.path.dirname(OUT), exist_ok=True)
with zipfile.ZipFile(OUT, 'w', zipfile.ZIP_DEFLATED, compresslevel=9) as z:
    for full, arc in files:
        z.write(full, arc)

size = os.path.getsize(OUT)
print('%s  %d file(s)  %.1f KiB' % (OUT, len(files), size / 1024))
for _, arc in files:
    print('  ' + arc)
if size > 10 * 1024 * 1024:
    sys.exit('zip exceeds 10 MiB upload limit')
