# -*- mode: python ; coding: utf-8 -*-
# Build with:  python -m PyInstaller --noconfirm --clean DumpsPlayer.spec   (or run build.ps1)
import re

EXCLUDES = ['tkinter', 'cv2', 'onnxruntime', 'pandas', 'numpy', 'pymupdf4llm', 'pymupdf.layout',
            'pymupdf_layout', 'pymupdf.pymupdf4llm', 'cryptography', 'yaml', 'PIL', 'matplotlib', 'scipy']
# pymupdf ships AI layout models and dev headers we never use
DROP = re.compile(r'pymupdf[\\/](layout|mupdf-devel)[\\/]', re.I)

a = Analysis(
    ['app/main.py'],
    pathex=['app'],
    datas=[('app/ui/index.html', 'ui'), ('app/ui/style.css', 'ui'), ('app/ui/app.js', 'ui'), ('app/ui/features.js', 'ui'), ('app/ui/vendors.js', 'ui'), ('app/ui/logo.svg', 'ui')],
    hiddenimports=['pdf_parser', 'interactive_data', 'auto_interactive', 'version', 'cloud_url'],
    excludes=EXCLUDES,
    noarchive=False,
)
a.datas = [d for d in a.datas if not DROP.search(d[0])]
a.binaries = [b for b in a.binaries if not DROP.search(b[0])]

pyz = PYZ(a.pure)
exe = EXE(
    pyz, a.scripts, a.binaries, a.datas, [],
    name='DumpsPlayer',
    icon='assets/icon.ico',
    console=False,
    upx=False,
    runtime_tmpdir=None,
)
