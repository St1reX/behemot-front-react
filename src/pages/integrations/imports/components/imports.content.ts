import type { ImportIntegration } from '@/types/imports/imports.types'

const bolmaContent = {
  description: 'Synchronizacja pojazdów i produktów z katalogu Bolmy.',
  syncDescription: 'Najpierw uzupełnimy marki, modele i generacje pojazdów, a następnie zaimportujemy produkty i ich dopasowania. Oba etapy znajdziesz we wspólnym raporcie.',
  notice: 'Import nie usuwa produktów, nie zmienia danych Bolmy i nie pobiera cen, stanów, zdjęć ani ofert marketplace. Każdy zapis zostanie odnotowany w audycie na Twoim koncie.',
  warning: 'Błąd katalogu pojazdów wycofuje ten etap i zatrzymuje import produktów. Błąd pojedynczego produktu nie zatrzymuje pozostałych. Przerwanie importu nie cofa wcześniejszych zapisów. Podczas synchronizacji nie edytuj produktów ani słowników.',
  reportDescription: 'XLSX · pojazdy, mapowania i wyniki produktów',
  steps: [
    {
      title: 'Synchronizacja katalogu pojazdów',
      description: 'Najpierw dopiszemy brakujące marki, modele i generacje ze stałego katalogu Bolmy. Istniejące dane pozostaną bez zmian. Niejednoznaczne wpisy zatrzymają synchronizację przed importem produktów.',
    },
    {
      title: 'Dodanie nowych produktów',
      description: 'Aktywne produkty Bolmy z nowym SKU zostaną dodane do katalogu. Import obejmuje nazwę, długość w cm, wagę w kg, lokalizację magazynową, dział i dopasowania do uzupełnionego katalogu pojazdów.',
    },
    {
      title: 'Uzupełnienie brakujących danych',
      description: 'Produktom z wcześniejszego importu, które nie były jeszcze edytowane w panelu, uzupełnimy tylko pustą nazwę oraz brakującą lub zerową długość i wagę. Produkty już edytowane w panelu, usunięte oraz niejednoznaczne SKU pozostaną bez zmian.',
    },
    {
      title: 'Kontrola danych i raport',
      description: 'Wpisy z tym samym SKU połączymy w jeden produkt. Dane wspólne pobierzemy z wpisu o najwyższym ID, a dopasowania ze wszystkich wpisów. Pominiemy wpisy bez SKU. Wyniki produktów, ostrzeżenia i błędy znajdziesz w arkuszach INFO, WARNING i ERROR. Ten sam plik zawiera wyniki synchronizacji pojazdów i mapowania źródeł.',
    },
  ],
}

export function getImportDialogContent(integration: ImportIntegration) {
  if (integration.id === 'bolma') return bolmaContent
  return {
    description: 'Aktualizacja danych produktów z katalogu Bolmy.',
    syncDescription: 'Synchronizacja aktualizuje nazwę towaru, cenę, wagę oraz długość, szerokość i wysokość. Obejmuje produkty z importu Bolmy z aktywnymi SKU, które nie były jeszcze edytowane w panelu. Puste pola i zera w Optimie pozostawiają obecne wartości.',
    notice: 'Poprawne wartości z Optimy zastąpią obecne dane produktów Bolmy.',
    warning: 'Przerwanie synchronizacji nie cofa zatwierdzonych zmian. Podczas importu nie edytuj produktów. Poczekaj na zakończenie synchronizacji i przygotowanie raportu.',
    reportDescription: 'XLSX · INFO, WARNING i ERROR · zmiany przed i po',
    steps: [
      {
        title: 'Aktualizacja produktów Bolmy',
        description: 'Dopasujemy towary po SKU i zaktualizujemy produkty z importu Bolmy, które nie były jeszcze edytowane w panelu. Synchronizacja nie tworzy nowych produktów.',
      },
      {
        title: 'Cena, nazwa i parametry',
        description: `Pobierzemy nazwę towaru, cenę z cennika ${integration.priceList} (${integration.priceType} ${integration.currency}), wagę w kg oraz wymiary w cm. Puste pola i zera pozostawią obecne wartości.`,
      },
      {
        title: 'Audyt i raport',
        description: 'Każdy produkt zapisujemy osobno wraz z audytem. Raport XLSX zawiera arkusze INFO, WARNING i ERROR oraz wartości przed i po synchronizacji.',
      },
    ],
  }
}
