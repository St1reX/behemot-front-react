import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Database, Download, FileSpreadsheet, LoaderCircle, RefreshCw } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { importsApiClient } from '@/api/imports/ImportsApiClient'
import { saveDownloadedFile } from '@/api/files/download'
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Progress } from '@/components/ui/progress'
import { ACTIONS } from '@/constants/actions'
import { ENTITIES } from '@/constants/entities'
import type { Privilege } from '@/constants/privileges'
import { useBlockNavigation } from '@/hooks/useBlockNavigation'
import { useAccess } from '@/hooks/useAccess'
import type { ProductImportProgress, ImportIntegration } from '@/types/imports/imports.types'
import { getImportDialogContent } from './imports.content'

export function ImportDetailsDialog({ integration, onClose }: {
  integration: ImportIntegration
  onClose: () => void
}) {
  const content = getImportDialogContent(integration)
  const queryClient = useQueryClient()
  const { requirePrivilege } = useAccess()
  const requiredPrivileges: Privilege[] = [
    `${ENTITIES.INTEGRATION}:${ACTIONS.READ}`,
    `${ENTITIES.INTEGRATION}:${ACTIONS.UPDATE}`,
    `${ENTITIES.PRODUCT}:${ACTIONS.UPDATE}`,
  ]
  if (integration.id === 'bolma') {
    requiredPrivileges.push(
      `${ENTITIES.PRODUCT}:${ACTIONS.CREATE}`,
      `${ENTITIES.CAR_BRAND}:${ACTIONS.CREATE}`,
      `${ENTITIES.CAR_MODEL}:${ACTIONS.CREATE}`,
      `${ENTITIES.CAR_GENERATION}:${ACTIONS.CREATE}`,
    )
  }
  const canImport = requiredPrivileges.every(requirePrivilege)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [progress, setProgress] = useState<ProductImportProgress | null>(null)
  const abortController = useRef<AbortController | null>(null)
  useEffect(() => () => abortController.current?.abort(), [])
  const download = useMutation({
    mutationFn: (importId?: string) => importsApiClient.downloadReport(integration.id, importId),
    retry: false,
    onSuccess: saveDownloadedFile,
  })
  const sync = useMutation({
    mutationFn: () => {
      abortController.current = new AbortController()
      return importsApiClient.importProducts(integration.id, setProgress, abortController.current.signal)
    },
    retry: false,
    onMutate: () => { setProgress(null); download.reset() },
    onSuccess: (result) => { download.mutate(result.importId) },
    onSettled: () => {
      abortController.current = null
      void queryClient.invalidateQueries({ queryKey: ['products'] })
      void queryClient.invalidateQueries({ queryKey: ['audit-logs'] })
      if (integration.id === 'bolma') {
        void queryClient.invalidateQueries({ queryKey: ['vehicles'] })
        void queryClient.invalidateQueries({ queryKey: ['product-vehicle-brands'] })
        void queryClient.invalidateQueries({ queryKey: ['product-vehicle-models'] })
        void queryClient.invalidateQueries({ queryKey: ['product-vehicle-generations'] })
      }
    },
  })
  useBlockNavigation(sync.isPending)

  const counts = sync.data?.summary.counts ?? progress?.counts
  const processed = sync.data?.processed ?? progress?.processed ?? 0
  const total = sync.data?.total ?? progress?.total ?? 0
  const loading = sync.isPending && (!progress || progress.stage === 'loading')
  const percent = total ? Math.min(100, Math.floor(processed / total * 100)) : sync.data?.summary.completed ? 100 : 0
  const stageLabels = {
    loading: 'Odczyt danych źródłowych…',
    vehicles: 'Synchronizacja katalogu pojazdów…',
    updating: 'Synchronizacja produktów…',
    reporting: 'Przygotowywanie raportu…',
  }
  const vehicleStage = !sync.data && progress?.stage === 'vehicles'
  const progressUnit = vehicleStage ? 'wpisów katalogu pojazdów' : 'produktów'
  const stageLabel = sync.data
    ? sync.data.summary.completed ? 'Synchronizacja zakończona' : 'Synchronizacja przerwana'
    : stageLabels[progress?.stage ?? 'loading']

  return (
    <>
      <Dialog open onOpenChange={(open) => { if (!open && !sync.isPending) onClose() }}>
        <DialogContent className="flex max-h-[calc(100dvh-2rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-xl" showCloseButton={!sync.isPending}>
          <DialogHeader className="shrink-0 border-b p-5 pr-10 sm:p-6 sm:pr-12">
            <DialogTitle className="flex items-center gap-2"><Database aria-hidden="true" className="size-5" />{integration.name}</DialogTitle>
            <DialogDescription>{content.description}</DialogDescription>
          </DialogHeader>
          <div className="min-h-0 space-y-5 overflow-y-auto p-5 sm:p-6">
            <div className="rounded-xl border bg-muted/20 p-4">
              <dl className="grid grid-cols-2 gap-4 text-sm">
                <div><dt className="text-xs text-muted-foreground">Źródło</dt><dd className="mt-1 font-medium">{integration.engine}</dd></div>
                {integration.id === 'bolma'
                  ? <div><dt className="text-xs text-muted-foreground">Szyfrowanie SSL</dt><dd className="mt-1 font-medium">{integration.sslEnabled ? 'Włączone' : 'Wyłączone'}</dd></div>
                  : <div><dt className="text-xs text-muted-foreground">Cennik</dt><dd className="mt-1 font-medium">{integration.priceList} · {integration.priceType} {integration.currency}</dd></div>}
              </dl>
              {!integration.isConfigured && <p className="mt-3 text-sm text-muted-foreground">Połączenie wymaga konfiguracji przez administratora.</p>}
            </div>
            <p className="text-sm leading-relaxed text-muted-foreground">
              {content.syncDescription}
            </p>

            {(sync.isPending || progress || sync.data) && <section aria-label="Postęp synchronizacji" className="space-y-4 rounded-xl border p-4">
              <div className="flex items-center justify-between gap-3 text-sm">
                <p role="status" className="flex items-center gap-2 font-medium">
                  {sync.isPending && <LoaderCircle aria-hidden="true" className="size-4 animate-spin motion-reduce:animate-none" />}
                  {sync.error ? 'Połączenie z importem przerwane' : stageLabel}
                </p>
                {!loading && <span className="tabular-nums text-muted-foreground">{percent}%</span>}
              </div>
              <Progress value={loading ? null : percent} aria-label="Postęp bieżącego etapu" aria-valuetext={`${processed} z ${total} ${progressUnit}`} />
              <p className="text-sm text-muted-foreground">{loading ? 'Odczyt danych źródłowych i produktów.' : `Przetworzono ${processed} / ${total} ${progressUnit}`}</p>
              {vehicleStage && <p className="text-xs text-muted-foreground">Katalog pojazdów jest zatwierdzany po zakończeniu całego etapu.</p>}
              <p className="text-xs font-medium text-muted-foreground">Wyniki produktów</p>
              <dl className="grid grid-cols-2 gap-3 text-sm">
                {([
                  ['Utworzone', counts?.created ?? 0], ['Uzupełnione', counts?.updated ?? 0], ['Bez zmian', counts?.existing ?? 0],
                  ['Pominięte', counts?.skipped ?? 0], ['Konflikty', counts?.conflict ?? 0], ['Błędy', counts?.error ?? 0],
                ] as const).map(([label, count]) => <div key={label} className="flex items-center justify-between gap-2 rounded-lg bg-muted/40 px-3 py-2">
                  <dt className="text-muted-foreground">{label}</dt><dd className="font-medium tabular-nums">{count}</dd>
                </div>)}
              </dl>
            </section>}

            {sync.data && <div role="status" className="space-y-1 rounded-xl border bg-muted/20 p-4 text-sm">
              <p className="font-medium">Raport jest gotowy</p>
              <p className="text-muted-foreground">{sync.data.summary.fatalError ?? (total === 0
                ? 'Nie znaleziono produktów do synchronizacji.'
                : content.reportDescription)}</p>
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
            {!canImport && <p className="text-xs text-muted-foreground">Nie masz wszystkich uprawnień wymaganych do uruchomienia tego importu.</p>}
          </div>
          <DialogFooter className="mx-0 mb-0 shrink-0 flex-row items-center justify-end gap-2 px-5 py-4 sm:px-6">
            <Button variant="outline" disabled={sync.isPending} onClick={onClose}>Zamknij</Button>
            {canImport && <Button disabled={!integration.isConfigured || sync.isPending || download.isPending} onClick={() => setConfirmOpen(true)}>
              <RefreshCw aria-hidden="true" />Synchronizuj
            </Button>}
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent className="flex max-h-[calc(100dvh-2rem)] flex-col gap-0 overflow-hidden p-0 data-[size=default]:max-w-[calc(100%-2rem)] data-[size=default]:sm:max-w-2xl">
          <AlertDialogHeader className="shrink-0 border-b p-5 text-left sm:p-6">
            <AlertDialogTitle>Synchronizować: {integration.name}?</AlertDialogTitle>
            <AlertDialogDescription>{content.notice}</AlertDialogDescription>
          </AlertDialogHeader>
          <div className="min-h-0 space-y-4 overflow-y-auto p-5 sm:p-6">
            <ol className="space-y-3">
              {content.steps.map((step, index) => <li key={step.title} className="flex gap-3">
                <span aria-hidden="true" className="flex size-6 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-medium">{index + 1}</span>
                <div className="space-y-1">
                  <h3 className="text-sm font-medium">{step.title}</h3>
                  <p className="text-sm text-muted-foreground">{step.description}</p>
                </div>
              </li>)}
            </ol>
            <p className="text-xs text-muted-foreground">{content.warning}</p>
          </div>
          <AlertDialogFooter className="mx-0 mb-0 shrink-0 flex-row items-center justify-end gap-2 px-5 py-4 sm:px-6">
            <AlertDialogCancel>Wróć</AlertDialogCancel>
            <AlertDialogAction disabled={!canImport} onClick={() => { setConfirmOpen(false); sync.mutate() }}>
              Rozpocznij synchronizację
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
