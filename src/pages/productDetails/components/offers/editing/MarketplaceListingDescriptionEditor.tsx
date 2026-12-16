import { AlignLeft, ArrowDown, ArrowUp, Check, ChevronDown, ImageIcon, Plus, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { cn } from '@/lib/utils'
import { TemplateFieldEditor } from '@/pages/product-listing-templates/components/TemplateFieldEditor'
import type { ListingPlaceholder } from '@/types/product-listing-templates/productListingTemplate.types'
import type { MarketplaceListingDetails, MarketplaceListingImages } from '@/types/marketplaceIntegrations/offers/offers.types'
import { ProductImage } from '../../ProductImage'
import '@/pages/product-listing-templates/listing-template.css'

type Description = MarketplaceListingDetails['description']
type Item = Description[number]['items'][number]
type Section = { id: string; items: (Item & { id: string })[] }
type Layout = { label: string; columns: Item['type'][] }
type Gallery = (MarketplaceListingImages['images'][number] & { previewUrl?: string })[]

const layouts: Layout[] = [
  { label: 'Tekst', columns: ['TEXT'] },
  { label: 'Zdjęcie', columns: ['IMAGE'] },
  { label: 'Tekst + zdjęcie', columns: ['TEXT', 'IMAGE'] },
  { label: 'Zdjęcie + tekst', columns: ['IMAGE', 'TEXT'] },
  { label: 'Dwa zdjęcia', columns: ['IMAGE', 'IMAGE'] },
  { label: 'Dwa pola tekstowe', columns: ['TEXT', 'TEXT'] },
]
const noPlaceholders: ListingPlaceholder[] = []

export function MarketplaceListingDescriptionEditor({ initial, images, disabled, onChange, format }: {
  initial: Description
  images: Gallery
  disabled: boolean
  format: 'allegro' | 'erli'
  onChange: (description: Description) => void
}) {
  const [sections, setSections] = useState<Section[]>(() => initial.map(({ items }) => ({
    id: crypto.randomUUID(),
    items: items.map((item) => ({ ...item, id: crypto.randomUUID() })),
  })))
  const [activeSection, setActiveSection] = useState<string>()
  const [confirmation, setConfirmation] = useState<{
    section: Section
    layout?: Layout
  }>()
  const activeHeader = useRef<HTMLButtonElement>(null)
  const focusNewSection = useRef(false)

  useEffect(() => {
    if (focusNewSection.current && activeHeader.current) {
      focusNewSection.current = false
      activeHeader.current.focus()
    }
  }, [activeSection])

  const update = (next: Section[]) => {
    setSections(next)
    onChange(next.map(({ items }) => ({ items: items.map((item) => item.type === 'TEXT'
      ? { type: 'TEXT', content: item.content } : { type: 'IMAGE', url: item.url }) })))
  }
  const updateSection = (section: Section, items: Section['items']) =>
    update(sections.map((current) => current.id === section.id ? { ...section, items } : current))
  const moveSection = (index: number, offset: number) => {
    const next = [...sections]
    const [section] = next.splice(index, 1)
    next.splice(index + offset, 0, section)
    update(next)
  }
  const addSection = (layout: Layout) => {
    const id = crypto.randomUUID()
    focusNewSection.current = true
    update([...sections, { id, items: layout.columns.map(createItem) }])
    setActiveSection(id)
  }
  const applyLayout = (section: Section, layout: Layout, confirmed = false) => {
    const available = [...section.items]
    const items = layout.columns.map((type) => {
      const byType = available.findIndex((item) => item.type === type)
      return byType >= 0 ? available.splice(byType, 1)[0] : createItem(type)
    })
    if (!confirmed && available.some((item) => item.type === 'TEXT' ? item.content.trim() : item.url)) {
      setConfirmation({ section, layout })
      return
    }
    updateSection(section, items)
  }

  return (
    <section className="min-w-0 space-y-3 border-t pt-4" aria-label="Opis oferty">
      <h3 className="font-semibold">Opis oferty</h3>

      {sections.length === 0 && (
        <p className="rounded-lg border border-dashed px-4 py-5 text-sm text-muted-foreground">Opis jest pusty. Dodaj pierwszą sekcję.</p>
      )}

      {sections.length > 0 && (
        <ol className="space-y-2">
          {sections.map((section, index) => {
            const { id, items } = section
            const active = activeSection === id
            const currentLayout = layouts.find(({ columns }) => columns.length === items.length
              && columns.every((type, position) => items[position].type === type))
            const text = items.find((item) => item.type === 'TEXT' && item.content.trim())
            const summary = !active && text?.type === 'TEXT'
              ? new DOMParser().parseFromString(text.content, 'text/html').body.textContent?.trim() : ''
            const incomplete = items.some((item) => item.type === 'TEXT' ? !item.content.trim() : !item.url)
            const label = 'Sekcja ' + (index + 1)

            return (
              <li key={id} className={cn('min-w-0 overflow-hidden rounded-xl border bg-card', active && 'border-primary/40 ring-1 ring-primary/10')}>
                <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-1">
                  <Button ref={active ? activeHeader : undefined} type="button" variant="ghost"
                    id={id + '-toggle'} aria-controls={id + '-editor'} aria-expanded={active}
                    className="h-auto min-h-14 w-full min-w-0 justify-start gap-3 rounded-none whitespace-normal px-3 py-2 text-left"
                    onClick={() => setActiveSection(active ? undefined : id)}>
                    <LayoutPreview columns={items.map(({ type }) => type)} />
                    <span className="w-0 min-w-0 flex-1">
                      <span className="block font-medium">{label}<span className="ml-2 text-xs font-normal text-muted-foreground">{currentLayout?.label}</span></span>
                      {incomplete ? <span className="block text-xs font-normal text-muted-foreground">Do uzupełnienia</span>
                        : summary && <span className="block truncate text-xs font-normal text-muted-foreground">{summary}</span>}
                    </span>
                    {!active && items.map((item) => item.type === 'IMAGE' && item.url && (
                      <ProductImage key={item.id} as="span" src={images.find((image) => image.url === item.url)?.previewUrl ?? item.url} alt="" className="hidden size-9 shrink-0 sm:flex" lazy />
                    ))}
                    <ChevronDown aria-hidden="true" className={cn('text-muted-foreground', active && 'rotate-180')} />
                  </Button>
                  <div className="flex shrink-0 items-center gap-0.5 pr-2">
                    <Button type="button" variant="ghost" size="icon-sm" disabled={disabled || index === 0}
                      title="Przenieś w górę" aria-label={label + ' – przenieś w górę'} onClick={() => moveSection(index, -1)}>
                      <ArrowUp aria-hidden="true" />
                    </Button>
                    <Button type="button" variant="ghost" size="icon-sm" disabled={disabled || index === sections.length - 1}
                      title="Przenieś w dół" aria-label={label + ' – przenieś w dół'} onClick={() => moveSection(index, 1)}>
                      <ArrowDown aria-hidden="true" />
                    </Button>
                  </div>
                </div>

                <div id={id + '-editor'} role="region" aria-labelledby={id + '-toggle'} hidden={!active}>
                  {active && (
                    <div className="space-y-3 border-t p-3 sm:p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <LayoutMenu label="Zmień układ" current={currentLayout} disabled={disabled} onSelect={(layout) => applyLayout(section, layout)} />
                        <Button type="button" size="sm" variant="ghost" disabled={disabled}
                          className="text-destructive hover:text-destructive" onClick={() => setConfirmation({ section })}>
                          <Trash2 aria-hidden="true" />
                          Usuń sekcję
                        </Button>
                      </div>
                      <div className={cn('grid min-w-0 items-start gap-3', items.length > 1 && 'lg:grid-cols-2')}>
                        {items.map((item, position) => {
                          const updateItem = (next: Item) => updateSection(section, items.map((current) =>
                            current.id === item.id ? { ...next, id: current.id } : current))
                          const column = items.length > 1 ? position === 0 ? ' · lewa kolumna' : ' · prawa kolumna' : ''
                          return (
                            <div key={item.id} className="min-w-0">
                              {item.type === 'TEXT' ? (
                                <TemplateFieldEditor id={item.id} label={'Tekst' + column} richText format={format}
                                  placeholders={noPlaceholders} disabled={disabled} value={item.content}
                                  onChange={(content) => updateItem({ type: 'TEXT', content })} />
                              ) : (
                                <DescriptionImage label={'Zdjęcie' + column} url={item.url} images={images} disabled={disabled}
                                  onSelect={(url) => updateItem({ type: 'IMAGE', url })} />
                              )}
                            </div>
                          )
                        })}
                      </div>
                    </div>
                  )}
                </div>
              </li>
            )
          })}
        </ol>
      )}

      <LayoutMenu disabled={disabled || sections.length >= 100} onSelect={addSection} />

      <ConfirmDialog open={Boolean(confirmation)} variant="destructive"
        title={confirmation?.layout ? 'Zmienić układ sekcji?' : 'Usunąć sekcję opisu?'}
        description={confirmation?.layout
          ? 'Część treści z tej sekcji nie zmieści się w wybranym układzie i zostanie usunięta.'
          : 'Tekst i zdjęcia z tej sekcji zostaną usunięte z opisu po zapisaniu oferty.'}
        confirmLabel={confirmation?.layout ? 'Zmień układ' : 'Usuń sekcję'}
        onOpenChange={(open) => { if (!open) setConfirmation(undefined) }}
        onConfirm={() => {
          if (!confirmation) return
          if (confirmation.layout) applyLayout(confirmation.section, confirmation.layout, true)
          else {
            update(sections.filter(({ id }) => id !== confirmation.section.id))
            setActiveSection(undefined)
          }
          setConfirmation(undefined)
        }} />
    </section>
  )
}

function createItem(type: Item['type']): Section['items'][number] {
  const id = crypto.randomUUID()
  return type === 'TEXT' ? { id, type, content: '' } : { id, type, url: '' }
}

function LayoutPreview({ columns }: { columns: Item['type'][] }) {
  return (
    <span aria-hidden="true" className="flex h-7 w-11 shrink-0 items-stretch gap-0.5 rounded-md border bg-background p-0.5 text-muted-foreground">
      {columns.map((type, index) => {
        const Icon = type === 'TEXT' ? AlignLeft : ImageIcon
        return <span key={index} className="grid min-w-0 flex-1 place-items-center rounded-xs bg-muted"><Icon className="size-3!" /></span>
      })}
    </span>
  )
}

function LayoutMenu({ label, current, disabled, onSelect }: {
  label?: string
  current?: Layout
  disabled: boolean
  onSelect: (layout: Layout) => void
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button type="button" variant="outline" size="sm" />} disabled={disabled}>
        {label ?? <><Plus aria-hidden="true" /> Dodaj sekcję</>}
        <ChevronDown aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-56">
        {layouts.map((layout) => (
          <DropdownMenuItem key={layout.label} className="gap-2.5 px-2 py-1.5" onClick={() => onSelect(layout)}>
            <LayoutPreview columns={layout.columns} />
            <span className="flex-1">{layout.label}</span>
            {layout === current && <Check aria-label="Bieżący układ" />}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function DescriptionImage({ label, url, images, disabled, onSelect }: {
  label: string
  url: string
  images: Gallery
  disabled: boolean
  onSelect: (url: string) => void
}) {
  const [choosing, setChoosing] = useState(false)
  const galleryToggle = useRef<HTMLButtonElement>(null)
  const showGallery = (choosing || !url) && images.length > 0

  return (
    <div className="overflow-hidden rounded-xl border bg-card">
      <div className="flex min-h-12 flex-wrap items-center justify-between gap-2 border-b px-3 py-2">
        <p className="text-sm font-semibold">{label}</p>
        {url && images.length > 0 && (
          <Button ref={galleryToggle} type="button" variant="outline" size="sm" disabled={disabled} aria-expanded={showGallery}
            onClick={() => setChoosing((open) => !open)}>
            {showGallery ? 'Zamknij galerię' : 'Zmień zdjęcie'}
          </Button>
        )}
      </div>
      {showGallery ? (
        <div className="p-3">
          <p className="mb-2 text-xs text-muted-foreground">Wybierz zdjęcie z galerii oferty</p>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-4" role="group" aria-label={'Zdjęcia do wyboru – ' + label}>
            {images.map((image, index) => (
              <Button key={image.id} type="button" variant="outline" disabled={disabled} aria-pressed={url === image.url}
                aria-label={'Zdjęcie ' + (index + 1)} className="relative block aspect-square size-auto overflow-hidden p-0 aria-pressed:border-primary aria-pressed:ring-1 aria-pressed:ring-primary"
                onClick={() => {
                  onSelect(image.url)
                  setChoosing(false)
                  requestAnimationFrame(() => galleryToggle.current?.focus())
                }}>
                <ProductImage as="span" src={image.previewUrl ?? image.url} alt="" className="size-full rounded-none border-0" lazy />
                {url === image.url && <span className="absolute right-1 bottom-1 grid size-5 place-items-center rounded-full bg-primary text-primary-foreground"><Check className="size-3!" aria-hidden="true" /></span>}
              </Button>
            ))}
          </div>
        </div>
      ) : url ? (
        <ProductImage src={images.find((image) => image.url === url)?.previewUrl ?? url} alt={label + ' w opisie'} className="h-52 rounded-none border-0 sm:h-60" lazy />
      ) : (
        <div className="flex min-h-28 items-center gap-3 p-4 text-sm text-muted-foreground">
          <ImageIcon aria-hidden="true" className="size-5 shrink-0" />
          Dodaj zdjęcie do galerii oferty poniżej, aby użyć go w opisie.
        </div>
      )}
    </div>
  )
}
