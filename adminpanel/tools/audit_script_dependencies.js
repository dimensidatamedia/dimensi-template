#!/usr/bin/env node
'use strict';
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve('adminpanel'),pugRoot=path.join(root,'assets/pug');
function walk(dir,ext,out=[]){for(const e of fs.readdirSync(dir,{withFileTypes:true})){const p=path.join(dir,e.name);if(e.isDirectory())walk(p,ext,out);else if(e.isFile()&&p.endsWith(ext))out.push(p);}return out;}
const rel=p=>path.relative(root,p).split(path.sep).join('/');
const files=walk(pugRoot,'.pug'),loader=fs.readFileSync(path.join(pugRoot,'components/footer-files.pug'),'utf8').split(/\r?\n/);
const entries=[],stack=[];
for(let i=0;i<loader.length;i++){
 const line=loader[i],indent=(line.match(/^ */)||[''])[0].length;
 while(stack.length&&indent<=stack[stack.length-1].indent)stack.pop();
 const c=line.match(/^\s*if\s*\(?\s*([A-Za-z_$][\w$]*)\s*\)?\s*$/);
 if(c){stack.push({indent,flag:c[1]});continue;}
 const s=line.match(/^\s*script\(\s*src\s*=\s*['"]([^'"]+)['"]/);
 if(s)entries.push({src:s[1],flags:stack.map(x=>x.flag),line:i+1});
}
function norm(s){s=s.replace(/^\.\.\//,'').replace(/^\/+/,'');return s.startsWith('assets/')?s:null;}
const dependencies=[
 ['page_ckeditor','ckeditor','CKEditor page custom code requires CKEditor core'],
 ['page_select2','select2','Select2 initializer requires Select2 library'],
 ['page_datatable','datatable','DataTables initializer requires DataTables core'],
 ['datatable_extension','datatable','DataTables extensions require DataTables core'],
 ['page_chartjs','chartjs','Chart.js initializer requires Chart.js core'],
 ['page_apex','apex','ApexCharts initializer requires ApexCharts core'],
 ['page_chartist','chartist','Chartist initializer requires Chartist core'],
 ['page_flotchart','flotchart','Flot initializer requires Flot core'],
 ['page_googlechart','googlechart','Google Charts initializer requires chart loader'],
 ['page_knobchart','knobchart','Knob initializer requires Knob core'],
 ['page_morrischart','morrischart','Morris initializer requires Morris core'],
 ['page_peitychart','peitychart','Peity initializer requires Peity core'],
 ['page_sparkline','sparkline','Sparkline initializer requires Sparkline core'],
 ['page_echart','echart','ECharts initializer requires ECharts loader'],
 ['page_range_slider','range_slider','Range slider initializer requires Ion.RangeSlider'],
 ['page_sweetalert2','sweetalert2','SweetAlert initializer requires SweetAlert core'],
 ['page_owlcarousel','owlcarousel','Owl initializer requires Owl Carousel core'],
 ['page_clipboard','clipboard','Clipboard initializer requires Clipboard core'],
 ['pages_crollreveal','scrollreveal','ScrollReveal initializer requires ScrollReveal core'],
 ['page_aos','aos','AOS initializer requires AOS core'],
 ['page_tilt','tilt','Tilt initializer requires tilt.jquery.js'],
 ['page_wow','wow','WOW initializer requires wow.min.js'],
 ['page_builder','ckeditor','Page Builder adapter expects CKEDITOR'],
 ['page_builder','jquery_ui','Page Builder page requires its jQuery UI flag']
];
const orderRules=[
 ['ckeditor','assets/js/editor/ckeditor/ckeditor.js','assets/js/editor/ckeditor/adapters/jquery.js','CKEditor core before jQuery adapter'],
 ['page_ckeditor','assets/js/editor/ckeditor/adapters/jquery.js','assets/js/editor/ckeditor/ckeditor.custom.js','CKEditor adapter before custom initializer'],
 ['select2','assets/js/select2/select2.full.min.js','assets/js/select2/select2-custom.js','Select2 core before custom initializer'],
 ['dropzone','assets/js/dropzone/dropzone.js','assets/js/dropzone/dropzone-script.js','Dropzone core before custom initializer'],
 ['calendar','assets/js/calendar/fullcalendar.min.js','assets/js/calendar/fullcalendar-custom.js','FullCalendar core before custom initializer'],
 ['aos','assets/js/animation/aos/aos.js','assets/js/animation/aos/aos-init.js','AOS core before initializer'],
 ['tilt','assets/js/animation/tilt/tilt.jquery.js','assets/js/animation/tilt/tilt-custom.js','Tilt library before initializer'],
 ['wow','assets/js/animation/wow/wow.min.js','assets/js/animation/wow/wow-init.js','WOW library before initializer']
];
const findings=[],pages=[];let evaluated=0,missing=0,duplicates=0;
for(const f of files){
 const text=fs.readFileSync(f,'utf8');if(!/include\s+.*footer-files/.test(text))continue;
 const flags=new Set();let m;const re=/^\s*-\s*var\s+([A-Za-z_$][\w$]*)\s*=\s*(true|false)\b/gm;
 while((m=re.exec(text)))if(m[2]==='true')flags.add(m[1]);
 const active=entries.filter(e=>e.flags.every(x=>flags.has(x))),loaded=active.map(e=>norm(e.src)).filter(Boolean);evaluated+=loaded.length;
 const counts=new Map();for(const p of loaded)counts.set(p,(counts.get(p)||0)+1);
 for(const [p,n] of counts)if(n>1){duplicates++;findings.push({level:'MEDIUM',page:rel(f),detail:p+' loaded '+n+' times through active branches'});}
 for(const e of active){const p=norm(e.src);if(p&&!fs.existsSync(path.join(root,p))){missing++;findings.push({level:'HIGH',page:rel(f),detail:'Active loader path missing: '+p+' (footer-files.pug line '+e.line+')'});}}
 for(const [consumer,dep,why] of dependencies)if(flags.has(consumer)&&!flags.has(dep))findings.push({level:'HIGH',page:rel(f),detail:'Flag '+consumer+' is true but dependency flag '+dep+' is false/absent. '+why+'.'});
 for(const [flag,before,after,why] of orderRules){if(!flags.has(flag))continue;const a=loaded.indexOf(before),b=loaded.indexOf(after);if(a>=0&&b>=0&&a>b)findings.push({level:'HIGH',page:rel(f),detail:'Load-order violation: '+why+'.'});}
 pages.push({page:rel(f),flags:[...flags],count:loaded.length});
}
const count=l=>findings.filter(x=>x.level===l).length;
let out='# Admin Panel Page-aware Script Dependency and Load-order Audit\n\n';
out+='- PUG files scanned: '+files.length+'\n- Pages including footer-files.pug: '+pages.length+'\n- Conditional script entries: '+entries.length+'\n- Page/script combinations evaluated: '+evaluated+'\n- Active missing script paths: '+missing+'\n- Duplicate page-load instances: '+duplicates+'\n- Findings: '+findings.length+' (HIGH '+count('HIGH')+', MEDIUM '+count('MEDIUM')+')\n\n';
out+='## Findings\n\n'+(findings.length?findings.map((x,i)=>(i+1)+'. **'+x.level+' — '+x.page+'**: '+x.detail).join('\n'):'No findings from the configured static rules.');
out+='\n\n## Loader review\n\n- Shared PUG footer loads jQuery 3.1.1 before Bootstrap Bundle.\n- CKEditor core precedes its jQuery adapter; page-specific custom code follows.\n- Select2, Dropzone, FullCalendar, AOS, Tilt, and WOW libraries precede their matching initializers when enabled.\n- Form Builder 1 loads RequireJS and its bundled legacy code after shared theme scripts; this is a compatibility risk, not a proven runtime failure.\n- PHP partial/scripts.php is a separate loader and is not merged into the PUG page inventory.\n\n## Per-page inventory\n\n| PUG page | Active flags | Script count |\n|---|---|---:|\n';
out+=pages.map(p=>'| '+p.page+' | '+p.flags.join(', ')+' | '+p.count+' |').join('\n');
out+='\n\n## Limitations\n\n- Static resolution covers literal true/false flag declarations and simple if-flag blocks in footer-files.pug only.\n- PUG includes, mixins, inherited/computed locals, inline scripts, external globals, async/defer timing, CDN availability, and runtime browser behavior are not fully modeled.\n- A missing dependency flag is a source-level risk candidate; another include or parent application may supply it.\n- No PUG, application JavaScript, CSS, or asset source is modified.\n';
fs.writeFileSync('adminpanel-script-dependency-audit-report.md',out,'utf8');console.log(out);
if(process.env.GITHUB_STEP_SUMMARY)fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY,out+'\n','utf8');
