"use client";

import Image from "next/image";
import Link from "next/link";

import { site } from "@/lib/site";
import { useStoreSettings } from "@/lib/store/store-settings";

interface LogoProps {
  variant?: "wordmark" | "mark";
  className?: string;
  href?: string;
  priority?: boolean;
}

export function Logo({
  variant = "wordmark",
  className = "",
  href,
  priority = true,
}: LogoProps) {
  const isWordmark = variant === "wordmark";
  // A logo uploaded under Admin → Settings replaces both built-in variants.
  const { settings } = useStoreSettings();

  const content = (
    <div className={`inline-flex items-center select-none ${className}`}>
      {settings.logo ? (
        <div className="relative flex items-center transition-opacity hover:opacity-90">
          {/* eslint-disable-next-line @next/next/no-img-element -- a data URL; next/image adds nothing here */}
          <img
            src={settings.logo}
            alt={settings.name}
            className="h-6 sm:h-7 w-auto max-w-48 object-contain block shrink-0"
          />
        </div>
      ) : isWordmark ? (
        <div className="relative flex items-center transition-opacity hover:opacity-90">
          <Image
            src="/brand/lodestar-wordmark-black.svg"
            alt={site.name}
            width={297}
            height={48}
            priority={priority}
            className="h-6 sm:h-7 w-auto object-contain block dark:hidden shrink-0"
          />
          <Image
            src="/brand/lodestar-wordmark-white.svg"
            alt={site.name}
            width={297}
            height={48}
            priority={priority}
            className="h-6 sm:h-7 w-auto object-contain hidden dark:block shrink-0"
          />
        </div>
      ) : (
        <div className="relative flex items-center transition-opacity hover:opacity-90">
          <Image
            src="/brand/lodestar-mark-black.svg"
            alt={site.name}
            width={44}
            height={56}
            priority={priority}
            className="h-6 sm:h-7 w-auto object-contain block dark:hidden shrink-0"
          />
          <Image
            src="/brand/lodestar-mark-white.svg"
            alt={site.name}
            width={44}
            height={56}
            priority={priority}
            className="h-6 sm:h-7 w-auto object-contain hidden dark:block shrink-0"
          />
        </div>
      )}
    </div>
  );

  if (href) {
    return (
      <Link href={href} className="inline-flex focus:outline-none">
        {content}
      </Link>
    );
  }

  return content;
}
