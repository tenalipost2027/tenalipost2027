// Metro 0.83 passes filesystem paths to image-size 1.x. The patched image-size
// 2.x parser accepts bytes. Keep Metro's file/asset behavior with the safe API.
const fs = require('node:fs');
const path = require('node:path');
const target = path.join(path.dirname(require.resolve('metro/package.json')), 'src/Assets.js');
const source = fs.readFileSync(target, 'utf8').replace(/\r\n/g, '\n');
const old = `  const isImageInput = assetInfo.files[0].includes(".zip/")
    ? _fs.default.readFileSync(assetInfo.files[0])
    : assetInfo.files[0];`;
const patched = '  const isImageInput = _fs.default.readFileSync(assetInfo.files[0]);';
if (source.includes(old)) fs.writeFileSync(target, source.replace(old, patched));
else if (!source.includes(patched)) throw new Error('Review the Metro/image-size compatibility patch after upgrading Metro.');
