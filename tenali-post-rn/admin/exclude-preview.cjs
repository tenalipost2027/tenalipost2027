// The local Metro preview has no place in the student deployment.
const fs = require('node:fs');
const path = require('node:path');
const preview = path.resolve(__dirname, '../dist/admin.html');
if (fs.existsSync(preview) && fs.readFileSync(preview, 'utf8').includes('/admin-entry.bundle?')) {
  fs.unlinkSync(preview);
}
for (const filename of ['__migration-review.txt','__migration-review.html','__function-review.txt']) {
  const review = path.resolve(__dirname, '../dist', filename);
  if (fs.existsSync(review)) fs.unlinkSync(review);
}
