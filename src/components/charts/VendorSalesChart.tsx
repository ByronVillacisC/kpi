'use client'
// Gráfico de barras: ventas netas de los clientes de la página actual (máximo 10).
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { VendorSalesClientRow } from '@/types/database'
import { formatMoney } from '@/components/ui/format'

export default function VendorSalesChart({ rows }: { rows: VendorSalesClientRow[] }) {
  const data = rows.slice(0, 10).map((r) => ({
    name: r.business_name.length > 18 ? r.business_name.slice(0, 18) + '…' : r.business_name,
    fullName: r.business_name,
    net: Number(r.net_sales) || 0,
  }))

  if (data.length === 0) return null

  return (
    <div className="card p-4">
      <h3 className="mb-3 text-sm font-semibold text-brand-navy">Top clientes de esta página (ventas netas)</h3>
      <div className="h-64 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} layout="vertical" margin={{ left: 8, right: 16 }}>
            <CartesianGrid strokeDasharray="3 3" horizontal={false} />
            <XAxis type="number" tickFormatter={(v: number) => formatMoney(v)} tick={{ fontSize: 11 }} />
            <YAxis type="category" dataKey="name" width={130} tick={{ fontSize: 11 }} />
            <Tooltip
              formatter={(v: number) => [formatMoney(v), 'Ventas netas']}
              labelFormatter={(_l, payload) => payload?.[0]?.payload?.fullName ?? ''}
            />
            <Bar dataKey="net" fill="#00AEEF" radius={[0, 4, 4, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  )
}
