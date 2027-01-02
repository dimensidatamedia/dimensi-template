#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const js = fs.readFileSync('adminpanel/assets/js/map-js/custom.js', 'utf8');
const pug = fs.readFileSync('adminpanel/assets/pug/pages/theme/map-js.pug', 'utf8');
const sdk = fs.readFileSync('adminpanel/assets/js/map-js/mapsjs-service.js', 'utf8');

const checks = [];
for (let i = 1; i <= 16; i++) {
  const id = 'map' + i;
  checks.push([id + ' exists in PUG page', pug.includes('#' + id + '.map-js-height')]);
  checks.push([id + ' has a JavaScript map instance', js.includes("document.getElementById('" + id + "')")]);
}
checks.push(['exactly 16 HERE map instances are initialized', (js.match(/new H\.Map\(/g) || []).length === 16]);
checks.push(['map7 adds the local SDK traffic overlay', /document\.getElementById\('map7'\)[\s\S]*?map\.addLayer\(defaultLayers\.normal\.traffic\)/.test(js)]);
checks.push(['map7 no longer reuses imperial measurement example', !/\/\/ map7[\s\S]*?useImperialMeasurements\(map,\s*defaultLayers\)/.test(js)]);
checks.push(['map4 terrain layer variable is locally scoped', /function switchMapType\(map, platform\)\s*\{[\s\S]*?var terrainMap\s*=/.test(js)]);
checks.push(['map4 requests JPEG terrain tiles', /function switchMapType\(map, platform\)\s*\{[\s\S]*?createTileLayer\([\s\S]*?'terrain\.day',[\s\S]*?'jpg'/.test(js)]);
checks.push(['local HERE SDK default terrain layer uses JPEG tiles', /terrain:\{[\s\S]*?map:h\.b\("maptile","terrain\.day",a,"jpg"/.test(sdk)]);
checks.push(['map11 canvas helper declares its scratch variables', /function drawGroundTrack\([^)]*\)\s*\{\s*var y,\s*pX,\s*pY;/.test(js)]);
checks.push(['map13 drag handlers use HERE Marker class', /function addDraggableMarker[\s\S]*?dragstart[\s\S]*?target instanceof H\.map\.Marker[\s\S]*?dragend[\s\S]*?target instanceof H\.map\.Marker[\s\S]*?addEventListener\('drag'[\s\S]*?target instanceof H\.map\.Marker/.test(js)]);
checks.push(['map13 drag position still uses pointer coordinates', /target\.setPosition\(map\.screenToGeo\(pointer\.viewportX,\s*pointer\.viewportY\)\)/.test(js)]);
checks.push(['map16 heading describes a circle', /h5 Circle on the Map[\s\S]*?#map16\.map-js-height/.test(pug)]);

let failed = false;
for (const [name, passed] of checks) {
  console.log((passed ? 'PASS' : 'FAIL') + ' - ' + name);
  if (!passed) failed = true;
}
const report = [
  '# HERE Maps 16-example source audit',
  '',
  ...checks.map(([name, passed]) => '- ' + (passed ? 'PASS' : 'FAIL') + ' — ' + name),
  '',
  'Scope: static checks of all 16 PUG map containers and JavaScript map instances, plus terrain tile format, traffic, scope, draggable-marker, and map16-label regressions.',
  'This is not a live HERE Maps browser/API test; external service access and demo credentials are not validated.'
].join('\n') + '\n';
fs.writeFileSync('adminpanel-here-maps-full-audit-report.md', report, 'utf8');
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, report + '\n', 'utf8');
if (failed) process.exit(1);
