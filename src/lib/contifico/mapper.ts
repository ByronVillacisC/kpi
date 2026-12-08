// src/lib/contifico/mapper.ts
import 'server-only'
import { normalizeBrand, normalizeCategory } from './normalizer'

// ── Helpers ─────────────────────────────────────────────────────

/** Convierte fecha DD/MM/YYYY → YYYY-MM-DD. Devuelve null si es inválida. */
export function parseContificoDate(ddmmyyyy: string | null | undefined): string | null {
  if (!ddmmyyyy) return null
  const parts = ddmmyyyy.split('/')
  if (parts.length !== 3) return null
  const [day, month, year] = parts
  if (!day || !month || !year) return null
  return `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`
}

/** Convierte fecha YYYY-MM-DD → DD/MM/YYYY para la API de Contífico. */
export function toContificoDate(yyyymmdd: string): string {
  const [y, m, d] = yyyymmdd.split('-')
  return `${d}/${m}/${y}`
}

// ── Tipos mapeados ───────────────────────────────────────────────

export interface MappedVendor {
  contifico_id: string
  name: string
  identification: string | null
}

export interface MappedClient {
  contifico_id: string
  ruc: string | null
  business_name: string
  city: string | null
  address: string | null
  phone: string | null
  email: string | null
  assigned_vendor_id: string | null
  credit_limit: number
}

export interface MappedProduct {
  contifico_id: string
  sku: string | null
  name: string
  brand_clean: string
  category_clean: string
  unit_price: number
}

export interface MappedInvoiceItem {
  product_contifico_id: string
  quantity: number
  line_total_with_vat: number
}

export interface MappedInvoice {
  contifico_id: string
  doc_type: 'FAC' | 'NCT'
  doc_number: string | null
  issue_date: string        // YYYY-MM-DD
  due_date: string | null   // YYYY-MM-DD
  client_contifico_id: string
  doc_vendor_id: string | null
  total_with_vat: number
  balance_due: number
  is_credit: boolean
  voided: boolean           // estado === 'A'
  items: MappedInvoiceItem[]
}

export interface MappedCollection {
  contifico_id: string
  invoice_contifico_id: string
  collection_date: string   // YYYY-MM-DD
  amount: number
}

// ── Mapeadores ───────────────────────────────────────────────────

/** Valida estrictamente si una persona de Contífico es Vendedor */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function isContificoVendor(raw: any): boolean {
  return raw?.es_vendedor === true || raw?.es_vendedor === 'true' || raw?.es_vendedor === 1
}

/** Valida estrictamente si una persona de Contífico es Cliente */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function isContificoClient(raw: any): boolean {
  return raw?.es_cliente === true || raw?.es_cliente === 'true' || raw?.es_cliente === 1
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function mapVendor(raw: any): MappedVendor {
  return {
    contifico_id: String(raw.id),
    name: (raw.razon_social || raw.nombre_comercial || '').trim() || 'SIN NOMBRE',
    identification: raw.cedula || raw.ruc || null,
  }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function mapClient(raw: any): MappedClient {
  const cityRaw =
    typeof raw.ciudad === 'object' && raw.ciudad !== null
      ? raw.ciudad.nombre
      : raw.ciudad || raw.ciudad_nombre || null

  const vendorRaw =
    typeof raw.vendedor_asignado === 'object' && raw.vendedor_asignado !== null
      ? raw.vendedor_asignado.id
      : typeof raw.vendedor === 'object' && raw.vendedor !== null
        ? raw.vendedor.id
        : raw.vendedor_asignado || raw.vendedor_id || null

  const phoneRaw =
    raw.telefonos ||
    raw.telefono ||
    raw.celular ||
    (Array.isArray(raw.sucursales) && raw.sucursales[0]?.telefonos) ||
    null

  const addressRaw =
    raw.direccion ||
    (Array.isArray(raw.sucursales) && raw.sucursales[0]?.direccion) ||
    null

  return {
    contifico_id: String(raw.id),
    ruc: raw.ruc || raw.cedula || null,
    business_name: (raw.razon_social || raw.nombre_comercial || '').trim() || 'SIN NOMBRE',
    city: cityRaw ? String(cityRaw).trim() : null,
    address: addressRaw ? String(addressRaw).trim() : null,
    phone: phoneRaw ? String(phoneRaw).trim() : null,
    email: raw.email ? String(raw.email).trim() : null,
    assigned_vendor_id: vendorRaw ? String(vendorRaw) : null,
    credit_limit: parseFloat(raw.cupo_credito) || 0,
  }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function mapProduct(raw: any): MappedProduct {
  const brandRaw = raw.marca?.nombre ?? raw.marca_nombre ?? raw.marca ?? null
  const catRaw = raw.categoria?.nombre ?? raw.categoria_nombre ?? raw.categoria ?? null
  return {
    contifico_id: String(raw.id),
    sku: raw.codigo || null,
    name: (raw.nombre || '').trim() || 'SIN NOMBRE',
    brand_clean: normalizeBrand(brandRaw),
    category_clean: normalizeCategory(catRaw),
    unit_price: parseFloat(raw.pvp1) || 0,
  }
}

/**
 * Mapea un documento Contífico (FAC o NCT).
 * Devuelve null si el tipo no es FAC ni NCT, o si no hay fecha de emisión válida.
 * voided=true cuando estado === 'A' (anulado).
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function mapDocument(raw: any): MappedInvoice | null {
  const docType = raw.tipo_documento || raw.tipo
  if (docType !== 'FAC' && docType !== 'NCT') return null

  const issueDate = parseContificoDate(raw.fecha_emision)
  if (!issueDate) return null

  const dueDate = parseContificoDate(raw.fecha_vencimiento)
  const balanceDue = parseFloat(raw.saldo) || 0

  // Regla crédito: saldo > 0 O due_date > issue_date
  const isCredit = balanceDue > 0 || (dueDate != null && dueDate > issueDate)

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const items: MappedInvoiceItem[] = (raw.detalles ?? [])
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    .map((d: any): MappedInvoiceItem | null => {
      const productId = d.producto_id || d.producto?.id || null
      if (!productId) return null
      return {
        product_contifico_id: String(productId),
        quantity: parseFloat(d.cantidad) || 0,
        line_total_with_vat:
          parseFloat(d.total) !== 0
            ? parseFloat(d.total)
            : (parseFloat(d.cantidad) || 0) * (parseFloat(d.precio) || 0) +
              (parseFloat(d.iva) || 0),
      }
    })
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    .filter((item: any): item is MappedInvoiceItem => item !== null)

  return {
    contifico_id: String(raw.id),
    doc_type: docType as 'FAC' | 'NCT',
    doc_number: raw.documento || null,
    issue_date: issueDate,
    due_date: dueDate,
    client_contifico_id: String(raw.cliente?.id ?? raw.persona_id ?? ''),
    doc_vendor_id: raw.vendedor?.id
      ? String(raw.vendedor.id)
      : raw.vendedor_id
        ? String(raw.vendedor_id)
        : null,
    total_with_vat: parseFloat(raw.total) || 0,
    balance_due: balanceDue,
    is_credit: isCredit,
    voided: raw.estado === 'A',
    items,
  }
}

/** Mapea un cobro de Contífico. Devuelve null si la fecha es inválida. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function mapCollection(raw: any): MappedCollection | null {
  const collDate = parseContificoDate(raw.fecha)
  if (!collDate) return null
  return {
    contifico_id: String(raw.id),
    invoice_contifico_id: String(raw.documento_id),
    collection_date: collDate,
    amount: parseFloat(raw.monto) || 0,
  }
}