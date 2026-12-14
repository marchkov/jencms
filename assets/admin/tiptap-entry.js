import { Editor, mergeAttributes } from '@tiptap/core';
import Image from '@tiptap/extension-image';
import StarterKit from '@tiptap/starter-kit';
import { NodeSelection } from '@tiptap/pm/state';
import {
  buildContentFigureAttributes,
  buildContentImageAttributes,
  captionTextFromHtml,
  contentImageExtraAttributes,
  mapTextCaret,
  normalizeCaption,
  normalizePastedCaption,
  readContentImageLayout,
  readFigureCaption,
  serializeContentImage,
} from './content-image.mjs';

function layoutValues(node) {
  return {
    width: node.attrs.layoutWidth,
    align: node.attrs.layoutAlign,
    wrap: node.attrs.layoutWrap,
    extraClass: node.attrs.extraClass,
  };
}

function caretOffset(element) {
  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0) {
    return null;
  }

  const endNode = selection.focusNode;
  if (!endNode || (endNode !== element && !element.contains(endNode))) {
    return null;
  }

  const range = document.createRange();
  try {
    range.setStart(element, 0);
    range.setEnd(endNode, selection.focusOffset);
  } catch (error) {
    return null;
  }

  return range.toString().replace(/\u00a0/g, ' ').length;
}

function placeCaret(element, offset) {
  const selection = window.getSelection();
  if (!selection) {
    return;
  }

  const textNode = [...element.childNodes].find((node) => node.nodeType === Node.TEXT_NODE) || null;
  const target = textNode || element;
  const limit = textNode ? textNode.textContent.length : element.childNodes.length;
  const range = document.createRange();
  range.setStart(target, Math.max(0, Math.min(offset, limit)));
  range.collapse(true);
  selection.removeAllRanges();
  selection.addRange(range);
}

function captionPlainText(element) {
  let text = '';
  const visit = (node) => {
    node.childNodes.forEach((child) => {
      if (child.nodeType === Node.TEXT_NODE) {
        text += child.textContent.replace(/\u00a0/g, ' ');
        return;
      }
      if (child.nodeName === 'BR') {
        text += '\n';
        return;
      }
      if (child.nodeType === Node.ELEMENT_NODE) {
        visit(child);
        if (/^(P|DIV|LI|TR|H[1-6]|BLOCKQUOTE|FIGCAPTION)$/.test(child.nodeName)) {
          text += '\n';
        }
      }
    });
  };
  visit(element);
  return text.replace(/[\r\n\u2028\u2029]+/g, ' ');
}

function flattenCaptionElement(element) {
  const dirty = [...element.childNodes].some((node) => node.nodeType !== Node.TEXT_NODE)
    || /[\r\n\u2028\u2029]/.test(element.textContent || '');
  if (!dirty) {
    return (element.textContent || '').replace(/\u00a0/g, ' ');
  }

  const before = (element.textContent || '').replace(/\u00a0/g, ' ');
  const offset = document.activeElement === element ? caretOffset(element) : null;
  const text = captionPlainText(element);
  element.replaceChildren(document.createTextNode(text));
  if (offset != null) {
    placeCaret(element, mapTextCaret(before, text, offset));
  }
  return text;
}

function insertCaptionText(element, text) {
  const selection = window.getSelection();
  const range = selection && selection.rangeCount > 0 ? selection.getRangeAt(0) : null;
  const inside = range && (
    range.commonAncestorContainer === element
    || element.contains(range.commonAncestorContainer)
  );
  if (!inside) {
    const current = (element.textContent || '').replace(/\u00a0/g, ' ');
    element.replaceChildren(document.createTextNode(current + text));
    placeCaret(element, current.length + text.length);
    return;
  }

  range.deleteContents();
  const node = document.createTextNode(text);
  range.insertNode(node);
  const after = document.createRange();
  after.setStartAfter(node);
  after.collapse(true);
  selection.removeAllRanges();
  selection.addRange(after);
}

function assignAttributes(element, attributes) {
  const selected = element.classList.contains('ProseMirror-selectednode');
  ['class', 'src', 'alt', 'title', 'width', 'height', 'loading', 'data-width', 'data-align', 'data-wrap'].forEach((name) => {
    const value = attributes[name];
    if (value == null || value === false) {
      element.removeAttribute(name);
      return;
    }
    element.setAttribute(name, String(value));
  });
  if (selected) {
    element.classList.add('ProseMirror-selectednode');
  }
}

const ContentImage = Image.extend({
  addAttributes() {
    const parentAttributes = this.parent?.() ?? {};

    return {
      ...parentAttributes,
      width: {
        ...parentAttributes.width,
        renderHTML: (attributes) => (attributes.width ? { width: attributes.width } : {}),
      },
      height: {
        ...parentAttributes.height,
        renderHTML: (attributes) => (attributes.height ? { height: attributes.height } : {}),
      },
      layoutWidth: {
        default: null,
        parseHTML: (element) => readContentImageLayout(element).width,
        renderHTML: (attributes) => (
          attributes.layoutWidth ? { 'data-width': attributes.layoutWidth } : {}
        ),
      },
      layoutAlign: {
        default: null,
        parseHTML: (element) => readContentImageLayout(element).align,
        renderHTML: (attributes) => (
          attributes.layoutAlign ? { 'data-align': attributes.layoutAlign } : {}
        ),
      },
      layoutWrap: {
        default: null,
        parseHTML: (element) => readContentImageLayout(element).wrap,
        renderHTML: (attributes) => (
          attributes.layoutWrap ? { 'data-wrap': attributes.layoutWrap } : {}
        ),
      },
      extraClass: {
        default: null,
        rendered: false,
        parseHTML: (element) => readContentImageLayout(element).extraClass,
      },
      // null keeps the historical img element. An empty string holds the caption field open.
      caption: {
        default: null,
        rendered: false,
        parseHTML: (element) => readFigureCaption(element),
      },
    };
  },

  parseHTML() {
    return [
      {
        tag: 'figure.content-figure',
        priority: 60,
        getAttrs: (element) => {
          const image = element.querySelector?.('img');
          const layout = readContentImageLayout(element);
          return {
            src: image?.getAttribute('src') || null,
            alt: image?.getAttribute('alt'),
            title: image?.getAttribute('title'),
            width: image?.getAttribute('width'),
            height: image?.getAttribute('height'),
            layoutWidth: layout.width,
            layoutAlign: layout.align,
            layoutWrap: layout.wrap,
            extraClass: layout.extraClass,
            caption: readFigureCaption(element),
          };
        },
      },
      ...(this.parent?.() ?? []),
    ];
  },

  renderHTML({ node, HTMLAttributes }) {
    const serialized = serializeContentImage({
      htmlAttributes: HTMLAttributes,
      layoutWidth: node.attrs.layoutWidth,
      layoutAlign: node.attrs.layoutAlign,
      layoutWrap: node.attrs.layoutWrap,
      extraClass: node.attrs.extraClass,
      caption: node.attrs.caption,
    });

    if (serialized.tag === 'img') {
      return ['img', mergeAttributes(this.options.HTMLAttributes, serialized.attributes)];
    }

    return [
      'figure',
      serialized.attributes,
      ['img', mergeAttributes(this.options.HTMLAttributes, serialized.image)],
      ['figcaption', {}, serialized.caption],
    ];
  },

  addNodeView() {
    const options = this.options;
    return ({ node, editor, getPos }) => {
      let current = node;
      let captionEl = null;
      const dom = document.createElement(node.attrs.caption == null ? 'img' : 'figure');
      const imageEl = dom.tagName === 'IMG' ? dom : document.createElement('img');

      const commitCaption = (value) => {
        const pos = getPos();
        if (typeof pos !== 'number') {
          return;
        }
        const currentNode = editor.state.doc.nodeAt(pos);
        if (!currentNode || currentNode.attrs.caption === value) {
          return;
        }
        editor.view.dispatch(editor.state.tr.setNodeMarkup(pos, undefined, {
          ...currentNode.attrs,
          caption: value,
        }));
      };

      const paint = (nextNode) => {
        const open = nextNode.attrs.caption != null;
        if (open !== (dom.tagName === 'FIGURE')) {
          return false;
        }

        if (!open) {
          assignAttributes(imageEl, {
            ...options.HTMLAttributes,
            src: nextNode.attrs.src,
            alt: nextNode.attrs.alt,
            title: nextNode.attrs.title,
            width: nextNode.attrs.width,
            height: nextNode.attrs.height,
            ...buildContentImageAttributes(layoutValues(nextNode)),
          });
          return true;
        }

        assignAttributes(dom, buildContentFigureAttributes(layoutValues(nextNode)));
        assignAttributes(imageEl, {
          ...options.HTMLAttributes,
          src: nextNode.attrs.src,
          alt: nextNode.attrs.alt,
          title: nextNode.attrs.title,
          width: nextNode.attrs.width,
          height: nextNode.attrs.height,
          ...contentImageExtraAttributes(nextNode.attrs.extraClass),
        });
        imageEl.draggable = false;
        const nextText = nextNode.attrs.caption || '';
        const currentText = (captionEl.textContent || '').replace(/\u00a0/g, ' ');
        if (currentText !== nextText || captionEl.querySelector('*')) {
          const editing = document.activeElement === captionEl;
          const offset = editing ? caretOffset(captionEl) : null;
          const nextOffset = offset == null ? null : mapTextCaret(currentText, nextText, offset);
          captionEl.replaceChildren(document.createTextNode(nextText));
          if (editing && nextOffset != null) {
            placeCaret(captionEl, nextOffset);
            queueMicrotask(() => {
              const shown = (captionEl.textContent || '').replace(/\u00a0/g, ' ');
              if (document.activeElement === captionEl && shown === nextText) {
                placeCaret(captionEl, nextOffset);
              }
            });
          }
        }
        captionEl.dataset.empty = normalizeCaption(captionEl.textContent) == null ? 'true' : 'false';
        return true;
      };

      if (dom.tagName === 'FIGURE') {
        captionEl = document.createElement('figcaption');
        captionEl.setAttribute('data-placeholder', 'Write a caption');
        captionEl.contentEditable = 'true';
        captionEl.setAttribute('role', 'textbox');
        captionEl.setAttribute('aria-label', 'Image caption');
        captionEl.setAttribute('aria-multiline', 'false');
        dom.append(imageEl, captionEl);
        let historyKeyHandled = false;
        const undoCaptionEdit = (redo) => {
          if (redo) {
            editor.commands.redo();
          } else {
            editor.commands.undo();
          }
        };
        captionEl.addEventListener('beforeinput', (event) => {
          if (event.inputType === 'insertParagraph' || event.inputType === 'insertLineBreak') {
            event.preventDefault();
            captionEl.blur();
            return;
          }
          if (event.inputType === 'historyUndo' || event.inputType === 'historyRedo') {
            event.preventDefault();
            if (historyKeyHandled) {
              return;
            }
            undoCaptionEdit(event.inputType === 'historyRedo');
          }
        });
        captionEl.addEventListener('input', () => {
          const text = flattenCaptionElement(captionEl);
          captionEl.dataset.empty = normalizeCaption(text) == null ? 'true' : 'false';
          commitCaption(text);
        });
        captionEl.addEventListener('blur', () => {
          commitCaption(normalizeCaption(captionEl.textContent));
        });
        captionEl.addEventListener('paste', (event) => {
          event.preventDefault();
          const clipboard = event.clipboardData;
          const plain = clipboard ? clipboard.getData('text/plain') : '';
          const text = plain
            ? normalizePastedCaption(plain)
            : captionTextFromHtml(clipboard ? clipboard.getData('text/html') : '');
          if (text === '') {
            return;
          }
          insertCaptionText(captionEl, text);
          captionEl.dispatchEvent(new Event('input', { bubbles: true }));
        });
        captionEl.addEventListener('keydown', (event) => {
          if (event.key === 'Enter') {
            event.preventDefault();
            captionEl.blur();
            return;
          }

          const modified = event.ctrlKey || event.metaKey;
          if (!modified || event.altKey) {
            return;
          }
          const key = event.key.toLowerCase();
          if (key !== 'z' && key !== 'y') {
            return;
          }
          event.preventDefault();
          historyKeyHandled = true;
          undoCaptionEdit(key === 'y' || event.shiftKey);
          queueMicrotask(() => {
            historyKeyHandled = false;
          });
        });
      }

      paint(current);

      return {
        dom,
        update(updatedNode) {
          if (updatedNode.type !== current.type) {
            return false;
          }
          const painted = paint(updatedNode);
          if (painted) {
            current = updatedNode;
          }
          return painted;
        },
        stopEvent(event) {
          return Boolean(captionEl && (event.target === captionEl || captionEl.contains(event.target)));
        },
        ignoreMutation(mutation) {
          return Boolean(captionEl && (mutation.target === captionEl || captionEl.contains(mutation.target)));
        },
      };
    };
  },
});

window.JenCmsTiptap = {
  Editor,
  Image: ContentImage,
  StarterKit,
  NodeSelection,
};
