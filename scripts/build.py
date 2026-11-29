"""Build a dependency-free Worker module and a reproducible downloadable source tree."""
import base64
import io
import json
import zipfile
from pathlib import Path

root = Path(__file__).resolve().parents[1]
def read(name):
    return (root / name).read_text()

def files():
    for folder in ('src', 'server', 'model', 'scripts', 'tests', 'drizzle', 'host', '.github/workflows'):
        for path in sorted((root / folder).rglob('*')):
            if path.is_file() and '__pycache__' not in path.parts and path.name not in ('.DS_Store',) and path.suffix != '.pyc':
                yield path
    for name in ('LICENSE','README.md','RESEARCH.md','DEVPOST.md','package.json','.openai/hosting.json'):
        yield root / name

source = io.BytesIO()
with zipfile.ZipFile(source, 'w', compression=zipfile.ZIP_DEFLATED) as z:
    for path in files():
        meta = zipfile.ZipInfo(str(path.relative_to(root)), date_time=(2026,11,28,0,0,0))
        meta.compress_type = zipfile.ZIP_DEFLATED
        z.writestr(meta,path.read_bytes())

assets = {}
for path in sorted((root / 'src').glob('*')):
    ext = path.suffix
    route = {'index.html':'/','guide.html':'/guide'}.get(path.name,'/'+path.name)
    assets[route] = [{'.html':'text/html; charset=utf-8','.mjs':'application/javascript; charset=utf-8','.css':'text/css; charset=utf-8'}[ext],path.read_text()]
assets['/source.zip'] = ['application/zip',base64.b64encode(source.getvalue()).decode()]
modules = []
for path in ('src/engine.mjs','src/analyze.mjs','server/inspect.mjs','server/service.mjs'):
    modules.append('\n'.join(line for line in read(path).splitlines() if not line.startswith('import ')).replace('export function ', 'function ').replace('export async function ', 'async function '))
dist=root/'dist'
(dist/'server').mkdir(parents=True,exist_ok=True)
(dist/'.openai').mkdir(exist_ok=True)
(dist/'.openai/hosting.json').write_text(read('.openai/hosting.json'))
(dist/'server/index.js').write_text('const assets='+json.dumps(assets)+';\n'+'\n'.join(modules)+'\n'+read('server/router.mjs'))
(dist/'source.zip').write_bytes(source.getvalue())
print('Packaged',len(assets),'routes and',len(source.getvalue()),'bytes of source.')

if '--vercel' in __import__('sys').argv:
    import shutil
    public = root / 'public'
    shutil.copytree(root / 'src', public, dirs_exist_ok=True)
    shutil.copyfile(dist / 'source.zip', public / 'source.zip')
