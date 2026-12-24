const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
execFileSync(process.execPath, [require.resolve('expo/bin/cli'), 'export', '--platform', 'web', '--output-dir', 'admin/dist'], {
  cwd: root, stdio: 'inherit',
  env: { ...process.env, EXPO_PUBLIC_FOLDER: 'admin/public', TENALI_BUILD: 'admin' },
});
const html = fs.readFileSync(path.join(__dirname, 'dist/index.html'), 'utf8');
const script = html.match(/src="\/(.*?\.js)"/)?.[1];
if (!script || !fs.readFileSync(path.join(__dirname, 'dist', script), 'utf8').includes('AdminDashboard')) {
  throw new Error('Expected an independent administration bundle.');
}
