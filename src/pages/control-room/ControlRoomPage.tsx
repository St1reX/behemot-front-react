import { useQuery } from '@tanstack/react-query'
import { Archive, CircleAlert, CircleCheck, ListChecks, RefreshCw, RotateCcw } from 'lucide-react'
import { useState } from 'react'
import { marketplaceAccountsApiClient } from '@/api/marketplaceIntegrations/accounts/MarketplaceAccountsApiClient'
import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import { PageHeader } from '@/components/common/PageHeader'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { Progress } from '@/components/ui/progress'
import { Spinner } from '@/components/ui/spinner'
import { INTEGRATION_ENVIRONMENTS, MARKETPLACE_INTEGRATION_CHANNELS } from '@/constants/marketplaceIntegrations'
import { MarketplaceLogo } from '@/pages/integrations/marketplace/components/MarketplaceLogo'
import { EmagMarketLabel } from '@/pages/integrations/marketplace/components/emag/EmagMarketLabel'
import { useEmagEndOfLife } from './hooks/useEmagEndOfLife'
import { useNightlySync } from './hooks/useNightlySync'

const syncLabels = {
  idle: 'Brak ostatniego przebiegu w kolejce',
  queued: 'Oczekuje w kolejce',
  active: 'Synchronizacja w toku',
  completed: 'Zakończono przebieg',
  failed: 'Nie udało się zakończyć zadania',
}

export function ControlRoomPage() {
  const accounts = useQuery({
    queryKey: ['marketplaceIntegrations'],
    queryFn: ({ signal }) => marketplaceAccountsApiClient.list(signal),
    retry: false,
  })
  const enabled = accounts.data?.filter(({ channel, isEnabled, environment }) =>
    channel === MARKETPLACE_INTEGRATION_CHANNELS.EMAG && isEnabled && environment === INTEGRATION_ENVIRONMENTS.PRODUCTION) ?? []
  const [integrationId, setIntegrationId] = useState('')
  const [input, setInput] = useState('')
  const [confirming, setConfirming] = useState(false)
  const batch = useEmagEndOfLife()
  const { status, start, busy } = useNightlySync()
  const [confirmSync, setConfirmSync] = useState(false)
  const account = enabled.find(({ id }) => id === integrationId)
  const entries = input.split(';').map((entry) => entry.trim()).filter(Boolean)
  const ids = [...new Set(entries)]
  const invalid = ids.filter((id) => !/^[1-9]\d{0,9}$/.test(id) || Number(id) > 4_294_967_295)
  const ready = account && !accounts.isError && ids.length > 0 && !invalid.length && !batch.pending
  const completed = batch.results.length
  const failed = batch.results.filter((result) => 'error' in result).map(({ externalId }) => externalId)
  const remaining = [...failed, ...ids.slice(completed)]

  return (
    <div className="@container min-w-0 max-w-6xl space-y-6">
      <PageHeader title="Sterownia" description="Narzędzia serwisowe superadmina" />
      <Card className="gap-0 py-0">
        <CardHeader className="flex flex-wrap items-center gap-4 border-b p-5 @xl:p-6">
          <RefreshCw className="size-6 shrink-0" aria-hidden="true" />
          <div className="min-w-0 flex-1 basis-60 space-y-1">
            <CardTitle className="text-base leading-snug">Nocna synchronizacja marketplace</CardTitle>
            <p className="leading-relaxed text-muted-foreground">Codziennie o 03:00 czasu polskiego. Ręczne uruchomienie nie zmienia harmonogramu.</p>
          </div>
          <Button disabled={!status.data || status.isError || busy || start.isPending}
            onClick={() => { start.reset(); setConfirmSync(true) }}>
            {busy || start.isPending ? <Spinner /> : <RefreshCw />} Uruchom teraz
          </Button>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center gap-2 p-5 text-sm @xl:p-6" role="status">
          {status.isPending ? <><Spinner /> Sprawdzanie kolejki…</> : status.isError ? <>
            <span className="text-destructive">{status.error.message}</span>
            <Button size="sm" variant="outline" onClick={() => void status.refetch()}>Ponów</Button>
          </> : <>
            {status.data.state === 'failed' && <CircleAlert className="size-4 text-destructive" />}
            {syncLabels[status.data.state]}
            {status.data.timestamp && <span className="text-muted-foreground">· {new Date(status.data.timestamp).toLocaleString('pl-PL')}</span>}
          </>}
        </CardContent>
      </Card>
      <ConfirmDialog open={confirmSync} onOpenChange={setConfirmSync} title="Uruchomić nocną synchronizację?"
        description="Behemot zaktualizuje kategorie i statusy ofert legacy, sprawdzi oferty zarządzane i wyśle raport XLSX. Zadanie działa w tle."
        confirmLabel="Uruchom" pendingLabel="Dodawanie do kolejki…" isPending={start.isPending} error={start.error?.message}
        onConfirm={() => start.mutate(undefined, { onSuccess: () => setConfirmSync(false) })} />
      <Card className="gap-0 py-0">
        <CardHeader className="flex flex-wrap items-center gap-x-4 gap-y-3 border-b p-5 @xl:p-6">
          <MarketplaceLogo channel={MARKETPLACE_INTEGRATION_CHANNELS.EMAG} className="h-7 w-20 shrink-0 object-contain" />
          <div className="min-w-0 flex-1 basis-60 space-y-1">
            <CardTitle className="text-base leading-snug">Wycofanie ofert z eMAG</CardTitle>
            <p className="leading-relaxed text-muted-foreground">Status End of Life (2) kończy sprzedaż na wybranym koncie. Produkt i powiązania zostają w Behemocie.</p>
          </div>
        </CardHeader>
        <CardContent className="grid min-w-0 grid-cols-1 p-0 @4xl:grid-cols-2">
          <div className="min-w-0 space-y-5 p-5 @xl:p-6">
            {accounts.isPending ? <p role="status" className="flex items-center gap-2"><Spinner /> Wczytywanie kont…</p>
              : accounts.error || !enabled.length ? <div className="space-y-3">
                <p role="alert" className="wrap-anywhere">{accounts.error?.message ?? 'Brak włączonych kont produkcyjnych eMAG.'}</p>
                <Button variant="outline" disabled={accounts.isFetching} onClick={() => void accounts.refetch()}>Odśwież konta</Button>
              </div> : <>
                <div className="flex min-w-0 flex-col gap-2">
                  <label htmlFor="emag-account" className="text-sm font-medium">Konto eMAG</label>
                  <NativeSelect id="emag-account" className="w-full min-w-0 [&_select]:h-10 [&_select]:truncate" value={integrationId} disabled={batch.pending}
                    onChange={(event) => { if (integrationId) setInput(''); setIntegrationId(event.target.value); batch.reset() }}>
                    <NativeSelectOption value="">Wybierz konto</NativeSelectOption>
                    {enabled.map(({ id, name, market }) => <NativeSelectOption key={id} value={id}>{name} · {market}</NativeSelectOption>)}
                  </NativeSelect>
                </div>
                <div className="flex min-w-0 flex-col gap-2">
                  <label htmlFor="emag-ids" className="text-sm font-medium">ID ofert sprzedawcy</label>
                  <textarea id="emag-ids" rows={5} spellCheck={false} placeholder="12345; 23456; 34567"
                    className="min-h-28 w-full min-w-0 resize-y rounded-lg border border-input bg-transparent px-3 py-2.5 font-mono text-sm leading-relaxed outline-none focus-visible:border-ring focus-visible:focus-outline disabled:opacity-50"
                    value={input} disabled={batch.pending} aria-invalid={invalid.length > 0} aria-describedby="emag-hint"
                    onChange={(event) => { setInput(event.target.value); batch.reset() }} />
                  <p id="emag-hint" className="text-xs leading-relaxed text-muted-foreground">Wklej ID ofert z konta eMAG. Kolejne numery oddziel średnikiem. Pomiń kody EAN i SKU.</p>
                  {invalid.length > 0 && <p role="alert" className="text-sm wrap-anywhere text-destructive">Nieprawidłowe ID: {invalid.join(', ')}</p>}
                  {entries.length > ids.length && <p className="text-xs text-muted-foreground">Pominięte powtórzenia: {entries.length - ids.length}</p>}
                </div>
                <div className="flex flex-col gap-3 border-t pt-5 @sm:flex-row @sm:flex-wrap @sm:items-center @sm:justify-between">
                  <span className="text-sm text-muted-foreground">Unikalne ID: {ids.length}</span>
                  {batch.pending ? <Button variant="outline" onClick={batch.stop}>Zatrzymaj po tej ofercie</Button>
                    : <Button variant="destructive" disabled={!ready || completed > 0} onClick={() => setConfirming(true)}>
                      <Archive /> Wycofaj oferty
                    </Button>}
                </div>
              </>}
          </div>
          <section aria-label="Wyniki operacji" className="flex min-w-0 flex-col gap-4 border-t bg-muted/25 p-5 @xl:p-6 @4xl:border-t-0 @4xl:border-l">
            <h3 className="font-semibold leading-5">Wyniki operacji</h3>
            {!batch.pending && !completed ? (
              <div className="flex flex-1 flex-col items-center justify-center gap-3 rounded-lg border border-dashed bg-card/60 px-4 py-8 text-center text-muted-foreground">
                <ListChecks className="size-7" aria-hidden="true" />
                <p className="max-w-64 leading-relaxed">Po zatwierdzeniu listy zobaczysz tu wynik dla każdej oferty.</p>
              </div>
            ) : <>
              <div role="status" className="flex flex-wrap items-center gap-2 text-sm font-medium">
                {batch.pending && <Spinner />}
                {batch.pending ? 'Przetwarzanie' : completed < ids.length ? 'Przerwano' : 'Zakończono'} · {completed} z {ids.length}
              </div>
              <Progress aria-label="Postęp wycofywania ofert" value={100 * completed / ids.length} />
              <dl className="grid grid-cols-[repeat(auto-fit,minmax(6rem,1fr))] gap-3 rounded-lg border bg-card p-3 text-xs text-muted-foreground [&_dd]:mt-1 [&_dd]:text-lg [&_dd]:font-semibold [&_dd]:tabular-nums">
                <div><dt>Potwierdzone</dt><dd className="text-foreground">{completed - failed.length}</dd></div>
                <div><dt>Błędy</dt><dd className={failed.length ? 'text-destructive' : 'text-foreground'}>{failed.length}</dd></div>
                <div><dt>Pozostało</dt><dd className="text-foreground">{ids.length - completed}</dd></div>
              </dl>
              <ul className="max-h-80 min-w-0 divide-y overflow-y-auto">
                {batch.results.map((result) => (
                  <li key={result.externalId} className="grid grid-cols-[1rem_auto_minmax(0,1fr)] items-center gap-x-2 gap-y-1 py-3 text-sm">
                    {'error' in result ? <CircleAlert className="size-4 text-destructive" /> : <CircleCheck className="size-4 text-primary" />}
                    <span className="font-mono">{result.externalId}</span>
                    {'error' in result ? <span className="col-span-2 col-start-2 row-start-2 wrap-anywhere text-destructive">{result.error}</span>
                      : <span className="text-right text-muted-foreground">{result.alreadyEnded ? 'Już miała EOL' : 'Ustawiono EOL'}</span>}
                  </li>
                ))}
              </ul>
              {!batch.pending && <div className="flex flex-wrap gap-2">
                {remaining.length > 0 && <Button variant="outline" className="h-auto max-w-full py-2 whitespace-normal" onClick={() => { setInput(remaining.join('; ')); batch.reset() }}>
                  <RotateCcw /> Wczytaj niepotwierdzone ({remaining.length})
                </Button>}
                <Button variant="ghost" onClick={() => { setInput(''); batch.reset() }}>Nowa lista</Button>
              </div>}
            </>}
          </section>
        </CardContent>
      </Card>
      <ConfirmDialog open={confirming} onOpenChange={setConfirming} title="Wycofać oferty z eMAG?" variant="destructive"
        description={<>
          <span className="flex flex-wrap items-center gap-2"><strong className="min-w-0 wrap-anywhere">{account?.name}</strong><EmagMarketLabel market={account?.market ?? null} /></span>
          <span className="mt-3 block">Liczba ofert do oznaczenia jako End of Life: {ids.length}. Sprawdź ID przed wycofaniem ofert ze sprzedaży.</span>
          <span className="mt-2 block max-h-40 overflow-auto rounded-md bg-muted p-3 font-mono text-xs wrap-anywhere">{ids.join('; ')}</span>
        </>}
        confirmLabel="Ustaw EOL" onConfirm={() => { setConfirming(false); if (ready) batch.run({ integrationId, ids }) }} />
    </div>
  )
}
