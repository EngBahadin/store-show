"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

import { createPersistedStore, usePersistedStore } from "@/lib/store/persisted";

/**
 * Sign in with Google (Gmail) for a fully static site.
 *
 * There is no server, so this uses Google Identity Services in the browser:
 * Google returns a signed ID token (JWT), we read the profile out of it and keep
 * it in localStorage. That is enough to personalise the shop and gate the cart,
 * but the token is NOT verified here — if you ever add a backend (orders,
 * payments), send `credential` to it and verify it there.
 *
 * Setup: create an OAuth "Web application" client in Google Cloud Console,
 * add your site origin(s) (e.g. http://localhost:3000) to "Authorized
 * JavaScript origins", and put the client id in `.env.local`:
 *   NEXT_PUBLIC_GOOGLE_CLIENT_ID=xxxx.apps.googleusercontent.com
 */
export const GOOGLE_CLIENT_ID = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ?? "";

export type AuthUser = {
  sub: string;
  email: string;
  name: string;
  picture?: string;
  /** Expiry of the Google ID token, ms since epoch. */
  exp: number;
};

type AuthState = { user: AuthUser | null };

const store = createPersistedStore<AuthState>({
  key: "raven.auth",
  version: 1,
  initial: { user: null },
  parse: (payload) => {
    const u = payload.user as AuthUser | null | undefined;
    if (!u) return { user: null };
    if (typeof u.email !== "string" || typeof u.sub !== "string") return null;
    return { user: u };
  },
});

/* ---------------------------------------------- Google Identity Services */

type CredentialResponse = { credential: string };

type GoogleId = {
  initialize: (config: {
    client_id: string;
    callback: (response: CredentialResponse) => void;
    auto_select?: boolean;
    ux_mode?: "popup" | "redirect";
  }) => void;
  renderButton: (parent: HTMLElement, options: Record<string, unknown>) => void;
  disableAutoSelect: () => void;
};

declare global {
  interface Window {
    google?: { accounts: { id: GoogleId } };
  }
}

const GSI_SRC = "https://accounts.google.com/gsi/client";
let gsiPromise: Promise<GoogleId> | null = null;

function loadGsi(): Promise<GoogleId> {
  if (window.google?.accounts?.id) return Promise.resolve(window.google.accounts.id);
  if (gsiPromise) return gsiPromise;
  gsiPromise = new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = GSI_SRC;
    script.async = true;
    script.defer = true;
    script.onload = () =>
      window.google?.accounts?.id
        ? resolve(window.google.accounts.id)
        : reject(new Error("Google Identity Services failed to load"));
    script.onerror = () => {
      gsiPromise = null;
      reject(new Error("Google Identity Services failed to load"));
    };
    document.head.appendChild(script);
  });
  return gsiPromise;
}

/** Decodes the (base64url) payload of a JWT. Does not verify the signature. */
function decodeJwt(token: string): Record<string, unknown> | null {
  try {
    const part = token.split(".")[1];
    const base64 = part.replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
    const bytes = Uint8Array.from(atob(padded), (c) => c.charCodeAt(0));
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    return null;
  }
}

function userFromCredential(credential: string): AuthUser | null {
  const p = decodeJwt(credential);
  if (!p || typeof p.email !== "string" || typeof p.sub !== "string") return null;
  if (p.email_verified === false) return null;
  return {
    sub: p.sub,
    email: p.email,
    name: typeof p.name === "string" ? p.name : p.email,
    picture: typeof p.picture === "string" ? p.picture : undefined,
    exp: typeof p.exp === "number" ? p.exp * 1000 : Date.now() + 3600_000,
  };
}

/* ------------------------------------------------------------- context */

type AuthContextValue = {
  user: AuthUser | null;
  hydrated: boolean;
  configured: boolean;
  signOut: () => void;
  /** Internal: called by <GoogleSignInButton>. */
  handleCredential: (credential: string) => AuthUser | null;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const { value, hydrated } = usePersistedStore(store);

  const handleCredential = useCallback((credential: string) => {
    const user = userFromCredential(credential);
    if (user) store.update(() => ({ user }));
    return user;
  }, []);

  const signOut = useCallback(() => {
    store.update(() => ({ user: null }));
    window.google?.accounts?.id?.disableAutoSelect();
  }, []);

  const ctx = useMemo<AuthContextValue>(
    () => ({
      user: value.user,
      hydrated,
      configured: GOOGLE_CLIENT_ID.length > 0,
      signOut,
      handleCredential,
    }),
    [value.user, hydrated, signOut, handleCredential],
  );

  return <AuthContext.Provider value={ctx}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}

/** Renders Google's official "Sign in with Google" button. */
export function GoogleSignInButton({
  locale,
  onSignedIn,
}: {
  locale: string;
  onSignedIn?: (user: AuthUser) => void;
}) {
  const { handleCredential, configured } = useAuth();
  const ref = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);
  const onSignedInRef = useRef(onSignedIn);
  useEffect(() => {
    onSignedInRef.current = onSignedIn;
  }, [onSignedIn]);

  useEffect(() => {
    if (!configured) return;
    let cancelled = false;
    loadGsi()
      .then((gsi) => {
        if (cancelled || !ref.current) return;
        gsi.initialize({
          client_id: GOOGLE_CLIENT_ID,
          ux_mode: "popup",
          callback: ({ credential }) => {
            const user = handleCredential(credential);
            if (user) onSignedInRef.current?.(user);
          },
        });
        ref.current.innerHTML = "";
        gsi.renderButton(ref.current, {
          type: "standard",
          theme: "outline",
          size: "large",
          shape: "pill",
          text: "continue_with",
          logo_alignment: "left",
          width: 300,
          // GIS has no Sorani locale; Arabic script is the closest fallback.
          locale: locale === "ku" ? "ar" : locale,
        });
      })
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
    };
  }, [configured, handleCredential, locale]);

  if (!configured) {
    return (
      <p className="text-xs text-[#E01B24] text-center max-w-xs" dir="ltr">
        Google sign-in is not configured. Set NEXT_PUBLIC_GOOGLE_CLIENT_ID in
        .env.local and rebuild.
      </p>
    );
  }
  if (failed) {
    return (
      <p className="text-xs text-[#E01B24] text-center" dir="ltr">
        Could not reach Google. Check your connection and reload.
      </p>
    );
  }
  return <div ref={ref} className="min-h-11 flex justify-center" />;
}
