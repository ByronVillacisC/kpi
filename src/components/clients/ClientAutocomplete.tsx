'use client'
// Buscador en cascada: coincidencia parcial por razón social o RUC (hasta 15 resultados).
import { useEffect, useRef, useState } from 'react'
import { Search, Loader2 } from 'lucide-react'
import type { ClientSearchResult } from '@/types/database'
import { VisitBadge } from '@/components/ui/Badges'

type Props = {
  onSelect: (client: ClientSearchResult) => void
  placeholder?: string
  autoFocus?: boolean
}

export default function ClientAutocomplete({
  onSelect,
  placeholder = 'Buscar por razón social o RUC…',
  autoFocus = false,
}: Props) {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<ClientSearchResult[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [open, setOpen] = useState(false)
  const boxRef = useRef<HTMLDivElement>(null)

  // Búsqueda con debounce de 250 ms
  useEffect(() => {
    const q = query.trim()
    if (q.length === 0) {
      setResults([])
      setError(null)
      setLoading(false)
      return
    }
    const controller = new AbortController()
    const timer = setTimeout(async () => {
      setLoading(true)
      setError(null)
      try {
        const res = await fetch(`/api/clients/search?q=${encodeURIComponent(q)}`, {
          signal: controller.signal,
          cache: 'no-store',
        })
        const data = await res.json()
        if (!res.ok) {
          setError(data?.error ?? 'Error en la búsqueda')
          setResults([])
        } else {
          setResults(Array.isArray(data) ? (data as ClientSearchResult[]).slice(0, 15) : [])
        }
        setOpen(true)
      } catch (e) {
        if ((e as Error).name !== 'AbortError') setError('Error de conexión')
      } finally {
        if (!controller.signal.aborted) setLoading(false)
      }
    }, 250)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [query])

  // Cierra la lista al hacer clic fuera
  useEffect(() => {
    function handle(e: MouseEvent) {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', handle)
    return () => document.removeEventListener('mousedown', handle)
  }, [])

  function choose(c: ClientSearchResult) {
    setOpen(false)
    setQuery('')
    setResults([])
    onSelect(c)
  }

  return (
    <div ref={boxRef} className="relative w-full">
      <div className="relative">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
        <input
          type="search"
          className="input pl-9 pr-9"
          placeholder={placeholder}
          value={query}
          autoFocus={autoFocus}
          onChange={(e) => setQuery(e.target.value)}
          onFocus={() => results.length > 0 && setOpen(true)}
        />
        {loading && (
          <Loader2 className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-gray-400" />
        )}
      </div>

      {open && query.trim().length > 0 && (
        <ul className="absolute z-40 mt-1 max-h-80 w-full overflow-auto rounded-lg border border-surface-border bg-white shadow-lg">
          {error && <li className="px-3 py-2 text-sm text-brand-red">{error}</li>}
          {!error && !loading && results.length === 0 && (
            <li className="px-3 py-2 text-sm text-gray-500">Sin resultados</li>
          )}
          {results.map((c) => (
            <li key={c.id}>
              <button
                type="button"
                onClick={() => choose(c)}
                className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left hover:bg-gray-50"
              >
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium text-gray-800">{c.business_name}</span>
                  <span className="block text-xs text-gray-500">
                    {c.ruc ?? 'Sin RUC'}
                    {c.city ? ` · ${c.city}` : ''}
                  </span>
                </span>
                <VisitBadge status={c.visit_alert_status} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
