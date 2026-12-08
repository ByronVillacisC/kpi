// src/app/api/sync/worker/route.ts
// Worker de sincronización Contífico → Supabase.
// POST con Authorization: Bearer <CRON_SECRET>. Body opcional: { company_id }.
// 1 empresa por turno, bloqueo atómico is_syncing, cutoff 45 s.
import { NextRequest, NextResponse } from 'next/server'
import { timingSafeEqual } from 'crypto'
import { createAdminClient } from '@/lib/supabase/admin'
import { decrypt } from '@/lib/crypto/aes'
import { ContificoClient } from '@/lib/contifico/client'
import {
  isContificoVendor,
  isContificoClient,
  mapVendor,
  mapClient,
  mapProduct,
  mapDocument,
  mapCollection,
  type MappedInvoice,
} from '@/lib/contifico/mapper'
import {
  ecuadorToday,
  addDays,
  calculateCompanyKpis,
  updateCompanyFilterOptions,
} from '@/lib/kpi/calculator'
import type { TablesInsert } from '@/types/database'

export const maxDuration = 60
export const dynamic = 'force-dynamic'

const CUTOFF_MS = 45_000
const LOCK_TIMEOUT_MS = 10 * 60 * 1000
const HISTORICAL_START = '2021-01-01'
const BATCH = 500
const IN_CHUNK = 200

type Admin = ReturnType<typeof createAdminClient>

function isAuthorized(request: NextRequest): boolean {
  const secret = process.env.CRON_SECRET
  if (!secret) return false
  const header = request.headers.get('authorization') || ''
  const expected = Buffer.from(`Bearer ${secret}`)
  const received = Buffer.from(header)
  if (expected.length !== received.length) return false
  return timingSafeEqual(expected, received)
}

function chunk<T>(arr: T[], size: number): T[][] {
  const out: T[][] = []
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size))
  return out
}

function subtractMonths(yyyymmdd: string, months: number): string {
  const [y, m, d] = yyyymmdd.split('-').map(Number)
  const date = new Date(Date.UTC(y, m - 1 - months, d))
  return date.toISOString().slice(0, 10)
}

/** Mapa contifico_id → { id, assigned_vendor_id } de clientes. */
async function loadClientMap(
  admin: Admin,
  companyId: string
): Promise<Map<string, { id: string; assigned_vendor_id: string | null }>> {
  const map = new Map<string, { id: string; assigned_vendor_id: string | null }>()
  let from = 0
  for (;;) {
    const { data, error } = await admin
      .from('clients')
      .select('id, contifico_id, assigned_vendor_id')
      .eq('company_id', companyId)
      .range(from, from + 999)
    if (error) throw new Error(`Error leyendo clientes: ${error.message}`)
    for (const r of data ?? []) map.set(r.contifico_id, { id: r.id, assigned_vendor_id: r.assigned_vendor_id })
    if (!data || data.length < 1000) break
    from += 1000
  }
  return map
}

/** Mapa contifico_id → id de productos. */
async function loadProductMap(admin: Admin, companyId: string): Promise<Map<string, string>> {
  const map = new Map<string, string>()
  let from = 0
  for (;;) {
    const { data, error } = await admin
      .from('products')
      .select('id, contifico_id')
      .eq('company_id', companyId)
      .range(from, from + 999)
    if (error) throw new Error(`Error leyendo productos: ${error.message}`)
    for (const r of data ?? []) map.set(r.contifico_id, r.id)
    if (!data || data.length < 1000) break
    from += 1000
  }
  return map
}

async function upsertBatches<T extends 'contifico_vendors' | 'clients' | 'products' | 'collections'>(
  admin: Admin,
  table: T,
  rows: TablesInsert<T>[]
): Promise<void> {
  for (const part of chunk(rows, BATCH)) {
    const { error } = await admin
      .from(table)
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .upsert(part as any, { onConflict: 'company_id,contifico_id' })
    if (error) throw new Error(`Error guardando ${table}: ${error.message}`)
  }
}

/** Sincroniza catálogos solo si aún no existen clientes cargados en la empresa. */
async function syncCatalogs(admin: Admin, api: ContificoClient, companyId: string): Promise<number> {
  const { count } = await admin
    .from('clients')
    .select('id', { count: 'exact', head: true })
    .eq('company_id', companyId)

  if ((count ?? 0) > 0) {
    return 0
  }

  const allPersonas = await api.getClients()

  const vendors = allPersonas.filter(isContificoVendor).map(mapVendor)
  await upsertBatches(
    admin,
    'contifico_vendors',
    vendors.map((v) => ({ company_id: companyId, ...v }))
  )

  const clients = allPersonas.filter(isContificoClient).map(mapClient)
  await upsertBatches(
    admin,
    'clients',
    clients.map((c) => ({ company_id: companyId, ...c }))
  )

  const products = (await api.getProducts()).map(mapProduct)
  await upsertBatches(
    admin,
    'products',
    products.map((p) => ({ company_id: companyId, ...p }))
  )

  return vendors.length + clients.length + products.length
}

/**
 * Guarda documentos (FAC/NCT): elimina anulados, upsert de cabeceras
 * y reemplazo de ítems solo para documentos de los últimos 24 meses.
 */
async function saveDocuments(
  admin: Admin,
  companyId: string,
  docs: MappedInvoice[],
  clientMap: Map<string, { id: string; assigned_vendor_id: string | null }>,
  productMap: Map<string, string>,
  itemsFromDate: string
): Promise<number> {
  // 1. Anulados → eliminar
  const voidedIds = docs.filter((d) => d.voided).map((d) => d.contifico_id)
  for (const part of chunk(voidedIds, IN_CHUNK)) {
    const { error } = await admin
      .from('invoices')
      .delete()
      .eq('company_id', companyId)
      .in('contifico_id', part)
    if (error) throw new Error(`Error eliminando anulados: ${error.message}`)
  }

  // 2. Vigentes con cliente conocido
  const valid = docs.filter((d) => !d.voided && clientMap.has(d.client_contifico_id))
  let processed = voidedIds.length

  for (const part of chunk(valid, BATCH)) {
    const rows: TablesInsert<'invoices'>[] = part.map((d) => {
      const client = clientMap.get(d.client_contifico_id)!
      return {
        company_id: companyId,
        contifico_id: d.contifico_id,
        doc_type: d.doc_type,
        doc_number: d.doc_number,
        issue_date: d.issue_date,
        due_date: d.due_date,
        client_id: client.id,
        doc_vendor_id: d.doc_vendor_id,
        assigned_vendor_id: client.assigned_vendor_id,
        total_with_vat: d.total_with_vat,
        is_credit: d.is_credit,
        balance_due: d.balance_due,
      }
    })

    const { data: saved, error } = await admin
      .from('invoices')
      .upsert(rows, { onConflict: 'company_id,contifico_id' })
      .select('id, contifico_id')
    if (error) throw new Error(`Error guardando facturas: ${error.message}`)

    const idByContifico = new Map<string, string>()
    for (const s of saved ?? []) idByContifico.set(s.contifico_id, s.id)

    // 3. Ítems: solo últimos 24 meses (borrar + reinsertar)
    const recent = part.filter((d) => d.issue_date >= itemsFromDate)
    const recentInvoiceIds = recent
      .map((d) => idByContifico.get(d.contifico_id))
      .filter((id): id is string => !!id)

    for (const ids of chunk(recentInvoiceIds, IN_CHUNK)) {
      const { error: delErr } = await admin.from('invoice_items').delete().in('invoice_id', ids)
      if (delErr) throw new Error(`Error limpiando ítems: ${delErr.message}`)
    }

    const items: TablesInsert<'invoice_items'>[] = []
    for (const d of recent) {
      const invoiceId = idByContifico.get(d.contifico_id)
      if (!invoiceId) continue
      for (const it of d.items) {
        const productId = productMap.get(it.product_contifico_id)
        if (!productId) continue
        items.push({
          company_id: companyId,
          invoice_id: invoiceId,
          product_id: productId,
          quantity: it.quantity,
          line_total_with_vat: it.line_total_with_vat,
        })
      }
    }
    for (const itemPart of chunk(items, BATCH)) {
      const { error: insErr } = await admin.from('invoice_items').insert(itemPart)
      if (insErr) throw new Error(`Error guardando ítems: ${insErr.message}`)
    }

    processed += part.length
  }

  return processed
}

/** Sincroniza cobros desde una fecha; omite los que no tienen factura local. */
async function syncCollections(
  admin: Admin,
  api: ContificoClient,
  companyId: string,
  fromDate: string
): Promise<number> {
  const mapped = (await api.getCollections(fromDate))
    .map(mapCollection)
    .filter((c): c is NonNullable<typeof c> => c !== null)
  if (mapped.length === 0) return 0

  const invoiceKeys = Array.from(new Set(mapped.map((c) => c.invoice_contifico_id)))
  const invoiceMap = new Map<string, string>()
  for (const part of chunk(invoiceKeys, IN_CHUNK)) {
    const { data, error } = await admin
      .from('invoices')
      .select('id, contifico_id')
      .eq('company_id', companyId)
      .in('contifico_id', part)
    if (error) throw new Error(`Error leyendo facturas de cobros: ${error.message}`)
    for (const r of data ?? []) invoiceMap.set(r.contifico_id, r.id)
  }

  const rows: TablesInsert<'collections'>[] = []
  for (const c of mapped) {
    const invoiceId = invoiceMap.get(c.invoice_contifico_id)
    if (!invoiceId) continue
    rows.push({
      company_id: companyId,
      contifico_id: c.contifico_id,
      invoice_id: invoiceId,
      collection_date: c.collection_date,
      amount: c.amount,
    })
  }
  await upsertBatches(admin, 'collections', rows)
  return rows.length
}

export async function POST(request: NextRequest) {
  const startedAt = Date.now()
  const elapsed = () => Date.now() - startedAt

  if (!isAuthorized(request)) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 })
  }

  let bodyCompanyId: string | null = null
  try {
    const body = await request.json()
    if (body && typeof body.company_id === 'string' && body.company_id) {
      bodyCompanyId = body.company_id
    }
  } catch {
    // body vacío: se elige empresa automáticamente
  }

  const admin = createAdminClient()

  // ── Selección de empresa ──
  let companyId = bodyCompanyId
  if (!companyId) {
    const { data, error } = await admin
      .from('companies')
      .select('id')
      .eq('is_active', true)
      .eq('is_syncing', false)
      .order('last_synced_at', { ascending: true, nullsFirst: true })
      .limit(1)
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    if (!data || data.length === 0) {
      return NextResponse.json({ ok: true, message: 'No hay empresas pendientes' })
    }
    companyId = data[0].id
  }

  // ── Bloqueo atómico ──
  const nowIso = new Date().toISOString()
  const staleIso = new Date(Date.now() - LOCK_TIMEOUT_MS).toISOString()
  const { data: locked, error: lockErr } = await admin
    .from('companies')
    .update({ is_syncing: true, sync_locked_at: nowIso })
    .eq('id', companyId)
    .eq('is_active', true)
    .or(`is_syncing.eq.false,sync_locked_at.lt.${staleIso}`)
    .select('id, encrypted_api_key, api_key_iv, api_key_tag, sync_cursor_date, historical_cursor_date, historical_completed')
  if (lockErr) return NextResponse.json({ error: lockErr.message }, { status: 500 })
  if (!locked || locked.length === 0) {
    return NextResponse.json({ error: 'Empresa ocupada, inactiva o inexistente' }, { status: 409 })
  }

  const company = locked[0]
  let records = 0
  let partial = false

  try {
    const apiKey = decrypt({
      encrypted: company.encrypted_api_key,
      iv: company.api_key_iv,
      tag: company.api_key_tag,
    })
    const api = new ContificoClient(apiKey)
    const today = ecuadorToday()
    const itemsFromDate = subtractMonths(today, 24)

    // 1. Catálogos
    records += await syncCatalogs(admin, api, companyId)
    const clientMap = await loadClientMap(admin, companyId)
    const productMap = await loadProductMap(admin, companyId)

    // 2. Documentos incrementales
    const incStart = company.sync_cursor_date ?? addDays(today, -30)
    if (elapsed() < CUTOFF_MS) {
      const docs = (await api.getDocuments(incStart, today))
        .map(mapDocument)
        .filter((d): d is MappedInvoice => d !== null)
      records += await saveDocuments(admin, companyId, docs, clientMap, productMap, itemsFromDate)

      // 3. Cobros recientes
      if (elapsed() < CUTOFF_MS) {
        records += await syncCollections(admin, api, companyId, incStart)
        const { error: curErr } = await admin
          .from('companies')
          .update({ sync_cursor_date: today })
          .eq('id', companyId)
        if (curErr) throw new Error(`Error actualizando cursor: ${curErr.message}`)
      } else {
        partial = true
      }
    } else {
      partial = true
    }

    // 4. KPIs y filtros
    if (elapsed() < CUTOFF_MS) {
      await calculateCompanyKpis(companyId, admin)
      await updateCompanyFilterOptions(companyId, admin)
    } else {
      partial = true
    }

    // 5. Histórico (cabeceras desde 2021, bloques de 1 mes, con el tiempo restante)
    if (!company.historical_completed) {
      let histEnd = company.historical_cursor_date ?? addDays(incStart, -1)
      let completed = histEnd < HISTORICAL_START
      while (!completed && elapsed() < CUTOFF_MS) {
        let blockStart = subtractMonths(histEnd, 1)
        if (blockStart < HISTORICAL_START) blockStart = HISTORICAL_START
        const docs = (await api.getDocuments(blockStart, histEnd))
          .map(mapDocument)
          .filter((d): d is MappedInvoice => d !== null)
        records += await saveDocuments(admin, companyId, docs, clientMap, productMap, itemsFromDate)
        completed = blockStart <= HISTORICAL_START
        histEnd = addDays(blockStart, -1)
        const { error: histErr } = await admin
          .from('companies')
          .update({ historical_cursor_date: histEnd, historical_completed: completed })
          .eq('id', companyId)
        if (histErr) throw new Error(`Error actualizando cursor histórico: ${histErr.message}`)
      }
      if (completed && company.historical_cursor_date == null && histEnd < HISTORICAL_START) {
        await admin.from('companies').update({ historical_completed: true }).eq('id', companyId)
      }
      if (!completed) partial = true
    }

    await admin.from('sync_logs').insert({
      company_id: companyId,
      status: 'success',
      records_processed: records,
      error_message: partial ? 'Sincronización parcial por límite de tiempo; continúa en el próximo turno' : null,
    })
    await admin
      .from('companies')
      .update({ is_syncing: false, sync_locked_at: null, last_synced_at: new Date().toISOString() })
      .eq('id', companyId)

    return NextResponse.json({ ok: true, company_id: companyId, records_processed: records, partial })
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Error desconocido'
    await admin.from('sync_logs').insert({
      company_id: companyId,
      status: 'error',
      records_processed: records,
      error_message: message.slice(0, 1000),
    })
    await admin
      .from('companies')
      .update({ is_syncing: false, sync_locked_at: null })
      .eq('id', companyId)
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
