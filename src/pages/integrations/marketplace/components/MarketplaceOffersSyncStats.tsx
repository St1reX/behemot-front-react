import { LoaderCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import type { MarketplaceListingsSyncCompletion, MarketplaceListingsSyncProgress } from '@/types/marketplaceIntegrations/offers/offers.types'

export function MarketplaceOffersSyncStats({ progress, result, isPending, error: requestError }: {
  progress: MarketplaceListingsSyncProgress | null
  result?: MarketplaceListingsSyncCompletion
  isPending: boolean
  error?: string
}) {
  const snapshot = result ?? progress
  const categories = snapshot?.categories
  const loading = isPending && (!progress || (!categories && progress.stage === 'loading' && progress.processed === 0))
  const offersFinished = Boolean(categories || result?.completed)
  const percent = offersFinished ? 100 : snapshot?.total ? Math.min(99, Math.floor(snapshot.processed / snapshot.total * 100)) : 0
  const unknownTotal = snapshot?.total === null
  const remaining = snapshot?.total == null ? null : Math.max(0, snapshot.total - snapshot.processed)
  const progressText = unknownTotal
    ? `Przetworzono ${snapshot?.processed ?? 0} ofert`
    : `Przetworzono ${snapshot?.processed ?? 0} / ${snapshot?.total ?? 0} ofert`
  const error = requestError ?? result?.error
  const status = error ? 'Synchronizacja przerwana' : result?.completed ? 'Synchronizacja zakończona'
    : progress?.stage === 'waiting' ? 'Oczekiwanie na integrację'
      : progress?.stage === 'loading' && progress.message ? progress.message
        : loading ? 'Pobieranie listy ofert…' : 'Powiązywanie ofert z produktami…'
  if (!snapshot && !isPending && !error) return null

  return <div className="space-y-4">
    {snapshot || isPending || error ? <div className="space-y-3">
      <p role="status" className="flex items-center gap-2 text-sm font-medium">
        {isPending && <LoaderCircle aria-hidden="true" className="size-4 animate-spin motion-reduce:animate-none" />}{status}
      </p>
      <Progress value={loading || unknownTotal ? null : percent} aria-label="Postęp synchronizacji ofert" aria-valuetext={progressText} />
      <p className="text-xs text-muted-foreground">
        {loading ? 'Odczyt ofert konta…' : progressText}
        {!loading && remaining !== null && ` · Pozostało ofert: ${remaining}`}
      </p>
      {isPending && progress?.stage === 'waiting' && <p className="text-sm text-muted-foreground">{progress.message}</p>}
      {snapshot && <dl className="grid grid-cols-2 gap-2 text-sm">
        {([
          ['Nowe powiązania', snapshot.counts.created], ['Odświeżone powiązania', snapshot.counts.existing],
          ['Brak SKU w ofercie', snapshot.counts.missingSku], ['Brak produktu z SKU', snapshot.counts.unmatched],
          ['Konflikty', snapshot.counts.conflict],
        ] as const).map(([label, count]) => <div key={label} className="rounded-lg bg-muted/40 p-3">
          <dt className="text-xs text-muted-foreground">{label}</dt><dd className="mt-1 font-medium tabular-nums">{count}</dd>
        </div>)}
      </dl>}
    </div> : null}
    {categories && (
      <div className="space-y-2 rounded-lg border p-3">
        <p className="text-sm font-medium">Katalog kategorii</p>
        {categories.reused ? (
          <p className="text-sm text-muted-foreground">Użyto zapisanego katalogu ({categories.processed} kategorii).</p>
        ) : (
          <dl className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-3">
            <div>
              <dt className="text-xs text-muted-foreground">{result?.completed ? 'Zapisane kategorie' : 'Pobrane kategorie'}</dt>
              <dd className="font-medium tabular-nums">{categories.processed}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Pobrane strony</dt>
              <dd className="font-medium tabular-nums">{categories.pages}</dd>
            </div>
            {categories.remainingBranches !== undefined && <div>
              <dt className="text-xs text-muted-foreground">Gałęzie w kolejce</dt>
              <dd className="font-medium tabular-nums">{categories.remainingBranches}</dd>
            </div>}
          </dl>
        )}
        {isPending && categories.pages > 0 && categories.remainingBranches === undefined && !categories.reused && (
          <p className="text-xs text-muted-foreground">API nie podaje w tych wynikach łącznej liczby kategorii.</p>
        )}
      </div>
    )}
    {error && <div role="alert" className="space-y-1 text-sm">
      <p className="text-destructive">{error}</p>
      <p className="text-muted-foreground">Zapisane powiązania pozostają w bazie. Możesz ponowić synchronizację.</p>
    </div>}
    {result && result.issues.length > 0 && <Collapsible className="text-sm">
      <CollapsibleTrigger render={<Button type="button" variant="outline" className="h-auto whitespace-normal" />}>Powody pominięcia ofert (pierwsze {result.issues.length})</CollapsibleTrigger>
      <CollapsibleContent><ul className="mt-3 space-y-3">
        {result.issues.map((issue) => <li key={issue.externalId} className="wrap-anywhere text-muted-foreground">
          <span className="font-medium text-foreground">Oferta {issue.externalId} · SKU: {issue.sku ?? 'brak'}</span><p>{issue.message}</p>
        </li>)}
      </ul></CollapsibleContent>
    </Collapsible>}
  </div>
}
