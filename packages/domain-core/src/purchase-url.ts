/**
 * Build a Namecheap registration URL from a configurable template.
 * Template may include `{domain}` placeholder.
 */
export function buildPurchaseUrl(
  domain: string,
  template: string | undefined | null,
  fallbackTemplate = "https://www.namecheap.com/domains/registration/results/?domain={domain}",
): string | null {
  const tpl = (template && template.trim()) || fallbackTemplate;
  if (!tpl.includes("{domain}")) {
    return null;
  }
  const encoded = encodeURIComponent(domain.toLowerCase());
  return tpl.replaceAll("{domain}", encoded);
}

export function getDomainLabel(domain: string): string {
  const idx = domain.lastIndexOf(".");
  return idx >= 0 ? domain.slice(0, idx) : domain;
}

export function getDomainTld(domain: string): string {
  const idx = domain.lastIndexOf(".");
  return idx >= 0 ? domain.slice(idx + 1) : "";
}
