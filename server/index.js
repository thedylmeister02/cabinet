import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createProviders, ProviderError } from './providers.js';

try { process.loadEnvFile(fileURLToPath(new URL('../.env',import.meta.url))); } catch (e) { if(e.code!=='ENOENT')throw e; }
export async function readJSON(req) {
  if(!(req.headers['content-type']||'').toLowerCase().startsWith('application/json'))throw new ProviderError('Use application/json.',415);
  if(Number(req.headers['content-length'])>1600000)throw new ProviderError('Photo upload is too large.',413);
  const chunks=[];let size=0;
  for await (const chunk of req){size+=chunk.length;if(size>1600000)throw new ProviderError('Photo upload is too large.',413);chunks.push(Buffer.from(chunk));}
  try{return JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{throw new ProviderError('Invalid JSON upload.',400);}
}
const ROOT=resolve(fileURLToPath(new URL('../public/',import.meta.url)));
const TYPES={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.webmanifest':'application/manifest+json'};
export function createApp({env=process.env,providers=createProviders({env})}={}) {
  const allowed=new Set((env.ALLOWED_ORIGINS||'https://localhost,http://localhost').split(',').map(x=>x.trim()));
  const requests=new Map();let totalWindow={start:Date.now(),count:0};
  const janitor=setInterval(()=>{const now=Date.now();for(const [key,value]of requests)if(now-value.start>60000)requests.delete(key);},60000);janitor.unref();
  const server=http.createServer(async(req,res)=>{
    res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','no-referrer');
    res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https://*.ebayimg.com; connect-src 'self' https:; media-src 'self' blob:; object-src 'none'; base-uri 'self'; frame-ancestors 'none'");
    res.setHeader('Permissions-Policy','camera=(self), microphone=(), geolocation=()');
    const json=(status,data)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(data));};
    try{
      const url=new URL(req.url,'http://localhost');
      if(url.pathname.startsWith('/api/')){
        const origin=req.headers.origin;
        const hostOrigin=`http://${req.headers.host}`;const secureHostOrigin=`https://${req.headers.host}`;
        if(origin&&!allowed.has(origin)&&origin!==hostOrigin&&origin!==secureHostOrigin)return json(403,{error:'Origin not allowed.'});
        if(origin){res.setHeader('Access-Control-Allow-Origin',origin);res.setHeader('Vary','Origin');res.setHeader('Access-Control-Allow-Headers','X-Cabinet-Key, Content-Type');res.setHeader('Access-Control-Allow-Methods','GET, POST, OPTIONS');}
        if(req.method==='OPTIONS'){res.writeHead(204);return res.end();}
        if(req.method!=='GET' && !(req.method==='POST'&&url.pathname==='/api/search-image'))return json(405,{error:'Method not allowed.'});
        if(env.API_ACCESS_KEY&&req.headers['x-cabinet-key']!==env.API_ACCESS_KEY)return json(401,{error:'Enter your private beta access key in Settings.'});
        const ip=req.socket.remoteAddress;const now=Date.now();let bucket=requests.get(ip);
        if(!bucket||now-bucket.start>60000){bucket={start:now,count:0};requests.set(ip,bucket);}
        if(now-totalWindow.start>60000)totalWindow={start:now,count:0};
        if(++bucket.count>30||++totalWindow.count>200){res.setHeader('Retry-After','60');return json(429,{error:'Too many searches. Please wait a minute.'});}
        if(url.pathname==='/api/search-image'){
          if(req.method!=='POST')return json(405,{error:'Use POST for photo searches.'});
          return json(200,await providers.searchImage(await readJSON(req)));
        }
        if(url.pathname==='/api/status')return json(200,providers.status());
        if(url.pathname==='/api/search')return json(200,await providers.search(url.searchParams));
        if(url.pathname==='/api/sold-search')return json(200,await providers.soldSearch(url.searchParams));
        return json(404,{error:'API endpoint not found.'});
      }
      if(!['GET','HEAD'].includes(req.method))return json(405,{error:'Method not allowed.'});
      const path=resolve(ROOT,'.'+decodeURIComponent(url.pathname==='/'?'/index.html':url.pathname));
      if(!path.startsWith(ROOT+sep)||!TYPES[extname(path)])return json(404,{error:'Not found.'});
      const bytes=await readFile(path);res.writeHead(200,{'Content-Type':TYPES[extname(path)],'Cache-Control':'no-cache'});res.end(req.method==='HEAD'?undefined:bytes);
    }catch(error){json(error.status||(error.code==='ENOENT'?404:500),{error:error.status?error.message:error.code==='ENOENT'?'Not found.':'The request could not be completed.'});}
  });
  server.on('close',()=>clearInterval(janitor));server.requestTimeout=20000;server.headersTimeout=15000;return server;
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const host=process.env.HOST||'127.0.0.1';const port=Number(process.env.PORT)||4173;
  createApp().listen(port,host,()=>console.log(`Cabinet is running at http://${host}:${port}`));
}

