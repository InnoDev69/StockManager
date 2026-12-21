import type { Metadata } from "next";
import { AuthShell } from "@/components/auth/auth-shell";
import { ResetPasswordForm } from "@/components/auth/reset-password-form";

export const metadata: Metadata = {
  title: "Recuperar contraseña",
  description:
    "Solicitá un código de recuperación para restablecer la contraseña de tu cuenta de Stockly.",
};

export default function ResetPasswordPage() {
  return (
    <AuthShell
      title="Recuperar contraseña"
      description="Ingresá tu correo electrónico y te enviaremos un código para restablecer tu contraseña."
    >
      <ResetPasswordForm />
    </AuthShell>
  );
}
