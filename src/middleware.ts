// src/middleware.ts: Middleware: refresco de sesión, autenticación, RBAC y bloqueo de empresas inactivas
import { NextResponse, type NextRequest } from 'next/server'
import { createServerClient, type CookieOptions } from '@supabase/ssr'
import type { Database } from '@/types/database'

const PUBLIC_PATHS = [
  '/login',
  '/register-company',
  '/reset-password',
  '/api/auth/callback',
  '/api/cron',
  '/api/sync',
  '/api/companies/register',
]

function matches(pathname: string, list: string[]) {
  return list.some((p) => pathname === p || pathname.startsWith(p + '/'))
}

export async function middleware(request: NextRequest) {
  let response = NextResponse.next({ request: { headers: request.headers } })

  const supabase = createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        get(name: string) {
          return request.cookies.get(name)?.value
        },
        set(name: string, value: string, options: CookieOptions) {
          request.cookies.set({ name, value, ...options })
          response = NextResponse.next({ request: { headers: request.headers } })
          response.cookies.set({ name, value, ...options })
        },
        remove(name: string, options: CookieOptions) {
          request.cookies.set({ name, value: '', ...options })
          response = NextResponse.next({ request: { headers: request.headers } })
          response.cookies.set({ name, value: '', ...options })
        },
      },
    }
  )

  const {
    data: { user },
  } = await supabase.auth.getUser()

  const { pathname, searchParams } = request.nextUrl
  const isPublic = matches(pathname, PUBLIC_PATHS)

  const redirectTo = (path: string, search = '') => {
    const url = request.nextUrl.clone()
    url.pathname = path
    url.search = search
    if (url.pathname === pathname && url.search === request.nextUrl.search) {
      return response
    }
    const res = NextResponse.redirect(url)
    response.cookies.getAll().forEach((c) => res.cookies.set(c))
    return res
  }

  // Sin sesión
  if (!user) {
    if (isPublic) return response
    if (pathname.startsWith('/api/')) {
      return NextResponse.json({ error: 'No autenticado' }, { status: 401 })
    }
    return redirectTo('/login')
  }

  // Nunca redirigir fuera de /login si viene con ?error= o si es una ruta pública de registro/reset
  if (
    matches(pathname, [
      '/register-company',
      '/reset-password',
      '/api/cron',
      '/api/sync',
      '/api/auth/callback',
      '/api/companies/register',
    ])
  ) {
    return response
  }

  if (pathname === '/login' && searchParams.has('error')) {
    return response
  }

  const serviceHeaders = {
    apikey: process.env.SUPABASE_SERVICE_ROLE_KEY!,
    Authorization: `Bearer ${process.env.SUPABASE_SERVICE_ROLE_KEY!}`,
  }

  // Perfil del usuario (consulta directa con service_role para evitar bloqueos RLS en Edge)
  const profileRes = await fetch(
    `${process.env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/profiles?id=eq.${user.id}&select=role,company_id`,
    {
      headers: serviceHeaders,
      cache: 'no-store',
    }
  )
  const profileRows = profileRes.ok ? await profileRes.json() : []
  const profile = Array.isArray(profileRows) && profileRows.length > 0 ? profileRows[0] : null

  if (!profile) {
    console.error('[MIDDLEWARE] Perfil no encontrado para user.id:', user.id, 'status:', profileRes.status)
    if (pathname === '/login') return response
    return redirectTo('/login', '?error=sin_perfil')
  }

  const role = profile.role

  // Bloqueo de empresa inactiva (excepto superadmin)
  if (role !== 'superadmin' && profile.company_id) {
    const companyRes = await fetch(
      `${process.env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/companies?id=eq.${profile.company_id}&select=is_active`,
      {
        headers: serviceHeaders,
        cache: 'no-store',
      }
    )
    const companyRows = companyRes.ok ? await companyRes.json() : []
    const company = Array.isArray(companyRows) && companyRows.length > 0 ? companyRows[0] : null

    if (!company || company.is_active === false) {
      await supabase.auth.signOut()
      if (pathname.startsWith('/api/')) {
        return NextResponse.json({ error: 'Empresa inactiva' }, { status: 403 })
      }
      if (pathname === '/login') return response
      return redirectTo('/login', '?error=empresa_inactiva')
    }
  }

  // Admin sin empresa: debe completar el registro de empresa
  if (role === 'admin' && !profile.company_id) {
    return redirectTo('/register-company')
  }

  // Usuario con sesión válida en /login → inicio
  if (pathname === '/login') {
    return redirectTo('/')
  }

  // RBAC por rol
  if (pathname.startsWith('/superadmin') && role !== 'superadmin') {
    return redirectTo('/')
  }
  if (pathname.startsWith('/admin') && role !== 'admin' && role !== 'superadmin') {
    return redirectTo('/')
  }

  return response
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)',
  ],
}
