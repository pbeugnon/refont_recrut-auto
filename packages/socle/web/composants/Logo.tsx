// Speedway mark (« logo retenu », icône B, couleurs Brique): two identical rounded chevrons.
// The first chevron is the assistant that prepares, the second the recruiter who decides.
// Geometry from .reference/speedway/dc/41-…: viewBox 0 0 84 70, stroke 15, round caps.
// In the app (sidebar) the square is brick; in the browser tab it is ink (see public/favicon.svg).

const CHEVRON_1 = "M10 10l26 25-26 25";
const CHEVRON_2 = "M44 10l26 25-26 25";

interface MarkProps {
  /** Side of the rounded square, in px (28 in the sidebar, 16 in a browser tab). */
  size?: number;
  /** « brick »: in the app. « ink »: principal version, browser tab. */
  variant?: "brick" | "ink";
}

export function SpeedwayMark({ size = 28, variant = "brick" }: MarkProps) {
  const first = variant === "brick" ? "var(--mk-mark-chevron)" : "var(--color-brick)";
  return (
    <span
      aria-hidden="true"
      className="mark"
      style={{
        width: size,
        height: size,
        // 27 % of the side, as on the brand board at every size (28 → 8, 64 → 17, 16 → 4).
        borderRadius: Math.round(size * 0.27),
        background: variant === "brick" ? "var(--color-brick)" : "var(--color-ink)",
      }}
    >
      <svg width={size * 0.56} height={size * 0.4667} viewBox="0 0 84 70">
        <path d={CHEVRON_1} fill="none" stroke={first} strokeWidth="15" strokeLinecap="round" strokeLinejoin="round" />
        <path d={CHEVRON_2} fill="none" stroke="var(--color-paper)" strokeWidth="15" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </span>
  );
}

/** Mark + « speedway » wordmark (Bricolage Grotesque bold, lowercase, tight tracking). */
export function SpeedwayLogo() {
  return (
    <>
      <SpeedwayMark />
      <span>speedway</span>
    </>
  );
}
