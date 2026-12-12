import { fetchPage } from "./fetch-page";
import { normalizeUrl } from "./normalize-url";
import { auditFromDescriptionOnly, auditFromHtml } from "./audit-html";
import type { AuditError, AuditInput, AuditResult } from "./types";

export { auditFromDescriptionOnly, auditFromHtml } from "./audit-html";

export async function runAudit(input: AuditInput): Promise<AuditResult | AuditError> {
  const urlRaw = (input.url ?? "").trim();
  const description = (input.description ?? "").trim();

  if (!urlRaw && !description) {
    return {
      ok: false,
      message: "Paste a website address, or describe what is wrong.",
    };
  }

  if (!urlRaw) {
    return auditFromDescriptionOnly(description);
  }

  const normalized = normalizeUrl(urlRaw);
  if (!normalized.href || !normalized.host) {
    if (description) return auditFromDescriptionOnly(description);
    return { ok: false, message: normalized.error ?? "Enter a website address." };
  }

  let fetched = await fetchPage(normalized.href);
  // A page that only forwards the visitor somewhere else (by script or a refresh tag) is not
  // the page they see. Follow the forward once and check that page instead.
  if (fetched.ok && fetched.html) {
    const target = forwardTarget(fetched.html, fetched.finalUrl ?? normalized.href);
    if (target) {
      const next = await fetchPage(target);
      if (!next.ok || !next.html) {
        return {
          ok: false,
          message: `This address only forwards visitors to another page (${target}), and that page could not be checked. Try the address of the page your visitors land on.`,
        };
      }
      fetched = next;
    }
  }
  if (!fetched.ok || !fetched.html) {
    if (description) {
      const fromDesc = auditFromDescriptionOnly(description);
      return {
        ...fromDesc,
        inputUrl: normalized.href,
        finalUrl: fetched.finalUrl,
        fetchNote: fetched.error ?? fromDesc.fetchNote,
      };
    }
    return {
      ok: false,
      message: fetched.error ?? "Could not reach that website.",
    };
  }

  let host = normalized.host;
  if (fetched.finalUrl) {
    try {
      host = new URL(fetched.finalUrl).hostname;
    } catch {
      /* keep */
    }
  }

  return auditFromHtml({
    html: fetched.html,
    host,
    inputUrl: normalized.href,
    finalUrl: fetched.finalUrl,
    description,
    fetchOk: true,
    truncated: fetched.truncated === true,
    fetchNote: fetched.note ?? normalized.note,
  });
}

/**
 * Where a forwarding page sends the visitor, or null when the page is a real page.
 * Only short pages count, so a normal page that happens to contain a redirect script is checked as it is.
 */
export function forwardTarget(html: string, baseUrl: string): string | null {
  const withoutComments = html.replace(/<!--[\s\S]*?-->/g, " ");
  const textLength = withoutComments
    .replace(/<(script|style)\b[\s\S]*?<\/\1\s*>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim().length;
  if (withoutComments.length > 5000 || textLength > 200) return null;
  const refresh = withoutComments.match(
    /<meta[^>]*http-equiv=["']?refresh["']?[^>]*content=["'][^"']*url\s*=\s*['"]?([^"'>\s]+)/i,
  );
  const script = withoutComments.match(
    /(?:window\.|document\.|top\.)?location(?:\.href)?\s*=\s*["']([^"']+)["']|location\.(?:replace|assign)\(\s*["']([^"']+)["']/i,
  );
  const raw = refresh?.[1] ?? script?.[1] ?? script?.[2];
  if (!raw) return null;
  try {
    const url = new URL(raw, baseUrl);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    return url.toString();
  } catch {
    return null;
  }
}
