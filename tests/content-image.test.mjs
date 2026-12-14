import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { buildContentImageAttributes, parseContentImageLayout } from '../assets/admin/content-image.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function element({ className = null, dataWidth = null, dataAlign = null } = {}) {
  const attributes = {};
  if (className != null) {
    attributes.class = className;
  }
  if (dataWidth != null) {
    attributes['data-width'] = dataWidth;
  }
  if (dataAlign != null) {
    attributes['data-align'] = dataAlign;
  }

  return {
    getAttribute(name) {
      return Object.prototype.hasOwnProperty.call(attributes, name) ? attributes[name] : null;
    },
  };
}

test('plain images have no layout attributes', () => {
  const parsed = parseContentImageLayout(element());
  assert.deepEqual(parsed, { width: null, align: null, extraClass: null });
  assert.deepEqual(buildContentImageAttributes(parsed), {});
});

test('width and alignment use data attributes and semantic classes', () => {
  const attributes = buildContentImageAttributes({ width: '50', align: 'right', extraClass: 'photo' });

  assert.equal(attributes['data-width'], '50');
  assert.equal(attributes['data-align'], 'right');
  assert.equal(attributes.class, 'photo content-image content-image--w-50 content-image--align-right');
  assert.equal(Object.hasOwn(attributes, 'style'), false);
});

test('invalid layout values are ignored', () => {
  const attributes = buildContentImageAttributes({ width: '33', align: 'justify' });
  assert.deepEqual(attributes, {});

  const parsed = parseContentImageLayout(element({
    className: 'content-image content-image--w-10 kept',
    dataWidth: '40%',
    dataAlign: 'middle',
  }));
  assert.deepEqual(parsed, { width: null, align: null, extraClass: 'kept' });
});

test('data attributes win over classes and round-trip', () => {
  const parsed = parseContentImageLayout(element({
    className: 'legacy content-image content-image--w-25 content-image--align-left',
    dataWidth: '75',
    dataAlign: 'center',
  }));

  assert.deepEqual(parsed, { width: '75', align: 'center', extraClass: 'legacy' });
  assert.deepEqual(parseContentImageLayout(element({
    className: buildContentImageAttributes(parsed).class,
    dataWidth: '75',
    dataAlign: 'center',
  })), parsed);
});

test('class-only layout remains readable', () => {
  const parsed = parseContentImageLayout(element({
    className: 'content-image content-image--w-100 content-image--align-left',
  }));

  assert.deepEqual(parsed, { width: '100', align: 'left', extraClass: null });
});

test('editor sources expose image layout controls and the built bundle', () => {
  const editor = fs.readFileSync(path.join(root, 'public/admin-assets/editor.js'), 'utf8');
  const bundle = fs.readFileSync(path.join(root, 'public/admin-assets/tiptap-v3.30.2.min.js'), 'utf8');
  const theme = fs.readFileSync(path.join(root, 'public/themes/default/css/style.css'), 'utf8');

  assert.match(editor, /editor-image-toolbar/);
  assert.match(editor, /layoutWidth/);
  assert.match(editor, /layoutAlign/);
  assert.match(bundle, /content-image--w-\$\{/);
  assert.match(bundle, /content-image--align-\$\{/);
  assert.match(bundle, /data-width/);
  assert.match(bundle, /data-align/);
  assert.match(theme, /\.content-image--w-50/);
  assert.match(theme, /\.content-image--align-right/);
});
