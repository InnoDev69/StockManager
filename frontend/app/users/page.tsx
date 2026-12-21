import type { Metadata } from "next";
import { UsersView } from "@/components/users/users-view";

export const metadata: Metadata = {
  title: "Administración de usuarios",
  description:
    "Aprobá solicitudes de cuenta y administrá los usuarios, roles y contraseñas de Stockly.",
};

export default function UsersPage() {
  return <UsersView />;
}
