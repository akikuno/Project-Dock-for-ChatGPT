# Project-Dock-1.7.1-Firefox-unsigned | Mozilla review
1. Use Windows x64 with CPython 3.12.16 (tested). Install Python 3.12 from python.org with the Python launcher and standard library including zlib. No pip packages, Node, network access during build or browser login are required.
2. Extract the source ZIP to an empty writable directory. Open PowerShell in the directory containing build.py.
3. Run `py -3.12 build.py` (or `python build.py` with Python 3.12 on PATH).
4. Output: dist/Project-Dock-1.7.1-Firefox-unsigned.zip
5. Run `Get-FileHash dist/Project-Dock-1.7.1-Firefox-unsigned.zip -Algorithm SHA256`. Expected unsigned SHA256: 49ac468b5b0657828980437c4854bd11c192e1752ad9cabf075cf1f7d8ac80e7. Compare extracted files if compression differs. Mozilla signatures are not included.

The Firefox-only build starts from editable Firefox sources with UI hooks in place. It runs the idempotent Drive preparation steps, copies the shared Drive scripts, normalizes manifest line endings and packages the files. The public OAuth client ID is included. No credentials are needed.
