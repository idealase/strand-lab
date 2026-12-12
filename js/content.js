// Ritual content. Product names, directions and claims come only from kerastase.com.au
// (see SOURCES). Where the official page gives no directions, the step says so and
// points to the label rather than inventing an amount or a time.

const AU = 'https://www.kerastase.com.au';
const range = (slug) => `${AU}/products/collections/${slug}/`;

export const SOURCES = {
  elixir: `${AU}/collections/elixir-ultime/elixir-ultime-refillable-hair-oil/KER_00303.html`,
  genesisSerum: `${AU}/collections/genesis/genesis-serum-anti-chute-fortifiant/au-genesis-serum-anti-chute-fortifiant.html`,
  glossGuide: `${AU}/care-for-your-hair/how-to-get-shiny-glossy-hair.html`,
  nutritive: range('nutritive'), resistance: range('resistance'), genesis: range('genesis'),
  blond: range('blond-absolu'), chroma: range('chroma-absolu'), curl: range('curl-manifesto'),
  densifique: range('densifique'), gloss: range('gloss-absolu'),
};

// Step kinds, with the salon's French name and an English gloss.
export const KINDS = {
  bain:   { fr: 'Bain', en: 'Cleanse' },
  soin:   { fr: 'Soin', en: 'Condition' },
  masque: { fr: 'Masque', en: 'Weekly mask' },
  serum:  { fr: 'Sérum', en: 'Treat' },
  apprêt: { fr: 'Apprêt', en: 'Prime & protect' },
  huile:  { fr: 'Huile', en: 'Finish' },
};

// where: scalp | lengths | ends | all · when: wet | towel | dry | any
export const PRODUCTS = {
  glossShampoo:      { kind: 'bain', name: 'Gloss Absolu Hydra-Glaze Illuminating Shampoo', for: 'fine to medium hair', url: SOURCES.gloss, where: 'all', when: 'wet', how: 'Massage into the scalp, let the lather move through the lengths, then rinse.', src: SOURCES.glossGuide },
  glossCremeShampoo: { kind: 'bain', name: 'Gloss Absolu Crème Hydra-Glaze Shampoo', for: 'thicker, drier hair', url: SOURCES.gloss, where: 'all', when: 'wet', how: 'Massage into the scalp, let the lather move through the lengths, then rinse.', src: SOURCES.glossGuide },
  glossConditioner:  { kind: 'soin', name: 'Gloss Absolu Insta Glaze Conditioner', url: SOURCES.gloss, where: 'lengths', when: 'wet', leave: '3–5 min', how: 'After washing, apply to mid-lengths and ends. Leave 3 to 5 minutes, then rinse.', src: SOURCES.glossGuide },
  glossSpray:        { kind: 'apprêt', name: 'Gloss Absolu Anti-Frizz Glaze All-in-1 Spray', url: SOURCES.gloss, where: 'lengths', when: 'towel', how: 'Mist through damp lengths before blow-drying. Protects from heat up to 230°C.', src: SOURCES.glossGuide },

  nutritiveShampoo:  { kind: 'bain', name: 'Nutritive Bain Satin Hydrating Shampoo', for: 'normal to slightly dry hair', url: SOURCES.nutritive, where: 'all', when: 'wet', src: SOURCES.nutritive },
  nutritiveRiche:    { kind: 'bain', name: 'Nutritive Bain Satin Riche', for: 'very dry hair', url: SOURCES.nutritive, where: 'all', when: 'wet', src: SOURCES.nutritive },
  nutritiveLait:     { kind: 'soin', name: 'Nutritive Lait Vital Conditioner', url: SOURCES.nutritive, where: 'lengths', when: 'wet', how: 'Condition after cleansing to lock in moisture.', src: SOURCES.nutritive },
  nutritiveMask:     { kind: 'masque', name: 'Nutritive Masquintense', for: 'fine hair', url: SOURCES.nutritive, where: 'lengths', when: 'wet', freq: '1–2× a week', how: 'Use in place of conditioner once or twice a week.', src: SOURCES.nutritive },
  nutritiveMaskRiche:{ kind: 'masque', name: 'Nutritive Masquintense Riche', for: 'thick hair', url: SOURCES.nutritive, where: 'lengths', when: 'wet', freq: '1–2× a week', how: 'Use in place of conditioner once or twice a week.', src: SOURCES.nutritive },
  nutritiveNight:    { kind: 'serum', name: 'Nutritive Magic 8H Night Serum', url: SOURCES.nutritive, where: 'lengths', when: 'towel', freq: 'evenings', how: 'Apply to towel-dried lengths in the evening and leave in overnight.', src: SOURCES.glossGuide },

  resistanceShampoo: { kind: 'bain', name: 'Résistance Strengthening Shampoo for Brittle Hair', url: SOURCES.resistance, where: 'all', when: 'wet', src: SOURCES.resistance },
  resistanceCond:    { kind: 'soin', name: 'Résistance Strengthening Anti-Breakage Conditioner', url: SOURCES.resistance, where: 'lengths', when: 'wet', src: SOURCES.resistance },
  resistancePrimer:  { kind: 'apprêt', name: 'Résistance Blow-Dry Primer for Damaged Hair', url: SOURCES.resistance, where: 'lengths', when: 'towel', how: 'A heat protectant for blow-drying damaged hair.', src: SOURCES.resistance },

  genesisShampooThin:  { kind: 'bain', name: 'Genesis Fortifying Shampoo for Thin Hair', url: SOURCES.genesis, where: 'all', when: 'wet', src: SOURCES.genesisSerum },
  genesisShampooThick: { kind: 'bain', name: 'Genesis Fortifying Shampoo for Thick Hair', url: SOURCES.genesis, where: 'all', when: 'wet', src: SOURCES.genesisSerum },
  genesisCond:       { kind: 'soin', name: 'Genesis Reconstructing Anti Hair-fall Conditioner', url: SOURCES.genesis, where: 'lengths', when: 'wet', src: SOURCES.genesisSerum },
  genesisSerum:      { kind: 'serum', name: 'Genesis Anti Hair-Fall Fortifying Serum', url: SOURCES.genesisSerum, where: 'scalp', when: 'towel', freq: 'daily for 6 weeks', amount: '4 marked pipettes (90 ml bottle)', how: 'Once a day, morning or night, on dry or towel-dried scalp, section by section. Do not rinse.', src: SOURCES.genesisSerum },

  densifiqueShampoo: { kind: 'bain', name: 'Densifique Densité Bodifying Shampoo', url: SOURCES.densifique, where: 'all', when: 'wet', src: SOURCES.densifique },
  densifiqueCond:    { kind: 'soin', name: 'Densifique Bodifying Conditioner', url: SOURCES.densifique, where: 'lengths', when: 'wet', src: SOURCES.densifique },

  chromaShampoo:     { kind: 'bain', name: 'Chroma Absolu Respect Shampoo', for: 'fine coloured hair', url: SOURCES.chroma, where: 'all', when: 'wet', src: SOURCES.chroma },
  chromaRiche:       { kind: 'bain', name: 'Chroma Absolu Riche Respect Shampoo', for: 'thick coloured hair', url: SOURCES.chroma, where: 'all', when: 'wet', src: SOURCES.chroma },
  chromaCond:        { kind: 'soin', name: 'Chroma Absolu Cica Conditioner', url: SOURCES.chroma, where: 'lengths', when: 'wet', src: SOURCES.chroma },
  chromaAcid:        { kind: 'serum', name: 'Chroma Absolu Soin Acid High Shine Treatment', url: SOURCES.chroma, where: 'lengths', when: 'towel', leave: '1–2 min', how: 'On towel-dried lengths between shampoo and conditioner. Massage for 1 to 2 minutes, then rinse.', src: SOURCES.glossGuide },

  blondShampoo:      { kind: 'bain', name: 'Blond Absolu Bain Lumière Shampoo', url: SOURCES.blond, where: 'all', when: 'wet', src: SOURCES.blond },
  blondPurple:       { kind: 'bain', name: 'Blond Absolu Ultra-Violet Purple Shampoo', for: 'cool blonde or grey hair', url: SOURCES.blond, where: 'all', when: 'wet', src: SOURCES.blond },
  blondCond:         { kind: 'soin', name: 'Blond Absolu Cicaflash Conditioner', url: SOURCES.blond, where: 'lengths', when: 'wet', src: SOURCES.blond },

  curlShampoo:       { kind: 'bain', name: 'Curl Manifesto Hydrating Douceur Shampoo', url: SOURCES.curl, where: 'all', when: 'wet', how: 'Cleanse first in the Curl Manifesto routine.', src: SOURCES.curl },
  curlMask:          { kind: 'soin', name: 'Curl Manifesto Hydrating Nutrition Mask', for: 'wavy to curly hair', url: SOURCES.curl, where: 'lengths', when: 'wet', how: 'While hair is still wet, to lock in moisture.', src: SOURCES.curl },
  curlCond:          { kind: 'soin', name: 'Curl Manifesto Essential Hydrating Conditioner', for: 'curly to coily hair', url: SOURCES.curl, where: 'lengths', when: 'wet', how: 'While hair is still wet, to lock in moisture.', src: SOURCES.curl },
  curlCreme:         { kind: 'apprêt', name: 'Curl Manifesto Crème de Jour', url: SOURCES.curl, where: 'lengths', when: 'wet', how: 'After conditioning, on wet hair, to define curls and protect from heat.', src: SOURCES.curl },

  elixir:            { kind: 'huile', name: 'Elixir Ultime Hair Oil', url: SOURCES.elixir, where: 'ends', when: 'any', amount: '1 or 2 drops', how: 'On wet or dry hair, starting at the mid-lengths and working towards the ends. Also works before shampoo, before blow-drying, or for touch-ups.', src: SOURCES.elixir },
};

export const CONCERNS = {
  shine:   { label: 'Shine', line: 'It looks dull and doesn’t catch the light', for: 'for shine' },
  frizz:   { label: 'Frizz', line: 'It puffs up and won’t lie smooth', for: 'for smoothness' },
  dryness: { label: 'Dryness', line: 'It feels rough, with thirsty ends', for: 'for softness' },
  damage:  { label: 'Damage', line: 'Colour or heat have left it weak', for: 'for strength' },
  fall:    { label: 'Hair fall', line: 'More strands in the brush than you’d like', for: 'for breakage' },
  body:    { label: 'Body', line: 'It feels fine, flat or thinning', for: 'for body' },
};

export const SHADE_LABELS = { noir: 'Noir', brunette: 'Brunette', copper: 'Copper', blonde: 'Blonde', silver: 'Silver' };
export const PATTERN_LABELS = { straight: 'Straight', wavy: 'Wavy', curly: 'Curly', coily: 'Coily' };
export const TEXTURE_LABELS = { fine: 'Fine', medium: 'Medium', thick: 'Thick' };
export const STATE_LABELS = { natural: 'Natural', coloured: 'Coloured', lightened: 'Lightened' };

// Recommended oil for the interactive finish, by strand texture (label says 1 or 2 drops).
export const DROPS = { fine: 1, medium: 2, thick: 2 };

/** Compose a ritual for a profile → ordered list of product ids, with a reason each. */
export function composeRitual({ pattern, texture, state, concern, shade }) {
  const thick = texture === 'thick';
  const textured = pattern === 'curly' || pattern === 'coily';
  const steps = [];
  const add = (id, why) => { if (!steps.some((s) => s.id === id)) steps.push({ id, why, ...PRODUCTS[id] }); };

  // Cleanse and condition: the concern sets the range, then pattern and colour refine it.
  const base = {
    shine:   [thick ? 'glossCremeShampoo' : 'glossShampoo', 'glossConditioner'],
    frizz:   [thick ? 'glossCremeShampoo' : 'glossShampoo', 'glossConditioner'],
    dryness: [thick ? 'nutritiveRiche' : 'nutritiveShampoo', 'nutritiveLait'],
    damage:  ['resistanceShampoo', 'resistanceCond'],
    fall:    [thick ? 'genesisShampooThick' : 'genesisShampooThin', 'genesisCond'],
    body:    ['densifiqueShampoo', 'densifiqueCond'],
  }[concern];
  let [bain, soin] = base;
  const scalpLed = concern === 'fall' || concern === 'body';
  if (!scalpLed) {
    if (state === 'lightened') { bain = shade === 'silver' ? 'blondPurple' : 'blondShampoo'; soin = 'blondCond'; }
    else if (state === 'coloured') { bain = thick ? 'chromaRiche' : 'chromaShampoo'; soin = 'chromaCond'; }
    if (textured) { bain = 'curlShampoo'; soin = pattern === 'coily' ? 'curlCond' : 'curlMask'; }
  }
  const why = {
    shine: 'Sets up the glaze: smooth cuticles reflect more light.',
    frizz: 'A smoothing base so the finish has less to tame.',
    dryness: 'Cleanses without stripping what dry hair needs.',
    damage: 'A gentler, reconstructing cleanse for weakened fibres.',
    fall: 'Starts the Genesis system; its breakage claim is for shampoo, mask and serum together.',
    body: 'Lifts at the root without weighing fine hair down.',
  }[concern];
  add(bain, textured && !scalpLed ? 'Curl-friendly cleanse that keeps definition.' : state !== 'natural' && !scalpLed ? `Made for ${state} hair, so the result lasts between visits.` : why);
  if (state === 'coloured' && concern === 'shine') add('chromaAcid', 'A gloss treatment between shampoo and conditioner, for colour that shines.');
  add(soin, 'Mid-lengths and ends only: the scalp doesn’t need it.');
  if (concern === 'dryness') add(thick ? 'nutritiveMaskRiche' : 'nutritiveMask', 'Once or twice a week, in place of conditioner.');
  if (concern === 'fall') add('genesisSerum', 'The daily scalp step. Six weeks is the commitment.');
  if (concern === 'dryness' && !textured) add('nutritiveNight', 'Works while you sleep; nothing to rinse.');

  // Prime & protect.
  if (textured) add('curlCreme', 'Defines curls and protects from heat.');
  else if (concern === 'damage') add('resistancePrimer', 'Heat is the enemy of weak hair; protect before every blow-dry.');
  else if (concern === 'shine' || concern === 'frizz') add('glossSpray', 'Seals out humidity before the dryer.');

  add('elixir', 'The last touch. Less than you think, and never at the roots.');
  return steps;
}

export const WHERE_LABELS = { scalp: 'Scalp', lengths: 'Mid-lengths & ends', ends: 'Mid-lengths to ends', all: 'Scalp, then through' };
export const WHEN_LABELS = { wet: 'Wet hair', towel: 'Towel-dried', dry: 'Dry hair', any: 'Wet or dry' };
