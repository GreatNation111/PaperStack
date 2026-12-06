const ALLOWED_TAGS = new Set([
    'A', 'B', 'BLOCKQUOTE', 'BR', 'CODE', 'DIV', 'EM', 'H1', 'H2', 'H3', 'H4',
    'HR', 'I', 'IMG', 'LI', 'OL', 'P', 'PRE', 'SPAN', 'STRONG', 'SUB', 'SUP',
    'TABLE', 'TBODY', 'TD', 'TH', 'THEAD', 'TR', 'U', 'UL',
]);

const URL_ATTRS = new Set(['href', 'src']);

function safeUrl(value: string): boolean {
    const url = value.trim();
    return /^(https?:|mailto:)/i.test(url) || /^data:image\/(png|jpeg|jpg|gif|webp);/i.test(url);
}

function cleanElement(element: Element) {
    for (const attr of [...element.attributes]) {
        const name = attr.name.toLowerCase();
        if (name.startsWith('on') || name === 'style' || name === 'srcdoc' || name === 'srcset') {
            element.removeAttribute(attr.name);
            continue;
        }
        if (URL_ATTRS.has(name)) {
            if (!safeUrl(attr.value)) element.removeAttribute(attr.name);
            continue;
        }
        if (name !== 'alt' && name !== 'title' && name !== 'colspan' && name !== 'rowspan') {
            element.removeAttribute(attr.name);
        }
    }
}

/**
 * Allowlist sanitizer for admin-authored paper HTML and offline copies of it.
 * Drops scripts, event handlers, and non-http(s) links.
 */
export function sanitizeRichHtml(html: string): string {
    if (!html || typeof DOMParser === 'undefined') return '';
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const visit = (parent: Node) => {
        for (const child of [...parent.childNodes]) {
            if (child.nodeType === Node.COMMENT_NODE) {
                child.remove();
                continue;
            }
            if (child.nodeType !== Node.ELEMENT_NODE) continue;
            const element = child as Element;
            if (!ALLOWED_TAGS.has(element.tagName)) {
                visit(element);
                const fragment = doc.createDocumentFragment();
                while (element.firstChild) fragment.appendChild(element.firstChild);
                element.replaceWith(fragment);
                continue;
            }
            visit(element);
            cleanElement(element);
        }
    };
    visit(doc.body);
    return doc.body.innerHTML;
}
