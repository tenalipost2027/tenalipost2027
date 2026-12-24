// The local Metro preview has no place in the student deployment.
const fs = require('node:fs');
const path = require('node:path');
const preview = path.resolve(__dirname, '../dist/admin.html');
if (fs.existsSync(preview) && fs.readFileSync(preview, 'utf8').includes('/admin-entry.bundle?')) {
  fs.unlinkSync(preview);
}
