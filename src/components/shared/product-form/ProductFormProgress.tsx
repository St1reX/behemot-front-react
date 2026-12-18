import { Check } from 'lucide-react'
import { cn } from '@/lib/utils'

const steps = [
  { id: 'fitments', label: 'Dopasowania' },
  { id: 'details', label: 'Dane produktu' },
  { id: 'listings', label: 'Ustawienia ofert' },
] as const

export type ProductFormStep = (typeof steps)[number]['id']

export function ProductFormProgress({ step }: { step: ProductFormStep }) {
  const activeIndex = steps.findIndex(({ id }) => id === step)

  return (
    <ol aria-label="Etapy formularza produktu" className="grid grid-cols-3 gap-1.5 rounded-xl border bg-card p-2 sm:gap-2">
      {steps.map(({ id, label }, index) => {
        const active = id === step
        const completed = index < activeIndex

        return (
          <li key={id} aria-current={active ? 'step' : undefined} className={cn(
            'flex min-h-16 min-w-0 flex-col items-center justify-center gap-1.5 rounded-lg px-1.5 py-2 text-center text-xs leading-tight sm:flex-row sm:gap-3 sm:text-sm',
            active ? 'bg-primary/10 font-semibold text-foreground ring-1 ring-inset ring-primary/40'
              : completed ? 'bg-muted/50 font-medium text-foreground' : 'text-muted-foreground',
          )}>
            <span aria-hidden="true" className={cn(
              'grid size-7 shrink-0 place-items-center rounded-full text-xs font-semibold tabular-nums',
              active ? 'bg-primary text-primary-foreground' : completed ? 'bg-primary/10 text-primary' : 'bg-muted',
            )}>
              {completed ? <Check className="size-3.5" /> : index + 1}
            </span>
            {label}
            {completed && <span className="sr-only"> — zakończony</span>}
          </li>
        )
      })}
    </ol>
  )
}
