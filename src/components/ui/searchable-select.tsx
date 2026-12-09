import { Combobox } from '@base-ui/react/combobox'
import { Check, ChevronDown, X } from 'lucide-react'
import { Input } from '@/components/ui/input'

interface SearchableOption {
  id: string
  label: string
}

export function SearchableSelect({ id, label, options, value, placeholder, disabled, clearable, onChange }: {
  id?: string
  label?: string
  options: SearchableOption[]
  value: string
  placeholder: string
  disabled?: boolean
  clearable?: boolean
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
        <Combobox.Input id={id} aria-label={label} placeholder={placeholder} render={<Input className="pr-14 font-sans" />} />
        <div className="absolute inset-y-0 right-1 flex items-center text-muted-foreground">
          {clearable && <Combobox.Clear aria-label="Usuń wybraną wartość" className="rounded p-1 hover:bg-muted"><X className="size-4" /></Combobox.Clear>}
          <Combobox.Trigger aria-label="Pokaż opcje" className="rounded p-1 hover:bg-muted"><ChevronDown className="size-4" /></Combobox.Trigger>
        </div>
      </Combobox.InputGroup>
      <Combobox.Portal>
        <Combobox.Positioner sideOffset={4} align="start" className="isolate z-60">
          <Combobox.Popup className="w-(--anchor-width) max-w-(--available-width) overflow-hidden rounded-lg border bg-popover font-sans text-sm text-popover-foreground shadow-md">
            <Combobox.Empty className="px-3 py-2 text-muted-foreground empty:hidden">Brak pasujących wyników.</Combobox.Empty>
            <Combobox.List className="max-h-[min(16rem,var(--available-height))] overflow-y-auto overscroll-contain p-1 empty:p-0">
              {(option: SearchableOption) => (
                <Combobox.Item key={option.id} value={option} className="flex items-center justify-between gap-2 rounded-md px-2 py-1.5 wrap-anywhere outline-none data-highlighted:bg-accent data-highlighted:text-accent-foreground">
                  {option.label}
                  <Combobox.ItemIndicator><Check className="size-4" /></Combobox.ItemIndicator>
                </Combobox.Item>
              )}
            </Combobox.List>
          </Combobox.Popup>
        </Combobox.Positioner>
      </Combobox.Portal>
    </Combobox.Root>
  )
}
