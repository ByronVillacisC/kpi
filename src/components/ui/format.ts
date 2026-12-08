// Utilidades de formato (moneda USD es-EC, fechas y teléfonos).

const TZ = 'America/Guayaquil'

/** Moneda: toLocaleString('es-EC', { style: 'currency', currency: 'USD' }) */
export function formatMoney(value: number | string | null | undefined): string {
  const n = Number(value ?? 0)
  return (Number.isFinite(n) ? n : 0).toLocaleString('es-EC', { style: 'currency', currency: 'USD' })
}

/** Número entero/decimal con separadores es-EC */
export function formatNumber(value: number | string | null | undefined, decimals = 0): string {
  const n = Number(value ?? 0)
  return (Number.isFinite(n) ? n : 0).toLocaleString('es-EC', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })
}

/** Porcentaje: 12.5 → "12,50 %" */
export function formatPct(value: number | string | null | undefined): string {
  return `${formatNumber(value, 2)} %`
}

/** Fecha 'YYYY-MM-DD' → 'DD/MM/YYYY' (sin conversión de zona horaria) */
export function formatDate(value: string | null | undefined): string {
  if (!value) return '—'
  const [y, m, d] = value.slice(0, 10).split('-')
  if (!y || !m || !d) return '—'
  return `${d}/${m}/${y}`
}

/** Timestamp ISO → fecha y hora en America/Guayaquil */
export function formatDateTime(value: string | null | undefined): string {
  if (!value) return '—'
  const dt = new Date(value)
  if (Number.isNaN(dt.getTime())) return '—'
  return dt.toLocaleString('es-EC', {
    timeZone: TZ,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

/** "hace X días" a partir del número de días */
export function daysAgo(days: number | null | undefined): string {
  if (days === null || days === undefined) return ''
  if (days === 0) return 'hoy'
  if (days === 1) return 'hace 1 día'
  return `hace ${days} días`
}

/** Solo dígitos del teléfono (para enlace tel:) */
export function phoneDigits(phone: string | null | undefined): string {
  return (phone ?? '').replace(/[^\d+]/g, '')
}

/**
 * Número para WhatsApp (wa.me) con código de Ecuador 593:
 * "0991234567" → "593991234567"; si ya empieza con 593 se deja igual.
 */
export function whatsappNumber(phone: string | null | undefined): string {
  const digits = (phone ?? '').replace(/\D/g, '')
  if (!digits) return ''
  if (digits.startsWith('593')) return digits
  if (digits.startsWith('0')) return `593${digits.slice(1)}`
  return digits
}
