import type { ToothStatus } from './types';

export interface ToothGeometry {
  /** Proportional anatomical slot width in SVG units */
  width: number;
  /** Vertical Curve-of-Spee offset (positive = toward occlusal plane) */
  archOffsetY: number;
  /** Root silhouette path in normalized 60x105 upper-tooth space (root y=4..48, CEJ y=46, crown y=44..98) */
  rootPath: string;
  /** Crown silhouette path in normalized 60x105 space */
  crownPath: string;
  /** Cervical CEJ collar curve where crown meets gingiva */
  cejPath: string;
  /** Labial/buccal glossy specular enamel reflection */
  glossPath: string;
  /** Subtle secondary enamel lobe / cusp contour line */
  contourPath: string;
  /** Root canal centerlines for RCT rendering */
  canalPaths: string[];
  /** Natural anatomical name */
  label: string;
}

/**
 * High-precision anatomical tooth geometry in a 60x105 coordinate system
 * (oriented as an UPPER RIGHT tooth: mesial = right, distal = left, roots curve slightly distally).
 * Left-side teeth mirror horizontally (`scale(-1, 1)`), and lower teeth mirror vertically (`scale(1, -1)`),
 * giving authentic bilateral symmetry and true distal root inclination across all 32 adult + 20 primary teeth.
 */
export function getToothGeometry(fdi: string): ToothGeometry {
  const quad = fdi[0] ?? '1';
  const pos = fdi[1] ?? '1';
  const isUpper = ['1', '2', '5', '6'].includes(quad);
  const isPrimary = ['5', '6', '7', '8'].includes(quad);
  const sideLabel = ['1', '4', '5', '8'].includes(quad) ? 'Right' : 'Left';
  const archLabel = isUpper ? 'Upper' : 'Lower';

  // --- PRIMARY (PEDIATRIC) DENTITION ---
  if (isPrimary) {
    if (pos === '1') {
      return {
        width: 40,
        archOffsetY: 3,
        label: `${archLabel} ${sideLabel} Primary Central Incisor`,
        rootPath: 'M 20 47 C 20 33, 21 17, 27 11 C 32 14, 38 30, 39 47 Z',
        crownPath:
          'M 16 46 C 14 55, 14 75, 16 86 C 17 91, 23 92, 30 92 C 37 92, 43 91, 44 86 C 46 75, 46 55, 44 46 C 38 49, 22 49, 16 46 Z',
        cejPath: 'M 16 46 Q 30 51 44 46',
        glossPath: 'M 21 54 C 19 63, 19 75, 22 83',
        contourPath: 'M 20 85 Q 30 88 40 85',
        canalPaths: ['M 28 15 Q 29 34 30 58'],
      };
    }
    if (pos === '2') {
      return {
        width: 36,
        archOffsetY: 2,
        label: `${archLabel} ${sideLabel} Primary Lateral Incisor`,
        rootPath: 'M 21 47 C 21 34, 22 19, 27 13 C 33 17, 37 32, 38 47 Z',
        crownPath:
          'M 18 46 C 16 55, 16 74, 18 85 C 19 90, 24 91, 30 91 C 36 91, 41 89, 42 84 C 44 74, 44 55, 42 46 C 36 49, 24 49, 18 46 Z',
        cejPath: 'M 18 46 Q 30 51 42 46',
        glossPath: 'M 22 54 C 21 63, 21 74, 23 82',
        contourPath: 'M 22 84 Q 30 86 38 83',
        canalPaths: ['M 28 17 Q 29 35 30 58'],
      };
    }
    if (pos === '3') {
      return {
        width: 38,
        archOffsetY: 2,
        label: `${archLabel} ${sideLabel} Primary Canine`,
        rootPath: 'M 20 47 C 20 31, 22 14, 27 7 C 34 13, 38 30, 39 47 Z',
        crownPath:
          'M 16 46 C 13 55, 13 70, 16 80 C 19 86, 25 94, 30 95 C 35 94, 41 86, 44 80 C 47 70, 47 55, 44 46 C 37 50, 23 50, 16 46 Z',
        cejPath: 'M 16 46 Q 30 52 44 46',
        glossPath: 'M 22 54 C 21 65, 22 76, 26 85',
        contourPath: 'M 30 54 L 30 89',
        canalPaths: ['M 28 11 Q 29 33 30 60'],
      };
    }
    // Primary 1st & 2nd Molars (flared wide roots for permanent tooth bud space)
    return {
      width: pos === '5' ? 48 : 44,
      archOffsetY: 0,
      label: `${archLabel} ${sideLabel} Primary ${pos === '4' ? '1st' : '2nd'} Molar`,
      rootPath: isUpper
        ? 'M 11 47 C 8 33, 4 19, 9 11 C 14 10, 18 22, 22 33 C 25 22, 27 11, 30 9 C 34 11, 36 22, 38 33 C 42 22, 46 10, 51 11 C 56 19, 52 33, 49 47 Z'
        : 'M 11 47 C 8 32, 6 18, 12 10 C 18 10, 22 23, 27 34 C 29 37, 31 37, 33 34 C 38 23, 42 10, 48 10 C 54 18, 52 32, 49 47 Z',
      crownPath:
        'M 10 46 C 6 54, 6 73, 9 84 C 12 91, 19 93, 26 90 C 29 88, 31 88, 34 90 C 41 93, 48 91, 51 84 C 54 73, 54 54, 50 46 C 41 50, 19 50, 10 46 Z',
      cejPath: 'M 10 46 Q 30 52 50 46',
      glossPath: 'M 14 54 C 12 63, 12 75, 16 83',
      contourPath: 'M 17 77 Q 30 71 43 77 M 30 66 L 30 84',
      canalPaths: isUpper
        ? ['M 11 14 Q 16 32 23 54', 'M 30 13 L 30 54', 'M 49 14 Q 44 32 37 54']
        : ['M 14 14 Q 18 32 24 54', 'M 46 14 Q 42 32 36 54'],
    };
  }

  // --- ADULT PERMANENT DENTITION ---
  // 1: Central Incisor
  if (pos === '1') {
    if (isUpper) {
      return {
        width: 48,
        archOffsetY: 5,
        label: `Upper ${sideLabel} Central Incisor`,
        rootPath: 'M 16 47 C 16 32, 18 14, 26 6 C 34 10, 41 28, 43 47 Z',
        crownPath:
          'M 12 46 C 9 56, 9 79, 11 91 C 13 96, 19 97, 30 97 C 41 97, 47 95, 49 90 C 51 78, 51 56, 48 46 C 40 50, 20 50, 12 46 Z',
        cejPath: 'M 12 46 Q 30 52 48 46',
        glossPath: 'M 17 54 C 15 66, 15 79, 18 89',
        contourPath: 'M 16 88 Q 30 91 44 88 M 24 56 C 23 68, 23 78, 24 85 M 36 56 C 37 68, 37 78, 36 85',
        canalPaths: ['M 27 10 Q 29 32 30 62'],
      };
    }
    // Lower Central Incisor (narrow, delicate chisel crown)
    return {
      width: 35,
      archOffsetY: 4,
      label: `Lower ${sideLabel} Central Incisor`,
      rootPath: 'M 21 47 C 21 32, 22 15, 28 8 C 34 13, 38 30, 39 47 Z',
      crownPath:
        'M 18 46 C 16 57, 16 79, 18 91 C 19 95, 24 96, 30 96 C 36 96, 41 95, 42 91 C 44 79, 44 57, 42 46 C 36 49, 24 49, 18 46 Z',
      cejPath: 'M 18 46 Q 30 50 42 46',
      glossPath: 'M 22 55 C 21 66, 21 79, 23 88',
      contourPath: 'M 21 89 Q 30 91 39 89',
      canalPaths: ['M 29 12 Q 30 33 30 62'],
    };
  }

  // 2: Lateral Incisor
  if (pos === '2') {
    if (isUpper) {
      return {
        width: 40,
        archOffsetY: 3,
        label: `Upper ${sideLabel} Lateral Incisor`,
        rootPath: 'M 19 47 C 18 33, 19 16, 25 8 C 33 12, 39 29, 41 47 Z',
        crownPath:
          'M 15 46 C 12 56, 12 76, 15 88 C 17 93, 23 94, 30 94 C 37 94, 43 92, 45 87 C 47 76, 47 56, 44 46 C 37 50, 22 50, 15 46 Z',
        cejPath: 'M 15 46 Q 30 51 44 46',
        glossPath: 'M 20 54 C 18.5 65, 18.5 76, 21 85',
        contourPath: 'M 19 86 Q 30 89 41 85',
        canalPaths: ['M 26 12 Q 28 33 30 60'],
      };
    }
    return {
      width: 37,
      archOffsetY: 3,
      label: `Lower ${sideLabel} Lateral Incisor`,
      rootPath: 'M 20 47 C 20 32, 21 14, 27 7 C 34 12, 38 30, 40 47 Z',
      crownPath:
        'M 17 46 C 15 56, 15 78, 17 90 C 18 94, 23 95, 30 95 C 37 95, 42 94, 43 89 C 45 78, 45 56, 43 46 C 36 49, 24 49, 17 46 Z',
      cejPath: 'M 17 46 Q 30 50 43 46',
      glossPath: 'M 21 55 C 20 66, 20 78, 22 87',
      contourPath: 'M 20 88 Q 30 90 40 87',
      canalPaths: ['M 28 11 Q 29 33 30 61'],
    };
  }

  // 3: Canine (Longest root + pointed cusp)
  if (pos === '3') {
    return {
      width: 44,
      archOffsetY: 4,
      label: `${archLabel} ${sideLabel} Canine`,
      rootPath: 'M 18 47 C 17 30, 18 11, 26 3 C 35 9, 40 28, 42 47 Z',
      crownPath:
        'M 14 46 C 10 56, 10 73, 14 84 C 18 91, 24 98, 30 100 C 36 98, 42 91, 46 84 C 50 73, 50 56, 46 46 C 38 51, 22 51, 14 46 Z',
      cejPath: 'M 14 46 Q 30 52 46 46',
      glossPath: 'M 21 54 C 19 66, 20 79, 25 90',
      contourPath: 'M 30 53 L 30 94',
      canalPaths: ['M 27 7 Q 29 32 30 64'],
    };
  }

  // 4 & 5: Premolars (Bicuspid silhouette; Upper 1st Premolar bifurcated)
  if (pos === '4' || pos === '5') {
    const isBifurcated = isUpper && pos === '4';
    return {
      width: 45,
      archOffsetY: 2,
      label: `${archLabel} ${sideLabel} ${pos === '4' ? '1st' : '2nd'} Premolar`,
      rootPath: isBifurcated
        ? 'M 16 47 C 14 33, 12 16, 18 7 C 23 7, 25 19, 29 30 C 33 19, 36 8, 41 9 C 46 17, 45 33, 44 47 Z'
        : 'M 17 47 C 16 32, 18 14, 25 6 C 34 11, 40 29, 43 47 Z',
      crownPath:
        'M 13 46 C 9 55, 9 74, 13 85 C 16 92, 23 95, 30 92 C 37 95, 44 92, 47 85 C 51 74, 51 55, 47 46 C 39 50, 21 50, 13 46 Z',
      cejPath: 'M 13 46 Q 30 51 47 46',
      glossPath: 'M 18 54 C 16 64, 16 76, 19 84',
      contourPath: 'M 19 80 Q 30 74 41 80 M 30 70 L 30 85',
      canalPaths: isBifurcated
        ? ['M 20 11 Q 22 31 26 56', 'M 39 13 Q 36 31 33 56']
        : ['M 27 11 Q 29 33 30 60'],
    };
  }

  // 6, 7, 8: Molars (Broad multi-cusped; Upper = 3 curved roots, Lower = 2 curved bifurcated roots)
  const isThirdMolar = pos === '8';
  const width = pos === '6' ? 58 : pos === '7' ? 54 : 49;
  const rootPath = isUpper
    ? isThirdMolar
      ? 'M 12 47 C 11 33, 11 19, 17 11 C 21 11, 23 20, 27 29 C 29 19, 31 11, 35 10 C 40 12, 42 22, 44 31 C 46 21, 48 14, 51 16 C 53 24, 50 36, 48 47 Z'
      : 'M 10 47 C 8 32, 5 16, 11 7 C 16 6, 19 18, 22 31 C 25 18, 27 7, 32 5 C 37 7, 38 18, 40 31 C 43 18, 46 7, 51 8 C 56 17, 53 32, 50 47 Z'
    : isThirdMolar
      ? 'M 12 47 C 10 34, 9 19, 16 11 C 22 11, 25 23, 29 34 C 31 36, 33 36, 35 34 C 39 23, 41 13, 46 13 C 51 20, 50 34, 48 47 Z'
      : 'M 9 47 C 7 32, 6 15, 13 7 C 20 7, 23 21, 27 34 C 29 37, 31 37, 33 34 C 37 21, 41 8, 48 8 C 54 16, 53 32, 51 47 Z';

  return {
    width,
    archOffsetY: isThirdMolar ? -2 : 0,
    label: `${archLabel} ${sideLabel} ${pos === '6' ? '1st' : pos === '7' ? '2nd' : '3rd (Wisdom)'} Molar`,
    rootPath,
    crownPath:
      'M 8 46 C 4 55, 4 75, 8 87 C 11 94, 18 96, 25 93 C 28 91, 32 91, 35 93 C 42 96, 49 94, 52 87 C 56 75, 56 55, 52 46 C 42 51, 18 51, 8 46 Z',
    cejPath: 'M 8 46 Q 30 53 52 46',
    glossPath: 'M 13 54 C 11 65, 11 77, 15 86',
    contourPath: 'M 14 78 Q 22 72 30 78 Q 38 72 46 78 M 30 63 L 30 88',
    canalPaths: isUpper
      ? ['M 13 11 Q 17 31 24 56', 'M 32 9 L 30 56', 'M 49 12 Q 44 31 36 56']
      : ['M 15 11 Q 19 31 25 56', 'M 46 12 Q 42 31 35 56'],
  };
}

export function getStatusAccent(status: ToothStatus): string {
  switch (status) {
    case 'CARIES':
      return '#DC2626';
    case 'FILLED':
      return '#2563EB';
    case 'CROWN':
      return '#D97706';
    case 'RCT':
      return '#7C3AED';
    case 'IMPLANT':
      return '#059669';
    case 'EXTRACTION_NEEDED':
      return '#E11D48';
    case 'ORTHO_BRACKET':
      return '#0891B2';
    case 'MISSING':
      return '#64748B';
    default:
      return '#0284C7';
  }
}
