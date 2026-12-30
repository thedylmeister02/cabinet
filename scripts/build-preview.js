import { readFile,writeFile,mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
const root=resolve('public');const output=resolve(process.argv[2]||'preview/Cabinet-preview.html');
const read=name=>readFile(resolve(root,name),'utf8');
const logo='data:image/svg+xml;base64,'+Buffer.from(await read('icon.svg')).toString('base64');
const standaloneNative=`const isNative=()=>false;
async function registerBackHandler(){}
async function scanNative(){throw new Error('Use the Android build for native scanning.');}
async function shareFile(filename,data,mime){const url=URL.createObjectURL(new Blob([data],{type:mime}));const link=document.createElement('a');link.href=url;link.download=filename;link.click();setTimeout(()=>URL.revokeObjectURL(url),10000);}`;
let app=(await read('app.js')).replace(/^import .*;\r?\n/gm,'').replaceAll('./icon.svg',logo);
// Open with illustrative data; the user can exit preview to use local storage if supported.
app=app.replace("demo: false, api:","demo: true, api:");
app=app.replace("}catch(err){$('#app').innerHTML=", "}catch(err){if(window.CABINET_STANDALONE){state.demo=true;render();toast('Storage is unavailable here. Sample preview only.');return;}$('#app').innerHTML=");
const matching=(await read('photo-match.js')).replace(/^import .*;\r?\n/gm,'');
const script=[await read('core.js'),await read('storage.js'),matching,standaloneNative,app].join('\n').replace(/^export /gm,'');
let html=await read('index.html');
html=html.replace('<link rel="stylesheet" href="./photo-styles.css">',`<style>${await read('photo-styles.css')}</style>`);
html=html.replace(/<link rel="icon"[^>]+><link rel="manifest"[^>]+><link rel="stylesheet"[^>]+>/,`<link rel="icon" href="${logo}"><style>${await read('styles.css')}</style>`);
html=html.replace('<script type="module" src="./app.js"></script>',`<script type="module">window.CABINET_STANDALONE=true;\n${script.replaceAll('</script','<\\/script')}</script>`);
await mkdir(resolve(output,'..'),{recursive:true});await writeFile(output,html);console.log(output);
