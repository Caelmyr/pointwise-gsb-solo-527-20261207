import { card as stockCard, stations as stockStations, sides } from './stock.mjs';
import { profiles, cardLevels } from './profiles.mjs';
import { auditGrades } from './blocks.mjs';
import { inspect as legacyInspect } from './receiver.mjs';

/*
 * The next-station receiving desks.  Equal and Strict are independent desks,
 * each reading its own complete ten cards from the REAL tie profile (R0 truly
 * ties C/B at grade 3).  They differ ONLY in the acceptance criterion:
 *   Equal  -> weak standard  (both sides must strictly prefer the swap)
 *   Strict -> strong standard (both no-worse, at least one strictly better)
 * The original Clear/Flip/Cover stations stay registered in stock.mjs and are
 * untouched; Cover still hides the whole R0 card and never reads the source.
 */

export const desks = Object.freeze({
  Equal: Object.freeze({
    serial: 'PD-EQ01',
    profileId: 'tie',
    criterion: 'weak',
    title: 'Equal desk · real R0 C = B tie · weak acceptance',
  }),
  Strict: Object.freeze({
    serial: 'PD-ST01',
    profileId: 'tie',
    criterion: 'strong',
    title: 'Strict desk · real R0 C = B tie · strong acceptance',
  }),
});

export const allStationNames = Object.freeze([...Object.keys(stockStations), ...Object.keys(desks)]);
export const isDesk = name => Object.hasOwn(desks, name);

/* Read one physical card in the fixed traversal order: five Left cards first
 * (positions 0..4), then five Right cards (positions 5..9). */
export function readStationCard(name, position) {
  if (Object.hasOwn(stockStations, name)) return stockCard(name, sides[Math.floor(position / 5)], position % 5);
  const desk = desks[name];
  if (!desk || !Number.isInteger(position) || position < 0 || position >= 10) {
    throw new Error('No registered physical card at this station.');
  }
  const side = sides[Math.floor(position / 5)];
  const index = position % 5;
  return cardLevels(profiles[desk.profileId], side, index);
}

/* Build grade rows from whatever cards have actually been read.  Unread or
 * covered cards stay null; the sealed source table is never substituted. */
export function gradesFromRecords(records) {
  const grades = { left: Array(5).fill(null), right: Array(5).fill(null) };
  for (const sample of records ?? []) {
    const bucket = sample.side === 'Left' ? grades.left : grades.right;
    if (sample.ranking) {
      // Original strict card shape: flat most->least order -> competition grades.
      const row = Array(5).fill(null);
      sample.ranking.forEach((opp, pos) => { row[opp] = pos + 1; });
      bucket[sample.index] = row;
    } else if (sample.grades) {
      bucket[sample.index] = [...sample.grades];
    }
    // ranking === null (Covered) leaves the row null.
  }
  return grades;
}

export function inspectDesk(seal, records, criterion) {
  const deskCriterion = criterion ?? 'weak';
  const grades = gradesFromRecords(records);
  const proof = auditGrades(seal.pairs, grades, deskCriterion);
  const missing = (records?.length ?? 0) < 10 || (records ?? []).some(item => item.ranking === null || item.status === 'Covered');
  const verdict = proof.blocks.length ? 'Rejected' : missing ? 'Pending' : 'Accepted';
  return { ...proof, verdict, missing, criterion: deskCriterion };
}

/* Unified inspection used by the archive for every docked station. */
export function inspectStation(stationName, seal, records) {
  if (isDesk(stationName)) return inspectDesk(seal, records, desks[stationName].criterion);
  // Original Clear/Flip/Cover stations keep the legacy evidence semantics.
  return legacyInspect(seal, records);
}
