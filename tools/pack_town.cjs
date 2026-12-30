// Extract only the licensed scene used for the closing shot. No network access.
'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const root=path.join(__dirname,'..');
const page=fs.readFileSync(path.join(root,'upstream/scut-campus-walk-v1.0.7/scut-campus-walk.html'),'utf8');
const assets=path.join(root,'wushan/assets');
const data=page.split('id="offline1">')[1].split('</script>')[0].trim();
const raw=Buffer.from(data,'base64');
if(crypto.createHash('sha256').update(raw).digest('hex')!=='693f175d5713e733930caa42a1311feb4b3deb0adfff5f9138be92ee2dc294bd'){
  throw Error('Unexpected upstream town scene');
}
function get(name){
  return JSON.parse(page.split('const '+name+'=')[1].split(';')[0]);
}
const meta=get('areas')[1], opening=get('townPlaces')[0].slice(2);
const cover=page.split('const thumbnail=name=>(')[1].match(/"town0":\s*"data:image\/webp;base64,([^"]+)"/)[1];
fs.writeFileSync(path.join(assets,'town-cover.webp'),Buffer.from(cover,'base64'));
fs.writeFileSync(path.join(assets,'town.js'),
  'const areas=[null,'+JSON.stringify(meta)+'],opening='+JSON.stringify(opening)+';\nlet townData="'+data+'";\n');
console.log('Town camera',opening,'bytes',raw.length);
