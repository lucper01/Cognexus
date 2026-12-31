const {chromium}=require('playwright'),assert=require('node:assert/strict');
(async()=>{
const browser=await chromium.launch({args:['--no-sandbox','--disable-webgl']});
try{for(const width of [390,320,768,1340]){
 const page=await browser.newPage({viewport:{width,height:width>500?960:844},hasTouch:width<1000,isMobile:width<600,serviceWorkers:'allow'});
 const errors=[];page.on('pageerror',e=>{errors.push(e.message);console.log(e)});page.on('dialog',async d=>{console.log(d.message());errors.push(d.message());await d.dismiss()});
 await page.route('https://**',r=>r.abort());page.setDefaultTimeout(4000);
 await page.goto('http://127.0.0.1:8765/?secret=hidden#test');await page.waitForSelector('#cxTitle h2');
 const click=a=>page.locator('[data-a='+a+']').first().click();
 const nav=async a=>{if(width<600)await click('menu');await page.locator('#cxNav [data-a='+a+']').click()};
 await nav('gallery');await page.waitForSelector('.cxChoice');await page.screenshot({path:'/tmp/p'+width+'.png'});
 for(let i=8;i<14;i++){await page.click('.cxChoice[data-v="'+i+'"]');console.log(width,await page.innerText('#cxTitle'));await nav('gallery')}
 await page.click('#cxDialog [data-a=close]');await nav('share');assert.equal(await page.inputValue('#cxAddress'),'https://github.com/lucper01/Cognexus/tree/cognexus-10-beta');await page.click('#cxDialog [data-a=close]');
 await nav('start');await page.fill('#cxPaste','Jazz | musique, improvisation\nThéâtre | improvisation\nOpéra | musique, théâtre\n東京の庭 | 植物\n植物園 | 植物\nJazz | musique, improvisation');
 await click('checkPaste');await click('appendMap');await page.waitForSelector('#cxTitle h2');console.log(await page.innerText('#cxTitle'));await page.reload();await page.waitForSelector('#cxTitle h2');assert.match(await page.innerText('#cxTitle'),/5 (articles|références|éléments)/);
 await nav('lab');await page.click('[data-l=tab][data-id="5"]');await page.fill('#labQuery','arts');await page.click('[data-l=rule]');await page.waitForSelector('[data-l=poll]');await page.click('[data-l=close]');
 await page.waitForFunction(()=>!!navigator.serviceWorker.controller,null,{timeout:30000});await page.goto('http://127.0.0.1:8765/');await page.waitForFunction(()=>!!navigator.serviceWorker.controller);await page.context().setOffline(true);await page.goto('http://127.0.0.1:8765/');await page.waitForSelector('#cxTitle h2');await nav('gallery');assert.equal(await page.locator('.cxChoice').count(),6);
 assert.deepEqual(errors,[]);await page.close();
}}finally{await browser.close()}
})();
