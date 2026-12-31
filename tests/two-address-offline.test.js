import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const origin = 'https://test.invalid';
const legacy = readFileSync(new URL('../app/sw.js', import.meta.url), 'utf8');
const canonical = readFileSync(new URL('./fixtures/canonical.sw.txt', import.meta.url), 'utf8');
const original = readFileSync(new URL('./fixtures/legacy-original.sw.txt', import.meta.url), 'utf8');

async function activate(source, path, build, storage) {
  const scope = origin + path, handlers = {};
  const cache = (key) => storage.get(key);
  const self = { registration: { scope }, location: new URL(scope + 'sw.js'),
    addEventListener: (name, handler) => { handlers[name] = handler; },
    skipWaiting: async () => {}, clients: { claim: async () => {} } };
  const caches = {
    keys: async () => [...storage.keys()],
    delete: async (key) => storage.delete(key),
    open: async (key) => {
      if (!storage.has(key)) storage.set(key,new Map());
      return {
        addAll: async (requests) => { for (const req of requests) cache(key).set(req.url,'cached asset'); },
        match: async (url) => cache(key).get(url),
      };
    }
  };
  vm.runInNewContext(source.replaceAll('__BUILD__',build), {
    self, caches, URL,
    Request: class { constructor(path) { this.url = new URL(path,scope).href; } },
    fetch: async () => { throw new Error('offline'); },
    Response: { error: () => 'offline miss' }
  });
  for (const name of ['install','activate']) {
    let promise;
    handlers[name]({waitUntil: (p) => { promise = p; }});
    await promise;
  }
  return async (path='') => {
    let promise;
    handlers.fetch({request:{method:'GET',url:scope+path,mode:path?'same-origin':'navigate'},respondWith:p=>{promise=p;}});
    return await promise;
  };
}
const fakeHabit = JSON.stringify({name:'Fictional habit',completed:true});
const canon = 'lebenswerk-cache:'+origin+'/lebenswerk/:30c8d5f';
function fixture() { return new Map([['unrelated-app',new Map()],['tagwerk-aaaaaaa',new Map()],['tagwerk-not-our-build',new Map()]]); }

test('original reproduces canonical offline-shell eviction', async () => {
  const store = fixture();
  const newOffline = await activate(canonical,'/lebenswerk/','30c8d5f',store);
  assert.equal(await newOffline(),'cached asset');
  await activate(original,'/tagwerk/','f0d054d',store);
  assert.equal(store.has(canon),false);
  assert.equal(await newOffline(),'offline miss');
});

for (const order of ['legacy-first','canonical-first']) {
  test('isolated cleanup preserves both offline shells: '+order,async()=>{
    const store=fixture();
    const habit=new Map([['tagwerk:data:v2',fakeHabit]]);
    let oldOffline,newOffline;
    const activateOld=async()=>{oldOffline=await activate(legacy,'/tagwerk/','f0d054d',store);};
    const activateNew=async()=>{newOffline=await activate(canonical,'/lebenswerk/','30c8d5f',store);};
    if(order==='legacy-first'){await activateOld();await activateNew();}
    else {await activateNew();await activateOld();}
    assert.equal(store.has('tagwerk-aaaaaaa'),false);
    assert.equal(store.has('tagwerk-not-our-build'),true);
    assert.equal(store.has('unrelated-app'),true);
    for (const offline of [oldOffline,newOffline]) {
      assert.equal(await offline(),'cached asset');
      assert.equal(await offline('js/app.js'),'cached asset');
      assert.equal(await offline('css/app.css'),'cached asset');
    }
    assert.equal(habit.get('tagwerk:data:v2'),fakeHabit);
  });
}
