#!/usr/bin/env node
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const root = path.resolve('adminpanel');
const read = p => fs.readFileSync(path.join(root,p),'utf8');
const findings=[], checks=[];
function finding(severity,file,detail,evidence){findings.push({severity,file,detail,evidence});}
function check(name,file,ok,detail,evidence){
  checks.push({name,file,result:ok?'PASS':'REVIEW'});
  if(!ok)finding('MEDIUM',file,detail,evidence);
}
const validationPug=read('assets/pug/pages/theme/form-validation.pug');
const validationJs=read('assets/js/form-validation-custom.js');
check('Custom validation selector connected','assets/pug/pages/theme/form-validation.pug',
  /form\.needs-validation/.test(validationPug)&&/getElementsByClassName\(['"]needs-validation['"]\)/.test(validationJs),
  'Custom validation handler selector does not match the form class.','JS binds only to .needs-validation.');
const wizard1=read('assets/js/form-wizard/form-wizard.js');
check('Wizard 1 validates native constraints and preserves submit events','assets/js/form-wizard/form-wizard.js',
  /querySelectorAll\(['"]input, select, textarea['"]\)/.test(wizard1)&&/control\.checkValidity\(\)/.test(wizard1)&&/form\.requestSubmit\(\)/.test(wizard1)&&/form\.reportValidity\(\)/.test(wizard1),
  'Wizard 1 should validate all native form controls at each step and use requestSubmit() at completion.',
  'Expected input/select/textarea checkValidity() and requestSubmit(), with reportValidity() in the legacy fallback.');
const wizard2=read('assets/js/form-wizard/form-wizard-two.js');
const wizard2Pug=read('assets/pug/pages/theme/form-wizard-two.pug');
check('Wizard 2 validates all native controls before advancing','assets/js/form-wizard/form-wizard-two.js',
  /curStep\.find\(['"]input, select, textarea['"]\)/.test(wizard2)&&/control\.checkValidity\(\)/.test(wizard2)&&/firstInvalid\.reportValidity\(\)/.test(wizard2),
  'Wizard 2 must validate every input/select/textarea in the current step, including password, email and date controls.',
  'Expected current-step native checkValidity() and reportValidity() on the first invalid control.');
check('Wizard 2 email field uses native email validation','assets/pug/pages/theme/form-wizard-two.pug',
  /type='email'[^\\n]*required/.test(wizard2Pug),
  'The email field should use type=email so browser validation checks its format.',
  'Expected a required email input rather than a generic text input.');
check('Wizard 2 prevents skipping unvalidated future steps','assets/js/form-wizard/form-wizard-two.js',
  /navListItems\.not\(['"]:first['"]\)\.addClass\(['"]disabled['"]\)/.test(wizard2)&&/nextStepWizard\.removeClass\(['"]disabled['"]\)/.test(wizard2),
  'Future steps should start disabled and only unlock after the current step validates.',
  'Expected future navigation links to be disabled initially and the next link unlocked after valid input.');
const wizard3=read('assets/js/form-wizard/form-wizard-three.js');
const wizard3Pug=read('assets/pug/pages/theme/form-wizard-three.pug');
check('Wizard 3 validates every native control in each step','assets/js/form-wizard/form-wizard-three.js',
  /find\(["']input, select, textarea["']\)/.test(wizard3)&&/control\.checkValidity\(\)/.test(wizard3)&&/firstInvalid\.reportValidity\(\)/.test(wizard3),
  'Wizard 3 should validate all native form controls, including numeric date fields, before advancing.',
  'Expected input/select/textarea enumeration, checkValidity(), and reportValidity().');
check('Wizard 3 checks password confirmation equality','assets/js/form-wizard/form-wizard-three.js',
  /f1-repeat-password/.test(wizard3)&&/setCustomValidity\(["']Passwords do not match\./.test(wizard3),
  'Password confirmation must match the password before advancing or submitting.',
  'Expected a custom validity error when #f1-repeat-password differs from #f1-password.');
check('Wizard 3 validates email and date ranges','assets/pug/pages/theme/form-wizard-three.pug',
  /input#f1-email[^\n]*type='email'[^\n]*required/.test(wizard3Pug)&&
  /input#dd[^\n]*min='1'[^\n]*max='31'/.test(wizard3Pug)&&
  /input#mm[^\n]*min='1'[^\n]*max='12'/.test(wizard3Pug)&&
  /input#yyyy[^\n]*min='1'[^\n]*max='9999'/.test(wizard3Pug)&&
  /setCustomValidity\(validDate \? "" : "Enter a valid calendar date\."\)/.test(wizard3),
  'Wizard 3 should use native email validation, bounded integer date fields, and reject impossible calendar dates.',
  'Expected type=email, numeric day/month/year bounds, and calendar-date validation.');
check('Wizard 3 guards optional navbar/backstretch integration','assets/js/form-wizard/form-wizard-three.js',
  /typeof \$\.backstretch === ["']function["']/.test(wizard3),
  'Navbar collapse callbacks must not call an unavailable Backstretch plugin.',
  'Expected a function guard before $.backstretch("resize").');
const smartWizard=read('assets/js/form-wizard/form-wizard-five.js');
const smartWizardPage=read('assets/js/form-wizard/form-wizard-four.js');
const smartWizardPug=read('assets/pug/pages/theme/sign-up-wizard.pug');
check('SmartWizard page initializer loads after plugin','assets/pug/pages/theme/sign-up-wizard.pug',
  /form_wizard_four\\s*=\\s*true/.test(smartWizardPug)&&
  /form-wizard-four\\.js/.test(smartWizardPug)&&
  /assets\\/js\\/form-wizard\\/form-wizard-five\\.js/.test(read('assets/pug/components/footer-files.pug')),
  'SmartWizard plugin and its page initializer must both load on the sign-up wizard, with the initializer after the plugin.',
  'Expected form_wizard_four flag, plugin conditional include, and page initializer after footer-files.');
check('SmartWizard completion message is attached to the active action bar','assets/js/form-wizard/form-wizard-five.js',
  /if \\(!l\\.parent\\(\\)\\.length\\) k\\.append\\(l\\)/.test(smartWizard),
  'The SmartWizard completion message must be attached to the active action bar before it is displayed.',
  'Expected showMessage to attach a detached message box to the initialized action bar.');
check('SmartWizard blocks invalid steps and validates final step','assets/js/form-wizard/form-wizard-four.js',
  /onLeaveStep\\s*:\\s*function/.test(smartWizardPage)&&
  /return validateStep\\(\\$currentStep\\)/.test(smartWizardPage)&&
  /onFinish\\s*:\\s*function/.test(smartWizardPage)&&
  /if \\(!validateStep\\(\\$currentStep\\)\\) return/.test(smartWizardPage)&&
  /firstInvalid\\.reportValidity\\(\\)/.test(smartWizardPage),
  'SmartWizard must validate the step being left and validate the final step before showing completion.',
  'Expected onLeaveStep/onFinish callbacks to gate progress using native constraint validation.');
check('SmartWizard confirms password equality and requires account credentials','assets/js/form-wizard/form-wizard-four.js',
  /Passwords do not match\\./.test(smartWizardPage)&&
  /exampleInputPassword1/.test(smartWizardPage)&&
  /exampleInputcPassword1/.test(smartWizardPage)&&
  /input#exampleFormControlInput1[^\\n]*type='email'[^\\n]*required/.test(smartWizardPug)&&
  /input#exampleInputPassword1[^\\n]*required/.test(smartWizardPug)&&
  /input#exampleInputcPassword1[^\\n]*required/.test(smartWizardPug),
  'SmartWizard signup credentials should be required and password confirmation must match.',
  'Expected required email/password/confirmation controls and a custom mismatch validity message.');
check('SmartWizard label targets are unique and correct','assets/pug/pages/theme/sign-up-wizard.pug',
  /label\\(for='exampleInputcPassword1'\\) Confirm Password/.test(smartWizardPug)&&
  /label\\(for='wizard-birthday'\\)/.test(smartWizardPug)&&
  /input#wizard-birthday/.test(smartWizardPug)&&
  /label\\.control-label\\(for='wizard-country'\\)/.test(smartWizardPug)&&
  /input#wizard-country/.test(smartWizardPug),
  'SmartWizard labels should reference the matching unique control IDs.',
  'Expected the confirm-password label to target its own field and the date/country labels to be associated.');
for(const page of ['login-bs-validation.pug','login-bs-tt-validation.pug']){
 const file='assets/pug/pages/theme/'+page,s=read(file);
 if(/getElementsByClassName\(['"]needs-validation['"]\)/.test(s)&&/form\.theme-form/.test(s)&&!/form\.needs-validation/.test(s))
 finding('HIGH',file,
  'Inline Bootstrap validation handler searches for .needs-validation, but the actual form has only .theme-form. The custom was-validated state and feedback styling are therefore never attached.',
  'Handler gets elements by class needs-validation; form markup is form.theme-form.');
}
const loginSa=read('assets/pug/pages/theme/login-sa-validation.pug');
if(/on\(['"]click['"],\s*['"]#error['"]/.test(loginSa)&&!/id=['"]error['"]/.test(loginSa))
finding('HIGH','assets/pug/pages/theme/login-sa-validation.pug',
 'SweetAlert click handler targets #error, but no element with id="error" exists. The custom empty-field alert will not run.',
 'JS delegates click to #error; submit button has no matching ID.');
if(/\.email\b/.test(loginSa)&&!/class=['"][^'"]*\bemail\b/.test(loginSa))
finding('MEDIUM','assets/pug/pages/theme/login-sa-validation.pug',
 'The handler reads .email and .pwd, but the email/password controls do not declare those classes.',
 'Selectors do not match the form control classes.');
const syntaxFiles=['assets/js/form-validation-custom.js','assets/js/form-wizard/form-wizard.js','assets/js/form-wizard/form-wizard-two.js','assets/js/form-wizard/form-wizard-three.js','assets/js/form-wizard/form-wizard-five.js','assets/js/form-wizard/form-wizard-four.js'];
for(const file of syntaxFiles){
 const r=spawnSync(process.execPath,['--check',path.join(root,file)],{encoding:'utf8'});
 checks.push({name:'Node syntax check',file,result:r.status===0?'PASS':'FAIL'});
 if(r.status!==0)finding('HIGH',file,'JavaScript syntax check failed.',(r.stderr||r.stdout||'').trim());
}
const counts={HIGH:0,MEDIUM:0,LOW:0,INFO:0};
for(const f of findings)counts[f.severity]=(counts[f.severity]||0)+1;
let report='# Admin Panel JavaScript Form Validation Audit\n\n';
report+='- Scope: targeted PUG form flows and linked JavaScript handlers.\n- Method: static integration checks plus Node.js syntax checks; no browser automation or backend submission.\n- Checks executed: '+checks.length+'\n- Findings: '+findings.length+' (HIGH '+counts.HIGH+', MEDIUM '+counts.MEDIUM+')\n\n';
report+='| Check | File | Result |\n|---|---|---|\n';
for(const c of checks)report+='| '+c.name+' | '+c.file+' | '+c.result+' |\n';
report+='\n## Findings\n';
if(!findings.length)report+='\nNo findings detected by targeted checks.\n';
for(const f of findings)report+='\n### '+f.severity+' — '+f.file+'\n\n'+f.detail+'\n\nEvidence: '+f.evidence+'\n';
report+='\n## Limitations\n\n- Targeted static audit, not a full dynamic test of all PUG pages.\n- Browser constraint validation can still block a normal submit even when a custom step validator omits a field; native form.submit() is a separate bypass.\n- Backend endpoints, network requests, keyboard/focus flow, and actual browser feedback were not exercised.\n- Demo pages may intentionally omit action/name attributes; review findings before changing source.\n';
fs.writeFileSync('adminpanel-js-form-validation-report.md',report,'utf8');
console.log(report);
if(process.env.GITHUB_STEP_SUMMARY)fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY,report+'\n','utf8');
