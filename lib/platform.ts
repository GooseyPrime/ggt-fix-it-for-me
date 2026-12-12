import type { PlatformId } from "./types";

export type PlatformInfo = {
  id: PlatformId;
  label: string;
};

/**
 * What the page itself says about how it was built: the builder's "generator" tag, and the
 * addresses of the files the page loads (scripts, styles, pictures).
 * A plain link or a mention of a builder's name in the text is not a sign that the page was
 * built with that builder, so text and ordinary links are not looked at.
 */
type Signals = { generator: string; assets: string; html: string };

function readSignals(html: string): Signals {
  const generator =
    html.match(/<meta[^>]*name=["']generator["'][^>]*content=["']([^"']*)["']/i)?.[1] ??
    html.match(/<meta[^>]*content=["']([^"']*)["'][^>]*name=["']generator["']/i)?.[1] ??
    "";
  const assetTags = html.match(/<(?:script|link|img|source|iframe)\b[^>]*>/gi) ?? [];
  const assets = assetTags
    .map((tag) => tag.match(/\s(?:src|href|srcset|data-src)\s*=\s*["']([^"']+)["']/i)?.[1] ?? "")
    .join(" ");
  return { generator, assets, html };
}

const RULES: Array<{
  id: PlatformId;
  label: string;
  test: (s: Signals, host: string) => boolean;
}> = [
  {
    id: "wix",
    label: "Wix",
    test: (s, host) =>
      /wix\.com/i.test(s.generator) ||
      /static\.wixstatic\.com|static\.parastorage\.com/i.test(s.assets) ||
      /\.wixsite\.com$/i.test(host),
  },
  {
    id: "squarespace",
    label: "Squarespace",
    test: (s, host) =>
      /squarespace/i.test(s.generator) ||
      /static1\.squarespace\.com|assets\.squarespace\.com|static\.sqsp\.net/i.test(s.assets) ||
      /<!--\s*This is Squarespace\.\s*-->/i.test(s.html) ||
      /\.squarespace\.com$/i.test(host),
  },
  {
    id: "shopify",
    label: "Shopify",
    test: (s, host) =>
      /shopify/i.test(s.generator) ||
      /cdn\.shopify\.com|\/cdn\/shop\//i.test(s.assets) ||
      /\bShopify\.theme\s*=/.test(s.html) ||
      /\.myshopify\.com$/i.test(host),
  },
  {
    id: "webflow",
    label: "Webflow",
    test: (s, host) =>
      /webflow/i.test(s.generator) ||
      /<html[^>]*\sdata-wf-(?:page|site)=/i.test(s.html) ||
      /\.webflow\.io$/i.test(host),
  },
  {
    id: "godaddy",
    label: "GoDaddy Website Builder",
    test: (s) =>
      /go ?daddy|starfield technologies/i.test(s.generator) || /img\d*\.wsimg\.com/i.test(s.assets),
  },
  {
    id: "wordpress-com",
    label: "WordPress.com",
    test: (s, host) => /wordpress\.com/i.test(s.generator) || /\.wordpress\.com$/i.test(host),
  },
  {
    id: "wordpress-org",
    label: "WordPress (self-hosted)",
    test: (s) => /^wordpress\b/i.test(s.generator) || /\/wp-content\/|\/wp-includes\//i.test(s.assets),
  },
];

export function detectPlatform(html: string, host: string): PlatformInfo {
  const signals = readSignals(html);
  for (const rule of RULES) {
    if (rule.test(signals, host)) return { id: rule.id, label: rule.label };
  }
  return { id: "unknown", label: "Custom / unknown platform" };
}

/** Platforms where server-header / deep theme edits are typically locked. */
export function isManagedBuilder(id: PlatformId): boolean {
  return id === "wix" || id === "squarespace" || id === "godaddy" || id === "webflow";
}
