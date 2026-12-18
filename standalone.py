"""Make a single offline HTML file from the static assets."""
from pathlib import Path
import base64, hashlib
root = Path(__file__).parent / 'dist'
def read(name):
    return (root/name).read_text()
html = read('index.html').replace('<link rel="stylesheet" href="style.css">', '<style>'+read('style.css')+'</style>')
html = html.replace('src="book.svg"', 'src="data:image/svg+xml;base64,'+base64.b64encode((root/'book.svg').read_bytes()).decode()+'"')
hashes = []
for name in ['fflate.js','engine.js','app.js']:
    html = html.replace(f'<script defer src="{name}"></script>', '')
    js = read(name)
    if name == 'fflate.js':
        js = '/*'+read('fflate-LICENSE.txt')+'*/\n'+js
    hashes.append("'sha256-"+base64.b64encode(hashlib.sha256(js.encode()).digest()).decode()+"'")
    html = html.replace('</body>', '<script>'+js+'</script></body>')
html = html.replace("script-src 'self'", 'script-src '+' '.join(hashes))
Path('Foldlet.html').write_text(html)
