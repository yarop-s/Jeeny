const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { createProductionServer } = require('./serve');

test('production web/native contracts remain isolated', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'terrainfit-host-'));
  const nativeRoot = path.join(root, 'native');
  const webRoot = path.join(root, 'web');
  const put = (dir, name, body) => {
    const file = path.join(dir, name);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, body);
  };
  put(webRoot, 'index.html', '<html>TerrainFit web</html>');
  put(webRoot, '+not-found.html', '<html>Not found</html>');
  put(webRoot, 'route.html', '<html>Exported route</html>');
  put(webRoot, '_expo/static/js/web/entry.js', 'web-bundle');
  put(webRoot, 'assets/font.ttf', 'font');
  for (const platform of ['ios', 'android']) {
    put(nativeRoot, `${platform}/manifest.json`, JSON.stringify({
      launchAsset: { url: `/123-456/_expo/static/js/${platform}/bundle.js` },
      assets: [{ url: '/123-456/_expo/static/js/assets/logo.png' }],
    }));
    put(nativeRoot, `123-456/_expo/static/js/${platform}/bundle.js`, `${platform}-bundle`);
  }
  put(nativeRoot, '123-456/_expo/static/js/assets/logo.png', 'native-logo');
  const server = createProductionServer({ nativeRoot, webRoot, basePath: '/' });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => { server.close(); fs.rmSync(root, { recursive: true, force: true }); });
  const url = `http://127.0.0.1:${server.address().port}`;
  const request = (p, opts) => fetch(url + p, opts);
  assert.match(await (await request('/')).text(), /TerrainFit web/);
  for (const platform of ['ios', 'android']) {
    for (const p of ['/', '/manifest']) {
      const response = await request(p, { headers: { 'expo-platform': platform } });
      assert.equal(response.headers.get('expo-protocol-version'), '1');
      const manifest = await response.json();
      assert.equal(await (await request(manifest.launchAsset.url)).text(), `${platform}-bundle`);
      assert.equal(await (await request(manifest.assets[0].url)).text(), 'native-logo');
    }
  }
  for (const p of ['/api', '/api/healthz', '/terrainfit-pitch/', '/__mockup',
    '/manifest', '/ios/no-file', '/123-456/_expo/static/js/ios/missing.js',
    '/_expo/missing', '/assets/missing', '/missing.js', '/missing.css', '/missing.png']) {
    const r = await request(p, { headers: { accept: 'text/html' } });
    assert.equal(r.status, 404, p);
    assert.doesNotMatch(await r.text(), /<html>/, p);
  }
  const notFound = await request('/unknown', { headers: { accept: 'text/html' } });
  assert.equal(notFound.status, 404);
  assert.match(await notFound.text(), /Not found/);
  assert.equal((await request('/route')).status, 200);
  assert.equal((await request('/route/')).status, 200);
  assert.match((await request('/_expo/static/js/web/entry.js')).headers.get('content-type'), /javascript/);
  assert.equal((await request('/assets/font.ttf')).headers.get('content-type'), 'font/ttf');
  for (const p of ['/', '/manifest', '/missing.js']) {
    const headers = p === '/manifest' ? { 'expo-platform': 'ios' } : {};
    const get = await request(p, { headers });
    const head = await request(p, { headers, method: 'HEAD' });
    assert.equal(head.status, get.status);
    assert.equal(head.headers.get('content-length'), get.headers.get('content-length'));
    assert.equal(await head.text(), '');
  }
  assert.equal((await request('/', { method: 'POST' })).status, 405);
  for (const p of ['/%ZZ', '/%00', '/a%5cb', '/%2e%2e%2foutside']) assert.equal((await request(p)).status, 400, p);
  put(root, 'secret.txt', 'secret');
  fs.symlinkSync(path.join(root, 'secret.txt'), path.join(webRoot, 'escape.txt'));
  assert.equal((await request('/escape.txt')).status, 404);
  put(nativeRoot, 'index.html', 'collision');
  assert.throws(() => createProductionServer({ nativeRoot, webRoot }), /collision/);
  assert.throws(() => createProductionServer({ webRoot: path.join(root, 'missing') }), /web build missing/);
});

test('browser base path uses segment boundaries; native root URLs survive', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'terrainfit-prefix-'));
  const webRoot = path.join(root, 'web');
  const nativeRoot = path.join(root, 'native');
  fs.mkdirSync(webRoot); fs.mkdirSync(nativeRoot);
  fs.writeFileSync(path.join(webRoot, 'index.html'), 'web');
  fs.writeFileSync(path.join(nativeRoot, 'native.js'), 'native');
  const server = createProductionServer({ webRoot, nativeRoot, basePath: '/mobile' });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => { server.close(); fs.rmSync(root, { recursive: true, force: true }); });
  const url = `http://127.0.0.1:${server.address().port}`;
  for (const p of ['/mobile', '/mobile/']) assert.equal(await (await fetch(url + p)).text(), 'web');
  assert.equal((await fetch(url + '/mobile-other')).status, 404);
  assert.equal(await (await fetch(url + '/native.js')).text(), 'native');
});
