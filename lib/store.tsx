"use client"

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react"
import {
  catalogPrice,
  customerDebt,
  hasErrors,
  isValidCashMethod,
  lowStockProducts,
  nextAutoBarcode,
  quantityValueError,
  saleNumberLabel,
  totalDebt as computeTotalDebt,
  validateProductInput,
  validateSaleInput,
  type ProductErrors,
} from "./domain"
import { formatCurrency, formatQuantity, isSameDay, roundMoney, roundQuantity } from "./format"
import { buildSeedState, STATE_VERSION, STORAGE_KEY } from "./seed"
import {
  MOCK_USER,
  type CashMethod,
  type Customer,
  type CustomerPayment,
  type MovementType,
  type Product,
  type ProductInput,
  type Sale,
  type SaleInput,
  type SaleResult,
  type Settings,
  type StocklyState,
  type StockMovement,
} from "./types"

function makeId(prefix: string): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`
  }
  return `${prefix}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
}

function loadState(): StocklyState {
  if (typeof window !== "undefined") {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY)
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<StocklyState> | null
        if (
          parsed &&
          parsed.version === STATE_VERSION &&
          Array.isArray(parsed.products) &&
          Array.isArray(parsed.sales) &&
          Array.isArray(parsed.customers) &&
          Array.isArray(parsed.payments) &&
          Array.isArray(parsed.movements) &&
          parsed.settings &&
          typeof parsed.nextSaleNumber === "number"
        ) {
          return parsed as StocklyState
        }
      }
    } catch {
      // Datos corruptos o almacenamiento bloqueado: se regenera la demo.
    }
  }
  return buildSeedState(new Date())
}

export type ProductResult = { ok: true; product: Product } | { ok: false; errors: ProductErrors }
export type ActionError = { ok: false; error: string }

export interface AdjustmentInput {
  productId: string
  type: "entrada" | "salida" | "fijar"
  value: number
  reason: string
}

export interface PaymentInput {
  customerId: string
  amount: number
  method: CashMethod
  note: string
}

export interface CustomerInput {
  name: string
  phone: string
  creditLimit: number
}

export type CustomerErrors = Partial<Record<"name" | "phone" | "creditLimit", string>>

export type CustomerResult =
  | { ok: true; customer: Customer }
  | { ok: false; errors: CustomerErrors }

export type BarcodeResult =
  | { ok: true; product: Product; unchanged: boolean }
  | ActionError

interface StocklyContextValue {
  state: StocklyState
  products: Product[]
  sales: Sale[]
  customers: Customer[]
  payments: CustomerPayment[]
  movements: StockMovement[]
  settings: Settings
  lowStock: Product[]
  todaySales: Sale[]
  todayTotal: number
  debtTotal: number
  createProduct: (input: ProductInput) => ProductResult
  updateProduct: (id: string, input: ProductInput) => ProductResult
  deleteProduct: (id: string) => void
  adjustStock: (input: AdjustmentInput) => { ok: true; product: Product } | ActionError
  createSale: (input: SaleInput) => SaleResult
  updateSale: (saleId: string, input: SaleInput) => SaleResult
  createCustomer: (input: CustomerInput) => CustomerResult
  updateCustomer: (id: string, input: CustomerInput) => CustomerResult
  updateProductBarcode: (id: string, barcode: string) => BarcodeResult
  registerPayment: (input: PaymentInput) => { ok: true } | ActionError
  updateSettings: (settings: Settings) => void
  resetDemo: () => void
}

const StocklyContext = createContext<StocklyContextValue | null>(null)

export function StocklyProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<StocklyState | null>(null)
  const stateRef = useRef<StocklyState | null>(null)

  useEffect(() => {
    const initial = loadState()
    stateRef.current = initial
    setState(initial)
  }, [])

  useEffect(() => {
    if (!state) return
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
    } catch {
      // El almacenamiento puede estar lleno o bloqueado; la demo sigue en memoria.
    }
  }, [state])

  const commit = useCallback((updater: (current: StocklyState) => StocklyState) => {
    const current = stateRef.current
    if (!current) return
    const next = updater(current)
    stateRef.current = next
    setState(next)
  }, [])

  const createProduct = useCallback((input: ProductInput): ProductResult => {
    const current = stateRef.current
    if (!current) return { ok: false, errors: { name: "El inventario aún se está cargando" } }
    const errors = validateProductInput(input, current.products)
    if (hasErrors(errors)) return { ok: false, errors }

    const now = new Date().toISOString()
    const product: Product = {
      id: makeId("p"),
      name: input.name.trim(),
      description: input.description.trim(),
      barcode: input.barcode.trim() || nextAutoBarcode(current.products),
      category: input.category,
      price: roundMoney(input.price),
      cost: input.cost === null ? null : roundMoney(input.cost),
      unit: input.unit === "kg" ? "kg" : "unit",
      stock: roundQuantity(input.stock),
      minStock: roundQuantity(input.minStock),
      active: true,
      createdAt: now,
      updatedAt: now,
    }

    commit((prev) => {
      const movements: StockMovement[] =
        product.stock > 0
          ? [
              {
                id: makeId("mov"),
                productId: product.id,
                date: now,
                type: "ajuste",
                quantity: product.stock,
                reason: "Stock inicial",
                saleId: null,
              },
              ...prev.movements,
            ]
          : prev.movements
      return { ...prev, products: [...prev.products, product], movements }
    })

    return { ok: true, product }
  }, [commit])

  const updateProduct = useCallback((id: string, input: ProductInput): ProductResult => {
    const current = stateRef.current
    if (!current) return { ok: false, errors: { name: "El inventario aún se está cargando" } }
    const existing = current.products.find((product) => product.id === id)
    if (!existing) return { ok: false, errors: { name: "El producto ya no existe" } }

    const errors = validateProductInput(input, current.products, id)
    if (hasErrors(errors)) return { ok: false, errors }

    const now = new Date().toISOString()
    const updated: Product = {
      ...existing,
      name: input.name.trim(),
      description: input.description.trim(),
      barcode: input.barcode.trim() || nextAutoBarcode(current.products.filter((p) => p.id !== id)),
      category: input.category,
      price: roundMoney(input.price),
      cost: input.cost === null ? null : roundMoney(input.cost),
      unit: input.unit === "kg" ? "kg" : "unit",
      stock: roundQuantity(input.stock),
      minStock: roundQuantity(input.minStock),
      updatedAt: now,
    }

    const delta = roundQuantity(updated.stock - existing.stock)

    commit((prev) => {
      const movements: StockMovement[] =
        delta !== 0
          ? [
              {
                id: makeId("mov"),
                productId: id,
                date: now,
                type: "ajuste",
                quantity: delta,
                reason: "Ajuste por edición de producto",
                saleId: null,
              },
              ...prev.movements,
            ]
          : prev.movements
      return {
        ...prev,
        products: prev.products.map((product) => (product.id === id ? updated : product)),
        movements,
      }
    })

    return { ok: true, product: updated }
  }, [commit])

  const deleteProduct = useCallback((id: string) => {
    commit((prev) => ({
      ...prev,
      products: prev.products.filter((product) => product.id !== id),
      movements: prev.movements.filter((movement) => movement.productId !== id),
    }))
  }, [commit])

  const adjustStock = useCallback((input: AdjustmentInput): { ok: true; product: Product } | ActionError => {
    const current = stateRef.current
    if (!current) return { ok: false, error: "El inventario aún se está cargando" }
    const product = current.products.find((candidate) => candidate.id === input.productId)
    if (!product) return { ok: false, error: "El producto ya no existe" }

    const value = roundQuantity(Number(input.value))
    if (input.type !== "fijar") {
      const qtyError = quantityValueError(value, product.unit)
      if (qtyError) return { ok: false, error: qtyError }
    } else {
      if (!Number.isFinite(value)) return { ok: false, error: "Ingresa un stock válido" }
      if (value < 0) return { ok: false, error: "La cantidad no puede ser negativa" }
      if (product.unit === "unit" && !Number.isInteger(value)) {
        return { ok: false, error: "Los productos por unidad solo aceptan cantidades enteras" }
      }
      if (product.unit === "kg" && Math.abs(value * 1000 - Math.round(value * 1000)) > 1e-6) {
        return { ok: false, error: "Solo se permiten hasta 3 decimales para productos por kg" }
      }
    }

    let delta: number
    if (input.type === "entrada") delta = value
    else if (input.type === "salida") delta = -value
    else delta = roundQuantity(value - product.stock)

    if (input.type === "salida" && value > product.stock) {
      return {
        ok: false,
        error: `No puedes retirar más stock del disponible (${formatQuantity(product.stock, product.unit)})`,
      }
    }

    const newStock = roundQuantity(product.stock + delta)
    if (newStock < 0) {
      return { ok: false, error: "El ajuste dejaría el stock en negativo" }
    }

    const now = new Date().toISOString()
    const movementType: MovementType =
      input.type === "entrada" ? "entrada" : input.type === "salida" ? "salida" : "ajuste"
    const defaultReason =
      input.type === "entrada"
        ? "Entrada de mercancía"
        : input.type === "salida"
          ? "Salida de mercancía"
          : "Ajuste por conteo físico"
    const reason = input.reason.trim() || defaultReason

    commit((prev) => {
      const movements: StockMovement[] =
        delta === 0
          ? prev.movements
          : [
              {
                id: makeId("mov"),
                productId: product.id,
                date: now,
                type: movementType,
                quantity: delta,
                reason,
                saleId: null,
              },
              ...prev.movements,
            ]
      return {
        ...prev,
        products: prev.products.map((candidate) =>
          candidate.id === product.id
            ? { ...candidate, stock: newStock, updatedAt: now }
            : candidate
        ),
        movements,
      }
    })

    return { ok: true, product: { ...product, stock: newStock, updatedAt: now } }
  }, [commit])

  const createSale = useCallback((input: SaleInput): SaleResult => {
    const current = stateRef.current
    if (!current) return { ok: false, error: "El sistema aún se está cargando" }

    const validation = validateSaleInput(current, input)
    if (!validation.ok) return validation
    const value = validation.value

    const number = current.nextSaleNumber
    const now = new Date().toISOString()
    const sale: Sale = {
      id: `sale-${number}`,
      number,
      date: now,
      items: value.items.map(({ product, quantity }) => ({
        productId: product.id,
        name: product.name,
        unit: product.unit,
        quantity,
        unitPrice: catalogPrice(product),
      })),
      paymentMethod: value.paymentMethod,
      customerId: value.customerId,
      amountPaid: value.amountPaid,
      paidMethod: value.paidMethod,
      total: value.total,
      vendor: MOCK_USER.name,
      note: (input.note ?? "").trim(),
    }

    const label = saleNumberLabel(number)

    commit((prev) => {
      const soldByProduct = new Map(value.items.map((item) => [item.product.id, item.quantity]))
      const movements: StockMovement[] = value.items.map(({ product, quantity }) => ({
        id: makeId("mov"),
        productId: product.id,
        date: now,
        type: "venta",
        quantity: -quantity,
        reason: `Venta ${label}`,
        saleId: sale.id,
      }))
      return {
        ...prev,
        products: prev.products.map((product) => {
          const sold = soldByProduct.get(product.id)
          if (sold === undefined) return product
          return {
            ...product,
            stock: roundQuantity(Math.max(0, product.stock - sold)),
            updatedAt: now,
          }
        }),
        sales: [...prev.sales, sale],
        movements: [...movements, ...prev.movements],
        nextSaleNumber: number + 1,
      }
    })

    return { ok: true, sale }
  }, [commit])

  const updateSale = useCallback((saleId: string, input: SaleInput): SaleResult => {
    const current = stateRef.current
    if (!current) return { ok: false, error: "El sistema aún se está cargando" }
    const original = current.sales.find((sale) => sale.id === saleId)
    if (!original) return { ok: false, error: "La venta ya no existe" }

    const validation = validateSaleInput(current, input, original)
    if (!validation.ok) return validation
    const value = validation.value

    const now = new Date().toISOString()
    const updatedSale: Sale = {
      ...original,
      items: value.items.map(({ product, quantity }) => ({
        productId: product.id,
        name: product.name,
        unit: product.unit,
        quantity,
        unitPrice: catalogPrice(product),
      })),
      paymentMethod: value.paymentMethod,
      customerId: value.customerId,
      amountPaid: value.amountPaid,
      paidMethod: value.paidMethod,
      total: value.total,
      note: (input.note ?? original.note).trim(),
    }

    const label = saleNumberLabel(original.number)

    commit((prev) => {
      const oldByProduct = new Map<string, number>()
      for (const item of original.items) {
        oldByProduct.set(item.productId, roundQuantity((oldByProduct.get(item.productId) ?? 0) + item.quantity))
      }
      const newByProduct = new Map<string, number>()
      for (const item of updatedSale.items) {
        newByProduct.set(item.productId, roundQuantity((newByProduct.get(item.productId) ?? 0) + item.quantity))
      }

      const productIds = new Set([...oldByProduct.keys(), ...newByProduct.keys()])
      const deltas = new Map<string, number>()
      for (const productId of productIds) {
        const delta = roundQuantity((oldByProduct.get(productId) ?? 0) - (newByProduct.get(productId) ?? 0))
        if (delta !== 0) deltas.set(productId, delta)
      }

      const movements: StockMovement[] = [...deltas.entries()].map(([productId, delta]) => ({
        id: makeId("mov"),
        productId,
        date: now,
        type: "edicion",
        quantity: delta,
        reason: `Edición de venta ${label}`,
        saleId: original.id,
      }))

      return {
        ...prev,
        products: prev.products.map((product) => {
          const delta = deltas.get(product.id)
          if (delta === undefined) return product
          return {
            ...product,
            stock: roundQuantity(Math.max(0, product.stock + delta)),
            updatedAt: now,
          }
        }),
        sales: prev.sales.map((sale) => (sale.id === saleId ? updatedSale : sale)),
        movements: [...movements, ...prev.movements],
      }
    })

    return { ok: true, sale: updatedSale }
  }, [commit])

  const validateCustomer = useCallback(
    (input: CustomerInput, options: { currentDebt?: number } = {}): CustomerErrors => {
      const errors: CustomerErrors = {}
      const name = input.name.trim()
      if (!name) errors.name = "El nombre del cliente es obligatorio"
      else if (name.length < 3) errors.name = "El nombre debe tener al menos 3 caracteres"
      else if (name.length > 80) errors.name = "El nombre no puede superar los 80 caracteres"

      const phone = input.phone.trim()
      if (phone) {
        const allowedChars = /^[0-9+() -]+$/.test(phone)
        const digits = phone.replace(/\D/g, "").length
        if (!allowedChars || phone.length < 7 || phone.length > 30 || digits < 7) {
          errors.phone = "Ingresa un teléfono válido de 7 a 30 caracteres (acepta +, espacios, paréntesis y guiones)"
        }
      }

      if (!Number.isFinite(input.creditLimit)) errors.creditLimit = "Ingresa un cupo válido"
      else if (input.creditLimit < 0) errors.creditLimit = "El cupo de crédito no puede ser negativo"
      else if (input.creditLimit > 100_000_000) errors.creditLimit = "El cupo es demasiado alto"
      else if (
        options.currentDebt !== undefined &&
        options.currentDebt > 0 &&
        roundMoney(input.creditLimit) < options.currentDebt
      ) {
        errors.creditLimit = `El cupo no puede ser menor que la deuda actual (${formatCurrency(options.currentDebt)})`
      }

      return errors
    },
    []
  )

  const createCustomer = useCallback((input: CustomerInput): CustomerResult => {
    const current = stateRef.current
    if (!current) return { ok: false, errors: { name: "El sistema aún se está cargando" } }

    const errors = validateCustomer(input)
    if (hasErrors(errors)) return { ok: false, errors }

    const customer: Customer = {
      id: makeId("c"),
      name: input.name.trim(),
      phone: input.phone.trim(),
      creditLimit: roundMoney(input.creditLimit),
      createdAt: new Date().toISOString(),
    }
    commit((prev) => ({ ...prev, customers: [...prev.customers, customer] }))
    return { ok: true, customer }
  }, [commit, validateCustomer])

  const updateCustomer = useCallback((id: string, input: CustomerInput): CustomerResult => {
    const current = stateRef.current
    if (!current) return { ok: false, errors: { name: "El sistema aún se está cargando" } }
    const existing = current.customers.find((candidate) => candidate.id === id)
    if (!existing) return { ok: false, errors: { name: "El cliente ya no existe" } }

    const currentDebt = customerDebt(current, id)
    const errors = validateCustomer(input, { currentDebt })
    if (hasErrors(errors)) return { ok: false, errors }

    const updated: Customer = {
      ...existing,
      name: input.name.trim(),
      phone: input.phone.trim(),
      creditLimit: roundMoney(input.creditLimit),
    }
    commit((prev) => ({
      ...prev,
      customers: prev.customers.map((customer) => (customer.id === id ? updated : customer)),
    }))
    return { ok: true, customer: updated }
  }, [commit, validateCustomer])

  const updateProductBarcode = useCallback((id: string, barcode: string): BarcodeResult => {
    const current = stateRef.current
    if (!current) return { ok: false, error: "El inventario aún se está cargando" }
    const existing = current.products.find((product) => product.id === id)
    if (!existing) return { ok: false, error: "El producto ya no existe" }

    const trimmed = barcode.trim()
    if (!trimmed) return { ok: true, product: existing, unchanged: true }

    if (trimmed.length < 3) {
      return { ok: false, error: "El código de barras debe tener al menos 3 caracteres" }
    }
    if (trimmed.length > 32) {
      return { ok: false, error: "El código de barras no puede superar los 32 caracteres" }
    }
    if (
      current.products.some(
        (product) =>
          product.id !== id && product.barcode.trim().toLowerCase() === trimmed.toLowerCase()
      )
    ) {
      return { ok: false, error: "Ya existe un producto con ese código de barras" }
    }

    const updated: Product = { ...existing, barcode: trimmed, updatedAt: new Date().toISOString() }
    commit((prev) => ({
      ...prev,
      products: prev.products.map((product) => (product.id === id ? updated : product)),
    }))
    return { ok: true, product: updated, unchanged: false }
  }, [commit])

  const registerPayment = useCallback((input: PaymentInput): { ok: true } | ActionError => {
    const current = stateRef.current
    if (!current) return { ok: false, error: "El sistema aún se está cargando" }
    const customer = current.customers.find((candidate) => candidate.id === input.customerId)
    if (!customer) return { ok: false, error: "Selecciona un cliente válido" }
    if (!isValidCashMethod(input.method)) {
      return { ok: false, error: "Selecciona el método del abono (Efectivo o Transferencia)" }
    }
    if (!Number.isFinite(input.amount) || input.amount <= 0) {
      return { ok: false, error: "El monto del abono debe ser mayor a 0" }
    }

    const debt = customerDebt(current, customer.id)
    if (debt <= 0) return { ok: false, error: "Este cliente no tiene deuda pendiente" }
    if (roundMoney(input.amount) > debt) {
      return {
        ok: false,
        error: `El abono no puede superar la deuda actual (${formatCurrency(debt)})`,
      }
    }

    const payment: CustomerPayment = {
      id: makeId("pay"),
      customerId: customer.id,
      date: new Date().toISOString(),
      amount: roundMoney(input.amount),
      method: input.method,
      note: input.note.trim() || "Abono a fiado",
    }
    commit((prev) => ({ ...prev, payments: [...prev.payments, payment] }))
    return { ok: true }
  }, [commit])

  const updateSettings = useCallback((settings: Settings) => {
    commit((prev) => ({
      ...prev,
      settings: {
        businessName: settings.businessName.trim() || prev.settings.businessName,
        defaultMinStock: Math.max(0, Math.round(settings.defaultMinStock)),
      },
    }))
  }, [commit])

  const resetDemo = useCallback(() => {
    const fresh = buildSeedState(new Date())
    stateRef.current = fresh
    setState(fresh)
  }, [])

  const value = useMemo<StocklyContextValue | null>(() => {
    if (!state) return null
    const today = new Date()
    const todaySales = state.sales.filter((sale) => isSameDay(sale.date, today))
    return {
      state,
      products: state.products,
      sales: state.sales,
      customers: state.customers,
      payments: state.payments,
      movements: state.movements,
      settings: state.settings,
      lowStock: lowStockProducts(state.products),
      todaySales,
      todayTotal: roundMoney(todaySales.reduce((sum, sale) => sum + sale.total, 0)),
      debtTotal: computeTotalDebt(state),
      createProduct,
      updateProduct,
      deleteProduct,
      adjustStock,
      createSale,
      updateSale,
      createCustomer,
      updateCustomer,
      updateProductBarcode,
      registerPayment,
      updateSettings,
      resetDemo,
    }
  }, [
    state,
    createProduct,
    updateProduct,
    deleteProduct,
    adjustStock,
    createSale,
    updateSale,
    createCustomer,
    updateCustomer,
    updateProductBarcode,
    registerPayment,
    updateSettings,
    resetDemo,
  ])

  if (!value) {
    return (
      <div className="flex min-h-svh items-center justify-center bg-background text-sm text-muted-foreground">
        Cargando Stockly…
      </div>
    )
  }

  return <StocklyContext.Provider value={value}>{children}</StocklyContext.Provider>
}

export function useStockly(): StocklyContextValue {
  const context = useContext(StocklyContext)
  if (!context) {
    throw new Error("useStockly debe usarse dentro de StocklyProvider")
  }
  return context
}
