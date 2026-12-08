'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'

// Modo "solicitar": sin sesión → envía correo con enlace.
// Modo "actualizar": con sesión (llega desde /api/auth/callback) → nueva contraseña.
export default function ResetPasswordPage() {
  const [mode, setMode] = useState<'loading' | 'request' | 'update'>('loading')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)

  useEffect(() => {
    const supabase = createClient()
    supabase.auth.getUser().then(({ data }) => {
      setMode(data.user ? 'update' : 'request')
    })
  }, [])

  async function onRequest(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    setMessage(null)
    setLoading(true)
    const supabase = createClient()
    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? window.location.origin
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${siteUrl}/api/auth/callback?next=/reset-password`,
    })
    setLoading(false)
    if (error) {
      setError('No se pudo enviar el correo. Intenta nuevamente.')
      return
    }
    setMessage('Si el correo existe, recibirás un enlace para restablecer tu contraseña.')
  }

  async function onUpdate(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    if (password.length < 8) {
      setError('La contraseña debe tener al menos 8 caracteres.')
      return
    }
    if (password !== confirm) {
      setError('Las contraseñas no coinciden.')
      return
    }
    setLoading(true)
    const supabase = createClient()
    const { error } = await supabase.auth.updateUser({ password })
    setLoading(false)
    if (error) {
      setError('No se pudo actualizar la contraseña.')
      return
    }
    window.location.href = '/'
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-surface-bg p-4">
      <div className="card w-full max-w-sm space-y-4">
        <h1 className="text-center text-3xl font-bold text-brand-navy">kpi</h1>

        {error && <div className="rounded-md bg-red-50 p-3 text-sm text-brand-red">{error}</div>}
        {message && (
          <div className="rounded-md bg-green-50 p-3 text-sm text-brand-green">{message}</div>
        )}

        {mode === 'loading' && <p className="text-center text-sm text-gray-500">Cargando…</p>}

        {mode === 'request' && (
          <form onSubmit={onRequest} className="space-y-4">
            <p className="text-center text-sm text-gray-500">Restablecer contraseña</p>
            <div>
              <label className="mb-1 block text-sm font-medium">Correo</label>
              <input
                type="email"
                required
                className="input"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
            <button type="submit" disabled={loading} className="btn-primary w-full">
              {loading ? 'Enviando…' : 'Enviar enlace'}
            </button>
          </form>
        )}

        {mode === 'update' && (
          <form onSubmit={onUpdate} className="space-y-4">
            <p className="text-center text-sm text-gray-500">Escribe tu nueva contraseña</p>
            <div>
              <label className="mb-1 block text-sm font-medium">Nueva contraseña</label>
              <input
                type="password"
                required
                autoComplete="new-password"
                className="input"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium">Confirmar contraseña</label>
              <input
                type="password"
                required
                autoComplete="new-password"
                className="input"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
              />
            </div>
            <button type="submit" disabled={loading} className="btn-primary w-full">
              {loading ? 'Guardando…' : 'Guardar contraseña'}
            </button>
          </form>
        )}

        <div className="text-center text-sm">
          <Link href="/login" className="text-brand-cyan hover:underline">
            Volver a iniciar sesión
          </Link>
        </div>
      </div>
    </main>
  )
}
