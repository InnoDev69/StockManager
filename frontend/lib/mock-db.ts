import { ApiError } from "@/lib/api-error";
import { nextGeneratedBarcode } from "@/lib/barcode";
import { parseProductsCsv, productsToCsv } from "@/lib/csv";
import {
  formatCurrency,
  formatQuantity,
  paymentPending,
  round2,
  round3,
  toApiDateTime,
} from "@/lib/format";
import { validatePhoneInput } from "@/lib/phone";
import { APP_VERSION } from "@/lib/version";
import type {
  AppUser,
  BasicResult,
  ChangePasswordInput,
  ChangelogEntry,
  CreateSaleResult,
  Customer,
  CustomerHistory,
  CustomerHistoryEntry,
  CustomerInput,
  CustomerPayment,
  CsvImportError,
  CsvImportResult,
  LicenseInfo,
  LoginInput,
  LoginResult,
  NotificationSeverity,
  Paginated,
  PaymentMethod,
  PendingRegistration,
  Product,
  ProductInput,
  ProductQuery,
  Profile,
  RegistrationInput,
  Sale,
  SaleInput,
  SaleItem,
  SaleQuery,
  SaleUnit,
  StockNotification,
  UpdateCheckResult,
  UpdateCustomerInput,
  UpdateProfileInput,
  UserInput,
  UserRole,
} from "@/lib/types";

const STORAGE_KEY = "stockly.mock.db.v1";
const STORAGE_VERSION = 1;

interface MockUserRecord extends AppUser {
  password: string;
}

interface MockRegistrationRecord extends PendingRegistration {
  password: string;
  role: UserRole;
}

interface MockLicenseRecord {
  key: string | null;
}

interface MockState {
  version: typeof STORAGE_VERSION;
  products: Product[];
  sales: Sale[];
  customers: Customer[];
  customerPayments: CustomerPayment[];
  notifications: StockNotification[];
  profile: Profile & { password: string };
  users: MockUserRecord[];
  registrations: MockRegistrationRecord[];
  license: MockLicenseRecord;
  counters: {
    product: number;
    sale: number;
    customer: number;
    payment: number;
    notification: number;
    user: number;
    registration: number;
  };
}

function createSeedUsers(createdAt: string): MockUserRecord[] {
  return [
    {
      id: 1,
      username: "admin",
      email: "sofia@stockly.local",
      role: "Administrador",
      status: 1,
      created_at: createdAt,
      password: "stockly123",
    },
    {
      id: 2,
      username: "operador",
      email: "martin@stockly.local",
      role: "Operador",
      status: 1,
      created_at: createdAt,
      password: "stockly123",
    },
  ];
}

function createSeedRegistrations(createdAt: string): MockRegistrationRecord[] {
  return [
    {
      id: 1,
      username: "laura_diaz",
      email: "laura@stockly.local",
      created_at: createdAt,
      password: "laura123",
      role: "Operador",
    },
  ];
}

const CHANGELOG_SEED: ChangelogEntry[] = [
  {
    version: "1.4.2",
    date: "2026-12-10",
    title: "Administración de usuarios, respaldos y licencias",
    items: [
      "Nueva sección de Administración de usuarios con aprobación y rechazo de solicitudes pendientes.",
      "Respaldo y restauración completa de los datos en formato JSON desde Configuración.",
      "Panel de licencia y búsqueda de actualizaciones con estado de versión instalada.",
      "Vista previa de exportación del catálogo con impresión y descarga CSV.",
    ],
  },
  {
    version: "1.4.0",
    date: "2026-11-02",
    title: "Ventas por kilogramo y control de stock decimal",
    items: [
      "Los productos por kilogramo conservan hasta tres decimales en stock, ventas y exportaciones.",
      "Alertas de stock bajo y sin stock con notificaciones por producto.",
      "Escaneo de códigos de barras para ajustar stock y vender más rápido.",
    ],
  },
  {
    version: "1.3.0",
    date: "2026-09-15",
    title: "Fiados y pagos de clientes",
    items: [
      "Cuenta corriente por cliente con historial de compras y pagos.",
      "Registro de pagos parciales y cálculo automático del saldo pendiente.",
      "Límite de crédito opcional por cliente.",
    ],
  },
  {
    version: "1.2.0",
    date: "2026-07-21",
    title: "Importación y exportación CSV",
    items: [
      "Importación masiva de productos con vista previa y validación fila por fila.",
      "Exportación del inventario completo con cantidades exactas por unidad o kilogramo.",
      "Plantilla CSV de ejemplo lista para descargar.",
    ],
  },
];

const PRODUCTS_SEED: Array<
  Omit<Product, "id" | "created_at" | "updated_at" | "status" | "track_stock" | "allow_custom_price"> & {
    description: string;
  }
> = [
  {
    barcode: "PRD100001",
    name: "Aceite Natura 900ml",
    description: "Aceite de girasol en botella de 900 ml.",
    stock: 24,
    min_stock: 6,
    price: 2850,
    expiration_date: "2027-05-30",
    sale_unit: "unit",
  },
  {
    barcode: "PRD100002",
    name: "Yerba Playadito 500g",
    description: "Yerba mate elaborada con palo, paquete de 500 g.",
    stock: 18,
    min_stock: 5,
    price: 3490,
    expiration_date: "2027-08-15",
    sale_unit: "unit",
  },
  {
    barcode: "PRD100003",
    name: "Leche La Serenísima 1L",
    description: "Leche entera ultrapasteurizada, sachet de 1 litro.",
    stock: 36,
    min_stock: 10,
    price: 1320,
    expiration_date: "2027-01-20",
    sale_unit: "unit",
  },
  {
    barcode: "PRD100004",
    name: "Fideos Matarazzo 500g",
    description: "Fideos tirabuzón de sémola, paquete de 500 g.",
    stock: 8,
    min_stock: 10,
    price: 1190,
    expiration_date: "2027-03-10",
    sale_unit: "unit",
  },
  {
    barcode: "PRD100005",
    name: "Gaseosa Coca-Cola 2.25L",
    description: "Gaseosa sabor original, botella de 2,25 litros.",
    stock: 12,
    min_stock: 4,
    price: 2980,
    expiration_date: "2027-06-30",
    sale_unit: "unit",
  },
  {
    barcode: "PRD100006",
    name: "Arroz Gallo Oro 1kg",
    description: "Arroz largo fino tipo oro, paquete de 1 kg.",
    stock: 0,
    min_stock: 4,
    price: 2150,
    expiration_date: "2027-09-01",
    sale_unit: "unit",
  },
  {
    barcode: "PRD100007",
    name: "Café La Virginia 500g",
    description: "Café molido tostado, paquete de 500 g.",
    stock: 3,
    min_stock: 4,
    price: 5890,
    expiration_date: "2027-04-18",
    sale_unit: "unit",
  },
  {
    barcode: "PRD100008",
    name: "Galletitas Oreo 117g",
    description: "Galletitas rellenas de crema con sabor a vainilla.",
    stock: 42,
    min_stock: 8,
    price: 1390,
    expiration_date: "2027-07-12",
    sale_unit: "unit",
  },
  {
    barcode: "PRD100009",
    name: "Queso Cremoso",
    description: "Queso cremoso argentino vendido por kilogramo.",
    stock: 1.5,
    min_stock: 0.25,
    price: 8900,
    expiration_date: "2026-12-28",
    sale_unit: "kg",
  },
  {
    barcode: "PRD100010",
    name: "Carne Picada",
    description: "Carne vacuna picada especial, venta por kilogramo.",
    stock: 4.25,
    min_stock: 1,
    price: 7450,
    expiration_date: "2026-12-23",
    sale_unit: "kg",
  },
  {
    barcode: "PRD100011",
    name: "Jamón Cocido Feteado",
    description: "Jamón cocido natural feteado al momento.",
    stock: 0.35,
    min_stock: 0.5,
    price: 12800,
    expiration_date: "2027-01-05",
    sale_unit: "kg",
  },
  {
    barcode: "PRD100012",
    name: "Tomate Perita",
    description: "Tomate perita fresco para salsa y guisos.",
    stock: 6.75,
    min_stock: 2,
    price: 1990,
    expiration_date: null,
    sale_unit: "kg",
  },
  {
    barcode: "PRD100013",
    name: "Pan de Miga",
    description: "Pan de miga blanco, venta por kilogramo.",
    stock: 0.8,
    min_stock: 0.3,
    price: 4200,
    expiration_date: "2026-12-22",
    sale_unit: "kg",
  },
  {
    barcode: "PRD100014",
    name: "Manzana Red Delicious",
    description: "Manzana roja dulce, seleccionada por kilogramo.",
    stock: 8.5,
    min_stock: 2,
    price: 2650,
    expiration_date: null,
    sale_unit: "kg",
  },
];

function dateAt(base: Date, dayOffset: number, hours: number, minutes: number): Date {
  const date = new Date(base);
  date.setDate(date.getDate() + dayOffset);
  date.setHours(hours, minutes, 0, 0);
  return date;
}

interface SeedSaleDefinition {
  id: number;
  date: Date;
  method: PaymentMethod;
  customerId?: number;
  amountPaid?: number;
  items: Array<{ itemId: number; quantity: number }>;
}

function buildSeedSale(
  products: Product[],
  customers: Customer[],
  definition: SeedSaleDefinition,
): Sale {
  const lines: SaleItem[] = definition.items.map(({ itemId, quantity }) => {
    const product = products.find((p) => p.id === itemId);
    if (!product) throw new Error(`Producto semilla ${itemId} inexistente`);
    const qty = round3(quantity);
    return {
      item_id: product.id,
      name: product.name,
      quantity: qty,
      price: product.price,
      sale_unit: product.sale_unit,
      subtotal: round2(qty * product.price),
    };
  });
  const total = round2(lines.reduce((acc, line) => acc + line.subtotal, 0));
  const amountPaid =
    definition.method === "Mixto" ? round2(definition.amountPaid ?? 0) : null;
  const pending = paymentPending(definition.method, total, amountPaid);
  const customer =
    definition.customerId != null
      ? customers.find((c) => c.id === definition.customerId) ?? null
      : null;
  if (customer && pending > 0) {
    customer.balance = round2(customer.balance + pending);
  }
  return {
    id: definition.id,
    date: toApiDateTime(definition.date),
    vendedor: "Sofía Gómez",
    vendor_id: 1,
    payment_method: definition.method,
    customer_id: customer?.id ?? null,
    customer_name: customer?.name ?? null,
    amount_paid: amountPaid,
    pending,
    products: lines,
    total_quantity: round3(lines.reduce((acc, line) => acc + line.quantity, 0)),
    total,
  };
}

function createSeedState(): MockState {
  const now = new Date();
  const createdAt = toApiDateTime(dateAt(now, -30, 9, 0));
  const updatedAt = toApiDateTime(dateAt(now, -1, 18, 0));

  const products: Product[] = PRODUCTS_SEED.map((item, index) => ({
    id: index + 1,
    barcode: item.barcode,
    name: item.name,
    description: item.description,
    stock: item.stock,
    min_stock: item.min_stock,
    price: item.price,
    status: 1,
    expiration_date: item.expiration_date,
    created_at: createdAt,
    updated_at: updatedAt,
    track_stock: true,
    allow_custom_price: false,
    sale_unit: item.sale_unit,
  }));

  const customers: Customer[] = [
    {
      id: 1,
      name: "María Fernández",
      phone: "11 5555-1234",
      credit_limit: 60000,
      status: 1,
      balance: 0,
    },
    {
      id: 2,
      name: "Carlos Rodríguez",
      phone: "11 4444-8899",
      credit_limit: 150000,
      status: 1,
      balance: 58900,
    },
    {
      id: 3,
      name: "Lucía Benítez",
      phone: "11 6666-2020",
      credit_limit: 30000,
      status: 1,
      balance: 0,
    },
    {
      id: 4,
      name: "José Álvarez",
      phone: "11 5555-9090",
      credit_limit: null,
      status: 1,
      balance: 12500,
    },
  ];

  const definitions: SeedSaleDefinition[] = [
    {
      id: 1,
      date: dateAt(now, -1, 17, 45),
      method: "Fiado",
      customerId: 3,
      items: [
        { itemId: 2, quantity: 2 },
        { itemId: 3, quantity: 4 },
      ],
    },
    {
      id: 2,
      date: dateAt(now, -1, 11, 30),
      method: "Transferencia",
      items: [
        { itemId: 1, quantity: 6 },
        { itemId: 6, quantity: 4 },
      ],
    },
    {
      id: 3,
      date: dateAt(now, 0, 9, 15),
      method: "Efectivo",
      items: [
        { itemId: 1, quantity: 24 },
        { itemId: 2, quantity: 10 },
        { itemId: 3, quantity: 24 },
      ],
    },
    {
      id: 4,
      date: dateAt(now, 0, 10, 40),
      method: "Transferencia",
      items: [
        { itemId: 9, quantity: 12.5 },
        { itemId: 10, quantity: 8.75 },
        { itemId: 11, quantity: 3.25 },
      ],
    },
    {
      id: 5,
      date: dateAt(now, 0, 12, 5),
      method: "Fiado",
      customerId: 1,
      items: [
        { itemId: 10, quantity: 4.5 },
        { itemId: 12, quantity: 6.75 },
      ],
    },
    {
      id: 6,
      date: dateAt(now, 0, 13, 20),
      method: "Mixto",
      customerId: 2,
      amountPaid: 50000,
      items: [
        { itemId: 7, quantity: 12 },
        { itemId: 4, quantity: 20 },
        { itemId: 5, quantity: 8 },
      ],
    },
    {
      id: 7,
      date: dateAt(now, 0, 15, 10),
      method: "Efectivo",
      items: [
        { itemId: 14, quantity: 6.5 },
        { itemId: 13, quantity: 2.8 },
        { itemId: 9, quantity: 0.5 },
      ],
    },
  ];

  const sales = definitions.map((definition) =>
    buildSeedSale(products, customers, definition),
  );

  const users = createSeedUsers(createdAt);
  const registrations = createSeedRegistrations(
    toApiDateTime(dateAt(now, -1, 11, 30)),
  );

  const state: MockState = {
    version: STORAGE_VERSION,
    products,
    sales,
    customers,
    customerPayments: [],
    notifications: [],
    profile: {
      id: 1,
      username: "admin",
      name: "Sofía Gómez",
      email: "sofia@stockly.local",
      role: "Administradora",
      password: "stockly123",
    },
    users,
    registrations,
    license: { key: null },
    counters: {
      product: products.length,
      sale: sales.length,
      customer: customers.length,
      payment: 0,
      notification: 0,
      user: users.length,
      registration: registrations.length,
    },
  };

  const nowStamp = toApiDateTime(now);
  for (const product of products) {
    syncNotificationForProduct(state, product, nowStamp);
  }

  return state;
}

let memoryState: MockState | null = null;

function canUseStorage(): boolean {
  return typeof window !== "undefined" && typeof window.localStorage !== "undefined";
}

function loadState(): MockState {
  if (memoryState) return memoryState;
  if (canUseStorage()) {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as MockState;
        if (
          parsed &&
          parsed.version === STORAGE_VERSION &&
          Array.isArray(parsed.products) &&
          Array.isArray(parsed.sales) &&
          Array.isArray(parsed.customers) &&
          parsed.profile &&
          parsed.counters
        ) {
          if (!Array.isArray(parsed.customerPayments)) {
            parsed.customerPayments = [];
          }
          parsed.counters.payment =
            typeof parsed.counters.payment === "number"
              ? parsed.counters.payment
              : parsed.customerPayments.reduce((max, p) => Math.max(max, p.id), 0);
          let needsNotificationSync = false;
          if (!Array.isArray(parsed.notifications)) {
            parsed.notifications = [];
            needsNotificationSync = true;
          }
          parsed.counters.notification =
            typeof parsed.counters.notification === "number"
              ? parsed.counters.notification
              : parsed.notifications.reduce((max, n) => Math.max(max, n.id), 0);
          let needsPersist = needsNotificationSync;
          const migrationStamp = toApiDateTime(new Date());
          if (needsNotificationSync) {
            for (const product of parsed.products) {
              syncNotificationForProduct(parsed, product, migrationStamp);
            }
          }
          if (!Array.isArray(parsed.users)) {
            parsed.users = createSeedUsers(
              parsed.products[0]?.created_at ?? migrationStamp,
            );
            needsPersist = true;
          }
          parsed.counters.user =
            typeof parsed.counters.user === "number"
              ? parsed.counters.user
              : parsed.users.reduce((max, user) => Math.max(max, user.id), 0);
          if (!Array.isArray(parsed.registrations)) {
            parsed.registrations = [];
            needsPersist = true;
          }
          parsed.counters.registration =
            typeof parsed.counters.registration === "number"
              ? parsed.counters.registration
              : parsed.registrations.reduce(
                  (max, registration) => Math.max(max, registration.id),
                  0,
                );
          if (!parsed.license || typeof parsed.license !== "object") {
            parsed.license = { key: null };
            needsPersist = true;
          }
          if (needsPersist) persist(parsed);
          memoryState = parsed;
          return parsed;
        }
      }
    } catch {
      // Si el almacenamiento está corrupto, se regenera la demo.
    }
  }
  memoryState = createSeedState();
  persist(memoryState);
  return memoryState;
}

function persist(state: MockState): void {
  memoryState = state;
  if (!canUseStorage()) return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // El estado en memoria sigue funcionando aunque el navegador bloquee storage.
  }
}

function cloneState(): MockState {
  return JSON.parse(JSON.stringify(loadState())) as MockState;
}

function invalid(message: string, status = 400, code?: string): never {
  throw new ApiError(message, status, code);
}

/**
 * Ciclo de vida de una alerta por producto:
 * - Se crea una sola vez cuando el stock cae en o por debajo del mínimo.
 * - Mientras siga en alerta no se duplica ni se reinicia.
 * - Al recuperarse el stock (supera el mínimo) queda marcada como recuperada.
 * - Solo se reactiva si vuelve a caer tras haberse recuperado.
 * - Si el usuario la resuelve manualmente sin reponer stock, no reaparece sola.
 */
function syncNotificationForProduct(
  state: MockState,
  product: Product,
  now: string,
): void {
  const existing = state.notifications.find(
    (notification) => notification.product_id === product.id,
  );
  const inAlert = product.track_stock && product.stock <= product.min_stock;

  if (inAlert) {
    const severity: NotificationSeverity = product.stock <= 0 ? "out" : "low";
    if (!existing) {
      state.notifications.push({
        id: ++state.counters.notification,
        product_id: product.id,
        product_name: product.name,
        unit: product.sale_unit,
        severity,
        status: "active",
        read: false,
        stock: product.stock,
        min_stock: product.min_stock,
        triggered_at: now,
        resolved_at: null,
        recovered: false,
        times_triggered: 1,
      });
      return;
    }

    existing.product_name = product.name;
    existing.unit = product.sale_unit;
    existing.stock = product.stock;
    existing.min_stock = product.min_stock;

    if (existing.status === "active") {
      existing.severity = severity;
      return;
    }

    if (existing.recovered) {
      existing.status = "active";
      existing.read = false;
      existing.severity = severity;
      existing.triggered_at = now;
      existing.resolved_at = null;
      existing.recovered = false;
      existing.times_triggered += 1;
    }
    return;
  }

  if (!existing) return;
  existing.product_name = product.name;
  existing.unit = product.sale_unit;
  existing.stock = product.stock;
  existing.min_stock = product.min_stock;
  if (existing.status === "active") {
    existing.status = "resolved";
    existing.resolved_at = now;
  }
  existing.recovered = true;
}

function syncNotificationsForProducts(
  state: MockState,
  productIds: Iterable<number>,
  now: string,
): void {
  for (const productId of productIds) {
    const product = state.products.find((item) => item.id === productId);
    if (product) syncNotificationForProduct(state, product, now);
  }
}

function findProduct(state: MockState, id: number): Product {
  const product = state.products.find((p) => p.id === id);
  if (!product) invalid("Producto no encontrado", 404);
  return product;
}

function findCustomer(state: MockState, id: number): Customer {
  const customer = state.customers.find((c) => c.id === id);
  if (!customer) invalid("Cliente no encontrado", 404);
  return customer;
}

function normalizeOptionalText(value: string | null | undefined): string {
  return (value ?? "").trim();
}

function validateUnit(unit: string): SaleUnit {
  if (unit !== "unit" && unit !== "kg") {
    invalid("Unidad de venta inválida: usá 'unit' o 'kg'.");
  }
  return unit;
}

function validateStockNumber(
  value: number,
  unit: SaleUnit,
  label: string,
): number {
  if (!Number.isFinite(value)) invalid(`${label} no es un valor válido.`);
  if (value < 0) invalid(`${label} no puede ser negativo.`);
  if (unit === "unit") {
    if (!Number.isInteger(value)) {
      invalid(`${label} debe ser un número entero para productos por unidad.`);
    }
    return value;
  }
  const rounded = round3(value);
  if (Math.abs(rounded - value) > 0.0000001) {
    invalid(`${label} acepta hasta 3 decimales.`);
  }
  return rounded;
}

function validateProductFields(input: {
  sale_unit: SaleUnit;
  stock: number;
  min_stock: number;
  price: number;
}): void {
  if (!Number.isFinite(input.price) || input.price < 0) {
    invalid("El precio no puede ser negativo.");
  }
}

function validateExpiration(value: string | null): string | null {
  if (!value) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    invalid("La fecha de vencimiento no es válida.");
  }
  return value;
}

function generateBarcode(state: MockState): string {
  return nextGeneratedBarcode(state.products.map((p) => p.barcode));
}

export function listProducts(query: ProductQuery = {}): Paginated<Product> {
  const state = loadState();
  const search = (query.search ?? "").trim().toLowerCase();
  const viewMode = query.view_mode ?? "all";
  const sort = query.sort ?? "name";
  const order = query.order ?? "asc";
  const page = Math.max(1, query.page ?? 1);
  const limit = Math.min(250, Math.max(1, query.limit ?? 24));

  let rows = [...state.products];

  if (search) {
    rows = rows.filter(
      (p) =>
        p.name.toLowerCase().includes(search) ||
        p.barcode.toLowerCase().includes(search) ||
        p.description.toLowerCase().includes(search),
    );
  }

  if (viewMode === "in_stock") {
    rows = rows.filter((p) => !p.track_stock || p.stock > p.min_stock);
  } else if (viewMode === "low_stock") {
    rows = rows.filter((p) => p.track_stock && p.stock > 0 && p.stock <= p.min_stock);
  } else if (viewMode === "out_of_stock") {
    rows = rows.filter((p) => p.track_stock && p.stock <= 0);
  }

  rows.sort((a, b) => {
    const direction = order === "desc" ? -1 : 1;
    if (sort === "stock") return (a.stock - b.stock) * direction;
    if (sort === "price") return (a.price - b.price) * direction;
    return a.name.localeCompare(b.name, "es") * direction;
  });

  const total = rows.length;
  const pages = Math.max(1, Math.ceil(total / limit));
  const start = (page - 1) * limit;
  const data = rows.slice(start, start + limit);

  return { data, total, page, pages, limit };
}

export function getProduct(id: number): Product {
  const state = loadState();
  return findProduct(state, id);
}

export function getProductByBarcode(barcode: string): Product | null {
  const code = barcode.trim().toLowerCase();
  if (!code) return null;
  const product = loadState().products.find(
    (item) => item.barcode.trim().toLowerCase() === code,
  );
  return product ? { ...product } : null;
}

export function previewNextBarcode(): string {
  return nextGeneratedBarcode(loadState().products.map((p) => p.barcode));
}

export function updateProductBarcode(id: number, barcodeInput: string): Product {
  const state = cloneState();
  const product = findProduct(state, id);
  const barcode = normalizeOptionalText(barcodeInput);
  if (!barcode) return product;
  if (barcode.length < 3) {
    invalid("El código de barras debe tener al menos 3 caracteres.");
  }
  if (
    state.products.some(
      (item) =>
        item.id !== id && item.barcode.toLowerCase() === barcode.toLowerCase(),
    )
  ) {
    invalid("Ya existe un producto con ese código de barras.");
  }
  if (barcode !== product.barcode) {
    product.barcode = barcode;
    product.updated_at = toApiDateTime(new Date());
    persist(state);
  }
  return product;
}

export function adjustProductStock(productId: number, delta: number): Product {
  const state = cloneState();
  const product = findProduct(state, productId);
  if (!Number.isFinite(delta)) invalid("La cantidad no es válida.");
  if (delta === 0) invalid("La cantidad debe ser mayor a 0.");
  if (product.sale_unit === "unit" && !Number.isInteger(delta)) {
    invalid(
      `El producto ${product.name} se controla por unidad: la cantidad debe ser entera.`,
    );
  }
  if (product.sale_unit === "kg" && Math.abs(round3(delta) - delta) > 0.0000001) {
    invalid("Las cantidades en kg aceptan hasta 3 decimales.");
  }
  const adjustment = product.sale_unit === "kg" ? round3(delta) : delta;
  const nextStock = round3(product.stock + adjustment);
  if (nextStock < -0.0000001) {
    invalid(
      `No hay stock suficiente para quitar ${formatQuantity(Math.abs(adjustment), product.sale_unit)} de ${product.name}. Disponible: ${formatQuantity(product.stock, product.sale_unit)}.`,
    );
  }
  product.stock = Math.max(0, nextStock);
  const now = toApiDateTime(new Date());
  product.updated_at = now;
  syncNotificationForProduct(state, product, now);
  persist(state);
  return product;
}

export function createProduct(input: ProductInput): Product {
  const state = cloneState();
  const name = normalizeOptionalText(input.name);
  if (!name) invalid("El nombre del producto es obligatorio.");
  if (name.length < 2) invalid("El nombre debe tener al menos 2 caracteres.");

  const saleUnit = validateUnit(input.sale_unit);
  validateProductFields({ sale_unit: saleUnit, stock: input.stock, min_stock: input.min_stock, price: input.price });

  const stock = validateStockNumber(input.stock, saleUnit, "El stock");
  const minStock = validateStockNumber(input.min_stock, saleUnit, "El stock mínimo");
  const price = round2(input.price);

  let barcode = normalizeOptionalText(input.barcode);
  if (barcode && barcode.length < 3) {
    invalid("El código de barras debe tener al menos 3 caracteres.");
  }
  if (!barcode) {
    barcode = generateBarcode(state);
  } else if (
    state.products.some((p) => p.barcode.toLowerCase() === barcode.toLowerCase())
  ) {
    invalid("Ya existe un producto con ese código de barras.");
  }

  const now = toApiDateTime(new Date());
  const product: Product = {
    id: ++state.counters.product,
    barcode,
    name,
    description: normalizeOptionalText(input.description),
    stock,
    min_stock: minStock,
    price,
    status: 1,
    expiration_date: validateExpiration(input.expiration_date),
    created_at: now,
    updated_at: now,
    track_stock: true,
    allow_custom_price: false,
    sale_unit: saleUnit,
  };
  state.products.push(product);
  syncNotificationForProduct(state, product, now);
  persist(state);
  return product;
}

export function updateProduct(id: number, input: ProductInput): Product {
  const state = cloneState();
  const product = findProduct(state, id);
  const name = normalizeOptionalText(input.name);
  if (!name) invalid("El nombre del producto es obligatorio.");
  if (name.length < 2) invalid("El nombre debe tener al menos 2 caracteres.");

  const saleUnit = validateUnit(input.sale_unit);
  validateProductFields({ sale_unit: saleUnit, stock: input.stock, min_stock: input.min_stock, price: input.price });

  if (product.sale_unit === "kg" && saleUnit === "unit") {
    if (!Number.isInteger(input.stock)) {
      invalid(
        "El stock tiene decimales: ajustalo a un entero antes de pasar el producto a unidad",
      );
    }
    if (!Number.isInteger(input.min_stock)) {
      invalid(
        "El stock mínimo tiene decimales: ajustalo a un entero antes de pasar el producto a unidad",
      );
    }
  }

  const stock = validateStockNumber(input.stock, saleUnit, "El stock");
  const minStock = validateStockNumber(input.min_stock, saleUnit, "El stock mínimo");
  const price = round2(input.price);

  const rawBarcode = normalizeOptionalText(input.barcode);
  if (rawBarcode) {
    if (rawBarcode.length < 3) {
      invalid("El código de barras debe tener al menos 3 caracteres.");
    }
    if (
      state.products.some(
        (p) =>
          p.id !== id &&
          p.barcode.toLowerCase() === rawBarcode.toLowerCase(),
      )
    ) {
      invalid("Ya existe un producto con ese código de barras.");
    }
    product.barcode = rawBarcode;
  }

  product.name = name;
  product.description = normalizeOptionalText(input.description);
  product.stock = stock;
  product.min_stock = minStock;
  product.price = price;
  product.sale_unit = saleUnit;
  product.expiration_date = validateExpiration(input.expiration_date);
  const now = toApiDateTime(new Date());
  product.updated_at = now;
  syncNotificationForProduct(state, product, now);

  persist(state);
  return product;
}

export function listCustomers(search?: string): { data: Customer[] } {
  const state = loadState();
  const query = (search ?? "").trim().toLowerCase();
  const data = state.customers
    .filter((c) => c.status === 1)
    .filter((c) => !query || c.name.toLowerCase().includes(query))
    .sort((a, b) => a.name.localeCompare(b.name, "es"));
  return { data };
}

function validateCustomerInput(input: CustomerInput): {
  name: string;
  phone: string | null;
  creditLimit: number | null;
} {
  const name = normalizeOptionalText(input.name);
  if (!name) invalid("El nombre es requerido.");
  const phone = normalizeOptionalText(input.phone);
  const phoneError = validatePhoneInput(phone);
  if (phoneError) invalid(phoneError, 400, "invalid_phone");
  let creditLimit: number | null = null;
  if (input.credit_limit != null) {
    if (!Number.isFinite(input.credit_limit)) invalid("El límite de crédito debe ser un número.");
    if (input.credit_limit < 0) invalid("El límite de crédito no puede ser negativo.");
    creditLimit = round2(input.credit_limit);
  }
  return { name, phone: phone || null, creditLimit };
}

export function createCustomer(input: CustomerInput): { ok: true; customer_id: number } {
  const state = cloneState();
  const { name, phone, creditLimit } = validateCustomerInput(input);
  const customer: Customer = {
    id: ++state.counters.customer,
    name,
    phone,
    credit_limit: creditLimit,
    status: 1,
    balance: 0,
  };
  state.customers.push(customer);
  persist(state);
  return { ok: true, customer_id: customer.id };
}

export function updateCustomer(id: number, input: UpdateCustomerInput): Customer {
  const state = cloneState();
  const customer = findCustomer(state, id);
  const { name, phone, creditLimit } = validateCustomerInput(input);
  customer.name = name;
  customer.phone = phone;
  customer.credit_limit = creditLimit;
  persist(state);
  return customer;
}

export function getCustomerHistory(customerId: number): CustomerHistory {
  const state = loadState();
  const customer = findCustomer(state, customerId);
  const purchaseEntries: CustomerHistoryEntry[] = state.sales
    .filter((sale) => sale.customer_id === customerId)
    .map((sale) => ({
      id: `sale-${sale.id}`,
      type: "purchase",
      date: sale.date,
      sale_id: sale.id,
      amount: sale.total,
      pending: sale.pending,
      payment_method: sale.payment_method,
      items: sale.products,
    }));
  const paymentEntries: CustomerHistoryEntry[] = state.customerPayments
    .filter((payment) => payment.customer_id === customerId)
    .map((payment) => ({
      id: `payment-${payment.id}`,
      type: "payment",
      date: payment.date,
      amount: payment.amount,
      note: payment.note,
    }));

  const entries = [...purchaseEntries, ...paymentEntries].sort((a, b) => {
    if (a.date === b.date) return a.type === b.type ? 0 : a.type === "payment" ? -1 : 1;
    return a.date < b.date ? 1 : -1;
  });

  return {
    customer: { ...customer },
    entries,
    totals: {
      purchases: round2(purchaseEntries.reduce((acc, entry) => acc + entry.amount, 0)),
      payments: round2(paymentEntries.reduce((acc, entry) => acc + entry.amount, 0)),
      balance: customer.balance,
    },
  };
}

export function registerCustomerPayment(
  customerId: number,
  amount: number,
  note?: string,
): BasicResult {
  const state = cloneState();
  const customer = findCustomer(state, customerId);
  if (!Number.isFinite(amount) || amount <= 0) {
    invalid("El monto debe ser mayor a 0.");
  }
  if (amount > customer.balance + 0.001) {
    invalid(
      `El monto no puede superar la deuda pendiente (${formatCurrency(customer.balance)}).`,
    );
  }
  const payment: CustomerPayment = {
    id: ++state.counters.payment,
    customer_id: customer.id,
    date: toApiDateTime(new Date()),
    amount: round2(amount),
    note: normalizeOptionalText(note) || null,
  };
  state.customerPayments.push(payment);
  customer.balance = round2(Math.max(0, customer.balance - payment.amount));
  persist(state);
  return { ok: true, message: "Pago registrado correctamente" };
}

interface PreparedSale {
  lines: SaleItem[];
  total: number;
  quantityByProduct: Map<number, number>;
}

function hasMoreThanThreeDecimals(value: number): boolean {
  return Math.abs(round3(value) - value) > 0.0000001;
}

function prepareSaleLines(state: MockState, input: SaleInput): PreparedSale {
  if (!Array.isArray(input.items) || input.items.length === 0) {
    invalid("La venta necesita una lista de productos.");
  }

  const aggregated = new Map<number, { quantity: number; price?: number }>();
  for (const item of input.items) {
    const itemId = Number(item.item_id);
    if (!Number.isFinite(itemId)) invalid("Los productos de la venta no son válidos.");
    const existing = aggregated.get(itemId);
    if (existing) {
      existing.quantity = round3(existing.quantity + Number(item.quantity));
      if (item.price != null) existing.price = item.price;
    } else {
      aggregated.set(itemId, {
        quantity: Number(item.quantity),
        price: item.price,
      });
    }
  }

  const lines: SaleItem[] = [];
  const quantityByProduct = new Map<number, number>();

  for (const [itemId, raw] of aggregated) {
    const product = findProduct(state, itemId);
    if (product.status !== 1) {
      invalid(`El producto ${product.name} no está disponible para la venta.`);
    }
    const quantity = raw.quantity;
    if (!Number.isFinite(quantity)) invalid("La cantidad debe ser mayor a 0");
    if (quantity < 0) invalid("La cantidad no puede ser negativa");
    if (quantity === 0) invalid("La cantidad debe ser mayor a 0");
    if (product.sale_unit === "unit" && !Number.isInteger(quantity)) {
      invalid(
        `El producto ${product.name} se vende por unidad: la cantidad debe ser entera.`,
      );
    }
    if (product.sale_unit === "kg" && hasMoreThanThreeDecimals(quantity)) {
      invalid("Las cantidades en kg aceptan hasta 3 decimales");
    }
    const price = raw.price != null ? Number(raw.price) : product.price;
    if (!Number.isFinite(price) || price < 0) {
      invalid("El precio no puede ser negativo.");
    }
    const qty = round3(quantity);
    const unitPrice = round2(price);
    lines.push({
      item_id: product.id,
      name: product.name,
      quantity: qty,
      price: unitPrice,
      sale_unit: product.sale_unit,
      subtotal: round2(qty * unitPrice),
    });
    quantityByProduct.set(
      product.id,
      round3((quantityByProduct.get(product.id) ?? 0) + qty),
    );
  }

  const total = round2(lines.reduce((acc, line) => acc + line.subtotal, 0));
  return { lines, total, quantityByProduct };
}

function assertStockAvailable(state: MockState, prepared: PreparedSale): void {
  for (const [productId, qty] of prepared.quantityByProduct) {
    const product = findProduct(state, productId);
    if (product.track_stock && qty > product.stock + 0.0000001) {
      invalid(
        `Stock insuficiente para ${product.name}. Disponible: ${formatQuantity(product.stock, product.sale_unit)}.`,
        400,
      );
    }
  }
}

function deductStock(state: MockState, prepared: PreparedSale): void {
  const now = toApiDateTime(new Date());
  for (const [productId, qty] of prepared.quantityByProduct) {
    const product = findProduct(state, productId);
    if (product.track_stock) {
      product.stock = round3(Math.max(0, product.stock - qty));
      product.updated_at = now;
    }
  }
}

interface CreditContext {
  method: PaymentMethod;
  customer: Customer | null;
  amountPaid: number | null;
  pending: number;
}

function resolvePayment(
  state: MockState,
  method: PaymentMethod,
  total: number,
  customerId: number | null | undefined,
  amountPaidInput: number | null | undefined,
): CreditContext {
  const allowed: PaymentMethod[] = ["Efectivo", "Transferencia", "Fiado", "Mixto"];
  if (!allowed.includes(method)) {
    invalid(`Método de pago inválido: ${method}.`);
  }
  const needsCustomer = method === "Fiado" || method === "Mixto";
  let customer: Customer | null = null;
  if (needsCustomer) {
    if (customerId == null) {
      invalid("Seleccioná un cliente para la venta fiada.");
    }
    customer = findCustomer(state, customerId);
  } else if (customerId != null) {
    customer = state.customers.find((c) => c.id === customerId) ?? null;
  }

  let amountPaid: number | null = null;
  if (method === "Mixto") {
    const amount = Number(amountPaidInput);
    if (amountPaidInput == null || !Number.isFinite(amount)) {
      invalid("Ingresá el monto abonado.");
    }
    if (amount <= 0) invalid("El monto abonado debe ser mayor a 0.");
    if (amount >= total) {
      invalid("En una venta mixta, el monto abonado debe ser menor al total.");
    }
    amountPaid = round2(amount);
  }

  const pending = paymentPending(method, total, amountPaid);
  if (customer && pending > 0 && customer.credit_limit != null) {
    if (customer.balance + pending > customer.credit_limit + 0.001) {
      invalid(
        `Límite de crédito excedido para ${customer.name}. Deuda actual: ${formatCurrency(customer.balance)}, límite: ${formatCurrency(customer.credit_limit)}.`,
        400,
        "credit_limit_exceeded",
      );
    }
  }

  return { method, customer, amountPaid, pending };
}

function applyCredit(state: MockState, payment: CreditContext): void {
  if (payment.customer && payment.pending > 0) {
    const customer = findCustomer(state, payment.customer.id);
    customer.balance = round2(customer.balance + payment.pending);
  }
}

export function createSale(input: SaleInput): CreateSaleResult {
  const state = cloneState();
  const prepared = prepareSaleLines(state, input);
  assertStockAvailable(state, prepared);
  const payment = resolvePayment(
    state,
    input.payment_method,
    prepared.total,
    input.customer_id,
    input.amount_paid,
  );

  deductStock(state, prepared);
  applyCredit(state, payment);
  syncNotificationsForProducts(
    state,
    prepared.quantityByProduct.keys(),
    toApiDateTime(new Date()),
  );

  const sale: Sale = {
    id: ++state.counters.sale,
    date: toApiDateTime(new Date()),
    vendedor: state.profile.name,
    vendor_id: state.profile.id,
    payment_method: payment.method,
    customer_id: payment.customer?.id ?? null,
    customer_name: payment.customer?.name ?? null,
    amount_paid: payment.amountPaid,
    pending: payment.pending,
    products: prepared.lines,
    total_quantity: round3(
      prepared.lines.reduce((acc, line) => acc + line.quantity, 0),
    ),
    total: prepared.total,
  };
  state.sales.push(sale);
  persist(state);

  return {
    ok: true,
    sale_id: sale.id,
    total: sale.total,
    items: sale.products,
    sale,
  };
}

export function listSales(query: SaleQuery = {}): Paginated<Sale> {
  const state = loadState();
  const from = query.from || undefined;
  const to = query.to || undefined;
  const productQuery = (query.product ?? "").trim().toLowerCase();
  const page = Math.max(1, query.page ?? 1);
  const limit = Math.min(100, Math.max(1, query.limit ?? 10));

  let rows = [...state.sales];
  if (from) rows = rows.filter((s) => s.date.slice(0, 10) >= from);
  if (to) rows = rows.filter((s) => s.date.slice(0, 10) <= to);
  if (productQuery) {
    rows = rows.filter((s) =>
      s.products.some((p) => p.name.toLowerCase().includes(productQuery)),
    );
  }
  rows.sort((a, b) => {
    if (a.date === b.date) return b.id - a.id;
    return a.date < b.date ? 1 : -1;
  });

  const total = rows.length;
  const pages = Math.max(1, Math.ceil(total / limit));
  const start = (page - 1) * limit;
  const data = rows.slice(start, start + limit);
  return { data, total, page, pages, limit };
}

export function getSale(id: number): Sale {
  const state = loadState();
  const sale = state.sales.find((s) => s.id === id);
  if (!sale) invalid("Venta no encontrada", 404);
  return sale;
}

export function updateSale(id: number, input: SaleInput): Sale {
  const state = cloneState();
  const index = state.sales.findIndex((s) => s.id === id);
  if (index === -1) invalid("Venta no encontrada", 404);
  const oldSale = state.sales[index];

  // 1. Restaurar el stock que había descontado la venta original.
  for (const oldItem of oldSale.products) {
    const product = state.products.find((p) => p.id === oldItem.item_id);
    if (!product) {
      invalid(
        "No se puede editar la venta porque uno de sus productos ya no existe.",
      );
    }
    product.stock = round3(product.stock + oldItem.quantity);
  }

  // 2. Revertir la deuda que había generado la venta original.
  const oldPending = round2(
    oldSale.pending ??
      paymentPending(oldSale.payment_method, oldSale.total, oldSale.amount_paid),
  );
  if (oldSale.customer_id != null && oldPending > 0) {
    const oldCustomer = state.customers.find((c) => c.id === oldSale.customer_id);
    if (oldCustomer) {
      oldCustomer.balance = round2(Math.max(0, oldCustomer.balance - oldPending));
    }
  }

  // 3. Validar la nueva venta sobre el stock restaurado.
  const prepared = prepareSaleLines(state, input);
  assertStockAvailable(state, prepared);
  const payment = resolvePayment(
    state,
    input.payment_method,
    prepared.total,
    input.customer_id,
    input.amount_paid,
  );

  // 4. Aplicar la nueva venta.
  deductStock(state, prepared);
  applyCredit(state, payment);
  const affectedProductIds = new Set<number>();
  for (const item of oldSale.products) affectedProductIds.add(item.item_id);
  for (const item of prepared.lines) affectedProductIds.add(item.item_id);
  syncNotificationsForProducts(
    state,
    affectedProductIds,
    toApiDateTime(new Date()),
  );

  const updated: Sale = {
    ...oldSale,
    payment_method: payment.method,
    customer_id: payment.customer?.id ?? null,
    customer_name: payment.customer?.name ?? null,
    amount_paid: payment.amountPaid,
    pending: payment.pending,
    products: prepared.lines,
    total_quantity: round3(
      prepared.lines.reduce((acc, line) => acc + line.quantity, 0),
    ),
    total: prepared.total,
  };
  state.sales[index] = updated;
  persist(state);
  return updated;
}

export function getProfile(): Profile {
  const state = loadState();
  return {
    id: state.profile.id,
    username: state.profile.username,
    name: state.profile.name,
    email: state.profile.email,
    role: state.profile.role,
  };
}

export function updateProfile(input: UpdateProfileInput): BasicResult {
  const state = cloneState();
  const email = normalizeOptionalText(input.email);
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    invalid("Ingresá un correo electrónico válido.");
  }
  state.profile.email = email;
  persist(state);
  return { ok: true, message: "Perfil actualizado correctamente" };
}

export function changePassword(input: ChangePasswordInput): BasicResult {
  const state = cloneState();
  if (input.current_password !== state.profile.password) {
    invalid("La contraseña actual no es correcta.");
  }
  if (!input.new_password || input.new_password.length < 6) {
    invalid("La nueva contraseña debe tener al menos 6 caracteres.");
  }
  if (input.new_password !== input.confirm_password) {
    invalid("Las contraseñas no coinciden.");
  }
  state.profile.password = input.new_password;
  persist(state);
  return { ok: true, message: "Contraseña actualizada correctamente" };
}

export function listNotifications(): { data: StockNotification[] } {
  const state = loadState();
  const data = [...state.notifications].sort((a, b) => {
    if (a.status !== b.status) return a.status === "active" ? -1 : 1;
    if (a.read !== b.read) return a.read ? 1 : -1;
    if (a.triggered_at === b.triggered_at) return b.id - a.id;
    return a.triggered_at < b.triggered_at ? 1 : -1;
  });
  return { data };
}

function findNotification(state: MockState, id: number): StockNotification {
  const notification = state.notifications.find((item) => item.id === id);
  if (!notification) invalid("Notificación no encontrada", 404);
  return notification;
}

export function markNotificationRead(id: number, read: boolean): StockNotification {
  const state = cloneState();
  const notification = findNotification(state, id);
  if (notification.read !== read) {
    notification.read = read;
    persist(state);
  }
  return notification;
}

export function markAllNotificationsRead(): BasicResult {
  const state = cloneState();
  let updated = 0;
  for (const notification of state.notifications) {
    if (!notification.read) {
      notification.read = true;
      updated += 1;
    }
  }
  if (updated > 0) persist(state);
  return {
    ok: true,
    message:
      updated > 0
        ? `${updated} ${updated === 1 ? "notificación marcada" : "notificaciones marcadas"} como leídas.`
        : "No había notificaciones sin leer.",
  };
}

export function resolveNotification(id: number): StockNotification {
  const state = cloneState();
  const notification = findNotification(state, id);
  if (notification.status !== "resolved") {
    notification.status = "resolved";
    notification.read = true;
    notification.resolved_at = toApiDateTime(new Date());
    persist(state);
  }
  return notification;
}

export function exportProductsCsv(): string {
  const state = loadState();
  const rows = [...state.products].sort((a, b) =>
    a.name.localeCompare(b.name, "es"),
  );
  return productsToCsv(rows);
}

export function importProductsCsv(csvText: string): CsvImportResult {
  const state = cloneState();
  const preview = parseProductsCsv(csvText, {
    existingBarcodes: state.products.map((product) => product.barcode),
  });
  if (preview.fatalError) invalid(preview.fatalError);

  const errors: CsvImportError[] = [];
  let imported = 0;
  const now = toApiDateTime(new Date());
  const reservedBarcodes = preview.rows
    .map((row) => row.barcode.trim())
    .filter(Boolean);

  for (const row of preview.rows) {
    if (
      !row.valid ||
      row.unit == null ||
      row.price == null ||
      row.stock == null ||
      row.minStock == null
    ) {
      errors.push({
        row: row.row,
        message: row.errors.join(" ") || "La fila no es válida.",
      });
      continue;
    }

    let barcode = row.barcode.trim();
    if (barcode) {
      if (
        state.products.some(
          (product) => product.barcode.toLowerCase() === barcode.toLowerCase(),
        )
      ) {
        errors.push({
          row: row.row,
          message: "Ya existe un producto con ese código de barras.",
        });
        continue;
      }
    } else {
      barcode = nextGeneratedBarcode([
        ...state.products.map((product) => product.barcode),
        ...reservedBarcodes,
      ]);
    }

    const stock = validateStockNumber(row.stock, row.unit, "El stock");
    const minStock = validateStockNumber(row.minStock, row.unit, "El stock mínimo");
    const product: Product = {
      id: ++state.counters.product,
      barcode,
      name: row.name.trim(),
      description: row.description.trim(),
      stock,
      min_stock: minStock,
      price: round2(row.price),
      status: 1,
      expiration_date: row.expiration,
      created_at: now,
      updated_at: now,
      track_stock: true,
      allow_custom_price: false,
      sale_unit: row.unit,
    };
    state.products.push(product);
    syncNotificationForProduct(state, product, now);
    imported += 1;
  }

  if (imported > 0) persist(state);
  return {
    ok: true,
    total: preview.rows.length,
    imported,
    skipped: preview.rows.length - imported,
    errors,
  };
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function stripUser(user: MockUserRecord): AppUser {
  return {
    id: user.id,
    username: user.username,
    email: user.email,
    role: user.role,
    status: user.status,
    created_at: user.created_at,
  };
}

function stripRegistration(
  registration: MockRegistrationRecord,
): PendingRegistration {
  return {
    id: registration.id,
    username: registration.username,
    email: registration.email,
    created_at: registration.created_at,
  };
}

function isUserRole(value: unknown): value is UserRole {
  return value === "Administrador" || value === "Operador";
}

function validateUsernameInput(value: string): string {
  const username = value.trim();
  if (!username) invalid("Ingresá un nombre de usuario.");
  if (username.length < 3) {
    invalid("El nombre de usuario debe tener al menos 3 caracteres.");
  }
  if (username.length > 50) invalid("El nombre de usuario es demasiado largo.");
  return username;
}

function validateEmailInput(value: string): string {
  const email = value.trim();
  if (!email) invalid("Ingresá un correo electrónico.");
  if (!EMAIL_RE.test(email)) invalid("Ingresá un correo electrónico válido.");
  return email;
}

function validatePasswordInput(value: string): string {
  if (!value || value.length < 6) {
    invalid("La contraseña debe tener al menos 6 caracteres.");
  }
  return value;
}

export function listUsers(): { data: AppUser[] } {
  const state = loadState();
  return {
    data: [...state.users].sort((a, b) => a.id - b.id).map(stripUser),
  };
}

export function createUser(input: UserInput): AppUser {
  const state = cloneState();
  const username = validateUsernameInput(input.username);
  const email = validateEmailInput(input.email);
  if (!isUserRole(input.role)) invalid("El rol seleccionado no es válido.");
  const password = validatePasswordInput(input.password ?? "");
  if (
    state.users.some(
      (user) => user.username.toLowerCase() === username.toLowerCase(),
    )
  ) {
    invalid("Este usuario ya existe.", 409);
  }
  if (
    state.users.some((user) => user.email.toLowerCase() === email.toLowerCase())
  ) {
    invalid("El correo ya está registrado.", 409);
  }
  const user: MockUserRecord = {
    id: ++state.counters.user,
    username,
    email,
    role: input.role,
    status: input.status === 0 ? 0 : 1,
    created_at: toApiDateTime(new Date()),
    password,
  };
  state.users.push(user);
  persist(state);
  return stripUser(user);
}

export function updateUser(
  id: number,
  input: Partial<UserInput>,
): AppUser {
  const state = cloneState();
  const user = state.users.find((item) => item.id === id);
  if (!user) invalid("Usuario no encontrado", 404);

  if (input.username !== undefined) {
    const username = validateUsernameInput(input.username);
    if (
      state.users.some(
        (item) =>
          item.id !== id &&
          item.username.toLowerCase() === username.toLowerCase(),
      )
    ) {
      invalid("Este usuario ya existe.", 409);
    }
    user.username = username;
  }
  if (input.email !== undefined) {
    const email = validateEmailInput(input.email);
    if (
      state.users.some(
        (item) =>
          item.id !== id && item.email.toLowerCase() === email.toLowerCase(),
      )
    ) {
      invalid("El correo ya está registrado.", 409);
    }
    user.email = email;
  }
  if (input.role !== undefined) {
    if (!isUserRole(input.role)) invalid("El rol seleccionado no es válido.");
    user.role = input.role;
  }
  if (input.status !== undefined) {
    user.status = input.status === 0 ? 0 : 1;
  }
  if (input.password) {
    user.password = validatePasswordInput(input.password);
  }
  persist(state);
  return stripUser(user);
}

export function deleteUser(id: number): BasicResult {
  const state = cloneState();
  const index = state.users.findIndex((item) => item.id === id);
  if (index === -1) invalid("Usuario no encontrado", 404);
  if (id === state.profile.id) {
    invalid("No podés eliminar tu propio usuario.");
  }
  state.users.splice(index, 1);
  persist(state);
  return { ok: true, message: "Usuario eliminado correctamente." };
}

export function resetUserPassword(
  id: number,
  password: string,
): BasicResult {
  const state = cloneState();
  const user = state.users.find((item) => item.id === id);
  if (!user) invalid("Usuario no encontrado", 404);
  user.password = validatePasswordInput(password);
  persist(state);
  return {
    ok: true,
    message: `Contraseña de ${user.username} actualizada correctamente.`,
  };
}

export function listPendingRegistrations(): { data: PendingRegistration[] } {
  const state = loadState();
  return {
    data: [...state.registrations]
      .sort((a, b) => b.id - a.id)
      .map(stripRegistration),
  };
}

export function submitRegistration(input: RegistrationInput): BasicResult {
  const state = cloneState();
  const username = validateUsernameInput(input.username);
  const email = validateEmailInput(input.email);
  const password = validatePasswordInput(input.password);
  if (input.confirm_password !== input.password) {
    invalid("Las contraseñas no coinciden.");
  }
  if (
    state.users.some(
      (user) => user.username.toLowerCase() === username.toLowerCase(),
    )
  ) {
    invalid("Este usuario ya existe.", 409);
  }
  if (
    state.users.some((user) => user.email.toLowerCase() === email.toLowerCase())
  ) {
    invalid("El correo ya está registrado.", 409);
  }
  if (
    state.registrations.some(
      (registration) =>
        registration.username.toLowerCase() === username.toLowerCase(),
    )
  ) {
    invalid("Ya existe una solicitud pendiente con ese usuario.", 409);
  }
  if (
    state.registrations.some(
      (registration) =>
        registration.email.toLowerCase() === email.toLowerCase(),
    )
  ) {
    invalid("Ya existe una solicitud pendiente con ese correo.", 409);
  }
  state.registrations.push({
    id: ++state.counters.registration,
    username,
    email,
    created_at: toApiDateTime(new Date()),
    password,
    role: "Operador",
  });
  persist(state);
  return {
    ok: true,
    message:
      "Solicitud enviada. Un administrador debe aprobar tu cuenta antes de que puedas iniciar sesión.",
  };
}

export function approvePendingRegistration(id: number): AppUser {
  const state = cloneState();
  const index = state.registrations.findIndex((item) => item.id === id);
  if (index === -1) invalid("Solicitud no encontrada", 404);
  const registration = state.registrations[index];
  if (
    state.users.some(
      (user) =>
        user.username.toLowerCase() === registration.username.toLowerCase(),
    )
  ) {
    invalid("Ya existe un usuario con ese nombre.");
  }
  if (
    state.users.some(
      (user) =>
        user.email.toLowerCase() === registration.email.toLowerCase(),
    )
  ) {
    invalid("Ya existe un usuario con ese correo.");
  }
  const user: MockUserRecord = {
    id: ++state.counters.user,
    username: registration.username,
    email: registration.email,
    role: registration.role ?? "Operador",
    status: 1,
    created_at: toApiDateTime(new Date()),
    password: registration.password || "stockly123",
  };
  state.users.push(user);
  state.registrations.splice(index, 1);
  persist(state);
  return stripUser(user);
}

export function rejectPendingRegistration(id: number): BasicResult {
  const state = cloneState();
  const index = state.registrations.findIndex((item) => item.id === id);
  if (index === -1) invalid("Solicitud no encontrada", 404);
  state.registrations.splice(index, 1);
  persist(state);
  return { ok: true, message: "Solicitud rechazada." };
}

export function login(input: LoginInput): LoginResult {
  const identifier = input.username.trim().toLowerCase();
  const state = loadState();
  const user = state.users.find(
    (item) =>
      item.username.toLowerCase() === identifier ||
      item.email.toLowerCase() === identifier,
  );
  if (!user || user.password !== input.password || user.status === 0) {
    invalid("Credenciales inválidas.", 401);
  }
  return { ok: true, user: stripUser(user) };
}

export function requestPasswordReset(emailInput: string): BasicResult {
  validateEmailInput(emailInput);
  return {
    ok: true,
    message:
      "Si el correo está registrado, vas a recibir un código para restablecer tu contraseña.",
  };
}

export function listChangelog(): ChangelogEntry[] {
  return CHANGELOG_SEED.map((entry) => ({
    ...entry,
    items: [...entry.items],
  }));
}

export function getLicenseInfo(): LicenseInfo {
  const state = loadState();
  const key = state.license.key;
  return {
    app_version: APP_VERSION,
    status: key ? "activa" : "demo",
    key,
    plan: key ? "Stockly Pro" : "Demostración",
  };
}

export function saveLicenseKey(keyInput: string): LicenseInfo {
  const state = cloneState();
  const key = keyInput.trim();
  if (!key) invalid("Ingresá una clave de licencia.");
  if (key.length < 8) {
    invalid("La clave de licencia debe tener al menos 8 caracteres.");
  }
  state.license.key = key;
  persist(state);
  return {
    app_version: APP_VERSION,
    status: "activa",
    key,
    plan: "Stockly Pro",
  };
}

export function checkForUpdates(): UpdateCheckResult {
  return {
    current_version: APP_VERSION,
    latest_version: APP_VERSION,
    update_available: false,
    message:
      "Stockly está actualizado. No hay versiones nuevas disponibles.",
    checked_at: toApiDateTime(new Date()),
  };
}

export function exportBackupJson(): string {
  const state = loadState();
  return JSON.stringify(
    {
      app: "stockly",
      format: 1,
      exported_at: toApiDateTime(new Date()),
      data: {
        products: state.products,
        sales: state.sales,
        customers: state.customers,
        customerPayments: state.customerPayments,
        notifications: state.notifications,
        profile: state.profile,
        users: state.users,
        registrations: state.registrations,
        license: state.license,
        counters: state.counters,
      },
    },
    null,
    2,
  );
}

export function restoreBackupJson(jsonText: string): BasicResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    invalid("El archivo no contiene un JSON válido.");
  }
  const record = parsed as Record<string, unknown> | null;
  const rawData =
    record && typeof record === "object" && "data" in record
      ? (record.data as Record<string, unknown> | null)
      : record;
  if (
    !rawData ||
    typeof rawData !== "object" ||
    !Array.isArray(rawData.products) ||
    !Array.isArray(rawData.sales) ||
    !Array.isArray(rawData.customers) ||
    !rawData.profile ||
    !rawData.counters
  ) {
    invalid("El archivo no es un respaldo válido de Stockly.");
  }

  const rawCounters = rawData.counters as Partial<MockState["counters"]>;
  const users = Array.isArray(rawData.users)
    ? (rawData.users as MockUserRecord[])
    : createSeedUsers(toApiDateTime(new Date()));
  const registrations = Array.isArray(rawData.registrations)
    ? (rawData.registrations as MockRegistrationRecord[])
    : [];
  const restored: MockState = {
    version: STORAGE_VERSION,
    products: rawData.products as Product[],
    sales: rawData.sales as Sale[],
    customers: rawData.customers as Customer[],
    customerPayments: Array.isArray(rawData.customerPayments)
      ? (rawData.customerPayments as CustomerPayment[])
      : [],
    notifications: Array.isArray(rawData.notifications)
      ? (rawData.notifications as StockNotification[])
      : [],
    profile: rawData.profile as MockState["profile"],
    users,
    registrations,
    license:
      rawData.license && typeof rawData.license === "object"
        ? (rawData.license as MockLicenseRecord)
        : { key: null },
    counters: {
      product: rawCounters.product ?? (rawData.products as Product[]).length,
      sale: rawCounters.sale ?? (rawData.sales as Sale[]).length,
      customer:
        rawCounters.customer ?? (rawData.customers as Customer[]).length,
      payment: rawCounters.payment ?? 0,
      notification: rawCounters.notification ?? 0,
      user:
        rawCounters.user ??
        users.reduce((max, user) => Math.max(max, user.id), 0),
      registration:
        rawCounters.registration ??
        registrations.reduce((max, item) => Math.max(max, item.id), 0),
    },
  };
  persist(restored);
  return { ok: true, message: "Respaldo restaurado correctamente." };
}

export function resetMockData(): MockState {
  memoryState = createSeedState();
  persist(memoryState);
  return memoryState;
}
