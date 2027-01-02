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
      interactions: { darkModeEnabled, lightModeRestored, formBuilderJQueryIsolation, wizardValidation },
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
