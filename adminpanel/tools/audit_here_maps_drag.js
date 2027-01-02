#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const source = fs.readFileSync('adminpanel/assets/js/map-js/custom.js', 'utf8');
const checks = [
  ['no legacy mapsjs marker namespace', !/mapsjs\\.map\\.Marker/.test(source)],
  ['draggable marker is enabled', /marker\\.draggable\\s*=\\s*true/.test(source)],
  ['dragstart checks HERE marker type', /dragstart[\\s\\S]*?target\\s+instanceof\\s+H\\.map\\.Marker/.test(source)],
  ['dragend checks HERE marker type', /dragend[\\s\\S]*?target\\s+instanceof\\s+H\\.map\\.Marker/.test(source)],
  ['drag checks HERE marker type', /map\\.addEventListener\\('drag'[\\s\\S]*?target\\s+instanceof\\s+H\\.map\\.Marker/.test(source)],
  ['drag updates marker from pointer coordinates', /target\\.setPosition\\(map\\.screenToGeo\\(pointer\\.viewportX,\\s*pointer\\.viewportY\\)\\)/.test(source)]
];

let failed = false;
for (const [name, passed] of checks) {
  console.log((passed ? 'PASS' : 'FAIL') + ' - ' + name);
  if (!passed) failed = true;
}

const report = [
  '# HERE Maps Draggable Marker Regression Check',
  '',
  ...checks.map(([name, passed]) => '- ' + (passed ? 'PASS' : 'FAIL') + ' — ' + name),
  '',
  'Scope: static source regression checks for the draggable marker example in map-js/custom.js.',
  'This does not replace a live browser test against the HERE Maps SDK, valid credentials, and map interaction.'
].join('\\n') + '\\n';
fs.writeFileSync('adminpanel-here-maps-drag-audit-report.md', report, 'utf8');
if (process.env.GITHUB_STEP_SUMMARY) {
  fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, report + '\\n', 'utf8');
}
if (failed) process.exit(1);
