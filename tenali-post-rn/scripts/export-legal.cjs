const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const legal = require('../src/core/legalContent.json');
const escape = text => text.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
for (const [key, filename] of [['privacy','privacy.html'],['deletion','delete-account.html']]) {
  const page = legal[key];
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escape(page.title)} · TENALI POST</title><style>body{margin:0;background:#faf7ee;color:#17243a;font:16px/1.7 system-ui,sans-serif}main{max-width:760px;margin:auto;padding:32px 20px 60px}h1,h2{color:#9e1b20}h2{font-size:20px;margin-top:28px}a{color:#9e1b20;display:inline-block;padding:10px 0}nav{display:flex;gap:20px;flex-wrap:wrap}</style></head><body><main><header><strong>TENALI POST</strong><h1>${escape(page.title)}</h1></header>${page.sections.map(([heading,body]) => `<section><h2>${escape(heading)}</h2><p>${escape(body)}</p></section>`).join('')}<a href="mailto:tenalipost2027@gmail.com?subject=TENALI%20POST%20${key === 'deletion' ? 'account%20deletion' : 'privacy%20request'}">Email TENALI POST support</a><nav><a href="/">Open TENALI POST</a><a href="/privacy.html">Privacy Policy</a><a href="/delete-account.html">Account deletion</a></nav></main></body></html>`;
  for (const dir of ['public','admin/public']) fs.writeFileSync(path.join(root,dir,filename),html);
}
console.log('Generated public privacy and account-deletion pages.');
