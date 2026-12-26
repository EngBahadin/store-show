"use client";

import { ArrowRight, Clock, Mail, MapPin, Phone } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { FIELD, HEADING, LABEL, PAGE, PRIMARY, TEXT_LINK } from "@/components/commerce/storefront-styles";
import { InstagramIcon } from "@/components/common/instagram-icon";
import { useAuth } from "@/lib/auth/google";
import { useI18n } from "@/lib/i18n/provider";
import { site } from "@/lib/site";
import { useStoreSettings } from "@/lib/store/store-settings";

export default function ContactPage() {
  const { t, locale } = useI18n();
  const { user } = useAuth();
  const { settings, instagramUrl } = useStoreSettings();
  const [name, setName] = useState("");
  const [message, setMessage] = useState("");
  const [tried, setTried] = useState(false);
  const nameError = tried && !(name.trim() || user?.name);
  const messageError = tried && !message.trim();

  // No backend: the form opens the visitor's mail app with the message filled in.
  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    const sender = name.trim() || user?.name || "";
    if (!sender) return toast.error(t("contact.nameRequired"));
    if (!message.trim()) return toast.error(t("contact.messageRequired"));
    const subject = `${settings.name} — ${sender}`;
    const body = `${message.trim()}\n\n— ${sender}${user ? ` <${user.email}>` : ""}`;
    setTried(false);
    window.location.href = `mailto:${settings.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  };

  const channels = [
    {
      icon: Phone,
      title: t("contact.phone"),
      body: t("contact.phoneBody"),
      value: settings.phone,
      href: `tel:${settings.phone.replace(/\s/g, "")}`,
    },
    {
      icon: Mail,
      title: t("contact.email"),
      body: t("contact.emailBody"),
      value: settings.email,
      href: `mailto:${settings.email}`,
    },
    {
      icon: InstagramIcon,
      title: t("contact.instagram"),
      body: t("contact.instagramBody"),
      value: `@${settings.instagram}`,
      href: instagramUrl,
    },
  ];

  return (
    <div className={`${PAGE} space-y-12 sm:space-y-16`}>
      <header className="space-y-4">
        <h1 className={HEADING}>{t("contact.title")}</h1>
        <p className="text-sm text-muted-foreground">{t("contact.lead")}</p>
      </header>

      {/* Channels */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-x-8 gap-y-4">
        {channels.map(({ icon: Icon, title, body, value, href }) => (
          <a
            key={title}
            href={href}
            target={href.startsWith("http") ? "_blank" : undefined}
            rel="noopener noreferrer"
            className="group min-w-0 space-y-2 border-t border-border py-5"
          >
            <Icon className="w-5 h-5 text-foreground" />
            <p className={LABEL}>{title}</p>
            <p className="text-sm text-muted-foreground">{body}</p>
            <p className={`${TEXT_LINK} max-w-full flex-wrap wrap-anywhere`}>
              <bdi>{value}</bdi> <ArrowRight className="size-3.5 rtl:rotate-180" />
            </p>
          </a>
        ))}
      </section>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-10 lg:gap-16 items-start">
        {/* Form */}
        <form
          onSubmit={onSubmit}
          className="md:col-span-7 space-y-5 border-t border-border pt-6"
        >
          <div>
            <h2 className={HEADING}>{t("contact.formTitle")}</h2>
            <p className="text-sm text-muted-foreground mt-1">{t("contact.formLead")}</p>
          </div>
          <div className="space-y-2">
            <label htmlFor="contact-name" className={LABEL}>{t("contact.name")}</label>
            <input
              id="contact-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={user?.name ?? t("contact.namePlaceholder")}
              className={`${FIELD} h-12 ${nameError ? "border-destructive" : ""}`}
              aria-invalid={nameError}
              aria-describedby={nameError ? "contact-name-error" : undefined}
            />
            {nameError && <p id="contact-name-error" className="text-xs text-destructive">{t("contact.nameRequired")}</p>}
          </div>
          <div className="space-y-2">
            <label htmlFor="contact-message" className={LABEL}>{t("contact.message")}</label>
            <textarea
              id="contact-message"
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder={t("contact.messagePlaceholder")}
              rows={5}
              className={`${FIELD} min-h-12 resize-y py-3 ${messageError ? "border-destructive" : ""}`}
              aria-invalid={messageError}
              aria-describedby={messageError ? "contact-message-error" : undefined}
            />
            {messageError && <p id="contact-message-error" className="text-xs text-destructive">{t("contact.messageRequired")}</p>}
          </div>
          <button
            type="submit"
            className={`${PRIMARY} cursor-pointer`}
          >
            <Mail className="w-4 h-4" />
            {t("contact.send")}
          </button>
        </form>

        {/* Visit */}
        <aside className="min-w-0 space-y-4 border-t border-border pt-6 md:col-span-5">
          <h2 className={HEADING}>{t("contact.visitTitle")}</h2>
          <div className="divide-y divide-border border-t border-border text-sm">
            {site.branches.map((b) => (
              <a
                key={b.id}
                href={b.maps}
                target="_blank"
                rel="noopener noreferrer"
                className="group flex flex-wrap items-center justify-between gap-3 py-4"
              >
                <span className="flex items-center gap-2">
                  <MapPin className="w-4 h-4 shrink-0" />
                  <span className="font-semibold">{b.name[locale]}</span>
                </span>
                <span className={`${TEXT_LINK} group-hover:underline`}>
                  {t("contact.directions")}
                  <ArrowRight className="size-3.5 rtl:rotate-180" />
                </span>
              </a>
            ))}
            <div className="py-4 flex items-start gap-2">
              <MapPin className="w-4 h-4 shrink-0 text-muted-foreground" />
              <div>
                <p className="text-muted-foreground">{t("contact.address")}</p>
                <p className="font-semibold">{settings.address[locale]}</p>
              </div>
            </div>
            <div className="py-4 flex items-start gap-2">
              <Clock className="w-4 h-4 shrink-0 text-muted-foreground" />
              <div>
                <p className="text-muted-foreground">{t("contact.hours")}</p>
                <p className="font-semibold">{settings.hours[locale]}</p>
              </div>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
