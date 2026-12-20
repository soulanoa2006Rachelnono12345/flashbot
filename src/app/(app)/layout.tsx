import { AppHeader } from "@/components/app-header";
import { BottomNav } from "@/components/bottom-nav";

export const dynamic = "force-dynamic";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative z-10 min-h-dvh">
      <AppHeader />
      <main className="mx-auto max-w-xl px-4 pb-32 pt-4">{children}</main>
      <BottomNav />
    </div>
  );
}
