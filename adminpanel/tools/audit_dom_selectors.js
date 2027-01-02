#!/usr/bin/env node
'use strict';
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve('adminpanel'),jsRoot=path.join(root,'assets/js'),pugRoot=path.join(root,'assets/pug');
function walk(dir,ext,out=[]){for(const e of fs.readdirSync(dir,{withFileTypes:true})){const p=path.join(dir,e.name);if(e.isDirectory())walk(p,ext,out);else if(e.isFile()&&p.endsWith(ext))out.push(p);}return out;}
const js=walk(jsRoot,'.js'),pugs=walk(pugRoot,'.pug');
const rel=p=>path.relative(root,p).split(path.sep).join('/'),read=p=>fs.readFileSync(p,'utf8');
const pugIds=new Map(),pugClasses=new Map(),jsIds=new Map(),jsClasses=new Map(),listeners=new Map();
function add(map,key,file,detail){if(!map.has(key))map.set(key,[]);map.get(key).push({file:rel(file),detail});}
for(const f of pugs){
 const s=read(f);let m;
 const idRe=/\bid\s*=\s*(['"])([^'"\n]+)\1/g;
 while((m=idRe.exec(s))){const val=m[2].trim();if(!/[#{}]/.test(val))add(pugIds,val,f,'literal PUG id attribute');}
 const classRe=/\bclass\s*=\s*(['"])([^'"\n]+)\1/g;
 while((m=classRe.exec(s))){for(const c of m[2].split(/\s+/)){if(c&&!/[#{}]/.test(c))add(pugClasses,c,f,'literal PUG class attribute');}}
 // Recognize PUG shorthand such as #pageWrapper.page-wrapper and .card-body.
 for(const line of s.split(/\r?\n/)){
  if(/^\s*(?:\/\/|\||-|doctype|include|extends|block|mixin|each|if|else|unless|case|when|default)\b/.test(line))continue;
  const tag=line.match(/^\s*(?:[A-Za-z][\w:-]*)?((?:[.#][A-Za-z_][\w-]*)+)/);
  if(!tag)continue;
  const tokenRe=/([.#])([A-Za-z_][\w-]*)/g;let token;
  while((token=tokenRe.exec(tag[1]))){if(token[1]==='#')add(pugIds,token[2],f,'PUG shorthand ID');else add(pugClasses,token[2],f,'PUG shorthand class');}
 }
}
const patterns=[
 {re:/\$\(\s*(['"])(#[A-Za-z_][\w:-]*)\1\s*\)/g,type:'id',prefix:'#'},
 {re:/\$\(\s*(['"])(\.[A-Za-z_][\w-]*)\1\s*\)/g,type:'class',prefix:'.'},
 {re:/\b(?:document|window)\.querySelector(?:All)?\(\s*(['"])(#[A-Za-z_][\w:-]*)\1\s*\)/g,type:'id',prefix:'#'},
 {re:/\b(?:document|window)\.querySelector(?:All)?\(\s*(['"])(\.[A-Za-z_][\w-]*)\1\s*\)/g,type:'class',prefix:'.'},
 {re:/\bgetElementById\(\s*(['"])([A-Za-z_][\w:-]*)\1\s*\)/g,type:'id',prefix:''},
 {re:/\bgetElementsByClassName\(\s*(['"])([A-Za-z_][\w-]*)\1\s*\)/g,type:'class',prefix:''}
];
for(const f of js){
 const s=read(f);let m;
 for(const p of patterns){while((m=p.re.exec(s))){const key=p.prefix?m[2].slice(1):m[2];add(p.type==='id'?jsIds:jsClasses,key,f,p.re.source);}}
 const callRe=/\b(?:addEventListener|on)\(\s*(['"])(click|change|submit|input|keyup|keydown|focus|blur|load|error|mouseover|mouseout|mouseenter|mouseleave|dblclick|reset)\1/g;
 while((m=callRe.exec(s)))add(listeners,m[2],f,'event registration');
}
const missingIds=[...jsIds].filter(([k])=>!pugIds.has(k)).map(([key,uses])=>({key,uses}));
const missingClasses=[...jsClasses].filter(([k])=>!pugClasses.has(k)).map(([key,uses])=>({key,uses}));
const verified=[];
const dtPage=read(path.join(pugRoot,'pages/theme/datatable-ext-autofill.pug'));
const dtJs=read(path.join(jsRoot,'datatable/datatable-extension/custom.js'));
for(const id of ['column-selector','state-saving']){
 const count=(dtJs.match(new RegExp('#'+id,'g'))||[]).length;
 const present=dtPage.includes("id='"+id+"'")||dtPage.includes('id="'+id+'"')||new RegExp('#'+id+'(?:[.\\s(]|$)').test(dtPage);
 if(count&&!present)verified.push({file:'assets/js/datatable/datatable-extension/custom.js',detail:'#'+id+' is referenced '+count+' times by the extension initializer but is absent from datatable-ext-autofill.pug. Empty jQuery selections are no-ops; this is a stale/unused initialization candidate, not a confirmed page crash.'});
}
const wizardPage=read(path.join(pugRoot,'pages/theme/form-wizard-three.pug'));
const wizardJs=read(path.join(jsRoot,'form-wizard/form-wizard-three.js'));
const wizardCalls=(wizardJs.match(/#top-navbar-1/g)||[]).length;
if(wizardCalls&&!/#top-navbar-1/.test(wizardPage))verified.push({file:'assets/js/form-wizard/form-wizard-three.js',detail:'#top-navbar-1 is used by '+wizardCalls+' collapse event bindings, but the page form-wizard-three.pug has no matching ID. These two listeners will not attach; the main .f1 wizard controls are separate.'});
const totalRefs=map=>[...map.values()].reduce((n,a)=>n+a.length,0);
const top=arr=>arr.sort((a,b)=>b.uses.length-a.uses.length||a.key.localeCompare(b.key));
top(missingIds);top(missingClasses);
let report='# JavaScript to PUG DOM Selector and Event Audit\n\n';
report+='- JS files scanned: '+js.length+'\n- PUG files scanned: '+pugs.length+'\n- Literal IDs declared in PUG: '+pugIds.size+' unique\n- Literal classes declared in PUG: '+pugClasses.size+' unique\n- JS ID selector names: '+jsIds.size+' unique ('+totalRefs(jsIds)+' references)\n- JS class selector names: '+jsClasses.size+' unique ('+totalRefs(jsClasses)+' references)\n- JS event-registration calls: '+totalRefs(listeners)+'\n- JS ID selectors not found in any PUG literal ID: '+missingIds.length+'\n- JS class selectors not found in any PUG literal class: '+missingClasses.length+'\n\n';
report+='## ID selectors with no matching literal PUG ID\n\n';
report+=missingIds.length?missingIds.slice(0,100).map(x=>'- #'+x.key+' — '+x.uses.length+' reference(s): '+[...new Set(x.uses.map(u=>u.file))].slice(0,4).join(', ')).join('\n'):'None';
report+='\n\n## Class selectors with no matching literal PUG class\n\n';
report+=missingClasses.length?missingClasses.slice(0,100).map(x=>'- .'+x.key+' — '+x.uses.length+' reference(s): '+[...new Set(x.uses.map(u=>u.file))].slice(0,4).join(', ')).join('\n'):'None';
report+='\n\n## Manually cross-checked page-level candidates\n\n';
report+=verified.length?verified.map(x=>'- '+x.file+': '+x.detail).join('\n'):'No additional page-level candidates cross-checked.';
report+='\n\n## Interpretation and limitations\n\n';
report+='- An unmatched selector is a review candidate, not proof of a broken page: PUG can generate markup through includes/mixins/variables, and JavaScript can create elements dynamically or target markup injected by a plugin/API.\n';
report+='- A selector found somewhere in PUG is not proof it exists on the specific page loading that JS. This report is repository-wide; page-level certainty requires resolving each page include tree and its conditional script flags.\n';
report+='- Dynamic selectors, template strings, concatenated selector names, CSS selectors other than simple literal IDs/classes, and selectors in non-JS assets are not fully resolved.\n';
report+='- Event registration calls are counted, but callback reachability and event firing are not browser-tested.\n';
report+='- No source PUG, application JS, CSS, or asset file is changed by this audit.\n';
fs.writeFileSync('adminpanel-dom-selector-audit-report.md',report,'utf8');console.log(report);
if(process.env.GITHUB_STEP_SUMMARY)fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY,report+'\n','utf8');
