// Expo SDK 54 uses tar 7's writable-stream API. Keep tar 8's hardened
// extraction and adapt the npm-template reader to its async input API.
const fs = require('node:fs');
const path = require('node:path');
const cli = require.resolve('@expo/cli/package.json', { paths: [path.dirname(require.resolve('expo/package.json'))] });
const target = path.join(path.dirname(cli), 'build/src/utils/npm.js');
const source = fs.readFileSync(target, 'utf8').replace(/\r\n/g, '\n');
const old = `    const transformStream = new (_stream()).PassThrough();
    transformStream.on('data', (chunk)=>{
        hash.update(chunk);
    });
    await pipeline(stream, transformStream, (0, _tar().extract)({
        cwd,
        filter,
        onentry: (0, _createFileTransform.createEntryResolver)(name),
        strip: strip ?? 1
    }, fileList));`;
const patched = `    async function* templateInput() {
        for await (const chunk of stream) {
            hash.update(chunk);
            yield chunk;
        }
    }
    await (0, _tar().extract)({
        input: templateInput(),
        cwd,
        filter,
        onEntry: (0, _createFileTransform.createEntryResolver)(name),
        strip: strip ?? 1
    }, fileList);`;
if (source.includes(old)) fs.writeFileSync(target, source.replace(old, patched));
else if (!source.includes(patched)) throw new Error('Review Expo/tar compatibility after upgrading Expo CLI.');
