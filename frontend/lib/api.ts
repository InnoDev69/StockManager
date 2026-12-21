import { ApiError } from "@/lib/api-error";
import { nextGeneratedBarcode } from "@/lib/barcode";
import { round3, toApiDateTime, todayDateInput } from "@/lib/format";
import * as mockDb from "@/lib/mock-db";
import { APP_VERSION } from "@/lib/version";
import type {
  AppUser,
  BasicResult,
  ChangePasswordInput,
  ChangelogEntry,
  CreateSaleResult,
  CsvImportResult,
  Customer,
  CustomerHistory,
  CustomerInput,
  LicenseInfo,
  LoginInput,
  LoginResult,
  Paginated,
  PendingRegistration,
  Product,
  ProductInput,
  ProductQuery,
  Profile,
  RegistrationInput,
  Sale,
  SaleInput,
  SaleQuery,
  StockNotification,
  UpdateCheckResult,
  UpdateCustomerInput,
  UpdateProfileInput,
  UserInput,
  UserRole,
} from "@/lib/types";

export * from "@/lib/types";
export { ApiError, getApiErrorMessage } from "@/lib/api-error";
export { APP_VERSION } from "@/lib/version";

/**
 * Adapter único entre la UI y el backend.
 * Con USE_MOCK = true todo se resuelve contra localStorage para que la demo
 * funcione sin Flask. Con USE_MOCK = false se llama al backend REST real.
 */
export const USE_MOCK = true;
export const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? "";

let dataVersion = 0;
const listeners = new Set<() => void>();

export function subscribeToDataVersion(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getDataVersion(): number {
  return dataVersion;
}

function notifyDataChanged(): void {
  dataVersion += 1;
  listeners.forEach((listener) => listener());
}

function endpoint(path: string): string {
  const base = API_BASE_URL.replace(/\/$/, "");
  return `${base}${path}`;
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(endpoint(path), {
      ...init,
      credentials: "same-origin",
      headers: {
        Accept: "application/json",
        ...(init.body ? { "Content-Type": "application/json" } : {}),
        ...init.headers,
      },
    });
  } catch {
    throw new ApiError("No se pudo conectar con el servidor. Intentá nuevamente.");
  }

  const text = await response.text();
  let payload: unknown = null;
  if (text) {
    try {
      payload = JSON.parse(text);
    } catch {
      payload = null;
    }
  }

  if (!response.ok) {
    const record = payload as Record<string, unknown> | null;
    const message =
      record && typeof record.error === "string"
        ? record.error
        : "Ocurrió un error al comunicarse con el servidor.";
    const code = record && typeof record.code === "string" ? record.code : undefined;
    throw new ApiError(message, response.status, code);
  }

  return payload as T;
}

function jsonBody(value: unknown): string {
  return JSON.stringify(value);
}

function buildQuery(params: Record<string, string | number | undefined | null>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== "") {
      search.set(key, String(value));
    }
  }
  const query = search.toString();
  return query ? `?${query}` : "";
}

export async function listProducts(query: ProductQuery = {}): Promise<Paginated<Product>> {
  if (USE_MOCK) return mockDb.listProducts(query);
  return request<Paginated<Product>>(
    `/api/products${buildQuery({
      search: query.search,
      view_mode: query.view_mode,
      sort: query.sort,
      order: query.order,
      page: query.page,
      limit: query.limit,
    })}`,
  );
}

export async function getProduct(id: number): Promise<Product> {
  if (USE_MOCK) return mockDb.getProduct(id);
  return request<Product>(`/api/products/${id}`);
}

function productToInput(product: Product): ProductInput {
  return {
    name: product.name,
    description: product.description,
    barcode: product.barcode,
    price: product.price,
    stock: product.stock,
    min_stock: product.min_stock,
    sale_unit: product.sale_unit,
    expiration_date: product.expiration_date,
  };
}

export async function getProductByBarcode(barcode: string): Promise<Product | null> {
  const code = barcode.trim();
  if (!code) return null;
  if (USE_MOCK) return mockDb.getProductByBarcode(code);
  const list = await listProducts({ search: code, limit: 50 });
  const lower = code.toLowerCase();
  return (
    list.data.find((product) => product.barcode.trim().toLowerCase() === lower) ??
    null
  );
}

export async function previewNextBarcode(): Promise<string> {
  if (USE_MOCK) return mockDb.previewNextBarcode();
  const list = await listProducts({ limit: 250 });
  return nextGeneratedBarcode(list.data.map((product) => product.barcode));
}

export async function updateProductBarcode(
  id: number,
  barcode: string,
): Promise<Product> {
  if (USE_MOCK) {
    const product = mockDb.updateProductBarcode(id, barcode);
    notifyDataChanged();
    return product;
  }
  const current = await getProduct(id);
  const trimmed = barcode.trim();
  return updateProduct(id, {
    ...productToInput(current),
    barcode: trimmed || current.barcode,
  });
}

export async function adjustProductStock(
  productId: number,
  delta: number,
): Promise<Product> {
  if (USE_MOCK) {
    const product = mockDb.adjustProductStock(productId, delta);
    notifyDataChanged();
    return product;
  }
  const current = await getProduct(productId);
  const nextStock = round3(current.stock + delta);
  if (nextStock < -0.0000001) {
    throw new ApiError("El stock no puede quedar negativo.");
  }
  return updateProduct(productId, {
    ...productToInput(current),
    stock: Math.max(0, nextStock),
  });
}

export async function createProduct(input: ProductInput): Promise<Product> {
  if (USE_MOCK) {
    const product = mockDb.createProduct(input);
    notifyDataChanged();
    return product;
  }
  await request<BasicResult>("/api/products", {
    method: "POST",
    body: jsonBody(input),
  });
  const lookup = input.barcode.trim() || input.name.trim();
  const list = await request<Paginated<Product>>(
    `/api/products${buildQuery({ search: lookup, limit: 10 })}`,
  );
  const created = list.data.find(
    (p) => p.name === input.name && (!input.barcode.trim() || p.barcode === input.barcode.trim()),
  );
  if (!created) {
    throw new ApiError("El producto se creó, pero no se pudo recuperar su detalle.");
  }
  notifyDataChanged();
  return created;
}

export async function updateProduct(id: number, input: ProductInput): Promise<Product> {
  if (USE_MOCK) {
    const product = mockDb.updateProduct(id, input);
    notifyDataChanged();
    return product;
  }
  await request<BasicResult>(`/api/products/${id}`, {
    method: "PUT",
    body: jsonBody(input),
  });
  notifyDataChanged();
  return request<Product>(`/api/products/${id}`);
}

export async function listSales(query: SaleQuery = {}): Promise<Paginated<Sale>> {
  if (USE_MOCK) return mockDb.listSales(query);
  return request<Paginated<Sale>>(
    `/api/sales${buildQuery({
      from: query.from,
      to: query.to,
      product: query.product,
      page: query.page,
      limit: query.limit,
    })}`,
  );
}

export async function getSale(id: number): Promise<Sale> {
  if (USE_MOCK) return mockDb.getSale(id);
  return request<Sale>(`/api/sales/${id}`);
}

export async function createSale(input: SaleInput): Promise<CreateSaleResult> {
  if (USE_MOCK) {
    const result = mockDb.createSale(input);
    notifyDataChanged();
    return result;
  }
  const result = await request<CreateSaleResult>("/api/sales/bulk", {
    method: "POST",
    body: jsonBody(input),
  });
  notifyDataChanged();
  return result;
}

export async function updateSale(id: number, input: SaleInput): Promise<Sale> {
  if (USE_MOCK) {
    const sale = mockDb.updateSale(id, input);
    notifyDataChanged();
    return sale;
  }
  const result = await request<Sale | { ok?: boolean; sale?: Sale }>(`/api/sales/${id}`, {
    method: "PUT",
    body: jsonBody(input),
  });
  notifyDataChanged();
  if (result && typeof result === "object" && "sale" in result && result.sale) {
    return result.sale;
  }
  return result as Sale;
}

export async function listCustomers(search?: string): Promise<{ data: Customer[] }> {
  if (USE_MOCK) return mockDb.listCustomers(search);
  return request<{ data: Customer[] }>(`/api/customers${buildQuery({ q: search })}`);
}

export async function createCustomer(
  input: CustomerInput,
): Promise<{ ok: true; customer_id: number }> {
  if (USE_MOCK) {
    const result = mockDb.createCustomer(input);
    notifyDataChanged();
    return result;
  }
  const result = await request<{ ok: true; customer_id: number }>("/api/customers", {
    method: "POST",
    body: jsonBody(input),
  });
  notifyDataChanged();
  return result;
}

export async function updateCustomer(
  id: number,
  input: UpdateCustomerInput,
): Promise<Customer> {
  if (USE_MOCK) {
    const customer = mockDb.updateCustomer(id, input);
    notifyDataChanged();
    return customer;
  }
  const result = await request<Customer | { customer?: Customer }>(
    `/api/customers/${id}`,
    {
      method: "PUT",
      body: jsonBody(input),
    },
  );
  notifyDataChanged();
  if (result && typeof result === "object" && "customer" in result && result.customer) {
    return result.customer;
  }
  if (result && typeof result === "object" && "id" in result) {
    return result as Customer;
  }
  const list = await listCustomers();
  const updated = list.data.find((customer) => customer.id === id);
  if (!updated) {
    throw new ApiError(
      "El cliente se actualizó, pero no se pudo recuperar su detalle.",
    );
  }
  return updated;
}

export async function getCustomerHistory(
  customerId: number,
): Promise<CustomerHistory> {
  if (USE_MOCK) return mockDb.getCustomerHistory(customerId);
  return request<CustomerHistory>(`/api/customers/${customerId}/history`);
}

export async function registerCustomerPayment(
  customerId: number,
  amount: number,
  note?: string,
): Promise<BasicResult> {
  if (USE_MOCK) {
    const result = mockDb.registerCustomerPayment(customerId, amount, note);
    notifyDataChanged();
    return result;
  }
  const result = await request<BasicResult>(`/api/customers/${customerId}/payments`, {
    method: "POST",
    body: jsonBody({ amount, note }),
  });
  notifyDataChanged();
  return result;
}

export async function getProfile(): Promise<Profile> {
  if (USE_MOCK) return mockDb.getProfile();
  return request<Profile>("/api/settings/profile");
}

export async function updateProfile(input: UpdateProfileInput): Promise<BasicResult> {
  if (USE_MOCK) {
    const result = mockDb.updateProfile(input);
    notifyDataChanged();
    return result;
  }
  const result = await request<BasicResult>("/api/settings/profile", {
    method: "PUT",
    body: jsonBody(input),
  });
  notifyDataChanged();
  return result;
}

export async function changePassword(input: ChangePasswordInput): Promise<BasicResult> {
  if (USE_MOCK) return mockDb.changePassword(input);
  return request<BasicResult>("/api/settings/password", {
    method: "PUT",
    body: jsonBody(input),
  });
}

export async function listNotifications(): Promise<{ data: StockNotification[] }> {
  if (USE_MOCK) return mockDb.listNotifications();
  return request<{ data: StockNotification[] }>("/api/notifications");
}

export async function markNotificationRead(
  id: number,
  read: boolean,
): Promise<StockNotification> {
  if (USE_MOCK) {
    const notification = mockDb.markNotificationRead(id, read);
    notifyDataChanged();
    return notification;
  }
  const result = await request<StockNotification>(`/api/notifications/${id}/read`, {
    method: "PUT",
    body: jsonBody({ read }),
  });
  notifyDataChanged();
  return result;
}

export async function markAllNotificationsRead(): Promise<BasicResult> {
  if (USE_MOCK) {
    const result = mockDb.markAllNotificationsRead();
    notifyDataChanged();
    return result;
  }
  const result = await request<BasicResult>("/api/notifications/read-all", {
    method: "PUT",
  });
  notifyDataChanged();
  return result;
}

export async function resolveNotification(id: number): Promise<StockNotification> {
  if (USE_MOCK) {
    const notification = mockDb.resolveNotification(id);
    notifyDataChanged();
    return notification;
  }
  const result = await request<StockNotification>(`/api/notifications/${id}/resolve`, {
    method: "PUT",
  });
  notifyDataChanged();
  return result;
}

export async function exportProductsCsv(): Promise<string> {
  if (USE_MOCK) return mockDb.exportProductsCsv();
  let response: Response;
  try {
    response = await fetch(endpoint("/api/products/export"), {
      credentials: "same-origin",
      headers: { Accept: "text/csv" },
    });
  } catch {
    throw new ApiError("No se pudo conectar con el servidor. Intentá nuevamente.");
  }
  if (!response.ok) {
    throw new ApiError("No se pudo exportar el inventario.");
  }
  return response.text();
}

export async function importProductsCsv(csvText: string): Promise<CsvImportResult> {
  if (USE_MOCK) {
    const result = mockDb.importProductsCsv(csvText);
    if (result.imported > 0) notifyDataChanged();
    return result;
  }
  const result = await request<CsvImportResult>("/api/products/import", {
    method: "POST",
    body: jsonBody({ csv: csvText }),
  });
  notifyDataChanged();
  return result;
}

export async function resetDemoData(): Promise<void> {
  if (!USE_MOCK) {
    throw new ApiError("El restablecimiento solo está disponible en el modo demo.");
  }
  mockDb.resetMockData();
  notifyDataChanged();
}

function toBackendRole(role: UserRole): string {
  return role === "Administrador" ? "admin" : "vendedor";
}

function fromBackendRole(role: unknown): UserRole {
  return role === "admin" || role === "root" ? "Administrador" : "Operador";
}

function normalizeApiUser(record: Record<string, unknown>): AppUser {
  return {
    id: Number(record.id),
    username: String(record.username ?? ""),
    email: String(record.email ?? ""),
    role: fromBackendRole(record.role),
    status: Number(record.status) === 0 ? 0 : 1,
    created_at: String(record.created_at ?? ""),
  };
}

export async function listUsers(): Promise<{ data: AppUser[] }> {
  if (USE_MOCK) return mockDb.listUsers();
  const result = await request<Paginated<Record<string, unknown>>>(
    `/api/users${buildQuery({ page: 1, limit: 100 })}`,
  );
  return { data: (result.data ?? []).map(normalizeApiUser) };
}

async function findUserAfterMutation(
  predicate: (user: AppUser) => boolean,
  message: string,
): Promise<AppUser> {
  const list = await listUsers();
  const found = list.data.find(predicate);
  if (!found) throw new ApiError(message);
  return found;
}

export async function createUser(input: UserInput): Promise<AppUser> {
  if (USE_MOCK) {
    const user = mockDb.createUser(input);
    notifyDataChanged();
    return user;
  }
  await request<BasicResult>("/api/users", {
    method: "POST",
    body: jsonBody({
      username: input.username.trim(),
      email: input.email.trim(),
      password: input.password,
      role: toBackendRole(input.role),
      status: input.status ?? 1,
    }),
  });
  notifyDataChanged();
  const username = input.username.trim().toLowerCase();
  return findUserAfterMutation(
    (user) => user.username.toLowerCase() === username,
    "El usuario se creó, pero no se pudo recuperar su detalle.",
  );
}

export async function updateUser(
  id: number,
  input: Partial<UserInput>,
): Promise<AppUser> {
  if (USE_MOCK) {
    const user = mockDb.updateUser(id, input);
    notifyDataChanged();
    return user;
  }
  const body: Record<string, unknown> = {};
  if (input.username !== undefined) body.username = input.username.trim();
  if (input.email !== undefined) body.email = input.email.trim();
  if (input.role !== undefined) body.role = toBackendRole(input.role);
  if (input.status !== undefined) body.status = input.status;
  if (input.password) body.password = input.password;
  await request<BasicResult>(`/api/users/${id}`, {
    method: "PUT",
    body: jsonBody(body),
  });
  notifyDataChanged();
  return findUserAfterMutation(
    (user) => user.id === id,
    "El usuario se actualizó, pero no se pudo recuperar su detalle.",
  );
}

export async function deleteUser(id: number): Promise<BasicResult> {
  if (USE_MOCK) {
    const result = mockDb.deleteUser(id);
    notifyDataChanged();
    return result;
  }
  const result = await request<BasicResult>(`/api/users/${id}`, {
    method: "DELETE",
  });
  notifyDataChanged();
  return { ok: true, message: result?.message ?? "Usuario eliminado correctamente." };
}

export async function resetUserPassword(
  id: number,
  password: string,
): Promise<BasicResult> {
  if (USE_MOCK) {
    const result = mockDb.resetUserPassword(id, password);
    notifyDataChanged();
    return result;
  }
  const result = await request<BasicResult>(`/api/users/${id}`, {
    method: "PUT",
    body: jsonBody({ password }),
  });
  notifyDataChanged();
  return {
    ok: true,
    message: result?.message ?? "Contraseña actualizada correctamente.",
  };
}

export async function listPendingRegistrations(): Promise<{
  data: PendingRegistration[];
}> {
  if (USE_MOCK) return mockDb.listPendingRegistrations();
  const result = await request<{ data?: Array<Record<string, unknown>> }>(
    "/api/applications?page=1&limit=100",
  );
  return {
    data: (result.data ?? []).map((record) => ({
      id: Number(record.id ?? record.user_id),
      username: String(record.username ?? ""),
      email: String(record.email ?? ""),
      created_at: String(record.created_at ?? ""),
    })),
  };
}

export async function approvePendingRegistration(
  id: number,
  email?: string,
): Promise<AppUser> {
  if (USE_MOCK) {
    const user = mockDb.approvePendingRegistration(id);
    notifyDataChanged();
    return user;
  }
  await request<BasicResult>(`/api/applications/${id}/approve`, {
    method: "POST",
  });
  notifyDataChanged();
  const targetEmail = email?.trim().toLowerCase() ?? "";
  return findUserAfterMutation(
    (user) => targetEmail !== "" && user.email.toLowerCase() === targetEmail,
    "La solicitud se aprobó, pero no se pudo recuperar el usuario creado.",
  );
}

export async function rejectPendingRegistration(id: number): Promise<BasicResult> {
  if (USE_MOCK) {
    const result = mockDb.rejectPendingRegistration(id);
    notifyDataChanged();
    return result;
  }
  await request<BasicResult>(`/api/applications/${id}/reject`, {
    method: "POST",
  });
  notifyDataChanged();
  return { ok: true, message: "Solicitud rechazada." };
}

export async function submitRegistration(
  input: RegistrationInput,
): Promise<BasicResult> {
  if (USE_MOCK) {
    const result = mockDb.submitRegistration(input);
    notifyDataChanged();
    return result;
  }
  const result = await request<{ success?: boolean; message?: string }>(
    "/api/register",
    {
      method: "POST",
      body: jsonBody({
        username: input.username.trim(),
        email: input.email.trim(),
        password: input.password,
      }),
    },
  );
  notifyDataChanged();
  return {
    ok: true,
    message:
      result?.message ??
      "Solicitud enviada. Un administrador debe aprobar tu cuenta antes de que puedas iniciar sesión.",
  };
}

export async function loginUser(input: LoginInput): Promise<LoginResult> {
  if (USE_MOCK) return mockDb.login(input);
  const result = await request<{
    success?: boolean;
    user_id?: number;
    username?: string;
    role?: string;
  }>("/api/login", {
    method: "POST",
    body: jsonBody({
      username: input.username.trim(),
      password: input.password,
    }),
  });
  const username = String(result.username ?? input.username.trim());
  return {
    ok: true,
    user: {
      id: Number(result.user_id ?? 0),
      username,
      email: "",
      role: fromBackendRole(result.role),
      status: 1,
      created_at: "",
    },
  };
}

export async function requestPasswordReset(email: string): Promise<BasicResult> {
  if (USE_MOCK) return mockDb.requestPasswordReset(email);
  const result = await request<{ message?: string }>("/api/users/reset-password", {
    method: "POST",
    body: jsonBody({ email: email.trim() }),
  });
  return {
    ok: true,
    message:
      result?.message ??
      "Si el correo está registrado, vas a recibir un código para restablecer tu contraseña.",
  };
}

export async function listChangelog(): Promise<ChangelogEntry[]> {
  if (USE_MOCK) return mockDb.listChangelog();
  const result = await request<{ changelog?: unknown }>("/api/changelog");
  const raw = typeof result?.changelog === "string" ? result.changelog : "";
  if (!raw) return [];
  const items = raw
    .split(/\r?\n/)
    .map((line) => line.replace(/^[-*#\s]+/, "").trim())
    .filter(Boolean)
    .slice(0, 20);
  return [
    {
      version: APP_VERSION,
      date: todayDateInput(),
      title: `Novedades de la versión ${APP_VERSION}`,
      items,
    },
  ];
}

export async function getLicenseInfo(): Promise<LicenseInfo> {
  if (USE_MOCK) return mockDb.getLicenseInfo();
  const status = await request<{ current_version?: string }>(
    "/api/updates/status",
  );
  return {
    app_version: status?.current_version ?? APP_VERSION,
    status: "demo",
    key: null,
    plan: "Licencia",
  };
}

export async function saveLicenseKey(key: string): Promise<LicenseInfo> {
  if (USE_MOCK) {
    const info = mockDb.saveLicenseKey(key);
    notifyDataChanged();
    return info;
  }
  const result = await request<{ ok?: boolean; message?: string }>(
    "/api/settings/license",
    { method: "PUT", body: jsonBody({ key: key.trim() }) },
  );
  notifyDataChanged();
  return {
    app_version: APP_VERSION,
    status: "activa",
    key: key.trim(),
    plan: result?.message ?? "Stockly Pro",
  };
}

export async function checkForUpdates(): Promise<UpdateCheckResult> {
  if (USE_MOCK) return mockDb.checkForUpdates();
  const result = await request<{
    current_version?: string;
    latest_version?: string | null;
    update_available?: boolean;
    message?: string;
    checked_at?: string;
  }>("/api/updates/check", {
    method: "POST",
    body: jsonBody({ force: true }),
  });
  return {
    current_version: result?.current_version ?? APP_VERSION,
    latest_version: result?.latest_version ?? null,
    update_available: Boolean(result?.update_available),
    message: result?.message ?? "No hay novedades de actualización.",
    checked_at: result?.checked_at ?? toApiDateTime(new Date()),
  };
}

export async function exportBackupJson(): Promise<string> {
  if (USE_MOCK) return mockDb.exportBackupJson();
  let response: Response;
  try {
    response = await fetch(endpoint("/api/settings/backup"), {
      credentials: "same-origin",
      headers: { Accept: "application/json" },
    });
  } catch {
    throw new ApiError("No se pudo conectar con el servidor. Intentá nuevamente.");
  }
  if (!response.ok) {
    throw new ApiError("No se pudo exportar el respaldo.");
  }
  return response.text();
}

export async function restoreBackupJson(payload: string): Promise<BasicResult> {
  if (USE_MOCK) {
    const result = mockDb.restoreBackupJson(payload);
    notifyDataChanged();
    return result;
  }
  const result = await request<BasicResult>("/api/settings/backup/restore", {
    method: "POST",
    body: payload,
  });
  notifyDataChanged();
  return result;
}
