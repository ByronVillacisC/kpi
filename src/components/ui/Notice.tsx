// Aviso simple (información o error).
export default function Notice({ children, tone = 'info' }: { children: React.ReactNode; tone?: 'info' | 'error' }) {
  const cls =
    tone === 'error'
      ? 'border-brand-red/30 bg-brand-red/5 text-brand-red'
      : 'border-surface-border bg-surface-card text-gray-600'
  return <div className={`rounded-lg border px-4 py-3 text-sm ${cls}`}>{children}</div>
}
