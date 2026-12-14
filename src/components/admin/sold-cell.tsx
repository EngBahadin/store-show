import { formatNumber } from "@/lib/format";

/** A pairs-sold figure for the brand and category tables; zero is muted. */
export function SoldCell({ n }: { n: number }) {
  return (
    <span className={n > 0 ? "font-semibold tabular-nums" : "tabular-nums text-muted-foreground"}>
      {formatNumber(n)}
    </span>
  );
}
