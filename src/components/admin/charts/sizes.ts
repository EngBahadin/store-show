/** Height of one row of a ranked-bar chart. Bars take ~58% of it, so they stay ≤ 21px thick. */
export const BAR_ROW_HEIGHT = 36;

/** Height of a ranked-bar chart with `rows` rows. */
export const barListHeight = (rows: number) => Math.max(1, rows) * BAR_ROW_HEIGHT + 8;
