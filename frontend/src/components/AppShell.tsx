// frontend/src/components/AppShell.tsx
"use client";

import React, { useState } from "react";
import Navbar from "./Navbar";
import Sidebar, { type SidebarNavItem } from "./Sidebar";

interface AppShellProps {
  sidebarTitle?: string;
  sidebarSubtitle?: string;
  navItems: SidebarNavItem[];
  hideSidebar?: boolean;
  children: React.ReactNode;
}

export default function AppShell({
  sidebarTitle,
  sidebarSubtitle,
  navItems,
  hideSidebar = false,
  children,
}: AppShellProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col">
      <Navbar
        onOpenMobileMenu={hideSidebar ? undefined : () => setMobileOpen(true)}
      />
      <div className="flex flex-1">
        {!hideSidebar && (
          <Sidebar
            title={sidebarTitle}
            subtitle={sidebarSubtitle}
            items={navItems}
            mobileOpen={mobileOpen}
            onCloseMobile={() => setMobileOpen(false)}
          />
        )}
        <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto w-full">
          {children}
        </main>
      </div>
    </div>
  );
}

