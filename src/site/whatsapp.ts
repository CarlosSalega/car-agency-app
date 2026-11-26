/**
 * The WhatsApp link, built in exactly one place.
 *
 * `wa.me` and `api.whatsapp.com` want digits only and a URL-encoded message, and
 * that pair of rules was re-derived in three components, which is how
 * `wa.me/+54…` shipped once. Keeping it a pure function has a second reason:
 * `SiteDefinition` is data a request composes and hands to client components, so
 * it cannot carry a function. A consumer that needs a message other than the
 * site's default calls this instead of receiving `hrefWith` as a prop.
 */
export function whatsappHref(digits: string, message: string): string {
  return `https://api.whatsapp.com/send?phone=${digits}&text=${encodeURIComponent(message)}`;
}
