import { AuthBackButton } from "@/components/layout/auth-back-button";

/**
 * Sign-in pages: no header, footer or bottom nav — just a back button, so the
 * shopper stays focused on signing in.
 */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <div className="p-4">
        <AuthBackButton />
      </div>
      <main className="flex-1 flex items-center justify-center pb-16">
        <div className="w-full">{children}</div>
      </main>
    </div>
  );
}
