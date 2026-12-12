import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { auditFromDescriptionOnly, auditFromHtml, forwardTarget } from "@/lib/audit";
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

  it("does not list a builder limit the visitor did not mention", () => {
    const result = auditFixture("wix-sparse.html", "myshop.wixsite.com", "Please fix the page titles.");
    expect(result.findings.some((f) => f.id === "desc-platform-lock")).toBe(false);
    expect(result.findings.some((f) => f.id === "platform-headers")).toBe(false);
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

describe("checks that must not report problems that are not there", () => {
  const page = (body: string, head = "<title>Riverdale Bakery and Cafe</title>") =>
    `<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width"><meta name="description" content="Bread"> ${head}</head><body><h1>Riverdale Bakery</h1>${body}</body></html>`;
  const run = (html: string, truncated = false) =>
    auditFromHtml({ html, host: "riverdale.example", inputUrl: null, finalUrl: null, fetchOk: true, truncated });

  it("a search box hint is not leftover sample text", () => {
    const r = run(page('<input type="search" placeholder="Search"><div class="placeholder"></div><script>var placeholder=1</script>'));
    expect(r.findings.some((f) => f.id === "placeholder-copy")).toBe(false);
  });

  it("real sample text a visitor can read is reported", () => {
    expect(run(page("<p>Lorem ipsum dolor sit amet.</p>")).findings.some((f) => f.id === "placeholder-copy")).toBe(true);
  });

  it("decorative, hidden, script-filled and tracking pictures are not missing alt text", () => {
    const r = run(
      page(
        '<img src="a.jpg" alt=""><img src="b.jpg" aria-hidden="true"><img src="c.jpg" role="presentation">' +
          '<img src="d.gif" width="1" height="1"><img src="e.jpg" style="display: none;"><img :src="x" :alt="y">' +
          '<noscript><img src="f.gif"></noscript>',
      ),
    );
    expect(r.findings.some((f) => f.id === "images-missing-alt")).toBe(false);
  });

  it("a picture with no alt attribute is reported", () => {
    expect(run(page('<img src="a.jpg">')).findings.find((f) => f.id === "images-missing-alt")?.title).toBe(
      "1 image missing alt text",
    );
  });

  it("a missing heading is not reported when only part of a long page was read", () => {
    const html = page("").replace("<h1>Riverdale Bakery</h1>", "");
    expect(run(html, true).findings.some((f) => f.id === "missing-h1")).toBe(false);
    expect(run(html, false).findings.some((f) => f.id === "missing-h1")).toBe(true);
  });

  it("a brand-name title is not called weak; a builder default title is", () => {
    expect(run(page("", "<title>Basecamp</title>")).findings.some((f) => f.id === "weak-title")).toBe(false);
    expect(run(page("", "<title>Welcome to Python.org</title>")).findings.some((f) => f.id === "weak-title")).toBe(false);
    expect(run(page("", "<title>Home</title>")).findings.some((f) => f.id === "weak-title")).toBe(true);
  });

  it("a link to a builder's site does not make the page a builder site", () => {
    const r = run(page('<a href="https://www.wix.com">Made with love, not with wix.com</a><p>wordpress.com fan</p>'));
    expect(r.platform).toBe("unknown");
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

describe("forwardTarget", () => {
  it("finds where a forwarding page sends the visitor", () => {
    const html = '<!DOCTYPE html><html><head><script>window.onload=function(){window.location.href="/lander"}</script></head></html>';
    expect(forwardTarget(html, "https://site.example/")).toBe("https://site.example/lander");
    expect(forwardTarget('<meta http-equiv="refresh" content="0; url=https://other.example/">', "https://a.example/")).toBe(
      "https://other.example/",
    );
  });

  it("leaves a normal page alone", () => {
    const body = "<p>" + "Fresh bread every morning. ".repeat(20) + "</p>";
    expect(forwardTarget(`<html><body>${body}<script>location.href="/x"</script></body></html>`, "https://a.example/")).toBeNull();
    expect(forwardTarget("<html><body><h1>Hi</h1></body></html>", "https://a.example/")).toBeNull();
  });
});
