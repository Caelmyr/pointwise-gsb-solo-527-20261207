import { fees, validIndex } from './stock.mjs';
import { result, validate, cost } from './matching.mjs';
import { auditProfile } from './blocks.mjs';

/*
 * Continuation enumeration.  `completions(prefix)` is the original strict
 * engine used by the archive replay and the original test suite; it is kept
 * byte-for-byte in behaviour.  `enumerateProfile` adds the registered tie
 * profiles with separate weak/strong counts.
 */

export function completions(prefix) {
  validate(prefix);
  const options = [];
  const open = Array.from({ length: 5 }, (_, i) => i).filter(i => !prefix.some(pair => pair[0] === i));
  const free = Array.from({ length: 5 }, (_, i) => i).filter(i => !prefix.some(pair => pair[1] === i));
  function visit(pairs, available, at) {
    if (at === open.length) { options.push({ moves: pairs.slice(prefix.length), ...result(pairs) }); return; }
    for (const j of available) visit([...pairs, [open[at], j]], available.filter(i => i !== j), at + 1);
  }
  visit(prefix, free, 0);
  return options;
}

function rowFromAudit(pairs, prefixLength, profileId) {
  const report = auditProfile(pairs, profileId, 'weak');
  return {
    moves: pairs.slice(prefixLength),
    pairs: pairs.map(pair => [...pair]),
    arrangement: Array.from({ length: 5 }, (_, i) => pairs.find(pair => pair[0] === i)?.[1] ?? null),
    fee: cost(pairs),
    weakCount: report.weakCount,
    strongCount: report.strongCount,
    blockCount: report.weakCount, // default criterion; orders() reassigns per metric
    report,
  };
}

export function enumerateProfile(prefix, profileId = 'tie') {
  validate(prefix);
  const options = [];
  const open = Array.from({ length: 5 }, (_, i) => i).filter(i => !prefix.some(pair => pair[0] === i));
  const free = Array.from({ length: 5 }, (_, i) => i).filter(i => !prefix.some(pair => pair[1] === i));
  function visit(pairs, available, at) {
    if (at === open.length) { options.push(rowFromAudit(pairs, prefix.length, profileId)); return; }
    for (const j of available) visit([...pairs, [open[at], j]], available.filter(i => i !== j), at + 1);
  }
  visit(prefix, free, 0);
  return options;
}

const metricCount = (row, metric) => (metric === 'strong' ? row.strongCount : row.weakCount);

function frontierOf(rows, maxFee, maxBlocks, metric) {
  const eligible = rows.filter(item => item.fee <= maxFee && metricCount(item, metric) <= maxBlocks);
  const frontier = eligible.filter(item => !eligible.some(other =>
    other.fee <= item.fee && metricCount(other, metric) <= metricCount(item, metric) &&
    (other.fee < item.fee || metricCount(other, metric) < metricCount(item, metric))));
  frontier.sort((x, y) => x.fee - y.fee || metricCount(x, metric) - metricCount(y, metric));
  return { eligible, frontier };
}

export function orders(state, maxFee, maxBlocks, metric = state?.metric ?? 'weak') {
  if (state.seal || !Number.isInteger(maxFee) || maxFee < 0 || !Number.isInteger(maxBlocks) || maxBlocks < 0 || maxBlocks > 20) {
    throw new Error('Use an unfinished order and nonnegative integer limits.');
  }
  if (metric !== 'weak' && metric !== 'strong') throw new Error('Acceptance metric must be weak or strong.');
  const profileId = state.profile === 'tie' ? 'tie' : 'strict';

  if (profileId === 'strict') {
    // Legacy path: strict grades make weak == strong == the original blocks.
    const all = completions(state.pairs).map(row => ({ ...row, weakCount: row.blockCount, strongCount: row.blockCount }));
    const { eligible, frontier } = frontierOf(all, maxFee, maxBlocks, metric);
    for (const row of frontier) row.blockCount = metricCount(row, metric);
    return {
      profile: profileId, metric,
      eligible: eligible.length, frontier,
      minimumFee: Math.min(...all.map(i => i.fee)),
      minimumBlocks: Math.min(...all.map(i => metricCount(i, metric))),
      minimumWeak: Math.min(...all.map(i => i.weakCount)),
      minimumStrong: Math.min(...all.map(i => i.strongCount)),
      spent: cost(state.pairs), total: all.length,
    };
  }

  const all = enumerateProfile(state.pairs, 'tie');
  const { eligible, frontier } = frontierOf(all, maxFee, maxBlocks, metric);
  for (const row of frontier) row.blockCount = metricCount(row, metric);
  return {
    profile: profileId, metric,
    eligible: eligible.length, frontier,
    minimumFee: Math.min(...all.map(i => i.fee)),
    minimumBlocks: Math.min(...all.map(i => metricCount(i, metric))),
    minimumWeak: Math.min(...all.map(i => i.weakCount)),
    minimumStrong: Math.min(...all.map(i => i.strongCount)),
    spent: cost(state.pairs), total: all.length,
  };
}

/* Real hard-line diagnosis for a cap query against the actual locked slot. */
export function diagnose(state, maxFee, maxBlocks, metric = state?.metric ?? 'weak') {
  const profileId = state.profile === 'tie' ? 'tie' : 'strict';
  const all = profileId === 'tie' ? enumerateProfile(state.pairs, 'tie')
    : completions(state.pairs).map(row => ({ ...row, weakCount: row.blockCount, strongCount: row.blockCount }));
  const key = metric === 'strong' ? 'strongCount' : 'weakCount';
  const withinFee = all.filter(r => r.fee <= maxFee);
  const feasible = withinFee.filter(r => r[key] <= maxBlocks);
  const byMetric = [...all].sort((a, b) => a[key] - b[key] || a.fee - b.fee);
  const best = byMetric[0];
  const globalAll = enumerateProfile([], profileId);
  const globalStable = globalAll.filter(r => r[key] === 0).map(r => ({ arrangement: r.arrangement, fee: r.fee, weak: r.weakCount, strong: r.strongCount }));
  return {
    profile: profileId, metric,
    prefix: state.pairs.map(pair => [...pair]),
    spent: cost(state.pairs),
    domain: all.length,
    capFee: maxFee, capBlocks: maxBlocks,
    feasible: feasible.length,
    minMetricInDomain: Math.min(...all.map(r => r[key])),
    minMetricWithinFee: withinFee.length ? Math.min(...withinFee.map(r => r[key])) : null,
    best: {
      arrangement: best.arrangement, fee: best.fee,
      weak: best.weakCount, strong: best.strongCount,
      blocks: (best.report ? (metric === 'strong' ? best.report.strongBlocks : best.report.weakBlocks) : best.blocks ?? []),
    },
    globalStable,
  };
}

export { fees, validIndex };
