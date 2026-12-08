'use client'
// Modal táctil de 3 toques: cliente → resultado → guardar. GPS con timeout de 4 s.
import { useEffect, useState } from 'react'
import { X, MapPin, Loader2, CheckCircle2 } from 'lucide-react'
import ClientAutocomplete from '@/components/clients/ClientAutocomplete'
import { OUTCOME_LABEL } from '@/components/ui/Badges'

export type QuickVisitClient = { id: string; business_name: string; ruc?: string | null }

type Outcome = 'atendido' | 'no_concretado' | 'no_contesta'

type Props = {
  open: boolean
  onClose: () => void
  initialClient?: QuickVisitClient | null
  onSaved?: () => void
}

type GpsState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'ok'; latitude: number; longitude: number }
  | { status: 'unavailable'; reason: string }

const OUTCOMES: { value: Outcome; className: string }[] = [
  { value: 'atendido', className: 'border-brand-green text-brand-green' },
  { value: 'no_concretado', className: 'border-brand-amber text-brand-amber' },
  { value: 'no_contesta', className: 'border-brand-red text-brand-red' },
]

export default function QuickVisitModal({ open, onClose, initialClient = null, onSaved }: Props) {
  const [client, setClient] = useState<QuickVisitClient | null>(initialClient)
  const [outcome, setOutcome] = useState<Outcome | null>(null)
  const [notes, setNotes] = useState('')
  const [addressText, setAddressText] = useState('')
  const [gps, setGps] = useState<GpsState>({ status: 'idle' })
  const [requestId, setRequestId] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState(false)

  // Reinicia el formulario y solicita GPS cada vez que se abre
  useEffect(() => {
    if (!open) return
    setClient(initialClient)
    setOutcome(null)
    setNotes('')
    setAddressText('')
    setError(null)
    setDone(false)
    setSaving(false)
    // Un client_request_id por apertura: los reintentos no duplican la visita
    setRequestId(crypto.randomUUID())

    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGps({ status: 'unavailable', reason: 'GPS no disponible en este dispositivo' })
      return
    }
    setGps({ status: 'loading' })
    navigator.geolocation.getCurrentPosition(
      (pos) =>
        setGps({ status: 'ok', latitude: pos.coords.latitude, longitude: pos.coords.longitude }),
      (err) =>
        setGps({
          status: 'unavailable',
          reason: err.code === err.TIMEOUT ? 'Sin ubicación (tiempo de espera de 4 s)' : 'Ubicación no permitida',
        }),
      { enableHighAccuracy: true, timeout: 4000, maximumAge: 60000 }
    )
  }, [open, initialClient])

  async function save() {
    if (!client || !outcome || saving) return
    setSaving(true)
    setError(null)
    try {
      const res = await fetch('/api/visits', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          client_id: client.id,
          client_request_id: requestId,
          outcome,
          address_text: addressText.trim() || null,
          latitude: gps.status === 'ok' ? gps.latitude : null,
          longitude: gps.status === 'ok' ? gps.longitude : null,
          notes: notes.trim() || null,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError(data?.error ?? 'No se pudo registrar la visita')
        return
      }
      setDone(true)
      onSaved?.()
      setTimeout(onClose, 900)
    } catch {
      setError('Error de conexión. Intente de nuevo.')
    } finally {
      setSaving(false)
    }
  }

  if (!open) return null

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center">
      <div className="card w-full max-w-md rounded-b-none p-4 sm:rounded-xl">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-base font-semibold text-brand-navy">Registrar visita</h2>
          <button type="button" onClick={onClose} aria-label="Cerrar" className="rounded p-1 hover:bg-gray-100">
            <X className="h-5 w-5 text-gray-500" />
          </button>
        </div>

        {done ? (
          <div className="flex flex-col items-center gap-2 py-8 text-brand-green">
            <CheckCircle2 className="h-10 w-10" />
            <p className="text-sm font-medium">Visita registrada</p>
          </div>
        ) : (
          <div className="space-y-4">
            {/* 1. Cliente */}
            <div>
              <p className="mb-1 text-xs font-semibold uppercase text-gray-500">1. Cliente</p>
              {client ? (
                <div className="flex items-center justify-between rounded-lg border border-surface-border px-3 py-2">
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium">{client.business_name}</span>
                    {client.ruc && <span className="block text-xs text-gray-500">{client.ruc}</span>}
                  </span>
                  <button type="button" className="text-xs text-brand-cyan" onClick={() => setClient(null)}>
                    Cambiar
                  </button>
                </div>
              ) : (
                <ClientAutocomplete
                  autoFocus
                  onSelect={(c) => setClient({ id: c.id, business_name: c.business_name, ruc: c.ruc })}
                />
              )}
            </div>

            {/* 2. Resultado */}
            <div>
              <p className="mb-1 text-xs font-semibold uppercase text-gray-500">2. Resultado</p>
              <div className="grid grid-cols-3 gap-2">
                {OUTCOMES.map((o) => (
                  <button
                    key={o.value}
                    type="button"
                    onClick={() => setOutcome(o.value)}
                    className={`rounded-lg border-2 px-2 py-3 text-xs font-semibold transition-colors ${
                      outcome === o.value ? `${o.className} bg-gray-50` : 'border-surface-border text-gray-600'
                    }`}
                  >
                    {OUTCOME_LABEL[o.value]}
                  </button>
                ))}
              </div>
            </div>

            {/* Opcionales */}
            <input
              className="input"
              placeholder="Dirección (opcional)"
              value={addressText}
              maxLength={500}
              onChange={(e) => setAddressText(e.target.value)}
            />
            <textarea
              className="input"
              rows={2}
              placeholder="Comentario (opcional)"
              value={notes}
              maxLength={1000}
              onChange={(e) => setNotes(e.target.value)}
            />

            {/* Estado GPS */}
            <p className="flex items-center gap-1 text-xs text-gray-500">
              {gps.status === 'loading' ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <MapPin className="h-3.5 w-3.5" />
              )}
              {gps.status === 'loading' && 'Obteniendo ubicación…'}
              {gps.status === 'ok' && `Ubicación: ${gps.latitude.toFixed(5)}, ${gps.longitude.toFixed(5)}`}
              {gps.status === 'unavailable' && gps.reason}
              {gps.status === 'idle' && 'Ubicación pendiente'}
            </p>

            {error && <p className="text-sm text-brand-red">{error}</p>}

            {/* 3. Guardar */}
            <button
              type="button"
              className="btn-primary w-full"
              disabled={!client || !outcome || saving}
              onClick={save}
            >
              {saving ? 'Guardando…' : '3. Guardar visita'}
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
