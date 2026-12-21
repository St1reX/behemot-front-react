import { ChevronRight, FolderCheck, Search } from 'lucide-react'
import { useEffect, useId, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Spinner } from '@/components/ui/spinner'
import type { MarketplaceListingCategory } from '@/types/marketplaceIntegrations/offers/offers.types'
import { useProductFormCategorySearch } from '@/hooks/product-form/useProductFormCategorySearch'

export function ProductFormCategoryPicker({ active, integrationId, selected, onSelect }: {
  active: boolean
  integrationId: string
  selected?: MarketplaceListingCategory
  onSelect: (category: MarketplaceListingCategory) => void
}) {
  const fieldId = useId()
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const [search, setSearch] = useState('')
  const [parents, setParents] = useState<MarketplaceListingCategory[]>([])
  const [browseRoot, setBrowseRoot] = useState(false)
  const phrase = text.trim()
  const waitingForInput = phrase.length === 1
  const debouncing = phrase !== search
  const parent = parents.at(-1)
  const browsing = !phrase && (browseRoot || Boolean(parent))
  const loadRoot = !search && !parent && browseRoot
  const showResults = open && !debouncing && (phrase.length >= 2 || browsing)

  useEffect(() => {
    const timeout = window.setTimeout(() => setSearch(phrase), 300)
    return () => window.clearTimeout(timeout)
  }, [phrase])

  const { categories, loading, error, retry } = useProductFormCategorySearch(
    integrationId, active && showResults, search, search ? undefined : parent?.id, loadRoot,
  )
  const selectedPath = selected?.path?.split(' › ') ?? []
  const selectedParents = selectedPath.at(-1) === selected?.name ? selectedPath.slice(0, -1) : selectedPath

  function chooseCategory(category: MarketplaceListingCategory) {
    if (category.leaf) {
      onSelect(category)
      setParents([])
      setBrowseRoot(false)
      setOpen(false)
    } else {
      setParents((current) => search ? [category] : [...current, category])
    }
    setText('')
    setSearch('')
  }

  return (
    <div className="min-w-0 space-y-2">
      <label htmlFor={fieldId} className="text-sm font-medium">Kategoria</label>
      <div className="relative">
        <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input id={fieldId} type="search" value={text} maxLength={120} className="pl-8" placeholder="Wyszukaj w całym katalogu"
          onFocus={() => setOpen(true)} onChange={(event) => {
            setOpen(true)
            setText(event.target.value)
          }} onKeyDown={(event) => {
            if (event.key === 'Escape') setOpen(false)
          }} />
      </div>
      {selected && <div className="flex items-start gap-3 rounded-lg border border-primary/25 bg-primary/5 p-3">
        <FolderCheck className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden="true" />
        <div className="min-w-0 space-y-1">
          <p className="text-sm text-muted-foreground">Wybrana kategoria</p>
          <p className="wrap-anywhere text-base font-semibold">{selected.name}</p>
          {selectedParents.length > 0 && <ol aria-label="Ścieżka kategorii" className="flex flex-wrap gap-x-1.5 gap-y-1 text-sm text-muted-foreground">
            {selectedParents.map((name, index) => <li key={`${index}-${name}`} className="flex min-w-0 items-center gap-1">
              <span className="wrap-anywhere">{name}</span><ChevronRight className="size-3 shrink-0" aria-hidden="true" />
            </li>)}
            <li className="font-medium text-foreground" aria-current="true">{selected.name}</li>
          </ol>}
        </div>
      </div>}
      {open && waitingForInput && <p className="text-xs text-muted-foreground">Wpisz co najmniej dwa znaki.</p>}
      {!phrase && !browsing && (
        <Button type="button" variant="link" size="sm" className="h-auto p-0" onClick={() => { setOpen(true); setBrowseRoot(true) }}>
          Przeglądaj kategorie
        </Button>
      )}
      {open && browsing && parent && (
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
          <Button type="button" variant="link" size="sm" className="h-auto p-0" onClick={() => setParents((current) => current.slice(0, -1))}>
            {parents.length > 1 ? 'Poziom wyżej' : 'Wróć do wyszukiwania'}
          </Button>
          <span>{parent?.path ?? parent?.name}</span>
        </div>
      )}
      {showResults && (
        <div className="space-y-2">
          {categories.length > 0 ? (
            <ul aria-label="Wyniki wyszukiwania kategorii" className="max-h-64 scroll-py-1 divide-y overflow-y-auto rounded-lg border">
              {categories.map((category) => (
                <li key={category.id}>
                  <Button type="button" variant="ghost" className="h-auto min-h-8 w-full justify-start gap-2 whitespace-normal text-left"
                    onClick={() => chooseCategory(category)}>
                    <span className="min-w-0 flex-1 wrap-anywhere">{category.path ?? category.name}</span>
                    {!category.leaf && <ChevronRight aria-label="Pokaż podkategorie" className="size-4 shrink-0" />}
                  </Button>
                </li>
              ))}
            </ul>
          ) : !error && !loading && (
            <p role="status" className="text-sm text-muted-foreground">
              {browsing ? 'Brak kategorii do wyświetlenia.' : 'Brak kategorii pasujących do wyszukiwanej frazy.'}
            </p>
          )}
          {loading && (
            <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
              <Spinner aria-hidden="true" /> Przeszukujemy katalog kategorii…
            </p>
          )}
          {error && (
            <div className="space-y-2">
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
              <Button type="button" size="sm" variant="outline" onClick={retry}>Ponów pobieranie</Button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
