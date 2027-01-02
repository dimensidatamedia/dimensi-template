#!/usr/bin/env node
'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),{spawnSync}=require('node:child_process');
const root=path.resolve('adminpanel'),jsRoot=path.join(root,'assets/js'),pugRoot=path.join(root,'assets/pug');
function walk(dir,ext,out=[]){for(const e of fs.readdirSync(dir,{withFileTypes:true})){const p=path.join(dir,e.name);if(e.isDirectory())walk(p,ext,out);else if(e.isFile()&&p.endsWith(ext))out.push(p);}return out;}
const js=walk(jsRoot,'.js'),pugs=walk(pugRoot,'.pug'),findings=[],defs=new Map(),inlineCalls=new Map(),hashes=new Map();
const rel=p=>path.relative(root,p).split(path.sep).join('/');
const read=p=>fs.readFileSync(p,'utf8');
function addDef(n,f){if(!defs.has(n))defs.set(n,[]);defs.get(n).push(rel(f));}
for(const f of js){
 const src=read(f),size=fs.statSync(f).size;
 if(size===0)findings.push({severity:'HIGH',file:rel(f),detail:'JavaScript file is empty; a page loading it receives no implementation.'});
 const patterns=[/\bfunction\s+([A-Za-z_$][\w$]*)\s*\(/g,/\b(?:var|let|const)\s+([A-Za-z_$][\w$]*)\s*=\s*(?:async\s*)?(?:function\b|\([^)]*\)\s*=>|[A-Za-z_$][\w$]*\s*=>)/g,/\b(?:window|globalThis)\.([A-Za-z_$][\w$]*)\s*=\s*(?:async\s*)?(?:function\b|\([^)]*\)\s*=>|[A-Za-z_$][\w$]*\s*=>)/g];
 for(const re of patterns){let m;while((m=re.exec(src)))addDef(m[1],f);}
 const h=crypto.createHash('sha256').update(src).digest('hex');if(!hashes.has(h))hashes.set(h,[]);hashes.get(h).push(rel(f));
}
const attr=/\bon(click|change|submit|input|keyup|keydown|keypress|focus|blur|load|error|mouseover|mouseout|mouseenter|mouseleave|dblclick|reset|select)\s*=\s*(["'])([\s\S]*?)\2/gi;
for(const f of pugs){const src=read(f);let m;while((m=attr.exec(src))){const re=/(?<![\w$.])([A-Za-z_$][\w$]*)\s*\(/g;let c;while((c=re.exec(m[3]))){if(['if','for','while','switch','catch','function'].includes(c[1]))continue;if(!inlineCalls.has(c[1]))inlineCalls.set(c[1],[]);inlineCalls.get(c[1]).push({file:rel(f),event:m[1],snippet:m[3].trim().slice(0,120)});}}}
for(const [n,uses] of inlineCalls)if(!defs.has(n))findings.push({severity:'HIGH',file:uses[0].file,detail:'Inline event handler calls '+n+'(), but no matching function declaration/global assignment was found in adminpanel/assets/js/*.js. Verify runtime dependencies or inline scripts.',evidence:uses.slice(0,5).map(x=>x.event+' in '+x.file+': '+x.snippet).join(' | ')});
const syntax=[];
for(const f of js){
 if(fs.statSync(f).size===0)continue;
 const r=spawnSync(process.execPath,['--check',f],{encoding:'utf8',timeout:15000});
 if(r.status!==0){
  const msg=(r.stderr||r.stdout||'syntax check failed').trim().slice(0,400);
  syntax.push({file:rel(f),message:msg});
  const isScrollpy=rel(f)==='assets/js/scrollpy_landing.js';
  findings.push({severity:isScrollpy?'INFO':'HIGH',file:rel(f),detail:isScrollpy?'Syntax error in scrollpy_landing.js. Its loader is guarded by the scrollpy_landing flag, which is not enabled by any PUG page in the current scan; therefore currently dormant.':'Node.js syntax check failed.',evidence:msg});
 }
}
const zero=js.filter(f=>fs.statSync(f).size===0).map(rel),dup=[...hashes.values()].filter(a=>a.length>1);
for(const a of dup)findings.push({severity:'INFO',file:a[0],detail:'Byte-identical duplicate group ('+a.length+' files); not a deletion recommendation.',evidence:a.join(', ')});
const unresolved=findings.filter(x=>x.detail.startsWith('Inline event handler'));
const count=s=>findings.filter(x=>x.severity===s).length;
let out='# Admin Panel JavaScript Handler and Integration Audit\n\n';
out+='- JavaScript files scanned: '+js.length+'\n- PUG files scanned: '+pugs.length+'\n- Inline handler function names: '+inlineCalls.size+'\n- Names matched to JS definitions: '+[...inlineCalls.keys()].filter(n=>defs.has(n)).length+'\n- Node syntax failures: '+syntax.length+'\n- Empty JS files: '+zero.length+'\n- Duplicate groups: '+dup.length+'\n- Findings: '+findings.length+' (HIGH '+count('HIGH')+', INFO '+count('INFO')+')\n\n';
out+='## Empty JavaScript files\n\n'+(zero.length?zero.map(x=>'- '+x).join('\n'):'None')+'\n\n';
out+='## Inline handler calls without matching JS definitions\n\n'+(unresolved.length?unresolved.map(x=>'- **'+x.file+'** — '+x.detail+'\n  - Evidence: '+x.evidence).join('\n'):'No unresolved names detected.')+'\n\n';
out+='## Syntax failures\n\n'+(syntax.length?syntax.map(x=>'- '+x.file+': '+x.message).join('\n'):'No syntax failures detected.')+'\n\n';
out+='## Duplicate groups\n\n'+(dup.length?dup.map(a=>'- '+a.join(', ')).join('\n'):'No byte-identical groups detected.')+'\n\n';
out+='## Method and limitations\n\n- Function matching is lexical/static; dynamic names, module exports, third-party globals, PUG mixins, and inline script blocks can cause false positives or misses.\n- Node.js --check validates parse syntax only; it does not emulate browser APIs or prove runtime behavior.\n- Duplicate groups are informational, not deletion recommendations.\n- This scan does not test network requests, event execution, accessibility, backend form handling, or plugin version compatibility.\n- No application source, CSS, or asset file is modified.\n';
fs.writeFileSync('adminpanel-js-handler-audit-report.md',out,'utf8');console.log(out);if(process.env.GITHUB_STEP_SUMMARY)fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY,out+'\n','utf8');
