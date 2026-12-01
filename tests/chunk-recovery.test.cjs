const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const {transformSync} = require('esbuild');
const source = fs.readFileSync(require('node:path').join(__dirname,'../src/chunk-recovery.ts'),'utf8');

test('missing chunks reload once per build/URL; blocked storage and ordinary errors never loop', () => {
    const values = new Map(); let reloads = 0;
    const window = {__WEBFRAMEZ_REACT_BUILD_ID:'build-a',location:{pathname:'/shop',search:'',reload(){reloads++;}},sessionStorage:{getItem:key=>values.get(key),setItem:(key,value)=>values.set(key,value)}};
    const module = {exports:{}};
    vm.runInNewContext(transformSync(source,{loader:'ts',format:'cjs'}).code,{window,exports:module.exports,module});
    const recover = module.exports.recoverClientChunk;
    const error = Object.assign(new Error('Loading chunk 42 failed'),{name:'ChunkLoadError'});
    assert.equal(recover(error),true);assert.equal(recover(error),false);assert.equal(reloads,1);
    window.__WEBFRAMEZ_REACT_BUILD_ID='build-b';assert.equal(recover(error),true);
    assert.equal(recover(new Error('private application error')),false);
    window.sessionStorage.getItem=()=>{throw new Error('blocked')};assert.equal(recover(error),false);assert.equal(reloads,2);
});
