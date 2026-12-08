'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'

// Registro de empresa (rol admin).
// 1) Si no hay sesión: crea el usuario con signUp.
// 2) Envía los datos de la empresa a POST /api/companies/register
//    (endpoint de la Fase 3: valida RUC, ping a Contífico, cifra la API Key).

const RUC_REGEX = /^\d{13}$/

export default function RegisterCompanyPage() {
  const [hasSession, setHasSession] = useState<boolean | null>(null)
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [companyName, setCompanyName] = useState('')
  const [ruc, setRuc] = useState('')
  const [apiKey, setApiKey] = useState('')
  const [visitAlertDays, setVisitAlertDays] = useState(30)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)

  useEffect(() => {
    const supabase = createClient()
    supabase.auth.getUser().then(({ data }) => setHasSession(!!data.user))
  }, [])

  function validate(): string | null {
    if (!hasSession) {
      if (fullName.trim().length < 3) return 'Ingresa tu nombre completo.'
      if (password.length < 8) return 'La contraseña debe tener al menos 8 caracteres.'
    }
    if (companyName.trim().length < 2) return 'Ingresa el Nombre Comercial.'
    if (!RUC_REGEX.test(ruc)) return 'El RUC debe tener exactamente 13 dígitos.'
    if (apiKey.trim().length === 0) return 'Ingresa la API Key de Contífico.'
    if (!Number.isInteger(visitAlertDays) || visitAlertDays < 1 || visitAlertDays > 365)
      return 'Los días de alerta de visita deben estar entre 1 y 365.'
    return null
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    setMessage(null)
    const v = validate()
    if (v) {
      setError(v)
      return
    }
    setLoading(true)
    const supabase = createClient()

    // Paso 1: crear usuario si no hay sesión
    if (!hasSession) {
      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: { data: { full_name: fullName.trim() } },
      })
      if (error) {
        setLoading(false)
        setError('No se pudo crear el usuario: ' + error.message)
        return
      }
      if (!data.session) {
        // Supabase exige confirmar el correo antes de continuar
        setLoading(false)
        setMessage(
          'Revisa tu correo y confirma tu cuenta. Luego inicia sesión y vuelve a esta página para registrar la empresa.'
        )
        return
      }
    }

    // Paso 2: registrar la empresa
    try {
      const res = await fetch('/api/companies/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: companyName.trim(),
          ruc,
          api_key: apiKey.trim(),
          visit_alert_days: visitAlertDays,
        }),
      })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) {
        setLoading(false)
        setError(body?.error ?? 'No se pudo registrar la empresa.')
        return
      }
      window.location.href = '/'
    } catch {
      setLoading(false)
      setError('Error de conexión. Intenta nuevamente.')
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-surface-bg p-4">
      <form onSubmit={onSubmit} className="card w-full max-w-md space-y-4">
        <h1 className="text-center text-3xl font-bold text-brand-navy">kpi</h1>
        <p className="text-center text-sm text-gray-500">Registrar empresa</p>

        {error && <div className="rounded-md bg-red-50 p-3 text-sm text-brand-red">{error}</div>}
        {message && (
          <div className="rounded-md bg-green-50 p-3 text-sm text-brand-green">{message}</div>
        )}

        {hasSession === false && (
          <>
            <div>
              <label className="mb-1 block text-sm font-medium">Nombre completo</label>
              <input className="input" required value={fullName} onChange={(e) => setFullName(e.target.value)} />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium">Correo</label>
              <input type="email" className="input" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium">Contraseña</label>
              <input type="password" className="input" required autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
            </div>
          </>
        )}

        <div>
          <label className="mb-1 block text-sm font-medium">Nombre Comercial</label>
          <input className="input" required value={companyName} onChange={(e) => setCompanyName(e.target.value)} />
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium">RUC (13 dígitos)</label>
          <input
            className={RUC_REGEX.test(ruc) || ruc.length === 0 ? 'input' : 'input input-error'}
            required
            inputMode="numeric"
            maxLength={13}
            value={ruc}
            onChange={(e) => setRuc(e.target.value.replace(/\D/g, ''))}
          />
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium">API Key de Contífico</label>
          <input type="password" className="input" required autoComplete="off" value={apiKey} onChange={(e) => setApiKey(e.target.value)} />
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium">Días máximos sin visitar a un cliente</label>
          <input
            type="number"
            className="input"
            min={1}
            max={365}
            required
            value={visitAlertDays}
            onChange={(e) => setVisitAlertDays(parseInt(e.target.value || '0', 10))}
          />
        </div>

        <button type="submit" disabled={loading || hasSession === null} className="btn-primary w-full">
          {loading ? 'Registrando…' : 'Registrar empresa'}
        </button>

        <div className="text-center text-sm">
          <Link href="/login" className="text-brand-cyan hover:underline">
            Ya tengo cuenta — Iniciar sesión
          </Link>
        </div>
      </form>
    </main>
  )
}
