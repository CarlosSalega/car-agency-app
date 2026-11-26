import type { ReactNode } from "react";

import { Facebook, Instagram, Mail, MapPin, PhoneCall } from "lucide-react";

import { TikTokIcon } from "@/components/ui/tiktok";
import type { SiteDefinition } from "@/site/contract";
import { WhatsAppIcon } from "@/components/ui/whatsapp";

export type LinkTreeCategory = "CONTACT" | "SOCIAL";

export type LinkTreeLinkInput = {
  id: string;
  category: LinkTreeCategory;
  label: string;
  href: string;
  iconKey?: string | null;
  sortOrder?: number;
  isActive?: boolean;
};

export const LINKTREE_ICON_KEYS = [
  "phone",
  "whatsapp",
  "email",
  "instagram",
  "facebook",
  "tiktok",
  "location",
] as const;

export type LinkTreeIconKey = (typeof LINKTREE_ICON_KEYS)[number];

export const LINKTREE_ICON_LABELS: Record<string, string> = {
  phone: "Teléfono",
  whatsapp: "WhatsApp",
  email: "Email",
  instagram: "Instagram",
  facebook: "Facebook",
  tiktok: "TikTok",
  location: "Ubicación",
};

export function renderLinkTreeIcon(
  iconKey: string | null | undefined,
): ReactNode {
  switch (iconKey) {
    case "phone":
      return <PhoneCall className="size-7" />;
    case "whatsapp":
      return <WhatsAppIcon className="size-7" />;
    case "email":
      return <Mail className="size-7" />;
    case "instagram":
      return <Instagram className="size-7" />;
    case "facebook":
      return <Facebook className="size-7" />;
    case "tiktok":
      return <TikTokIcon className="size-7" />;
    case "location":
      return <MapPin className="size-7" />;
    default:
      return null;
  }
}

/**
 * The links the panel offers when the `linkTreeLink` table has none yet.
 *
 * Built from the site it is given rather than read from a module-scope constant:
 * the phone, the WhatsApp link and the map coordinates are the dealership's, and
 * since S3/S7 they come from its tenant row. The caller passes the site it is
 * working on (the admin passes `activeSite` until T6 scopes it to a session).
 */
export function defaultLinkTreeLinks(
  site: SiteDefinition,
): LinkTreeLinkInput[] {
  return [
    {
      id: "telefono",
      category: "CONTACT",
      label: "Llamanos",
      href: site.whatsapp.telHref,
      iconKey: "phone",
      sortOrder: 10,
      isActive: true,
    },
    {
      id: "whatsapp",
      category: "CONTACT",
      label: "Mensaje de WhatsApp",
      href: site.whatsapp.href,
      iconKey: "whatsapp",
      sortOrder: 20,
      isActive: true,
    },
    {
      id: "instagram",
      category: "SOCIAL",
      label: "Seguinos en Instagram",
      href: site.identity.social.instagram ?? "",
      iconKey: "instagram",
      sortOrder: 10,
      isActive: true,
    },
    {
      id: "ubicacion",
      category: "SOCIAL",
      label: "Ver nuestra ubicación",
      href: site.identity.mapsUrl,
      iconKey: "location",
      sortOrder: 20,
      isActive: true,
    },
  ];
}
