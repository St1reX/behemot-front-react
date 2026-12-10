import { Node, type Editor } from '@tiptap/core'
import { EditorContent, useEditor } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import { Bold, Italic, Heading1, Heading2, Heading3, List, ListOrdered, Undo2, Redo2, Underline } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import type { ListingPlaceholder } from '@/types/product-listing-templates/productListingTemplate.types'
import { templateVariables } from '../editor/templateVariables'
import { serializeTemplateHtml, toEditorHtml } from '../listingTemplate.utils'

const singleLineDocument = Node.create({ name: 'doc', topNode: true, content: 'paragraph' })
const descriptionImage = Node.create({
  name: 'descriptionImage',
  group: 'block',
  atom: true,
  addAttributes: () => ({ src: { default: '' }, alt: { default: '' } }),
  parseHTML: () => [{ tag: 'img[src]', getAttrs: (element) => /^https?:\/\//i.test(element.getAttribute('src') ?? '') ? null : false }],
  renderHTML: ({ HTMLAttributes }) => ['img', { ...HTMLAttributes, loading: 'lazy', referrerpolicy: 'no-referrer' }],
})

interface TemplateFieldEditorProps {
  id: string
  label: string
  value: string
  placeholders: ListingPlaceholder[]
  richText?: boolean
  allowImages?: boolean
  format?: 'allegro' | 'erli'
  disabled?: boolean
  active?: boolean
  error?: string
  onChange: (value: string) => void
  onBlur?: () => void
  onFocus?: (editor: Editor) => void
}

export function TemplateFieldEditor({
  id, label, value, placeholders, richText = false, allowImages = false, disabled = false,
  active, error, format, onChange, onBlur, onFocus,
}: TemplateFieldEditorProps) {
  const marketplace = Boolean(format)
  const [initialContent] = useState(() => toEditorHtml(value, richText))
  const editorValue = useRef(value)
  const extensions = useMemo(() => [
    StarterKit.configure({
      document: richText ? undefined : false,
      heading: richText ? { levels: format === 'allegro' ? [1, 2] : format === 'erli' ? [1, 2, 3] : [2, 3] } : false,
      bold: richText ? undefined : false,
      italic: richText && !marketplace ? undefined : false,
      underline: richText && !marketplace ? undefined : false,
      strike: richText && !marketplace ? undefined : false,
      bulletList: richText ? undefined : false,
      orderedList: richText ? undefined : false,
      listItem: richText ? undefined : false,
      listKeymap: richText ? undefined : false,
      hardBreak: richText && format !== 'allegro' ? undefined : false,
      blockquote: richText && !marketplace ? undefined : false,
      trailingNode: false,
      code: false,
      codeBlock: false,
      horizontalRule: false,
      link: false,
    }),
    ...(!richText ? [singleLineDocument] : []),
    ...(richText && allowImages ? [descriptionImage] : []),
    templateVariables(placeholders),
  ], [richText, allowImages, placeholders, format, marketplace])
  const editor = useEditor({
    extensions,
    content: initialContent,
    editable: !disabled,
    shouldRerenderOnTransaction: true,
    editorProps: {
      attributes: {
        id,
        role: 'textbox',
        'aria-label': label,
        'aria-multiline': String(richText),
        'aria-readonly': String(disabled),
        'aria-invalid': String(Boolean(error)),
        ...(error ? { 'aria-describedby': `${id}-error` } : {}),
        class: richText ? 'template-editor-content' : 'template-editor-content template-editor-title',
      },
      handleKeyDown: (_view, event) => !richText && event.key === 'Enter',
      transformPastedText: (text) => richText ? text : text.replace(/[\r\n]+/g, ' '),
    },
    onUpdate: ({ editor: current }) => {
      const nextValue = current.isEmpty ? '' : richText
        ? serializeTemplateHtml(current.getHTML())
        : current.getText({ blockSeparator: ' ' })
      editorValue.current = nextValue
      onChange(nextValue)
    },
    onFocus: ({ editor: current }) => onFocus?.(current),
    onBlur,
  })

  useEffect(() => { editor?.setEditable(!disabled, false) }, [editor, disabled])
  useEffect(() => {
    if (editor && editorValue.current !== value) {
      editor.commands.setContent(toEditorHtml(value, richText), { emitUpdate: false })
      editorValue.current = value
    }
  }, [editor, value, richText])
  const tools = editor ? [
    { label: 'Pogrubienie', icon: Bold, active: editor.isActive('bold'), run: () => editor.chain().focus().toggleBold().run() },
    ...(marketplace ? [
      { label: 'Nagłówek 1', icon: Heading1, active: editor.isActive('heading', { level: 1 }), run: () => editor.chain().focus().toggleHeading({ level: 1 }).run() },
    ] : [
      { label: 'Kursywa', icon: Italic, active: editor.isActive('italic'), run: () => editor.chain().focus().toggleItalic().run() },
      { label: 'Podkreślenie', icon: Underline, active: editor.isActive('underline'), run: () => editor.chain().focus().toggleUnderline().run() },
    ]),
    ...(format !== 'allegro' ? [
      { label: 'Nagłówek 3', icon: Heading3, active: editor.isActive('heading', { level: 3 }), run: () => editor.chain().focus().toggleHeading({ level: 3 }).run() },
    ] : []),
    { label: 'Nagłówek 2', icon: Heading2, active: editor.isActive('heading', { level: 2 }), run: () => editor.chain().focus().toggleHeading({ level: 2 }).run() },
    { label: 'Lista punktowana', icon: List, active: editor.isActive('bulletList'), run: () => editor.chain().focus().toggleBulletList().run() },
    { label: 'Lista numerowana', icon: ListOrdered, active: editor.isActive('orderedList'), run: () => editor.chain().focus().toggleOrderedList().run() },
  ] : []

  return (
    <section className={cn('overflow-hidden rounded-xl border bg-card', active && 'border-primary', error && 'border-destructive')}>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3">
        <label htmlFor={id} className="text-sm font-semibold">{label}</label>
        <span className="text-xs text-muted-foreground">{richText ? 'Tekst formatowany' : 'Tekst w jednej linii'}</span>
      </div>
      {!disabled && editor && (
        <div role="group" aria-label={`Formatowanie: ${label}`} className="flex flex-wrap gap-1 border-b bg-muted/30 px-3 py-2">
          {richText && tools.map((tool) => (
            <Button key={tool.label} type="button" variant={tool.active ? 'secondary' : 'ghost'} size="icon-sm"
              title={tool.label} aria-label={tool.label} aria-pressed={tool.active}
              onMouseDown={(event) => event.preventDefault()} onClick={tool.run}>
              <tool.icon aria-hidden="true" />
            </Button>
          ))}
          <Button type="button" variant="ghost" size="icon-sm" title="Cofnij" aria-label="Cofnij" disabled={!editor.can().undo()}
            onMouseDown={(event) => event.preventDefault()} onClick={() => editor.chain().focus().undo().run()}><Undo2 aria-hidden="true" /></Button>
          <Button type="button" variant="ghost" size="icon-sm" title="Ponów" aria-label="Ponów" disabled={!editor.can().redo()}
            onMouseDown={(event) => event.preventDefault()} onClick={() => editor.chain().focus().redo().run()}><Redo2 aria-hidden="true" /></Button>
        </div>
      )}
      <EditorContent editor={editor} />
      {error && <p id={`${id}-error`} role="alert" className="px-4 pb-3 text-xs text-destructive">{error}</p>}
    </section>
  )
}
