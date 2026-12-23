import { chromium } from 'playwright';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, extname } from 'node:path';

let server, browser, url;
before(async () => {
  server = createServer(async (req,res) => {
    try {
      const path = new URL(req.url,'http://localhost').pathname;
      if (!path.startsWith('/Jafang/')) throw new Error('invalid path');
      const file = resolve('dist',path.slice(8) || 'index.html');
      if (!file.startsWith(resolve('dist') + '/')) throw new Error('invalid path');
      const mime = {'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.woff2':'font/woff2','.webmanifest':'application/manifest+json','.png':'image/png','.svg':'image/svg+xml'};
      res.setHeader('content-type',mime[extname(file)] ?? 'application/octet-stream');
      res.end(await readFile(file));
    } catch { res.statusCode = 404; res.end('not found'); }
  });
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  url = process.env.JAFANG_TEST_URL || 'http://127.0.0.1:' + server.address().port + '/Jafang/';
  browser = await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE || undefined,args:['--no-sandbox']});
});
after(async () => { await browser?.close(); server?.close(); });
async function ready(page) {
  await page.goto(url); await page.locator('#download').waitFor({state:'hidden',timeout:30000});
  assert.equal(await page.locator('#retry').isVisible(),false);
  assert.equal(await page.locator('#status').isVisible(),false);
}
test('real dictionary: desktop input, exact suffix, drag, keyboard, filters, copy and theme',async () => {
  const context = await browser.newContext({viewport:{width:1100,height:950},permissions:['clipboard-read','clipboard-write']});
  const page = await context.newPage(); const errors = []; page.on('pageerror', e => errors.push(e.message));
  try {
    await ready(page);
    assert.equal(await page.locator('html').getAttribute('data-theme'),'dark');
    await page.locator('#word').fill('مُرد');
    assert.equal(await page.locator('#pronunciation').textContent(),'mord');
    assert.match(await page.locator('#count').textContent(),/۸۹/);
    const slider = page.getByRole('slider');
    assert.equal(await slider.getAttribute('aria-valuenow'),'3');
    const rect = await page.locator('#track').boundingBox(), handle = await slider.boundingBox();
    await page.mouse.move(handle.x+handle.width/2,handle.y+handle.height-7);
    await page.mouse.down(); await page.mouse.move(rect.x+rect.width/2,handle.y+handle.height-7,{steps:5}); await page.mouse.up();
    assert.equal(await slider.getAttribute('aria-valuenow'),'2');
    assert.match(await page.locator('#count').textContent(),/۳۸۹/);
    await slider.press('ArrowRight'); assert.equal(await slider.getAttribute('aria-valuenow'),'3');
    await page.locator('.vowel-menu').first().click();
    await page.locator('#menu button').filter({hasText:'mard'}).click();
    assert.equal(await page.locator('#pronunciation').textContent(),'mard');
    assert.match(await page.locator('#word').inputValue(),/َ/);
    assert.equal(await slider.getAttribute('aria-valuenow'),'3');
    await page.locator('#word').fill('مُرد'); assert.equal(await page.locator('#pronunciation').textContent(),'mord');
    await page.locator('#length').selectOption('3');
    assert.ok(await page.locator('.result-card').count() < 60);
    await page.locator('#diacritics').check();
    const first = page.locator('.result-word').first(); const display = (await first.getAttribute('aria-label')).slice(4);
    await first.click(); assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),display);
    await page.locator('#copy-all').click(); const clipboard = await page.evaluate(()=>navigator.clipboard.readText()); assert.ok(clipboard.includes(display));
    await page.locator('#length').selectOption(''); await page.locator('#diacritics').uncheck();
    await page.locator('#next').click(); assert.match(await page.locator('#page').textContent(),/۲ از ۲/);
    await page.locator('#previous').click();
    await page.locator('#theme').click(); const theme = await page.locator('html').getAttribute('data-theme');
    await page.reload(); assert.equal(await page.locator('html').getAttribute('data-theme'),theme);
    await page.locator('#word').fill('مِرد'); await page.locator('#status').filter({hasText:'وجود ندارد'}).waitFor(); assert.equal(await page.locator('#results').isVisible(),false);
    await page.locator('#clear').click(); assert.equal(await page.locator('#word').inputValue(),'');
    assert.deepEqual(errors,[]);
  } finally { await context.close(); }
});
test('mobile touch boundary and responsive layout',async () => {
  const context = await browser.newContext({viewport:{width:375,height:812},isMobile:true,hasTouch:true,deviceScaleFactor:2});
  const page = await context.newPage();
  try {
    await ready(page); await page.locator('#word').fill('مُرد');
    const track = await page.locator('#track').boundingBox(), handle = await page.getByRole('slider').boundingBox();
    const cdp = await context.newCDPSession(page);
    const y = handle.y+handle.height-6, x = handle.x+handle.width/2;
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
    await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:track.x+track.width/4,y}]});
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    assert.equal(await page.getByRole('slider').getAttribute('aria-valuenow'),'1');
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth),true);
    await page.locator('.vowel-menu').first().tap(); await page.locator('#menu').waitFor({timeout:3000});
    await page.locator('#menu button').filter({hasText:'mard'}).tap(); assert.equal(await page.locator('#pronunciation').textContent(),'mard');
    if(process.env.JAFANG_SCREENSHOT) await page.screenshot({path:process.env.JAFANG_SCREENSHOT,fullPage:false});
  } finally { await context.close(); }
});
test('dictionary fetch failure is recoverable',async () => {
  const page = await browser.newPage();
  try {
    await page.route('**/dictionary/manifest.json',r=>r.abort());
    await page.goto(url); await page.locator('#retry').waitFor();
    await page.locator('#word').fill('مُرد');
    await page.unroute('**/dictionary/manifest.json');
    await page.locator('#retry').click();
    await page.locator('#results').waitFor({timeout:30000});
    assert.equal(await page.locator('#pronunciation').textContent(),'mord');
  } finally { await page.close(); }
});

test('PWA: validated dictionary and complete shell survive closing page and going offline',async () => {
  const context = await browser.newContext({colorScheme:'light'});
  let page = await context.newPage();
  try {
    await ready(page);
    await page.evaluate(()=>navigator.serviceWorker.ready);
    await page.waitForFunction(async()=>!!(await (await caches.open('jafang-dictionary-v1')).match(new URL('dictionary/manifest.json',location.href))));
    assert.equal(await page.locator('html').getAttribute('data-theme'),'dark');
    await page.close();
    await context.setOffline(true);
    page = await context.newPage();
    await ready(page);
    await page.locator('#word').fill('مُرد');
    assert.equal(await page.locator('#pronunciation').textContent(),'mord');
    assert.match(await page.locator('#count').textContent(),/۸۹/);
    await page.getByRole('slider').press('ArrowLeft');
    assert.match(await page.locator('#count').textContent(),/۳۸۹/);
    await page.locator('#length').selectOption('3');
    assert.ok(await page.locator('.result-card').count()<60);
    assert.equal(await page.evaluate(()=>navigator.serviceWorker.controller!==null),true);
  } finally { await context.close(); }
});

test('v0.3: dynamic length floor, independent meter filters and live wordmark', async()=>{
  const page=await browser.newPage({viewport:{width:1100,height:950}});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  try {
    await ready(page);
    await page.locator('#wordmark[data-eye-count="3"].enhanced').waitFor({timeout:10000});
    const logo=page.locator('#wordmark canvas');
    const before=await logo.evaluate(c=>c.toDataURL());
    const rect=await logo.boundingBox();await page.mouse.move(rect.x+rect.width*.8,rect.y+10);
    await page.waitForFunction(before=>document.querySelector('#wordmark canvas').toDataURL()!==before,before);
    await page.locator('#word').fill('کمال');
    const slider=page.getByRole('slider');await slider.press('ArrowLeft');
    assert.equal(await page.locator('#length option').nth(1).getAttribute('value'),'3');
    await page.locator('#meter').selectOption('count');
    assert.ok(await page.locator('.result-word').filter({hasText:'یخچال'}).count());
    await page.locator('#meter').selectOption('weight');
    assert.equal(await page.locator('.result-word').filter({hasText:'یخچال'}).count(),0);
    assert.ok(await page.locator('.result-word').filter({hasText:'جمال'}).count());
    await page.locator('#length').selectOption('3');
    await slider.press('End');
    assert.equal(await page.locator('#length').inputValue(),'5');
    await page.locator('#word').fill('جفنگ');
    assert.equal(await page.locator('#meter').inputValue(),'weight');
    assert.equal(await page.locator('#length').inputValue(),'5');
    const left=await page.locator('#pronunciation-heading').boundingBox(),right=await page.locator('.word-heading label').boundingBox();
    assert.ok(left.x<right.x);
    assert.equal(await page.locator('#download').isVisible(),false);
    assert.deepEqual(errors,[]);
  } finally {await page.close();}
});
