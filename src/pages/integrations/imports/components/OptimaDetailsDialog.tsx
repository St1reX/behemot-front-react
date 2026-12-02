import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Database, Download, FileSpreadsheet, LoaderCircle, RefreshCw } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useBlocker } from 'react-router'
import { importsApiClient } from '@/api/imports/ImportsApiClient'
import { saveDownloadedFile } from '@/api/files/download'
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Progress } from '@/components/ui/progress'
import { useAccess } from '@/hooks/useAccess'
import type { OptimaImportProgress, OptimaIntegration } from '@/types/imports/imports.types'

export function OptimaDetailsDialog({ integration, onClose }: {
  integration: OptimaIntegration
  onClose: () => void
}) {
  const syncSteps = [
      {
          title: 'Aktualizacja produktów Bolmy',
          description: 'Dopasujemy towary po SKU i zaktualizujemy istniejące produkty legacy. Synchronizacja nie tworzy nowych produktów.',
      },
      {
          title: 'Cena, nazwa i parametry',
          description: `Pobierzemy nazwę towaru, cenę z cennika ${integration.priceList} (${integration.priceType} ${integration.currency}), wagę w kg oraz wymiary w cm. Puste pola i zera pozostawią obecne wartości.`,
      },
      {
          title: 'Audyt i raport',
          description: 'Każdy produkt zapisujemy osobno wraz z audytem. Raport XLSX zawiera arkusze INFO, WARNING i ERROR oraz wartości przed i po synchronizacji.',
      },
  ]
  const queryClient = useQueryClient()
  const { requireRole } = useAccess()
  const canImport = requireRole(['admin', 'superadmin'])
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [progress, setProgress] = useState<OptimaImportProgress | null>(null)
  const abortController = useRef<AbortController | null>(null)
  useEffect(() => () => abortController.current?.abort(), [])
  const download = useMutation({
    mutationFn: (importId?: string) => importsApiClient.downloadOptimaReport(importId),
    retry: false,
    onSuccess: saveDownloadedFile,
  })
  const sync = useMutation({
    mutationFn: () => {
      abortController.current = new AbortController()
      return importsApiClient.importOptimaProducts(setProgress, abortController.current.signal)
    },
    retry: false,
    onMutate: () => { setProgress(null); download.reset() },
    onSuccess: (result) => { download.mutate(result.importId) },
    onSettled: () => {
      abortController.current = null
      void queryClient.invalidateQueries({ queryKey: ['products'] })
      void queryClient.invalidateQueries({ queryKey: ['audit-logs'] })
    },
  })
  const blocker = useBlocker(sync.isPending)
  useEffect(() => {
    if (blocker.state === 'blocked') blocker.reset()
  }, [blocker])
  useEffect(() => {
    if (!sync.isPending) return
    const preventUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', preventUnload)
    return () => window.removeEventListener('beforeunload', preventUnload)
  }, [sync.isPending])

  const counts = sync.data?.summary.counts ?? progress?.counts
  const processed = sync.data?.processed ?? progress?.processed ?? 0
  const total = sync.data?.total ?? progress?.total ?? 0
  const loading = sync.isPending && (!progress || progress.stage === 'loading')
  const percent = total ? Math.min(100, Math.round(processed / total * 100)) : sync.data?.summary.completed ? 100 : 0
  const stageLabel = sync.data
    ? sync.data.summary.completed ? 'Synchronizacja zakończona' : 'Synchronizacja przerwana'
    : loading ? 'Ustalanie produktów do synchronizacji…'
      : progress?.stage === 'reporting' ? 'Przygotowywanie raportu…' : 'Aktualizowanie produktów…'

  return (
    <>
      <Dialog open onOpenChange={(open) => { if (!open && !sync.isPending) onClose() }}>
        <DialogContent className="flex max-h-[calc(100dvh-2rem)] flex-col overflow-hidden font-sans sm:max-w-xl" showCloseButton={!sync.isPending}>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><Database aria-hidden="true" className="size-5" />{integration.name}</DialogTitle>
            <DialogDescription>Aktualizacja danych produktów z katalogu Bolmy.</DialogDescription>
          </DialogHeader>
          <div className="min-h-0 space-y-5 overflow-y-auto py-2">
            <div className="rounded-xl border bg-muted/20 p-4">
              <dl className="grid grid-cols-2 gap-4 text-sm">
                <div><dt className="text-xs text-muted-foreground">Źródło</dt><dd className="mt-1 font-medium">{integration.engine}</dd></div>
                <div><dt className="text-xs text-muted-foreground">Cennik</dt><dd className="mt-1 font-medium">{integration.priceList} · {integration.priceType} {integration.currency}</dd></div>
              </dl>
              {!integration.isConfigured && <p className="mt-3 text-sm text-muted-foreground">Połączenie wymaga konfiguracji przez administratora.</p>}
            </div>
            <p className="text-sm leading-relaxed text-muted-foreground">
              Synchronizacja aktualizuje nazwę towaru, cenę, wagę oraz długość, szerokość i wysokość. Obejmuje istniejące produkty legacy z aktywnymi SKU katalogu Bolmy. Puste pola i zera w Optimie pozostawiają obecne wartości.
            </p>

            {(sync.isPending || progress || sync.data) && <section aria-label="Postęp synchronizacji" className="space-y-4 rounded-xl border p-4">
              <div className="flex items-center justify-between gap-3 text-sm">
                <p role="status" className="flex items-center gap-2 font-medium">
                  {sync.isPending && <LoaderCircle aria-hidden="true" className="size-4 animate-spin motion-reduce:animate-none" />}
                  {sync.error ? 'Połączenie z importem przerwane' : stageLabel}
                </p>
                {!loading && <span className="tabular-nums text-muted-foreground">{percent}%</span>}
              </div>
              <Progress value={loading ? null : percent} aria-label="Przetworzone produkty" aria-valuetext={`${processed} z ${total} produktów`} />
              <p className="text-sm text-muted-foreground">{loading ? 'Odczyt danych źródłowych i produktów.' : `Przetworzono ${processed} / ${total} produktów`}</p>
              <dl className="grid grid-cols-2 gap-3 text-sm">
                {([
                  ['Uzupełnione', counts?.updated ?? 0], ['Bez zmian', counts?.existing ?? 0],
                  ['Pominięte', counts?.skipped ?? 0], ['Konflikty', counts?.conflict ?? 0], ['Błędy', counts?.error ?? 0],
                ] as const).map(([label, count]) => <div key={label} className="flex items-center justify-between gap-2 rounded-lg bg-muted/40 px-3 py-2">
                  <dt className="text-muted-foreground">{label}</dt><dd className="font-medium tabular-nums">{count}</dd>
                </div>)}
              </dl>
            </section>}

            {sync.data && <div role="status" className="space-y-1 rounded-xl border bg-muted/20 p-4 text-sm">
              <p className="font-medium">Raport jest gotowy</p>
              <p className="text-muted-foreground">{sync.data.summary.fatalError ?? (total === 0
                ? 'Nie znaleziono produktów kwalifikujących się do aktualizacji.'
                : 'XLSX · INFO, WARNING i ERROR · zmiany przed i po')}</p>
            </div>}
            {sync.error && <div role="alert" className="space-y-1 rounded-xl bg-destructive/5 p-4 text-sm">
              <p className="font-medium text-destructive">{sync.error.message}</p>
              <p className="text-muted-foreground">Zatwierdzone zmiany pozostają w bazie. Sprawdź najnowszy raport i audyt przed ponownym uruchomieniem.</p>
            </div>}
            <section aria-label="Raporty" className="space-y-2">
              {sync.data && <Button variant="outline" className="w-full" disabled={download.isPending || sync.isPending} onClick={() => download.mutate(sync.data.importId)}>
                <FileSpreadsheet aria-hidden="true" />Pobierz raport tego przebiegu
              </Button>}
              <Button variant="outline" className="w-full" disabled={download.isPending || sync.isPending} onClick={() => download.mutate(undefined)}>
                {download.isPending ? <LoaderCircle aria-hidden="true" className="animate-spin" /> : <Download aria-hidden="true" />}Pobierz najnowszy raport importu
              </Button>
              {download.error && <p role="alert" className="text-sm text-destructive">Nie udało się pobrać raportu: {download.error.message}</p>}
            </section>
            {!canImport && <p className="text-xs text-muted-foreground">Synchronizacja jest dostępna dla administratorów.</p>}
          </div>
          <DialogFooter>
            <Button variant="outline" disabled={sync.isPending} onClick={onClose}>Zamknij</Button>
            {canImport && <Button disabled={!integration.isConfigured || sync.isPending || download.isPending} onClick={() => setConfirmOpen(true)}>
              <RefreshCw aria-hidden="true" />Synchronizuj
            </Button>}
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto font-sans">
          <AlertDialogHeader>
            <AlertDialogTitle>Synchronizować: {integration.name}?</AlertDialogTitle>
            <AlertDialogDescription>Poprawne wartości z Optimy zastąpią obecne dane produktów Bolmy.</AlertDialogDescription>
          </AlertDialogHeader>
          <ol className="space-y-3">
            {syncSteps.map((step, index) => <li key={step.title} className="flex gap-3">
              <span aria-hidden="true" className="flex size-6 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-medium">{index + 1}</span>
              <div className="space-y-1">
                <h3 className="text-sm font-medium">{step.title}</h3>
                <p className="text-sm text-muted-foreground">{step.description}</p>
              </div>
            </li>)}
          </ol>
          <p className="text-xs text-muted-foreground">Przerwanie synchronizacji nie cofa zatwierdzonych zmian. Podczas importu nie edytuj produktów. Poczekaj na zakończenie synchronizacji i przygotowanie raportu.</p>
          <AlertDialogFooter>
            <AlertDialogCancel>Wróć</AlertDialogCancel>
            <AlertDialogAction onClick={() => { setConfirmOpen(false); sync.mutate() }}>Rozpocznij synchronizację</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
