#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

(async () => {
  const errors = [];
  const badLocalResponses = [];
  const knownDemoMissingAssets = [
    'http://127.0.0.1:8080/assets/images/other-images/cart-img.jpg',
    'http://127.0.0.1:8080/assets/images/other-images/boxbg.jpg'
  ];
  const knownMissingResponses = [];
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });

  page.on('pageerror', error => errors.push(error.stack || error.message));
  page.on('response', response => {
    const url = response.url();
    if (url.startsWith('http://127.0.0.1:8080/') && response.status() >= 400) {
      const item = { status: response.status(), url };
      if (knownDemoMissingAssets.includes(url)) knownMissingResponses.push(item);
      else badLocalResponses.push(item);
    }
  });

  try {
    const response = await page.goto('http://127.0.0.1:8080/index.php', { waitUntil: 'domcontentloaded', timeout: 30000 });
    if (!response || response.status() !== 200) throw new Error('Dashboard did not return HTTP 200');

    await page.waitForSelector('#pageWrapper .page-body', { state: 'visible', timeout: 15000 });
    await page.waitForSelector('.sidebar-wrapper .sidebar-main', { state: 'visible', timeout: 15000 });
    await page.waitForTimeout(1800);

    const metadata = await page.evaluate(() => ({
      title: document.title,
      lang: document.documentElement.lang,
      pageBodyVisible: !!document.querySelector('#pageWrapper .page-body') &&
        getComputedStyle(document.querySelector('#pageWrapper .page-body')).display !== 'none',
      sidebarVisible: !!document.querySelector('.sidebar-wrapper .sidebar-main') &&
        getComputedStyle(document.querySelector('.sidebar-wrapper .sidebar-main')).display !== 'none',
      wowAvailable: typeof window.WOW === 'function',
      wowInitialized: !!document.querySelector('.wow') ? true : typeof window.WOW === 'function'
    }));

    if (metadata.title !== 'Dimensi') throw new Error('Unexpected document title: ' + metadata.title);
    if (metadata.lang !== 'en') throw new Error('Unexpected HTML language: ' + metadata.lang);
    if (!metadata.pageBodyVisible) throw new Error('Dashboard page body is not visible');
    if (!metadata.sidebarVisible) throw new Error('Sidebar is not visible');
    if (!metadata.wowAvailable) throw new Error('WOW animation library did not load');

    const outputDir = path.join(process.cwd(), 'adminpanel-browser-artifacts');
    fs.mkdirSync(outputDir, { recursive: true });
    await page.screenshot({ path: path.join(outputDir, 'dashboard-desktop.png'), fullPage: true });

    const modeToggle = page.locator('.mode').first();
    if (!(await modeToggle.count())) throw new Error('Dark-mode toggle was not found');
    await modeToggle.click();
    const darkModeEnabled = await page.locator('body').evaluate(element => element.classList.contains('dark-only'));
    if (!darkModeEnabled) throw new Error('Dark-mode toggle did not enable dark mode');
    await modeToggle.click();
    const lightModeRestored = await page.locator('body').evaluate(element => element.classList.contains('light'));
    if (!lightModeRestored) throw new Error('Dark-mode toggle did not restore light mode');

    // Regression: Form Builder 1 must keep its AMD jQuery 1.9.0 isolated
    // while restoring the shared theme's jQuery 3.1.1 globals.
    const formBuilderPage = await browser.newPage();
    const formBuilderErrors = [];
    formBuilderPage.on('pageerror', error => formBuilderErrors.push(error.stack || error.message));
    await formBuilderPage.setContent(`
      <!doctype html><html><head><title>Form Builder jQuery isolation test</title></head><body>
      <ul id="formtabs"></ul>
      <form id="components" class="form-horizontal"><fieldset><div class="tab-content"></div></fieldset></form>
      <div id="build"></div>
      <form id="target" class="form-horizontal"></form>
      <textarea id="render"></textarea>
      <script src="https://cdnjs.cloudflare.com/ajax/libs/jquery/3.1.1/jquery.min.js"><\/script>
      <script src="http://127.0.0.1:8080/assets/js/form-builder/form-builder-1/require.js"><\/script>
      <script src="http://127.0.0.1:8080/assets/js/form-builder/form-builder-1/main-built.js"><\/script>
      <script src="http://127.0.0.1:8080/assets/js/form-builder/form-builder-1/jquery-no-conflict.js"><\/script>
      </body></html>`, { waitUntil: 'load', timeout: 30000 });
    await formBuilderPage.waitForFunction(() => {
      if (!window.jQuery || !window.require || typeof window.require !== 'function') return false;
      try {
        return window.jQuery.fn.jquery === '3.1.1' &&
          window.$.fn.jquery === '3.1.1' &&
          window.require('jquery').fn.jquery === '1.9.0';
      } catch (_) {
        return false;
      }
    }, { timeout: 15000 });
    const formBuilderJQueryIsolation = await formBuilderPage.evaluate(() => {
      const amdJQuery = window.require('jquery');
      const testNode = amdJQuery('<div class="form-builder-amd-test">ok</div>');
      return {
        globalJQuery: window.jQuery.fn.jquery,
        globalDollar: window.$.fn.jquery,
        amdJQuery: amdJQuery.fn.jquery,
        amdDomManipulation: testNode.hasClass('form-builder-amd-test') && testNode.text() === 'ok'
      };
    });
    if (formBuilderErrors.length) {
      throw new Error('Form Builder jQuery isolation raised browser errors:\\n' + formBuilderErrors.join('\\n\\n'));
    }
    if (!formBuilderJQueryIsolation.amdDomManipulation) {
      throw new Error('Form Builder AMD jQuery failed its DOM manipulation check');
    }

    await formBuilderPage.close();

    // Regression: the simple wizard validates native constraints per step
    // and completes through requestSubmit() so submit handlers are preserved.
    const wizardPage = await browser.newPage();
    const wizardErrors = [];
    wizardPage.on('pageerror', error => wizardErrors.push(error.stack || error.message));
    await wizardPage.setContent(`
      <!doctype html><html><body>
      <form id="regForm" action="#" method="POST">
        <section class="tab">
          <input id="wizard-required-first" required>
          <input id="wizard-optional-email" type="email">
        </section>
        <section class="tab" style="display:none">
          <input id="wizard-required-last" required>
        </section>
        <button id="prevBtn" type="button" onclick="nextPrev(-1)">Previous</button>
        <button id="nextBtn" type="button" onclick="nextPrev(1)">Next</button>
        <span class="step"></span><span class="step"></span>
      </form>
      <script>
        document.getElementById('regForm').addEventListener('submit', function (event) {
          event.preventDefault();
          window.wizardSubmitObserved = true;
        });
      <\/script>
      <script src="http://127.0.0.1:8080/assets/js/form-wizard/form-wizard.js"><\/script>
      </body></html>`, { waitUntil: 'load', timeout: 15000 });

    const wizardValidation = await wizardPage.evaluate(() => {
      nextPrev(1);
      const requiredBlocked = currentTab === 0 &&
        document.getElementById('wizard-required-first').classList.contains('invalid');
      document.getElementById('wizard-required-first').value = 'Ada';
      document.getElementById('wizard-optional-email').value = 'not-an-email';
      nextPrev(1);
      const invalidEmailBlocked = currentTab === 0 &&
        document.getElementById('wizard-optional-email').classList.contains('invalid');
      document.getElementById('wizard-optional-email').value = '';
      nextPrev(1);
      const advancedToSecondStep = currentTab === 1;
      nextPrev(1);
      const finalRequiredBlocked = currentTab === 1 &&
        document.getElementById('wizard-required-last').classList.contains('invalid');
      document.getElementById('wizard-required-last').value = 'Lovelace';
      nextPrev(1);
      return {
        requiredBlocked,
        invalidEmailBlocked,
        advancedToSecondStep,
        finalRequiredBlocked,
        submitEventObserved: window.wizardSubmitObserved === true
      };
    });
    if (wizardErrors.length) {
      throw new Error('Form Wizard browser regression raised errors:\\n' + wizardErrors.join('\\n\\n'));
    }
    if (!wizardValidation.requiredBlocked ||
        !wizardValidation.invalidEmailBlocked ||
        !wizardValidation.advancedToSecondStep ||
        !wizardValidation.finalRequiredBlocked ||
        !wizardValidation.submitEventObserved) {
      throw new Error('Form Wizard validation regression failed: ' + JSON.stringify(wizardValidation));
    }
    await wizardPage.close();

    // Regression: step wizard validates every control and cannot skip future steps.
    const wizardTwoPage = await browser.newPage();
    const wizardTwoErrors = [];
    wizardTwoPage.on('pageerror', error => wizardTwoErrors.push(error.stack || error.message));
    await wizardTwoPage.setContent(`
      <!doctype html><html><body>
      <div class="stepwizard-row setup-panel">
        <div><a class="btn btn-primary" href="#step-1">1</a></div>
        <div><a class="btn btn-light" href="#step-2">2</a></div>
        <div><a class="btn btn-light" href="#step-3">3</a></div>
        <div><a class="btn btn-light" href="#step-4">4</a></div>
      </div>
      <form id="wizard-two-form">
        <section id="step-1" class="setup-content">
          <div class="mb-3"><input id="wizard-two-first" required></div>
          <div class="mb-3"><input id="wizard-two-last" required></div>
          <button class="nextBtn" type="button">Next</button>
        </section>
        <section id="step-2" class="setup-content">
          <div class="mb-3"><input id="wizard-two-email" type="email" required></div>
          <div class="mb-3"><input id="wizard-two-password" type="password" required></div>
          <button class="nextBtn" type="button">Next</button>
        </section>
        <section id="step-3" class="setup-content">
          <div class="mb-3"><input id="wizard-two-date" type="date" required></div>
          <button class="nextBtn" type="button">Next</button>
        </section>
        <section id="step-4" class="setup-content">
          <div class="mb-3"><input id="wizard-two-state" required></div>
          <div class="mb-3"><input id="wizard-two-city" required></div>
          <button id="wizard-two-finish" type="submit">Finish</button>
        </section>
      </form>
      </body></html>`, { waitUntil: 'load', timeout: 15000 });
    await wizardTwoPage.addScriptTag({ url: 'http://127.0.0.1:8080/assets/js/jquery-3.6.0.min.js' });
    await wizardTwoPage.addScriptTag({ url: 'http://127.0.0.1:8080/assets/js/form-wizard/form-wizard-two.js' });
    await wizardTwoPage.evaluate(() => {
      document.getElementById('wizard-two-form').addEventListener('submit', function(event) {
        event.preventDefault();
        window.wizardTwoSubmitObserved = true;
      });
    });

    const wizardTwoValidation = await wizardTwoPage.evaluate(() => {
      const stepVisible = id => getComputedStyle(document.getElementById(id)).display !== 'none';
      const futureStepBlocked = document.querySelector('a[href="#step-3"]').classList.contains('disabled');
      document.querySelector('#step-1 .nextBtn').click();
      const requiredFirstBlocked = stepVisible('step-1') &&
        document.getElementById('wizard-two-first').getAttribute('aria-invalid') === 'true';
      document.getElementById('wizard-two-first').value = 'Ada';
      document.getElementById('wizard-two-last').value = 'Lovelace';
      document.querySelector('#step-1 .nextBtn').click();
      const advancedToEmail = stepVisible('step-2');
      document.getElementById('wizard-two-email').value = 'not-an-email';
      document.getElementById('wizard-two-password').value = 'secret';
      document.querySelector('#step-2 .nextBtn').click();
      const invalidEmailBlocked = stepVisible('step-2') &&
        document.getElementById('wizard-two-email').getAttribute('aria-invalid') === 'true';
      document.getElementById('wizard-two-email').value = 'ada@example.com';
      document.getElementById('wizard-two-password').value = '';
      document.querySelector('#step-2 .nextBtn').click();
      const requiredPasswordBlocked = stepVisible('step-2') &&
        document.getElementById('wizard-two-password').getAttribute('aria-invalid') === 'true';
      document.getElementById('wizard-two-password').value = 'secret';
      document.querySelector('#step-2 .nextBtn').click();
      const advancedToDate = stepVisible('step-3');
      document.querySelector('#step-3 .nextBtn').click();
      const requiredDateBlocked = stepVisible('step-3') &&
        document.getElementById('wizard-two-date').getAttribute('aria-invalid') === 'true';
      document.getElementById('wizard-two-date').value = '2000-01-01';
      document.querySelector('#step-3 .nextBtn').click();
      const advancedToFinal = stepVisible('step-4');
      document.getElementById('wizard-two-state').value = 'Yogyakarta';
      document.getElementById('wizard-two-city').value = 'Yogyakarta';
      document.getElementById('wizard-two-finish').click();
      return {
        futureStepBlocked, requiredFirstBlocked, advancedToEmail,
        invalidEmailBlocked, requiredPasswordBlocked, advancedToDate,
        requiredDateBlocked, advancedToFinal,
        submitEventObserved: window.wizardTwoSubmitObserved === true
      };
    });
    if (wizardTwoErrors.length) {
      throw new Error('Form Wizard 2 browser regression raised errors:\\n' + wizardTwoErrors.join('\\n\\n'));
    }
    if (!wizardTwoValidation.futureStepBlocked ||
        !wizardTwoValidation.requiredFirstBlocked ||
        !wizardTwoValidation.advancedToEmail ||
        !wizardTwoValidation.invalidEmailBlocked ||
        !wizardTwoValidation.requiredPasswordBlocked ||
        !wizardTwoValidation.advancedToDate ||
        !wizardTwoValidation.requiredDateBlocked ||
        !wizardTwoValidation.advancedToFinal ||
        !wizardTwoValidation.submitEventObserved) {
      throw new Error('Form Wizard 2 validation regression failed: ' + JSON.stringify(wizardTwoValidation));
    }
    await wizardTwoPage.close();

    // Regression: Form Wizard 3 validates email, matching passwords,
    // bounded numeric date fields, and real calendar dates.
    const wizardThreePage = await browser.newPage();
    const wizardThreeErrors = [];
    wizardThreePage.on('pageerror', error => wizardThreeErrors.push(error.stack || error.message));
    await wizardThreePage.setContent(`
      <!doctype html><html><body>
      <form class="f1" method="post">
        <div class="f1-steps">
          <div class="f1-progress-line" data-now-value="0" data-number-of-steps="3"></div>
          <div class="f1-step active"></div><div class="f1-step"></div><div class="f1-step"></div>
        </div>
        <fieldset>
          <input id="f1-first-name" required>
          <input id="f1-last-name" required>
          <button class="btn-next" type="button">Next</button>
        </fieldset>
        <fieldset>
          <input id="f1-email" type="email" required>
          <input id="f1-password" type="password" required>
          <input id="f1-repeat-password" type="password" required>
          <button class="btn-previous" type="button">Previous</button>
          <button class="btn-next" type="button">Next</button>
        </fieldset>
        <fieldset>
          <input id="dd" type="number" min="1" max="31" step="1" required>
          <input id="mm" type="number" min="1" max="12" step="1" required>
          <input id="yyyy" type="number" min="1" max="9999" step="1" required>
          <button class="btn-previous" type="button">Previous</button>
          <button class="btn-submit" type="submit">Submit</button>
        </fieldset>
      </form>
      </body></html>`, { waitUntil: 'load', timeout: 15000 });
    await wizardThreePage.addScriptTag({ url: 'http://127.0.0.1:8080/assets/js/jquery-3.6.0.min.js' });
    await wizardThreePage.evaluate(() => {
      // Make the test deterministic while retaining the real wizard callbacks.
      jQuery.fn.fadeOut = function (duration, callback) {
        this.hide();
        if (typeof callback === 'function') callback.call(this[0]);
        return this;
      };
      jQuery.fn.fadeIn = function () { this.show(); return this; };
    });
    await wizardThreePage.addScriptTag({ url: 'http://127.0.0.1:8080/assets/js/form-wizard/form-wizard-three.js' });
    await wizardThreePage.evaluate(() => {
      document.querySelector('form.f1').addEventListener('submit', function (event) {
        window.wizardThreeSubmitObserved = !event.defaultPrevented;
        event.preventDefault();
      });
    });
    const wizardThreeValidation = await wizardThreePage.evaluate(() => {
      const form = document.querySelector('form.f1');
      const visibleStep = index => getComputedStyle(form.querySelectorAll('fieldset')[index]).display !== 'none';
      document.querySelector('.btn-next').click();
      const firstStepRequiredBlocked = visibleStep(0) &&
        document.getElementById('f1-first-name').getAttribute('aria-invalid') === 'true';
      document.getElementById('f1-first-name').value = 'Ada';
      document.getElementById('f1-last-name').value = 'Lovelace';
      document.querySelectorAll('.btn-next')[0].click();
      const advancedToEmail = visibleStep(1);
      document.getElementById('f1-email').value = 'invalid-email';
      document.getElementById('f1-password').value = 'secret';
      document.getElementById('f1-repeat-password').value = 'different';
      document.querySelectorAll('.btn-next')[1].click();
      const invalidEmailBlocked = visibleStep(1) &&
        document.getElementById('f1-email').getAttribute('aria-invalid') === 'true';
      document.getElementById('f1-email').value = 'ada@example.com';
      document.querySelectorAll('.btn-next')[1].click();
      const passwordMismatchBlocked = visibleStep(1) &&
        document.getElementById('f1-repeat-password').getAttribute('aria-invalid') === 'true';
      document.getElementById('f1-repeat-password').value = 'secret';
      document.querySelectorAll('.btn-next')[1].click();
      const advancedToBirthDate = visibleStep(2);
      document.getElementById('dd').value = '31';
      document.getElementById('mm').value = '2';
      document.getElementById('yyyy').value = '2000';
      document.querySelector('.btn-submit').click();
      const impossibleDateBlocked = visibleStep(2) &&
        document.getElementById('dd').getAttribute('aria-invalid') === 'true' &&
        window.wizardThreeSubmitObserved !== true;
      document.getElementById('dd').value = '29';
      document.getElementById('dd').dispatchEvent(new Event('input', { bubbles: true }));
      document.getElementById('mm').value = '2';
      document.getElementById('mm').dispatchEvent(new Event('input', { bubbles: true }));
      document.querySelector('.btn-submit').click();
      return {
        firstStepRequiredBlocked, advancedToEmail, invalidEmailBlocked,
        passwordMismatchBlocked, advancedToBirthDate, impossibleDateBlocked,
        validLeapDateSubmitted: window.wizardThreeSubmitObserved === true
      };
    });
    if (wizardThreeErrors.length) {
      throw new Error('Form Wizard 3 browser regression raised errors:\\n' + wizardThreeErrors.join('\\n\\n'));
    }
    if (!wizardThreeValidation.firstStepRequiredBlocked ||
        !wizardThreeValidation.advancedToEmail ||
        !wizardThreeValidation.invalidEmailBlocked ||
        !wizardThreeValidation.passwordMismatchBlocked ||
        !wizardThreeValidation.advancedToBirthDate ||
        !wizardThreeValidation.impossibleDateBlocked ||
        !wizardThreeValidation.validLeapDateSubmitted) {
      throw new Error('Form Wizard 3 validation regression failed: ' + JSON.stringify(wizardThreeValidation));
    }
    await wizardThreePage.close();

    // Regression: SmartWizard (signup wizard) must validate each step,
    // reject password mismatches, prevent skipping ahead, and gate Finish.
    const smartWizardPage = await browser.newPage();
    const smartWizardErrors = [];
    smartWizardPage.on('pageerror', error => smartWizardErrors.push(error.stack || error.message));
    await smartWizardPage.setContent(`
      <!doctype html><html><body>
      <div id="wizard">
        <ul>
          <li><a href="#step-1">Personal</a></li>
          <li><a href="#step-2">Account</a></li>
          <li><a href="#step-3">Details</a></li>
          <li><a href="#step-4">Complete</a></li>
        </ul>
        <div id="step-1">
          <input id="wizard-first" required>
          <input id="wizard-last">
        </div>
        <div id="step-2">
          <input id="exampleFormControlInput1" type="email" required>
          <input id="exampleInputPassword1" type="password" required>
          <input id="exampleInputcPassword1" type="password" required>
        </div>
        <div id="step-3">
          <input id="wizard-birthday" type="date">
        </div>
        <div id="step-4">
          <input id="wizard-country" required>
          <input id="wizard-state" required>
          <input id="wizard-city" required>
        </div>
      </div>
      </body></html>`, { waitUntil: 'load', timeout: 15000 });
    await smartWizardPage.addScriptTag({ url: 'http://127.0.0.1:8080/assets/js/jquery-3.6.0.min.js' });
    await smartWizardPage.evaluate(() => {
      jQuery.fn.animate = function (properties, duration, callback) {
        this.css(properties);
        if (typeof duration === 'function') duration.call(this[0]);
        else if (typeof callback === 'function') callback.call(this[0]);
        return this;
      };
    });
    await smartWizardPage.addScriptTag({ url: 'http://127.0.0.1:8080/assets/js/form-wizard/form-wizard-five.js' });
    await smartWizardPage.addScriptTag({ url: 'http://127.0.0.1:8080/assets/js/form-wizard/form-wizard-four.js' });
    const smartWizardValidation = await smartWizardPage.evaluate(() => {
      const activeStep = () => document.querySelector('#wizard ul > li > a.selected')?.getAttribute('href');
      const action = label => Array.from(document.querySelectorAll('#wizard .action-bar a'))
        .find(element => element.textContent.trim() === label);
      const click = label => {
        const button = action(label);
        if (!button) throw new Error('SmartWizard action not found: ' + label);
        button.click();
      };

      document.querySelector('a[href="#step-4"]').click();
      const futureStepBlocked = activeStep() === '#step-1';
      click('Next');
      const requiredFirstBlocked = activeStep() === '#step-1' &&
        document.getElementById('wizard-first').getAttribute('aria-invalid') === 'true';
      document.getElementById('wizard-first').value = 'Ada';
      click('Next');
      const advancedToAccount = activeStep() === '#step-2';

      document.getElementById('exampleFormControlInput1').value = 'invalid-email';
      document.getElementById('exampleInputPassword1').value = 'secret';
      document.getElementById('exampleInputcPassword1').value = 'different';
      click('Next');
      const invalidEmailBlocked = activeStep() === '#step-2' &&
        document.getElementById('exampleFormControlInput1').getAttribute('aria-invalid') === 'true';
      document.getElementById('exampleFormControlInput1').value = 'ada@example.com';
      click('Next');
      const passwordMismatchBlocked = activeStep() === '#step-2' &&
        document.getElementById('exampleInputcPassword1').getAttribute('aria-invalid') === 'true';
      document.getElementById('exampleInputcPassword1').value = 'secret';
      document.getElementById('exampleInputcPassword1').dispatchEvent(new Event('input', { bubbles: true }));
      click('Next');
      const advancedToDetails = activeStep() === '#step-3';
      click('Next');
      const advancedToFinal = activeStep() === '#step-4';

      click('Finish');
      const messageBeforeValidFinish = document.querySelector('#wizard .msg-box');
      const finalRequiredBlocked = activeStep() === '#step-4' &&
        document.getElementById('wizard-country').getAttribute('aria-invalid') === 'true' &&
        (!messageBeforeValidFinish || !messageBeforeValidFinish.textContent.includes('Congratulation'));
      document.getElementById('wizard-country').value = 'Indonesia';
      document.getElementById('wizard-state').value = 'DI Yogyakarta';
      document.getElementById('wizard-city').value = 'Yogyakarta';
      click('Finish');
      const validFinishShowsMessage = document.querySelector('#wizard .msg-box').textContent.includes('Congratulation');

      return {
        futureStepBlocked, requiredFirstBlocked, advancedToAccount,
        invalidEmailBlocked, passwordMismatchBlocked, advancedToDetails,
        advancedToFinal, finalRequiredBlocked, validFinishShowsMessage
      };
    });
    if (smartWizardErrors.length) {
      throw new Error('SmartWizard browser regression raised errors:\\n' + smartWizardErrors.join('\\n\\n'));
    }
    if (!smartWizardValidation.futureStepBlocked ||
        !smartWizardValidation.requiredFirstBlocked ||
        !smartWizardValidation.advancedToAccount ||
        !smartWizardValidation.invalidEmailBlocked ||
        !smartWizardValidation.passwordMismatchBlocked ||
        !smartWizardValidation.advancedToDetails ||
        !smartWizardValidation.advancedToFinal ||
        !smartWizardValidation.finalRequiredBlocked ||
        !smartWizardValidation.validFinishShowsMessage) {
      throw new Error('SmartWizard validation regression failed: ' + JSON.stringify(smartWizardValidation));
    }
    await smartWizardPage.close();

    if (badLocalResponses.length) {
      throw new Error('Local asset requests failed: ' + JSON.stringify(badLocalResponses, null, 2));
    }
    if (errors.length) {
      throw new Error('Uncaught browser JavaScript errors:\n' + errors.join('\n\n'));
    }

    fs.writeFileSync(path.join(outputDir, 'browser-smoke-report.json'), JSON.stringify({
      result: 'passed',
      url: 'http://127.0.0.1:8080/index.php',
      metadata,
      interactions: { darkModeEnabled, lightModeRestored, formBuilderJQueryIsolation, wizardValidation, wizardTwoValidation, smartWizardValidation },
      localAssetFailures: badLocalResponses,
      knownDemoMissingAssets: knownMissingResponses,
      uncaughtJavaScriptErrors: errors
    }, null, 2));
    process.stdout.write('Browser smoke test passed.\n' + JSON.stringify(metadata, null, 2) + '\n');
  } catch (error) {
    const outputDir = path.join(process.cwd(), 'adminpanel-browser-artifacts');
    fs.mkdirSync(outputDir, { recursive: true });
    await page.screenshot({ path: path.join(outputDir, 'dashboard-desktop-failure.png'), fullPage: true }).catch(() => {});
    fs.writeFileSync(path.join(outputDir, 'browser-smoke-report.json'), JSON.stringify({
      result: 'failed',
      message: error.message,
      localAssetFailures: badLocalResponses,
      uncaughtJavaScriptErrors: errors
    }, null, 2));
    throw error;
  } finally {
    await browser.close();
  }
})().catch(error => {
  console.error(error.stack || error);
  process.exitCode = 1;
});
