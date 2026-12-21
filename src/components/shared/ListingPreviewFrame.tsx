import { escapeHtml } from '@/utils/escapeHtml'

export function ListingPreviewFrame({ data, title, contentLanguage = 'pl' }: {
  data: { title?: string; summary?: string; description: string }
  title: string
  contentLanguage?: string
}) {
  const language = escapeHtml(contentLanguage)
  const summary = data.summary === undefined ? '' : `<section><div class="label">Skrót</div>${data.summary}</section>`
  const heading = data.title === undefined ? '' : `<div class="label">Tytuł</div><h1 lang="${language}">${escapeHtml(data.title) || 'Brak tytułu'}</h1>`
  const description = `<div lang="${language}">${data.description}</div>`
  const body = heading || summary ? `${heading}${summary}<section><div class="label">Opis</div>${description}</section>` : description
  const document = `<!doctype html><html lang="pl"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'"><style>
    body{font:14px/1.6 system-ui,sans-serif;color:#1e293b;background:white;margin:0;padding:20px;overflow-wrap:anywhere}
    h1{font-size:22px;line-height:1.3}h2{font-size:20px}h3{font-size:17px}p{margin:0 0 12px}ul,ol{padding-left:24px}
    blockquote{border-left:3px solid #cbd5e1;margin:12px 0;padding-left:12px}section{border-top:1px solid #e2e8f0;margin-top:20px;padding-top:16px}
    .label{font-size:10px;text-transform:uppercase;letter-spacing:1px;color:#64748b;margin-bottom:12px}
    </style></head><body>${body}</body></html>`
  return <iframe title={title} sandbox="" referrerPolicy="no-referrer" srcDoc={document} className="h-[65dvh] min-h-64 w-full rounded-lg border bg-white" />
}
