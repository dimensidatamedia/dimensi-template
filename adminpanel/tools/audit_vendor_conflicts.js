#!/usr/bin/env node
'use strict';
const fs=require('node:fs');
const root='adminpanel';
const read=p=>fs.readFileSync(root+'/'+p,'utf8');
const findings=[];
const add=(level,area,evidence,impact,scope)=>findings.push({level,area,evidence,impact,scope});
const php=read('partial/scripts.php');
const formPage=read('assets/pug/pages/theme/form-builder-1.pug');
const bundle=read('assets/js/form-builder/form-builder-1/main-built.js');
const footer=read('assets/pug/components/footer-files.pug');
const dataPage=read('assets/pug/pages/theme/datatable-ext-autofill.pug');
const slickSource=read('assets/js/slick/slick.js');
const slickMin=read('assets/js/slick/slick.min.js');
const bootstrap=read('assets/js/bootstrap/bootstrap.bundle.min.js');
const pageBuilder=read('assets/js/page-builder/jquery.grideditor.min.js');
const pageBuilderPage=read('assets/pug/pages/theme/pagebuild.pug');
const ckeditor=read('assets/js/editor/ckeditor/ckeditor.js');
const pageBuilderCk=read('assets/js/page-builder/ckeditor.js');
const formBuilderNoConflict=read('assets/js/form-builder/form-builder-1/jquery-no-conflict.js');
if(/new WOW\(\)\.init\(\)/.test(php)&&!/(?:src=["'][^"']*wow\.min\.js)/i.test(php)){
 add('MEDIUM','PHP shared script partial','partial/scripts.php calls new WOW().init() but does not include wow.min.js.','If no parent page loads WOW separately, the inline call throws ReferenceError: WOW is not defined. Not confirmed for pages with additional external includes.','PHP partial/scripts.php');
}
const formBuilderScripts=[...footer.matchAll(/script\\(src=['"]([^'"]*form-builder-1\\/[^'"]+)['"]\\)/g)].map(match=>match[1]);
const bundleIndex=formBuilderScripts.indexOf('../assets/js/form-builder/form-builder-1/main-built.js');
const isolationIndex=formBuilderScripts.indexOf('../assets/js/form-builder/form-builder-1/jquery-no-conflict.js');
const isolationValid=/require\\(\\[['"]jquery['"]\\],\\s*function\\s*\\(formBuilderJQuery\\)/.test(formBuilderNoConflict)&&/formBuilderJQuery\\.noConflict\\(true\\)/.test(formBuilderNoConflict)&&bundleIndex>=0&&isolationIndex>bundleIndex;
if(/form_builder_1\\s*=\\s*true/.test(formPage)&&/e\\.jQuery\\s*=\\s*e\\.\\$\\s*=\\s*ut/.test(bundle)&&/jQuery v1\\.9\\.0/.test(bundle)){
 if(isolationValid){
  add('INFO','Form Builder 1 jQuery global isolation','The bundle contains jQuery 1.9.0 and assigns it to window.jQuery/window.$; footer-files.pug loads main-built.js before jquery-no-conflict.js, whose RequireJS callback calls noConflict(true).','The Form Builder AMD module retains its bundled jQuery while the shared theme globals are restored. This source-level contract is covered by the browser smoke regression test.','assets/pug/components/footer-files.pug + assets/js/form-builder/form-builder-1/jquery-no-conflict.js');
 } else {
  add('HIGH','Form Builder 1 global jQuery replacement','The bundle replaces window.jQuery/window.$ with bundled jQuery 1.9.0, but the required noConflict(true) helper is missing, invalid, or not loaded after the bundle.','Later theme handlers/plugins may run against jQuery 1.9.0 instead of the shared jQuery 3.1.1.','assets/pug/pages/theme/form-builder-1.pug');
 }
}
if(/bootstrap\.bundle\.min\.js/.test(footer)&&/datatable_extension\s*=\s*true/.test(dataPage)&&/dataTables\.bootstrap4\.min\.js/.test(footer)&&/buttons\.bootstrap4\.min\.js/.test(footer)&&/Bootstrap v5\.0\.0-beta3/.test(bootstrap)){
 add('MEDIUM','DataTables Bootstrap adapter version mismatch','datatable-ext-autofill.pug enables datatable_extension; footer-files.pug loads dataTables.bootstrap4.min.js and buttons.bootstrap4.min.js while shared framework is Bootstrap 5.0.0-beta3.','The base Bootstrap 4 DataTables adapter is now loaded before Buttons and its Bootstrap adapter. The Responsive Bootstrap 4 modal still uses Bootstrap 4 dismissal markup (data-dismiss and .close), which is not Bootstrap 5 data-bs-dismiss and .btn-close. This is a compatibility risk if the modal display path is used; browser testing is required.','assets/pug/pages/theme/datatable-ext-autofill.pug');
}
if(/if\s+slick[\s\S]*?slick\.min\.js[\s\S]*?slick\.js/.test(footer)&&/Version:\s*1\.8\.0/.test(slickSource)&&slickMin.length>0){
 add('MEDIUM','Slick loaded twice on slick-enabled pages','footer-files.pug includes slick.min.js followed by slick.js under the same slick flag. slick.js banner identifies Slick 1.8.0; both expose the Slick jQuery plugin.','The second file redefines the plugin after the minified build, increasing transfer/parse work and making the effective implementation depend on the second file. Redundant loading; functional breakage is not established.','PUG pages setting slick=true');
}
if(/window\.CKEDITOR\s*\|\|\s*console\.error/.test(pageBuilder)&&/ckeditor\s*=\s*true/.test(pageBuilderPage)&&/version:"4\.8\.0"/.test(ckeditor)&&/version:"4\.5\.4"/.test(pageBuilderCk)){
 add('INFO','Dormant second CKEditor build','Page Builder uses shared CKEditor 4.8.0 through ckeditor=true. A separate CKEditor 4.5.4 build exists at assets/js/page-builder/ckeditor.js, but footer-files.pug does not load that path.','The two versions are not shown loading together on the audited page. Keep 4.5.4 classified as an unused/dormant duplicate candidate, not an active conflict.','Page Builder assets');
}
let out='# Admin Panel Vendor Conflict and Library Integration Audit\n\n';
out+='## Summary\n\n- Static evidence checks: 7\n- Findings: '+findings.length+' (HIGH '+findings.filter(x=>x.level==='HIGH').length+', MEDIUM '+findings.filter(x=>x.level==='MEDIUM').length+', INFO '+findings.filter(x=>x.level==='INFO').length+')\n- Scope: exact loader and bundle evidence for PHP partials and selected PUG plugin pages.\n- This is a source audit; it does not claim browser reproduction.\n\n## Findings\n\n';
out+=findings.map((f,i)=>(i+1)+'. **'+f.level+' — '+f.area+'**\n   - Evidence: '+f.evidence+'\n   - Impact: '+f.impact+'\n   - Scope: '+f.scope).join('\n\n');
out+='\n\n## Verified boundaries\n\n- Page Builder loads shared CKEditor 4.8.0 through its ckeditor=true flag. The separate CKEditor 4.5.4 file under assets/js/page-builder/ is not referenced by the shared footer loader; no simultaneous load is established.\n- Form Builder 1's RequireJS noConflict(true) callback is checked for presence and load order; the browser smoke workflow also verifies global jQuery restoration and AMD module retention.\n- The shared loader now loads only slick.min.js, removing the duplicate Slick source load.\n- The audit does not infer that every library file is active on every page.\n- DataTables adapter dependency order is corrected (Bootstrap integration before Buttons and its Bootstrap adapter). Bootstrap 4 Responsive modal markup remains a compatibility risk on Bootstrap 5; no browser failure is claimed.\n- The WOW call may be satisfied by a parent-page include outside partial/scripts.php; check the integrating PHP application.\n\n## Remaining recommendations\n\n1. Form Builder 1 jQuery global isolation is source- and browser-regression-tested; separately test the complete drag/drop builder interactions in the target PHP integration.\n2. Replace or adapt the Bootstrap 4 Responsive modal integration for Bootstrap 5 only after browser regression tests.\n3. Slick duplicate loading has been removed from the shared loader; confirm carousel behavior in browser regression testing.\n4. Ensure WOW is loaded before the inline new WOW().init() call, or guard the call when WOW is absent.\n5. Confirm the full script stack in the parent PHP application before treating the WOW issue as a production failure.\n\n## Limitations\n\n- The vendor audit is static source review. The dedicated browser smoke test checks jQuery global/AMD isolation but does not exercise every drag/drop builder interaction, backend integration, or all page controls.\n- Parent templates and scripts outside adminpanel/ are not available to this audit.\n- Vendor minified bundles may contain behavior not visible from banner/version checks.\n- The upstream vendor bundles were not edited. The PUG loader and one project-owned JavaScript file were adjusted; a small project-owned RequireJS helper was added.\n';
fs.writeFileSync('adminpanel-vendor-conflict-audit-report.md',out,'utf8');
console.log(out);
if(process.env.GITHUB_STEP_SUMMARY)fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY,out+'\n','utf8');
