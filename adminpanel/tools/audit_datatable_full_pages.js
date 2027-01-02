#!/usr/bin/env node
'use strict';
const fs=require('node:fs');
const path=require('node:path');
const root='adminpanel';
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
const pageFiles=[
  'assets/pug/pages/theme/datatable-basic-init.pug',
  'assets/pug/pages/theme/datatable-data-source.pug',
  'assets/pug/pages/theme/datatable-API.pug',
  'assets/pug/pages/theme/datatable-ext-autofill.pug'
];
const scriptFiles=[
  'assets/js/datatable/datatables/datatable.custom.js',
  'assets/js/datatable/datatable-extension/custom.js'
];
const pages=pageFiles.map(file=>({file,source:read(file)}));
const scripts=scriptFiles.map(file=>({file,source:read(file)}));
const idsOf=source=>new Set([...source.matchAll(/(?:^|\s)[\w.-]*#([A-Za-z][\w:-]*)/gm)].map(m=>m[1]));
const initOf=source=>[...source.matchAll(/\$\(['"]#([^'"]+)['"]\)\.(?:DataTable|dataTable)\s*\(/g)].filter(m=>{const tail=source.slice(m.index+m[0].length);if(!/^\s*\)/.test(tail))return true;const after=tail.replace(/^\s*\)/,'');return !/^\s*\.(?:search|column|row|rows|cell|order|page|draw|ajax|buttons|clear|destroy|state|columns|data|settings|on|off|select|deselect|keys|responsive|fixedHeader|scroller)\b/.test(after);}).map(m=>m[1]);
const pageIds=pages.map(p=>({file:p.file,ids:idsOf(p.source)}));
const allPageIds=new Set(pageIds.flatMap(p=>[...p.ids]));
const allInits=scripts.flatMap(s=>initOf(s.source).map(id=>({id,script:s.file})));
const unique=[...new Set(allInits.map(x=>x.id))];
const orphan=unique.filter(id=>!allPageIds.has(id));
const perPage=pageIds.map(p=>{
 const matched=allInits.filter(x=>p.ids.has(x.id));
 return {file:p.file,matched:[...new Set(matched.map(x=>x.id))]};
});
const initCounts=new Map();
for(const item of allInits)initCounts.set(item.id,(initCounts.get(item.id)||0)+1);
const repeated=[...initCounts].filter(([,count])=>count>1).map(([id,count])=>({id,count,usedOnPages:pageIds.filter(p=>p.ids.has(id)).map(p=>p.file)}));
const ajax=[];
for(const s of scripts){
 for(const m of s.source.matchAll(/["']?(?:ajax|url)["']?\s*:\s*["']([^"']+\.(?:txt|php|json))["']/g)){
  const url=m[1];
  const resolved=path.normalize(url.replace(/^(\.\.\/)+/,'')).replace(/^\/+/, '');
  ajax.push({script:s.file,url,resolved,exists:fs.existsSync(path.join(root,resolved))});
 }
}
const jsonFixtures=['assets/ajax/arrays.txt','assets/ajax/object.txt','assets/ajax/object_nested.txt','assets/ajax/orthogonal.txt','assets/json/server-side.json','assets/json/datatable-extension/data.txt'];
const jsonChecks=jsonFixtures.map(file=>{try{const value=JSON.parse(read(file));const rows=Array.isArray(value.data)?value.data:Array.isArray(value.aaData)?value.aaData:null;return {file,valid:true,rows:rows?rows.length:null,keys:Object.keys(value)};}catch(error){return {file,valid:false,error:error.message};}});
const endpointFiles=['assets/ajax/server-processing.php','assets/ajax/post.php'];
const endpointChecks=endpointFiles.map(file=>{
 const source=read(file);
 const required=(source.match(/require\s*\(\s*['"]([^'"]+)['"]\s*\)/)||[])[1];
 const sql=source.match(/'user'\s*=>\s*'([^']*)'[\s\S]*?'pass'\s*=>\s*'([^']*)'[\s\S]*?'db'\s*=>\s*'([^']*)'[\s\S]*?'host'\s*=>\s*'([^']*)'/);
 return {file,required,requiredExists:!!required&&fs.existsSync(path.join(root,'assets/ajax',required)),sqlFieldsEmpty:!!sql&&sql.slice(1).every(v=>v==='')};
});
const out=[];
out.push('# DataTables Full-Page Integration Audit','');
out.push('## Scope','');
out.push('- PUG pages inspected: '+pages.length);
out.push('- Shared DataTables scripts inspected: '+scripts.length);
out.push('- Initializer calls: '+allInits.length+'; unique selector IDs: '+unique.length);
out.push('- Unique selectors found in at least one audited page: '+(unique.length-orphan.length));
out.push('- Orphan selectors across all four audited pages: '+orphan.length);
out.push('- Repeated initializer IDs across the two shared scripts: '+repeated.length);
out.push('');
out.push('## Per-page coverage','');
for(const p of perPage)out.push('- '+p.file+': '+p.matched.length+' matching initializer IDs ('+(p.matched.join(', ')||'none')+')');
out.push('');
out.push('## Initializer selectors absent from all four pages','');
out.push(orphan.map(id=>'- #'+id).join('\n')||'- None');
out.push('');
out.push('## Repeated initializer IDs','');
out.push(repeated.map(x=>'- #'+x.id+': '+x.count+' initializer calls; '+(x.usedOnPages.length?'PRESENT in audited page(s): '+x.usedOnPages.join(', '):'ABSENT from all four audited pages; dormant/stale candidate, not a confirmed active-page reinitialization')).join('\n')||'- None');
out.push('');
const activeRepeated=repeated.filter(x=>x.usedOnPages.length>0);
const dormantRepeated=repeated.filter(x=>x.usedOnPages.length===0);
out.push('## Duplicate-initialization interpretation','');
out.push('- Repeated selectors present in an audited page: '+activeRepeated.length);
out.push('- Repeated selectors absent from all audited pages: '+dormantRepeated.length);
out.push('- A repeated initializer is only an active-page defect candidate when the selector exists on a page that loads the corresponding script; absent selectors are ignored by jQuery and are not evidence of a runtime failure.');
out.push('');
out.push('## AJAX URL checks','');
for(const item of ajax)out.push('- '+item.script+' -> '+item.url+': '+(item.exists?'file exists ('+item.resolved+')':'MISSING ('+item.resolved+')'));
out.push('');
out.push('## JSON fixture validation','');
for(const item of jsonChecks)out.push('- '+item.file+': '+(item.valid?'valid JSON; '+(item.rows===null?'no top-level data/aaData row array':item.rows+' data rows'):'INVALID JSON ('+item.error+')'));
out.push('');
out.push('## PHP server-side endpoint readiness','');
for(const item of endpointChecks){
 out.push('- '+item.file+': requires '+(item.required||'not detected')+'; required file '+(item.requiredExists?'exists':'MISSING')+'; SQL connection fields '+(item.sqlFieldsEmpty?'are all blank':'are not all blank')+'.');
}
out.push('');
out.push('## Findings and limits','');
out.push('- The core and extension scripts are shared page bundles: selector IDs absent from a given page are not automatically failures. Selectors absent from all four audited pages are candidates for stale/demo code, not proof of a runtime error.');
out.push('- Initializer counting excludes chained DataTables API accessors such as `.search()` and `.column()` so those calls are not misreported as duplicate initialization.');
out.push('- Repeated calls are counted by selector across scripts; API access calls such as DataTable().search() are not counted as initializer calls.');
out.push('- The PHP server-side examples are not production-ready if the helper file is absent or SQL credentials are blank. No database request was executed.');
out.push('- Static source analysis only. No browser rendering, interaction, HTTP request, database connection, or DataTables runtime test was performed.');
const report=out.join('\n')+'\n';
fs.writeFileSync('adminpanel-datatable-full-page-audit-report.md',report,'utf8');
console.log(report);
if(process.env.GITHUB_STEP_SUMMARY)fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY,report+'\n','utf8');
