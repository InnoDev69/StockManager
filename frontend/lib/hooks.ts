"use client";

import { useSyncExternalStore } from "react";
import useSWR from "swr";
import {
  getCustomerHistory,
  getDataVersion,
  getProduct,
  getProfile,
  getSale,
  listCustomers,
  listNotifications,
  listProducts,
  listSales,
  subscribeToDataVersion,
} from "@/lib/api";
import type { ProductQuery, SaleQuery } from "@/lib/types";

export function useDataVersion(): number {
  return useSyncExternalStore(subscribeToDataVersion, getDataVersion, () => 0);
}

export function useProducts(query: ProductQuery = {}) {
  const version = useDataVersion();
  return useSWR(["products", version, query], () => listProducts(query));
}

export function useProduct(id: number | null | undefined) {
  const version = useDataVersion();
  return useSWR(
    id != null && Number.isFinite(id) ? ["product", version, id] : null,
    () => getProduct(id as number),
  );
}

export function useSales(query: SaleQuery | null = {}) {
  const version = useDataVersion();
  return useSWR(
    query === null ? null : ["sales", version, query],
    () => listSales(query ?? {}),
  );
}

export function useSale(id: number | null | undefined) {
  const version = useDataVersion();
  return useSWR(
    id != null && Number.isFinite(id) ? ["sale", version, id] : null,
    () => getSale(id as number),
  );
}

export function useCustomers(search = "") {
  const version = useDataVersion();
  return useSWR(["customers", version, search], () => listCustomers(search));
}

export function useCustomerHistory(customerId: number | null) {
  const version = useDataVersion();
  return useSWR(
    customerId != null ? ["customer-history", version, customerId] : null,
    () => getCustomerHistory(customerId as number),
  );
}

export function useProfile() {
  const version = useDataVersion();
  return useSWR(["profile", version], getProfile);
}

export function useNotifications() {
  const version = useDataVersion();
  return useSWR(["notifications", version], listNotifications);
}
