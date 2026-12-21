import type { Metadata } from "next";
import Link from "next/link";
import { AuthShell } from "@/components/auth/auth-shell";
import { RegisterForm } from "@/components/auth/register-form";

export const metadata: Metadata = {
  title: "Solicitar cuenta",
  description:
    "Solicitá una cuenta de Stockly. Un administrador debe aprobar la solicitud antes de que puedas ingresar.",
};

export default function RegisterPage() {
  return (
    <AuthShell
      title="Solicitar cuenta"
      description="Completá tus datos para pedir acceso a Stockly."
      footer={
        <>
          ¿Ya tenés cuenta?{" "}
          <Link
            href="/login"
            className="rounded-sm font-medium text-brand underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
          >
            Volver al inicio de sesión
          </Link>
        </>
      }
    >
      <RegisterForm />
    </AuthShell>
  );
}
