import type { Bucket, Finding, PlatformId } from "./types";

export function countBuckets(findings: Finding[]): Record<Bucket, number> {
  return {
    included: findings.filter((f) => f.bucket === "included").length,
    needs_decision: findings.filter((f) => f.bucket === "needs_decision").length,
    not_possible: findings.filter((f) => f.bucket === "not_possible").length,
  };
}

export function metaContent(html: string, name: string): string | null {
  const re = new RegExp(
    `<meta[^>]*(?:name|property)=["']${name}["'][^>]*content=["']([^"']*)["'][^>]*>|<meta[^>]*content=["']([^"']*)["'][^>]*(?:name|property)=["']${name}["'][^>]*>`,
    "i",
  );
  const m = html.match(re);
  return (m?.[1] ?? m?.[2] ?? "").trim() || null;
}

export function titleText(html: string): string | null {
  const m = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  return m?.[1]?.replace(/\s+/g, " ").trim() || null;
}

export function hasLang(html: string): boolean {
  return /<html[^>]*\slang=["'][^"']+["']/i.test(html);
}

export function hasViewport(html: string): boolean {
  return /<meta[^>]*name=["']viewport["']/i.test(html);
}

/**
 * The page with everything a visitor never reads taken out: comments, scripts, styles,
 * templates, drawings and the fallback shown only when scripts are off.
 */
export function stripNonContent(html: string): string {
  return html
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(script|style|noscript|template|svg)\b[\s\S]*?<\/\1\s*>/gi, " ");
}

/** The words a visitor can read in the page body. */
export function visibleText(html: string): string {
  const body = html.match(/<body\b[^>]*>([\s\S]*)<\/body>/i)?.[1] ?? html;
  return stripNonContent(body)
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;|&#160;/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function attr(tag: string, name: string): string | null {
  const m = tag.match(new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, "i"));
  if (!m) return null;
  return m[1] ?? m[2] ?? m[3] ?? "";
}

/**
 * Pictures with no alt attribute at all.
 * An empty alt (alt="") is the correct way to mark a decorative picture, so it is not counted.
 * Pictures hidden from screen readers and 1-pixel tracking images are not counted either.
 */
export function imgWithoutAltCount(html: string): number {
  const imgs = stripNonContent(html).match(/<img\b[^>]*>/gi) ?? [];
  let missing = 0;
  for (const tag of imgs) {
    if (attr(tag, "alt") !== null) continue;
    // Alt text set by a page script (for example :alt= or v-bind:alt=) counts as alt text.
    if (/\s(?::|v-bind:|\[)alt\]?\s*=/i.test(tag)) continue;
    // A picture template filled in by a script is not a picture a visitor sees yet.
    if (/\s(?::|v-bind:)src\s*=|\{\{/i.test(tag)) continue;
    if (/display\s*:\s*none|visibility\s*:\s*hidden/i.test(attr(tag, "style") ?? "")) continue;
    if (attr(tag, "hidden") !== null) continue;
    if ((attr(tag, "aria-hidden") ?? "").toLowerCase() === "true") continue;
    const role = (attr(tag, "role") ?? "").toLowerCase();
    if (role === "presentation" || role === "none") continue;
    const w = attr(tag, "width");
    const h = attr(tag, "height");
    if ((w === "0" || w === "1") && (h === "0" || h === "1")) continue;
    missing += 1;
  }
  return missing;
}

export function h1Count(html: string): number {
  return (stripNonContent(html).match(/<h1\b/gi) ?? []).length;
}

/**
 * Sample text a site builder leaves in until the owner replaces it.
 * Only the words a visitor can read are checked. The word "placeholder" on its own is not used,
 * because it is also the normal name for the grey hint text inside a search box or form field.
 */
export function looksLikePlaceholderCopy(html: string): boolean {
  return /\blorem ipsum\b|\byour (?:company|business) name here\b|\[your (?:company|business) name\]|\binsert (?:your )?text here\b|\badd your (?:own )?text here\b|\bthis is sample text\b|\bsample text here\b/i.test(
    visibleText(html),
  );
}

export function pushFinding(list: Finding[], finding: Finding) {
  if (!list.some((f) => f.id === finding.id)) list.push(finding);
}

export function applyDescriptionHints(
  findings: Finding[],
  description: string,
  platformId: PlatformId,
  platformLabel: string,
) {
  if (/phone|email|contact|hours|address|location|call us/i.test(description)) {
    pushFinding(findings, {
      id: "desc-contact",
      title: "Contact details need your real information",
      detail: "You mentioned contact, hours, or location issues.",
      bucket: "needs_decision",
      reason: "We will place what you provide; we will not invent a phone number or address.",
    });
  }
  if (/seo|title|meta|description|google|ranking|search/i.test(description)) {
    pushFinding(findings, {
      id: "desc-seo",
      title: "SEO basics from your description",
      detail: "You asked about search visibility or titles/descriptions.",
      bucket: "included",
      reason:
        "Title tags, meta descriptions you approve, and heading tidy-ups are in scope when the platform allows markup edits.",
    });
  }
  if (/alt text|accessibility|a11y|screen reader|contrast|keyboard/i.test(description)) {
    pushFinding(findings, {
      id: "desc-a11y",
      title: "Accessibility fixes need accurate labels",
      detail: "You mentioned accessibility or alt text.",
      bucket: "needs_decision",
      reason:
        "Meaningful labels require your confirmation — we will not invent what an image shows.",
    });
  }
  const notesMentionLimits =
    /wix|squarespace|shopify|webflow|godaddy|can't change|cannot change|locked|theme won't|theme wont/i.test(
      description,
    );
  // Only when the visitor's own notes mention a limit: a builder's general limits are not a
  // problem found on this site.
  if (notesMentionLimits) {
    pushFinding(findings, {
      id: "desc-platform-lock",
      title: "Some requested changes may be blocked by your website builder",
      detail: "Your notes mention a website builder or something you could not change.",
      bucket: "not_possible",
      reason: `If ${platformLabel} does not allow a change you ask for, we will tell you so.`,
    });
  }
  if (/broken link|404|redirect/i.test(description)) {
    pushFinding(findings, {
      id: "desc-links",
      title: "Broken links / redirects",
      detail: "You mentioned link or redirect problems.",
      bucket: "included",
      reason: "Fixing destinations you confirm is standard included work.",
    });
  }
}

/**
 * One plain sentence above the result.
 * It counts only what the check found. When nothing was found it says exactly that,
 * and it never names a website builder the check did not recognise.
 */
export function buildSummary(counts: Record<Bucket, number>, fetchOk: boolean): string {
  const total = counts.included + counts.needs_decision + counts.not_possible;
  if (total === 0) {
    return "This free check found no problems on this page.";
  }
  const parts = [
    `${counts.included} we can fix`,
    `${counts.needs_decision} ${counts.needs_decision === 1 ? "needs" : "need"} your decision`,
    `${counts.not_possible} blocked by your website builder`,
  ];
  const base = `This check found ${total} ${total === 1 ? "thing" : "things"}: ${parts.join(" · ")}.`;
  if (!fetchOk) {
    return `${base} This list is based only on what you wrote.`;
  }
  return base;
}
