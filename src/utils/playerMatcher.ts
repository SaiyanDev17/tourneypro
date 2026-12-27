import type { Tournament } from '../types/tournament';

const OCR_CONFUSION_PAIRS = new Set([
  'il', 'li', '1i', 'i1', '1l', 'l1',
  'yv', 'vy', 'uv', 'vu',
  'o0', '0o', 'oq', 'qo',
  'ce', 'ec', 'ae', 'ea',
  'ft', 'tf', 'hb', 'bh',
  'nm', 'mn', 'rn', 'nr',
  'sz', 'zs', '5s', 's5',
  '8b', 'b8', 'g9', '9g',
  'kx', 'xk',
]);

function charSubCost(a: string, b: string): number {
  if (a === b) return 0;
  if (OCR_CONFUSION_PAIRS.has(a + b)) return 0.25;
  return 1;
}

/**
 * Weighted Levenshtein distance that treats common OCR lookalikes (l/i, y/v, o/0, etc.)
 * as low-cost substitutions (0.25 instead of 1.0).
 */
function weightedEditDistance(s1: string, s2: string): number {
  // Collapse 'rn' -> 'm' and 'vv' -> 'w' on soft copies when shorter helps
  const a = s1;
  const b = s2;
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;

  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const sub = dp[i - 1][j - 1] + charSubCost(a[i - 1], b[j - 1]);
      const del = dp[i - 1][j] + 1;
      const ins = dp[i][j - 1] + 1;
      dp[i][j] = Math.min(sub, del, ins);

      // Adjacent transposition (e.g. "iy" vs "yi")
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        dp[i][j] = Math.min(dp[i][j], dp[i - 2][j - 2] + 0.5);
      }
    }
  }
  return dp[m][n];
}

function similarity(a: string, b: string): number {
  const maxLen = Math.max(a.length, b.length);
  if (maxLen === 0) return 1;
  const d1 = weightedEditDistance(a, b);
  const d2 = weightedEditDistance(a.replace(/rn/g, 'm').replace(/vv/g, 'w'), b.replace(/rn/g, 'm').replace(/vv/g, 'w'));
  return Math.max(0, 1 - Math.min(d1, d2) / maxLen);
}

function splitParts(name: string): string[] {
  return name
    .toLowerCase()
    .replace(/[._-]+/g, ' ')
    .replace(/[^a-z0-9\s]/g, '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
}

export function normalizePlayerKey(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]/g, '');
}

/**
 * Extracts canonical player names per team from all matches in the tournament.
 * Prefers names that appear more frequently and have proper capitalization.
 */
export function buildTournamentRosterByTeam(
  tournament: Tournament,
  excludeMatchId?: string
): Map<string, string[]> {
  const counts = new Map<string, Map<string, { display: string; count: number }>>();

  const record = (teamId: string, rawName: string) => {
    const clean = rawName.trim();
    if (clean.length < 2) return;
    const key = normalizePlayerKey(clean);
    if (!key) return;

    let teamMap = counts.get(teamId);
    if (!teamMap) {
      teamMap = new Map();
      counts.set(teamId, teamMap);
    }

    const existing = teamMap.get(key);
    if (existing) {
      existing.count += 1;
      // Prefer capitalized spelling over all-lowercase when counts tie or new is cleaner
      const existingCaps = (existing.display.match(/[A-Z]/g) || []).length;
      const newCaps = (clean.match(/[A-Z]/g) || []).length;
      if (newCaps > existingCaps) {
        existing.display = clean;
      }
    } else {
      teamMap.set(key, { display: clean, count: 1 });
    }
  };

  for (const m of tournament.matches) {
    if (excludeMatchId && m.id === excludeMatchId) continue;
    if (m.cricket) {
      m.cricket.batters.forEach((b) => record(b.teamId, b.playerName));
      m.cricket.bowlers.forEach((bw) => record(bw.teamId, bw.playerName));
    }
    if (m.football) {
      m.football.playerStats.forEach((p) => record(p.teamId, p.playerName));
    }
  }

  const roster = new Map<string, string[]>();
  for (const [teamId, teamMap] of counts.entries()) {
    const sorted = Array.from(teamMap.values())
      .sort((a, b) => b.count - a.count)
      .map((x) => x.display);
    roster.set(teamId, sorted);
  }
  return roster;
}

/**
 * Given a raw OCR player name and the team's canonical roster from prior matches,
 * returns the matching canonical name if confidence is high, or the original name.
 */
export function matchCanonicalPlayerName(
  rawName: string,
  candidates: string[]
): { matchedName: string; wasCorrected: boolean } {
  const clean = rawName.trim();
  if (!clean || candidates.length === 0) {
    return { matchedName: clean, wasCorrected: false };
  }

  const rawKey = normalizePlayerKey(clean);
  if (!rawKey) return { matchedName: clean, wasCorrected: false };

  // 1. Exact normalized match (e.g. "N_Lyon" / "N. Lyon" -> "N.Lyon", "umesh yadav" -> "Umesh Yadav")
  for (const cand of candidates) {
    if (normalizePlayerKey(cand) === rawKey) {
      return { matchedName: cand, wasCorrected: cand !== clean };
    }
  }

  const rawParts = splitParts(clean);
  const rawLast = rawParts[rawParts.length - 1] || '';
  const rawFirst = rawParts[0] || '';

  let bestCand: string | null = null;
  let bestScore = 0;

  for (const cand of candidates) {
    const candKey = normalizePlayerKey(cand);
    const candParts = splitParts(cand);
    const candLast = candParts[candParts.length - 1] || '';
    const candFirst = candParts[0] || '';

    // 2. Initial + exact/near-exact surname match (e.g. "V. Kohli" <-> "Virat Kohli", "R Ashwin" <-> "R.Ashwin")
    if (rawParts.length >= 2 && candParts.length >= 2 && rawLast.length >= 4 && candLast.length >= 4) {
      const lastSim = similarity(rawLast, candLast);
      const isInitialMatch =
        (rawFirst.length === 1 || candFirst.length === 1) &&
        charSubCost(rawFirst[0], candFirst[0]) < 0.5 &&
        lastSim >= 0.85;

      if (isInitialMatch) {
        // Prefer full name over abbreviated initial when matching
        const score = 0.92 + (cand.length > clean.length ? 0.04 : 0);
        if (score > bestScore) {
          bestScore = score;
          bestCand = cand.length >= clean.length ? cand : clean;
        }
        continue;
      }
    }

    // 3. Full-name OCR fuzzy similarity with surname guard (prevents "Mitchell Starc" matching "Mitchell Marsh")
    const fullSim = similarity(rawKey, candKey);
    const lastSim = rawLast && candLast ? similarity(rawLast, candLast) : fullSim;
    const firstSim = rawFirst && candFirst ? similarity(rawFirst, candFirst) : fullSim;

    // Require strong surname match AND strong first/overall match
    if (fullSim >= 0.78 && lastSim >= 0.72 && firstSim >= 0.6) {
      if (fullSim > bestScore) {
        bestScore = fullSim;
        bestCand = cand;
      }
    }
  }

  if (bestCand && bestCand !== clean) {
    return { matchedName: bestCand, wasCorrected: true };
  }
  return { matchedName: clean, wasCorrected: false };
}
