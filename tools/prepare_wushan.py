"""Generate the file:// assets from the verified, unmodified upstream release."""
from pathlib import Path
import ast, base64, hashlib, json, re

root = Path(__file__).resolve().parents[1]
out = root/'wushan'/'assets'
out.mkdir(parents=True, exist_ok=True)
source = root/'upstream/scut-campus-walk-v1.0.7/scut-campus-walk.html'
raw = source.read_bytes()
if hashlib.sha256(raw).hexdigest() != '842af0eece77dd39cc72a4433ba6cdf308d24998557b1053fc809d460cbb975d':
    raise SystemExit('Expected the unchanged upstream v1.0.7 offline release.')
page = raw.decode('utf-8')
scripts = [s.strip() for s in re.findall(r'<script>(.*?)</script>', page, re.S)]
def js(prefix): return next(s for s in scripts if prefix in s)
def write(name, text): (out/name).write_text(text, encoding='utf8', newline='\n')
# Keep scene.js byte-for-byte identical inside its script tag.
scene = js('async function renderer(canvas,raw,meta)')
write('scene.js',scene)
meta = json.loads(js('const areas=').split('=',1)[1].rstrip(';'))[0]
encoded = page.split('id="offline0">',1)[1].split('</script>',1)[0]
campus = base64.b64decode(encoded,validate=True)
assert len(campus)==meta['total'] and campus[:2]==b'\x1f\x8b'
write('campus.js','const areas=['+json.dumps(meta,separators=(',',':'))+'];\nlet wushanData="'+encoded+'";\n')
walk=js('function hillside(x,y)').replace('\r\n','\n')
spots=ast.literal_eval(walk.split('const tours=[',1)[1].split(',townPlaces',1)[0].replace('Math.PI',str(3.141592653589793)))
spots=[p for p in spots if len(p)==6]
assert len(spots)==20 and spots[0][0]=='gate'
def packed_pictures(text,key):
    return json.JSONDecoder().raw_decode(text.split(key,1)[1])[0]
def asset(name,data):
    assert data.startswith('data:image/webp;base64,')
    (out/(name+'.webp')).write_bytes(base64.b64decode(data.split(',',1)[1],validate=True))
thumbs=packed_pictures(walk,'const thumbnail=name=>(')
for p in spots: asset(p[0],thumbs[p[0]])
asset('map',packed_pictures(js('function createGuide()'),'const mapURL=key=>(')['wushan'])
# GPL-3.0-only. Keep upstream terrain expressions intact but pass coordinates explicitly.
height=walk[walk.index('function hillside('):walk.index(' if(active===2 &&')].strip()
height=height.replace('function floorZ(){\n if(active===0){','function floorZ(x,y){')
check=walk[walk.index(' if(a< -1020'):walk.index('function land(){')].strip()
write('terrain.js','// Adapted from Geezer565 / scut-campus-walk v1.0.7 docs/walk.js (GPL-3.0-only).\n'
      +'const landmarks='+json.dumps(spots,ensure_ascii=False,indent=None)+';\n'
      +height+'\nfunction free(x,y){\n'+check.replace('if(a<','if(x<').replace('||a>','||x>').replace('||b<','||y<').replace('||b>','||y>').replace('(a+','(x+').replace('(b+','(y+')+'\n')
print('Wushan. Source model bytes:',len(campus),'SHA256',hashlib.sha256(campus).hexdigest())
print('Ground landmarks:',len(spots),'renderer SHA256:',hashlib.sha256(scene.encode()).hexdigest())
