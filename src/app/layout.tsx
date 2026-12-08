// src/app/layout.tsx — Root Layout global de la aplicación "kpi"
import type { Metadata } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: 'kpi — Inteligencia Comercial Contífico',
  description: 'Plataforma de KPIs comerciales y gestión de visitas',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es">
      <body className="bg-surface-bg text-brand-navy antialiased">{children}</body>
    </html>
  )
}
