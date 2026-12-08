import 'server-only'

/** Normaliza el nombre de marca: mayúsculas + trim. */
export function normalizeBrand(raw: string | null | undefined): string {
  if (!raw || raw.trim() === '') return 'SIN MARCA'
  return raw.trim().toUpperCase()
}

/** Normaliza el nombre de categoría: mayúsculas + trim. */
export function normalizeCategory(raw: string | null | undefined): string {
  if (!raw || raw.trim() === '') return 'SIN CATEGORÍA'
  return raw.trim().toUpperCase()
}
