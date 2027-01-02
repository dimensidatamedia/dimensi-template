#!/usr/bin/env node
'use strict';
const fs=require('node:fs'), path=require('node:path');
const root=path.resolve('adminpanel/assets/pug'), files=[];
function walk(d){for(const e of fs.readdirSync(d,{withFileTypes:true})){const f=path.join(d,e.name);if(e.isDirectory())walk(f);else if(f.endsWith('.pug'))files.push(f);}}
walk(root); files.sort();
const keys=['controlsMissingLabel','controlsMissingName','labelsWithoutFor','labelsForMissingId','formsWithoutAriaName','fieldsetsWithoutLegend','positiveTabindex'];
const out={}; for(const k of keys)out[k]=[];
const totals={files:files.length,forms:0,controls:0,labels:0};
function add(k,f,n,msg){out[k].push(path.relative(process.cwd(),f)+':'+n+' '+msg);}
function get(a,n){const m=a.match(new RegExp(n+"\\\\s*=\\\\s*(['\\\"])(.*?)\\\\1","i"));return m?m[2]:null;}
function ind(s){return (s.match(/^\\s*/)||[''])[0].length;}
for(const f of files){
 const lines=fs.readFileSync(f,'utf8').split(/\\r?\\n/), nodes=[], formStack=[], labelStack=[];
 for(let i=0;i<lines.length;i++){
  const s=lines[i]; if(!s.trim()||/^\\s*(?:\\||\\/\\/|doctype\\b)/.test(s))continue;
  const m=s.match(/^(\\s*)([A-Za-z][\\w:-]*)(?:[.#][\\w-]+)*(?:\\s*\\((.*)$/); if(!m)continue;
  const level=ind(s),tag=m[2].toLowerCase(); let a=m[3]||'';
  if(s.includes('(')&&!s.includes(')'))for(let j=i+1;j<Math.min(lines.length,i+12);j++){a+=' '+lines[j].trim();if(lines[j].includes(')'))break;}
  a=a.replace(/\\)\\s*$/,'');
  const id=get(a,'id')||((s.match(/#([\\w:-]+)/)||[])[1]||null);
  const node={tag,a,id,level,line:i+1};nodes.push(node);
  while(formStack.length&&level<=formStack[formStack.length-1])formStack.pop();
  while(labelStack.length&&level<=labelStack[labelStack.length-1])labelStack.pop();
  if(tag==='form'){totals.forms++;formStack.push(level);if(!get(a,'aria-label')&&!get(a,'aria-labelledby'))add('formsWithoutAriaName',f,i+1,'form needs review for an accessible name');}
  if(tag==='label'){totals.labels++;labelStack.push(level);}
  if(['input','select','textarea'].includes(tag)){
   totals.controls++;const type=(get(a,'type')||'text').toLowerCase(),skip=tag==='input'&&['hidden','submit','reset','button','image'].includes(type);
   const linked=id&&nodes.some(x=>x.tag==='label'&&get(x.a,'for')===id),wrapped=labelStack.some(x=>level>x),aria=get(a,'aria-label')||get(a,'aria-labelledby')||get(a,'title');
   if(!skip&&!linked&&!wrapped&&!aria)add('controlsMissingLabel',f,i+1,tag+(id?'#'+id:'')+' lacks visible label/ARIA name');
   if(formStack.length&&!skip&&!get(a,'name'))add('controlsMissingName',f,i+1,tag+(id?'#'+id:'')+' inside form lacks name');
  }
  const ti=get(a,'tabindex');if(ti!==null&&Number(ti)>0)add('positiveTabindex',f,i+1,'positive tabindex '+ti);
 }
 const ids=new Set(nodes.filter(x=>x.id).map(x=>x.id));
 for(const x of nodes.filter(x=>x.tag==='label')){const target=get(x.a,'for');if(target&&!ids.has(target))add('labelsForMissingId',f,x.line,'label for='+target+' target not found in file');if(!target&&!nodes.some(c=>['input','select','textarea'].includes(c.tag)&&c.line>x.line&&c.level>x.level))add('labelsWithoutFor',f,x.line,'label has no for and no nested control detected');}
 for(const x of nodes.filter(x=>x.tag==='fieldset'))if(!nodes.some(y=>y.tag==='legend'&&y.line>x.line&&y.level>x.level))add('fieldsetsWithoutLegend',f,x.line,'fieldset has no legend in following block');
}
let report='# Admin Panel Form and Accessibility Audit\\n\\n';
report+='PUG files: '+totals.files+'; forms: '+totals.forms+'; controls: '+totals.controls+'; labels: '+totals.labels+'\\n\\n';
report+='| Check | Count |\\n|---|---:|\\n';
for(const k of keys)report+='| '+k+' | '+out[k].length+' |\\n';
for(const k of keys){report+='\\n## '+k+'\\n';for(const item of out[k].slice(0,120))report+='- '+item+'\\n';if(out[k].length>120)report+='- plus '+(out[k].length-120)+' more\\n';if(!out[k].length)report+='- None detected\\n';}
report+='\\n## Limitations\\n\\nStatic line-based heuristics only; dynamic attributes, includes, mixins, conditional markup and runtime labels can cause false positives or missed findings. Placeholder text is not counted as a label. Browser keyboard, screen-reader, contrast and form-submission behavior are not tested.\\n';
fs.writeFileSync('adminpanel-form-accessibility-report.md',report);
console.log(report);
if(process.env.GITHUB_STEP_SUMMARY)fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY,report);
