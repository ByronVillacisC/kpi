// src/lib/contifico/client.ts
import 'server-only'
import { toContificoDate } from './mapper'

const BASE_URL = 'https://api.contifico.com'
const DELAY_MS = 650   // < 92 req/min
const TIMEOUT_MS = 55_000

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

export class ContificoClient {
  private apiKey: string

  constructor(apiKey: string) {
    this.apiKey = apiKey.trim()
  }

  private headers(): HeadersInit {
    return {
      Authorization: this.apiKey,
      'Content-Type': 'application/json',
    }
  }

  /** Verifica que la API Key sea válida probando endpoints estándar de Contífico. */
  async ping(): Promise<boolean> {
    const endpoints = [
      `${BASE_URL}/sistema/api/v1/producto/?result_size=1&result_page=1`,
      `${BASE_URL}/sistema/api/v1/persona/?result_size=1&result_page=1`,
    ]

    for (const url of endpoints) {
      const ctrl = new AbortController()
      const timer = setTimeout(() => ctrl.abort(), 15_000)
      try {
        const res = await fetch(url, { headers: this.headers(), signal: ctrl.signal })
        clearTimeout(timer)
        if (res.ok) return true
      } catch {
        clearTimeout(timer)
      }
    }

    return false
  }

  /** Realiza una petición GET con delay previo y timeout. */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private async fetchPage(url: string): Promise<any> {
    await sleep(DELAY_MS)
    const ctrl = new AbortController()
    const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS)
    try {
      const res = await fetch(url, { headers: this.headers(), signal: ctrl.signal })
      clearTimeout(timer)
      if (!res.ok) {
        const body = await res.text().catch(() => '')
        console.error('[CONTIFICO HTTP ERROR]', res.status, url, body.slice(0, 150))
        throw new Error(`Contífico HTTP ${res.status} en ${url}`)
      }
      return res.json()
    } catch (err) {
      clearTimeout(timer)
      throw err
    }
  }

  /**
   * Pagina automáticamente un endpoint de Contífico.
   * Soporta respuesta como array directo o como { results, next }.
   */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  async fetchPaginated(path: string): Promise<any[]> {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const all: any[] = []
    let url: string | null = `${BASE_URL}${path}`

    while (url) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const data: any = await this.fetchPage(url)
      if (Array.isArray(data)) {
        all.push(...data)
        url = null
      } else {
        all.push(...(data.results ?? []))
        url = data.next ?? null
      }
    }

    return all
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  async getVendors(): Promise<any[]> {
    try {
      const rows = await this.fetchPaginated('/sistema/api/v1/persona/?es_vendedor=true')
      console.log('[CONTIFICO VENDORS COUNT]', rows.length, rows[0] ? JSON.stringify(rows[0]) : '')
      return rows
    } catch (err) {
      if (err instanceof Error && err.message.includes('HTTP 404')) {
        return []
      }
      throw err
    }
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  async getClients(): Promise<any[]> {
    try {
      const rows = await this.fetchPaginated('/sistema/api/v1/persona/?es_cliente=true')
      console.log('[CONTIFICO CLIENTS COUNT]', rows.length, rows[0] ? JSON.stringify(rows[0]) : '')
      return rows
    } catch (err) {
      if (err instanceof Error && err.message.includes('HTTP 404')) {
        return []
      }
      throw err
    }
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  async getProducts(): Promise<any[]> {
    try {
      const rows = await this.fetchPaginated('/sistema/api/v1/producto/')
      console.log('[CONTIFICO PRODUCTS COUNT]', rows.length)
      return rows
    } catch (err) {
      if (err instanceof Error && err.message.includes('HTTP 404')) {
        return []
      }
      throw err
    }
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  async getDocuments(startDate: string, endDate: string): Promise<any[]> {
    const s = toContificoDate(startDate)
    const e = toContificoDate(endDate)
    try {
      const rows = await this.fetchPaginated(
        `/sistema/api/v1/registro/documento/?fecha_inicial=${s}&fecha_final=${e}`
      )
      console.log('[CONTIFICO DOCS COUNT]', rows.length, rows[0] ? JSON.stringify(rows[0]) : '')
      return rows
    } catch (err) {
      if (err instanceof Error && err.message.includes('HTTP 404')) {
        return []
      }
      throw err
    }
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  async getCollections(startDate: string): Promise<any[]> {
    const s = toContificoDate(startDate)
    try {
      return await this.fetchPaginated(`/sistema/api/v1/registro/cobro/?fecha_inicial=${s}`)
    } catch (err) {
      if (err instanceof Error && err.message.includes('HTTP 404')) {
        return []
      }
      throw err
    }
  }
}