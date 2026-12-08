import DOMPurify from 'dompurify';

/** Lesson notes, case scenarios, workbook chapters and feedback are shown as HTML; this keeps them safe. */
export function sanitizeLessonHtml(html: string): string {
  return DOMPurify.sanitize(html, {
    ALLOWED_TAGS: ['p', 'br', 'strong', 'b', 'em', 'i', 'u', 'a', 'ul', 'ol', 'li', 'h2', 'h3', 'h4', 'blockquote', 'hr', 'code', 'pre', 'span', 'img', 'table', 'thead', 'tbody', 'tr', 'th', 'td'],
    ALLOWED_ATTR: ['href', 'target', 'rel', 'src', 'alt', 'title'],
    ALLOWED_URI_REGEXP: /^(https:|blob:|\/)/i,
  });
}

/** Plain text to safe paragraphs, for feedback typed in a simple box. */
export function textToHtml(text: string): string {
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return text.trim().split(/\n{2,}/).map((p) => `<p>${esc(p).replace(/\n/g, '<br>')}</p>`).join('');
}

export function htmlToText(html: string): string {
  const d = document.createElement('div');
  d.innerHTML = DOMPurify.sanitize(html);
  return (d.textContent ?? '').trim();
}
