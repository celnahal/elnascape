// The depth's strengths: how strongly a row, and a row's label, is drawn where the rows are cut
// (setDepth). Pure, so that it is tested; the live scape reads the two strengths under the cut from
// CSS (--elnascape-below-depth, --elnascape-below-depth-labels) and draws with these (scape.ts).
//
// The labels have a strength of their own, first asked for by the sports site's Memory box: the rows
// under the cut gone, and the rows' labels drawn as those above them, still clickable.

/** How strongly a row's label under the cut is drawn by default, where the rows there are drawn. */
export const LABEL_UNDER = 0.5;

/**
 * How strongly row k (its stretches are k + 1 periods long) is drawn when d rows are shown: in full
 * above the cut, `under` beneath it, and between the two while the cut glides (d a fraction).
 */
export function depthWeight(k: number, d: number, under: number): number {
  if (k + 1 <= d) return 1;
  return under + (1 - under) * Math.min(1, Math.max(0, d - k));
}

/**
 * How strongly a row's label under the cut is drawn: the host's own (`labels`, 0 to 1), or by default
 * (`labels` null) half strength where the rows there are drawn at all (never fainter than they are),
 * and not at all where they aren't. A label at 0 is left out, and can't be clicked (clickRows).
 */
export function labelUnder(rows: number, labels: number | null): number {
  if (labels !== null) return labels;
  return rows > 0 ? Math.max(rows, LABEL_UNDER) : 0;
}
