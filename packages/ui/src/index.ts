/** Same values as tokens.css, for canvas drawing. */
export const colors = {
  ink: '#2b1d2a',
  paper: '#f4ead5',
  paper2: '#e3cfa8',
  gold: '#f0c85a',
  berry: '#c84b4b',
  leaf: '#6a9a4a',
  plum: '#54468a',
  cave0: '#1f1830',
  cave2: '#352a4e',
  crystal: '#8fe0ea',
} as const;

/** Art is drawn on a 210×98 canvas and scaled 4× to the 840×392 landscape stage. */
export const STAGE = { artWidth: 210, artHeight: 98, scale: 4 } as const;
