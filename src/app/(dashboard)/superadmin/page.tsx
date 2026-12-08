// Panel Superadmin: empresas, activación, sincronización manual y últimos logs.
import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { headers } from 'next/headers'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'

export const dynamic = 'force-dynamic'

async function assertSuperadmin(): Promise<void> {
  const supabase = createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const admin = createAdminClient()
  const { data: profile } = await admin
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .single()
  if (!profile || profile.role !== 'superadmin') redirect('/')
}

async function toggleCompany(formData: FormData) {
  'use server'
  await assertSuperadmin()
  const id = String(formData.get('id') || '')
  const next = String(formData.get('next') || '') === 'true'
  if (!id) return
  const admin = createAdminClient()
  await admin.from('companies').update({ is_active: next }).eq('id', id)
  revalidatePath('/superadmin')
}

async function syncNow(formData: FormData) {
  'use server'
  await assertSuperadmin()
  const id = String(formData.get('id') || '')
  const cronSecret = process.env.CRON_SECRET
  if (!id || !cronSecret) return

  const h = headers()
  const host = h.get('x-forwarded-host') || h.get('host') || ''
  const proto = h.get('x-forwarded-proto') || 'https'
  const origin = process.env.NEXT_PUBLIC_SITE_URL || `${proto}://${host}`

  try {
    await fetch(`${origin}/api/sync/worker`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${cronSecret}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ company_id: id }),
      cache: 'no-store',
    })
  } catch {
    // El resultado queda registrado en sync_logs
  }
  revalidatePath('/superadmin')
}

function fmt(ts: string | null): string {
  if (!ts) return '—'
  return new Date(ts).toLocaleString('es-EC', { timeZone: 'America/Guayaquil' })
}

export default async function SuperadminPage() {
  await assertSuperadmin()
  const admin = createAdminClient()

  const { data: companies } = await admin
    .from('companies')
    .select('id, name, ruc, is_active, is_syncing, last_synced_at, historical_completed, created_at')
    .order('created_at', { ascending: false })

  const { data: logs } = await admin
    .from('sync_logs')
    .select('id, company_id, status, records_processed, error_message, created_at')
    .order('created_at', { ascending: false })
    .limit(20)

  const nameById = new Map((companies ?? []).map((c) => [c.id, c.name]))

  return (
    <main className="min-h-screen bg-surface-bg p-4 md:p-8">
      <div className="mx-auto max-w-6xl space-y-6">
        <h1 className="text-2xl font-bold text-brand-navy">Panel Superadmin</h1>

        <section className="card">
          <h2 className="mb-4 text-lg font-semibold text-brand-navy">Empresas</h2>
          {!companies || companies.length === 0 ? (
            <p className="text-sm text-gray-500">No hay empresas registradas.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-surface-border text-gray-500">
                  <tr>
                    <th className="py-2 pr-4">Empresa</th>
                    <th className="py-2 pr-4">RUC</th>
                    <th className="py-2 pr-4">Estado</th>
                    <th className="py-2 pr-4">Sincronizando</th>
                    <th className="py-2 pr-4">Histórico</th>
                    <th className="py-2 pr-4">Última sync</th>
                    <th className="py-2">Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {companies.map((c) => (
                    <tr key={c.id} className="border-b border-surface-border last:border-0">
                      <td className="py-2 pr-4 font-medium">{c.name}</td>
                      <td className="py-2 pr-4">{c.ruc}</td>
                      <td className="py-2 pr-4">
                        <span className={c.is_active ? 'text-brand-green' : 'text-brand-red'}>
                          {c.is_active ? 'Activa' : 'Inactiva'}
                        </span>
                      </td>
                      <td className="py-2 pr-4">{c.is_syncing ? 'Sí' : 'No'}</td>
                      <td className="py-2 pr-4">{c.historical_completed ? 'Completo' : 'En curso'}</td>
                      <td className="py-2 pr-4">{fmt(c.last_synced_at)}</td>
                      <td className="py-2">
                        <div className="flex flex-wrap gap-2">
                          <form action={toggleCompany}>
                            <input type="hidden" name="id" value={c.id} />
                            <input type="hidden" name="next" value={String(!c.is_active)} />
                            <button type="submit" className={c.is_active ? 'btn-danger' : 'btn-secondary'}>
                              {c.is_active ? 'Desactivar' : 'Activar'}
                            </button>
                          </form>
                          {c.is_active && (
                            <form action={syncNow}>
                              <input type="hidden" name="id" value={c.id} />
                              <button type="submit" className="btn-primary" disabled={c.is_syncing}>
                                Sincronizar
                              </button>
                            </form>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="card">
          <h2 className="mb-4 text-lg font-semibold text-brand-navy">Últimos registros de sincronización</h2>
          {!logs || logs.length === 0 ? (
            <p className="text-sm text-gray-500">Sin registros.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-surface-border text-gray-500">
                  <tr>
                    <th className="py-2 pr-4">Fecha</th>
                    <th className="py-2 pr-4">Empresa</th>
                    <th className="py-2 pr-4">Estado</th>
                    <th className="py-2 pr-4 text-right">Registros</th>
                    <th className="py-2">Mensaje</th>
                  </tr>
                </thead>
                <tbody>
                  {logs.map((l) => (
                    <tr key={l.id} className="border-b border-surface-border last:border-0">
                      <td className="py-2 pr-4 whitespace-nowrap">{fmt(l.created_at)}</td>
                      <td className="py-2 pr-4">{nameById.get(l.company_id) ?? l.company_id}</td>
                      <td className="py-2 pr-4">
                        <span className={l.status === 'success' ? 'text-brand-green' : 'text-brand-red'}>
                          {l.status === 'success' ? 'Éxito' : 'Error'}
                        </span>
                      </td>
                      <td className="py-2 pr-4 text-right">{l.records_processed}</td>
                      <td className="py-2 text-gray-600">{l.error_message ?? '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </main>
  )
}
