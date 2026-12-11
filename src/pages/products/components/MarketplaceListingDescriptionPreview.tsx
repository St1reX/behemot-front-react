import { escapeHtml } from '@/utils/escapeHtml';
import { cn } from '@/lib/utils';
import type { MarketplaceListingDetails } from '@/types/marketplaceIntegrations/offers/offers.types';

export function MarketplaceListingDescriptionPreview({
   summary,
   description,
}: {
   summary: MarketplaceListingDetails['summary'];
   description: MarketplaceListingDetails['description'];
}) {
   const summarySections = summary?.filter((section) => section.items.length > 0) ?? [];
   const descriptionSections = description.filter((section) => section.items.length > 0);

   if (!summarySections.length && !descriptionSections.length) {
      return <p className="text-sm text-muted-foreground">Integracja nie zwróciła opisu oferty.</p>;
   }

   const content = [
      { heading: 'Krótki opis', sections: summarySections },
      { heading: summarySections.length ? 'Pełny opis' : '', sections: descriptionSections },
   ]
      .filter(({ sections }) => sections.length > 0)
      .map(({ heading, sections }) => {
         const sectionContent = sections
            .map((section) => {
               const items = section.items
                  .map((item) =>
                     item.type === 'TEXT'
                        ? `<div>${item.content}</div>`
                        : `<div><img src="${escapeHtml(item.url)}" alt="Zdjęcie w opisie" loading="lazy" referrerpolicy="no-referrer"></div>`,
                  )
                  .join('');
               return `<section>${items}</section>`;
            })
            .join('');
         return `
            <div class="description-group">
               ${heading ? `<h2 class="description-heading">${heading}</h2>` : ''}
               ${sectionContent}
            </div>`;
      })
      .join('');
   const document = `<!doctype html><html lang="pl"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src https: http:; style-src 'unsafe-inline'"><style>
    body{font:14px/1.7 system-ui,sans-serif;color:#1e293b;background:white;margin:0;padding:20px;overflow-wrap:anywhere}
    .description-group + .description-group{margin-top:24px;padding-top:20px;border-top:1px solid #e2e8f0}
    .description-group > .description-heading{font-size:15px;font-weight:650;margin:0 0 10px}
    section{display:flex;gap:24px}section + section{margin-top:24px}section>div{flex:1;min-width:0}img{max-width:100%;height:auto;display:block;margin:auto}
    section>div>:first-child{margin-top:0}section>div>:last-child{margin-bottom:0}
    h1{font-size:24px;line-height:1.3}h2{font-size:21px;line-height:1.3}h3{font-size:18px}ul,ol{padding-left:24px}@media(max-width:600px){section{flex-direction:column}}
    </style></head><body>${content}</body></html>`;
   return (
      <iframe
         title="Opis oferty z integracji"
         sandbox=""
         referrerPolicy="no-referrer"
         srcDoc={document}
         className={cn(
            'block w-full rounded-lg border bg-white',
            descriptionSections.length ? 'h-[min(60dvh,44rem)]' : 'h-44',
         )}
      />
   );
}
