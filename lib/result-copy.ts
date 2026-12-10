import type { AuditResult, Bucket } from "./types";

/**
 * Wording for the result of the free check.
 *
 * Rule for every line in this file: text that says something about the visitor's
 * website may only be shown when the check actually found it. A list with no entries
 * gets one neutral line and nothing else.
 */

/** Shown in a list that has no entries. */
export const EMPTY_LIST_TEXT = "Nothing found for this list.";

/** Shown when the check found nothing at all, in place of the three lists. */
export const NO_FINDINGS_SCOPE =
  "This check looks at seven basics: the page title, the search description, the page language, " +
  "the phone-screen setting, the main heading, picture descriptions, and leftover sample text. " +
  "It reads the page as it is first sent, so it cannot see parts that only appear after the page " +
  "finishes loading. It does not check anything else.";

export const NO_FINDINGS_NEXT_STEP =
  "If something on your site still looks wrong, describe it in the box above and run the check again.";

const LISTS: Record<Bucket, { title: string; explanation: string }> = {
  included: {
    title: "Included",
    explanation: "We can fix these without inventing facts about your business.",
  },
  needs_decision: {
    title: "Needs your decision",
    explanation: "Only you can supply the missing words, photos, or choices.",
  },
  not_possible: {
    title: "Blocked by your website builder",
    explanation: "Your website builder does not let anyone change these. We will not claim that we can.",
  },
};

/**
 * Heading and the line under it for one of the three lists.
 * The explanation is returned only when the list has entries.
 */
export function listCopy(bucket: Bucket, entryCount: number): { title: string; text: string } {
  const list = LISTS[bucket];
  return { title: list.title, text: entryCount > 0 ? list.explanation : EMPTY_LIST_TEXT };
}

/** Small label above the result. Null when the check did not recognise a website builder. */
export function builderLabel(result: Pick<AuditResult, "platform" | "platformLabel">): string | null {
  return result.platform === "unknown" ? null : `Built with: ${result.platformLabel}`;
}
