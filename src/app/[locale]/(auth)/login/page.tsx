"use client";

import { LogOut, User } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef } from "react";
import { toast } from "sonner";

import { HEADING, PRIMARY, SECONDARY } from "@/components/commerce/storefront-styles";
import { Logo } from "@/components/brand/logo";
import { GoogleSignInButton, useAuth } from "@/lib/auth/google";
import { useI18n } from "@/lib/i18n/provider";

/** Only allow redirects back into this site (no open redirect). */
function safeNext(raw: string | null, fallback: string) {
  return raw && raw.startsWith("/") && !raw.startsWith("//") ? raw : fallback;
}

export default function LoginPage() {
  const { href, locale, t } = useI18n();
  const { user, hydrated, signOut } = useAuth();
  const router = useRouter();

  const onSignedIn = useCallback(() => {
    toast.success(t("account.welcome"));
    // Read ?next= at click time rather than with useSearchParams, which would
    // need a Suspense boundary in a static export.
    const next = new URLSearchParams(window.location.search).get("next");
    router.replace(safeNext(next, href("/profile/")));
  }, [router, href, t]);

  // Already signed in (e.g. the account icon was clicked): go to the profile
  // instead of showing the sign-in page. Skipped right after a fresh sign-in,
  // which onSignedIn redirects to ?next= itself.
  const justSignedIn = useRef(false);
  useEffect(() => {
    if (hydrated && user && !justSignedIn.current) router.replace(href("/profile/"));
  }, [hydrated, user, router, href]);

  return (
    <div className="mx-auto w-full max-w-md px-5 py-12">
      <div className="space-y-8 text-start">
        <div className="flex">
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
                className="size-16 object-cover grayscale"
              />
            )}
            <div>
              <p className="text-base font-bold text-foreground">{user.name}</p>
              <p className="text-sm text-muted-foreground wrap-anywhere">
                <bdi>{user.email}</bdi>
              </p>
            </div>
            <div className="space-y-3">
            <Link
              href={href("/profile")}
              className={PRIMARY}
            >
              <User className="w-4 h-4" />
              {t("account.profile")}
            </Link>
            <button
              onClick={() => {
                signOut();
                toast.success(t("account.signedOut"));
              }}
              className={`${SECONDARY} w-full cursor-pointer`}
            >
              <LogOut className="w-4 h-4 rtl:rotate-180" />
              {t("account.signOut")}
            </button>
            </div>
          </div>
        ) : (
          <div className="space-y-5">
            <div className="space-y-3">
              <h1 className={HEADING}>
                {t("account.signIn")}
              </h1>
              <p className="text-sm text-muted-foreground leading-relaxed">
                {t("account.loginLead")}
              </p>
            </div>
            <div className="flex">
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
