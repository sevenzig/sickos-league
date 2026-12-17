export type TeamResolveResult =
  | { kind: 'found'; name: string }
  | { kind: 'ambiguous'; options: string[] }
  | { kind: 'unknown' };

// Maps normalized aliases → teams.name values (the canonical names in the DB).
// null means the input is ambiguous between multiple teams.
const ALIAS_MAP: Record<string, string | null> = {
  // Arizona Cardinals
  ari: 'Arizona', arizona: 'Arizona', cardinals: 'Arizona', cards: 'Arizona',
  // Atlanta Falcons
  atl: 'Atlanta', atlanta: 'Atlanta', falcons: 'Atlanta',
  // Baltimore Ravens
  bal: 'Baltimore', baltimore: 'Baltimore', ravens: 'Baltimore',
  // Buffalo Bills
  buf: 'Buffalo', buffalo: 'Buffalo', bills: 'Buffalo',
  // Carolina Panthers
  car: 'Carolina', carolina: 'Carolina', panthers: 'Carolina',
  // Chicago Bears
  chi: 'Chicago', chicago: 'Chicago', bears: 'Chicago',
  // Cincinnati Bengals
  cin: 'Cincinnati', cincinnati: 'Cincinnati', bengals: 'Cincinnati',
  // Cleveland Browns
  cle: 'Cleveland', cleveland: 'Cleveland', browns: 'Cleveland',
  // Dallas Cowboys
  dal: 'Dallas', dallas: 'Dallas', cowboys: 'Dallas',
  // Denver Broncos
  den: 'Denver', denver: 'Denver', broncos: 'Denver',
  // Detroit Lions
  det: 'Detroit', detroit: 'Detroit', lions: 'Detroit',
  // Green Bay Packers
  gb: 'Green Bay', gbp: 'Green Bay', 'green bay': 'Green Bay', greenbay: 'Green Bay', packers: 'Green Bay',
  // Houston Texans
  hou: 'Houston', houston: 'Houston', texans: 'Houston',
  // Indianapolis Colts
  ind: 'Indianapolis', indianapolis: 'Indianapolis', colts: 'Indianapolis', indy: 'Indianapolis',
  // Jacksonville Jaguars
  jax: 'Jacksonville', jac: 'Jacksonville', jacksonville: 'Jacksonville', jaguars: 'Jacksonville',
  // Kansas City Chiefs
  kc: 'Kansas City', kan: 'Kansas City', 'kansas city': 'Kansas City', kansascity: 'Kansas City', chiefs: 'Kansas City',
  // Las Vegas Raiders
  lv: 'Las Vegas', lvr: 'Las Vegas', 'las vegas': 'Las Vegas', lasvegas: 'Las Vegas', raiders: 'Las Vegas',
  // LA Chargers
  lac: 'LA Chargers', chargers: 'LA Chargers', 'la chargers': 'LA Chargers',
  // LA Rams
  lar: 'LA Rams', rams: 'LA Rams', 'la rams': 'LA Rams',
  // Ambiguous: LA alone
  la: null,
  // Miami Dolphins
  mia: 'Miami', miami: 'Miami', dolphins: 'Miami',
  // Minnesota Vikings
  min: 'Minnesota', minnesota: 'Minnesota', vikings: 'Minnesota',
  // New England Patriots
  ne: 'New England', nep: 'New England', 'new england': 'New England', newengland: 'New England', patriots: 'New England', pats: 'New England',
  // New Orleans Saints
  no: 'New Orleans', nos: 'New Orleans', 'new orleans': 'New Orleans', neworleans: 'New Orleans', saints: 'New Orleans',
  // NY Giants
  nyg: 'NY Giants', 'ny giants': 'NY Giants', giants: 'NY Giants',
  // NY Jets
  nyj: 'NY Jets', 'ny jets': 'NY Jets', jets: 'NY Jets',
  // Ambiguous: NY / New York alone
  ny: null, 'new york': null, newyork: null,
  // Philadelphia Eagles
  phi: 'Philadelphia', philadelphia: 'Philadelphia', eagles: 'Philadelphia', philly: 'Philadelphia',
  // Pittsburgh Steelers
  pit: 'Pittsburgh', pittsburgh: 'Pittsburgh', steelers: 'Pittsburgh',
  // San Francisco 49ers
  sf: 'San Francisco', sfo: 'San Francisco', 'san francisco': 'San Francisco', sanfrancisco: 'San Francisco',
  '49ers': 'San Francisco', niners: 'San Francisco',
  // Seattle Seahawks
  sea: 'Seattle', seattle: 'Seattle', seahawks: 'Seattle', hawks: 'Seattle',
  // Tampa Bay Buccaneers
  tb: 'Tampa Bay', 'tampa bay': 'Tampa Bay', tampabay: 'Tampa Bay', buccaneers: 'Tampa Bay', bucs: 'Tampa Bay',
  // Tennessee Titans
  ten: 'Tennessee', tennessee: 'Tennessee', titans: 'Tennessee',
  // Washington Commanders
  was: 'Washington', wsh: 'Washington', wft: 'Washington', washington: 'Washington', commanders: 'Washington',
};

const AMBIGUOUS_OPTIONS: Record<string, string[]> = {
  la: ['LA Rams (LAR)', 'LA Chargers (LAC)'],
  ny: ['NY Giants (NYG)', 'NY Jets (NYJ)'],
  'new york': ['NY Giants (NYG)', 'NY Jets (NYJ)'],
  newyork: ['NY Giants (NYG)', 'NY Jets (NYJ)'],
};

export function resolveTeamInput(raw: string): TeamResolveResult {
  const normalized = raw.trim().toLowerCase().replace(/[.,!?]/g, '');
  if (normalized in ALIAS_MAP) {
    const name = ALIAS_MAP[normalized];
    if (name === null) {
      return { kind: 'ambiguous', options: AMBIGUOUS_OPTIONS[normalized] ?? [] };
    }
    return { kind: 'found', name };
  }
  return { kind: 'unknown' };
}

/**
 * Tokenize whitespace-split args into team name tokens.
 * Tries bigrams first so "kansas city" and "new england" work alongside
 * single-word inputs like "PHI" in the same command.
 */
export function parseTeamTokens(args: string[]): string[] {
  const clean = args.map((a) => a.replace(/,/g, '').trim()).filter(Boolean);
  const tokens: string[] = [];
  let i = 0;
  while (i < clean.length) {
    if (i + 1 < clean.length) {
      const bigram = `${clean[i]} ${clean[i + 1]}`;
      if (resolveTeamInput(bigram).kind !== 'unknown') {
        tokens.push(bigram);
        i += 2;
        continue;
      }
    }
    tokens.push(clean[i]);
    i++;
  }
  return tokens;
}
