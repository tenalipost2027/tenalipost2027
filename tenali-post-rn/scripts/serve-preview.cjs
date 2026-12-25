const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const bases = ['dist','admin/dist'].map(dir => path.join(root,dir));
const types = { '.html':'text/html; charset=utf-8','.js':'application/javascript; charset=utf-8','.json':'application/json','.css':'text/css','.png':'image/png','.jpg':'image/jpeg','.svg':'image/svg+xml','.ttf':'font/ttf','.ico':'image/x-icon','.webp':'image/webp' };
http.createServer((req,res) => {
  let name;
  try { name = decodeURIComponent(new URL(req.url,'http://localhost').pathname); } catch { res.writeHead(400).end(); return; }
  if (name.includes('\\') || name.includes('\0')) { res.writeHead(400).end(); return; }
  const candidates = name === '/admin.html' ? [path.join(bases[1],'index.html')] : bases.map(base => path.resolve(base,'.' + (name === '/' ? '/index.html' : name)));
  const file = candidates.find(file => bases.some(base => file.startsWith(base + path.sep)) && fs.existsSync(file) && fs.statSync(file).isFile());
  if (!file) { res.writeHead(404,{'Content-Type':'text/plain'}).end('Page not found'); return; }
  res.writeHead(200,{'Content-Type':types[path.extname(file)] || 'application/octet-stream','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
  fs.createReadStream(file).pipe(res);
}).listen(8082,'127.0.0.1',() => console.log('TENALI POST preview: http://localhost:8082/ · admin: /admin.html'));
