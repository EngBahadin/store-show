/** Brand colours as the 3D scene needs them (hex strings three.js can parse). */
export interface BrandPalette {
  red: string;
  ink: string;
  paper: string;
}

const FALLBACK: BrandPalette = { red: "#E01B24", ink: "#050505", paper: "#FAFAF9" };
const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;

/**
 * Reads the brand constants from the design tokens in globals.css
 * (--raven-red / --raven-ink / --raven-paper), so the scene follows the
 * stylesheet instead of keeping its own copy of the colours.
 */
export function readBrandPalette(root: Element = document.documentElement): BrandPalette {
  const styles = getComputedStyle(root);
  const read = (name: string, fallback: string) => {
    const value = styles.getPropertyValue(name).trim();
    return HEX.test(value) ? value : fallback;
  };
  return {
    red: read("--raven-red", FALLBACK.red),
    ink: read("--raven-ink", FALLBACK.ink),
    paper: read("--raven-paper", FALLBACK.paper),
  };
}
