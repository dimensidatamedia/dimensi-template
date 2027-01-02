#!/usr/bin/env node
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const root = 'adminpanel';
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const pages = [
  'assets/pug/pages/theme/datatable-basic-init.pug',
  'assets/pug/pages/theme/datatable-data-source.pug',
  'assets/pug/pages/theme/datatable-API.pug',
  'assets/pug/pages/theme/datatable-ext-autofill.pug'
];
const pageSources = pages.map(file => ({file, source: read(file)}));
const jsFile = 'assets/js/datatable/datatables/datatable.custom.js';
const js = read(jsFile);
const jsonFile = 'assets/json/server-side.json';
const json = JSON.parse(read(jsonFile));
const phpFiles = ['assets/ajax/server-processing.php', 'assets/ajax/post.php'];
const phpColumns = phpFiles.map(file => {
  const source = read(file);
  const block = (source.match(/\$columns\s*=\s*array\s*\(([\s\S]*?)\n\);/) || [,''])[1];
  const dbFields = [...block.matchAll(/'db'\s*=>\s*'([^']+)'/g)].map(m => m[1]);
  const dtFields = [...block.matchAll(/'dt'\s*=>\s*('?)([^,'\s)]+)\1/g)].map(m => m[2]);
  return {file, dbFields, dtFields, requires: (source.match(/require\s*\(\s*'([^']+)'/) || [,''])[1]};
});
const tableBlock = (source, id) => {
  const start = source.indexOf('table#' + id);
  if (start < 0) return null;
  const next = source.indexOf('table#', start + 7);
  return source.slice(start, next < 0 ? source.length : next);
};
const countCells = (block, section) => {
  if (!block) return 0;
  const match = block.match(new RegExp(section + '[\\s\\S]*?(?=\\n\\s{0,24}(?:tfoot|tbody|//|\\.col|table#)|$)'));
  return match ? [...match[0].matchAll(/^\s*th(?:\([^\n]*\))?\b/gm)].length : 0;
};
const dataSourcePage = pageSources.find(p => p.file.endsWith('datatable-data-source.pug'));
const block = tableBlock(dataSourcePage.source, 'data-source-4');
const headerCount = countCells(block, 'thead');
const footerCount = countCells(block, 'tfoot');
const rows = Array.isArray(json.data) ? json.data : [];
const rowLengths = [...new Set(rows.map(row => Array.isArray(row) ? row.length : -1))];
const jsInit = (js.match(/\$\(['"]#data-source-4['"]\)\.DataTable\s*\(([\s\S]*?)\);/) || [,''])[1];
const hidesLastColumn = /targets\s*:\s*-1[\s\S]*?visible\s*:\s*false/.test(jsInit);
const serverSideEnabled = /serverSide\s*:\s*true/.test(jsInit);
const pageIds = new Set(pageSources.flatMap(p => [...p.source.matchAll(/(?:^|\s)[\w.-]*#([A-Za-z][\w:-]*)/gm)].map(m => m[1])));
const serverSelectors = ['server-side-datatable', 'datatable-http', 'datatable-post'];
const selectorChecks = serverSelectors.map(id => ({id, present: pageIds.has(id)}));
const out = [];
out.push('# DataTables Column and Response Contract Audit', '');
out.push('## Scope', '');
out.push('- Four DataTables PUG example pages, the shared DataTables initializer, two PHP example endpoints, and the static server-side JSON fixture.');
out.push('- Static source inspection only; no browser request or database connection was made.', '');
out.push('## Client-side AJAX table: #data-source-4', '');
out.push('- PUG header columns: ' + headerCount);
out.push('- PUG footer columns: ' + footerCount);
out.push('- JSON data rows: ' + rows.length);
out.push('- JSON row widths: ' + (rowLengths.join(', ') || 'none'));
out.push('- DataTables serverSide mode: ' + (serverSideEnabled ? 'enabled' : 'disabled (client-side processing)'));
out.push('- JavaScript hides its last configured column: ' + (hidesLastColumn ? 'yes' : 'no'));
if (headerCount !== footerCount) out.push('- FINDING: header/footer column counts differ.');
if (rowLengths.length !== 1 || rowLengths[0] !== headerCount) out.push('- FINDING: JSON row width does not match the PUG table column count; DataTables can report an unknown/missing column for each row.');
if (serverSideEnabled && json.recordsTotal > rows.length) out.push('- FINDING: the static fixture advertises more total records than it returns in its data array. A fixed JSON file cannot implement requested start/length paging or filtering.');
if (serverSideEnabled && typeof json.draw === 'number') out.push('- LIMITATION: the fixture returns a fixed draw value (' + json.draw + '); a real server-side endpoint must echo the current request draw value.');
if (!serverSideEnabled) out.push('- NOTE: this is a static client-side example; DataTables loads the complete fixture and performs paging/filtering in the browser. Server-side paging requires a dynamic endpoint.');
out.push('', '## PHP endpoint column contracts', '');
for (const item of phpColumns) {
  out.push('- ' + item.file + ': ' + item.dbFields.length + ' database fields (' + item.dbFields.join(', ') + '); dt identifiers (' + item.dtFields.join(', ') + '); helper ' + (item.requires || 'not detected') + '.');
}
const expected = phpColumns.map(x => x.dbFields.length);
if (new Set(expected).size > 1) out.push('- FINDING: PHP endpoint column counts differ.');
if (serverSideEnabled && headerCount && expected.some(n => n !== headerCount)) out.push('- FINDING: PHP endpoint field count does not match #data-source-4 PUG column count.');
if (!serverSideEnabled) out.push('- NOTE: PHP endpoint contracts are separate server-side examples and are not compared with this client-side fixture.');
out.push('', '## Other server-side selectors', '');
for (const item of selectorChecks) out.push('- #' + item.id + ': ' + (item.present ? 'found in the four audited PUG pages' : 'not found in the four audited PUG pages; candidate stale or loaded for another page, not a confirmed runtime defect'));
out.push('', '## Interpretation and limits', '');
out.push('- Hiding a column with columnDefs.visible=false does not remove that column from the DataTables data contract.');
out.push('- The PHP examples use six database fields. They remain separate server-side examples and are not invoked by #data-source-4 in client-side mode.');
if (phpColumns.some(item => item.requires && !fs.existsSync(path.resolve(path.dirname(path.join(root, item.file)), item.requires)))) out.push('- LIMITATION: at least one PHP example requires an SSP helper that is not present at the referenced path.');
if (phpColumns.some(item => /\$user\s*=\s*[\'\"]\s*[\'\"]|\$pass\s*=\s*[\'\"]\s*[\'\"]|\$db\s*=\s*[\'\"]\s*[\'\"]/.test(read(item.file)))) out.push('- LIMITATION: at least one PHP example has blank database connection configuration.');
out.push('- This report audits source contracts; it does not test browser rendering or a live database connection.');
const report = out.join('\n') + '\n';
fs.writeFileSync('adminpanel-datatable-contract-audit-report.md', report, 'utf8');
console.log(report);
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, report + '\n', 'utf8');
