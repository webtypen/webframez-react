const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const {spawnSync} = require('node:child_process');
const {Readable} = require('node:stream');

test('v2 sends one tree for navigation and errors; v1 stays compatible; initial hydration uses v2', async t => {
    if (!process.execArgv.includes('--conditions=react-server')) {
        const child = spawnSync(process.execPath, ['--conditions=react-server', '--test', __filename], {env: {...process.env, NODE_TEST_CONTEXT:undefined, NODE_ENV:'production'}, encoding:'utf8', timeout:20000});
        assert.equal(child.status, 0, child.stdout + child.stderr);
        assert.match(child.stdout, /TRANSPORT_VERIFIED/);
        return;
    }
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'website-transport-'));
    const pages = path.join(root, 'pages');
    fs.mkdirSync(pages);
    fs.symlinkSync(path.resolve(__dirname, '../node_modules'), path.join(root, 'node_modules'), 'dir');
    fs.writeFileSync(path.join(pages, 'index.js'), 'exports.default = () => "public-page";');
    fs.mkdirSync(path.join(pages,'denied'));
    fs.mkdirSync(path.join(pages,'broken'));
    fs.writeFileSync(path.join(pages, 'denied/index.js'), 'exports.default = ({abort}) => abort({status:403});');
    fs.writeFileSync(path.join(pages, 'broken/index.js'), 'exports.default = () => { throw new Error("PRIVATE_SENTINEL"); };');
    fs.writeFileSync(path.join(pages, 'errors.js'), 'exports.default = ({statusCode,message}) => `${statusCode}:${message}`;');
    fs.writeFileSync(path.join(root, 'react-client-manifest.json'), '{}');
    const {createNodeRequestHandler} = require('../dist/http.cjs');
    const {createFromNodeStream} = require('react-server-dom-webpack/client.node');
    const handler = createNodeRequestHandler({distRootDir:root, pagesDir:pages, liveReloadPath:false, onError:() => true});
    const server = http.createServer((req,res) => handler(req,res).catch(error=>{res.statusCode=500;res.end('fixture failed');}));
    await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
    t.after(async()=>{ process.emit('SIGTERM'); await new Promise(resolve=>server.close(resolve)); fs.rmSync(root,{recursive:true,force:true}); });
    const base = `http://127.0.0.1:${server.address().port}`;
    for (const route of ['/', '/denied', '/broken']) {
        for (const version of [1,2]) {
            const response = await fetch(base+'/rsc?path='+encodeURIComponent(route), {headers:{'X-Webframez-RSC-Version':String(version)}});
            const text = await response.text();
            assert.doesNotMatch(text, /PRIVATE_SENTINEL/);
            assert.equal(response.status, route==='/'?200:route==='/denied'?403:500);
            const payload = await createFromNodeStream(Readable.from([text]), {moduleMap:{},serverModuleMap:null,moduleLoading:null});
            assert.ok(payload.model);
            if(version===2){ assert.equal(payload.version,2); assert.equal(payload.format,'model'); assert.equal('contextModel' in payload,false); assert.equal('pageModel' in payload,false); }
            else { assert.ok('pageModel' in payload); }
            assert.match(response.headers.get('vary'), /X-Webframez-RSC-Version/);
        }
    }
    const html = await (await fetch(base)).text();
    assert.match(html, /public-page/);
    assert.match(html, /\\"version\\":2/);
    assert.doesNotMatch(html, /contextModel|pageModel|PRIVATE_SENTINEL/);

    fs.mkdirSync(path.join(pages, 'added'));
    fs.writeFileSync(path.join(pages, 'added/index.js'), 'exports.default = () => "added-page";');
    fs.writeFileSync(path.join(root, 'react-client-manifest.json'), '{ }');
    assert.match(await (await fetch(base + '/added')).text(), /added-page/);
    assert.match(await (await fetch(base + '/rsc?path=/added')).text(), /added-page/);

    console.log('TRANSPORT_VERIFIED');
});
