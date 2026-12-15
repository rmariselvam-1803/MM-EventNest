import { useMemo } from 'react';
import QRCode from 'qrcode';

interface QRCodeGraphicProps {
  value: string;
  size?: number;
  className?: string;
}

const QUIET_ZONE = 4;

/** Generates a single SVG path string representing all dark modules of a real QR matrix. */
export function buildQRCodeSvgMatrix(value: string): { totalSize: number; pathData: string } {
  const safeValue = value.trim() || 'MM-EVENTNEST';
  const qr = QRCode.create(safeValue, { errorCorrectionLevel: 'M' });
  const { modules } = qr;
  const moduleCount = modules.size;
  const totalSize = moduleCount + QUIET_ZONE * 2;
  const commands: string[] = [];

  for (let row = 0; row < moduleCount; row++) {
    for (let col = 0; col < moduleCount; col++) {
      if (modules.get(row, col)) {
        commands.push(`M${col + QUIET_ZONE} ${row + QUIET_ZONE}h1v1h-1z`);
      }
    }
  }

  return { totalSize, pathData: commands.join('') };
}

/** Downloads a high-contrast 512px PNG QR code pass ready for gate or coordinator scanning. */
export async function downloadQRCodePng(value: string, filename = 'mm-eventnest-pass.png'): Promise<void> {
  const safeValue = value.trim() || 'MM-EVENTNEST';
  const dataUrl = await QRCode.toDataURL(safeValue, {
    errorCorrectionLevel: 'M',
    width: 512,
    margin: 4,
    color: {
      dark: '#1E1B4B',
      light: '#FFFFFF',
    },
  });
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = filename.endsWith('.png') ? filename : `${filename}.png`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

/** Deterministic, ISO-scannable QR SVG generated directly from pass code / ticket ID. */
export function QRCodeGraphic({ value, size = 120, className = '' }: QRCodeGraphicProps) {
  const { totalSize, pathData } = useMemo(() => buildQRCodeSvgMatrix(value), [value]);

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${totalSize} ${totalSize}`}
      className={`rounded-xl bg-white p-2 border border-[#1E1B4B]/10 ${className}`}
      role="img"
      aria-label={`Scannable QR pass for ${value}`}
      shapeRendering="crispEdges"
    >
      <rect x={0} y={0} width={totalSize} height={totalSize} fill="#FFFFFF" />
      <path d={pathData} fill="#1E1B4B" />
    </svg>
  );
}
