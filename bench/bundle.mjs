import {readFileSync as read, writeFileSync as write,readdirSync} from 'node:fs';
import {build} from 'esbuild';
await build({entryPoints:['src/app.mjs'],bundle:true,format:'esm',loader:{'.html':'base64'},minify:true,outfile:'dist/app.js'});
const licenses=['esptool-js','pako','spark-md5','fflate','atob-lite','tslib'].map(pkg=>{
  const dir='node_modules/'+pkg+'/';
  return pkg+'\n'+read(dir+readdirSync(dir).find(f=>f.startsWith('LICENSE')),'utf8');
}).join('\n\n');
const allLicenses=licenses+'\n\nqrcode-generator\n'+read('qr-license.txt','utf8');
write('dist/credits.txt',allLicenses);
const get=name=>read('dist/'+name,'utf8');
const data=Object.fromEntries(['uno','s3','r4','s3n16','amica'].map(b=>[b,JSON.parse(get(b+'.json'))]));
const js='window.bundledPacks='+JSON.stringify(data)+';\n'+get('app.js');
const html=get('index.html').replace('<link rel="stylesheet" href="style.css">',()=>'<style>'+get('style.css')+'</style>')
  .replace('<script type="module" src="app.js"></script>','')
  .replace(/<a download="hydrant-bench.html".*?<\/a>/,'<span>OFFLINE</span>')
  .replace('</body>',()=>'<script type="module">'+js.replaceAll('</script','<\\/script')+'</script><template>'+allLicenses.replaceAll('&','&amp;').replaceAll('<','&lt;')+'</template></body>');
write('dist/offline.html',html);
