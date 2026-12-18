"use client";

import { useState } from "react";

/**
 * Whether a form's values differ from what they were when it opened. Pass
 * every value the form saves; edit pages keep Save disabled until this is
 * true. `reset` makes the current values the new baseline (after saving on
 * a page that stays open).
 */
export function useDirty(values: unknown) {
  const key = JSON.stringify(values);
  const [baseline, setBaseline] = useState(key);
  return { dirty: key !== baseline, reset: () => setBaseline(key) };
}
