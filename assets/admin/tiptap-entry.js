import { Editor, mergeAttributes } from '@tiptap/core';
import Image from '@tiptap/extension-image';
import StarterKit from '@tiptap/starter-kit';
import { NodeSelection } from '@tiptap/pm/state';
import { buildContentImageAttributes, parseContentImageLayout } from './content-image.mjs';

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
        parseHTML: (element) => parseContentImageLayout(element).width,
        renderHTML: (attributes) => (
          attributes.layoutWidth ? { 'data-width': attributes.layoutWidth } : {}
        ),
      },
      layoutAlign: {
        default: null,
        parseHTML: (element) => parseContentImageLayout(element).align,
        renderHTML: (attributes) => (
          attributes.layoutAlign ? { 'data-align': attributes.layoutAlign } : {}
        ),
      },
      layoutWrap: {
        default: null,
        parseHTML: (element) => parseContentImageLayout(element).wrap,
        renderHTML: (attributes) => (
          attributes.layoutWrap ? { 'data-wrap': attributes.layoutWrap } : {}
        ),
      },
      extraClass: {
        default: null,
        rendered: false,
        parseHTML: (element) => parseContentImageLayout(element).extraClass,
      },
    };
  },

  renderHTML({ node, HTMLAttributes }) {
    const layout = buildContentImageAttributes({
      width: node.attrs.layoutWidth,
      align: node.attrs.layoutAlign,
      wrap: node.attrs.layoutWrap,
      extraClass: node.attrs.extraClass,
    });

    return ['img', mergeAttributes(this.options.HTMLAttributes, HTMLAttributes, layout)];
  },
});

window.JenCmsTiptap = {
  Editor,
  Image: ContentImage,
  StarterKit,
  NodeSelection,
};
