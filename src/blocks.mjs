import { validIndex } from './stock.mjs';
import { validate, arrangement } from './matching.mjs';
import { gradeTable, profiles } from './profiles.mjs';

/*
 * Bilateral block audit over registered grade tables.
 *
 * Definitions (fixed by the workroom charter):
 *   weak block   = BOTH sides strictly prefer the proposed partner
 *                  (proposed grade < current grade for each side);
 *   strong block = BOTH sides are no worse off (proposed grade <= current)
 *                  and at least one side strictly improves.
 * A shared tie grade makes proposed == current on that side: that side is
 * indifferent, so the pair can never be a weak block but can be a strong one.
 *
 * Grade rows may be null (a physical card that has not been read yet).  With
 * missing evidence the audit only ever counts a block that is already proved
 * from read cards; a comparison that a read card already rules out is Clear;
 * everything else stays Unknown (pending evidence).  A covered card is a null
 * row and is never replaced by the source table.
 */

export function auditGrades(pairs, grades, criterion = 'weak') {
  validate(pairs);
  if (pairs.length !== 5) throw new Error('Read the whole actual arrangement before checking bilateral blocks.');
  if (criterion !== 'weak' && criterion !== 'strong') throw new Error('Acceptance criterion must be weak or strong.');
  const chosen = arrangement(pairs);
  const comparisons = [];
  const weakBlocks = [];
  const strongBlocks = [];
  const unknown = [];

  for (let i = 0; i < 5; i++) {
    for (let j = 0; j < 5; j++) {
      if (chosen[i] === j) continue;
      const leftCurrent = chosen[i];
      const rightCurrent = chosen.indexOf(j);
      const lRow = grades.left?.[i] ?? null;
      const rRow = grades.right?.[j] ?? null;
      const lCur = lRow ? lRow[leftCurrent] : null;
      const lPro = lRow ? lRow[j] : null;
      const rCur = rRow ? rRow[rightCurrent] : null;
      const rPro = rRow ? rRow[i] : null;
      const leftKnown = lCur != null && lPro != null;
      const rightKnown = rCur != null && rPro != null;

      const leftStrict = leftKnown && lPro < lCur;
      const rightStrict = rightKnown && rPro < rCur;
      const leftNoWorse = leftKnown && lPro <= lCur;
      const rightNoWorse = rightKnown && rPro <= rCur;
      const leftWorse = leftKnown && lPro > lCur;
      const rightWorse = rightKnown && rPro > rCur;
      const leftTied = leftKnown && lPro === lCur;
      const rightTied = rightKnown && rPro === rCur;

      const weak = Boolean(leftStrict && rightStrict);
      const strong = Boolean(leftNoWorse && rightNoWorse && (leftStrict || rightStrict));

      let status;
      if (criterion === 'weak') {
        if (weak) status = 'WeakBlock';
        else if (leftKnown && rightKnown) status = 'Clear';
        else if (leftKnown && !leftStrict) status = 'Clear'; // left cannot strictly want the swap
        else if (rightKnown && !rightStrict) status = 'Clear';
        else status = 'Unknown';
      } else {
        if (strong) status = 'StrongBlock';
        else if (leftKnown && rightKnown) status = 'Clear';
        else if (leftWorse || rightWorse) status = 'Clear'; // a strictly worse side vetoes strong
        else status = 'Unknown';
      }

      const item = {
        left: i, right: j,
        partners: [leftCurrent, rightCurrent],
        leftOrder: leftKnown ? { current: lCur, proposed: lPro, tied: leftTied, strict: leftStrict } : null,
        rightOrder: rightKnown ? { current: rCur, proposed: rPro, tied: rightTied, strict: rightStrict } : null,
        leftStrict, rightStrict, leftTied, rightTied,
        weak, strong, status,
      };
      comparisons.push(item);
      if (weak) weakBlocks.push(item);
      if (strong) strongBlocks.push(item);
      if (status === 'Unknown') unknown.push(item);
    }
  }

  const blocks = criterion === 'weak' ? weakBlocks : strongBlocks;
  return { criterion, comparisons, blocks, weakBlocks, strongBlocks, unknown, blockCount: blocks.length, weakCount: weakBlocks.length, strongCount: strongBlocks.length };
}

export function auditProfile(pairs, profileId = 'strict', criterion = 'weak') {
  const profile = profiles[profileId] ?? profiles.strict;
  return auditGrades(pairs, gradeTable(profile), criterion);
}

/* Human-readable four-rank witness line for one comparison. */
export function witnessText(item, leftNamesArg, rightNamesArg) {
  const LN = leftNamesArg, RN = rightNamesArg;
  const L = item.leftOrder, R = item.rightOrder;
  const l = L ? `${LN[item.left]}: ${RN[item.partners[0]]}#${L.current} → ${RN[item.right]}#${L.proposed}${L.tied ? ' (shared grade)' : ''}` : `${LN[item.left]} card unread`;
  const r = R ? `${RN[item.right]}: ${LN[item.partners[1]]}#${R.current} → ${LN[item.left]}#${R.proposed}${R.tied ? ' (shared grade)' : ''}` : `${RN[item.right]} card unread`;
  return `${l} | ${r}`;
}

export { validIndex };
