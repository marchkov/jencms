import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  buildContentFigureAttributes,
  buildContentImageAttributes,
  captionTextFromHtml,
  mapTextCaret,
  normalizeCaption,
  normalizePastedCaption,
  parseContentImageLayout,
  readContentImageLayout,
  readFigureCaption,
  serializeContentImage,
} from '../assets/admin/content-image.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function element({ className = null, dataWidth = null, dataAlign = null, dataWrap = null } = {}) {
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
  if (dataWrap != null) {
    attributes['data-wrap'] = dataWrap;
  }

  return {
    getAttribute(name) {
      return Object.prototype.hasOwnProperty.call(attributes, name) ? attributes[name] : null;
    },
  };
}

test('plain images have no layout attributes', () => {
  const parsed = parseContentImageLayout(element());
  assert.deepEqual(parsed, { width: null, align: null, wrap: null, extraClass: null });
  assert.deepEqual(buildContentImageAttributes(parsed), {});
});

test('width and alignment use data attributes and semantic classes', () => {
  const attributes = buildContentImageAttributes({ width: '50', align: 'right', extraClass: 'photo' });

  assert.equal(attributes['data-width'], '50');
  assert.equal(attributes['data-align'], 'right');
  assert.equal(attributes.class, 'photo content-image content-image--w-50 content-image--align-right');
  assert.equal(Object.hasOwn(attributes, 'style'), false);
  assert.equal(Object.hasOwn(attributes, 'data-wrap'), false);
});

test('wrapping is separate from alignment', () => {
  const attributes = buildContentImageAttributes({ width: '50', align: 'center', wrap: 'left' });

  assert.equal(attributes['data-width'], '50');
  assert.equal(attributes['data-align'], 'center');
  assert.equal(attributes['data-wrap'], 'left');
  assert.equal(
    attributes.class,
    'content-image content-image--w-50 content-image--align-center content-image--wrap-left',
  );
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
  assert.deepEqual(parsed, { width: null, align: null, wrap: null, extraClass: 'kept' });

  const invalidWrap = parseContentImageLayout(element({
    className: 'content-image content-image--wrap-middle',
    dataWrap: 'around',
  }));
  assert.deepEqual(invalidWrap, { width: null, align: null, wrap: null, extraClass: null });
});

test('data attributes win over classes and round-trip', () => {
  const parsed = parseContentImageLayout(element({
    className: 'legacy content-image content-image--w-25 content-image--align-left',
    dataWidth: '75',
    dataAlign: 'center',
  }));

  assert.deepEqual(parsed, { width: '75', align: 'center', wrap: null, extraClass: 'legacy' });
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

  assert.deepEqual(parsed, { width: '100', align: 'left', wrap: null, extraClass: null });
});

test('wrap data attributes win over classes and round-trip', () => {
  const parsed = parseContentImageLayout(element({
    className: 'content-image content-image--w-25 content-image--wrap-left',
    dataWidth: '25',
    dataWrap: 'right',
  }));

  assert.deepEqual(parsed, { width: '25', align: null, wrap: 'right', extraClass: null });
  const attributes = buildContentImageAttributes(parsed);
  assert.equal(attributes.class, 'content-image content-image--w-25 content-image--wrap-right');
  assert.deepEqual(parseContentImageLayout(element({
    className: attributes.class,
    dataWidth: attributes['data-width'],
    dataWrap: attributes['data-wrap'],
  })), parsed);
});

test('captions use a figure and blank captions stay images', () => {
  const plain = serializeContentImage({
    htmlAttributes: { src: '/uploads/photo.jpg', alt: 'Harbor', loading: 'lazy' },
    layoutWidth: '50',
    layoutWrap: 'left',
    caption: '   ',
  });
  assert.equal(plain.tag, 'img');
  assert.equal(plain.attributes.class, 'content-image content-image--w-50 content-image--wrap-left');
  assert.equal(plain.attributes.src, '/uploads/photo.jpg');
  assert.equal(normalizeCaption('   '), null);

  const captioned = serializeContentImage({
    htmlAttributes: { src: '/uploads/photo.jpg', alt: 'Harbor', loading: 'lazy', 'data-width': '50' },
    layoutWidth: '50',
    layoutAlign: 'center',
    layoutWrap: 'left',
    extraClass: 'photo',
    caption: '  Evening in Brno  ',
  });
  assert.equal(captioned.tag, 'figure');
  assert.equal(
    captioned.attributes.class,
    'content-figure content-figure--w-50 content-figure--align-center content-figure--wrap-left',
  );
  assert.equal(captioned.attributes['data-width'], '50');
  assert.equal(captioned.attributes['data-wrap'], 'left');
  assert.equal(captioned.caption, 'Evening in Brno');
  assert.equal(captioned.image.class, 'photo');
  assert.equal(captioned.image.src, '/uploads/photo.jpg');
  assert.equal(captioned.image.alt, 'Harbor');
  assert.equal(Object.hasOwn(captioned.image, 'data-width'), false);
  assert.equal(Object.hasOwn(captioned.attributes, 'style'), false);
  assert.equal(buildContentFigureAttributes({ width: '50', extraClass: 'photo' }).class, 'content-figure content-figure--w-50');
});

test('custom image classes stay on the image and return when the caption is removed', () => {
  const values = {
    htmlAttributes: { src: '/uploads/photo.webp', alt: 'Tramvaj v Brně', loading: 'lazy' },
    layoutWidth: '50',
    layoutAlign: 'left',
    layoutWrap: 'left',
    extraClass: 'photo-frame',
  };
  const captioned = serializeContentImage({ ...values, caption: 'Večer v Brně' });
  assert.equal(captioned.image.class, 'photo-frame');
  assert.equal(captioned.attributes.class.includes('photo-frame'), false);
  assert.equal(captioned.attributes['data-width'], '50');
  assert.equal(captioned.attributes['data-wrap'], 'left');

  const restored = serializeContentImage({ ...values, caption: null });
  assert.equal(restored.tag, 'img');
  assert.equal(
    restored.attributes.class,
    'photo-frame content-image content-image--w-50 content-image--align-left content-image--wrap-left',
  );
  assert.equal(restored.attributes['data-width'], '50');
  assert.equal(restored.attributes['data-align'], 'left');
  assert.equal(restored.attributes['data-wrap'], 'left');

  const classOnly = serializeContentImage({
    htmlAttributes: { src: '/uploads/photo.webp', alt: 'Tramvaj v Brně' },
    extraClass: 'photo-frame',
    caption: 'Večer',
  });
  assert.equal(classOnly.attributes.class, 'content-figure');
  assert.equal(classOnly.image.class, 'photo-frame');
  const classRestored = serializeContentImage({
    htmlAttributes: { src: '/uploads/photo.webp', alt: 'Tramvaj v Brně' },
    extraClass: 'photo-frame',
    caption: null,
  });
  assert.equal(classRestored.attributes.class, 'photo-frame');
});

test('figure classes preserve layout when a caption is removed', () => {
  const parsed = readContentImageLayout(element({
    className: 'content-figure content-figure--w-25 content-figure--wrap-right',
    dataWidth: '25',
    dataWrap: 'right',
  }));
  assert.deepEqual(parsed, { width: '25', align: null, wrap: 'right', extraClass: null });
  const image = buildContentImageAttributes(parsed);
  assert.equal(image.class, 'content-image content-image--w-25 content-image--wrap-right');
  const figure = buildContentFigureAttributes(parsed);
  assert.equal(figure.class, 'content-figure content-figure--w-25 content-figure--wrap-right');

  const imageOnly = {
    tagName: 'IMG',
    className: 'content-image content-image--w-50 content-image--align-left',
    getAttribute(name) {
      return name === 'class' ? this.className : null;
    },
  };
  const wrapped = {
    tagName: 'FIGURE',
    getAttribute(name) {
      return name === 'class' ? 'content-figure' : null;
    },
    querySelector(selector) {
      if (selector === 'img') {
        return imageOnly;
      }
      if (selector === 'figcaption') {
        return { textContent: ' Večer v Brně ' };
      }
      return null;
    },
  };
  assert.equal(readContentImageLayout(wrapped).width, '50');
  assert.equal(readContentImageLayout(wrapped).align, 'left');
  assert.equal(readFigureCaption(wrapped), 'Večer v Brně');
  assert.equal(readFigureCaption(imageOnly), null);
});

test('custom classes on a saved figure or its image stay with the image', () => {
  const image = {
    tagName: 'IMG',
    getAttribute(name) {
      if (name === 'class') {
        return 'rounded';
      }
      if (name === 'src') {
        return '/uploads/photo.webp';
      }
      return null;
    },
  };
  const figure = {
    tagName: 'FIGURE',
    getAttribute(name) {
      if (name === 'class') {
        return 'photo-frame content-figure content-figure--w-25';
      }
      if (name === 'data-width') {
        return '25';
      }
      return null;
    },
    querySelector(selector) {
      return selector === 'img' ? image : null;
    },
  };
  const layout = readContentImageLayout(figure);
  assert.deepEqual(layout, { width: '25', align: null, wrap: null, extraClass: 'rounded photo-frame' });
  const captioned = serializeContentImage({
    htmlAttributes: { src: '/uploads/photo.webp', alt: 'Tramvaj v Brně', loading: 'lazy' },
    layoutWidth: layout.width,
    extraClass: layout.extraClass,
    caption: 'Večer v Brně',
  });
  assert.equal(captioned.attributes.class, 'content-figure content-figure--w-25');
  assert.equal(captioned.image.class, 'rounded photo-frame');
  const removed = serializeContentImage({
    htmlAttributes: { src: '/uploads/photo.webp', alt: 'Tramvaj v Brně', loading: 'lazy' },
    layoutWidth: layout.width,
    extraClass: layout.extraClass,
    caption: null,
  });
  assert.equal(removed.attributes.class, 'rounded photo-frame content-image content-image--w-25');
});

test('pasted captions stay single-line plain text and caret mapping stays local', () => {
  assert.equal(normalizePastedCaption('  Večer\n\nv   Brně\t— žluťoučký kůň  '), ' Večer v Brně — žluťoučký kůň ');
  assert.equal(normalizePastedCaption('ř\u00a0\u00a0ž'), 'ř ž');
  assert.equal(normalizePastedCaption('ěščřžýáíéúůďťň'), 'ěščřžýáíéúůďťň');
  assert.equal(captionTextFromHtml('<p><b>Večer</b><br><i>v Brně</i></p><script>alert(1)</script>'), 'Večer v Brně ');
  assert.equal(captionTextFromHtml('<span style="color:red">Žluťoučký</span> kůň'), 'Žluťoučký kůň');
  assert.equal(captionTextFromHtml('&quot;&#345;&quot;'), '"ř"');
  assert.equal(captionTextFromHtml('<b>a</b><b>b</b>').includes('<'), false);
  assert.equal(mapTextCaret('HelXlo', 'Hello', 4), 3);
  assert.equal(mapTextCaret('Hello!', 'Hello', 6), 5);
  assert.equal(mapTextCaret('Hello!', 'Hello', 0), 0);
  assert.equal(mapTextCaret('abcOLDxyz', 'abcNEWxyz', 6), 6);
  assert.equal(mapTextCaret('Večer', 'Večer', 3), 3);
  assert.equal(mapTextCaret('Večer', 'VečerX', 5), 6);
  assert.equal(mapTextCaret('VečerX', 'Večer', 6), 5);
  assert.equal(mapTextCaret('abcOLDxyz', 'abcNEWxyz', 3), 3);
});

test('editor sources expose image layout controls and the built bundle', () => {
  const entry = fs.readFileSync(path.join(root, 'assets/admin/tiptap-entry.js'), 'utf8');
  const editor = fs.readFileSync(path.join(root, 'public/admin-assets/editor.js'), 'utf8');
  const bundle = fs.readFileSync(path.join(root, 'public/admin-assets/tiptap-v3.30.2.min.js'), 'utf8');
  const contentCss = fs.readFileSync(path.join(root, 'public/assets/content.css'), 'utf8');
  const editorCss = fs.readFileSync(path.join(root, 'public/admin-assets/editor.css'), 'utf8');

  assert.match(editor, /editor-image-toolbar/);
  assert.match(editor, /layoutWidth/);
  assert.match(editor, /layoutAlign/);
  assert.match(editor, /layoutWrap/);
  assert.match(editor, /editImageCaption/);
  assert.match(entry, /normalizePastedCaption/);
  assert.match(entry, /captionTextFromHtml/);
  assert.match(entry, /contentImageExtraAttributes/);
  assert.match(entry, /mapTextCaret/);
  assert.match(entry, /historyUndo/);
  assert.match(entry, /historyRedo/);
  assert.match(bundle, /content-image/);
  assert.match(bundle, /content-figure/);
  assert.match(bundle, /figcaption/);
  assert.match(bundle, /--w-\$\{/);
  assert.match(bundle, /--align-\$\{/);
  assert.match(bundle, /--wrap-\$\{/);
  assert.match(bundle, /data-width/);
  assert.match(bundle, /data-align/);
  assert.match(bundle, /data-wrap/);
  assert.match(contentCss, /\.content-flow\s+img\.content-image--w-50/);
  assert.match(contentCss, /\.content-flow\s+img\.content-image--align-right/);
  assert.match(contentCss, /\.content-flow\s+img\.content-image\.content-image--wrap-left/);
  assert.match(contentCss, /\.content-flow\s+img\.content-image\.content-image--wrap-right/);
  assert.match(contentCss, /\.content-flow\s+figure\.content-figure--w-50/);
  assert.match(contentCss, /\.content-flow\s+figure\.content-figure\.content-figure--wrap-left/);
  assert.match(contentCss, /\.content-flow\s+figure\.content-figure figcaption/);
  assert.match(contentCss, /\.content-flow\s+:is\(h1, h2, h3, h4, h5, h6, ul, ol, blockquote, pre, hr, figure, table\)/);
  assert.match(contentCss, /max-width:\s*640px/);
  assert.doesNotMatch(contentCss, /(^|\n)img\.content-image/);
  assert.doesNotMatch(contentCss, /(^|\n):is\(h1/);
  assert.match(editorCss, /content-image--wrap-left/);
  assert.match(editorCss, /content-figure--wrap-left/);
  assert.match(editorCss, /figcaption/);
  assert.match(editorCss, /min-width:\s*641px/);
});
