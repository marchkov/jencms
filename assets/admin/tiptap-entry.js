import { Editor, mergeAttributes } from '@tiptap/core';
import Image from '@tiptap/extension-image';
import StarterKit from '@tiptap/starter-kit';
import { NodeSelection } from '@tiptap/pm/state';
import {
  buildContentFigureAttributes,
  buildContentImageAttributes,
  normalizeCaption,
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
        });
        imageEl.draggable = false;
        const nextText = nextNode.attrs.caption || '';
        const currentText = captionEl.textContent.replace(/\u00a0/g, ' ');
        if (currentText !== nextText) {
          const editing = document.activeElement === captionEl;
          captionEl.textContent = nextText;
          if (editing) {
            const range = document.createRange();
            range.selectNodeContents(captionEl);
            range.collapse(false);
            const selection = window.getSelection();
            selection?.removeAllRanges();
            selection?.addRange(range);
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
        captionEl.addEventListener('input', () => {
          captionEl.dataset.empty = normalizeCaption(captionEl.textContent) == null ? 'true' : 'false';
          commitCaption(captionEl.textContent.replace(/\u00a0/g, ' '));
        });
        captionEl.addEventListener('blur', () => {
          commitCaption(normalizeCaption(captionEl.textContent));
        });
        captionEl.addEventListener('paste', (event) => {
          event.preventDefault();
          const text = event.clipboardData?.getData('text/plain') || '';
          const selection = window.getSelection();
          if (!selection || selection.rangeCount === 0) {
            return;
          }
          selection.deleteFromDocument();
          selection.getRangeAt(0).insertNode(document.createTextNode(text));
          selection.collapseToEnd();
          captionEl.dispatchEvent(new Event('input', { bubbles: true }));
        });
        captionEl.addEventListener('keydown', (event) => {
          if (event.key === 'Enter') {
            event.preventDefault();
            captionEl.blur();
          }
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
