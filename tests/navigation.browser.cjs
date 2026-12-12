// Run with WEBFRAMEZ_BROWSER_DRIVER pointing at an installed Puppeteer package.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const {fork} = require('node:child_process');
const webpack = require('webpack');
const puppeteer = require(process.env.WEBFRAMEZ_BROWSER_DRIVER || 'puppeteer');

(async () => {
    const pkg = path.resolve(__dirname, '..');
    const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'website-navigation-')));
    const pages = path.join(root, 'pages'), out = path.join(root, 'assets');
    fs.mkdirSync(pages); fs.mkdirSync(out);
    fs.mkdirSync(path.join(root,'node_modules'));
    for (const entry of fs.readdirSync(path.join(pkg,'node_modules'))) {
        if (entry.startsWith('@')) {
            fs.mkdirSync(path.join(root,'node_modules',entry));
            for(const name of fs.readdirSync(path.join(pkg,'node_modules',entry))) fs.symlinkSync(path.join(pkg,'node_modules',entry,name),path.join(root,'node_modules',entry,name),'dir');
        } else fs.symlinkSync(path.join(pkg,'node_modules',entry),path.join(root,'node_modules',entry),'dir');
    }
    fs.symlinkSync(pkg,path.join(root,'node_modules/@webtypen/webframez-react'),'dir');
    fs.writeFileSync(path.join(root,'package.json'),'{"private":true}');
    const clientPath = path.join(pkg,'dist/client.js');
    const navPath = path.join(pkg,'dist/navigation.js');
    const routerPath = path.join(pkg,'dist/router.cjs');
    fs.writeFileSync(path.join(root,'entry.js'),`import {mountWebframezClient} from ${JSON.stringify(clientPath)}; mountWebframezClient();`);
    fs.writeFileSync(path.join(pages,'LayoutClient.js'),`"use client";
const React = require('react');
const {useRouter} = require(${JSON.stringify(clientPath.replace(/\.js$/, ".cjs"))});
const {Link} = require(${JSON.stringify(navPath.replace(/\.js$/, ".cjs"))});
exports.default = function Layout({children}) {
 const router=useRouter();
 React.useEffect(()=>{window.mounts=(window.mounts||0)+1;window.testRouter=router;},[]);
 return React.createElement('main',null,
  React.createElement('input',{id:'layout-input',defaultValue:''}),
  React.createElement(Link,{id:'fragment',to:'#layout-input',prefetch:'intent'},'Jump to field'),
  React.createElement(Link,{id:'query',to:'?next=/a?x=3#t#2',prefetch:'intent'},'Nested URL'),
  React.createElement(Link,{id:'with-path',to:'/two?next=/a?x=3#t#2'},'Complete path'),
  ...['/','/two','/slow','/denied','/broken','/redirect'].map(href=>React.createElement(Link,{key:href,to:href,id:'link-'+href.slice(1),prefetch:href==='/two'?'intent':false},href||'home')),
  React.createElement('button',{id:'refresh',onClick:()=>router.refresh()},'Refresh'),
  React.createElement('button',{id:'context',onClick:()=>router.refreshContext()},'Context'),
  children);
};`);
    fs.writeFileSync(path.join(pages,'layout.js'),`const React=require('react');const {RouteChildren}=require(${JSON.stringify(routerPath)});const Layout=require('./LayoutClient').default;
exports.Head=()=>({scripts:[{async:true,defer:true,content:'window.executions=(window.executions||0)+1'}]});
exports.default=({searchParams})=>React.createElement(Layout,{key:searchParams.account||'a'},React.createElement(RouteChildren));`);
    for(const name of ['two','slow','denied','broken','redirect','chunk'])fs.mkdirSync(path.join(pages,name));
    for (const name of ['index','two','slow']) fs.writeFileSync(path.join(pages,name==='index'?'index.js':name+'/index.js'), `const React=require('react');exports.Data=async()=>{${name==='slow'?'await new Promise(r=>setTimeout(r,500));':''}};exports.default=()=>React.createElement('h1',null,${JSON.stringify(name)});`);
    fs.appendFileSync(path.join(pages,'two/index.js'), 'exports.prefetch=true;');
    fs.writeFileSync(path.join(pages,'denied/index.js'),'exports.default=({abort})=>abort({status:403});');
    fs.writeFileSync(path.join(pages,'broken/index.js'),'exports.default=()=>{throw new Error("PRIVATE_SENTINEL")};');
    fs.writeFileSync(path.join(pages,'errors.js'),'const React=require("react");exports.default=({statusCode})=>React.createElement("h1",null,"Error "+statusCode);');
    fs.writeFileSync(path.join(pages,'redirect/index.js'),`const React=require('react');const {Redirect}=require(${JSON.stringify(navPath.replace(/\.js$/, ".cjs"))});exports.default=()=>React.createElement(Redirect,{to:'/two'});`);
    fs.writeFileSync(path.join(pages,'MissingClient.js'), '"use client";const React=require("react");exports.default=()=>React.createElement("h1",null,"Recovered chunk");');
    fs.writeFileSync(path.join(pages,'chunk/index.js'), 'const React=require("react");const Component=require("../MissingClient").default;exports.default=()=>React.createElement(Component);');
    const previousCwd=process.cwd();process.chdir(root);
    Object.assign(process.env,{NODE_ENV:'production',WEBFRAMEZ_REACT_PAGES_DIR:pages,WEBFRAMEZ_REACT_DIST_ROOT_DIR:out,WEBFRAMEZ_REACT_CLIENT_ENTRY:path.join(root,'entry.js'),WEBFRAMEZ_REACT_STATS_FILE:path.join(root,'stats.json')});
    const config = require(path.join(pkg,'defaults/webpack.client.cjs'));
    const compiler=webpack({...config,cache:false,resolve:{...config.resolve,alias:{...config.resolve.alias,[clientPath.replace(/\.js$/, ".cjs")]:clientPath,[navPath.replace(/\.js$/, ".cjs")]:navPath}},module:{rules:[]}});
    await new Promise((resolve,reject)=>compiler.run((error,stats)=>error||stats.hasErrors()?reject(error||new Error(stats.toString({all:false,errors:true}))):resolve()));
    await new Promise(resolve=>compiler.close(resolve));process.chdir(previousCwd);
    fs.writeFileSync(path.join(root,'server.cjs'),`require(${JSON.stringify(path.join(pkg,'register.cjs'))});const http=require('node:http');const {createNodeRequestHandler}=require(${JSON.stringify(path.join(pkg,'dist/http.cjs'))});const handler=createNodeRequestHandler({distRootDir:${JSON.stringify(out)},pagesDir:${JSON.stringify(pages)},streaming:process.env.WEBFRAMEZ_TEST_STREAMING==="1",liveReloadPath:false,onError:()=>true});const server=http.createServer((req,res)=>handler(req,res).catch(e=>{console.error(e);res.statusCode=500;res.end('failed')}));server.listen(0,'127.0.0.1',()=>process.send(server.address().port));`);
    let browser,server;
    try {
        server=fork(path.join(root,'server.cjs'),[],{cwd:root,execArgv:['--conditions=react-server'],env:{...process.env,NODE_ENV:'production'},stdio:['ignore','pipe','pipe','ipc']});
        server.stderr.on('data',data=>process.stderr.write(data));
        const port=await new Promise((resolve,reject)=>{server.once('message',resolve);server.once('exit',code=>reject(new Error('server exit '+code)));});
        browser=await puppeteer.launch({headless:"new",executablePath:process.env.PUPPETEER_EXECUTABLE_PATH,args:['--no-sandbox']});
        const page=await browser.newPage();const errors=[];const requests=[];
        page.on('pageerror',error=>{errors.push(String(error));console.error('BROWSER',String(error));});page.on('console',message=>{if(message.type()==='error')console.error(message.text())});page.on('request',req=>requests.push(req.url()));page.on('response',response=>{if(response.status()>=400)console.log('HTTP',response.status(),response.url())});
        console.log('STEP initial');await page.goto(`http://127.0.0.1:${port}/`);await page.waitForFunction(()=>window.mounts===1);
        assert.equal(await page.$eval('h1',el=>el.textContent),'index');
        assert.equal(await page.evaluate(() => window.executions), 1, 'Hydration preserves the existing script');
        assert.equal(await page.$eval('#with-path', el => el.getAttribute('href')), '/two?next=/a?x=3#t#2');
        const nativeClicks = await page.$eval('#link-two', link => {
            const prevented = [];
            for (const options of [{ ctrlKey: true }, { metaKey: true }, { shiftKey: true }, { button: 1 }]) {
                document.addEventListener('click', event => {
                    prevented.push(event.defaultPrevented);
                    event.preventDefault();
                }, { once: true });
                link.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, ...options }));
            }
            return prevented;
        });
        assert.deepEqual(nativeClicks, [false, false, false, false]);
        await page.type('#layout-input','keep me');
        const countFlights = () => requests.filter(url => url.includes('/rsc?')).length;
        const beforeIntent = countFlights();
        const intent = page.waitForResponse(response => response.request().headers()['x-webframez-prefetch'] === 'intent');
        await page.hover('#link-two');
        assert.equal((await intent).headers()['x-webframez-prefetch'], 'public');
        assert.equal(await page.$eval('h1', el => el.textContent), 'index');
        assert.equal(await page.$eval('#root', el => el.hasAttribute('aria-busy')), false);
        console.log('STEP link');await page.click('#link-two');await page.waitForFunction(()=>document.querySelector('h1')?.textContent==='two');
        assert.equal(countFlights(), beforeIntent + 1, 'Hover, focus and click share the same public response');
        console.log('STEP refresh');for (const id of ['refresh','context']) {await page.click('#'+id);await page.waitForFunction(()=>!document.getElementById('root').hasAttribute('aria-busy'));}
        assert.equal(await page.$eval('#layout-input',el=>el.value),'keep me');assert.equal(await page.evaluate(()=>window.mounts),1);
        console.log('STEP back');await page.goBack();await page.waitForFunction(()=>document.querySelector('h1')?.textContent==='index');
        await page.goForward();await page.waitForFunction(()=>document.querySelector('h1')?.textContent==='two');
        const beforeFragment = countFlights();
        await page.click('#fragment');
        await page.waitForFunction(() => location.hash === '#layout-input');
        assert.equal(new URL(page.url()).pathname, '/two');
        await page.goBack();
        await page.waitForFunction(() => location.hash === '');
        await page.focus('#query');
        await page.keyboard.press('Enter');
        await page.waitForFunction(() => location.search === '?next=/a?x=3' && location.hash === '#t#2');
        assert.equal(new URL(page.url()).pathname, '/two');
        assert.equal(countFlights(), beforeFragment + 1, 'Only the changed query triggers a request');
        assert.equal(await page.evaluate(() => window.executions), 1, 'Navigation preserves async and defer scripts');
        const beforeMutation = countFlights();
        const speculative = page.waitForResponse(response => response.request().headers()['x-webframez-prefetch'] === 'intent');
        await page.focus('#link-two');
        assert.equal((await speculative).headers()['x-webframez-prefetch'], 'public');
        await page.evaluate(() => {
            const form = document.body.appendChild(document.createElement('form'));
            form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
            form.remove();
        });
        const fresh = page.waitForRequest(request => request.url().includes('/rsc?'));
        await page.keyboard.press('Enter');
        assert.equal((await fresh).headers()['x-webframez-prefetch'], undefined);
        await page.waitForFunction(() => location.pathname === '/two' && !location.search);
        assert.equal(countFlights(), beforeMutation + 2, 'Form submission invalidates the prefetched response');
        await page.evaluate(()=>{window.testRouter.push('/slow');setTimeout(()=>window.testRouter.push('/'),30);});
        await page.waitForFunction(()=>document.querySelector('h1')?.textContent==='index');
        await new Promise(resolve=>setTimeout(resolve,700));assert.equal(await page.$eval('h1',el=>el.textContent),'index');
        console.log('STEP errors');for (const [route,heading] of [['/denied','Error 403'],['/broken','Error 500'],['/redirect','two']]) {await page.evaluate(route=>window.testRouter.push(route),route);await page.waitForFunction(heading=>document.querySelector('h1')?.textContent===heading,{},heading);}
        assert.equal(await page.$eval('#layout-input',el=>el.value),'keep me');assert.equal(await page.evaluate(()=>window.mounts),1);
        await page.evaluate(()=>window.testRouter.push('/?account=b'));await page.waitForFunction(()=>window.mounts===2);
        assert.equal(await page.$eval('#layout-input',el=>el.value),'');
        assert.deepEqual(errors,[]);
        assert.equal(requests.filter(url=>url.includes('/assets/chunks/')).length,new Set(requests.filter(url=>url.includes('/assets/chunks/'))).size);
        const manifest=JSON.parse(fs.readFileSync(path.join(out,'react-client-manifest.json'),'utf8'));
        const chunkFile=manifest['./pages/MissingClient.js'].chunks.filter((_,i)=>i%2===1).at(-1);
        let blocked=false;
        await page.setRequestInterception(true);
        page.on('request',req=>{
            if(!blocked && req.url().endsWith(chunkFile)){blocked=true;return req.abort();}
            req.continue();
        });
        await page.evaluate(()=>window.testRouter.push('/chunk'));
        await page.waitForFunction(()=>document.querySelector('h1')?.textContent==='Recovered chunk');
        assert.equal(blocked,true);
        assert.equal(await page.evaluate(()=>window.mounts),1,'Missing chunk triggers a fresh document once');
        console.log('PASS missing chunk recovery');
        console.log('PASS hydration, persistent layouts/forms, refresh/context, back/forward, rapid navigation, 403/500, redirects, authorization reset, shared chunks');
        if(process.env.WEBFRAMEZ_BROWSER_ARTIFACTS)fs.cpSync(root,process.env.WEBFRAMEZ_BROWSER_ARTIFACTS,{recursive:true,filter:source=>!source.includes('node_modules')});
    } finally {if(browser)await browser.close();if(server){server.kill('SIGKILL');}fs.rmSync(root,{recursive:true,force:true});}
})().catch(error=>{console.error(error);process.exitCode=1;});
