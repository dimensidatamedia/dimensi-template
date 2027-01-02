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
      interactions: { darkModeEnabled, lightModeRestored },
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
