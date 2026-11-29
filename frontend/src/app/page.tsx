"use client";

import { AppShell } from "@/components/AppShell";
import { LoginScreen } from "@/components/LoginScreen";
import { useAuth } from "@/lib/auth";

export default function Home() {
  const { user, loading } = useAuth();

  if (loading) {
    return <div className="loading-center">Cargando sesión PNP…</div>;
  }

  if (!user) return <LoginScreen />;
  return <AppShell />;
}
