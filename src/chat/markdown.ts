import DOMPurify from 'dompurify';
import { marked } from 'marked';

DOMPurify.addHook('afterSanitizeAttributes', (node) => {
  if (node.tagName === 'A') {
    node.setAttribute('target', '_blank');
    node.setAttribute('rel', 'noopener noreferrer');
  }
});

/** The agent's markdown as safe HTML. */
export function markdownHTML(text: string): string {
  return DOMPurify.sanitize(
    marked.parse(text, { async: false, gfm: true, breaks: true }),
    {
      ADD_ATTR: ['target']
    }
  );
}
