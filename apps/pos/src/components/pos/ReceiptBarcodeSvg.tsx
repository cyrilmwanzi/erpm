interface ReceiptBarcodeSvgProps {
  value: string;
}

export function ReceiptBarcodeSvg({ value }: ReceiptBarcodeSvgProps) {
  const clean = value.trim() || 'POS-4082';
  const bars: Array<{ x: number; w: number }> = [];
  let cursor = 4;

  for (let i = 0; i < clean.length; i += 1) {
    const code = clean.charCodeAt(i);
    for (let bit = 0; bit < 4; bit += 1) {
      const width = ((code >> bit) & 1) === 1 ? 2.4 : 1.2;
      bars.push({ x: cursor, w: width });
      cursor += width + (((code >> (bit + 2)) & 1) === 1 ? 1.8 : 1.1);
    }
  }

  const totalWidth = Math.max(120, Math.ceil(cursor + 4));

  return (
    <div className="flex flex-col items-center gap-1 pt-2">
      <svg
        viewBox={`0 0 ${totalWidth} 32`}
        className="w-full max-w-[190px] h-7 text-foreground"
        aria-label={`Receipt barcode ${clean}`}
      >
        {bars.map((bar, idx) => (
          <rect
            key={`${bar.x}-${idx}`}
            x={bar.x}
            y={2}
            width={bar.w}
            height={28}
            fill="currentColor"
          />
        ))}
      </svg>
      <span className="font-mono-tabular text-[10px] tracking-widest text-muted-foreground">
        *{clean}*
      </span>
    </div>
  );
}
