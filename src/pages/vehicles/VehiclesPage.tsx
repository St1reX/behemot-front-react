import { ArrowLeft, ChevronRight, Plus } from 'lucide-react'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { PageHeader } from '@/components/common/PageHeader'
import { Button } from '@/components/ui/button'
import type { VehicleEditorState, VehicleRecord } from '@/types/vehicles/vehicle.types'
import { VehicleDeleteDialog } from './components/VehicleDeleteDialog'
import { VehicleEditorDialog } from '@/components/shared/VehicleEditorDialog'
import { VehicleList } from './components/VehicleList'
import { useVehicleCatalog } from './hooks/useVehicleCatalog'

export function VehiclesPage() {
  const [params] = useSearchParams()
  return <VehicleCatalog key={params.toString()} brandId={params.get('brand')} modelId={params.get('model')} />
}

function VehicleCatalog({ brandId, modelId }: { brandId: string | null; modelId: string | null }) {
  const [editor, setEditor] = useState<VehicleEditorState | null>(null)
  const [deleting, setDeleting] = useState<VehicleRecord | null>(null)
  const {
    selectedBrand, selectedModel, level, invalidSelection, deniedLevel, canCreate,
    records, page, pageSize, total, search, setPage, changeSearch, isPending, isFetching, error, refresh,
  } = useVehicleCatalog(brandId, modelId)
  const title = modelId
    ? `Generacje${selectedModel ? ` — ${selectedModel.name}` : ''}`
    : brandId
      ? `Modele${selectedBrand ? ` — ${selectedBrand.name}` : ''}`
      : 'Marki pojazdów'
  const addLabel = modelId ? 'Dodaj generację' : brandId ? 'Dodaj model' : 'Dodaj markę'

  function openCreate() {
    if (selectedModel && modelId) setEditor({ type: 'generation', carModel: selectedModel })
    else if (selectedBrand && brandId) setEditor({ type: 'model', carBrand: selectedBrand })
    else setEditor({ type: 'brand' })
  }

  function openEdit(record: VehicleRecord) {
    switch (record.type) {
      case 'brand':
        setEditor(record)
        break
      case 'model':
        setEditor({ ...record, carBrand: record.item.carBrand })
        break
      case 'generation':
        setEditor({ ...record, carModel: record.item.carModel })
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Pojazdy"
        description="Marki, modele i ich generacje. Wybierz markę, aby przejść dalej."
      />
      <nav aria-label="Ścieżka katalogu pojazdów">
        <ol className="flex flex-wrap items-center gap-2 text-sm">
          <li>
            {brandId ? (
              <Link to="/vehicles" className="text-primary underline-offset-4 hover:underline">Marki</Link>
            ) : <span aria-current="page">Marki</span>}
          </li>
          {brandId && (
            <>
              <li aria-hidden="true"><ChevronRight className="size-4 text-muted-foreground" /></li>
              <li>
                {modelId ? (
                  <Link to={`/vehicles?brand=${brandId}`} className="text-primary underline-offset-4 hover:underline">
                    {selectedBrand?.name ?? 'Marka'}
                  </Link>
                ) : <span aria-current="page">{selectedBrand?.name ?? 'Marka'}</span>}
              </li>
            </>
          )}
          {modelId && (
            <li aria-hidden="true"><ChevronRight className="size-4 text-muted-foreground" /></li>
          )}
          {modelId && <li aria-current="page">{selectedModel?.name ?? 'Model'}</li>}
        </ol>
      </nav>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          {brandId && (
            <Button
              render={<Link to={modelId ? `/vehicles?brand=${brandId}` : '/vehicles'} />}
              nativeButton={false}
              variant="outline"
              size="icon"
              aria-label={modelId ? 'Wróć do modeli' : 'Wróć do marek'}
            >
              <ArrowLeft aria-hidden="true" />
            </Button>
          )}
          <h2 className="text-xl font-semibold wrap-anywhere">{title}</h2>
        </div>
        {canCreate && (
          <Button type="button" onClick={openCreate}><Plus aria-hidden="true" />{addLabel}</Button>
        )}
      </div>

      {invalidSelection ? (
        <p role="alert" className="rounded-xl border bg-card p-6 text-sm">
          Nie znaleziono wybranej marki lub modelu. Wróć do poprzedniego poziomu i wybierz istniejący element.
        </p>
      ) : deniedLevel ? (
        <p role="alert" className="rounded-xl border bg-card p-6 text-sm">
          Nie masz uprawnień do odczytu {deniedLevel === 'generation' ? 'generacji' : 'modeli'}.
        </p>
      ) : (
        <VehicleList
          records={records}
          page={page}
          pageSize={pageSize}
          total={total}
          search={search}
          isGeneration={level === 'generation'}
          onPageChange={setPage}
          onSearch={changeSearch}
          isPending={isPending}
          isFetching={isFetching}
          error={error}
          onRefresh={refresh}
          onEdit={openEdit}
          onDelete={setDeleting}
        />
      )}
      {editor && <VehicleEditorDialog editor={editor} onClose={() => setEditor(null)} />}
      {deleting && <VehicleDeleteDialog record={deleting} onClose={() => setDeleting(null)} />}
    </div>
  )
}
