"use client";

import { ArrowUpRight, Clock, Mail, MapPin, Phone } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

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

  // No backend: the form opens the visitor's mail app with the message filled in.
  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    const sender = name.trim() || user?.name || "";
    if (!sender) return toast.error(t("contact.nameRequired"));
    if (!message.trim()) return toast.error(t("contact.messageRequired"));
    const subject = `${settings.name} — ${sender}`;
    const body = `${message.trim()}\n\n— ${sender}${user ? ` <${user.email}>` : ""}`;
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

  const inputClass =
    "w-full bg-background border border-border rounded-lg px-4 py-2.5 text-sm text-foreground placeholder:text-muted-foreground outline-none ring-0 focus:outline-none focus:ring-0 focus:border-foreground/40";

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 pb-24 space-y-10 text-foreground">
      <header className="text-center space-y-2">
        <h1 className="text-2xl sm:text-4xl font-black tracking-tight">{t("contact.title")}</h1>
        <p className="text-sm text-muted-foreground">{t("contact.lead")}</p>
      </header>

      {/* Channels */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {channels.map(({ icon: Icon, title, body, value, href }) => (
          <a
            key={title}
            href={href}
            target={href.startsWith("http") ? "_blank" : undefined}
            rel="noopener noreferrer"
            className="p-5 rounded-lg border border-border bg-card hover:border-foreground transition-colors space-y-1.5"
          >
            <Icon className="w-5 h-5 text-[#E01B24]" />
            <p className="text-sm font-bold">{title}</p>
            <p className="text-xs text-muted-foreground">{body}</p>
            <p className="text-xs font-semibold pt-1" dir="ltr">
              {value}
            </p>
          </a>
        ))}
      </section>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
        {/* Form */}
        <form
          onSubmit={onSubmit}
          className="md:col-span-7 p-6 rounded-lg border border-border bg-card space-y-4"
        >
          <div>
            <h2 className="text-lg font-extrabold">{t("contact.formTitle")}</h2>
            <p className="text-xs text-muted-foreground mt-1">{t("contact.formLead")}</p>
          </div>
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-muted-foreground">{t("contact.name")}</span>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={user?.name ?? t("contact.namePlaceholder")}
              className={inputClass}
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-muted-foreground">{t("contact.message")}</span>
            <textarea
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder={t("contact.messagePlaceholder")}
              rows={5}
              className={`${inputClass} resize-y`}
            />
          </label>
          <button
            type="submit"
            className="w-full h-12 rounded-lg bg-primary text-primary-foreground font-bold text-sm inline-flex items-center justify-center gap-2 hover:opacity-90 transition-opacity cursor-pointer"
          >
            <Mail className="w-4 h-4" />
            {t("contact.send")}
          </button>
        </form>

        {/* Visit */}
        <aside className="md:col-span-5 space-y-3">
          <h2 className="text-lg font-extrabold">{t("contact.visitTitle")}</h2>
          <div className="rounded-lg border border-border bg-card divide-y divide-border text-xs">
            {site.branches.map((b) => (
              <a
                key={b.id}
                href={b.maps}
                target="_blank"
                rel="noopener noreferrer"
                className="p-4 flex items-center justify-between gap-3 hover:bg-muted/50 transition-colors"
              >
                <span className="flex items-center gap-2">
                  <MapPin className="w-4 h-4 shrink-0" />
                  <span className="font-semibold">{b.name[locale]}</span>
                </span>
                <span className="inline-flex items-center gap-1 text-muted-foreground shrink-0">
                  {t("contact.directions")}
                  <ArrowUpRight className="w-3 h-3" />
                </span>
              </a>
            ))}
            <div className="p-4 flex items-start gap-2">
              <MapPin className="w-4 h-4 shrink-0 text-muted-foreground" />
              <div>
                <p className="text-muted-foreground">{t("contact.address")}</p>
                <p className="font-semibold">{settings.address[locale]}</p>
              </div>
            </div>
            <div className="p-4 flex items-start gap-2">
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
