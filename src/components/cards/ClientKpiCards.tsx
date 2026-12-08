// Tarjetas KPI de la Ficha 360° (modo Últimos 90 días o Histórico Total).
import type { ClientKpis } from '@/types/database'
import { PaymentBadge, VisitBadge } from '@/components/ui/Badges'
import { daysAgo, formatDate, formatMoney, formatNumber, formatPct } from '@/components/ui/format'

type Mode = '90d' | 'all'

function Card({ label, value, sub }: { label: string; value: React.ReactNode; sub?: React.ReactNode }) {
  return (
    <div className="card p-4">
      <p className="text-xs text-gray-500">{label}</p>
      <div className="mt-1 text-lg font-semibold text-brand-navy">{value}</div>
      {sub && <div className="mt-1 text-xs text-gray-500">{sub}</div>}
    </div>
  )
}

export default function ClientKpiCards({ kpis, mode }: { kpis: ClientKpis; mode: Mode }) {
  const is90 = mode === '90d'
  const netSales = is90 ? kpis.net_sales_90d : kpis.net_sales_all
  const orders = is90 ? kpis.order_count_90d : kpis.order_count_all
  const avgTicket = is90 ? kpis.avg_ticket_90d : kpis.avg_ticket_all
  const suffix = is90 ? ' (90 días)' : ' (histórico)'

  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <Card label={`Ventas netas${suffix}`} value={formatMoney(netSales)} />
      <Card label={`# Compras${suffix}`} value={formatNumber(orders)} />
      <Card label={`Ticket promedio${suffix}`} value={formatMoney(avgTicket)} />
      <Card label="Compra máxima (histórico)" value={formatMoney(kpis.max_ticket_all)} />

      <Card
        label="Última compra"
        value={formatDate(kpis.last_order_date)}
        sub={daysAgo(kpis.days_since_last_order)}
      />
      <Card
        label="Frecuencia de compra"
        value={kpis.avg_days_between_orders === null ? '—' : `${formatNumber(kpis.avg_days_between_orders, 1)} días`}
      />
      <Card
        label="Contado / Crédito"
        value={`${formatNumber(kpis.cash_orders_count)} / ${formatNumber(kpis.credit_orders_count)}`}
      />
      <Card
        label="Tiempo promedio de pago"
        value={kpis.avg_credit_payment_days === null ? '—' : `${formatNumber(kpis.avg_credit_payment_days, 1)} días`}
      />

      <Card label="Saldo pendiente" value={formatMoney(kpis.current_balance_due)} />
      <Card
        label="Facturas > 60 días"
        value={formatNumber(kpis.open_60d_plus_count)}
        sub={formatMoney(kpis.open_60d_plus_amount)}
      />
      <Card
        label="Calificación de pago"
        value={<PaymentBadge rating={kpis.payment_rating} days={kpis.payment_reference_days} />}
      />
      <Card
        label="Última visita"
        value={formatDate(kpis.last_visit_date)}
        sub={<VisitBadge status={kpis.visit_alert_status} days={kpis.days_since_last_visit} />}
      />

      <Card label="% Contacto (histórico)" value={kpis.contact_rate_pct === null ? '—' : formatPct(kpis.contact_rate_pct)} />
      <Card
        label="% Conversión 7d (histórico)"
        value={kpis.visit_to_sale_conversion_pct === null ? '—' : formatPct(kpis.visit_to_sale_conversion_pct)}
      />
    </div>
  )
}
