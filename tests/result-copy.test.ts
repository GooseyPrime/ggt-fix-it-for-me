import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { BucketColumn } from "@/components/BucketColumn";
import { EMPTY_LIST_TEXT, builderLabel, listCopy } from "@/lib/result-copy";
import type { Bucket, Finding } from "@/lib/types";

const BUCKETS: Bucket[] = ["included", "needs_decision", "not_possible"];

describe("list wording", () => {
  it("says nothing about the visitor's site when a list is empty", () => {
    for (const bucket of BUCKETS) {
      const copy = listCopy(bucket, 0);
      expect(copy.text).toBe(EMPTY_LIST_TEXT);
      expect(copy.text).not.toMatch(/builder|platform|lock/i);
    }
  });

  it("explains a list only when it has entries", () => {
    const copy = listCopy("not_possible", 2);
    expect(copy.title).toBe("Blocked by your website builder");
    expect(copy.text).toBe(
      "Your website builder does not let anyone change these. We will not claim that we can.",
    );
  });
});

describe("builder label", () => {
  it("is hidden when no website builder was recognised", () => {
    expect(builderLabel({ platform: "unknown", platformLabel: "Custom / unknown platform" })).toBeNull();
  });

  it("names a recognised builder", () => {
    expect(builderLabel({ platform: "wix", platformLabel: "Wix" })).toBe("Built with: Wix");
  });
});

describe("the list as it is shown on the page", () => {
  it("an empty blocked list shows one neutral line and no statement about the builder", () => {
    const html = renderToStaticMarkup(createElement(BucketColumn, { bucket: "not_possible", findings: [] }));
    expect(html).toContain("Blocked by your website builder");
    expect(html).toContain(EMPTY_LIST_TEXT);
    expect(html).not.toMatch(/does not let anyone|locks these controls|will not pretend/i);
    expect(html).not.toContain("<ul>");
  });

  it("a blocked list with an entry shows the explanation and the entry", () => {
    const finding: Finding = {
      id: "missing-viewport",
      title: "Mobile viewport meta tag is missing",
      detail: "Phones may render the page at desktop width without it.",
      bucket: "not_possible",
      reason: "Wix usually controls the viewport in the theme shell; we cannot override the builder chrome.",
    };
    const html = renderToStaticMarkup(
      createElement(BucketColumn, { bucket: "not_possible", findings: [finding] }),
    );
    expect(html).toContain("Your website builder does not let anyone change these.");
    expect(html).toContain("Mobile viewport meta tag is missing");
    expect(html).not.toContain(EMPTY_LIST_TEXT);
  });
});
