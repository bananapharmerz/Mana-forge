// Tiny colour cue for colour-identity links, so a newer player can see that "Grixis" or
// "Sultai" means three colours without knowing the names. Plain circles on purpose (not mana
// symbols); the colours are spelled out for screen readers and in the link's title.

const COLOR_NAMES: Record<string, string> = {
  W: "White",
  U: "Blue",
  B: "Black",
  R: "Red",
  G: "Green",
};

// Black uses the near-black ink rather than the purple pip shade, so it reads as black.
const COLOR_FILL: Record<string, string> = {
  W: "var(--mana-w)",
  U: "var(--mana-u)",
  B: "var(--mana-b-fg)",
  R: "var(--mana-r)",
  G: "var(--mana-g)",
};

/** "White, Blue and Red", or "Colorless" for an empty list. */
export function colorNames(colors: string[]): string {
  const names = colors.map((c) => COLOR_NAMES[c] ?? c);
  if (names.length === 0) return "Colorless";
  if (names.length === 1) return names[0];
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

export default function ColorDots({ colors }: { colors: string[] }) {
  // The muted border keeps white dots visible on the light theme and black dots on the dark one.
  // Colorless gets one hollow dot so every link lines up.
  const dots = colors.length ? colors : [null];
  return (
    <span aria-hidden="true" className="mr-1.5 inline-flex gap-0.5 align-middle">
      {dots.map((c, i) => (
        <span
          key={c ?? `c${i}`}
          className="inline-block h-2 w-2 rounded-full"
          style={{
            background: c ? COLOR_FILL[c] : "transparent",
            border: "1px solid var(--muted)",
          }}
        />
      ))}
    </span>
  );
}
