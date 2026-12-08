// GET /api/clients/search?q=texto
// Búsqueda en cascada (RPC search_clients_cascade) sobre todos los clientes de la empresa.
import { NextResponse, type NextRequest } from 'next/server'
import { createClient } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const supabase = createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'No autenticado' }, { status: 401 })

  const { data: profile } = await supabase
    .from('profiles')
    .select('company_id')
    .eq('id', user.id)
    .single()

  if (!profile?.company_id) {
    return NextResponse.json({ error: 'Usuario sin empresa' }, { status: 403 })
  }

  const q = (request.nextUrl.searchParams.get('q') ?? '').trim()
  if (q.length === 0) return NextResponse.json([])

  const { data, error } = await supabase.rpc('search_clients_cascade', {
    p_company_id: profile.company_id,
    p_query: q.slice(0, 100),
  })

  if (error) {
    return NextResponse.json({ error: 'Error en la búsqueda' }, { status: 500 })
  }
  return NextResponse.json(data ?? [])
}
