interface QRCodeGraphicProps {
  value: string;
  size?: number;
  className?: string;
}

/**
 * Renders a deterministic, crisp geometric QR-style SVG code seeded by the ticket code.
 */
export function QRCodeGraphic({ value, size = 120, className = '' }: QRCodeGraphicProps) {
  const grid = 21;
  let hash = 2166136261;
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }

  const isFinderArea = (r: number, c: number) => {
    const topLeft = r < 7 && c < 7;
    const topRight = r < 7 && c >= grid - 7;
    const bottomLeft = r >= grid - 7 && c < 7;
    return topLeft || topRight || bottomLeft;
  };

  const isFinderDark = (r: number, c: number) => {
    const checkBox = (lr: number, lc: number) => {
      if (lr === 0 || lr === 6 || lc === 0 || lc === 6) return true;
      if (lr >= 2 && lr <= 4 && lc >= 2 && lc <= 4) return true;
      return false;
    };
    if (r < 7 && c < 7) return checkBox(r, c);
    if (r < 7 && c >= grid - 7) return checkBox(r, c - (grid - 7));
    if (r >= grid - 7 && c < 7) return checkBox(r - (grid - 7), c);
    return false;
  };

  const cells: { x: number; y: number }[] = [];
  for (let r = 0; r < grid; r++) {
    for (let c = 0; c < grid; c++) {
      if (isFinderArea(r, c)) {
        if (isFinderDark(r, c)) cells.push({ x: c, y: r });
      } else {
        const seed = Math.abs(Math.imul(hash ^ (r * 31 + c * 17), 2654435761));
        if ((seed >>> 24) % 100 < 48) {
          cells.push({ x: c, y: r });
        }
      }
    }
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${grid + 2} ${grid + 2}`}
      className={`rounded-xl bg-white p-1 ${className}`}
      role="img"
      aria-label={`QR Code for ticket ${value}`}
    >
      <rect x="0" y="0" width={grid + 2} height={grid + 2} fill="#FFFFFF" rx="1.5" />
      {cells.map((cell, idx) => (
        <rect
          key={idx}
          x={cell.x + 1}
          y={cell.y + 1}
          width={0.95}
          height={0.95}
          rx={0.18}
          fill="#1E1B4B"
        />
      ))}
    </svg>
  );
}
