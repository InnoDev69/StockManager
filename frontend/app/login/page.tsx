import type { Metadata } from "next";
import Link from "next/link";
import { AuthShell } from "@/components/auth/auth-shell";
import { LoginForm } from "@/components/auth/login-form";

export const metadata: Metadata = {
  title: "Iniciar sesión",
  description:
    "Ingresá a Stockly con tu usuario o correo electrónico, o explorá la aplicación en modo demo.",
};

export default function LoginPage() {
  return (
    <AuthShell
      title="Iniciar sesión"
      description="Ingresá con tu usuario o correo para continuar."
      footer={
        <>
          ¿No tenés cuenta?{" "}
          <Link
            href="/register"
            className="rounded-sm font-medium text-brand underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
          >
            Solicitar cuenta
          </Link>
        </>
      }
    >
      <LoginForm />
    </AuthShell>
  );
}
