import type { Metadata } from "next";
import { AuthProvider } from "@/lib/auth";
import { ScreenGuard } from "@/components/ScreenGuard";
import "./globals.css";

export const metadata: Metadata = {
  title: "PNP · Sistema Operativo de Predicción",
  description: "SOP-RF Lima Metropolitana — acceso restringido",
  robots: { index: false, follow: false },
  icons: {
    icon: [{ url: "/icon.svg", type: "image/svg+xml" }],
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es">
      <body>
        <AuthProvider>
          <ScreenGuard>{children}</ScreenGuard>
        </AuthProvider>
      </body>
    </html>
  );
}
