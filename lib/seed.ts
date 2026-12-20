import {
  MOCK_USER,
  type Customer,
  type CustomerPayment,
  type PaymentMethod,
  type Product,
  type Sale,
  type SaleItem,
  type SaleUnit,
  type StockMovement,
  type StocklyState,
} from "./types"
import { roundMoney, roundQuantity } from "./format"

export const STATE_VERSION = 1
export const STORAGE_KEY = "stockly-demo-state"

interface SeedProduct {
  id: string
  name: string
  description: string
  barcode: string
  category: string
  price: number
  cost: number
  unit: SaleUnit
  stock: number
  minStock: number
}

const SEED_PRODUCTS: SeedProduct[] = [
  { id: "p-001", name: "Leche entera 1 L", description: "Leche entera pasteurizada, bolsa de 1 litro.", barcode: "7701234000011", category: "Lácteos", price: 4800, cost: 3900, unit: "unit", stock: 24, minStock: 6 },
  { id: "p-002", name: "Pan tajado artesanal", description: "Pan tajado de masa madre, 500 g.", barcode: "7701234000028", category: "Panadería", price: 9500, cost: 6800, unit: "unit", stock: 4, minStock: 5 },
  { id: "p-003", name: "Café molido 500 g", description: "Café de origen colombiano, tueste medio.", barcode: "7701234000035", category: "Despensa", price: 18900, cost: 14200, unit: "unit", stock: 12, minStock: 4 },
  { id: "p-004", name: "Arroz blanco", description: "Arroz blanco grano largo, venta a granel.", barcode: "7701234000042", category: "Despensa", price: 6200, cost: 4800, unit: "kg", stock: 18.5, minStock: 8 },
  { id: "p-005", name: "Frijol cargamanto", description: "Frijol cargamanto rojo a granel.", barcode: "7701234000059", category: "Despensa", price: 11900, cost: 9200, unit: "kg", stock: 6.25, minStock: 5 },
  { id: "p-006", name: "Queso campesino", description: "Queso campesino fresco, corte al gusto.", barcode: "7701234000066", category: "Lácteos", price: 22500, cost: 17500, unit: "kg", stock: 3.75, minStock: 4 },
  { id: "p-007", name: "Tomate chonto", description: "Tomate chonto fresco de cosecha local.", barcode: "7701234000073", category: "Frutas y verduras", price: 4300, cost: 2900, unit: "kg", stock: 12.8, minStock: 6 },
  { id: "p-008", name: "Pechuga de pollo", description: "Pechuga de pollo fresca sin hueso.", barcode: "7701234000080", category: "Carnes", price: 16800, cost: 13200, unit: "kg", stock: 7.5, minStock: 5 },
  { id: "p-009", name: "Gaseosa 1.5 L", description: "Bebida gaseosa sabor cola, botella 1.5 L.", barcode: "7701234000097", category: "Bebidas", price: 6500, cost: 4900, unit: "unit", stock: 0, minStock: 6 },
  { id: "p-010", name: "Jabón Rey", description: "Jabón en barra para ropa, 300 g.", barcode: "7701234000103", category: "Aseo", price: 3200, cost: 2300, unit: "unit", stock: 30, minStock: 10 },
  { id: "p-011", name: "Huevos AA x 12", description: "Panal de huevos AA, doce unidades.", barcode: "7701234000110", category: "Despensa", price: 12500, cost: 10100, unit: "unit", stock: 15, minStock: 5 },
  { id: "p-012", name: "Cerveza Pilsen lata", description: "Cerveza rubia lata 330 ml.", barcode: "7701234000127", category: "Bebidas", price: 3500, cost: 2600, unit: "unit", stock: 3, minStock: 12 },
  { id: "p-013", name: "Arepas de maíz x 5", description: "Paquete de cinco arepas de maíz amarillo.", barcode: "7701234000134", category: "Panadería", price: 7000, cost: 5200, unit: "unit", stock: 10, minStock: 4 },
  { id: "p-014", name: "Aceite de girasol 1 L", description: "Aceite vegetal de girasol, botella 1 L.", barcode: "7701234000141", category: "Despensa", price: 12800, cost: 10400, unit: "unit", stock: 9, minStock: 3 },
  { id: "p-015", name: "Azúcar morena", description: "Azúcar morena a granel.", barcode: "7701234000158", category: "Despensa", price: 4100, cost: 3100, unit: "kg", stock: 22, minStock: 8 },
  { id: "p-016", name: "Lenteja", description: "Lenteja seca a granel.", barcode: "7701234000165", category: "Despensa", price: 8400, cost: 6500, unit: "kg", stock: 5.4, minStock: 4 },
  { id: "p-017", name: "Manzana roja", description: "Manzana roja importada a granel.", barcode: "7701234000172", category: "Frutas y verduras", price: 5500, cost: 3800, unit: "kg", stock: 14.2, minStock: 5 },
  { id: "p-018", name: "Papas fritas 120 g", description: "Papas fritas naturales, bolsa de 120 g.", barcode: "7701234000189", category: "Snacks", price: 4200, cost: 3000, unit: "unit", stock: 2, minStock: 8 },
  { id: "p-019", name: "Detergente en polvo 900 g", description: "Detergente multiusos en polvo, 900 g.", barcode: "7701234000196", category: "Aseo", price: 13900, cost: 11000, unit: "unit", stock: 7, minStock: 3 },
  { id: "p-020", name: "Agua cristal 600 ml", description: "Agua potable sin gas, botella 600 ml.", barcode: "7701234000202", category: "Bebidas", price: 2500, cost: 1500, unit: "unit", stock: 48, minStock: 12 },
]

const SEED_CUSTOMERS: Customer[] = [
  { id: "c-001", name: "María Fernanda López", phone: "310 555 0142", creditLimit: 120000, createdAt: "2026-10-04T09:15:00" },
  { id: "c-002", name: "Carlos Andrés Ramírez", phone: "315 555 0198", creditLimit: 180000, createdAt: "2026-10-19T14:40:00" },
  { id: "c-003", name: "Rosa Martínez", phone: "300 555 0121", creditLimit: 60000, createdAt: "2026-11-02T10:05:00" },
  { id: "c-004", name: "Julián David Torres", phone: "320 555 0175", creditLimit: 100000, createdAt: "2026-11-21T17:25:00" },
]

interface SeedSaleLine {
  productId: string
  quantity: number
}

interface SeedSale {
  number: number
  /** Días atrás (0 = hoy). */
  daysAgo: number
  hour: number
  minute: number
  method: PaymentMethod
  customerId?: string
  amountPaid?: number
  paidMethod?: "Efectivo" | "Transferencia"
  lines: SeedSaleLine[]
}

const SEED_SALES: SeedSale[] = [
  // Hoy
  { number: 124, daysAgo: 0, hour: 8, minute: 15, method: "Efectivo", lines: [{ productId: "p-002", quantity: 2 }, { productId: "p-001", quantity: 3 }, { productId: "p-011", quantity: 1 }] },
  { number: 125, daysAgo: 0, hour: 9, minute: 40, method: "Transferencia", lines: [{ productId: "p-004", quantity: 2.5 }, { productId: "p-008", quantity: 1.25 }] },
  { number: 126, daysAgo: 0, hour: 11, minute: 5, method: "Fiado", customerId: "c-001", lines: [{ productId: "p-001", quantity: 4 }, { productId: "p-014", quantity: 1 }, { productId: "p-006", quantity: 1.25 }] },
  { number: 127, daysAgo: 0, hour: 12, minute: 30, method: "Efectivo", lines: [{ productId: "p-004", quantity: 5 }, { productId: "p-005", quantity: 2.25 }, { productId: "p-007", quantity: 1.35 }] },
  { number: 128, daysAgo: 0, hour: 14, minute: 10, method: "Mixto", customerId: "c-002", amountPaid: 50000, paidMethod: "Efectivo", lines: [{ productId: "p-012", quantity: 24 }, { productId: "p-009", quantity: 6 }] },
  { number: 129, daysAgo: 0, hour: 15, minute: 25, method: "Transferencia", lines: [{ productId: "p-015", quantity: 3.5 }, { productId: "p-003", quantity: 4 }, { productId: "p-013", quantity: 3 }] },
  { number: 130, daysAgo: 0, hour: 16, minute: 50, method: "Efectivo", lines: [{ productId: "p-008", quantity: 4.5 }, { productId: "p-014", quantity: 3 }, { productId: "p-016", quantity: 2.386 }, { productId: "p-007", quantity: 1.337 }] },
  // Ayer
  { number: 122, daysAgo: 1, hour: 10, minute: 20, method: "Mixto", customerId: "c-002", amountPaid: 20000, paidMethod: "Efectivo", lines: [{ productId: "p-006", quantity: 2 }, { productId: "p-009", quantity: 1 }] },
  { number: 123, daysAgo: 1, hour: 16, minute: 45, method: "Efectivo", lines: [{ productId: "p-012", quantity: 6 }, { productId: "p-010", quantity: 2 }, { productId: "p-017", quantity: 1.2 }] },
  // Hace 2 días
  { number: 120, daysAgo: 2, hour: 9, minute: 10, method: "Fiado", customerId: "c-003", lines: [{ productId: "p-003", quantity: 2 }, { productId: "p-015", quantity: 1.5 }] },
  { number: 121, daysAgo: 2, hour: 13, minute: 30, method: "Transferencia", lines: [{ productId: "p-007", quantity: 3.2 }, { productId: "p-005", quantity: 1.5 }, { productId: "p-018", quantity: 1 }] },
  // Hace 3 días
  { number: 118, daysAgo: 3, hour: 12, minute: 0, method: "Efectivo", lines: [{ productId: "p-009", quantity: 2 }, { productId: "p-002", quantity: 2 }, { productId: "p-013", quantity: 1 }, { productId: "p-020", quantity: 3 }] },
  { number: 119, daysAgo: 3, hour: 17, minute: 20, method: "Fiado", customerId: "c-004", lines: [{ productId: "p-008", quantity: 2 }, { productId: "p-016", quantity: 1 }] },
  // Hace 4 días
  { number: 117, daysAgo: 4, hour: 11, minute: 45, method: "Efectivo", lines: [{ productId: "p-004", quantity: 4 }, { productId: "p-014", quantity: 2 }, { productId: "p-019", quantity: 1 }] },
]

const SEED_PAYMENTS: Array<{ customerId: string; daysAgo: number; hour: number; minute: number; amount: number; method: "Efectivo" | "Transferencia"; note: string }> = [
  { customerId: "c-001", daysAgo: 2, hour: 17, minute: 5, amount: 15000, method: "Efectivo", note: "Abono parcial" },
  { customerId: "c-002", daysAgo: 1, hour: 18, minute: 30, amount: 10000, method: "Transferencia", note: "Abono a fiado" },
  { customerId: "c-004", daysAgo: 2, hour: 11, minute: 20, amount: 12000, method: "Efectivo", note: "Abono parcial" },
]

function atDaysAgo(now: Date, daysAgo: number, hour: number, minute: number): Date {
  const date = new Date(now)
  date.setDate(date.getDate() - daysAgo)
  date.setHours(hour, minute, 0, 0)
  return date
}

/**
 * Las ventas de hoy se reparten dentro del tiempo ya transcurrido del día,
 * para que nunca queden con hora futura sin importar cuándo se abra la demo.
 */
function todaySpread(now: Date, fraction: number): Date {
  const startOfDay = new Date(now)
  startOfDay.setHours(0, 0, 0, 0)
  const elapsed = Math.max(now.getTime() - startOfDay.getTime(), 60_000)
  return new Date(startOfDay.getTime() + elapsed * fraction)
}

export function buildSeedState(now: Date = new Date()): StocklyState {
  const productById = new Map<string, SeedProduct>(SEED_PRODUCTS.map((p) => [p.id, p]))

  const products: Product[] = SEED_PRODUCTS.map((product, index) => {
    const createdAt = atDaysAgo(now, 40 - index, 9, 0).toISOString()
    return {
      id: product.id,
      name: product.name,
      description: product.description,
      barcode: product.barcode,
      category: product.category,
      price: product.price,
      cost: product.cost,
      unit: product.unit,
      stock: product.stock,
      minStock: product.minStock,
      active: true,
      createdAt,
      updatedAt: createdAt,
    }
  })

  const todaySales = SEED_SALES.filter((s) => s.daysAgo === 0).sort((a, b) => a.number - b.number)
  const todayFraction = new Map<number, number>(
    todaySales.map((sale, index) => [sale.number, 0.08 + (0.84 * index) / Math.max(todaySales.length - 1, 1)])
  )

  const sales: Sale[] = SEED_SALES.map((seed) => {
    const date =
      seed.daysAgo === 0
        ? todaySpread(now, todayFraction.get(seed.number) ?? 0.5)
        : atDaysAgo(now, seed.daysAgo, seed.hour, seed.minute)

    const items: SaleItem[] = seed.lines.map((line) => {
      const product = productById.get(line.productId)
      if (!product) throw new Error(`Producto semilla inexistente: ${line.productId}`)
      return {
        productId: product.id,
        name: product.name,
        unit: product.unit,
        quantity: roundQuantity(line.quantity),
        unitPrice: product.price,
      }
    })

    const total = roundMoney(items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0))
    const amountPaid =
      seed.method === "Fiado" ? 0 : seed.method === "Mixto" ? roundMoney(seed.amountPaid ?? 0) : total

    return {
      id: `sale-${seed.number}`,
      number: seed.number,
      date: date.toISOString(),
      items,
      paymentMethod: seed.method,
      customerId: seed.customerId ?? null,
      amountPaid,
      paidMethod: seed.method === "Mixto" ? (seed.paidMethod ?? "Efectivo") : null,
      total,
      vendor: MOCK_USER.name,
      note: "",
    }
  })

  const payments: CustomerPayment[] = SEED_PAYMENTS.map((payment, index) => ({
    id: `pay-${index + 1}`,
    customerId: payment.customerId,
    date: atDaysAgo(now, payment.daysAgo, payment.hour, payment.minute).toISOString(),
    amount: payment.amount,
    method: payment.method,
    note: payment.note,
  }))

  const movements: StockMovement[] = [
    {
      id: "mov-1",
      productId: "p-004",
      date: atDaysAgo(now, 2, 8, 30).toISOString(),
      type: "entrada",
      quantity: 10,
      reason: "Reposición de proveedor",
      saleId: null,
    },
    {
      id: "mov-2",
      productId: "p-007",
      date: atDaysAgo(now, 1, 18, 10).toISOString(),
      type: "salida",
      quantity: -0.8,
      reason: "Producto dañado",
      saleId: null,
    },
    {
      id: "mov-3",
      productId: "p-017",
      date: atDaysAgo(now, 1, 19, 0).toISOString(),
      type: "ajuste",
      quantity: -0.5,
      reason: "Ajuste por conteo físico",
      saleId: null,
    },
    {
      id: "mov-4",
      productId: "p-006",
      date: atDaysAgo(now, 0, 0, 1).toISOString(),
      type: "salida",
      quantity: -0.25,
      reason: "Degustación en tienda",
      saleId: null,
    },
  ]

  return {
    version: STATE_VERSION,
    products,
    sales: sales.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()),
    customers: SEED_CUSTOMERS,
    payments,
    movements,
    settings: { businessName: "Minimercado La Esquina", defaultMinStock: 5 },
    nextSaleNumber: 131,
  }
}
