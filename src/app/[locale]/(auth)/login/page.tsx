"use client";

import { LogOut, User } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef } from "react";
import { toast } from "sonner";

import { Logo } from "@/components/brand/logo";
import { GoogleSignInButton, useAuth } from "@/lib/auth/google";
import { useI18n } from "@/lib/i18n/provider";

/** Only allow redirects back into this site (no open redirect). */
function safeNext(raw: string | null, fallback: string) {
  return raw && raw.startsWith("/") && !raw.startsWith("//") ? raw : fallback;
}

export default function LoginPage() {
  const { href, locale } = useI18n();
  const { user, hydrated, signOut } = useAuth();
  const router = useRouter();

  const tr = (ku: string, ar: string, en: string) =>
    locale === "ku" ? ku : locale === "ar" ? ar : en;

  const onSignedIn = useCallback(() => {
    toast.success(
      locale === "ku" ? "بەخێربێیت!" : locale === "ar" ? "مرحباً بك!" : "Welcome!",
    );
    // Read ?next= at click time rather than with useSearchParams, which would
    // need a Suspense boundary in a static export.
    const next = new URLSearchParams(window.location.search).get("next");
    router.replace(safeNext(next, href("/profile/")));
  }, [router, href, locale]);

  // Already signed in (e.g. the account icon was clicked): go to the profile
  // instead of showing the sign-in page. Skipped right after a fresh sign-in,
  // which onSignedIn redirects to ?next= itself.
  const justSignedIn = useRef(false);
  useEffect(() => {
    if (hydrated && user && !justSignedIn.current) router.replace(href("/profile/"));
  }, [hydrated, user, router, href]);

  return (
    <div className="max-w-md mx-auto px-4 py-12">
      <div className="rounded-3xl border border-border bg-card p-8 text-center space-y-6 shadow-xs">
        <div className="flex justify-center">
          <Logo variant="wordmark" className="h-10 w-36" />
        </div>

        {!hydrated ? (
          <div className="h-24" />
        ) : user ? (
          <div className="space-y-4">
            {user.picture && (
              <Image
                src={user.picture}
                alt=""
                width={64}
                height={64}
                referrerPolicy="no-referrer"
                className="w-16 h-16 rounded-full mx-auto"
              />
            )}
            <div>
              <p className="text-base font-bold text-foreground">{user.name}</p>
              <p className="text-xs text-muted-foreground" dir="ltr">
                {user.email}
              </p>
            </div>
            <div className="flex flex-wrap justify-center gap-2">
            <Link
              href={href("/profile")}
              className="h-11 px-6 rounded-full bg-primary text-primary-foreground text-sm font-semibold inline-flex items-center gap-2 hover:opacity-90 transition-opacity"
            >
              <User className="w-4 h-4" />
              {tr("پرۆفایلەکەم", "ملفي الشخصي", "My profile")}
            </Link>
            <button
              onClick={() => {
                signOut();
                toast.success(tr("چوویتە دەرەوە", "تم تسجيل الخروج", "Signed out"));
              }}
              className="h-11 px-6 rounded-full border border-border text-sm font-semibold inline-flex items-center gap-2 hover:bg-secondary transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4 rtl:rotate-180" />
              {tr("چوونەدەرەوە", "تسجيل الخروج", "Sign out")}
            </button>
            </div>
          </div>
        ) : (
          <div className="space-y-5">
            <div className="space-y-1.5">
              <h1 className="text-xl font-extrabold text-foreground">
                {tr("چوونەژوورەوە", "تسجيل الدخول", "Sign in")}
              </h1>
              <p className="text-xs text-muted-foreground leading-relaxed">
                {tr(
                  "بە هەژماری جیمەیڵەکەت بچۆ ژوورەوە بۆ زیادکردنی پێڵاو بۆ سەبەتە.",
                  "سجّل الدخول بحساب Gmail لإضافة الأحذية إلى سلتك.",
                  "Sign in with your Gmail account to add pairs to your cart.",
                )}
              </p>
            </div>
            <div className="flex justify-center">
              <GoogleSignInButton
                locale={locale}
                onSignedIn={() => {
                  justSignedIn.current = true;
                  onSignedIn();
                }}
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
