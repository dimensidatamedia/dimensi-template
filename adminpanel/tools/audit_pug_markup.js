#!/usr/bin/env node
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const pug = require('pug');
const ROOT = path.resolve('adminpanel');
const PUG_ROOT = path.join(ROOT, 'assets', 'pug');
const files = [];
function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full);
    else if (entry.isFile() && full.endsWith('.pug')) files.push(full);
  }
}
walk(PUG_ROOT);
files.sort();
const syntaxErrors = [];
const findings = {
  pageMissingDoctype: [], pageMissingHtmlLang: [], duplicateIds: [],
  imagesMissingAlt: [], imagesEmptyAlt: [], anchorsPlaceholderHref: [],
  anchorsMissingHref: [], buttonsMissingType: [], iframesMissingTitle: [],
  targetBlankMissingRel: [], inlineEventHandlers: [],
};
function rel(file) { return path.relative(process.cwd(), file).split(path.sep).join('/'); }
function add(key, file, detail) { findings[key].push(Object.assign({ file: rel(file) }, detail)); }
for (const file of files) {
  const source = fs.readFileSync(file, 'utf8');
  try { pug.compileFile(file, { basedir: ROOT, compileDebug: false }); }
  catch (error) {
    syntaxErrors.push({ file: rel(file), line: error.line || null, message: String(error.message || error).split('\n')[0] });
  }
  const isPage = file.includes(path.sep + 'pages' + path.sep);
  if (isPage && !/^\s*doctype\s+html\b/im.test(source)) add('pageMissingDoctype', file, {});
  if (isPage && /\bhtml\s*(?:\(|$)/m.test(source) && !/\bhtml\s*\([^\n)]*\blang\s*=/m.test(source)) add('pageMissingHtmlLang', file, {});
  const ids = [];
  const markupSource = source.split(/\r?\n/).filter(line => !/^\s*(?:\||\/\/)/.test(line)).join('\n');
  for (const match of markupSource.matchAll(/^\s*(?:[A-Za-z][\w:-]*)?(?:\.[\w-]+)*#([A-Za-z][\w:-]*)/gm)) ids.push(match[1]);
  for (const match of markupSource.matchAll(/\bid\s*=\s*['"]([^'"]+)['"]/gi)) ids.push(match[1]);
  const idCounts = new Map();
  for (const id of ids) idCounts.set(id, (idCounts.get(id) || 0) + 1);
  const duplicates = [...idCounts.entries()].filter(([, count]) => count > 1).map(([id, count]) => ({ id, count }));
  if (duplicates.length) add('duplicateIds', file, { ids: duplicates.slice(0, 40) });
  const lines = source.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i], lineNo = i + 1;
    if (/^\s*img(?:[.#][\w-]+)*(?:\s*\(|\s|$)/i.test(line)) {
      let statement = line;
      for (let j = i + 1; j < Math.min(lines.length, i + 12) && !statement.includes(')'); j++) statement += ' ' + lines[j];
      if (!/\balt\s*=/.test(statement)) add('imagesMissingAlt', file, { line: lineNo, snippet: line.trim().slice(0, 140) });
      else if (/\balt\s*=\s*['"]\s*['"]/.test(statement)) add('imagesEmptyAlt', file, { line: lineNo, snippet: line.trim().slice(0, 140) });
    }
    if (/^\s*a(?:[.#][\w-]+)*(?:\s*\(|\s|$)/i.test(line)) {
      let statement = line;
      for (let j = i + 1; j < Math.min(lines.length, i + 12) && !statement.includes(')'); j++) statement += ' ' + lines[j];
      if (!/\bhref\s*=/.test(statement) && !/^\s*a\s*\(/.test(statement) && !/^\s*a\s*$/.test(statement)) add('anchorsMissingHref', file, { line: lineNo, snippet: line.trim().slice(0, 140) });
      if (/\bhref\s*=\s*['"]#['"]/.test(statement)) add('anchorsPlaceholderHref', file, { line: lineNo, snippet: line.trim().slice(0, 140) });
    }
    if (/^\s*button(?:[.#][\w-]+)*(?:\s*\(|\s|$)/i.test(line)) {
      let statement = line;
      for (let j = i + 1; j < Math.min(lines.length, i + 12) && !statement.includes(')'); j++) statement += ' ' + lines[j];
      if (!/\btype\s*=/.test(statement)) add('buttonsMissingType', file, { line: lineNo, snippet: line.trim().slice(0, 140) });
    }
    if (/\biframe\b/i.test(line)) {
      let statement = line;
      for (let j = i + 1; j < Math.min(lines.length, i + 12) && !statement.includes(')'); j++) statement += ' ' + lines[j];
      if (!/\btitle\s*=/.test(statement)) add('iframesMissingTitle', file, { line: lineNo, snippet: line.trim().slice(0, 140) });
    }
    if (/\btarget\s*=\s*['"]_blank['"]/i.test(line) && !/\brel\s*=\s*['"][^'"]*(?:noopener|noreferrer)/i.test(line)) add('targetBlankMissingRel', file, { line: lineNo, snippet: line.trim().slice(0, 140) });
    if (/\bon(?:click|change|submit|load|error)\s*=/i.test(line)) add('inlineEventHandlers', file, { line: lineNo, snippet: line.trim().slice(0, 140) });
  }
}
const reportLines = [
  '# Admin Panel PUG / Markup Audit', '',
  '- PUG files scanned: ' + files.length,
  '- PUG compile errors: ' + syntaxErrors.length,
  '- Scope: adminpanel/assets/pug/**/*.pug',
  '- Mode: read-only; no source files are modified.', '',
  '## PUG compilation', '',
  syntaxErrors.length ? 'Found ' + syntaxErrors.length + ' compilation error(s).' : 'All PUG files compiled successfully.'
];
for (const item of syntaxErrors) reportLines.push('- ' + item.file + (item.line ? ' (line ' + item.line + ')' : '') + ': ' + item.message);
reportLines.push('', '## Markup review findings', '', '| Check | Count |', '|---|---:|');
for (const [key, items] of Object.entries(findings)) reportLines.push('| ' + key + ' | ' + items.length + ' |');
for (const [key, items] of Object.entries(findings)) {
  reportLines.push('', '### ' + key, '');
  if (!items.length) { reportLines.push('- None.'); continue; }
  for (const item of items.slice(0, 100)) {
    const detail = Object.entries(item).filter(([k]) => k !== 'file').map(([k, v]) => k + ': ' + JSON.stringify(v)).join('; ');
    reportLines.push('- ' + item.file + (detail ? ' — ' + detail : ''));
  }
  if (items.length > 100) reportLines.push('- ... and ' + (items.length - 100) + ' more (not expanded in this report).');
}
reportLines.push('', '## Interpretation and limitations', '',
  '- PUG compilation checks syntax and resolves static include/extends paths; it does not render pages or execute template JavaScript.',
  '- Markup checks are conservative source heuristics. Each result is a review item, not automatically a functional defect.',
  '- Duplicate IDs can arise in mutually exclusive branches or repeated components; inspect the rendered DOM before changing them.',
  '- Empty alt text can be correct for decorative images; meaningful images should have useful alternative text.',
  '- PHP templates, runtime-generated markup, CSS accessibility, keyboard operation, color contrast, and browser behavior are outside this PUG-only pass.', '');
const report = reportLines.join('\n');
fs.writeFileSync('adminpanel-markup-audit-report.md', report, 'utf8');
console.log(report);
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, report + '\n', 'utf8');
if (syntaxErrors.length) process.exitCode = 1;
