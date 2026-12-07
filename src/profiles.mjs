import { leftNames, rightNames, left as strictLeft, right as strictRight } from './stock.mjs';

/*
 * Preference profiles for the Pairing Desk workroom.
 *
 * A card is represented as ordered *levels*: levels[p] is an array of levels
 * from most-wanted to least-wanted, and each level is a non-empty array of
 * opponent indices that share one registered grade.  Members of one level are
 * truly tied: comparisons only ever compare grade numbers, never the order in
 * which members happen to be stored, so card number or input order can never
 * secretly break a tie.
 *
 * Grades use competition ranking (1 + the number of opponents strictly
 * preferred).  Under the registered R0 tie C/B at third grade the R0 grades
 * are D=1, A=2, C=3, B=3, E=5 — every original grade is preserved except B moves
 * from the old strict 4 to the shared 3.
 */

export const TIE_PROFILE_ID = 'tie-r0-cb-grade3';

// The one real tie registration requested for this workroom.  `members` are
// named cards; the group is the source of truth and is replayed from the
// action log on reopen rather than re-derived from any input ordering.
export const tieRegistration = Object.freeze({
  id: TIE_PROFILE_ID,
  title: 'Registered Tie profile · R0 ties C and B at grade 3',
  note: 'R0 keeps D > A, then C = B shared at third grade, then E at fifth grade.',
  groups: Object.freeze([
    Object.freeze({ side: 'Right', card: 0, grade: 3, members: Object.freeze([2, 1]), names: Object.freeze(['C', 'B']) }),
  ]),
});

const singletonLevels = rows => rows.map(row => row.map(j => [j]));

export const strictProfile = Object.freeze({
  id: 'strict',
  label: 'Original strict board',
  tieRegistration: null,
  left: Object.freeze(singletonLevels(strictLeft).map(row => Object.freeze(row.map(level => Object.freeze(level))))),
  right: Object.freeze(singletonLevels(strictRight).map(row => Object.freeze(row.map(level => Object.freeze(level))))),
});

function buildTieRightLevels() {
  // Start from the real original strict R0 order [3(D),0(A),2(C),1(B),4(E)]
  // and merge the registered grade-3 neighbours C(2) and B(1) into one level.
  const rows = strictRight.map(row => row.map(j => [j]));
  const r0 = rows[0]; // [[3],[0],[2],[1],[4]]
  const merged = [[3], [0], [2, 1], [4]];
  rows[0] = merged.map(level => [...level]);
  return rows.map(row => Object.freeze(row.map(level => Object.freeze([...level]))));
}

export const tieProfile = Object.freeze({
  id: 'tie',
  label: 'Tie profile · R0 C = B at grade 3',
  tieRegistration,
  left: strictProfile.left, // left five cards stay exactly the strict rankings
  right: Object.freeze(buildTieRightLevels()),
});

export const profiles = Object.freeze({ strict: strictProfile, tie: tieProfile });
export const profileById = id => profiles[id] ?? (id === TIE_PROFILE_ID ? tieProfile : null);

/* Grade table: grades[side][person][opponent] = shared competition grade. */
export function gradeTable(profile) {
  const build = levelsByPerson => levelsByPerson.map(levels => {
    const grade = Array(5).fill(null);
    let before = 0;
    for (const level of levels) {
      const g = before + 1; // competition rank: 1 + number of strictly preferred opponents
      for (const opp of level) grade[opp] = g;
      before += level.length;
    }
    return grade;
  });
  return Object.freeze({ left: build(profile.left), right: build(profile.right) });
}

export const gradeTables = Object.freeze({
  strict: gradeTable(strictProfile),
  tie: gradeTable(tieProfile),
});

/* A read card descriptor that preserves shared grades (never a fake flat order). */
export function cardLevels(profile, side, index) {
  const levels = profile[side === 'Left' ? 'left' : 'right'][index];
  const grades = gradeTable(profile)[side === 'Left' ? 'left' : 'right'][index];
  const tieGroups = (profile.tieRegistration?.groups ?? []).filter(g => g.side === side && g.card === index);
  return {
    side, index, status: 'Read', profileId: profile.id,
    levels: levels.map(level => [...level]),
    grades: [...grades],
    tieGroups: tieGroups.map(g => ({ ...g, members: [...g.members], names: [...g.names] })),
  };
}

/* Human-readable level chain, e.g. "D › A › C = B (grade 3) › E". */
export function describeLevels(profile, side, index) {
  const isLeft = String(side).toLowerCase() === 'left';
  const names = isLeft ? rightNames : leftNames;
  const levels = profile[isLeft ? 'left' : 'right'][index];
  const gradeRow = gradeTable(profile)[isLeft ? 'left' : 'right'][index];
  return levels
    .map(level => level.map(j => names[j]).join(' ＝ ') + (level.length > 1 ? `（并列第 ${gradeRow[level[0]]} 级）` : ''))
    .join(' › ');
}

/* Flatten a level chain back to a strict index order only when every level is
 * a singleton (the original strict cards).  Tie cards intentionally have no
 * flat strict order. */
export function flatStrictOrder(profile, side, index) {
  const levels = profile[side === 'Left' ? 'left' : 'right'][index];
  if (levels.some(level => level.length !== 1)) return null;
  return levels.flat();
}

export function nameOf(side, index) {
  return (side === 'Left' ? leftNames : rightNames)[index];
}
export function opponentNames(side) {
  return side === 'Left' ? rightNames : leftNames;
}
