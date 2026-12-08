// Motor de cálculo de KPIs por cliente (Sección 2.1 de ARQUITECTURA_KPI_V10).
// SOLO servidor: usa el cliente service_role.
import 'server-only'
import { createAdminClient } from '@/lib/supabase/admin'
import type {
  TablesInsert,
  TopProductItem,
  TopBrandItem,
  TopCategoryItem,
} from '@/types/database'

const PAGE_SIZE = 1000
const UPSERT_BATCH = 500

type AdminClient = ReturnType<typeof createAdminClient>

// ── Fechas (America/Guayaquil) ──────────────────────────────────

/** Fecha actual en Ecuador como YYYY-MM-DD. */
export function ecuadorToday(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Guayaquil',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date())
}

function toUtcMs(yyyymmdd: string): number {
  const [y, m, d] = yyyymmdd.split('-').map(Number)
  return Date.UTC(y, m - 1, d)
}

/** Días enteros entre dos fechas YYYY-MM-DD (b - a). */
function daysBetween(a: string, b: string): number {
  return Math.round((toUtcMs(b) - toUtcMs(a)) / 86_400_000)
}

/** Suma (o resta) días a una fecha YYYY-MM-DD. */
export function addDays(yyyymmdd: string, days: number): string {
  const dt = new Date(toUtcMs(yyyymmdd) + days * 86_400_000)
  return dt.toISOString().slice(0, 10)
}

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100
}

function num(v: unknown): number {
  const n = typeof v === 'number' ? v : parseFloat(String(v ?? 0))
  return Number.isFinite(n) ? n : 0
}

// ── Carga paginada ──────────────────────────────────────────────

async function loadAll<T>(
  fetchPage: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>
): Promise<T[]> {
  const all: T[] = []
  let from = 0
  // eslint-disable-next-line no-constant-condition
  while (true) {
    const { data, error } = await fetchPage(from, from + PAGE_SIZE - 1)
    if (error) throw new Error(error.message)
    const rows = data ?? []
    all.push(...rows)
    if (rows.length < PAGE_SIZE) break
    from += PAGE_SIZE
  }
  return all
}

// ── Tipos internos ──────────────────────────────────────────────

interface InvRow {
  id: string
  client_id: string
  doc_type: string
  issue_date: string
  total_with_vat: number
  balance_due: number
  is_credit: boolean
}

interface ItemRow {
  invoice_id: string
  product_id: string
  quantity: number
  line_total_with_vat: number
}

interface ProdRow {
  id: string
  contifico_id: string
  sku: string | null
  name: string
  brand_clean: string
  category_clean: string
}

interface CollRow {
  invoice_id: string
  collection_date: string
}

interface VisitRow {
  client_id: string
  visit_date: string
  outcome: string
}

interface ItemAgg {
  quantity: number
  amount: number
}

// ── Rankings ────────────────────────────────────────────────────

function buildRankings(
  items: { product_id: string; quantity: number; amount: number }[],
  products: Map<string, ProdRow>
): { top_products: TopProductItem[]; top_brands: TopBrandItem[]; top_categories: TopCategoryItem[] } {
  const byProduct = new Map<string, ItemAgg>()
  for (const it of items) {
    const agg = byProduct.get(it.product_id) ?? { quantity: 0, amount: 0 }
    agg.quantity += it.quantity
    agg.amount += it.amount
    byProduct.set(it.product_id, agg)
  }

  let totalNet = 0
  byProduct.forEach((a) => {
    totalNet += a.amount
  })
  const pct = (amount: number) => (totalNet !== 0 ? round2((amount / totalNet) * 100) : 0)

  const byBrand = new Map<string, ItemAgg & { products: Set<string> }>()
  const byCategory = new Map<string, ItemAgg>()
  const productList: TopProductItem[] = []

  byProduct.forEach((agg, productId) => {
    const p = products.get(productId)
    if (!p) return
    productList.push({
      contifico_id: p.contifico_id,
      sku: p.sku ?? '',
      name: p.name,
      brand_clean: p.brand_clean,
      category_clean: p.category_clean,
      quantity: round2(agg.quantity),
      net_amount: round2(agg.amount),
      pct: pct(agg.amount),
    })

    const b = byBrand.get(p.brand_clean) ?? { quantity: 0, amount: 0, products: new Set<string>() }
    b.quantity += agg.quantity
    b.amount += agg.amount
    b.products.add(productId)
    byBrand.set(p.brand_clean, b)

    const c = byCategory.get(p.category_clean) ?? { quantity: 0, amount: 0 }
    c.quantity += agg.quantity
    c.amount += agg.amount
    byCategory.set(p.category_clean, c)
  })

  const top_products = productList.sort((a, b) => b.net_amount - a.net_amount).slice(0, 15)

  const top_brands: TopBrandItem[] = Array.from(byBrand.entries())
    .map(([brand, a]) => ({
      brand_clean: brand,
      distinct_products: a.products.size,
      quantity: round2(a.quantity),
      net_amount: round2(a.amount),
      pct: pct(a.amount),
    }))
    .sort((a, b) => b.net_amount - a.net_amount)
    .slice(0, 10)

  const top_categories: TopCategoryItem[] = Array.from(byCategory.entries())
    .map(([cat, a]) => ({
      category_clean: cat,
      quantity: round2(a.quantity),
      net_amount: round2(a.amount),
      pct: pct(a.amount),
    }))
    .sort((a, b) => b.net_amount - a.net_amount)
    .slice(0, 10)

  return { top_products, top_brands, top_categories }
}

// ── Cálculo principal ───────────────────────────────────────────

/**
 * Recalcula client_kpis para TODOS los clientes de la empresa.
 * Devuelve la cantidad de filas upsertadas.
 */
export async function calculateCompanyKpis(companyId: string, client?: AdminClient): Promise<number> {
  const supabase = client ?? createAdminClient()

  const { data: company, error: compErr } = await supabase
    .from('companies')
    .select('visit_alert_days')
    .eq('id', companyId)
    .single()
  if (compErr || !company) throw new Error(compErr?.message ?? 'Empresa no encontrada')
  const alertDays = company.visit_alert_days

  const clients = await loadAll<{ id: string }>((from, to) =>
    supabase.from('clients').select('id').eq('company_id', companyId).order('id').range(from, to)
  )
  if (clients.length === 0) return 0

  const invoices = await loadAll<InvRow>((from, to) =>
    supabase
      .from('invoices')
      .select('id, client_id, doc_type, issue_date, total_with_vat, balance_due, is_credit')
      .eq('company_id', companyId)
      .order('id')
      .range(from, to)
  )

  const items = await loadAll<ItemRow>((from, to) =>
    supabase
      .from('invoice_items')
      .select('invoice_id, product_id, quantity, line_total_with_vat')
      .eq('company_id', companyId)
      .order('id')
      .range(from, to)
  )

  const productsArr = await loadAll<ProdRow>((from, to) =>
    supabase
      .from('products')
      .select('id, contifico_id, sku, name, brand_clean, category_clean')
      .eq('company_id', companyId)
      .order('id')
      .range(from, to)
  )

  const collections = await loadAll<CollRow>((from, to) =>
    supabase
      .from('collections')
      .select('invoice_id, collection_date')
      .eq('company_id', companyId)
      .order('id')
      .range(from, to)
  )

  const visits = await loadAll<VisitRow>((from, to) =>
    supabase
      .from('client_visits')
      .select('client_id, visit_date, outcome')
      .eq('company_id', companyId)
      .order('id')
      .range(from, to)
  )

  const today = ecuadorToday()
  const date90 = addDays(today, -90)

  // Índices
  const products = new Map<string, ProdRow>()
  for (const p of productsArr) products.set(p.id, p)

  const invoiceById = new Map<string, InvRow>()
  const invoicesByClient = new Map<string, InvRow[]>()
  for (const inv of invoices) {
    inv.total_with_vat = num(inv.total_with_vat)
    inv.balance_due = num(inv.balance_due)
    invoiceById.set(inv.id, inv)
    const list = invoicesByClient.get(inv.client_id) ?? []
    list.push(inv)
    invoicesByClient.set(inv.client_id, list)
  }

  const collectionsByInvoice = new Map<string, CollRow[]>()
  for (const c of collections) {
    const list = collectionsByInvoice.get(c.invoice_id) ?? []
    list.push(c)
    collectionsByInvoice.set(c.invoice_id, list)
  }

  const itemsByClient = new Map<string, ItemRow[]>()
  for (const it of items) {
    const inv = invoiceById.get(it.invoice_id)
    if (!inv) continue
    it.quantity = num(it.quantity)
    it.line_total_with_vat = num(it.line_total_with_vat)
    const list = itemsByClient.get(inv.client_id) ?? []
    list.push(it)
    itemsByClient.set(inv.client_id, list)
  }

  const visitsByClient = new Map<string, VisitRow[]>()
  for (const v of visits) {
    const list = visitsByClient.get(v.client_id) ?? []
    list.push(v)
    visitsByClient.set(v.client_id, list)
  }

  // Precio unitario promedio por cliente (ítems FAC con quantity > 0)
  const avgUnitPrice = new Map<string, number>()
  itemsByClient.forEach((list, clientId) => {
    let qty = 0
    let amt = 0
    for (const it of list) {
      const inv = invoiceById.get(it.invoice_id)
      if (!inv || inv.doc_type !== 'FAC' || it.quantity <= 0) continue
      qty += it.quantity
      amt += it.line_total_with_vat
    }
    if (qty > 0) avgUnitPrice.set(clientId, amt / qty)
  })

  // PERCENT_RANK: (posición - 1) / (n - 1); empates comparten la primera posición
  const sortedPrices = Array.from(avgUnitPrice.values()).sort((a, b) => a - b)
  const nPrices = sortedPrices.length
  const percentRank = (value: number): number => {
    if (nPrices <= 1) return 0
    let idx = 0
    while (idx < nPrices && sortedPrices[idx] < value) idx++
    return idx / (nPrices - 1)
  }

  const rows: TablesInsert<'client_kpis'>[] = []

  for (const { id: clientId } of clients) {
    const invs = invoicesByClient.get(clientId) ?? []
    const facs = invs.filter((i) => i.doc_type === 'FAC')
    const ncts = invs.filter((i) => i.doc_type === 'NCT')
    const facs90 = facs.filter((i) => i.issue_date >= date90)
    const ncts90 = ncts.filter((i) => i.issue_date >= date90)

    const sum = (list: InvRow[]) => list.reduce((s, i) => s + i.total_with_vat, 0)

    const netAll = sum(facs) - sum(ncts)
    const net90 = sum(facs90) - sum(ncts90)
    const countAll = facs.length
    const count90 = facs90.length

    const maxTicket = facs.reduce((m, i) => Math.max(m, i.total_with_vat), 0)

    let minDate: string | null = null
    let maxDate: string | null = null
    for (const f of facs) {
      if (minDate === null || f.issue_date < minDate) minDate = f.issue_date
      if (maxDate === null || f.issue_date > maxDate) maxDate = f.issue_date
    }

    const avgDaysBetween =
      countAll > 1 && minDate && maxDate ? round2(daysBetween(minDate, maxDate) / (countAll - 1)) : null
    const daysSinceLastOrder = maxDate ? daysBetween(maxDate, today) : null

    // Crédito / contado
    let cash = 0
    let credit = 0
    let payDaysSum = 0
    let payDaysCount = 0
    let minOpenDate: string | null = null
    let open60Count = 0
    let open60Amount = 0
    let balanceDue = 0

    for (const f of facs) {
      const colls = collectionsByInvoice.get(f.id) ?? []
      const isCredit = f.is_credit || colls.some((c) => c.collection_date > f.issue_date)
      if (isCredit) {
        credit++
        for (const c of colls) {
          payDaysSum += daysBetween(f.issue_date, c.collection_date)
          payDaysCount++
        }
      } else {
        cash++
      }

      if (f.balance_due > 0) {
        balanceDue += f.balance_due
        if (minOpenDate === null || f.issue_date < minOpenDate) minOpenDate = f.issue_date
        if (daysBetween(f.issue_date, today) > 60) {
          open60Count++
          open60Amount += f.balance_due
        }
      }
    }

    const avgCreditPaymentDays = payDaysCount > 0 ? payDaysSum / payDaysCount : 0
    const maxOpenDays = minOpenDate ? daysBetween(minOpenDate, today) : 0
    const paymentReferenceDays = Math.max(Math.round(avgCreditPaymentDays), maxOpenDays)
    const paymentRating: 'bueno' | 'regular' | 'riesgoso' =
      paymentReferenceDays <= 60 ? 'bueno' : paymentReferenceDays <= 90 ? 'regular' : 'riesgoso'

    // Visitas
    const vList = visitsByClient.get(clientId) ?? []
    const visitsTotal = vList.length
    const attended = vList.filter((v) => v.outcome === 'atendido').length
    const notClosed = vList.filter((v) => v.outcome === 'no_concretado').length
    const noAnswer = vList.filter((v) => v.outcome === 'no_contesta').length
    let converted = 0
    let lastVisit: string | null = null
    for (const v of vList) {
      if (lastVisit === null || v.visit_date > lastVisit) lastVisit = v.visit_date
      const limit = addDays(v.visit_date, 7)
      if (facs.some((f) => f.issue_date >= v.visit_date && f.issue_date <= limit)) converted++
    }
    const contactRate = visitsTotal > 0 ? round2((attended / visitsTotal) * 100) : 0
    const conversion = visitsTotal > 0 ? round2((converted / visitsTotal) * 100) : 0
    const daysSinceLastVisit = lastVisit ? daysBetween(lastVisit, today) : null

    const needsVisit = daysSinceLastVisit === null || daysSinceLastVisit > alertDays
    const inactive = (daysSinceLastOrder ?? 999) > (avgDaysBetween ?? 60)
    const visitAlert: 'al_dia' | 'por_visitar' | 'critico' = needsVisit
      ? inactive
        ? 'critico'
        : 'por_visitar'
      : 'al_dia'

    // Nivel de precio
    let priceTier: 'low' | 'mid' | 'high' = 'mid'
    const avgPrice = avgUnitPrice.get(clientId)
    if (avgPrice !== undefined) {
      const r = percentRank(avgPrice)
      priceTier = r < 0.33 ? 'low' : r <= 0.66 ? 'mid' : 'high'
    }

    // Rankings (ítems FAC suman, ítems NCT restan)
    const cItems = itemsByClient.get(clientId) ?? []
    const signedAll: { product_id: string; quantity: number; amount: number }[] = []
    const signed90: { product_id: string; quantity: number; amount: number }[] = []
    for (const it of cItems) {
      const inv = invoiceById.get(it.invoice_id)
      if (!inv) continue
      const sign = inv.doc_type === 'NCT' ? -1 : 1
      const entry = {
        product_id: it.product_id,
        quantity: sign * it.quantity,
        amount: sign * it.line_total_with_vat,
      }
      signedAll.push(entry)
      if (inv.issue_date >= date90) signed90.push(entry)
    }
    const rankAll = buildRankings(signedAll, products)
    const rank90 = buildRankings(signed90, products)

    rows.push({
      client_id: clientId,
      company_id: companyId,
      net_sales_all: round2(netAll),
      net_sales_90d: round2(net90),
      order_count_all: countAll,
      order_count_90d: count90,
      avg_ticket_all: countAll > 0 ? round2(netAll / countAll) : 0,
      avg_ticket_90d: count90 > 0 ? round2(net90 / count90) : 0,
      max_ticket_all: round2(maxTicket),
      avg_days_between_orders: avgDaysBetween,
      days_since_last_order: daysSinceLastOrder,
      last_order_date: maxDate,
      cash_orders_count: cash,
      credit_orders_count: credit,
      avg_credit_payment_days: round2(avgCreditPaymentDays),
      payment_reference_days: paymentReferenceDays,
      payment_rating: paymentRating,
      open_60d_plus_count: open60Count,
      open_60d_plus_amount: round2(open60Amount),
      current_balance_due: round2(balanceDue),
      visits_total_all: visitsTotal,
      visits_attended_all: attended,
      visits_not_closed_all: notClosed,
      visits_no_answer_all: noAnswer,
      contact_rate_pct: contactRate,
      visit_to_sale_conversion_pct: conversion,
      last_visit_date: lastVisit,
      days_since_last_visit: daysSinceLastVisit,
      visit_alert_status: visitAlert,
      top_products_all: rankAll.top_products,
      top_products_90d: rank90.top_products,
      top_brands_all: rankAll.top_brands,
      top_brands_90d: rank90.top_brands,
      top_categories_all: rankAll.top_categories,
      top_categories_90d: rank90.top_categories,
      price_tier: priceTier,
      updated_at: new Date().toISOString(),
    })
  }

  for (let i = 0; i < rows.length; i += UPSERT_BATCH) {
    const batch = rows.slice(i, i + UPSERT_BATCH)
    const { error } = await supabase.from('client_kpis').upsert(batch, { onConflict: 'client_id' })
    if (error) throw new Error(`Error guardando client_kpis: ${error.message}`)
  }

  return rows.length
}

/** Actualiza ciudades, marcas y categorías disponibles para los filtros. */
export async function updateCompanyFilterOptions(companyId: string, client?: AdminClient): Promise<void> {
  const supabase = client ?? createAdminClient()

  const clientRows = await loadAll<{ city: string | null }>((from, to) =>
    supabase.from('clients').select('city').eq('company_id', companyId).order('id').range(from, to)
  )
  const productRows = await loadAll<{ brand_clean: string; category_clean: string }>((from, to) =>
    supabase
      .from('products')
      .select('brand_clean, category_clean')
      .eq('company_id', companyId)
      .order('id')
      .range(from, to)
  )

  const uniqSorted = (values: (string | null)[]) =>
    Array.from(new Set(values.filter((v): v is string => !!v && v.trim() !== '').map((v) => v.trim()))).sort(
      (a, b) => a.localeCompare(b, 'es')
    )

  const { error } = await supabase.from('company_filter_options').upsert(
    {
      company_id: companyId,
      cities: uniqSorted(clientRows.map((c) => c.city)),
      brands: uniqSorted(productRows.map((p) => p.brand_clean)),
      categories: uniqSorted(productRows.map((p) => p.category_clean)),
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'company_id' }
  )
  if (error) throw new Error(`Error guardando company_filter_options: ${error.message}`)
}
