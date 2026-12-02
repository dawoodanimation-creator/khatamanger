/**
 * Pure ISO/IEC 15417 Code 128 Set B encoder.
 * Supports all printable ASCII characters (0x20 - 0x7E) without external dependencies.
 */

// 107 bar/space width patterns (6 elements each, except Stop = 106 which has 7 elements)
const CODE128_PATTERNS: readonly string[] = [
  '212222', '222122', '222221', '121223', '121322', '131222', '122213', '122312', '132212', '221213',
  '221312', '231212', '112232', '122132', '122231', '113222', '123122', '123221', '223211', '221132',
  '221231', '213212', '223112', '312131', '311222', '321122', '321221', '312212', '322112', '322211',
  '212123', '212321', '232121', '111323', '131123', '131321', '112313', '132113', '132311', '211313',
  '231113', '231311', '112133', '112331', '132131', '113123', '113321', '133121', '313121', '211331',
  '231131', '213113', '213311', '213131', '311123', '311321', '331121', '312113', '312311', '332111',
  '314111', '221411', '431111', '111224', '111422', '121124', '121421', '141122', '141221', '112214',
  '112412', '122114', '122411', '142112', '142211', '241211', '221114', '413111', '241112', '134111',
  '111242', '121142', '121241', '114212', '124112', '124211', '411212', '421112', '421211', '212141',
  '214121', '412121', '111143', '111341', '131141', '114113', '114311', '411113', '411311', '113141',
  '114131', '311141', '411131', '211412', '211214', '211232', '2331112',
];

const START_B = 104;
const STOP_CODE = 106;

export interface Code128Encoded {
  /** Alternating bar/space widths in modules (starting with a bar). */
  widths: number[];
  /** Total width in modules (excluding quiet zones). */
  totalModules: number;
  /** Symbol indices encoded (Start B, data..., checksum, Stop). */
  codes: number[];
  /** Mod-103 checksum value. */
  checksum: number;
}

/**
 * Encodes a string using Code 128 Set B.
 * Non-printable ASCII characters are replaced with '?' so output is always valid.
 */
export function encodeCode128B(input: string): Code128Encoded {
  const sanitized = input.length > 0 ? input : '0';
  const codes: number[] = [START_B];
  let weightedSum = START_B;

  for (let i = 0; i < sanitized.length; i++) {
    const charCode = sanitized.charCodeAt(i);
    const val = charCode >= 32 && charCode <= 126 ? charCode - 32 : 31; // fallback '?' (63 - 32 = 31)
    codes.push(val);
    weightedSum += val * (i + 1);
  }

  const checksum = weightedSum % 103;
  codes.push(checksum);
  codes.push(STOP_CODE);

  const widths: number[] = [];
  let totalModules = 0;

  for (const code of codes) {
    const pattern = CODE128_PATTERNS[code];
    for (let j = 0; j < pattern.length; j++) {
      const w = Number(pattern[j]);
      widths.push(w);
      totalModules += w;
    }
  }

  return { widths, totalModules, codes, checksum };
}

/**
 * Converts a Code128Encoded result into bar x/width rectangles for SVG rendering.
 */
export function code128ToSvgBars(
  encoded: Code128Encoded,
  quietZoneModules = 10
): { viewBoxWidth: number; bars: Array<{ x: number; width: number }> } {
  const bars: Array<{ x: number; width: number }> = [];
  let cursor = quietZoneModules;

  for (let i = 0; i < encoded.widths.length; i++) {
    const w = encoded.widths[i];
    if (i % 2 === 0) {
      bars.push({ x: cursor, width: w });
    }
    cursor += w;
  }

  return {
    viewBoxWidth: encoded.totalModules + quietZoneModules * 2,
    bars,
  };
}
