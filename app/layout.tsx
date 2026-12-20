import type { Metadata, Viewport } from "next"
import { Geist, Geist_Mono } from "next/font/google"
import { AppShell } from "@/components/app-shell"
import { Toaster } from "@/components/ui/sonner"
import { StocklyProvider } from "@/lib/store"
import "./globals.css"

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
})

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
})

export const metadata: Metadata = {
  title: {
    default: "Stockly · Punto de venta e inventario",
    template: "%s · Stockly",
  },
  description:
    "Stockly: demo interactiva de punto de venta, inventario, fiados y reportes para tu negocio.",
}

export const viewport: Viewport = {
  themeColor: "#0c1016",
  colorScheme: "dark",
  userScalable: true,
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="es" className={`dark ${geistSans.variable} ${geistMono.variable}`}>
      <body className="bg-background font-sans text-foreground">
        <StocklyProvider>
          <AppShell>{children}</AppShell>
        </StocklyProvider>
        <Toaster position="top-center" closeButton />
      </body>
    </html>
  )
}
