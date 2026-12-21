import type { Metadata } from "next";
import { ChangelogView } from "@/components/changelog/changelog-view";

export const metadata: Metadata = {
  title: "Novedades",
  description: "Cambios y mejoras de Stockly, versión por versión.",
};

export default function ChangelogPage() {
  return <ChangelogView />;
}
