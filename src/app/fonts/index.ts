import localFont from "next/font/local";

// Each file covers one script. The browser loads the extra ones only on pages
// that need them: the rupee sign, Telugu or Hindi.

const sourceSerif = localFont({
  src: "./source-serif-4-latin-wght-normal.woff2",
  weight: "200 900",
  variable: "--font-serif-latin",
  adjustFontFallback: "Times New Roman",
});
const sourceSerifExt = localFont({
  src: "./source-serif-4-latin-ext-wght-normal.woff2",
  weight: "200 900",
  variable: "--font-serif-ext",
  preload: false,
  adjustFontFallback: false,
  declarations: [{ prop: "unicode-range", value: "U+100-130, U+132-151, U+154-1D4, U+1E00-1E9F, U+20A0-20AB, U+20AD-20C0, U+2113" }],
});
const sourceSans = localFont({
  src: "./source-sans-3-latin-wght-normal.woff2",
  weight: "200 900",
  variable: "--font-sans-latin",
  adjustFontFallback: "Arial",
});
const sourceSansExt = localFont({
  src: "./source-sans-3-latin-ext-wght-normal.woff2",
  weight: "200 900",
  variable: "--font-sans-ext",
  preload: false,
  adjustFontFallback: false,
  declarations: [{ prop: "unicode-range", value: "U+100-130, U+132-151, U+154-1D4, U+1E00-1E9F, U+20A0-20AB, U+20AD-20C0, U+2113" }],
});
const notoTelugu = localFont({
  src: "./noto-sans-telugu-telugu-wght-normal.woff2",
  weight: "100 900",
  variable: "--font-telugu",
  preload: false,
  adjustFontFallback: false,
  declarations: [{ prop: "unicode-range", value: "U+951-952, U+964-965, U+C00-C7F, U+200C-200D, U+25CC" }],
});
const notoDevanagari = localFont({
  src: "./noto-sans-devanagari-devanagari-wght-normal.woff2",
  weight: "100 900",
  variable: "--font-devanagari",
  preload: false,
  adjustFontFallback: false,
  declarations: [{ prop: "unicode-range", value: "U+900-97F, U+1CD0-1CF9, U+200C-200D, U+A830-A839, U+A8E0-A8FF" }],
});

export const fontVariables = [sourceSerif, sourceSerifExt, sourceSans, sourceSansExt, notoTelugu, notoDevanagari]
  .map((font) => font.variable)
  .join(" ");
