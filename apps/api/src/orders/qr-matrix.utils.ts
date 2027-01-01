/**
 * Pure TypeScript ISO/IEC 18004 QR Code Generator (Byte Mode, ECC Level L, Versions 1..10).
 * Zero external dependencies — outputs boolean[][] modules and crisp compact SVGs.
 */

interface QrVersionSpec {
  version: number;
  dataCodewords: number;
  ecPerBlock: number;
  blocks: Array<[number, number]>; // [blockCount, dataCodewordsPerBlock]
  alignmentCenters: number[];
}

const QR_VERSIONS_L: QrVersionSpec[] = [
  { version: 1, dataCodewords: 19, ecPerBlock: 7, blocks: [[1, 19]], alignmentCenters: [] },
  { version: 2, dataCodewords: 34, ecPerBlock: 10, blocks: [[1, 34]], alignmentCenters: [6, 18] },
  { version: 3, dataCodewords: 55, ecPerBlock: 15, blocks: [[1, 55]], alignmentCenters: [6, 22] },
  { version: 4, dataCodewords: 80, ecPerBlock: 20, blocks: [[1, 80]], alignmentCenters: [6, 26] },
  { version: 5, dataCodewords: 108, ecPerBlock: 26, blocks: [[1, 108]], alignmentCenters: [6, 30] },
  { version: 6, dataCodewords: 136, ecPerBlock: 18, blocks: [[2, 68]], alignmentCenters: [6, 34] },
  { version: 7, dataCodewords: 156, ecPerBlock: 20, blocks: [[2, 78]], alignmentCenters: [6, 22, 38] },
  { version: 8, dataCodewords: 194, ecPerBlock: 24, blocks: [[2, 97]], alignmentCenters: [6, 24, 42] },
  { version: 9, dataCodewords: 232, ecPerBlock: 30, blocks: [[2, 116]], alignmentCenters: [6, 26, 46] },
  { version: 10, dataCodewords: 274, ecPerBlock: 18, blocks: [[2, 68], [2, 69]], alignmentCenters: [6, 28, 50] },
];

const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);

(() => {
  let x = 1;
  for (let i = 0; i < 255; i += 1) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i += 1) {
    GF_EXP[i] = GF_EXP[i - 255]!;
  }
})();

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a]! + GF_LOG[b]!]!;
}

function rsGeneratorPoly(degree: number): number[] {
  let poly = [1];
  for (let i = 0; i < degree; i += 1) {
    const next = new Array<number>(poly.length + 1).fill(0);
    const factor = GF_EXP[i]!;
    for (let j = 0; j < poly.length; j += 1) {
      next[j]! ^= poly[j]!;
      next[j + 1]! ^= gfMul(poly[j]!, factor);
    }
    poly = next;
  }
  return poly;
}

function rsComputeEc(data: number[], ecLength: number): number[] {
  const gen = rsGeneratorPoly(ecLength);
  const res = new Array<number>(data.length + ecLength).fill(0);
  for (let i = 0; i < data.length; i += 1) res[i] = data[i]!;
  for (let i = 0; i < data.length; i += 1) {
    const coef = res[i]!;
    if (coef !== 0) {
      for (let j = 1; j < gen.length; j += 1) {
        res[i + j]! ^= gfMul(gen[j]!, coef);
      }
    }
  }
  return res.slice(data.length);
}

function selectSpecForPayload(bytesLength: number): { spec: QrVersionSpec; usableBytes: number } {
  for (const spec of QR_VERSIONS_L) {
    const countBits = spec.version >= 10 ? 16 : 8;
    const overheadBits = 4 + countBits;
    const maxDataBytes = Math.floor((spec.dataCodewords * 8 - overheadBits) / 8);
    if (bytesLength <= maxDataBytes) {
      return { spec, usableBytes: bytesLength };
    }
  }
  const fallback = QR_VERSIONS_L[QR_VERSIONS_L.length - 1]!;
  const maxDataBytes = Math.floor((fallback.dataCodewords * 8 - 20) / 8);
  return { spec: fallback, usableBytes: maxDataBytes };
}

function encodeCodewords(payloadBytes: Uint8Array, spec: QrVersionSpec): number[] {
  const bitBuffer: number[] = [];
  const pushBits = (val: number, count: number) => {
    for (let i = count - 1; i >= 0; i -= 1) {
      bitBuffer.push((val >>> i) & 1);
    }
  };

  // Byte mode: 0100
  pushBits(0b0100, 4);
  pushBits(payloadBytes.length, spec.version >= 10 ? 16 : 8);
  for (const b of payloadBytes) {
    pushBits(b, 8);
  }

  const totalDataBits = spec.dataCodewords * 8;
  const terminatorLen = Math.min(4, Math.max(0, totalDataBits - bitBuffer.length));
  pushBits(0, terminatorLen);

  while (bitBuffer.length % 8 !== 0) {
    bitBuffer.push(0);
  }

  const padBytes = [0xec, 0x11];
  let padIdx = 0;
  while (bitBuffer.length < totalDataBits) {
    pushBits(padBytes[padIdx % 2]!, 8);
    padIdx += 1;
  }

  const rawData: number[] = [];
  for (let i = 0; i < bitBuffer.length; i += 8) {
    let val = 0;
    for (let j = 0; j < 8; j += 1) {
      val = (val << 1) | (bitBuffer[i + j] ?? 0);
    }
    rawData.push(val);
  }

  const dataBlocks: number[][] = [];
  const ecBlocks: number[][] = [];
  let cursor = 0;
  for (const [count, len] of spec.blocks) {
    for (let b = 0; b < count; b += 1) {
      const slice = rawData.slice(cursor, cursor + len);
      cursor += len;
      dataBlocks.push(slice);
      ecBlocks.push(rsComputeEc(slice, spec.ecPerBlock));
    }
  }

  const interleaved: number[] = [];
  const maxDataLen = Math.max(...dataBlocks.map((b) => b.length));
  for (let i = 0; i < maxDataLen; i += 1) {
    for (const blk of dataBlocks) {
      if (i < blk.length) interleaved.push(blk[i]!);
    }
  }
  for (let i = 0; i < spec.ecPerBlock; i += 1) {
    for (const blk of ecBlocks) {
      if (i < blk.length) interleaved.push(blk[i]!);
    }
  }

  return interleaved;
}

function computeFormatBits(maskPattern: number): number {
  // ECC Level L = 01
  const data = (0b01 << 3) | (maskPattern & 0x7);
  let rem = data << 10;
  const poly = 0b10100110111;
  for (let i = 14; i >= 10; i -= 1) {
    if ((rem >>> i) & 1) {
      rem ^= poly << (i - 10);
    }
  }
  return ((data << 10) | rem) ^ 0b101010000010010;
}

function computeVersionBits(version: number): number {
  let rem = version << 12;
  const poly = 0x1f25;
  for (let i = 17; i >= 12; i -= 1) {
    if ((rem >>> i) & 1) {
      rem ^= poly << (i - 12);
    }
  }
  return (version << 12) | rem;
}

function buildMatrixTemplate(spec: QrVersionSpec): {
  size: number;
  modules: boolean[][];
  isFunction: boolean[][];
} {
  const size = 17 + 4 * spec.version;
  const modules = Array.from({ length: size }, () => new Array<boolean>(size).fill(false));
  const isFunction = Array.from({ length: size }, () => new Array<boolean>(size).fill(false));

  const setFunc = (r: number, c: number, val: boolean) => {
    if (r >= 0 && r < size && c >= 0 && c < size) {
      modules[r]![c] = val;
      isFunction[r]![c] = true;
    }
  };

  const drawFinder = (top: number, left: number) => {
    for (let dy = -1; dy <= 7; dy += 1) {
      for (let dx = -1; dx <= 7; dx += 1) {
        const r = top + dy;
        const c = left + dx;
        if (r < 0 || r >= size || c < 0 || c >= size) continue;
        const inside = dy >= 0 && dy <= 6 && dx >= 0 && dx <= 6;
        const on =
          inside &&
          (dy === 0 ||
            dy === 6 ||
            dx === 0 ||
            dx === 6 ||
            (dy >= 2 && dy <= 4 && dx >= 2 && dx <= 4));
        setFunc(r, c, on);
      }
    }
  };

  drawFinder(0, 0);
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);

  // Timing patterns
  for (let i = 8; i < size - 8; i += 1) {
    const val = i % 2 === 0;
    setFunc(6, i, val);
    setFunc(i, 6, val);
  }

  // Alignment patterns
  const centers = spec.alignmentCenters;
  for (let i = 0; i < centers.length; i += 1) {
    for (let j = 0; j < centers.length; j += 1) {
      const cy = centers[i]!;
      const cx = centers[j]!;
      const overlapsFinder =
        (cy <= 8 && cx <= 8) ||
        (cy <= 8 && cx >= size - 8) ||
        (cy >= size - 8 && cx <= 8);
      if (overlapsFinder) continue;
      for (let dy = -2; dy <= 2; dy += 1) {
        for (let dx = -2; dx <= 2; dx += 1) {
          const dist = Math.max(Math.abs(dy), Math.abs(dx));
          setFunc(cy + dy, cx + dx, dist !== 1);
        }
      }
    }
  }

  // Dark module
  setFunc(size - 8, 8, true);

  // Reserve format info strips
  for (let i = 0; i <= 8; i += 1) {
    if (!isFunction[8]![i]) setFunc(8, i, false);
    if (!isFunction[i]![8]) setFunc(i, 8, false);
  }
  for (let i = size - 8; i < size; i += 1) {
    if (!isFunction[8]![i]) setFunc(8, i, false);
  }
  for (let i = size - 7; i < size; i += 1) {
    if (!isFunction[i]![8]) setFunc(i, 8, false);
  }

  // Version info (v >= 7)
  if (spec.version >= 7) {
    const vBits = computeVersionBits(spec.version);
    for (let i = 0; i < 18; i += 1) {
      const bit = Boolean((vBits >>> i) & 1);
      const a = Math.floor(i / 3);
      const b = (i % 3) + size - 11;
      setFunc(a, b, bit);
      setFunc(b, a, bit);
    }
  }

  return { size, modules, isFunction };
}

function applyFormatInfo(modules: boolean[][], size: number, mask: number): void {
  const fmt = computeFormatBits(mask);
  for (let i = 0; i <= 5; i += 1) {
    const bit = Boolean((fmt >>> i) & 1);
    modules[8]![i] = bit;
    modules[size - 1 - i]![8] = bit;
  }
  modules[8]![7] = Boolean((fmt >>> 6) & 1);
  modules[size - 7]![8] = Boolean((fmt >>> 6) & 1);
  modules[8]![8] = Boolean((fmt >>> 7) & 1);
  modules[8]![size - 8] = Boolean((fmt >>> 7) & 1);
  modules[7]![8] = Boolean((fmt >>> 8) & 1);
  modules[8]![size - 7] = Boolean((fmt >>> 8) & 1);
  for (let i = 9; i < 15; i += 1) {
    const bit = Boolean((fmt >>> i) & 1);
    modules[14 - i]![8] = bit;
    modules[8]![size - 15 + i] = bit;
  }
}

function placeCodewords(
  modules: boolean[][],
  isFunction: boolean[][],
  size: number,
  codewords: number[],
): void {
  let bitIndex = 0;
  const totalBits = codewords.length * 8;
  let upward = true;

  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let step = 0; step < size; step += 1) {
      const r = upward ? size - 1 - step : step;
      for (let colOffset = 0; colOffset < 2; colOffset += 1) {
        const c = right - colOffset;
        if (!isFunction[r]![c]) {
          let dark = false;
          if (bitIndex < totalBits) {
            const cw = codewords[bitIndex >>> 3] ?? 0;
            dark = Boolean((cw >>> (7 - (bitIndex & 7))) & 1);
            bitIndex += 1;
          }
          modules[r]![c] = dark;
        }
      }
    }
    upward = !upward;
  }
}

function maskCondition(mask: number, r: number, c: number): boolean {
  switch (mask) {
    case 0:
      return (r + c) % 2 === 0;
    case 1:
      return r % 2 === 0;
    case 2:
      return c % 3 === 0;
    case 3:
      return (r + c) % 3 === 0;
    case 4:
      return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
    case 5:
      return ((r * c) % 2) + ((r * c) % 3) === 0;
    case 6:
      return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
    default:
      return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
  }
}

function scoreMaskPenalty(modules: boolean[][], size: number): number {
  let penalty = 0;
  // Rule 1: adjacent same-color runs
  for (let r = 0; r < size; r += 1) {
    let runColor = modules[r]![0]!;
    let runLen = 1;
    for (let c = 1; c < size; c += 1) {
      if (modules[r]![c]! === runColor) {
        runLen += 1;
      } else {
        if (runLen >= 5) penalty += 3 + (runLen - 5);
        runColor = modules[r]![c]!;
        runLen = 1;
      }
    }
    if (runLen >= 5) penalty += 3 + (runLen - 5);
  }
  for (let c = 0; c < size; c += 1) {
    let runColor = modules[0]![c]!;
    let runLen = 1;
    for (let r = 1; r < size; r += 1) {
      if (modules[r]![c]! === runColor) {
        runLen += 1;
      } else {
        if (runLen >= 5) penalty += 3 + (runLen - 5);
        runColor = modules[r]![c]!;
        runLen = 1;
      }
    }
    if (runLen >= 5) penalty += 3 + (runLen - 5);
  }
  // Rule 2: 2x2 blocks
  for (let r = 0; r < size - 1; r += 1) {
    for (let c = 0; c < size - 1; c += 1) {
      const v = modules[r]![c]!;
      if (
        modules[r]![c + 1] === v &&
        modules[r + 1]![c] === v &&
        modules[r + 1]![c + 1] === v
      ) {
        penalty += 3;
      }
    }
  }
  // Rule 4: dark ratio balance
  let darkCount = 0;
  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      if (modules[r]![c]) darkCount += 1;
    }
  }
  const pct = (darkCount * 100) / (size * size);
  const k = Math.floor(Math.abs(pct - 50) / 5);
  penalty += k * 10;
  return penalty;
}

export function generateQrMatrix(text: string): boolean[][] {
  const input = text && text.trim().length > 0 ? text.trim() : "KRA-ETIMS";
  const rawBytes = new TextEncoder().encode(input);
  const { spec, usableBytes } = selectSpecForPayload(rawBytes.length);
  const payload = rawBytes.subarray(0, usableBytes);
  const codewords = encodeCodewords(payload, spec);
  const { size, modules, isFunction } = buildMatrixTemplate(spec);
  placeCodewords(modules, isFunction, size, codewords);

  let bestMask = 0;
  let bestScore = Number.POSITIVE_INFINITY;
  let bestMatrix: boolean[][] | null = null;

  for (let mask = 0; mask < 8; mask += 1) {
    const candidate = modules.map((row) => [...row]);
    for (let r = 0; r < size; r += 1) {
      for (let c = 0; c < size; c += 1) {
        if (!isFunction[r]![c] && maskCondition(mask, r, c)) {
          candidate[r]![c] = !candidate[r]![c]!;
        }
      }
    }
    applyFormatInfo(candidate, size, mask);
    const score = scoreMaskPenalty(candidate, size);
    if (score < bestScore) {
      bestScore = score;
      bestMask = mask;
      bestMatrix = candidate;
    }
  }

  void bestMask;
  return bestMatrix ?? modules;
}

export function renderQrSvg(text: string, sizePx = 88): string {
  const matrix = generateQrMatrix(text);
  const quiet = 2;
  const n = matrix.length;
  const view = n + quiet * 2;
  const pathParts: string[] = [];

  for (let r = 0; r < n; r += 1) {
    const row = matrix[r]!;
    for (let c = 0; c < n; c += 1) {
      if (row[c]) {
        pathParts.push(`M${c + quiet},${r + quiet}h1v1h-1z`);
      }
    }
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${sizePx}" height="${sizePx}" viewBox="0 0 ${view} ${view}" shape-rendering="crispEdges" role="img" aria-label="KRA eTIMS Verification QR Code"><rect width="${view}" height="${view}" fill="#ffffff"/><path d="${pathParts.join("")}" fill="#111827"/></svg>`;
}
