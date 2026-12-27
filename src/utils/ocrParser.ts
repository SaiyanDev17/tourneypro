import Tesseract from 'tesseract.js';
import type {
  CricketBatterStat,
  CricketBowlerStat,
  CricketInnings,
  FootballPlayerStat,
  SportType,
  Team,
} from '../types/tournament';
import { createId } from './calculations';

export interface ParsedCricketResult {
  homeInnings?: Partial<CricketInnings>;
  awayInnings?: Partial<CricketInnings>;
  unassignedInnings?: Partial<CricketInnings>[];
  batters: CricketBatterStat[];
  bowlers: CricketBowlerStat[];
  motm?: string;
  rawText: string;
  method: 'gemini-vision' | 'local-ocr';
}

export interface ParsedFootballResult {
  homeGoals?: number;
  awayGoals?: number;
  playerStats: FootballPlayerStat[];
  motm?: string;
  rawText: string;
  method: 'gemini-vision' | 'local-ocr';
}

function fileToBase64(file: File): Promise<{ base64: string; mimeType: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result as string;
      const base64 = result.split(',')[1] || '';
      resolve({ base64, mimeType: file.type || 'image/jpeg' });
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

let cachedGeminiModel: string | null = null;

function getCandidateFlashModels(): string[] {
  const defaults = ['gemini-3.5-flash-lite', 'gemini-3.8-flash', 'gemini-3-flash-preview'];
  if (cachedGeminiModel) {
    return [cachedGeminiModel, ...defaults.filter((m) => m !== cachedGeminiModel)];
  }
  return defaults;
}

async function discoverFlashModelFromApi(apiKey: string): Promise<string | null> {
  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`
    );
    if (!res.ok) return null;
    const data = await res.json();
    const models: { name?: string; supportedGenerationMethods?: string[] }[] = data.models || [];
    const flash = models.find(
      (m) =>
        m.name &&
        /flash/i.test(m.name) &&
        !/image|tts|audio|live|thinking/i.test(m.name) &&
        m.supportedGenerationMethods?.includes('generateContent')
    );
    return flash?.name ? flash.name.replace(/^models\//, '') : null;
  } catch {
    return null;
  }
}

async function parseWithGeminiVision(
  file: File,
  sport: SportType,
  homeTeam: Team,
  awayTeam: Team,
  apiKey: string
): Promise<ParsedCricketResult | ParsedFootballResult> {
  const { base64, mimeType } = await fileToBase64(file);

  const prompt =
    sport === 'cricket'
      ? `You are reading a Cricket 07 / cricket match scorecard screenshot or photo.
Home Team: ${homeTeam.name} (${homeTeam.shortName})
Away Team: ${awayTeam.name} (${awayTeam.shortName})
Note: Cricket 07 Batting Statistics lists columns as BALLS, FOURS, SIXES, RUNS — read column headers carefully so balls and runs are not swapped. Only include "homeInnings" or "awayInnings" if that team's total is actually visible on this image.

Extract all visible scores and individual player stats into valid JSON ONLY (no markdown fences) matching this exact schema:
{
  "homeInnings": { "runs": number, "wickets": number, "overs": number, "allOut": boolean },
  "awayInnings": { "runs": number, "wickets": number, "overs": number, "allOut": boolean },
  "batters": [
    { "playerName": string, "teamSide": "home" | "away", "runs": number, "balls": number, "fours": number, "sixes": number, "isOut": boolean }
  ],
  "bowlers": [
    { "playerName": string, "teamSide": "home" | "away", "overs": number, "maidens": number, "runsConceded": number, "wickets": number }
  ],
  "motm": string
}
If a value is not visible, omit that field or use 0. Use cricket overs notation (e.g. 19.4).`
      : `You are reading a FIFA 14 / football match summary, goal scorers, or player ratings screenshot or photo.
Home Team: ${homeTeam.name} (${homeTeam.shortName})
Away Team: ${awayTeam.name} (${awayTeam.shortName})

Extract the scoreline and individual player performances into valid JSON ONLY (no markdown fences) matching this exact schema:
{
  "homeGoals": number,
  "awayGoals": number,
  "playerStats": [
    { "playerName": string, "teamSide": "home" | "away", "goals": number, "assists": number, "saves": number, "cleanSheet": boolean, "yellowCards": number, "redCards": number, "rating": number, "motm": boolean }
  ],
  "motm": string
}
If a player scored multiple goals (e.g. 23', 67'), sum them into "goals": 2. Default rating to 7.0 if not shown.`;

  const payload = JSON.stringify({
    contents: [
      {
        parts: [
          { text: prompt },
          { inline_data: { mime_type: mimeType, data: base64 } },
        ],
      },
    ],
    generationConfig: {
      temperature: 0.1,
      responseMimeType: 'application/json',
    },
  });

  const callModel = (modelId: string) =>
    fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelId)}:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: payload,
      }
    );

  const candidates = getCandidateFlashModels();
  let res: Response | null = null;
  let lastErrText = '';

  for (const modelId of candidates) {
    res = await callModel(modelId);
    if (res.ok) {
      cachedGeminiModel = modelId;
      break;
    }
    lastErrText = await res.text();
    if (res.status !== 404) break;
  }

  if (res && res.status === 404) {
    const discovered = await discoverFlashModelFromApi(apiKey);
    if (discovered) {
      res = await callModel(discovered);
      if (res.ok) {
        cachedGeminiModel = discovered;
      } else {
        lastErrText = await res.text();
      }
    }
  }

  if (!res || !res.ok) {
    throw new Error(
      `Gemini Vision API error (${res?.status ?? 0}): ${lastErrText.slice(0, 180)}`
    );
  }

  const data = await res.json();
  const rawJson = data?.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
  const parsed = JSON.parse(rawJson);

  if (sport === 'cricket') {
    return {
      homeInnings: parsed.homeInnings,
      awayInnings: parsed.awayInnings,
      batters: (parsed.batters || []).map((b: Record<string, unknown>) => ({
        id: createId('bat'),
        playerName: String(b.playerName || ''),
        teamId: b.teamSide === 'away' ? awayTeam.id : homeTeam.id,
        runs: Number(b.runs) || 0,
        balls: Number(b.balls) || 0,
        fours: Number(b.fours) || 0,
        sixes: Number(b.sixes) || 0,
        isOut: b.isOut !== false,
      })),
      bowlers: (parsed.bowlers || []).map((bw: Record<string, unknown>) => ({
        id: createId('bowl'),
        playerName: String(bw.playerName || ''),
        teamId: bw.teamSide === 'home' ? homeTeam.id : awayTeam.id,
        overs: Number(bw.overs) || 0,
        maidens: Number(bw.maidens) || 0,
        runsConceded: Number(bw.runsConceded) || 0,
        wickets: Number(bw.wickets) || 0,
      })),
      motm: parsed.motm ? String(parsed.motm) : undefined,
      rawText: rawJson,
      method: 'gemini-vision',
    };
  }

  return {
    homeGoals: typeof parsed.homeGoals === 'number' ? parsed.homeGoals : undefined,
    awayGoals: typeof parsed.awayGoals === 'number' ? parsed.awayGoals : undefined,
    playerStats: (parsed.playerStats || []).map((p: Record<string, unknown>) => ({
      id: createId('fp'),
      playerName: String(p.playerName || ''),
      teamId: p.teamSide === 'away' ? awayTeam.id : homeTeam.id,
      goals: Number(p.goals) || 0,
      assists: Number(p.assists) || 0,
      saves: Number(p.saves) || 0,
      cleanSheet: Boolean(p.cleanSheet),
      yellowCards: Number(p.yellowCards) || 0,
      redCards: Number(p.redCards) || 0,
      rating: Number(p.rating) || 7.0,
      motm: Boolean(p.motm),
    })),
    motm: parsed.motm ? String(parsed.motm) : undefined,
    rawText: rawJson,
    method: 'gemini-vision',
  };
}

function cleanOcrLine(raw: string): string {
  return raw
    .replace(/™/g, '*')
    .replace(/^[=\-~—|_•:.,;)\]}]+\s*/, '') // strip leading OCR noise
    .replace(/\s*[=\-~—|_•:;]+$/, '') // strip trailing OCR noise
    .replace(/[[({]\s*[0OoQq©]\s*[\])}]/g, '0') // (0), [o], (o] -> 0
    .replace(/[[({]\s*4\s*[\])}]/g, '0') // (4), [4] in Cricket 07 font -> 0
    .replace(/(?:^|\s)[[(]([0Oo4])(?=[\s\]})]|$)/g, ' 0') // (4 or (0 -> 0
    .replace(/(?:^|\s)([0Oo])[\])}](?=\s|$)/g, ' 0') // 0] or o] -> 0
    .replace(/\s+/g, ' ')
    .trim();
}

function cleanPlayerName(rawName: string): string {
  let name = rawName
    .replace(/^[=\-~—|_•:.,;)\]}\s<>!@#$%^&*0-9]+/, '') // strip leading digits/punctuation/brackets like "5 ", "1 | ", "4%] | ", "> "
    .replace(/[\s*™]+$/, '')
    .replace(/_/g, '.')
    .replace(/\s*\.\s*/g, '.')
    .replace(/^([A-Za-z])-([A-Za-z])/, '$1.$2') // T-Paine -> T.Paine, R-Ashwin -> R.Ashwin
    .replace(/\.{2,}/g, '.') // A..Carey -> A.Carey, N..Lyon -> N.Lyon
    .trim();

  // Strip stray leading OCR tokens before an actual player name (e.g. "iE Pat Cummins", "seem Kuldeep Yadav", "a Adam Zampa")
  // Loop up to 2 times in case there were 2 leading noise words like "4%] | umesh"
  for (let pass = 0; pass < 2; pass++) {
    const before = name;
    name = name.replace(/^[=\-~—|_•:.,;)\]}\s<>!@#$%^&*0-9]+/, '').trim();
    name = name.replace(
      /^(?:[a-z]{1,4}|[iI][A-Z]|[A-Z]{2,4}|[0-9%\]|>]+)\s+(?=[A-Z][A-Za-z.]{1,}|[a-z]+\s+[a-z]+)/,
      (prefix) => {
        const p = prefix.trim();
        // Keep real single-letter initials like "M Labuschagne", "R Ashwin", "T Paine"
        if (/^[A-Z]$/.test(p)) return prefix;
        // Keep real lowercase first names like "dev sharma"
        if (p === 'dev') return prefix;
        return '';
      }
    );
    if (name === before) break;
  }

  // Strip trailing 1-2 char lowercase OCR noise tokens from misread numbers (e.g. "Virat Kohli a o" -> "Virat Kohli")
  name = name.replace(/(?:\s+(?:[a-z]|[Oo]{1,2}|ee|aa))+$/g, '').trim();

  // Normalize "R. Ashwin" -> "R.Ashwin" and collapse multiple dots
  name = name.replace(/^([A-Z])\.\s+([A-Z])/, '$1.$2').replace(/\.{2,}/g, '.');
  return name.trim();
}

function detectTeamFromLines(lines: string[], homeTeam: Team, awayTeam: Team): Team | undefined {
  const matchTeamInText = (text: string): Team | undefined => {
    const upper = text.toUpperCase();
    const homeMatch =
      upper.includes(homeTeam.name.toUpperCase()) ||
      new RegExp(`\\b${homeTeam.shortName.toUpperCase()}\\b`).test(upper);
    const awayMatch =
      upper.includes(awayTeam.name.toUpperCase()) ||
      new RegExp(`\\b${awayTeam.shortName.toUpperCase()}\\b`).test(upper);

    if (homeMatch && !awayMatch) return homeTeam;
    if (awayMatch && !homeMatch) return awayTeam;
    return undefined;
  };

  for (const line of lines.slice(0, 6)) {
    const found = matchTeamInText(line);
    if (found) return found;
  }
  return matchTeamInText(lines.join('\n'));
}

function normalizeNumericToken(rawTok: string): { value: number; isRealDigit: boolean; hasStar: boolean } | null {
  const hasStar = rawTok.includes('*');
  let tok = rawTok.replace(/\*/g, '').replace(/[()[\]{}]/g, '');
  if (!tok) return null;

  // Fix 3-0 -> 3.0 (decimal hyphen in overs)
  if (/^\d{1,2}-\d$/.test(tok)) {
    tok = tok.replace('-', '.');
  }
  tok = tok.replace(/,/g, '.');

  if (/^\d+(?:\.\d+)?$/.test(tok)) {
    return { value: Number(tok), isRealDigit: true, hasStar };
  }
  if (/^(?:[OoQq©]|0\.?)$/.test(tok)) {
    return { value: 0, isRealDigit: false, hasStar };
  }
  if (/^(?:l|I|\|)$/.test(tok)) {
    return { value: 1, isRealDigit: false, hasStar };
  }
  if (/^(?:ll|II|\|\|)$/.test(tok)) {
    return { value: 11, isRealDigit: false, hasStar };
  }
  return null;
}

/**
 * Splits a stat row into Player Name (left of first numeric column) and numeric column values,
 * tolerating stray OCR noise/cursor tokens like "R", "XR", "ABN", "SE AREN", "og", "i".
 */
function extractRowColumns(line: string): {
  leftText: string;
  nums: number[];
  hadStar: boolean;
} {
  const tokens = line.split(/\s+/);
  let hadStar = line.includes('*');

  // Find index where the numeric stat columns begin (skip index 0 if it's a leading noise digit like "2 M Labuschagne")
  let startIdx = -1;
  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    // Don't treat leading token 0 as stats if followed by a player name starting with capital letter
    if (
      i === 0 &&
      /^\d{1,2}$/.test(tok) &&
      tokens[i + 1] &&
      /^[A-Za-z]/.test(tokens[i + 1])
    ) {
      continue;
    }
    const stripped = tok.replace(/\*/g, '').replace(/[()[\]{}]/g, '').replace(/-/g, '.');
    if (/^\d+(?:\.\d+)?$/.test(stripped)) {
      // Make sure there is at least one letter token before this number
      if (i >= 1 && tokens.slice(0, i).some((t) => /[A-Za-z]{2,}/.test(t))) {
        startIdx = i;
        break;
      }
    }
  }

  if (startIdx === -1) {
    return { leftText: line, nums: [], hadStar };
  }

  const leftText = tokens.slice(0, startIdx).join(' ').trim();
  const nums: number[] = [];

  for (let i = startIdx; i < tokens.length; i++) {
    const parsed = normalizeNumericToken(tokens[i]);
    if (parsed) {
      if (parsed.hasStar) hadStar = true;
      nums.push(parsed.value);
    }
    // Short non-numeric noise tokens like "R", "XR", "ABN", "SE", "AREN", "i", "og" are skipped safely
  }

  return { leftText, nums, hadStar };
}

function splitBatterNameAndDismissal(leftText: string): {
  playerName: string;
  isNotOut: boolean;
} {
  const isNotOut = /not\s*out|\*/i.test(leftText);
  const dismissalIdx = leftText.search(
    /\s+(?:not\s*out|c\s*&\s*b\b|c\s+[A-Za-z]|b\s+[A-Za-z]|lbw\b|run\s*out\b|st\s+[A-Za-z]|hit\s*wicket\b|retired\b)/i
  );

  const rawName = dismissalIdx > 0 ? leftText.slice(0, dismissalIdx) : leftText;
  return { playerName: cleanPlayerName(rawName), isNotOut };
}

export function parseCricketText(rawText: string, homeTeam: Team, awayTeam: Team): ParsedCricketResult {
  const lines = rawText
    .split(/\r?\n/)
    .map(cleanOcrLine)
    .filter(Boolean);

  const upperFull = lines.join('\n').toUpperCase();

  // Distinguish the 4 Cricket 07 screens accurately (avoid menu text false positives on STATISTICS screen)
  const isSummaryScreen =
    upperFull.includes('WAGON WHEEL') ||
    upperFull.includes('MANHATTAN') ||
    upperFull.includes('HEARTBEAT') ||
    upperFull.includes('WON BY') ||
    upperFull.includes('EXHIBITION');

  const isBowlingScreen =
    (!isSummaryScreen && upperFull.includes('BOWLING STATISTICS')) ||
    (upperFull.includes('OVERS') && upperFull.includes('MAIDENS') && upperFull.includes('WICKETS'));

  const isBattingScreen =
    (!isSummaryScreen && upperFull.includes('BATTING STATISTICS')) ||
    (upperFull.includes('FOURS') && upperFull.includes('SIXES') && upperFull.includes('RUNS')) ||
    (upperFull.includes('RUNS') && upperFull.includes('BALLS'));

  const isScorecardScreen =
    !isSummaryScreen &&
    !isBowlingScreen &&
    !isBattingScreen &&
    (upperFull.includes('SCORECARD') || upperFull.includes('EXTRAS') || upperFull.includes('FALL:'));

  const isBallsFirstHeader =
    /BALLS[^\n]*RUNS/.test(upperFull) ||
    (upperFull.includes('FOURS') && upperFull.includes('SIXES') && upperFull.includes('RUNS'));

  const screenTeam = detectTeamFromLines(lines, homeTeam, awayTeam);

  const batters: CricketBatterStat[] = [];
  const bowlers: CricketBowlerStat[] = [];
  let homeInnings: Partial<CricketInnings> | undefined;
  let awayInnings: Partial<CricketInnings> | undefined;

  const scoreRegex =
    /(\d{1,3})\s*(?:[/\-]|for)\s*(\d{1,2})(?:.*?\b(\d{1,2}(?:\.\d)?)\s*(?:ov|overs)?)?/i;
  const foundTotals: { innings: Partial<CricketInnings>; team?: Team; isDetailed: boolean }[] = [];
  let screenOvers: number | undefined;
  let screenTotalRuns: number | undefined;
  let screenTotalWickets: number | undefined;
  let pendingSummaryTeam: Team | undefined;

  for (let idx = 0; idx < lines.length; idx++) {
    const line = lines[idx];

    // Skip FALL OF WICKETS & EXTRAS detail lines
    if (/^(?:FALL|EXTRAS)\b/i.test(line)) {
      continue;
    }

    // Capture screen overs line e.g. "OVERS 20.0" or "20.0 OVERS"
    const oversOnlyMatch =
      line.match(/^OVERS\s*[:\-]?\s*(\d{1,2}(?:\.\d)?)$/i) ||
      line.match(/^(\d{1,2}(?:\.\d)?)\s*OVERS$/i);
    if (oversOnlyMatch) {
      screenOvers = Number(oversOnlyMatch[1]);
      continue;
    }

    // Capture SCORECARD / BATTING TOTAL line e.g. "TOTAL: ALL OUT, AFTER 15 OVERS 293"
    if (/\bTOTAL\b/i.test(line)) {
      const slashTotal = line.match(scoreRegex);
      if (slashTotal) {
        screenTotalRuns = Number(slashTotal[1]);
        screenTotalWickets = Math.min(10, Number(slashTotal[2]));
        if (slashTotal[3]) screenOvers = Number(slashTotal[3]);
      } else {
        const afterOvers = line.match(/AFTER\s+(\d{1,2}(?:\.\d)?)\s+OVERS/i);
        if (afterOvers) screenOvers = Number(afterOvers[1]);
        if (/ALL\s*OUT/i.test(line)) screenTotalWickets = 10;

        const wktMatch = line.match(/(\d{1,2})\s*(?:wkts?|wickets?)/i);
        if (wktMatch) screenTotalWickets = Math.min(10, Number(wktMatch[1]));

        // Take the LAST valid score integer on the TOTAL line (so "15 OVERS 293" picks 293, not 15!)
        const numsInTotal = line.match(/\b(\d{1,3})\b/g)?.map(Number) || [];
        const oversNum = afterOvers ? Number(afterOvers[1]) : -1;
        const candidates = numsInTotal.filter((n) => n !== oversNum && n <= 600);
        if (candidates.length > 0) {
          screenTotalRuns = candidates[candidates.length - 1];
        }
      }
      continue;
    }

    if (
      /^(batting|bowling|scorecard|statistics|overs|runs|balls|fours|sixes|maidens|wickets|strike rate|wagon wheel|spider|worm|partnership|manhattan|heartbeat|exhibition|current\s+(?:batsman|bowler)|back)/i.test(
        line
      )
    ) {
      continue;
    }

    const lineTeam = detectTeamFromLines([line], homeTeam, awayTeam);

    if (isSummaryScreen && lineTeam && !/\d/.test(line)) {
      pendingSummaryTeam = lineTeam;
    }

    // Summary screen line like "270 OFF 14.0 OVERS"
    if (isSummaryScreen) {
      const offOversMatch = line.match(/(\d{1,3})\s*(?:OFF|IN)\s*(\d{1,2}(?:\.\d)?)\s*OVERS/i);
      if (offOversMatch) {
        foundTotals.push({
          innings: {
            runs: Number(offOversMatch[1]),
            overs: Number(offOversMatch[2]),
          },
          team: lineTeam || pendingSummaryTeam,
          isDetailed: false,
        });
        continue;
      }
      // Standalone score number on summary screen e.g. "293"
      if (/^\d{2,3}$/.test(line)) {
        const val = Number(line);
        if (val >= 10 && val <= 600) {
          foundTotals.push({
            innings: { runs: val },
            team: pendingSummaryTeam,
            isDetailed: false,
          });
        }
        continue;
      }
    }

    // Detect inline score like "245/7", "245 - 7", "245 for 7", or "245 ALL OUT"
    const allOutMatch = line.match(/\b(\d{1,3})\s+ALL\s*OUT\b/i);
    if (allOutMatch) {
      foundTotals.push({
        innings: {
          runs: Number(allOutMatch[1]),
          wickets: 10,
          overs: screenOvers,
          allOut: true,
        },
        team: lineTeam || pendingSummaryTeam || screenTeam,
        isDetailed: true,
      });
      pendingSummaryTeam = undefined;
      continue;
    }

    if (!isBowlingScreen && !isBattingScreen) {
      const scoreMatch = line.match(scoreRegex);
      if (scoreMatch && !/^\d+\.\d+\s+\d+/.test(line)) {
        const runs = Number(scoreMatch[1]);
        const wickets = Math.min(10, Number(scoreMatch[2]));
        const overs = scoreMatch[3] ? Number(scoreMatch[3]) : undefined;
        if (runs >= 10 && runs <= 600) {
          foundTotals.push({
            innings: { runs, wickets, overs, allOut: wickets >= 10 },
            team: lineTeam || pendingSummaryTeam || screenTeam,
            isDetailed: true,
          });
          pendingSummaryTeam = undefined;
          continue;
        }
      }
    }

    // Do NOT parse player rows from SCORECARD or Menu Summary screens
    if (isScorecardScreen || isSummaryScreen) {
      continue;
    }

    const { leftText, nums, hadStar } = extractRowColumns(line);
    if (!leftText || nums.length === 0) continue;

    const rowTeam = lineTeam || screenTeam;

    if (isBowlingScreen && !isBattingScreen && nums.length >= 3) {
      const cleanName = cleanPlayerName(leftText);
      const overs = nums[0];
      const maidens = nums.length >= 4 ? Math.round(nums[1]) : 0;
      const runsConceded = nums.length >= 4 ? Math.round(nums[2]) : Math.round(nums[1]);
      const wickets = nums.length >= 4 ? Math.round(nums[3]) : Math.round(nums[2]);

      if (
        cleanName.length >= 3 &&
        !/^(total|extras|overs|runs|batting|bowling|player|current|back)/i.test(cleanName) &&
        overs <= 50 &&
        runsConceded <= 300 &&
        wickets <= 10
      ) {
        bowlers.push({
          id: createId('bowl'),
          playerName: cleanName,
          teamId: (rowTeam || awayTeam).id,
          overs,
          maidens,
          runsConceded,
          wickets,
        });
        continue;
      }
    }

    // Fallback bowler detection without explicit header
    if (
      !isBattingScreen &&
      nums.length === 4 &&
      String(nums[0]).includes('.') &&
      nums[0] <= 50 &&
      nums[1] <= 20 &&
      nums[3] <= 10
    ) {
      const cleanName = cleanPlayerName(leftText);
      if (cleanName.length >= 3) {
        bowlers.push({
          id: createId('bowl'),
          playerName: cleanName,
          teamId: (rowTeam || awayTeam).id,
          overs: nums[0],
          maidens: Math.round(nums[1]),
          runsConceded: Math.round(nums[2]),
          wickets: Math.round(nums[3]),
        });
        continue;
      }
    }

    // Never fall through to batting parser when we are on a Bowling Statistics screen
    if (isBowlingScreen && !isBattingScreen) {
      continue;
    }

    // Batting Statistics rows
    const hasDismissalMarker =
      /(?:not\s*out|\*|c\s*&\s*b|c\s+\w+|b\s+\w+|lbw|run\s*out|st\s+\w+)/i.test(leftText) ||
      hadStar;

    if ((isBattingScreen || hasDismissalMarker) && nums.length >= 2) {
      const { playerName, isNotOut } = splitBatterNameAndDismissal(leftText);
      if (
        playerName.length >= 3 &&
        !/^(total|extras|overs|runs|batting|bowling|player|did not bat|current|back)/i.test(
          playerName
        )
      ) {
        let runs = Math.round(nums[0]);
        let balls = Math.round(nums[1]);
        let fours = nums.length >= 3 ? Math.round(nums[2]) : 0;
        let sixes = nums.length >= 4 ? Math.round(nums[3]) : 0;

        if (isBallsFirstHeader) {
          if (nums.length >= 4) {
            balls = Math.round(nums[0]);
            fours = Math.round(nums[1]);
            sixes = Math.round(nums[2]);
            runs = Math.round(nums[3]);
          } else if (nums.length === 3) {
            balls = Math.round(nums[0]);
            fours = Math.round(nums[1]);
            sixes = 0;
            runs = Math.round(nums[2]);
          } else if (nums.length === 2) {
            balls = Math.round(nums[0]);
            fours = 0;
            sixes = 0;
            runs = Math.round(nums[1]);
          }

          // Boundary math guard: if "(4)" was read as plain 4 in Fours/Sixes causing impossible runs, zero it
          if (4 * fours + 6 * sixes > runs) {
            if (fours === 4 && 6 * sixes <= runs) fours = 0;
            else if (sixes === 4 && 4 * fours <= runs) sixes = 0;
          }
        } else if (nums.length >= 4) {
          const stdValid = runs >= 4 * fours + 6 * sixes && balls >= fours + sixes;
          const bfRuns = Math.round(nums[3]);
          const bfBalls = Math.round(nums[0]);
          const bfFours = Math.round(nums[1]);
          const bfSixes = Math.round(nums[2]);
          const bfValid = bfRuns >= 4 * bfFours + 6 * bfSixes && bfBalls >= bfFours + bfSixes;

          if (!stdValid && bfValid) {
            balls = bfBalls;
            fours = bfFours;
            sixes = bfSixes;
            runs = bfRuns;
          }
        }

        if (runs <= 400 && balls <= 500) {
          batters.push({
            id: createId('bat'),
            playerName,
            teamId: (rowTeam || homeTeam).id,
            runs,
            balls,
            fours,
            sixes,
            isOut: !(isNotOut || hadStar),
          });
        }
      }
    }
  }

  if (screenTotalRuns !== undefined) {
    foundTotals.push({
      innings: {
        runs: screenTotalRuns,
        wickets: screenTotalWickets,
        overs: screenOvers,
        allOut: screenTotalWickets === 10,
      },
      team: screenTeam,
      isDetailed: true,
    });
  }

  const unassignedInnings: Partial<CricketInnings>[] = [];
  for (const t of foundTotals) {
    if (t.team?.id === awayTeam.id) {
      awayInnings = { ...awayInnings, ...t.innings };
    } else if (t.team?.id === homeTeam.id) {
      homeInnings = { ...homeInnings, ...t.innings };
    } else {
      unassignedInnings.push(t.innings);
    }
  }

  return {
    homeInnings,
    awayInnings,
    unassignedInnings,
    batters,
    bowlers,
    rawText,
    method: 'local-ocr',
  };
}

function parseFootballText(rawText: string, homeTeam: Team, awayTeam: Team): ParsedFootballResult {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  let homeGoals: number | undefined;
  let awayGoals: number | undefined;
  const playerMap = new Map<string, FootballPlayerStat>();

  for (const line of lines) {
    // Scoreline e.g. "2 - 1" or "Real Madrid 3 : 1 Barcelona"
    if (homeGoals === undefined) {
      const scoreMatch = line.match(/(?:^|\s)(\d{1,2})\s*[-:]\s*(\d{1,2})(?:\s|$)/);
      if (scoreMatch && !line.includes("'")) {
        homeGoals = Number(scoreMatch[1]);
        awayGoals = Number(scoreMatch[2]);
      }
    }

    // Scorer line e.g. "Messi 23', 67'" or "Ronaldo (2)" or "Neymar 8.4"
    const goalMinutesMatch = line.match(/^([A-Za-z.\s'-]{2,26}?)\s+((?:\d{1,3}['’′](?:\s*,\s*)?)+)$/);
    if (goalMinutesMatch) {
      const name = goalMinutesMatch[1].trim();
      const minutesCount = (goalMinutesMatch[2].match(/\d{1,3}['’′]/g) || []).length;
      if (minutesCount > 0) {
        const key = name.toLowerCase();
        const existing = playerMap.get(key) || {
          id: createId('fp'),
          playerName: name,
          teamId: homeTeam.id,
          goals: 0,
          assists: 0,
          saves: 0,
          cleanSheet: false,
          yellowCards: 0,
          redCards: 0,
          rating: 7.5,
          motm: false,
        };
        existing.goals += minutesCount;
        playerMap.set(key, existing);
        continue;
      }
    }

    // Player rating line e.g. "Benzema 8.7" or "Modric 2 1 8.5"
    const ratingMatch = line.match(/^([A-Za-z.\s'-]{2,26}?)\s+(\d\.\d)(?:\s|$)/);
    if (ratingMatch) {
      const name = ratingMatch[1].trim();
      if (!/^(match|rating|possession|shots|passes)/i.test(name)) {
        const key = name.toLowerCase();
        const existing = playerMap.get(key) || {
          id: createId('fp'),
          playerName: name,
          teamId: homeTeam.id,
          goals: 0,
          assists: 0,
          saves: 0,
          cleanSheet: false,
          yellowCards: 0,
          redCards: 0,
          rating: 7.0,
          motm: false,
        };
        existing.rating = Number(ratingMatch[2]);
        playerMap.set(key, existing);
      }
    }
  }

  void awayTeam;
  return {
    homeGoals,
    awayGoals,
    playerStats: Array.from(playerMap.values()),
    rawText,
    method: 'local-ocr',
  };
}

async function preprocessImageForOcr(file: File): Promise<Blob | File> {
  try {
    const url = URL.createObjectURL(file);
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = reject;
      el.src = url;
    });
    URL.revokeObjectURL(url);

    // Draw original at 1:1 to detect dark centered scorecard panel bounds
    const srcCanvas = document.createElement('canvas');
    srcCanvas.width = img.width;
    srcCanvas.height = img.height;
    const srcCtx = srcCanvas.getContext('2d');
    if (!srcCtx) return file;
    srcCtx.drawImage(img, 0, 0);

    const srcData = srcCtx.getImageData(0, 0, img.width, img.height).data;
    const y0 = Math.floor(img.height * 0.25);
    const y1 = Math.floor(img.height * 0.7);
    const sampleRows = Math.max(1, Math.floor((y1 - y0) / 2));

    let firstDarkCol = -1;
    let lastDarkCol = -1;
    let centerLumSum = 0;
    let centerSamples = 0;

    for (let x = 0; x < img.width; x++) {
      let darkCount = 0;
      for (let y = y0; y < y1; y += 2) {
        const idx = (y * img.width + x) * 4;
        const lum = 0.299 * srcData[idx] + 0.587 * srcData[idx + 1] + 0.114 * srcData[idx + 2];
        if (lum < 55) darkCount++;
        if (x >= img.width * 0.2 && x <= img.width * 0.8) {
          centerLumSum += lum;
          centerSamples++;
        }
      }
      if (darkCount / sampleRows > 0.65) {
        if (firstDarkCol === -1) firstDarkCol = x;
        lastDarkCol = x;
      }
    }

    const isDarkUi = centerLumSum / Math.max(1, centerSamples) < 120;
    const hasCenteredDarkPanel =
      firstDarkCol !== -1 && lastDarkCol - firstDarkCol > img.width * 0.45;

    const cropX = hasCenteredDarkPanel ? Math.min(img.width - 10, firstDarkCol + 6) : 0;
    const cropRight = hasCenteredDarkPanel ? Math.max(cropX + 10, lastDarkCol - 6) : img.width;
    const cropW = cropRight - cropX;
    const cropH = hasCenteredDarkPanel ? Math.round(img.height * 0.88) : img.height;

    // Erase inner white vertical table borders inside [cropX..cropRight] so Tesseract doesn't read "|" / "4%]"
    if (hasCenteredDarkPanel) {
      const margin = Math.floor(img.width * 0.06);
      const ty0 = Math.floor(img.height * 0.22);
      const ty1 = Math.floor(img.height * 0.78);
      const tRows = Math.max(1, Math.floor((ty1 - ty0) / 2));
      const borderXs: number[] = [];

      for (let x = cropX; x < Math.min(img.width, cropX + margin); x++) {
        let bright = 0;
        for (let y = ty0; y < ty1; y += 2) {
          const idx = (y * img.width + x) * 4;
          const lum = 0.299 * srcData[idx] + 0.587 * srcData[idx + 1] + 0.114 * srcData[idx + 2];
          if (lum > 140) bright++;
        }
        if (bright / tRows > 0.55) borderXs.push(x);
      }

      for (let x = Math.max(0, cropRight - margin); x < cropRight; x++) {
        let bright = 0;
        for (let y = ty0; y < ty1; y += 2) {
          const idx = (y * img.width + x) * 4;
          const lum = 0.299 * srcData[idx] + 0.587 * srcData[idx + 1] + 0.114 * srcData[idx + 2];
          if (lum > 140) bright++;
        }
        if (bright / tRows > 0.55) borderXs.push(x);
      }

      if (borderXs.length > 0) {
        srcCtx.fillStyle = '#000000';
        for (const bx of borderXs) {
          srcCtx.fillRect(Math.max(0, bx - 2), ty0, 5, ty1 - ty0);
        }
      }
    }

    const scale = cropW < 1800 ? Math.min(2.5, 2600 / Math.max(1, cropW)) : 1;
    const outW = Math.round(cropW * scale);
    const outH = Math.round(cropH * scale);

    const outCanvas = document.createElement('canvas');
    outCanvas.width = outW;
    outCanvas.height = outH;
    const outCtx = outCanvas.getContext('2d');
    if (!outCtx) return file;

    outCtx.imageSmoothingEnabled = true;
    outCtx.imageSmoothingQuality = 'high';
    outCtx.drawImage(srcCanvas, cropX, 0, cropW, cropH, 0, 0, outW, outH);

    const outImgData = outCtx.getImageData(0, 0, outW, outH);
    const data = outImgData.data;

    for (let i = 0; i < data.length; i += 4) {
      let lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
      if (isDarkUi) lum = 255 - lum;
      // Clean level curve matching verified Cricket 07 OCR extraction
      let v: number;
      if (lum > 185) v = 255;
      else if (lum < 85) v = 0;
      else v = Math.round(((lum - 85) / 100) * 255);

      data[i] = v;
      data[i + 1] = v;
      data[i + 2] = v;
    }

    outCtx.putImageData(outImgData, 0, 0);

    const blob = await new Promise<Blob | null>((resolve) =>
      outCanvas.toBlob(resolve, 'image/png')
    );
    return blob || file;
  } catch {
    return file;
  }
}

export async function extractMatchFromPhoto(
  file: File,
  sport: SportType,
  homeTeam: Team,
  awayTeam: Team,
  geminiApiKey?: string,
  onProgress?: (pct: number) => void
): Promise<ParsedCricketResult | ParsedFootballResult> {
  if (geminiApiKey && geminiApiKey.trim().length > 10) {
    onProgress?.(40);
    const result = await parseWithGeminiVision(file, sport, homeTeam, awayTeam, geminiApiKey.trim());
    onProgress?.(100);
    return result;
  }

  onProgress?.(10);
  const ocrInput = await preprocessImageForOcr(file);
  const worker = await Tesseract.createWorker('eng', 1, {
    logger: (m) => {
      if (m.status === 'recognizing text' && typeof m.progress === 'number') {
        onProgress?.(10 + Math.round(m.progress * 90));
      }
    },
  });

  try {
    if (sport === 'cricket') {
      await worker.setParameters({
        tessedit_pageseg_mode: Tesseract.PSM.SINGLE_BLOCK,
      });
    }
    const workerResult = await worker.recognize(ocrInput);
    const rawText = workerResult.data.text || '';
    if (sport === 'cricket') {
      return parseCricketText(rawText, homeTeam, awayTeam);
    }
    return parseFootballText(rawText, homeTeam, awayTeam);
  } finally {
    await worker.terminate();
  }
}
