/**
 * Dual production host. Native URLs remain relative to static-build; browser
 * files come only from dist-web. No SPA fallback for assets or sibling services.
 * The original Expo Go landing template is retained, but is not a web fallback.
 */
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.gif': 'image/gif', '.webp': 'image/webp', '.avif': 'image/avif',
  '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.woff': 'font/woff',
  '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.otf': 'font/otf',
  '.map': 'application/json', '.wasm': 'application/wasm',
};
const projectRoot = path.resolve(__dirname, '..');

function fileAt(root, relative) {
  const candidate = path.resolve(root, '.' + relative);
  if (!candidate.startsWith(root + path.sep)) return null;
  try {
    // Also contain symlinks, not just ../ segments.
    const real = fs.realpathSync(candidate);
    return real.startsWith(fs.realpathSync(root) + path.sep) && fs.statSync(real).isFile() ? real : null;
  } catch { return null; }
}

function createProductionServer({
  nativeRoot = path.join(projectRoot, 'static-build'),
  webRoot = path.join(projectRoot, 'dist-web'),
  basePath = process.env.BASE_PATH || '/',
} = {}) {
  nativeRoot = path.resolve(nativeRoot);
  webRoot = path.resolve(webRoot);
  basePath = basePath.replace(/\/+$/, '');
  if (!fileAt(webRoot, '/index.html')) {
    throw new Error('Production web build missing: run pnpm --filter @workspace/mobile run build:web');
  }
  // An overlap must fail explicitly instead of silently changing native URLs
  // or letting a native file replace a browser asset.
  function checkCollisions(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) checkCollisions(full);
      else if (fileAt(nativeRoot, '/' + path.relative(webRoot, full).split(path.sep).join('/'))) {
        throw new Error(`Web/native output collision: ${path.relative(webRoot, full)}`);
      }
    }
  }
  checkCollisions(webRoot);

  return http.createServer((req, res) => {
    const send = (status, body, type = 'text/plain; charset=utf-8', extra = {}) => {
      res.writeHead(status, { 'content-type': type, 'content-length': Buffer.byteLength(body),
        'cache-control': 'no-cache', 'x-content-type-options': 'nosniff', ...extra });
      res.end(req.method === 'HEAD' ? undefined : body);
    };
    const serve = (file, status = 200, extra) => send(status, fs.readFileSync(file),
      MIME_TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream', extra);
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      return send(405, 'Method Not Allowed', undefined, { allow: 'GET, HEAD' });
    }
    let pathname;
    try {
      pathname = decodeURIComponent((req.url || '/').split('?')[0]);
      if (!pathname.startsWith('/') || /[\\\0]/.test(pathname) || pathname.split('/').includes('..')) {
        return send(400, 'Invalid path');
      }
    } catch { return send(400, 'Invalid path'); }

    // Native Expo requests are also accepted at root without a browser prefix.
    const platform = req.headers['expo-platform'];
    const native = platform === 'ios' || platform === 'android';
    if (basePath && (pathname === basePath || pathname.startsWith(basePath + '/'))) {
      pathname = pathname.slice(basePath.length) || '/';
    } else if (basePath && !native) {
      // Root manifest-referenced bundle/asset URLs still belong to native.
      const file = fileAt(nativeRoot, pathname);
      return file ? serve(file) : send(404, 'Not Found');
    }
    if (/^\/(?:api|terrainfit-pitch|__mockup)(?:\/|$)/.test(pathname)) return send(404, 'Not Found');

    if ((pathname === '/' || pathname === '/manifest') && native) {
      const file = fileAt(nativeRoot, `/${platform}/manifest.json`);
      return file ? serve(file, 200, { 'expo-protocol-version': '1', 'expo-sfv-version': '0',
        vary: 'expo-platform' }) : send(404, JSON.stringify({ error: `Manifest not found for platform: ${platform}` }), 'application/json');
    }
    // Native files and namespaces never fall through to browser HTML.
    const nativeFile = fileAt(nativeRoot, pathname);
    if (nativeFile) return serve(nativeFile);
    if (/^\/(?:manifest|ios|android)(?:\/|$)/.test(pathname)
      || /^\/[^/]+\/_expo\//.test(pathname)) return send(404, 'Not Found');

    const webFile = fileAt(webRoot, pathname === '/' ? '/index.html' : pathname);
    if (webFile) return serve(webFile, 200, { vary: 'expo-platform' });
    if (!path.posix.extname(pathname) && !/^\/(?:assets|_expo)(?:\/|$)/.test(pathname)) {
      const route = fileAt(webRoot, pathname.replace(/\/$/, '') + '.html')
        || fileAt(webRoot, pathname.replace(/\/$/, '') + '/index.html');
      if (route) return serve(route);
      const notFound = fileAt(webRoot, '/+not-found.html');
      if (notFound && (req.headers.accept || '').includes('text/html')) return serve(notFound, 404);
    }
    return send(404, 'Not Found');
  });
}

if (require.main === module) {
  const server = createProductionServer();
  const port = Number(process.env.PORT || 3000);
  server.listen(port, '0.0.0.0', () => console.log(`Serving TerrainFit production web and native output on port ${port}`));
}
module.exports = { createProductionServer };
