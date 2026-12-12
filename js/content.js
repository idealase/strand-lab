// Product content. Names, directions and claims come only from kerastase.com.au
// (see SOURCES). Where the official page gives no directions, the step says so and
// points to the label rather than inventing an amount or a time.
//
// The client never sees a recommendation from this file. composeRitual() only seeds
// the stylist's routine builder with a starting template that the stylist edits.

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

// Step kinds, in the order a routine usually runs.
export const KINDS = {
  cleanse:   { label: 'Cleanse' },
  condition: { label: 'Condition' },
  mask:      { label: 'Weekly mask' },
  treatment: { label: 'Treatment' },
  protect:   { label: 'Protect' },
  finish:    { label: 'Finish' },
};

// where: scalp | lengths | ends | all · when: wet | towel | dry | any
export const PRODUCTS = {
  glossShampoo:      { kind: 'cleanse', name: 'Gloss Absolu Hydra-Glaze Illuminating Shampoo', for: 'fine to medium hair', url: SOURCES.gloss, where: 'all', when: 'wet', how: 'Massage into the scalp, let the lather move through the lengths, then rinse.', src: SOURCES.glossGuide },
  glossCremeShampoo: { kind: 'cleanse', name: 'Gloss Absolu Crème Hydra-Glaze Shampoo', for: 'thicker, drier hair', url: SOURCES.gloss, where: 'all', when: 'wet', how: 'Massage into the scalp, let the lather move through the lengths, then rinse.', src: SOURCES.glossGuide },
  glossConditioner:  { kind: 'condition', name: 'Gloss Absolu Insta Glaze Conditioner', url: SOURCES.gloss, where: 'lengths', when: 'wet', leave: '3–5 min', how: 'After washing, apply to mid-lengths and ends. Leave 3 to 5 minutes, then rinse.', src: SOURCES.glossGuide },
  glossSpray:        { kind: 'protect', name: 'Gloss Absolu Anti-Frizz Glaze All-in-1 Spray', url: SOURCES.gloss, where: 'lengths', when: 'towel', how: 'Mist through damp lengths before blow-drying. Protects from heat up to 230°C.', src: SOURCES.glossGuide },

  nutritiveShampoo:  { kind: 'cleanse', name: 'Nutritive Bain Satin Hydrating Shampoo', for: 'normal to slightly dry hair', url: SOURCES.nutritive, where: 'all', when: 'wet', src: SOURCES.nutritive },
  nutritiveRiche:    { kind: 'cleanse', name: 'Nutritive Bain Satin Riche', for: 'very dry hair', url: SOURCES.nutritive, where: 'all', when: 'wet', src: SOURCES.nutritive },
  nutritiveLait:     { kind: 'condition', name: 'Nutritive Lait Vital Conditioner', url: SOURCES.nutritive, where: 'lengths', when: 'wet', how: 'Condition after cleansing to lock in moisture.', src: SOURCES.nutritive },
  nutritiveMask:     { kind: 'mask', name: 'Nutritive Masquintense', for: 'fine hair', url: SOURCES.nutritive, where: 'lengths', when: 'wet', freq: '1–2× a week', how: 'Use in place of conditioner once or twice a week.', src: SOURCES.nutritive },
  nutritiveMaskRiche:{ kind: 'mask', name: 'Nutritive Masquintense Riche', for: 'thick hair', url: SOURCES.nutritive, where: 'lengths', when: 'wet', freq: '1–2× a week', how: 'Use in place of conditioner once or twice a week.', src: SOURCES.nutritive },
  nutritiveNight:    { kind: 'treatment', name: 'Nutritive Magic 8H Night Serum', url: SOURCES.nutritive, where: 'lengths', when: 'towel', freq: 'evenings', how: 'Apply to towel-dried lengths in the evening and leave in overnight.', src: SOURCES.glossGuide },

  resistanceShampoo: { kind: 'cleanse', name: 'Résistance Strengthening Shampoo for Brittle Hair', url: SOURCES.resistance, where: 'all', when: 'wet', src: SOURCES.resistance },
  resistanceCond:    { kind: 'condition', name: 'Résistance Strengthening Anti-Breakage Conditioner', url: SOURCES.resistance, where: 'lengths', when: 'wet', src: SOURCES.resistance },
  resistancePrimer:  { kind: 'protect', name: 'Résistance Blow-Dry Primer for Damaged Hair', url: SOURCES.resistance, where: 'lengths', when: 'towel', how: 'A heat protectant for blow-drying damaged hair.', src: SOURCES.resistance },

  genesisShampooThin:  { kind: 'cleanse', name: 'Genesis Fortifying Shampoo for Thin Hair', url: SOURCES.genesis, where: 'all', when: 'wet', src: SOURCES.genesisSerum },
  genesisShampooThick: { kind: 'cleanse', name: 'Genesis Fortifying Shampoo for Thick Hair', url: SOURCES.genesis, where: 'all', when: 'wet', src: SOURCES.genesisSerum },
  genesisCond:       { kind: 'condition', name: 'Genesis Reconstructing Anti Hair-fall Conditioner', url: SOURCES.genesis, where: 'lengths', when: 'wet', src: SOURCES.genesisSerum },
  genesisSerum:      { kind: 'treatment', name: 'Genesis Anti Hair-Fall Fortifying Serum', url: SOURCES.genesisSerum, where: 'scalp', when: 'towel', freq: 'daily for 6 weeks', amount: '4 doses, each one pipette filled to the mark (10 doses with the 30 ml bottle)', doses: 4, how: 'Once a day, in the morning or before bed, for 6 weeks, on dry or towel-dried scalp, section by section. Do not rinse.', src: SOURCES.genesisSerum },

  densifiqueShampoo: { kind: 'cleanse', name: 'Densifique Densité Bodifying Shampoo', url: SOURCES.densifique, where: 'all', when: 'wet', src: SOURCES.densifique },
  densifiqueCond:    { kind: 'condition', name: 'Densifique Bodifying Conditioner', url: SOURCES.densifique, where: 'lengths', when: 'wet', src: SOURCES.densifique },

  chromaShampoo:     { kind: 'cleanse', name: 'Chroma Absolu Respect Shampoo', for: 'fine coloured hair', url: SOURCES.chroma, where: 'all', when: 'wet', src: SOURCES.chroma },
  chromaRiche:       { kind: 'cleanse', name: 'Chroma Absolu Riche Respect Shampoo', for: 'thick coloured hair', url: SOURCES.chroma, where: 'all', when: 'wet', src: SOURCES.chroma },
  chromaCond:        { kind: 'condition', name: 'Chroma Absolu Cica Conditioner', url: SOURCES.chroma, where: 'lengths', when: 'wet', src: SOURCES.chroma },
  chromaAcid:        { kind: 'treatment', name: 'Chroma Absolu Soin Acid High Shine Treatment', url: SOURCES.chroma, where: 'lengths', when: 'towel', leave: '1–2 min', how: 'On towel-dried lengths between shampoo and conditioner. Massage for 1 to 2 minutes, then rinse.', src: SOURCES.glossGuide },

  blondShampoo:      { kind: 'cleanse', name: 'Blond Absolu Bain Lumière Shampoo', url: SOURCES.blond, where: 'all', when: 'wet', src: SOURCES.blond },
  blondPurple:       { kind: 'cleanse', name: 'Blond Absolu Ultra-Violet Purple Shampoo', for: 'cool blonde or grey hair', url: SOURCES.blond, where: 'all', when: 'wet', src: SOURCES.blond },
  blondCond:         { kind: 'condition', name: 'Blond Absolu Cicaflash Conditioner', url: SOURCES.blond, where: 'lengths', when: 'wet', src: SOURCES.blond },

  curlShampoo:       { kind: 'cleanse', name: 'Curl Manifesto Hydrating Douceur Shampoo', url: SOURCES.curl, where: 'all', when: 'wet', how: 'Cleanse first in the Curl Manifesto routine.', src: SOURCES.curl },
  curlMask:          { kind: 'condition', name: 'Curl Manifesto Hydrating Nutrition Mask', for: 'wavy to curly hair', url: SOURCES.curl, where: 'lengths', when: 'wet', how: 'While hair is still wet, to lock in moisture.', src: SOURCES.curl },
  curlCond:          { kind: 'condition', name: 'Curl Manifesto Essential Hydrating Conditioner', for: 'curly to coily hair', url: SOURCES.curl, where: 'lengths', when: 'wet', how: 'While hair is still wet, to lock in moisture.', src: SOURCES.curl },
  curlCreme:         { kind: 'protect', name: 'Curl Manifesto Crème de Jour', url: SOURCES.curl, where: 'lengths', when: 'wet', how: 'After conditioning, on wet hair, to define curls and protect from heat.', src: SOURCES.curl },

  elixir:            { kind: 'finish', name: 'Elixir Ultime Hair Oil', url: SOURCES.elixir, where: 'ends', when: 'any', amount: '1 or 2 drops', how: 'On wet or dry hair, starting at the mid-lengths and working towards the ends. Also works before shampoo, before blow-drying, or for touch-ups.', src: SOURCES.elixir },
};

export const CONCERNS = {
  shine:   { label: 'Shine', line: 'Hair looks dull' },
  frizz:   { label: 'Frizz', line: 'Hair puffs up and won’t lie flat' },
  dryness: { label: 'Dryness', line: 'Hair feels rough, especially the ends' },
  damage:  { label: 'Damage', line: 'Colouring or heat styling has weakened it' },
  fall:    { label: 'Hair fall', line: 'More hair than usual in the brush, from breakage' },
  body:    { label: 'Volume', line: 'Hair feels flat or thin' },
};

export const SHADE_LABELS = { noir: 'Noir', brunette: 'Brunette', copper: 'Copper', blonde: 'Blonde', silver: 'Silver' };
export const PATTERN_LABELS = { straight: 'Straight', wavy: 'Wavy', curly: 'Curly', coily: 'Coily' };
export const TEXTURE_LABELS = { fine: 'Fine', medium: 'Medium', thick: 'Thick' };
export const STATE_LABELS = { natural: 'Natural', coloured: 'Coloured', lightened: 'Lightened' };

// Recommended oil for the interactive finish, by strand texture (label says 1 or 2 drops).
export const DROPS = { fine: 1, medium: 2, thick: 2 };

/** Starting template for the stylist's routine builder: ordered products for a client profile. */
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
  let [cleanse, condition] = base;
  const scalpLed = concern === 'fall' || concern === 'body';
  if (!scalpLed) {
    if (state === 'lightened') { cleanse = shade === 'silver' ? 'blondPurple' : 'blondShampoo'; condition = 'blondCond'; }
    else if (state === 'coloured') { cleanse = thick ? 'chromaRiche' : 'chromaShampoo'; condition = 'chromaCond'; }
    if (textured) { cleanse = 'curlShampoo'; condition = pattern === 'coily' ? 'curlCond' : 'curlMask'; }
  }
  const why = {
    shine: 'Smooths the hair surface so it reflects more light.',
    frizz: 'Smooths the hair before styling.',
    dryness: 'Made for dry hair.',
    damage: 'Made for weak and damaged hair.',
    fall: 'Part of the Genesis range. Its breakage claim was tested on the shampoo, mask and serum used together.',
    body: 'Made for thin or thinning hair.',
  }[concern];
  add(cleanse, textured && !scalpLed ? 'Made for curly hair.' : state !== 'natural' && !scalpLed ? `Made for ${state} hair.` : why);
  if (state === 'coloured' && concern === 'shine') add('chromaAcid', 'A shine treatment for coloured hair, used between shampoo and conditioner.');
  add(condition, 'Apply to the mid-lengths and ends, not the scalp.');
  if (concern === 'dryness') add(thick ? 'nutritiveMaskRiche' : 'nutritiveMask', 'Use once or twice a week instead of conditioner.');
  if (concern === 'fall') add('genesisSerum', 'A daily scalp treatment, used for six weeks.');
  if (concern === 'dryness' && !textured) add('nutritiveNight', 'Applied in the evening and left in overnight.');

  // Prime & protect.
  if (textured) add('curlCreme', 'Defines curls and protects against heat.');
  else if (concern === 'damage') add('resistancePrimer', 'Protects damaged hair before blow-drying.');
  else if (concern === 'shine' || concern === 'frizz') add('glossSpray', 'Protects against heat and humidity before blow-drying.');

  add('elixir', 'One or two drops on the mid-lengths and ends. Keep it away from the roots.');
  return steps;
}

export const WHERE_LABELS = { scalp: 'Scalp', lengths: 'Mid-lengths & ends', ends: 'Mid-lengths to ends', all: 'Scalp, then through' };
export const WHEN_LABELS = { wet: 'Wet hair', towel: 'Towel-dried', dry: 'Dry hair', any: 'Wet or dry' };
