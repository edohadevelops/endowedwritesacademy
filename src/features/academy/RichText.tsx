import { useEffect, useState } from 'react';
import { useEditor, useEditorState, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Placeholder from '@tiptap/extension-placeholder';
import { Bold, Italic, List, ListOrdered, Quote, Heading2, Link2, Undo2, Redo2, Unlink } from 'lucide-react';
import { sanitizeLessonHtml } from './html';

/**
 * A plain, friendly writing box for lesson notes, case scenarios, workbook
 * chapters, instructions and feedback. Reads and writes clean HTML.
 */
export function RichText({ value, onChange, label, id, placeholder = 'Start typing…', minHeight = 'min-h-40' }: { value: string; onChange: (html: string) => void; label: string; id: string; placeholder?: string; minHeight?: string }) {
  const [linking, setLinking] = useState(false);
  const [href, setHref] = useState('');
  const editor = useEditor({
    extensions: [StarterKit.configure({ heading: { levels: [2, 3] }, link: { openOnClick: false, autolink: true, protocols: ['https'] } }), Placeholder.configure({ placeholder })],
    content: sanitizeLessonHtml(value || ''),
    editorProps: { attributes: { id, 'aria-label': label, role: 'textbox', 'aria-multiline': 'true', class: `prose-lesson ${minHeight} px-4 py-3 focus:outline-none` } },
    onUpdate: ({ editor: e }) => onChange(e.isEmpty ? '' : e.getHTML()),
  });
  // Keep in step when the parent swaps the record being edited.
  useEffect(() => {
    if (editor && !editor.isFocused && sanitizeLessonHtml(value || '') !== editor.getHTML() && !(editor.isEmpty && !value)) editor.commands.setContent(sanitizeLessonHtml(value || ''), { emitUpdate: false });
  }, [value, editor]);
  const st = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      bold: !!e?.isActive('bold'), italic: !!e?.isActive('italic'), bullet: !!e?.isActive('bulletList'), ordered: !!e?.isActive('orderedList'),
      quote: !!e?.isActive('blockquote'), h2: !!e?.isActive('heading', { level: 2 }), link: !!e?.isActive('link'), undo: !!e?.can().undo(), redo: !!e?.can().redo(),
    }),
  });
  if (!editor) return null;
  const B = ({ on, label: l, active, disabled, children }: { on: () => void; label: string; active?: boolean; disabled?: boolean; children: React.ReactNode }) => (
    <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={on} aria-label={l} data-tip={l} aria-pressed={active} disabled={disabled}
      className={`inline-flex h-8 w-8 items-center justify-center rounded disabled:opacity-35 ${active ? 'bg-obsidian text-ivory' : 'text-charcoal hover:bg-ink/[0.07]'}`}>{children}</button>
  );
  const applyLink = () => {
    const url = href.trim();
    if (!url) editor.chain().focus().unsetLink().run();
    else editor.chain().focus().extendMarkRange('link').setLink({ href: /^https:\/\//i.test(url) ? url : `https://${url.replace(/^http:\/\//i, '')}` }).run();
    setLinking(false); setHref('');
  };
  return (
    <div className="overflow-hidden rounded-md border border-line bg-paper focus-within:border-accent focus-within:ring-2 focus-within:ring-accent/20">
      <div className="flex flex-wrap items-center gap-0.5 border-b border-line bg-ivory/70 px-1.5 py-1" role="toolbar" aria-label={`${label} formatting`}>
        <B on={() => editor.chain().focus().toggleBold().run()} label="Bold" active={st?.bold}><Bold className="h-4 w-4" /></B>
        <B on={() => editor.chain().focus().toggleItalic().run()} label="Italic" active={st?.italic}><Italic className="h-4 w-4" /></B>
        <B on={() => editor.chain().focus().toggleHeading({ level: 2 }).run()} label="Heading" active={st?.h2}><Heading2 className="h-4 w-4" /></B>
        <B on={() => editor.chain().focus().toggleBulletList().run()} label="Bullet list" active={st?.bullet}><List className="h-4 w-4" /></B>
        <B on={() => editor.chain().focus().toggleOrderedList().run()} label="Numbered list" active={st?.ordered}><ListOrdered className="h-4 w-4" /></B>
        <B on={() => editor.chain().focus().toggleBlockquote().run()} label="Quote" active={st?.quote}><Quote className="h-4 w-4" /></B>
        {st?.link ? <B on={() => editor.chain().focus().unsetLink().run()} label="Remove link" active><Unlink className="h-4 w-4" /></B> : <B on={() => setLinking((v) => !v)} label="Add link" active={linking}><Link2 className="h-4 w-4" /></B>}
        <span className="mx-1 h-5 w-px bg-line" aria-hidden />
        <B on={() => editor.chain().focus().undo().run()} label="Undo" disabled={!st?.undo}><Undo2 className="h-4 w-4" /></B>
        <B on={() => editor.chain().focus().redo().run()} label="Redo" disabled={!st?.redo}><Redo2 className="h-4 w-4" /></B>
      </div>
      {linking && (
        <div className="flex gap-2 border-b border-line bg-ivory/70 p-2">
          <input className="input flex-1 py-1.5 text-sm" value={href} onChange={(e) => setHref(e.target.value)} placeholder="https://…" aria-label="Link address" autoFocus onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); applyLink(); } if (e.key === 'Escape') setLinking(false); }} />
          <button type="button" className="btn btn-primary btn-sm" onClick={applyLink}>Add</button>
        </div>
      )}
      <EditorContent editor={editor} />
    </div>
  );
}
