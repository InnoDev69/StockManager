import type { SaleUnit } from "./types"

/* ── Números y moneda ─────────────────────────────────────────── */

export function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100
}

/** Redondeo a 3 decimales: la precisión máxima de los productos por kg. */
export function roundQuantity(value: number): number {
  return Math.round((value + Number.EPSILON) * 1000) / 1000
}

/** Formato de moneda local: $581.593,05 */
export function formatCurrency(value: number): string {
  const safe = Number.isFinite(value) ? value : 0
  const negative = safe < 0
  const fixed = Math.abs(roundMoney(safe)).toFixed(2)
  const [integerPart, decimalPart] = fixed.split(".")
  const grouped = integerPart.replace(/\B(?=(\d{3})+(?!\d))/g, ".")
  return `${negative ? "-" : ""}$${grouped},${decimalPart}`
}

/** Número con separador de miles y decimales opcionales con coma. */
export function formatNumber(value: number, decimals = 0): string {
  const safe = Number.isFinite(value) ? value : 0
  const fixed = safe.toFixed(decimals)
  const [integerPart, decimalPart] = fixed.split(".")
  const grouped = integerPart.replace(/\B(?=(\d{3})+(?!\d))/g, ".")
  return decimalPart ? `${grouped},${decimalPart}` : grouped
}

/**
 * Interpreta montos escritos en pesos: "4500", "4500,50", "4.500,50" o "4.500".
 * Devuelve null si el texto está vacío o no es un número válido.
 */
export function parseMoneyInput(raw: string): number | null {
  let text = raw.replace(/\s|\$/g, "")
  if (!text) return null
  if (text.startsWith("-")) return null

  const lastComma = text.lastIndexOf(",")
  const lastDot = text.lastIndexOf(".")
  if (lastComma !== -1 && lastDot !== -1) {
    // El separador que aparece de último es el decimal.
    if (lastComma > lastDot) {
      text = text.replace(/\./g, "").replace(",", ".")
    } else {
      text = text.replace(/,/g, "")
    }
  } else if (lastComma !== -1) {
    if (text.indexOf(",") !== lastComma) return null
    text = text.replace(",", ".")
  } else if (lastDot !== -1) {
    // "4.500" o "1.250.000" son separadores de miles; "4500.5" es decimal.
    if (/^\d{1,3}(\.\d{3})+$/.test(text)) {
      text = text.replace(/\./g, "")
    } else if (text.indexOf(".") !== lastDot) {
      return null
    }
  }

  if (!/^\d+(\.\d+)?$/.test(text)) return null
  const value = Number(text)
  return Number.isFinite(value) ? value : null
}

/** Número decimal estricto: acepta punto o coma como separador decimal. */
export function parseDecimalInput(raw: string): number | null {
  const text = raw.trim().replace(",", ".")
  if (!/^-?\d+(\.\d+)?$/.test(text)) return null
  const value = Number(text)
  return Number.isFinite(value) ? value : null
}

/* ── Cantidades y unidades ────────────────────────────────────── */

/** 3 → "3 u" · 0.5 (kg) → "0,500 kg" · 4.5 (kg) → "4,500 kg" */
export function formatQuantity(quantity: number, unit: SaleUnit): string {
  if (unit === "kg") {
    const safe = Math.max(0, Number.isFinite(quantity) ? quantity : 0)
    return `${safe.toFixed(3).replace(".", ",")} kg`
  }
  return `${Math.round(Number.isFinite(quantity) ? quantity : 0)} u`
}

/** Texto editable para inputs de cantidad (sin unidad). */
export function quantityToInput(quantity: number, unit: SaleUnit): string {
  if (unit === "kg") {
    return roundQuantity(Math.max(0, quantity)).toFixed(3).replace(".", ",")
  }
  return String(Math.round(Math.max(0, quantity)))
}

export function unitLabel(unit: SaleUnit): string {
  return unit === "kg" ? "Kilogramo" : "Unidad"
}

export function unitShortLabel(unit: SaleUnit): string {
  return unit === "kg" ? "kg" : "u"
}

export type QuantityParseResult =
  | { ok: true; value: number }
  | { ok: false; error: string }

const NUMERIC_PATTERN = /^\d+(?:[.,]\d+)?$/

/**
 * Reglas de cantidad:
 *  - `unit`: solo enteros.
 *  - `kg`: hasta 3 decimales, acepta "." o ",".
 *  - Rechaza <= 0 y negativos con mensajes en español.
 */
export function parseQuantity(raw: string, unit: SaleUnit): QuantityParseResult {
  return parseQuantityValue(raw, unit, { allowZero: false })
}

/** Igual que parseQuantity, pero permite 0 cuando se fija un stock objetivo. */
export function parseQuantityValue(
  raw: string,
  unit: SaleUnit,
  options: { allowZero?: boolean } = {}
): QuantityParseResult {
  const trimmed = raw.trim()
  if (trimmed === "") {
    return { ok: false, error: "Ingresa una cantidad" }
  }
  if (trimmed.startsWith("-")) {
    return { ok: false, error: "La cantidad no puede ser negativa" }
  }
  if (!NUMERIC_PATTERN.test(trimmed)) {
    return { ok: false, error: "Ingresa un número válido (ej. 3 o 1,500)" }
  }

  const normalized = trimmed.replace(",", ".")
  const decimals = normalized.split(".")[1]?.length ?? 0
  const value = Number(normalized)

  if (!Number.isFinite(value)) {
    return { ok: false, error: "Ingresa un número válido (ej. 3 o 1,500)" }
  }
  if (value === 0 && options.allowZero) {
    if (unit === "unit") {
      return { ok: true, value: 0 }
    }
    if (decimals > 3) {
      return { ok: false, error: "Solo se permiten hasta 3 decimales para productos por kg" }
    }
    return { ok: true, value: 0 }
  }
  if (value <= 0) {
    return { ok: false, error: "La cantidad debe ser mayor a 0" }
  }
  if (unit === "unit") {
    if (decimals > 0) {
      return { ok: false, error: "Los productos por unidad solo aceptan cantidades enteras" }
    }
    return { ok: true, value }
  }
  if (decimals > 3) {
    return { ok: false, error: "Solo se permiten hasta 3 decimales para productos por kg" }
  }
  return { ok: true, value: roundQuantity(value) }
}

/** Valida cantidad contra stock disponible. Devuelve mensaje o null. */
export function stockError(quantity: number, available: number, unit: SaleUnit): string | null {
  if (roundQuantity(quantity) > roundQuantity(available)) {
    return `Stock insuficiente. Disponible: ${formatQuantity(available, unit)}`
  }
  return null
}

export function pluralize(count: number, singular: string, plural: string): string {
  return `${formatNumber(count)} ${count === 1 ? singular : plural}`
}

/* ── Fechas (siempre DD/MM/YYYY o DD/MM/YYYY HH:mm) ──────────── */

const pad = (value: number) => String(value).padStart(2, "0")

export function toDate(value: string | number | Date): Date {
  return value instanceof Date ? value : new Date(value)
}

/** DD/MM/YYYY */
export function formatDate(value: string | number | Date): string {
  const date = toDate(value)
  if (Number.isNaN(date.getTime())) return "—"
  return `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()}`
}

/** DD/MM/YYYY HH:mm */
export function formatDateTime(value: string | number | Date): string {
  const date = toDate(value)
  if (Number.isNaN(date.getTime())) return "—"
  return `${formatDate(date)} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

/** Valor YYYY-MM-DD para <input type="date"> (hora local). */
export function toDateInputValue(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

/** Clave de día local YYYY-MM-DD para agrupar y filtrar. */
export function dayKey(value: string | number | Date): string {
  return toDateInputValue(toDate(value))
}

export function isSameDay(a: string | number | Date, b: string | number | Date): boolean {
  return dayKey(a) === dayKey(b)
}

/** Compara el día local de una fecha ISO contra un rango YYYY-MM-DD inclusivo. */
export function isWithinRange(value: string | number | Date, fromYmd?: string, toYmd?: string): boolean {
  const key = dayKey(value)
  if (fromYmd && key < fromYmd) return false
  if (toYmd && key > toYmd) return false
  return true
}

export function timeAgoLabel(value: string | number | Date, now: Date = new Date()): string {
  const diff = Math.max(0, now.getTime() - toDate(value).getTime())
  const minutes = Math.floor(diff / 60000)
  if (minutes < 1) return "Hace un momento"
  if (minutes < 60) return `Hace ${minutes} min`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `Hace ${hours} h`
  const days = Math.floor(hours / 24)
  return days === 1 ? "Ayer" : `Hace ${days} días`
}
