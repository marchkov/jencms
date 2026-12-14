const WIDTHS = new Set(['25', '50', '75', '100']);
const ALIGNS = new Set(['left', 'center', 'right']);
const WIDTH_CLASS = /^content-image--w-(25|50|75|100)$/;
const ALIGN_CLASS = /^content-image--align-(left|center|right)$/;

function normalizeWidth(value) {
  if (value == null) {
    return null;
  }

  const normalized = String(value).trim();
  return WIDTHS.has(normalized) ? normalized : null;
}

function normalizeAlign(value) {
  if (value == null) {
    return null;
  }

  const normalized = String(value).trim().toLowerCase();
  return ALIGNS.has(normalized) ? normalized : null;
}

function readAttribute(source, name) {
  if (source && typeof source.getAttribute === 'function') {
    return source.getAttribute(name);
  }

  if (source && typeof source === 'object' && Object.prototype.hasOwnProperty.call(source, name)) {
    return source[name];
  }

  return null;
}

export function parseContentImageLayout(source) {
  const className = readAttribute(source, 'class') || '';
  let width = normalizeWidth(readAttribute(source, 'data-width'));
  let align = normalizeAlign(readAttribute(source, 'data-align'));
  const extra = [];

  className.split(/\s+/).forEach((token) => {
    if (!token) {
      return;
    }

    const widthMatch = WIDTH_CLASS.exec(token);
    if (widthMatch) {
      if (!width) {
        width = widthMatch[1];
      }
      return;
    }

    const alignMatch = ALIGN_CLASS.exec(token);
    if (alignMatch) {
      if (!align) {
        align = alignMatch[1];
      }
      return;
    }

    if (token === 'content-image' || token.startsWith('content-image--')) {
      return;
    }

    extra.push(token);
  });

  return {
    width,
    align,
    extraClass: extra.length > 0 ? extra.join(' ') : null,
  };
}

export function buildContentImageAttributes({ width = null, align = null, extraClass = null } = {}) {
  const normalizedWidth = normalizeWidth(width);
  const normalizedAlign = normalizeAlign(align);
  const classes = String(extraClass || '').split(/\s+/).filter(Boolean);
  const hasLayout = Boolean(normalizedWidth || normalizedAlign);

  if (hasLayout) {
    classes.push('content-image');
    if (normalizedWidth) {
      classes.push(`content-image--w-${normalizedWidth}`);
    }
    if (normalizedAlign) {
      classes.push(`content-image--align-${normalizedAlign}`);
    }
  }

  const attributes = {};
  if (classes.length > 0) {
    attributes.class = classes.join(' ');
  }
  if (normalizedWidth) {
    attributes['data-width'] = normalizedWidth;
  }
  if (normalizedAlign) {
    attributes['data-align'] = normalizedAlign;
  }

  return attributes;
}
