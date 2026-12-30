"use client";

import React from "react";
import { useApp } from "@/context/AppContext";
import { LoginScreen } from "@/components/AppShell";
import { AdminPanel } from "@/components/AdminPanel";
import { HotelPanel } from "@/components/HotelPanel";
import { LaundryPanel } from "@/components/LaundryPanel";

export default function HomePage() {
  const { role } = useApp();

  if (!role) {
    return <LoginScreen />;
  }
  if (role === "admin") {
    return <AdminPanel />;
  }
  if (role === "hotel") {
    return <HotelPanel />;
  }
  return <LaundryPanel />;
}
