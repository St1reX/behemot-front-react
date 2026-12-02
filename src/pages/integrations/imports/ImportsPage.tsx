import { useQuery } from '@tanstack/react-query'
import { ChevronRight, Database } from 'lucide-react'
import { useState } from 'react'
import { importsApiClient } from '@/api/imports/ImportsApiClient'
import { ListSkeleton } from '@/components/common/ListSkeleton'
import { ListToolbar } from '@/components/common/ListToolbar'
import { PageHeader } from '@/components/common/PageHeader'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { ImportDetailsDialog } from './components/ImportDetailsDialog'

export function ImportsPage() {
  const [selected, setSelected] = useState<'bolma' | 'optima' | null>(null)
  const bolma = useQuery({
    queryKey: ['bolma', 'configuration'],
    queryFn: ({ signal }) => importsApiClient.getBolmaConfiguration(signal),
    retry: false,
  })

  const optima = useQuery({
    queryKey: ['optima', 'configuration'],
    queryFn: ({ signal }) => importsApiClient.getOptimaConfiguration(signal),
    retry: false,
  })
  const sources = [
    { id: 'bolma' as const, query: bolma, description: 'Katalog pojazdów i produktów' },
    { id: 'optima' as const, query: optima, description: 'Dane produktów Bolmy' },
  ]

  const selectedIntegration = selected === 'bolma' ? bolma.data : selected === 'optima' ? optima.data : undefined

  return (
    <div className="space-y-6">
      <PageHeader title="Importy" description="Źródła danych do importu katalogu produktów." />
      <Card className="gap-0 py-0">
        <CardContent className="p-0">
          <ListToolbar isFetching={bolma.isFetching || optima.isFetching} onRefresh={() => { void bolma.refetch(); void optima.refetch() }} />
          <section aria-label="Źródła importu" className="space-y-3 p-4 sm:p-6">
            {sources.map(({ id, query, description }) => (
              <div key={id}>
                {query.error ? (
                  <p role="alert" className="text-sm text-destructive">{query.error.message} Użyj przycisku „Odśwież”, aby ponowić odczyt.</p>
                ) : query.isPending ? (
                  <ListSkeleton message="Wczytywanie konfiguracji importu…" />
                ) : query.data && (
                  <Button
                    variant="ghost"
                    className="h-auto w-full justify-start gap-4 rounded-xl border bg-muted/30 p-4 text-left whitespace-normal"
                    onClick={() => setSelected(id)}
                  >
                    <Database aria-hidden="true" className="size-5 shrink-0 text-primary" />
                    <span className="min-w-0 flex-1"><span className="block font-semibold">{query.data.name}</span><span className="block text-xs font-normal text-muted-foreground">{description} · {query.data.engine}</span></span>
                    <span className="text-xs text-muted-foreground">{query.data.isConfigured ? 'Skonfigurowana' : 'Brak konfiguracji'}</span>
                    <ChevronRight aria-hidden="true" className="shrink-0" />
                  </Button>
                )}
              </div>
            ))}
          </section>
        </CardContent>
      </Card>
      {selectedIntegration && <ImportDetailsDialog key={selectedIntegration.id} integration={selectedIntegration} onClose={() => setSelected(null)} />}
    </div>
  )
}
