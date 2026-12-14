const WIDTHS = new Set(['25', '50', '75', '100']);
const ALIGNS = new Set(['left', 'center', 'right']);
const WRAPS = new Set(['none', 'left', 'right']);
const WIDTH_CLASS = /^content-(?:image|figure)--w-(25|50|75|100)$/;
const ALIGN_CLASS = /^content-(?:image|figure)--align-(left|center|right)$/;
const WRAP_CLASS = /^content-(?:image|figure)--wrap-(none|left|right)$/;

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

function normalizeWrap(value) {
  if (value == null) {
    return null;
  }

  const normalized = String(value).trim().toLowerCase();
  return WRAPS.has(normalized) ? normalized : null;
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
  let wrap = normalizeWrap(readAttribute(source, 'data-wrap'));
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

    const wrapMatch = WRAP_CLASS.exec(token);
    if (wrapMatch) {
      if (!wrap) {
        wrap = wrapMatch[1];
      }
      return;
    }

    if (
      token === 'content-image'
      || token === 'content-figure'
      || token.startsWith('content-image--')
      || token.startsWith('content-figure--')
    ) {
      return;
    }

    extra.push(token);
  });

  return {
    width,
    align,
    wrap,
    extraClass: extra.length > 0 ? extra.join(' ') : null,
  };
}

function buildLayoutAttributes(baseClass, { width = null, align = null, wrap = null, extraClass = null } = {}, always = false) {
  const normalizedWidth = normalizeWidth(width);
  const normalizedAlign = normalizeAlign(align);
  const normalizedWrap = normalizeWrap(wrap);
  const classes = String(extraClass || '').split(/\s+/).filter(Boolean);
  const hasLayout = Boolean(normalizedWidth || normalizedAlign || normalizedWrap);

  if (hasLayout || always) {
    classes.push(baseClass);
    if (normalizedWidth) {
      classes.push(`${baseClass}--w-${normalizedWidth}`);
    }
    if (normalizedAlign) {
      classes.push(`${baseClass}--align-${normalizedAlign}`);
    }
    if (normalizedWrap) {
      classes.push(`${baseClass}--wrap-${normalizedWrap}`);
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
  if (normalizedWrap) {
    attributes['data-wrap'] = normalizedWrap;
  }

  return attributes;
}

export function buildContentImageAttributes(values = {}) {
  return buildLayoutAttributes('content-image', values, false);
}

export function buildContentFigureAttributes(values = {}) {
  return buildLayoutAttributes('content-figure', { ...values, extraClass: null }, true);
}

export function contentImageExtraAttributes(extraClass) {
  const classes = String(extraClass || '').split(/\s+/).filter(Boolean);
  return classes.length > 0 ? { class: classes.join(' ') } : {};
}

function mergeExtraClass(first, second) {
  const seen = new Set();
  const tokens = [];
  `${first || ''} ${second || ''}`.split(/\s+/).forEach((token) => {
    if (!token || seen.has(token)) {
      return;
    }
    seen.add(token);
    tokens.push(token);
  });

  return tokens.length > 0 ? tokens.join(' ') : null;
}

export function normalizeCaption(value) {
  if (value == null) {
    return null;
  }

  const text = String(value).replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
  return text === '' ? null : text;
}

function isFigureElement(element) {
  return String(element?.tagName || '').toLowerCase() === 'figure';
}

export function contentImageElement(element) {
  if (isFigureElement(element) && typeof element.querySelector === 'function') {
    return element.querySelector('img') || element;
  }

  return element;
}

export function readContentImageLayout(element) {
  const own = parseContentImageLayout(element);
  const image = contentImageElement(element);
  if (!image || image === element) {
    return own;
  }

  const inner = parseContentImageLayout(image);
  return {
    width: own.width || inner.width,
    align: own.align || inner.align,
    wrap: own.wrap || inner.wrap,
    extraClass: mergeExtraClass(inner.extraClass, own.extraClass),
  };
}

export function readFigureCaption(element) {
  if (!isFigureElement(element) || typeof element.querySelector !== 'function') {
    return null;
  }

  const caption = element.querySelector('figcaption');
  return caption ? normalizeCaption(caption.textContent) : null;
}

function omitLayoutAttributes(attributes) {
  const copy = { ...attributes };
  delete copy.class;
  delete copy['data-width'];
  delete copy['data-align'];
  delete copy['data-wrap'];
  return copy;
}

export function serializeContentImage({
  htmlAttributes = {},
  layoutWidth = null,
  layoutAlign = null,
  layoutWrap = null,
  extraClass = null,
  caption = null,
} = {}) {
  const layout = {
    width: layoutWidth,
    align: layoutAlign,
    wrap: layoutWrap,
    extraClass,
  };
  const captionText = normalizeCaption(caption);
  const imageAttributes = omitLayoutAttributes(htmlAttributes);

  if (captionText == null) {
    return {
      tag: 'img',
      attributes: { ...imageAttributes, ...buildContentImageAttributes(layout) },
    };
  }

  return {
    tag: 'figure',
    attributes: buildContentFigureAttributes(layout),
    image: { ...imageAttributes, ...contentImageExtraAttributes(extraClass) },
    caption: captionText,
  };
}

export function normalizePastedCaption(value) {
  if (value == null) {
    return '';
  }

  return String(value).replace(/\u00a0/g, ' ').replace(/\s+/g, ' ');
}

function decodeCodePoint(code, fallback) {
  if (!Number.isInteger(code) || code < 0 || code > 0x10ffff) {
    return fallback;
  }

  return String.fromCodePoint(code);
}

export function captionTextFromHtml(value) {
  const withoutHidden = String(value ?? '').replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, '');
  const withBreaks = withoutHidden
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|h[1-6]|tr|blockquote|figcaption)>/gi, '\n');
  const decoded = withBreaks
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#(\d+);/g, (match, digits) => decodeCodePoint(Number(digits), match))
    .replace(/&#x([0-9a-f]+);/gi, (match, hex) => decodeCodePoint(Number.parseInt(hex, 16), match));

  return normalizePastedCaption(decoded);
}

export function mapTextCaret(before, after, offset) {
  const previous = String(before ?? '');
  const next = String(after ?? '');
  const point = Math.max(0, Math.min(Number(offset) || 0, previous.length));
  let start = 0;
  const limit = Math.min(previous.length, next.length);
  while (start < limit && previous[start] === next[start]) {
    start += 1;
  }

  let end = 0;
  while (
    end < previous.length - start
    && end < next.length - start
    && previous[previous.length - 1 - end] === next[next.length - 1 - end]
  ) {
    end += 1;
  }

  const previousEnd = previous.length - end;
  const nextEnd = next.length - end;
  if (point < start || (point === start && previousEnd > start)) {
    return point;
  }
  if (point >= previousEnd) {
    return nextEnd + (point - previousEnd);
  }

  return nextEnd;
}
