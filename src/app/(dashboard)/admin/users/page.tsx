'use client'
// Admin: gestión de vendedores y configuración de días de alerta de visitas.
import { useCallback, useEffect, useMemo, useState } from 'react'
import { createClient } from '@/lib/supabase/client'

type VendorProfile = {
  id: string
  full_name: string
  email: string
  contifico_vendor_id: string | null
}

type ContificoVendorOption = {
  contifico_id: string
  name: string
  identification: string | null
}

export default function AdminUsersPage() {
  const supabase = useMemo(() => createClient(), [])

  const [vendors, setVendors] = useState<VendorProfile[]>([])
  const [options, setOptions] = useState<ContificoVendorOption[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)

  // Formulario nuevo vendedor
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [vendorId, setVendorId] = useState('')
  const [creating, setCreating] = useState(false)
  const [createMsg, setCreateMsg] = useState<{ ok: boolean; text: string } | null>(null)

  // Configuración de alertas
  const [alertDays, setAlertDays] = useState<number>(30)
  const [savingDays, setSavingDays] = useState(false)
  const [daysMsg, setDaysMsg] = useState<{ ok: boolean; text: string } | null>(null)

  const loadData = useCallback(async () => {
    setLoading(true)
    setLoadError(null)
    try {
      const [profilesRes, optionsRes, settingsRes] = await Promise.all([
        supabase
          .from('profiles')
          .select('id, full_name, email, contifico_vendor_id')
          .eq('role', 'vendor')
          .order('full_name'),
        supabase
          .from('contifico_vendors')
          .select('contifico_id, name, identification')
          .order('name'),
        fetch('/api/companies/settings', { cache: 'no-store' }),
      ])

      if (profilesRes.error) throw new Error(profilesRes.error.message)
      if (optionsRes.error) throw new Error(optionsRes.error.message)

      setVendors(profilesRes.data ?? [])
      setOptions(optionsRes.data ?? [])

      if (settingsRes.ok) {
        const s = await settingsRes.json()
        if (typeof s.visit_alert_days === 'number') setAlertDays(s.visit_alert_days)
      }
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : 'Error cargando datos')
    } finally {
      setLoading(false)
    }
  }, [supabase])

  useEffect(() => {
    loadData()
  }, [loadData])

  const linkedIds = useMemo(
    () => new Set(vendors.map((v) => v.contifico_vendor_id).filter(Boolean) as string[]),
    [vendors]
  )
  const availableOptions = options.filter((o) => !linkedIds.has(o.contifico_id))
  const vendorName = (id: string | null) =>
    id ? options.find((o) => o.contifico_id === id)?.name ?? id : '—'

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault()
    setCreateMsg(null)
    if (!fullName.trim() || !email.trim() || password.length < 6 || !vendorId) {
      setCreateMsg({ ok: false, text: 'Completa todos los campos (contraseña mínimo 6 caracteres).' })
      return
    }
    setCreating(true)
    try {
      const res = await fetch('/api/users/vendor', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          full_name: fullName.trim(),
          email: email.trim(),
          password,
          contifico_vendor_id: vendorId,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setCreateMsg({ ok: false, text: data.error || 'No se pudo crear el vendedor.' })
        return
      }
      setCreateMsg({ ok: true, text: 'Vendedor creado correctamente.' })
      setFullName('')
      setEmail('')
      setPassword('')
      setVendorId('')
      await loadData()
    } catch {
      setCreateMsg({ ok: false, text: 'Error de conexión.' })
    } finally {
      setCreating(false)
    }
  }

  async function handleSaveDays(e: React.FormEvent) {
    e.preventDefault()
    setDaysMsg(null)
    if (!Number.isInteger(alertDays) || alertDays < 1 || alertDays > 365) {
      setDaysMsg({ ok: false, text: 'Ingresa un número entre 1 y 365.' })
      return
    }
    setSavingDays(true)
    try {
      const res = await fetch('/api/companies/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ visit_alert_days: alertDays }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setDaysMsg({ ok: false, text: data.error || 'No se pudo guardar.' })
        return
      }
      setDaysMsg({ ok: true, text: 'Configuración guardada.' })
    } catch {
      setDaysMsg({ ok: false, text: 'Error de conexión.' })
    } finally {
      setSavingDays(false)
    }
  }

  return (
    <main className="min-h-screen bg-surface-bg p-4 md:p-8">
      <div className="mx-auto max-w-5xl space-y-6">
        <h1 className="text-2xl font-bold text-brand-navy">Usuarios y configuración</h1>

        {loadError && (
          <div className="card border-brand-red text-sm text-brand-red">{loadError}</div>
        )}

        {/* Vendedores */}
        <section className="card">
          <h2 className="mb-4 text-lg font-semibold text-brand-navy">Vendedores</h2>
          {loading ? (
            <p className="text-sm text-gray-500">Cargando…</p>
          ) : vendors.length === 0 ? (
            <p className="text-sm text-gray-500">Aún no hay vendedores.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-surface-border text-gray-500">
                  <tr>
                    <th className="py-2 pr-4">Nombre</th>
                    <th className="py-2 pr-4">Email</th>
                    <th className="py-2">Vendedor Contífico</th>
                  </tr>
                </thead>
                <tbody>
                  {vendors.map((v) => (
                    <tr key={v.id} className="border-b border-surface-border last:border-0">
                      <td className="py-2 pr-4 font-medium">{v.full_name}</td>
                      <td className="py-2 pr-4">{v.email}</td>
                      <td className="py-2">{vendorName(v.contifico_vendor_id)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Nuevo vendedor */}
        <section className="card">
          <h2 className="mb-4 text-lg font-semibold text-brand-navy">Crear vendedor</h2>
          <form onSubmit={handleCreate} className="grid gap-4 md:grid-cols-2">
            <div>
              <label className="mb-1 block text-sm font-medium">Nombre completo</label>
              <input className="input" value={fullName} onChange={(e) => setFullName(e.target.value)} />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium">Email</label>
              <input type="email" className="input" value={email} onChange={(e) => setEmail(e.target.value)} />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium">Contraseña</label>
              <input
                type="password"
                className="input"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="new-password"
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium">Vendedor en Contífico</label>
              <select className="input" value={vendorId} onChange={(e) => setVendorId(e.target.value)}>
                <option value="">Selecciona…</option>
                {availableOptions.map((o) => (
                  <option key={o.contifico_id} value={o.contifico_id}>
                    {o.name}
                    {o.identification ? ` (${o.identification})` : ''}
                  </option>
                ))}
              </select>
              {!loading && options.length === 0 && (
                <p className="mt-1 text-xs text-brand-amber">
                  No hay vendedores de Contífico sincronizados todavía.
                </p>
              )}
            </div>
            <div className="md:col-span-2 flex items-center gap-4">
              <button type="submit" className="btn-primary" disabled={creating}>
                {creating ? 'Creando…' : 'Crear vendedor'}
              </button>
              {createMsg && (
                <span className={`text-sm ${createMsg.ok ? 'text-brand-green' : 'text-brand-red'}`}>
                  {createMsg.text}
                </span>
              )}
            </div>
          </form>
        </section>

        {/* Alertas de visita */}
        <section className="card">
          <h2 className="mb-4 text-lg font-semibold text-brand-navy">Alerta de visitas</h2>
          <form onSubmit={handleSaveDays} className="flex flex-wrap items-end gap-4">
            <div>
              <label className="mb-1 block text-sm font-medium">Días sin visita para alertar</label>
              <input
                type="number"
                min={1}
                max={365}
                className="input w-32"
                value={Number.isNaN(alertDays) ? '' : alertDays}
                onChange={(e) => setAlertDays(parseInt(e.target.value, 10))}
              />
            </div>
            <button type="submit" className="btn-primary" disabled={savingDays}>
              {savingDays ? 'Guardando…' : 'Guardar'}
            </button>
            {daysMsg && (
              <span className={`text-sm ${daysMsg.ok ? 'text-brand-green' : 'text-brand-red'}`}>
                {daysMsg.text}
              </span>
            )}
          </form>
        </section>
      </div>
    </main>
  )
}
