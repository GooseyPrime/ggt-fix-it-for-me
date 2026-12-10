import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { auditFromDescriptionOnly, auditFromHtml } from "@/lib/audit";
import { buildSummary } from "@/lib/audit-helpers";

const fixtures = join(process.cwd(), "fixtures");

function auditFixture(file: string, host: string, description?: string) {
  return auditFromHtml({
    html: readFileSync(join(fixtures, file), "utf8"),
    host,
    inputUrl: `https://${host}`,
    finalUrl: `https://${host}`,
    description,
    fetchOk: true,
  });
}

describe("auditFromHtml", () => {
  it("splits a sparse Wix page into buckets without inventing facts", () => {
    const result = auditFixture("wix-sparse.html", "myshop.wixsite.com");
    expect(result.ok).toBe(true);
    expect(result.platform).toBe("wix");
    expect(result.counts.not_possible).toBeGreaterThan(0);
    expect(result.findings.every((f) => f.reason.length > 0)).toBe(true);
    expect(result.summary.startsWith(`This check found ${result.findings.length} things:`)).toBe(true);
  });

  it("does not invent platform locks on a solid custom page", () => {
    const result = auditFixture("custom-ok.html", "riverdalebakery.example");
    expect(result.ok).toBe(true);
    expect(result.platform).toBe("unknown");
    expect(result.findings.some((f) => f.id === "platform-headers")).toBe(false);
  });

  it("reports nothing, not a made-up item, when a solid page has no problems", () => {
    const result = auditFixture("custom-ok.html", "riverdalebakery.example");
    expect(result.findings).toEqual([]);
    expect(result.counts).toEqual({ included: 0, needs_decision: 0, not_possible: 0 });
    expect(result.summary).toBe("This free check found no problems on this page.");
  });

  it("does not say the visitor's notes mention a builder limit when they do not", () => {
    const result = auditFixture("wix-sparse.html", "myshop.wixsite.com", "Please fix the page titles.");
    const lock = result.findings.find((f) => f.id === "desc-platform-lock");
    expect(lock?.detail).toBe("Wix does not let anyone change some parts of a site.");
    expect(lock?.reason).toBe("If Wix does not allow a change you ask for, we will tell you so.");
  });

  it("uses a readable name in sentences when no website builder was recognised", () => {
    const result = auditFixture(
      "custom-ok.html",
      "riverdalebakery.example",
      "The header is locked and I cannot change it.",
    );
    const lock = result.findings.find((f) => f.id === "desc-platform-lock");
    expect(lock?.detail).toBe("Your notes mention a website builder or something you could not change.");
    expect(lock?.reason).toBe(
      "If your website builder does not allow a change you ask for, we will tell you so.",
    );
    expect(JSON.stringify(result.findings)).not.toMatch(/unknown platform/i);
    expect(result.summary).not.toMatch(/unknown|platform/i);
  });
});

describe("auditFromDescriptionOnly", () => {
  it("keeps description-only audits honest", () => {
    const result = auditFromDescriptionOnly(
      "Our Wix site has no alt text and we cannot change the header CSS",
    );
    expect(result.ok).toBe(true);
    expect(result.fetchOk).toBe(false);
    expect(
      result.counts.needs_decision + result.counts.not_possible + result.counts.included,
    ).toBeGreaterThan(0);
    expect(result.summary).toMatch(/This list is based only on what you wrote\.$/);
    expect(result.fetchNote).toBe("No website address was given.");
  });

  it("asks for more detail in plain words when a short note matches nothing", () => {
    const result = auditFromDescriptionOnly("help");
    expect(result.findings.map((f) => f.id)).toEqual(["desc-generic"]);
    expect(result.findings[0].title).toBe("Tell us more about what is wrong");
  });
});

describe("buildSummary", () => {
  it("counts each list in plain words", () => {
    expect(buildSummary({ included: 2, needs_decision: 1, not_possible: 0 }, true)).toBe(
      "This check found 3 things: 2 we can fix · 1 needs your decision · 0 blocked by your website builder.",
    );
    expect(buildSummary({ included: 0, needs_decision: 2, not_possible: 1 }, true)).toBe(
      "This check found 3 things: 0 we can fix · 2 need your decision · 1 blocked by your website builder.",
    );
    expect(buildSummary({ included: 1, needs_decision: 0, not_possible: 0 }, true)).toBe(
      "This check found 1 thing: 1 we can fix · 0 need your decision · 0 blocked by your website builder.",
    );
  });

  it("says plainly when nothing was found", () => {
    expect(buildSummary({ included: 0, needs_decision: 0, not_possible: 0 }, true)).toBe(
      "This free check found no problems on this page.",
    );
  });

  it("says when the list rests only on the visitor's own notes", () => {
    expect(buildSummary({ included: 1, needs_decision: 0, not_possible: 0 }, false)).toBe(
      "This check found 1 thing: 1 we can fix · 0 need your decision · 0 blocked by your website builder. This list is based only on what you wrote.",
    );
  });
});
