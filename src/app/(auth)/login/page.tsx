'use client'

import { Suspense, useState } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'

const ERRORS: Record<string, string> = {
  empresa_inactiva: 'Tu empresa está desactivada. Contacta al administrador de la plataforma.',
  sin_perfil: 'Tu usuario no tiene un perfil asignado.',
  enlace_invalido: 'El enlace no es válido o ha expirado.',
}

function LoginForm() {
  const searchParams = useSearchParams()
  const paramError = searchParams.get('error')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(
    paramError ? ERRORS[paramError] ?? 'Ocurrió un error.' : null
  )

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    setLoading(true)
    const supabase = createClient()
    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    })
    setLoading(false)
    if (error) {
      setError('Correo o contraseña incorrectos.')
      return
    }
    // Recarga completa para que el middleware aplique RBAC
    window.location.href = '/'
  }

  return (
    <form onSubmit={onSubmit} className="card w-full max-w-sm space-y-4">
      <h1 className="text-center text-3xl font-bold text-brand-navy">kpi</h1>
      <p className="text-center text-sm text-gray-500">Inicia sesión en tu cuenta</p>

      {error && (
        <div className="rounded-md bg-red-50 p-3 text-sm text-brand-red">{error}</div>
      )}

      <div>
        <label className="mb-1 block text-sm font-medium">Correo</label>
        <input
          type="email"
          required
          autoComplete="email"
          className="input"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
      </div>

      <div>
        <label className="mb-1 block text-sm font-medium">Contraseña</label>
        <input
          type="password"
          required
          autoComplete="current-password"
          className="input"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
      </div>

      <button type="submit" disabled={loading} className="btn-primary w-full">
        {loading ? 'Ingresando…' : 'Ingresar'}
      </button>

      <div className="flex justify-between text-sm">
        <Link href="/reset-password" className="text-brand-cyan hover:underline">
          ¿Olvidaste tu contraseña?
        </Link>
        <Link href="/register-company" className="text-brand-cyan hover:underline">
          Registrar empresa
        </Link>
      </div>
    </form>
  )
}

export default function LoginPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-surface-bg p-4">
      <Suspense>
        <LoginForm />
      </Suspense>
    </main>
  )
}
