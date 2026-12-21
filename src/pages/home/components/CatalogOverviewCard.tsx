import { useQuery } from '@tanstack/react-query'
import { ArrowUpRight } from 'lucide-react'
import { useId, useState } from 'react'
import { Link } from 'react-router'
import { productApiClient } from '@/api/products/ProductApiClient'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { ACTIONS } from '@/constants/actions'
import { ENTITIES } from '@/constants/entities'
import { LISTING_PUBLICATION_STATUSES } from '@/constants/listingPublicationStatuses'
import { useAccess } from '@/hooks/useAccess'
import { cn } from '@/lib/utils'

const views = ['Magazyn', 'Oferty'] as const
const colors = ['text-chart-2', 'text-chart-4', 'text-chart-1']
const percent = new Intl.NumberFormat('pl-PL', { style: 'percent', maximumFractionDigits: 1 })

export function CatalogOverviewCard() {
  const revealId = useId()
  const { requirePrivilege } = useAccess()
  const canRead = requirePrivilege(`${ENTITIES.PRODUCT}:${ACTIONS.READ}`)
  const [view, setView] = useState<typeof views[number]>('Magazyn')
  const [selected, setSelected] = useState<number | null>(null)
  const query = useQuery({
    queryKey: ['products'],
    queryFn: ({ signal }) => productApiClient.list(signal),
    enabled: canRead,
    staleTime: 30_000,
    retry: false,
  })
  const products = query.data ?? []
  const labels = view === 'Magazyn' ? ['Na stanie', 'Niedostępne', 'Stan nieznany'] : ['Z aktywną ofertą', 'Bez aktywnej oferty', 'Bez powiązań']
  const counts = [0, 0, 0]
  for (const product of products) {
    if (view === 'Magazyn') {
      counts[product.quantity === null ? 2 : product.quantity > 0 ? 0 : 1]++
    } else {
      const active = product.externalListings.some(({ publicationStatus }) => publicationStatus === LISTING_PUBLICATION_STATUSES.ACTIVE)
      counts[active ? 0 : product.externalListings.length ? 1 : 2]++
    }
  }
  const total = products.length
  const gap = counts.filter(Boolean).length > 1 ? 0.65 : 0
  const segments = counts.map((count, index) => ({
    label: labels[index], count, share: total ? count / total : 0,
    offset: total ? counts.slice(0, index).reduce((sum, value) => sum + value, 0) * 100 / total : 0,
  }))

  return (
    <Card className="@container/catalog gap-5 shadow-none @4xl/dashboard:col-span-4 [--card-spacing:--spacing(5)]">
      <CardHeader className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-base font-semibold">Przegląd katalogu</h2>
        {canRead && <div className="flex gap-1 rounded-lg bg-muted p-1" role="group" aria-label="Widok wykresu">
          {views.map((name) => (
            <Button key={name} type="button" size="sm" variant="ghost" aria-pressed={view === name}
              className="h-7 text-xs aria-pressed:bg-card aria-pressed:shadow-sm"
              onClick={() => { setView(name); setSelected(null) }}>{name}</Button>
          ))}
        </div>}
      </CardHeader>
      <CardContent className="flex flex-1 flex-col justify-center">
        {!canRead ? <p className="text-muted-foreground">Brak uprawnień do przeglądania produktów.</p>
          : query.isError || query.isPaused ? <div className="space-y-3">
            <p role="alert" className="text-destructive">{query.error?.message ?? 'Oczekiwanie na połączenie z internetem.'}</p>
            <Button variant="outline" size="sm" disabled={query.isFetching || query.isPaused} onClick={() => void query.refetch()}>Ponów odczyt</Button>
          </div>
          : query.isPending ? <Skeleton className="mx-auto size-56 rounded-full" />
            : !total ? <p className="text-center text-muted-foreground">Katalog jest pusty.</p>
              : <>
                <div className="grid flex-1 items-center gap-5 @lg/catalog:grid-cols-[minmax(0,1fr)_minmax(13rem,1fr)]">
                  <div className="relative mx-auto aspect-square w-full max-w-64">
                    <svg viewBox="0 0 240 240" className="size-full -rotate-90" aria-hidden="true">
                      <circle cx="120" cy="120" r="115" pathLength="120" fill="none" stroke="currentColor"
                        strokeWidth="4" strokeDasharray="0.13 0.87" className="text-muted-foreground/35" />
                      <circle cx="120" cy="120" r="92" fill="none" stroke="currentColor" strokeWidth="25" className="text-muted" />
                      <defs>
                        <mask id={revealId}>
                          <circle cx="120" cy="120" r="92" pathLength="100" fill="none" stroke="white" strokeWidth="36" strokeDasharray="100 100">
                            <animate attributeName="stroke-dashoffset" from="100" to="0" dur="900ms"
                              calcMode="spline" keyTimes="0;1" keySplines="0.22 0.61 0.36 1" />
                          </circle>
                        </mask>
                      </defs>
                      <g mask={`url(#${revealId})`} className="motion-reduce:mask-none">
                        {segments.map(({ label, share, offset }, index) => share > 0 && (
                          <circle key={label} cx="120" cy="120" r="92" pathLength="100" fill="none" stroke="currentColor"
                            strokeDasharray={`${share * 100 - Math.min(gap, share * 50)} 100`} strokeDashoffset={-offset}
                            strokeWidth={selected === index ? 32 : 25}
                            className={cn('transition-all motion-reduce:transition-none', colors[index], selected !== null && selected !== index && 'opacity-30')} />
                        ))}
                      </g>
                    </svg>
                    <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 text-center" aria-live="polite">
                      <strong className="text-3xl tracking-tight tabular-nums">
                        {selected === null ? total.toLocaleString('pl-PL') : percent.format(segments[selected].share)}
                      </strong>
                      <span className="max-w-1/2 text-xs text-muted-foreground">{selected === null ? 'Produkty ogółem' : segments[selected].label}</span>
                    </div>
                  </div>
                  <div className="space-y-1" role="group" aria-label="Wyróżnij grupę produktów">
                    {segments.map(({ label, count, share }, index) => (
                      <button key={label} type="button" aria-pressed={selected === index} onClick={() => setSelected(selected === index ? null : index)}
                        className="flex w-full cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5 text-left hover:bg-muted/60 aria-pressed:bg-muted">
                        <span className={cn('size-2.5 shrink-0 rounded-full bg-current', colors[index])} />
                        <span className="flex-1 text-sm">{label}</span>
                        <span className="text-right font-semibold tabular-nums">{count.toLocaleString('pl-PL')}
                          <span className="block text-xs font-normal text-muted-foreground">{percent.format(share)}</span>
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t pt-3 text-xs text-muted-foreground">
                  <span>{view === 'Magazyn' ? 'Według stanu magazynowego' : 'Według statusu publikacji'}</span>
                  <Link to="/products" className="inline-flex items-center gap-1 font-medium text-primary hover:underline">
                    Zobacz produkty <ArrowUpRight aria-hidden="true" className="size-3.5" />
                  </Link>
                </div>
              </>}
      </CardContent>
    </Card>
  )
}
