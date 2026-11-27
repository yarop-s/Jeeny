const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const vm = require('node:vm');
const ts = require('typescript');

const root = path.resolve(__dirname, '..');
const assetPath = path.join(root, 'assets/images/jeeny-terrainfit.png');

test('supplied logo retains its exact original PNG bytes', () => {
  const digest = createHash('sha256').update(fs.readFileSync(assetPath)).digest('hex');
  assert.equal(
    digest,
    '906dff863e985b7fc2a850955350b16444b0358cc7accc1ad67f173bbd36e0a6',
    'Use the exact supplied logo PNG; do not recompress or replace it',
  );
});

test('supplied logo is a 2123 × 741 PNG', () => {
  const png = fs.readFileSync(assetPath);
  assert.deepEqual(png.subarray(0, 8), Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  assert.equal(png.readUInt32BE(8), 13, 'PNG must start with a standard IHDR chunk');
  assert.equal(png.toString('ascii', 12, 16), 'IHDR');
  assert.equal(png.readUInt32BE(16), 2123, 'Original logo width');
  assert.equal(png.readUInt32BE(20), 741, 'Original logo height');
});

test('JeenyLogo renders the bundled image with its accessible brand label', () => {
  const filename = path.join(root, 'components/JeenyLogo.tsx');
  const { outputText } = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      jsx: ts.JsxEmit.React,
      esModuleInterop: true,
    },
    fileName: filename,
  });
  const Image = Symbol('React Native Image');
  const bundledLogo = Symbol('Bundled logo asset');
  const module = { exports: {} };
  vm.runInNewContext(outputText, {
    module,
    exports: module.exports,
    require(id) {
      if (id === 'react') {
        return { createElement: (type, props) => ({ type, props }) };
      }
      if (id === 'react-native') {
        return { Image, StyleSheet: { create: (styles) => styles } };
      }
      assert.equal(id, '../assets/images/jeeny-terrainfit.png', 'Logo must require the bundled PNG');
      return bundledLogo;
    },
  }, { filename });

  // Execute the real component, rather than matching comments or unused source.
  const rendered = module.exports.JeenyLogo();
  assert.equal(rendered.type, Image);
  assert.equal(rendered.props.source, bundledLogo);
  assert.equal(rendered.props.accessible, true);
  assert.equal(rendered.props.accessibilityRole, 'image');
  assert.equal(rendered.props.accessibilityLabel, 'Jeeny TerrainFit');
});
