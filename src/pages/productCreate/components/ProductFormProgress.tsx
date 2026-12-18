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
    <ol aria-label="Etapy formularza produktu" className="grid grid-cols-3 gap-1 rounded-xl border bg-card p-1.5">
      {steps.map(({ id, label }, index) => {
        const active = id === step
        const completed = index < activeIndex

        return (
          <li key={id} aria-current={active ? 'step' : undefined} className={cn(
            'flex min-w-0 flex-col items-center gap-1.5 rounded-lg px-1.5 py-2 text-center text-xs leading-tight sm:flex-row sm:justify-center sm:gap-2.5 sm:text-sm',
            active ? 'bg-accent font-semibold text-accent-foreground' : 'text-muted-foreground',
          )}>
            <span aria-hidden="true" className={cn(
              'grid size-6 shrink-0 place-items-center rounded-full text-xs font-semibold tabular-nums',
              active ? 'bg-primary text-primary-foreground' : 'bg-muted',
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
