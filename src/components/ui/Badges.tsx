// Badges de pago, visita y resultado de visita.

type PaymentRating = 'bueno' | 'regular' | 'riesgoso'
type VisitStatus = 'al_dia' | 'por_visitar' | 'critico'
type Outcome = 'atendido' | 'no_concretado' | 'no_contesta'

const PAYMENT_LABEL: Record<PaymentRating, string> = {
  bueno: 'Bueno',
  regular: 'Regular',
  riesgoso: 'Riesgoso',
}

const VISIT_LABEL: Record<VisitStatus, string> = {
  al_dia: 'Al día',
  por_visitar: 'Por visitar',
  critico: 'Crítico',
}

export const OUTCOME_LABEL: Record<Outcome, string> = {
  atendido: 'Atendido',
  no_concretado: 'No concretado',
  no_contesta: 'No contesta',
}

const OUTCOME_CLASS: Record<Outcome, string> = {
  atendido: 'badge-bueno',
  no_concretado: 'badge-regular',
  no_contesta: 'badge-riesgoso',
}

/** Badge de calificación de pago + días de referencia */
export function PaymentBadge({ rating, days }: { rating: PaymentRating; days?: number | null }) {
  return (
    <span className={`badge-${rating}`}>
      {PAYMENT_LABEL[rating] ?? rating}
      {days !== undefined && days !== null && <span className="opacity-80">· {days} d</span>}
    </span>
  )
}

/** Badge de estado de visita + días sin visitar */
export function VisitBadge({ status, days }: { status: VisitStatus; days?: number | null }) {
  return (
    <span className={`badge-${status}`}>
      {VISIT_LABEL[status] ?? status}
      {days !== undefined && days !== null && <span className="opacity-80">· {days} d</span>}
    </span>
  )
}

/** Badge del resultado de una visita */
export function OutcomeBadge({ outcome }: { outcome: Outcome }) {
  return <span className={OUTCOME_CLASS[outcome] ?? 'badge-regular'}>{OUTCOME_LABEL[outcome] ?? outcome}</span>
}
