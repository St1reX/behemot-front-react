import { Combobox } from '@base-ui/react/combobox'
import { Check, ChevronDown, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'

interface SearchableOption {
  id: string
  label: string
}

export function SearchableSelect({ id, label, options, value, placeholder, disabled, clearable, loadMore, onChange }: {
  id?: string
  label?: string
  options: SearchableOption[]
  value: string
  placeholder: string
  disabled?: boolean
  clearable?: boolean
  loadMore?: { loading: boolean; failed: boolean; onClick: () => void }
  onChange: (value: string) => void
}) {
  return (
    <Combobox.Root
      items={options}
      value={options.find((option) => option.id === value) ?? null}
      onValueChange={(option) => { if (option || clearable) onChange(option?.id ?? '') }}
      itemToStringLabel={(option) => option.label}
      itemToStringValue={(option) => option.id}
      isItemEqualToValue={(option, selected) => option.id === selected.id}
      disabled={disabled}
    >
      <Combobox.InputGroup className="relative">
        <Combobox.Input id={id} aria-label={label} placeholder={placeholder} render={<Input className="pr-14" />} />
        <div className="absolute inset-y-0 right-1 flex items-center text-muted-foreground">
          {clearable && <Combobox.Clear aria-label="Usuń wybraną wartość" className="rounded p-1 hover:bg-muted focus-visible:focus-outline"><X className="size-4" /></Combobox.Clear>}
          <Combobox.Trigger aria-label="Pokaż opcje" className="rounded p-1 hover:bg-muted focus-visible:focus-outline"><ChevronDown className="size-4" /></Combobox.Trigger>
        </div>
      </Combobox.InputGroup>
      <Combobox.Portal>
        <Combobox.Positioner sideOffset={4} align="start" className="isolate z-60">
          <Combobox.Popup className={cn(
            'w-(--anchor-width) max-w-(--available-width) overflow-hidden rounded-lg border bg-popover text-sm text-popover-foreground shadow-md',
            loadMore && 'flex max-h-(--available-height) flex-col',
          )}>
            <Combobox.Empty className="px-3 py-2 text-muted-foreground empty:hidden">
              {loadMore ? 'Brak pasujących wyników w pobranych wartościach.' : 'Brak pasujących wyników.'}
            </Combobox.Empty>
            <Combobox.List className="max-h-[min(16rem,var(--available-height))] min-h-0 overflow-y-auto overscroll-contain p-1 empty:p-0">
              {(option: SearchableOption) => (
                <Combobox.Item key={option.id} value={option} className="flex items-center justify-between gap-2 rounded-md px-2 py-1.5 wrap-anywhere outline-none data-highlighted:bg-accent data-highlighted:text-accent-foreground">
                  {option.label}
                  <Combobox.ItemIndicator><Check className="size-4" /></Combobox.ItemIndicator>
                </Combobox.Item>
              )}
            </Combobox.List>
            {loadMore && (
              <div className="shrink-0 border-t p-1">
                <Button type="button" variant="ghost" size="sm" className="w-full justify-start"
                  aria-disabled={loadMore.loading}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => { if (!loadMore.loading) loadMore.onClick() }}>
                  {loadMore.loading ? 'Wczytywanie wartości…' : loadMore.failed ? 'Ponów pobieranie wartości' : 'Wczytaj więcej wartości'}
                </Button>
              </div>
            )}
          </Combobox.Popup>
        </Combobox.Positioner>
      </Combobox.Portal>
    </Combobox.Root>
  )
}
