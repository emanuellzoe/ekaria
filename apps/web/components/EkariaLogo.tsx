/** The Ekaria mark: a forward-leaning "e" whose middle stroke shoots up like a breakout candle. */
export const EKARIA_PATH = "M30 6 H90 Q96 6 94 12 L91 21 Q89 26 83 26 H44 L41 36 H68 L122 2 L101 47 Q98 53 92 53 H33 L29 66 H80 Q86 66 84 72 L81 82 Q79 88 73 88 H9 Q3 88 5 82 L24 12 Q26 6 30 6Z";

export function EkariaMark({ size = 28, color = "currentColor", title }: { size?: number; color?: string; title?: string }) {
  return (
    <svg viewBox="0 0 126 92" width={size} height={(size * 92) / 126} role={title ? "img" : undefined} aria-hidden={title ? undefined : true}>
      {title && <title>{title}</title>}
      <path fill={color} d={EKARIA_PATH} />
    </svg>
  );
}
