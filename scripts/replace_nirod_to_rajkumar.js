'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');

function applyReplacements(text) {
  let out = text;
  out = out.replace(/nirodbehera220@gmail\.com/gi, 'rajkumar@ektapay.com');
  out = out.replace(/NIRODA\s+BEHERA/g, 'RAJKUMAR');
  out = out.replace(/NIROD\s+BEHERA/g, 'RAJKUMAR');
  out = out.replace(/Nirod\s+Behera/gi, 'Rajkumar');
  out = out.replace(/Nirod/g, 'Rajkumar');
  out = out.replace(/nirod/g, 'rajkumar');
  return out;
}

const targets = [];
for (const f of fs.readdirSync(path.join(ROOT, 'public'))) {
  if (f.endsWith('.html')) targets.push(path.join(ROOT, 'public', f));
}
targets.push(path.join(ROOT, 'server', 'server.js'));
targets.push(path.join(ROOT, 'server', 'db.json'));
targets.push(path.join(ROOT, 'scripts', 'reset_db_single_id.js'));
targets.push(path.join(ROOT, 'test_suite.js'));

for (const filePath of targets) {
  const before = fs.readFileSync(filePath, 'utf8');
  let after = applyReplacements(before);

  // Clean up lastName: "Behera" on the master user in db.json / reset script
  if (filePath.endsWith('db.json') || filePath.endsWith('reset_db_single_id.js')) {
    after = after.replace(/"lastName":\s*"Behera"/g, '"lastName": ""');
    after = after.replace(/lastName:\s*'Behera'/g, "lastName: ''");
  }

  if (after !== before) {
    fs.writeFileSync(filePath, after, 'utf8');
    console.log('✓ Updated:', path.relative(ROOT, filePath));
  }
}

// Keep app.html and index.html byte-identical
const appHtml = fs.readFileSync(path.join(ROOT, 'public', 'app.html'), 'utf8');
fs.writeFileSync(path.join(ROOT, 'public', 'index.html'), appHtml, 'utf8');

// Validate inline JS in app.html & admin.html
for (const htmlFile of ['app.html', 'admin.html']) {
  const content = fs.readFileSync(path.join(ROOT, 'public', htmlFile), 'utf8');
  for (const m of content.matchAll(/<script(?:\s+[^>]*)?>([\s\S]*?)<\/script>/gi)) {
    if (!m[0].includes('src=')) new vm.Script(m[1]);
  }
  console.log('✓ JS syntax valid:', htmlFile);
}

// Verify zero remaining occurrences of "nirod" in all target files
let remaining = 0;
for (const filePath of targets) {
  const c = fs.readFileSync(filePath, 'utf8');
  const m = c.match(/nirod/gi);
  if (m) {
    console.error('REMAINING in', path.relative(ROOT, filePath), ':', m.length);
    remaining += m.length;
  }
}
console.log('Remaining "nirod" matches in app/web/server/db/tests:', remaining);
if (remaining > 0) process.exit(1);
