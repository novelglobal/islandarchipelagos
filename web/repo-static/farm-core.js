/* THE FARM'S OWN SENSE (farm.js draws it, test/farm.mjs proves it): what is kept, what can be recorded, and what follows from it.
   Records only ever add: where a mob is, how many, how long a paddock has rested are all worked out from the records in the order they
   happened, so two phones out of signal each add theirs and both count. Stock units are the common New Zealand figures; a mob can carry its own */
(function (root) {
  'use strict';
  const DAY = 864e5;
  /* kind: [class, stock units, its young's class] */
  const KINDS = {
    sheep: { w: 'SHEEP', young: 'LAMBS', cls: [['EWES', 1], ['HOGGETS', 0.7], ['LAMBS', 0.6], ['RAMS', 0.8], ['WETHERS', 0.7]] },
    beef: { w: 'BEEF', nait: 1, young: 'CALVES', cls: [['COWS', 5.5], ['HEIFERS', 4.5], ['STEERS', 5], ['CALVES', 3.5], ['BULLS', 5.5]] },
    dairy: { w: 'DAIRY', nait: 1, milk: 1, young: 'CALVES', cls: [['MILKERS', 7.5], ['DRY COWS', 5.5], ['HEIFERS', 5], ['CALVES', 3.5], ['BULLS', 5.5]] },
    deer: { w: 'DEER', nait: 1, young: 'FAWNS', cls: [['HINDS', 1.9], ['STAGS', 2], ['WEANERS', 1.2], ['FAWNS', 0.6]] },
    goats: { w: 'GOATS', milk: 1, young: 'KIDS', cls: [['DOES', 1], ['KIDS', 0.5], ['BUCKS', 1], ['WETHERS', 0.7]] },
    pigs: { w: 'PIGS', young: 'PIGLETS', cls: [['SOWS', 0], ['BOARS', 0], ['GROWERS', 0], ['PIGLETS', 0]] },
    horses: { w: 'HORSES', young: 'FOALS', cls: [['HORSES', 7], ['FOALS', 4]] },
    alpacas: { w: 'ALPACAS', young: 'CRIA', cls: [['ALPACAS', 0.8], ['CRIA', 0.4]] },
    poultry: { w: 'POULTRY', young: 'CHICKS', cls: [['LAYERS', 0], ['MEAT BIRDS', 0], ['DUCKS', 0], ['CHICKS', 0]] },
    bees: { w: 'BEES', young: 'NUCS', cls: [['HIVES', 0], ['NUCS', 0]] },
    dogs: { w: 'DOGS', young: 'PUPS', cls: [['DOGS', 0], ['PUPS', 0]] }
  };
  /* what stands on the farm that is not in the list: a kind of its own, by the word typed for it */
  const kind = k => KINDS[k] || { w: String(k || '').toUpperCase(), young: 'YOUNG', cls: [], own: 1 };
  /* the breeds most met here, each with its true coat: body, face, and a patch if it has one. Any other is typed */
  const W = '#F6F2E6', K = '#2B2723', B = '#7A4630', T = '#BC9163', Y = '#A8A69D', M = '#E3D3B3';
  const BREEDS = {
    sheep: { ROMNEY: [W, W], PERENDALE: [W, W], COOPWORTH: [W, W], TEXEL: [W, W], SUFFOLK: [W, K], MERINO: [M, M], WILTSHIRE: [W, W], CORRIEDALE: [W, W], 'POLL DORSET': [W, W], HAMPSHIRE: [W, B], 'BORDER LEICESTER': [W, W], COLOURED: [B, K] },
    beef: { ANGUS: [K, K], HEREFORD: [B, W], 'ANGUS HEREFORD': [K, W], FRIESIAN: [K, K, W], SIMMENTAL: [T, W], CHAROLAIS: [M, M], SHORTHORN: [B, B], 'SPECKLE PARK': [W, K, K], LIMOUSIN: [T, T], 'MURRAY GREY': [Y, Y], WAGYU: [K, K], HIGHLAND: [T, T] },
    dairy: { FRIESIAN: [K, K, W], JERSEY: [T, B], KIWICROSS: [B, K], AYRSHIRE: [W, B, B] },
    deer: { RED: [B, B], WAPITI: [T, B], FALLOW: [T, T, W] },
    goats: { BOER: [W, B], ANGORA: [W, W], SAANEN: [W, W], TOGGENBURG: [B, W], KIKO: [W, W], ARAPAWA: [B, K, K] },
    pigs: { 'LARGE WHITE': [M, M], KUNEKUNE: [T, T, K], BERKSHIRE: [K, K], DUROC: [B, B] },
    horses: { 'STATION HACK': [B, B], CLYDESDALE: [B, W], PONY: [Y, Y] },
    alpacas: { HUACAYA: [M, M], SURI: [W, W] },
    poultry: { SHAVER: [B, B], ORPINGTON: [M, M], LEGHORN: [W, W] },
    bees: { ITALIAN: [T, K, K], CARNIOLAN: [Y, K, K] },
    dogs: { HEADING: [K, K, W], HUNTAWAY: [K, T, T] }
  };
  const COAT = { sheep: [W, W], beef: [K, K], dairy: [K, K, W], deer: [B, B], goats: [W, W], pigs: [M, M], horses: [B, B], alpacas: [M, M], poultry: [B, B], bees: [T, K, K], dogs: [K, K, W] };
  const coat = m => (BREEDS[m.kind] || {})[m.br] || COAT[m.kind] || [Y, Y];
  /* a crop is one of three things to look at: a leaf, a root or an ear */
  const CROPS = { SWEDES: 'root', TURNIPS: 'root', POTATOES: 'root', 'FODDER BEET': 'root', OATS: 'ear', BARLEY: 'ear', WHEAT: 'ear', MAIZE: 'ear' }, crop = c => CROPS[c] || 'leaf';
  /* what a paddock's ground is, its colour to begin with (the keeper can change each), and what is drawn on it. p: what grows in patches over it, as many as there are */
  const GROUND = { GRASS: ['#7FA04F', 'grass'], 'HILL PASTURE': ['#A8A25F', 'tuft'], 'LONG GRASS': ['#A9B05C', 'long'], 'DRY GRASS': ['#CDB473', 'tuft'], 'WET GROUND': ['#6E8F68', 'wet'], STUBBLE: ['#D3B878', 'stub'], 'TILLED SOIL': ['#8B6A4C', 'soil'], 'BARE GROUND': ['#AE9472', 'bare'],
    THISTLES: ['#8A7199', 'thistle', 1], WEEDS: ['#5F7F3E', 'weed', 1], RUSHES: ['#5B7048', 'rush', 1], GORSE: ['#D2B02F', 'gorse', 1], RAGWORT: ['#D9BE3C', 'rag', 1], BRACKEN: ['#8C7A45', 'fern', 1], BLACKBERRY: ['#5A4A5C', 'weed', 1] };
  const CROPC = { KALE: '#5E8463', SWEDES: '#6F9468', TURNIPS: '#7C9F5E', OATS: '#C2B36A', PLANTAIN: '#749A55', CHICORY: '#6C9A5A', LUCERNE: '#5F8E50', MAIZE: '#5C8A3F', BARLEY: '#D2BC74', WHEAT: '#D6B665', POTATOES: '#64854A', 'FODDER BEET': '#5F8B4A', RAPE: '#88A860', CLOVER: '#6E9A52' };
  const groundC = (k, own) => (own && /^#[0-9a-f]{6}$/i.test(own[k] || '') && own[k]) || (GROUND[k] || [])[0] || CROPC[k] || '#93A262';
  /* what is on a paddock: one ground, and what grows in patches over it */
  const grounds = v => { const L = String(v || '').split(',').filter(Boolean); return { base: L.find(k => !(GROUND[k] || [])[2]) || '', over: L.filter(k => (GROUND[k] || [])[2]) }; };
  const groundSet = (v, k) => { const g = grounds(v); if ((GROUND[k] || [])[2]) g.over = g.over.includes(k) ? g.over.filter(q => q !== k) : g.over.concat(k); else g.base = g.base === k ? '' : k; return [g.base].concat(g.over).filter(Boolean).join(','); };
  const GRAZE = ['sheep', 'beef', 'dairy', 'deer', 'goats', 'horses', 'alpacas'], WARM = GRAZE.concat(['pigs']);
  /* what can be recorded: w its word, g its group, f its fields, c its causes, d what it does to a count, j a job (0 now, 1 today, 2 soon), k only for these kinds */
  const EV = {
    count: { w: 'COUNT', g: 'STOCK', f: ['mob', 'n'], d: 'set' },
    move: { w: 'MOVE', g: 'STOCK', f: ['mob', 'to'], k: WARM.concat(['bees', 'poultry']) },
    dead: { w: 'DEAD', g: 'STOCK', f: ['mob', 'n', 'tag'], c: ['UNKNOWN', 'SICK', 'BIRTH', 'CAST', 'BLOAT', 'INJURY', 'WATER', 'DOGS', 'OLD'], d: -1, paper: 1 },
    sick: { w: 'SICK', g: 'STOCK', f: ['mob', 'n', 'tag'], c: ['LAME', 'DOWN', 'CAST', 'BLOAT', 'STAGGERS', 'MILK FEVER', 'CALVING', 'FLYSTRIKE', 'ECZEMA', 'SCOUR', 'MASTITIS', 'EYE', 'INJURY', 'THIN'], j: 1, hot: ['DOWN', 'CAST', 'BLOAT', 'STAGGERS', 'MILK FEVER', 'CALVING', 'FLYSTRIKE'] },
    loose: { w: 'STOCK OUT', g: 'STOCK', f: ['mob', 'n'], c: ['ROAD', 'RIVER', 'NEXT DOOR', 'WRONG PADDOCK', 'GARDEN'], j: 0 },
    lost: { w: 'LOST', g: 'STOCK', f: ['mob', 'n', 'tag'], j: 1 },
    stray: { w: 'STRAY', g: 'STOCK', f: ['n', 'tag'], j: 1 },
    born: { w: 'BORN', g: 'STOCK', f: ['mob', 'n'], c: ['UNASSISTED', 'ASSISTED', 'ORPHAN'], d: 1, young: 1 },
    treat: { w: 'TREAT', g: 'STOCK', f: ['mob', 'n', 'prod', 'tag', 'meat', 'milk'], c: ['DRENCH', 'VACCINE', 'DIP', 'ANTIBIOTIC', 'ZINC', 'MINERAL', 'DOG DOSE', 'VARROA'] },
    weigh: { w: 'WEIGH', g: 'STOCK', f: ['mob', 'v:KG', 'v2:SCORE'], k: WARM },
    mate: { w: 'MATE', g: 'STOCK', f: ['mob'], c: ['MALES IN', 'MALES OUT', 'AI', 'ON HEAT'], k: WARM },
    scan: { w: 'SCAN', g: 'STOCK', f: ['mob', 'v:PREGNANT', 'v2:NOT PREGNANT'], k: WARM },
    mark: { w: 'TAIL', g: 'STOCK', f: ['mob', 'n'], d: 'set', c: ['TAILED', 'MARKED', 'DEHORNED', 'TAGGED'], k: ['sheep', 'beef', 'dairy', 'goats'] },
    shear: { w: 'SHEAR', g: 'STOCK', f: ['mob', 'v:BALES'], c: ['SHORN', 'CRUTCHED', 'DAGGED'], k: ['sheep', 'goats', 'alpacas'] },
    wean: { w: 'WEAN', g: 'STOCK', f: ['mob', 'to'], k: WARM },
    test: { w: 'TEST', g: 'STOCK', f: ['mob', 'v:RESULT'], c: ['TB', 'FEC', 'SPORES', 'HERD', 'BLOOD', 'MILK'], k: WARM },
    milk: { w: 'MILK', g: 'STOCK', f: ['mob', 'v:LITRES', 'v2:SOLIDS KG'], c: ['MILKED', 'DRIED OFF'], k: ['dairy', 'goats'] },
    velvet: { w: 'VELVET', g: 'STOCK', f: ['mob', 'n', 'v:KG', 'meat'], k: ['deer'] },
    hive: { w: 'HIVE', g: 'STOCK', f: ['mob', 'n'], c: ['CHECKED', 'SUPER ON', 'FED', 'QUEEN', 'SWARM', 'AFB'], k: ['bees'] },
    on: { w: 'STOCK IN', g: 'STOCK', f: ['mob', 'n', 'tag'], c: ['ARRIVED', 'GRAZING', 'BACK HOME'], d: 1, paper: 1 },
    off: { w: 'STOCK OFF', g: 'STOCK', f: ['mob', 'n', 'tag'], c: ['WORKS', 'SALEYARD', 'NEW FARM', 'GRAZING', 'HOME KILL'], d: -1, paper: 1 },
    split: { w: 'SPLIT MOB', g: 'STOCK', f: ['mob', 'n', 'to'] },
    join: { w: 'JOIN MOBS', g: 'STOCK', f: ['mob', 'mob2'] },
    water: { w: 'WATER', g: 'FIX', f: ['thing'], c: ['NO WATER', 'LEAK', 'LOW', 'DIRTY', 'FROZEN', 'PUMP', 'PIPE'], j: 1, hot: ['NO WATER', 'FROZEN', 'PUMP'] },
    fence: { w: 'FENCE', g: 'FIX', f: ['thing'], c: ['DOWN', 'LOOSE', 'SHORTING', 'POST', 'NEW'], j: 2, hot: ['DOWN'] },
    gate: { w: 'GATE', g: 'FIX', f: ['thing'], c: ['BROKEN', 'LEFT OPEN', 'LATCH', 'NEW'], j: 2, hot: ['LEFT OPEN'] },
    track: { w: 'TRACK', g: 'FIX', f: ['thing'], c: ['SLIP', 'WASHOUT', 'BOG', 'BLOCKED'], j: 2 },
    drain: { w: 'DRAIN', g: 'FIX', f: ['thing'], c: ['BLOCKED', 'CULVERT', 'FLOOD', 'EFFLUENT'], j: 2, hot: ['FLOOD', 'EFFLUENT'] },
    tree: { w: 'TREE DOWN', g: 'FIX', f: [], c: ['CLEAR', 'ON FENCE', 'ON TRACK', 'ON LINES'], j: 2, hot: ['ON LINES'] },
    shed: { w: 'YARDS SHED', g: 'FIX', f: ['thing'], c: ['YARDS', 'SHED', 'MACHINE', 'POWER', 'TOOLS'], j: 2 },
    hazard: { w: 'HAZARD', g: 'FIX', f: [], c: ['HOLE', 'WIRE', 'POWER LINE', 'STEEP', 'BULL', 'SPRAY', 'FIRE', 'SHOOTING', 'WASPS'], j: 1, hot: ['POWER LINE', 'FIRE'] },
    shut: { w: 'SHUT UP', g: 'LAND', f: [], c: ['HAY', 'SILAGE', 'BALEAGE', 'CROP'] },
    open: { w: 'OPEN', g: 'LAND', f: [] },
    grass: { w: 'GRASS', g: 'LAND', f: ['v:KG DM/HA', 'v2:CM'] },
    feed: { w: 'FEED OUT', g: 'LAND', f: ['mob', 'v:AMOUNT'], c: ['HAY', 'SILAGE', 'BALEAGE', 'NEW BREAK', 'GRAIN', 'MEAL', 'PALM KERNEL', 'SYRUP'] },
    spray: { w: 'SPRAY', g: 'LAND', f: ['prod', 'v:RATE/HA', 'v2:WIND KM/H', 'graze'], c: ['WEEDS', 'PEST', 'CROP', 'SPOT'] },
    fert: { w: 'FERT', g: 'LAND', f: ['v:KG/HA', 'graze'], c: ['SUPER', 'UREA', 'LIME', 'DAP', 'EFFLUENT', 'COMPOST'] },
    sow: { w: 'SOW', g: 'LAND', f: ['v:KG/HA', 'graze'], c: ['GRASS', 'KALE', 'SWEDES', 'TURNIPS', 'OATS', 'PLANTAIN', 'CHICORY', 'LUCERNE', 'MAIZE', 'BARLEY', 'WHEAT', 'POTATOES', 'FODDER BEET', 'RAPE', 'CLOVER'] },
    harvest: { w: 'HARVEST', g: 'LAND', f: ['v:AMOUNT'], c: ['HAY', 'SILAGE', 'BALEAGE', 'GRAIN', 'FRUIT', 'VEGETABLES', 'LOGS', 'FIREWOOD', 'HONEY'] },
    weed: { w: 'WEEDS', g: 'LAND', f: [], c: ['THISTLE', 'RAGWORT', 'GORSE', 'BLACKBERRY', 'DOCK', 'WILDING PINE', 'OLD MAN’S BEARD'], j: 2 },
    pest: { w: 'PESTS', g: 'LAND', f: ['n'], c: ['POSSUM', 'RABBIT', 'STOAT', 'RAT', 'WILD PIG', 'GRUB', 'SLUGS', 'GEESE'] },
    plant: { w: 'PLANT', g: 'LAND', f: ['n'], c: ['POPLAR', 'WILLOW', 'PINE', 'NATIVE', 'SHELTER', 'FRUIT'] },
    prune: { w: 'PRUNE THIN', g: 'LAND', f: ['n'], c: ['PRUNED', 'THINNED', 'FELLED'] },
    soil: { w: 'SOIL', g: 'LAND', f: ['v:PH', 'v2:OLSEN P'] },
    sample: { w: 'WATER SAMPLE', g: 'LAND', f: ['thing', 'no3:NITRATE', 'sin:SIN', 'drp:DRP', 'turb:TURBIDITY', 'ecoli:E. COLI', 'rain:RAIN MM'] },
    seen: { w: 'SEEN', g: 'LAND', f: ['thing'], c: ['BUD', 'FLOWER', 'FRUIT', 'SEED', 'NEST', 'SICK', 'DEAD'] },
    irrig: { w: 'IRRIGATE', g: 'LAND', f: ['v:MM'] },
    job: { w: 'JOB', g: 'DAY', f: ['thing'], j: 1 },
    check: { w: 'CHECK', g: 'DAY', f: ['mob'], j: 1 },
    rain: { w: 'RAIN', g: 'DAY', f: ['v:MM'] },
    frost: { w: 'WEATHER', g: 'DAY', f: ['v:°C'], c: ['FROST', 'SNOW', 'WIND', 'HAIL', 'FLOOD', 'DRY'] },
    visit: { w: 'VISITOR', g: 'DAY', f: [], c: ['VET', 'SHEARERS', 'TRUCK', 'AGENT', 'CONTRACTOR', 'INSPECTOR', 'WALKER'] },
    harm: { w: 'INCIDENT', g: 'DAY', f: [], c: ['NEAR MISS', 'INJURY', 'SERIOUS'], hot: ['SERIOUS'], j: 1 },
    note: { w: 'NOTE', g: 'DAY', f: [] }
  };
  /* whether something can happen to this kind of animal; one typed in is taken as warm-blooded */
  const fits = (k, kd) => !EV[k].k || EV[k].k.includes(kd) || !KINDS[kd] && EV[k].k.length >= WARM.length;
  const GROUPS = ['STOCK', 'FIX', 'LAND', 'DAY'];
  /* what is read, where the word kept in the records is short for a farmer: the record never changes, only what is shown. TITLE is a kind of record,
     CAUSE a reason that means something else under another kind, GW a group of them */
  const PLAIN = { STOCK: 'ANIMALS', HEAD: 'ANIMALS', 'NEW MOB': 'ADD ANIMALS', 'ADD STOCK': 'ADD ANIMALS', 'MOVE HERE': 'MOVE ANIMALS HERE', GONE: 'NO LONGER HERE', 'DAYS IN': 'DAYS HERE', 'DAYS REST': 'DAYS RESTED', 'SHIFT EVERY': 'MOVE EVERY', ROTATION: 'PLANNED MOVES', THINGS: 'IN THIS PADDOCK', GROUND: 'GROUND COVER', 'CHANGE MAP': 'EDIT PADDOCK', PLOT: 'LAND PARCEL', PLOTS: 'LAND PARCELS', USE: 'USED FOR', GRAZED: 'GRAZING', COLOURS: 'MAP COLOURS', 'WATER SITE': 'WATER TEST PLACE', 'NEW SITE': 'ADD TEST PLACE', 'NOTHING DUE': 'NOTHING TO DO', 'TO GO': 'DISTANCE', HEIGHT: 'ALTITUDE', KEPT: 'SAVED', 'KEPT FOR NO SIGNAL': 'READY WITH NO SIGNAL', 'STOCK IN HERE': 'ANIMALS STILL HERE', 'HELD · SAVE AGAIN': 'NOT FOR MEAT · SAVE AGAIN', 'WHICH MOB': 'WHICH ANIMALS', 'TAP THE PADDOCK': 'TAP A PADDOCK', START: 'GROUP ADDED', HOLD: 'NOT FOR MEAT', 'NO WORKS UNTIL': 'NOT FOR MEAT UNTIL', 'SOME TREATED UNTIL': 'SOME NOT FOR MEAT UNTIL', 'MEAT HOLD': 'NOT FOR MEAT', 'MILK HOLD': 'KEEP MILK OUT', 'KEEP STOCK OFF': 'KEEP ANIMALS OFF', 'NO STOCK UNTIL': 'KEEP ANIMALS OFF UNTIL', 'SU/HA': 'STOCK UNITS / HA', 'KG DM/HA': 'GRASS KG DM/HA', SIN: 'NITROGEN (SIN)', DRP: 'PHOSPHORUS (DRP)', 'OLSEN P': 'PHOSPHORUS (OLSEN P)', 'SOLIDS KG': 'MILK SOLIDS KG', CAST: 'CAST (ON BACK)', SCOUR: 'SCOURS', ECZEMA: 'FACIAL ECZEMA', WORKS: 'MEAT WORKS', FEC: 'WORM EGG COUNT', SPORES: 'SPORE COUNT', AI: 'INSEMINATED', SLIP: 'LANDSLIP', 'NEW BREAK': 'NEW FEED STRIP', SUPER: 'SUPERPHOSPHATE', 'SUPER ON': 'HONEY BOX ON', AFB: 'FOULBROOD (AFB)' },
    TITLE = { loose: 'ESCAPED', stray: 'STRAY (NOT OURS)', treat: 'TREATMENT', mate: 'MATING', scan: 'PREGNANCY SCAN', mark: 'TAILING', shear: 'SHEARING', wean: 'WEANING', test: 'HEALTH TEST', milk: 'MILKING', on: 'CAME TO FARM', off: 'LEFT FARM', split: 'SPLIT GROUP', join: 'JOIN GROUPS', water: 'WATER PROBLEM', fence: 'FENCE PROBLEM', gate: 'GATE PROBLEM', track: 'TRACK PROBLEM', drain: 'DRAIN PROBLEM', shed: 'YARDS OR SHED', shut: 'CLOSE PADDOCK', open: 'REOPEN PADDOCK', grass: 'GRASS MEASURED', fert: 'FERTILISER', sow: 'SOWING', plant: 'PLANTING', prune: 'PRUNE OR THIN', soil: 'SOIL TEST', seen: 'SEEN ON A TREE', check: 'CHECK ANIMALS' },
    CAUSE = { 'sick:DOWN': 'CANNOT GET UP', 'on:ARRIVED': 'NEW TO FARM', 'on:GRAZING': 'HERE TO GRAZE', 'off:GRAZING': 'AWAY TO GRAZE' }, GW = { STOCK: 'ANIMALS', FIX: 'REPAIRS', LAND: 'LAND', DAY: 'OTHER' };
  const title = k => TITLE[k] || (EV[k] || {}).w || k, cause = (k, c) => CAUSE[k + ':' + c] || c;
  /* a record or a job in one line: what is wrong is said once, and a paddock closed is not one still to be */
  const line = (k, c, todo) => k === 'start' ? ['START'] : !todo && k === 'shut' ? ['PADDOCK CLOSED'].concat(c || []) : !todo && k === 'open' ? ['PADDOCK REOPENED'] : k === 'water' && c === 'NO WATER' ? [c] : c && /^(water|fence|gate|track|drain)$/.test(k) ? [EV[k].w, cause(k, c)] : [title(k)].concat(c ? cause(k, c) : []);
  /* the year on lower North Island hill and river land: [kind ('' any), event, cause, months]. A nudge, never a rule */
  const YEAR = [
    ['sheep', 'mate', 'MALES IN', [3, 4]], ['sheep', 'scan', '', [6, 7]], ['sheep', 'treat', 'VACCINE', [7, 8]], ['sheep', 'check', 'LAMBING', [8, 9, 10]], ['sheep', 'mark', 'TAILED', [9, 10]], ['sheep', 'wean', '', [11, 12, 1]], ['sheep', 'shear', 'SHORN', [12, 1]], ['sheep', 'shear', 'CRUTCHED', [2, 3, 7]], ['sheep', 'test', 'FEC', [12, 1, 2, 3, 4, 5]], ['sheep', 'treat', 'DIP', [11, 12, 1, 2, 3, 4]], ['sheep', 'test', 'SPORES', [1, 2, 3, 4, 5]],
    ['beef', 'check', 'CALVING', [8, 9, 10]], ['beef', 'mate', 'MALES IN', [11, 12, 1]], ['beef', 'scan', '', [2, 3]], ['beef', 'wean', '', [3, 4]], ['beef', 'test', 'SPORES', [1, 2, 3, 4, 5]],
    ['dairy', 'check', 'CALVING', [7, 8, 9]], ['dairy', 'mate', 'AI', [10, 11, 12]], ['dairy', 'test', 'HERD', [10, 12, 1, 3]], ['dairy', 'milk', 'DRIED OFF', [4, 5]],
    ['deer', 'mate', 'MALES IN', [3, 4]], ['deer', 'check', 'FAWNING', [11, 12]], ['deer', 'velvet', '', [10, 11, 12, 1]], ['deer', 'wean', '', [3]],
    ['bees', 'hive', 'CHECKED', [8, 9, 10, 11]], ['bees', 'treat', 'VARROA', [2, 3, 8, 9]], ['dogs', 'treat', 'DOG DOSE', [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]],
    ['', 'soil', '', [2, 8]], ['', 'fert', '', [3, 4, 9, 10]], ['', 'sow', 'GRASS', [3, 4, 9]], ['', 'sow', 'KALE', [11, 12]], ['', 'harvest', 'SILAGE', [10, 11]], ['', 'harvest', 'HAY', [12, 1]], ['', 'plant', 'POPLAR', [6, 7, 8]], ['', 'weed', 'THISTLE', [10, 11, 12, 1]], ['', 'water', 'FROZEN', [6, 7, 8]]
  ];

  /* what only some kinds get: asked only of them */
  const ONLY = { 'DOG DOSE': ['dogs'], VARROA: ['bees'], DIP: ['sheep', 'goats', 'alpacas'], ZINC: ['sheep', 'beef', 'dairy', 'deer', 'goats', 'alpacas'], 'MILK FEVER': ['sheep', 'dairy', 'beef', 'goats'], STAGGERS: ['sheep', 'dairy', 'beef', 'deer', 'goats', 'alpacas'], CALVING: ['beef', 'dairy'], CAST: ['sheep', 'horses', 'goats', 'alpacas'], FLYSTRIKE: ['sheep', 'goats', 'alpacas'], BLOAT: ['beef', 'dairy', 'sheep', 'goats'], ECZEMA: ['sheep', 'dairy', 'beef', 'deer', 'goats', 'alpacas'], MASTITIS: ['sheep', 'dairy', 'beef', 'goats', 'pigs'], DRENCH: ['sheep', 'beef', 'dairy', 'deer', 'goats', 'alpacas', 'horses', 'pigs'] };
  const causes = (k, kinds) => (EV[k].c || []).filter(c => !ONLY[c] || !kinds.length || kinds.some(q => !KINDS[q] || ONLY[c].includes(q)));

  /* ───────── the state, worked out from the records ───────── */
  const live = o => Object.values(o || {}).filter(x => x && !x.x);
  const midnight = t => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
  const daysBetween = (a, b) => Math.max(0, Math.round((midnight(b) - midnight(a)) / DAY));
  function suOf(m) { if (m.su != null && m.su !== '') return +m.su; const k = KINDS[m.kind], c = k && k.cls.find(q => q[0] === m.cls); return c ? c[1] : k ? k.cls[0][1] : 1; } /* a class typed in counts as the kind's first until it is given its own */
  function fold(S, now) {
    const M = {}, P = {}, pad = c => P[c] || (P[c] = { mobs: [], out: 0, in: 0, hold: 0, crop: '', cover: null, visits: [] }), diff = {}, foot = id => Object.values(M).filter(r => r.ma === id && r.n > 0);
    for (const m of live(S.o)) if (m.k === 'mob') M[m.id] = { m, n: 0, pad: '', since: 0, count: 0, meat: 0, milk: 0, part: 0, ma: '', lost: 0, exp: 0, off: [], su: 0, i: 0 };
    const leave = (q, t) => { if (!q.pad) return; const p = pad(q.pad); p.out = Math.max(p.out, t); const v = p.visits.find(y => y.m === q.m.id && !y.b); if (v) v.b = t; };
    const enter = (q, c, t) => { if (!c || q.pad === c) return; leave(q, t); q.pad = c; q.since = t; const p = pad(c); p.in = t; p.visits.push({ m: q.m.id, a: t, b: 0 }); step(q, c, t); };
    /* its round: the paddocks it is to go to in turn. Each one it reaches is behind it, wherever in the round it went in; one that goes round again starts over */
    const step = (q, c, t) => { const R = q.m.next, n = R && R.length; if (!n || t < (+q.m.nextT || 0)) return; let i = R.indexOf(c, q.i); if (i < 0 && q.m.loop) i = R.indexOf(c); if (i >= 0) q.i = q.m.loop ? (i + 1) % n : i + 1; };
    for (const e of live(S.e).sort((a, b) => a.t - b.t || (a.id < b.id ? -1 : 1))) {
      if (e.job && !e.done && (EV[e.k] || {}).j == null) continue; /* planned, not yet done */
      const q = e.mob && M[e.mob], d = (EV[e.k] || {}).d, n = Math.max(0, +e.n || 0);
      if (q) {
        if (e.k === 'start') { q.n = n; q.count = e.t; enter(q, e.pad, e.t); }
        /* young at foot go where their mothers go, until they are weaned */
        else if (e.k === 'move') { const from = q.pad; enter(q, e.to, e.t); if (e.to) foot(q.m.id).filter(r => r.pad === from).forEach(r => enter(r, e.to, e.t)); }
        else if (e.k === 'wean') { foot(q.m.id).forEach(r => { r.ma = ''; }); q.ma = ''; enter(q, e.to, e.t); }
        else if (e.k === 'split') { const r = M[e.mob2]; if (e.mob2) q.n = Math.max(0, q.n - n); /* no group for them: they never left */ if (r) { r.n += n; r.count = q.count; r.meat = q.meat; r.milk = q.milk; r.part = q.part; enter(r, e.to || q.pad, e.t); } }
        else if (e.k === 'join') { const r = M[e.mob2]; if (r && r !== q) { if (!r.pad && q.pad) enter(r, q.pad, e.t); /* what it was split from was taken back: it is where they are */ foot(q.m.id).forEach(y => { if (y.pad === q.pad) enter(y, r.pad, e.t); y.ma = r.m.id; }); r.n += q.n; r.part = Math.max(r.part, q.part); r.meat = Math.max(r.meat, q.meat); r.milk = Math.max(r.milk, q.milk); q.n = 0; leave(q, e.t); q.pad = ''; } }
        else if (d === 'set') { if (e.n != null && e.n !== '' && !(e.pt && !e.foot) /* some of them, not all there are */) { if (e.k === 'count') diff[e.id] = n - q.n; q.off.push([e.t, n - q.n]); q.n = n; q.count = e.t; if (e.foot && !q.pad && e.pad) enter(q, e.pad, e.t); } }
        else if (d) { if (e.k === 'born' && !q.pad && e.pad) enter(q, e.pad, e.t); q.n = Math.max(0, q.n + d * n); }
        if (e.foot && e.ma) q.ma = e.ma;
        if (e.k === 'lost' && !e.done) q.lost += n || 1;
        if (+e.meat) { const u = e.t + e.meat * DAY; if (!+e.n || +e.n >= q.n) q.meat = Math.max(q.meat, u); else q.part = Math.max(q.part || 0, u); }
        if (+e.milk) q.milk = Math.max(q.milk, e.t + e.milk * DAY);
        if (q.n === 0 && q.pad && e.k !== 'start') { leave(q, e.t); q.pad = ''; }
      }
      if (e.pad) { const p = pad(e.pad); if (+e.graze) p.hold = Math.max(p.hold, e.t + e.graze * DAY); if (e.k === 'shut') p.shut = e.t; if (e.k === 'sow' && e.c) { p.crop = e.c === 'GRASS' ? '' : e.c; p.sown = e.t; } if (e.k === 'harvest' && p.crop) p.crop = ''; if (e.k === 'grass' && +e.v) p.cover = { v: +e.v, t: e.t }; }
    }
    for (const q of Object.values(M)) { q.su = q.n * suOf(q.m); q.days = q.pad ? daysBetween(q.since, now) + 1 : 0; { const R = q.m.next || []; q.next = R.slice(q.i).concat(q.m.loop ? R.slice(0, q.i) : []); } if (q.pad && q.n > 0) pad(q.pad).mobs.push(q); }
    for (const p of Object.values(P)) { p.rest = p.mobs.length ? 0 : p.out ? daysBetween(p.out, now) : null; p.su = p.mobs.reduce((a, q) => a + q.su, 0); }
    return { M, P, now, diff };
  }
  /* where a mob goes next and when: each paddock of its round still ahead, a shift apart when it has one; what is late is today */
  function route(q, now, ok) { const s = +q.m.shift || 0; let t = q.since; return (q.next || []).filter(c => !ok || ok(c)).map(c => { t = s && q.pad ? Math.max(midnight(now), midnight(t) + s * DAY + DAY / 2) : 0; return { c, t }; }); }
  /* ───────── what comes first: how soon a job really is, from what stands around it ───────── */
  const NEAR = { water: 1, fence: 1, gate: 1 };
  function urgency(e, F, wx) { if (e.u != null && e.u !== '') return { u: +e.u, why: '' }; const E = EV[e.k] || {}; let u = E.j == null ? 2 : E.j, why = '';
    if (E.hot && E.hot.includes(e.c)) u = Math.min(u, 0);
    const p = (e.pads || [e.pad]).map(c => F.P[c]).filter(Boolean), head = p.flatMap(x => x.mobs);
    if (NEAR[e.k]) { if (head.length) { why = head.map(q => q.n + ' ' + (q.m.nm || q.m.cls)).join(' · '); if (e.k === 'water' || e.c === 'DOWN' || e.c === 'LEFT OPEN' || e.c === 'BROKEN') u = 0; else u = Math.min(u, 1); } else if (E.hot && E.hot.includes(e.c)) u = e.k === 'water' ? 2 : 1; }
    if (e.k === 'drain' && e.c === 'BLOCKED' && wx && wx.rain >= 25) u = Math.min(u, 1);
    if (e.due) { const d = daysBetween(F.now, e.due); if (midnight(e.due) <= midnight(F.now)) u = Math.min(u, e.due < F.now - DAY ? 0 : 1); else if (u === 1 && d >= 1) u = 2; }
    return { u, why }; }
  /* the jobs of the day: those recorded and not done, and what the records themselves ask for */
  function jobs(S, F, wx, me) { const now = F.now, out = [], skip = {}; for (const e of live(S.e)) if (e.k === 'skip' && midnight(e.t) === midnight(now) && (!e.who || e.who === me)) skip[e.of] = 1; /* not today: only for who said so; done: for everyone */
    for (const e of live(S.e)) { if (!e.job || e.done) continue; const r = urgency(e, F, wx), E = EV[e.k] || {}, q = e.mob && F.M[e.mob]; out.push({ id: e.id, e, k: e.k, w: E.w || e.k, c: e.c || '', pad: q && q.pad && !/^(loose|lost|feed)$/.test(e.k) && q.pad /* with the animals, wherever they are by now */ || e.pad || '', at: e.at || null, u: r.u, why: r.why, t: e.t, due: e.due || 0 }); }
    const auto = (id, o) => { if (!skip[id]) out.push({ id, auto: 1, c: '', why: '', at: null, t: now, due: 0, ...o }); };
    for (const q of Object.values(F.M)) { if (!(q.n > 0)) continue; const m = q.m;
      if (+m.shift > 0 && q.pad && q.days > +m.shift) auto('a.move.' + m.id, { k: 'move', w: 'MOVE', mob: m.id, pad: q.pad, u: q.days > +m.shift * 2 ? 1 : 1, why: q.n + ' ' + (m.nm || m.cls), days: q.days, to: q.next[0] || '' });
      if (+m.every > 0 && now - q.count > +m.every * DAY) auto('a.count.' + m.id, { k: 'count', w: 'COUNT', mob: m.id, pad: q.pad, u: 2, why: q.n + ' ' + (m.nm || m.cls), days: daysBetween(q.count, now) });
      if (q.pad && F.P[q.pad] && F.P[q.pad].hold > now) auto('a.hold.' + m.id, { k: 'move', w: 'MOVE', c: 'SPRAYED', mob: m.id, pad: q.pad, u: 0, why: q.n + ' ' + (m.nm || m.cls) }); }
    if (wx) { const mobs = Object.values(F.M).filter(q => q.n > 0 && q.pad), bare = mobs.filter(q => /LAMBS|FAWNS|KIDS|CALVES/.test(q.m.cls));
      if ((wx.gust >= 75 || wx.rain >= 40) && bare.length) auto('a.wx.' + midnight(now), { k: 'check', w: 'SHELTER', mob: bare[0].m.id, pad: bare[0].pad, u: 1, why: Math.round(wx.rain) + ' MM · ' + Math.round(wx.gust) + ' KM/H' });
      if (wx.hot >= 27) mobs.filter(q => q.su > 0).slice(0, 6).forEach(q => auto('a.hot.' + q.m.id + midnight(now), { k: 'water', w: 'WATER', c: 'CHECK', mob: q.m.id, pad: q.pad, u: 1, why: Math.round(wx.hot) + '° · ' + q.n + ' ' + (q.m.nm || q.m.cls) })); }
    /* two reasons to shift the same mob are one job, the more urgent */
    const seen = {}; return out.sort((a, b) => a.u - b.u || a.t - b.t).filter(j => { if (!j.auto || j.k !== 'move') return true; if (seen[j.mob]) return false; seen[j.mob] = 1; return true; }); }
  /* a day still to come: what is promised for it, and the mobs whose days run out on it */
  function ahead(S, now, n, wx, me) { const t = midnight(now) + n * DAY + DAY / 2, G = fold(S, t); return jobs(S, G, wx, me).filter(j => { if (!j.auto) return !!j.due && midnight(j.due) === midnight(t); const q = G.M[j.mob]; if (j.k === 'move' && !j.c) return q.days === +q.m.shift + 1; if (j.k === 'count') return t - DAY - q.count <= +q.m.every * DAY; return /^a\.(wx|hot)\./.test(j.id); }).map(j => ({ ...j, u: Math.max(1, j.u) })); }
  /* whose job it is: the last to take it, or be given it; '' when it is anyone's */
  const holder = (S, id) => { const t = S.e['t' + id], e = S.e[id]; return t && !t.x ? t.who || '' : e && e.who || ''; };
  /* a day in order: what is NOW first, nearest first; then TODAY's by the shortest round; what can wait only where it is on the way */
  function order(J, from, dist, near) { dist = dist || ((a, b) => Math.hypot(a[0] - b[0], a[1] - b[1])); near = near == null ? 260 : near; const at = J.filter(j => j.at), un = J.filter(j => !j.at), R = []; let p = from || null;
    for (const u of [0, 1]) { let L = at.filter(j => j.u === u), leg = []; while (L.length) { if (!p) p = L[0].at; let b = 0; for (let i = 1; i < L.length; i++) if (dist(p, L[i].at) < dist(p, L[b].at)) b = i; p = L[b].at; leg.push(L.splice(b, 1)[0]); }
      if (u === 1 && leg.length > 2) { const s = R.length ? R[R.length - 1].at : from || leg[0].at, len = A => A.reduce((a, j, i) => a + dist(i ? A[i - 1].at : s, j.at), 0); for (let better = 1, k = 0; better && k < 20; k++) { better = 0; for (let i = 0; i < leg.length - 1; i++) for (let j = i + 1; j < leg.length; j++) { const N = leg.slice(0, i).concat(leg.slice(i, j + 1).reverse(), leg.slice(j + 1)); if (len(N) + 1e-6 < len(leg)) { leg = N; better = 1; } } } }
      R.push(...leg); if (R.length) p = R[R.length - 1].at; }
    const later = []; for (const j of at.filter(q => q.u > 1)) { let bi = -1, bc = near; for (let i = 0; i < R.length; i++) { const a = i ? R[i - 1].at : from; if (R[i].u === 0 && i === 0 && !a) continue; if (!a) continue; if (R[i].u === 0) continue; const c = dist(a, j.at) + dist(j.at, R[i].at) - dist(a, R[i].at); if (c < bc) { bc = c; bi = i; } }
      if (bi < 0 && R.length && dist(R[R.length - 1].at, j.at) < near / 2) bi = R.length; if (bi >= 0) R.splice(bi, 0, { ...j, way: 1 }); else later.push(j); }
    return { run: R.concat(un.filter(j => j.u < 2)), later: later.concat(un.filter(j => j.u > 1)) }; }
  /* the paddock to go to next: rested longest, nothing held against it, nobody in it, big enough to matter; those joined to this one first */
  function nextPads(F, pads, from, now) { const me = pads.find(p => p.c === from); const up = f => f.crop || f.sown && now - f.sown < 42 * DAY; /* a crop, or grass just sown, is never offered; it can still be chosen */ return pads.filter(p => p.u === 'pasture' && p.c !== from && !(F.P[p.c] && (F.P[p.c].mobs.length || F.P[p.c].hold > now || up(F.P[p.c]))))
    .map(p => { const f = F.P[p.c], r = f && f.rest != null ? f.rest : 21 /* not known: after any known to be well rested */, d = me ? Math.hypot(p.m[0] - me.m[0], p.m[1] - me.m[1]) : 0; return { c: p.c, r, s: Math.min(90, r) - d / 25 }; }).sort((a, b) => b.s - a.s); }
  /* a class that has young of its own: those tailed or marked in it are its young, never the mothers counted again */
  const dam = (kd, cls) => cls !== kind(kd).young && !/LAMB|RAM|WETHER|KID|BUCK|CALF|CALVES|BULL|STEER|WEANER|FAWN|STAG/.test(cls || '');
  const season = (S, month) => { const kinds = new Set(live(S.o).filter(o => o.k === 'mob').map(o => o.kind)); return YEAR.filter(y => y[3].includes(month) && (!y[0] || kinds.has(y[0]))); };

  /* ───────── shapes ───────── */
  const area = P => { let a = 0; for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length]; a += p[0] * q[1] - q[0] * p[1]; } return a / 2; };
  const inside = (P, x, y) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
  const segD = (a, b, x, y) => { const dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy, t = l ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / l)) : 0; return [Math.hypot(a[0] + t * dx - x, a[1] + t * dy - y), t, a[0] + t * dx, a[1] + t * dy]; };
  const keepIn = (P, x, y) => { if (inside(P, x, y)) return [x, y]; let b = [1e9]; for (let i = 0; i < P.length; i++) { const q = segD(P[i], P[(i + 1) % P.length], x, y); if (q[0] < b[0]) b = q; } return [b[2], b[3]]; };
  const edgeD = (P, x, y) => { let b = 1e9; for (let i = 0; i < P.length; i++) b = Math.min(b, segD(P[i], P[(i + 1) % P.length], x, y)[0]); return b; };
  /* the middle a name sits on: well inside, however odd the shape */
  function middle(P) { const xs = P.map(p => p[0]), ys = P.map(p => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys); let st = Math.max(x1 - x0, y1 - y0) / 14, b = [P[0][0], P[0][1], -1]; const tryAt = (x, y) => { if (!inside(P, x, y)) return; const d = edgeD(P, x, y); if (d > b[2]) b = [x, y, d]; };
    for (let x = x0 + st / 2; x < x1; x += st) for (let y = y0 + st / 2; y < y1; y += st) tryAt(x, y); for (let k = 0; k < 4; k++) { st /= 2.4; const [cx, cy] = b; for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) tryAt(cx + i * st, cy + j * st); } return b; }
  /* a new fence across a paddock: two, from where the line first meets its edge to where it leaves; null when it does not cross */
  function split(P, L) { if (!L || L.length < 2) return null; const ext = (a, b, m) => { const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [b[0] + (b[0] - a[0]) / d * m, b[1] + (b[1] - a[1]) / d * m]; }; L = L.slice(); if (inside(P, ...L[0])) L.unshift(ext(L[1], L[0], 4000)); if (inside(P, ...L[L.length - 1])) L.push(ext(L[L.length - 2], L[L.length - 1], 4000));
    const X = []; for (let s = 0; s < L.length - 1; s++) for (let i = 0; i < P.length; i++) { const a = L[s], b = L[s + 1], c = P[i], d = P[(i + 1) % P.length], den = (b[0] - a[0]) * (d[1] - c[1]) - (b[1] - a[1]) * (d[0] - c[0]); if (Math.abs(den) < 1e-9) continue; const t = ((c[0] - a[0]) * (d[1] - c[1]) - (c[1] - a[1]) * (d[0] - c[0])) / den, u = ((c[0] - a[0]) * (b[1] - a[1]) - (c[1] - a[1]) * (b[0] - a[0])) / den; if (t >= 0 && t < 1 && u >= 0 && u < 1) X.push({ s: s + t, i, u, p: [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])] }); }
    X.sort((a, b) => a.s - b.s); let A = null, B = null; for (let k = 0; k < X.length - 1; k++) { const m = (X[k].s + X[k + 1].s) / 2, i = Math.floor(m), f = m - i, q = [L[i][0] + f * (L[i + 1][0] - L[i][0]), L[i][1] + f * (L[i + 1][1] - L[i][1])]; if (inside(P, q[0], q[1])) { A = X[k]; B = X[k + 1]; break; } } if (!A) return null;
    const mid = L.map((p, i) => [i, p]).filter(q => q[0] > A.s && q[0] < B.s).map(q => q[1]), walk = (a, b) => { const o = [a.p]; let i = a.i; if (a.i === b.i && b.u > a.u) return o.concat([b.p]); do { i = (i + 1) % P.length; o.push(P[i]); } while (i !== b.i); return o.concat([b.p]); };
    const one = walk(A, B).concat(mid.slice().reverse()), two = walk(B, A).concat(mid); if (Math.abs(area(one)) < 50 || Math.abs(area(two)) < 50) return null; return Math.abs(area(one)) >= Math.abs(area(two)) ? [one, two] : [two, one]; }
  /* the fence between two taken away: one paddock; null when they do not share one */
  function join(A, B, tol) { tol = tol || 3; if (area(A) < 0) A = A.slice().reverse(); if (area(B) < 0) B = B.slice().reverse(); B = B.map(p => { const q = A.find(a => Math.hypot(a[0] - p[0], a[1] - p[1]) < tol); return q || p; });
    const put = (P, Q) => { const o = []; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; o.push(a); Q.filter(q => q !== a && q !== b && !P.includes(q)).map(q => [segD(a, b, q[0], q[1]), q]).filter(z => z[0][0] < tol && z[0][1] > 0.001 && z[0][1] < 0.999).sort((x, y) => x[0][1] - y[0][1]).forEach(z => o.push(z[1])); } return o; };
    const A2 = put(A, B), B2 = put(B, A), id = new Map(), key = p => { if (!id.has(p)) { let f = null; for (const [q, n] of id) if (Math.hypot(q[0] - p[0], q[1] - p[1]) < 0.01) { f = n; break; } id.set(p, f == null ? id.size : f); } return id.get(p); };
    const E = new Map(), pts = {}; let cut = 0; const add = P => P.forEach((p, i) => { const q = P[(i + 1) % P.length], a = key(p), b = key(q); pts[a] = p; pts[b] = q; if (a === b) return; if (E.has(b + '>' + a)) { E.delete(b + '>' + a); cut++; } else E.set(a + '>' + b, [a, b]); }); add(A2); add(B2); if (!cut) return null;
    const nx = new Map(); for (const [a, b] of E.values()) nx.set(a, (nx.get(a) || []).concat(b)); let best = null; while (nx.size) { const s = nx.keys().next().value, ring = []; let c = s; do { ring.push(pts[c]); const l = nx.get(c); if (!l) break; const n = l.shift(); if (!l.length) nx.delete(c); c = n; } while (c !== s && ring.length < 5000); if (!best || Math.abs(area(ring)) > Math.abs(area(best))) best = ring; }
    return best && best.length > 2 && Math.abs(area(best)) > Math.max(Math.abs(area(A)), Math.abs(area(B))) ? best : null; }

  /* two phones' farms made one: each thing and each record by its id, the later edit winning, the photographs of both */
  /* ───────── water: the five measures, their bands (the workbook's own limits) and the regional target ───────── */
  const WATER = [['ecoli', 'E. COLI', '/100 ML', [130, 260, 540], 260, 1], ['turb', 'TURBIDITY', 'NTU', [1.61, 1.99, 2.47], null, 1], ['no3', 'NITRATE', 'G/M³', [1, 2.4, 6.9], null, 0], ['sin', 'SIN', 'G/M³', [0.11, 0.22, 0.44], 0.11, 0], ['drp', 'DRP', 'G/M³', [0.006, 0.01, 0.02], 0.01, 0]];
  const band = (k, v) => { const w = WATER.find(q => q[0] === k); if (!w || v == null || v === '') return ''; const i = w[3].findIndex(t => +v <= t); return 'ABCD'[i < 0 ? 3 : i]; };

  /* ───────── a shape painted with a finger: strokes laid on squares, then walked round into outlines ─────────
     strokes: [{ w: metres wide, rub, P: [[x, y]…] }], over a shape already there if any. Back: the outlines, biggest first */
  function painted(strokes, base, only) { const A = strokes.flatMap(s => s.P.map(p => [p[0] - s.w, p[1] - s.w, p[0] + s.w, p[1] + s.w])).concat((base || []).map(p => [p[0] - 2, p[1] - 2, p[0] + 2, p[1] + 2])); if (!A.length) return [];
    const x0 = Math.min(...A.map(a => a[0])), y0 = Math.min(...A.map(a => a[1])), x1 = Math.max(...A.map(a => a[2])), y1 = Math.max(...A.map(a => a[3])), c = Math.max(0.2, Math.max(x1 - x0, y1 - y0) / 700, Math.min(...strokes.map(s => s.w), 1e9) / 14), w = Math.ceil((x1 - x0) / c) + 3, h = Math.ceil((y1 - y0) / c) + 3, M = new Uint8Array(w * h), X = i => x0 + (i - 1) * c;
    if (base && base.length > 2) for (let j = 0; j < h; j++) { const y = y0 + (j - 1) * c, cut = []; for (let i = 0, k = base.length - 1; i < base.length; k = i++) { const a = base[i], b = base[k]; if ((a[1] > y) !== (b[1] > y)) cut.push((b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]); } cut.sort((a, b) => a - b); for (let i = 0; i + 1 < cut.length; i += 2) for (let q = Math.max(0, Math.ceil((cut[i] - x0) / c) + 1); q < w && X(q) < cut[i + 1]; q++) M[j * w + q] = 1; }
    for (const s of strokes) { const r = s.w / 2; for (let k = 0; k < s.P.length; k++) { const a = s.P[Math.max(0, k - 1)], b = s.P[k]; for (let j = Math.max(1, Math.floor((Math.min(a[1], b[1]) - r - y0) / c)); j < h - 1 && y0 + (j - 1) * c <= Math.max(a[1], b[1]) + r; j++) for (let i = Math.max(1, Math.floor((Math.min(a[0], b[0]) - r - x0) / c)); i < w - 1 && X(i) <= Math.max(a[0], b[0]) + r; i++) if (segD(a, b, X(i), y0 + (j - 1) * c)[0] <= r) M[j * w + i] = s.rub ? 0 : 1; } }
    /* put in one paddock: nothing of it is past that paddock's fence */
    if (only) for (let j = 0; j < h; j++) { const y = y0 + (j - 1) * c, cut = []; for (let i = 0, k = only.length - 1; i < only.length; k = i++) { const a = only[i], b = only[k]; if ((a[1] > y) !== (b[1] > y)) cut.push((b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]); } cut.sort((a, b) => a - b); for (let q = 0, n = 0; q < w; q++) { while (n < cut.length && cut[n] <= X(q)) n++; if (!(n & 1)) M[j * w + q] = 0; } }
    /* the edge of each piece, walked with the paint on the right; what is inside a piece is part of it */
    const on = (i, j) => i >= 0 && j >= 0 && i < w && j < h && M[j * w + i], E = new Map(), put = (a, b) => { const k = a[0] + ',' + a[1]; (E.get(k) || E.set(k, []).get(k)).push(b); };
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (M[j * w + i]) { if (!on(i, j - 1)) put([i, j], [i + 1, j]); if (!on(i + 1, j)) put([i + 1, j], [i + 1, j + 1]); if (!on(i, j + 1)) put([i + 1, j + 1], [i, j + 1]); if (!on(i - 1, j)) put([i, j + 1], [i, j]); }
    const out = []; for (const k of [...E.keys()]) while (E.get(k) && E.get(k).length) { const P = []; let a = k.split(',').map(Number), d = null; for (let n = 0; n < 4e5; n++) { const L = E.get(a[0] + ',' + a[1]); if (!L || !L.length) break; let bi = 0; if (d && L.length > 1) L.forEach((b, i) => { const t = d[0] * (b[1] - a[1]) - d[1] * (b[0] - a[0]); if (t > 0) bi = i; }); const b = L.splice(bi, 1)[0]; P.push(a); d = [b[0] - a[0], b[1] - a[1]]; a = b; } if (area(P) > 0) out.push(P.map(p => [x0 + (p[0] - 1.5) * c, y0 + (p[1] - 1.5) * c])); }
    const big = out.map(P => { let Q = P; for (let t = 0; t < 2; t++) Q = Q.map((p, i) => { const a = Q[(i + Q.length - 1) % Q.length], b = Q[(i + 1) % Q.length]; return [(a[0] + 2 * p[0] + b[0]) / 4, (a[1] + 2 * p[1] + b[1]) / 4]; }); return simple(Q, c * 0.7); }).filter(P => P.length > 2).sort((a, b) => Math.abs(area(b)) - Math.abs(area(a))); return big.filter((P, i) => i < 12 && Math.abs(area(P)) > Math.abs(area(big[0])) * 0.01); }
  /* fewer corners, none moved more than t */
  function simple(P, t, open) { if (P.length < 5) return P; const n = P.length, keep = new Uint8Array(n); let far = 0, fd = 0; P.forEach((p, i) => { const d = Math.hypot(p[0] - P[0][0], p[1] - P[0][1]); if (d > fd) { fd = d; far = i; } }); if (open) far = n - 1; keep[0] = keep[far] = 1; const S = open ? [[0, far]] : [[0, far], [far, n]]; while (S.length) { const [a, b] = S.pop(); let bi = -1, bd = t; for (let i = a + 1; i < b; i++) { const d = segD(P[a], P[b % n], P[i][0], P[i][1])[0]; if (d > bd) { bd = d; bi = i; } } if (bi > 0) { keep[bi] = 1; S.push([a, bi], [bi, b]); } } return P.filter((p, i) => keep[i]); }
  /* the common trees of a New Zealand farm, to choose from as a name is typed */
  const TREES = ['Pinus radiata', 'Cupressus macrocarpa', 'Pseudotsuga menziesii', 'Sequoia sempervirens', 'Cryptomeria japonica', 'Larix decidua', 'Populus (poplar)', 'Populus nigra ‘Italica’', 'Salix (willow)', 'Salix × fragilis', 'Alnus glutinosa', 'Alnus cordata', 'Betula pendula', 'Quercus robur', 'Quercus rubra', 'Eucalyptus', 'Acacia melanoxylon', 'Robinia pseudoacacia', 'Fraxinus excelsior', 'Acer pseudoplatanus', 'Juglans regia', 'Castanea sativa', 'Crataegus monogyna', 'Podocarpus totara', 'Dacrycarpus dacrydioides', 'Dacrydium cupressinum', 'Prumnopitys taxifolia', 'Prumnopitys ferruginea', 'Fuscospora fusca', 'Fuscospora solandri', 'Lophozonia menziesii', 'Beilschmiedia tawa', 'Metrosideros robusta', 'Sophora', 'Plagianthus regius', 'Hoheria', 'Pittosporum tenuifolium', 'Pittosporum eugenioides', 'Kunzea', 'Leptospermum scoparium', 'Cordyline australis', 'Aristotelia serrata', 'Coprosma', 'Melicytus ramiflorus', 'Griselinia littoralis', 'Fuchsia excorticata', 'Dicksonia', 'Cyathea', 'Phormium tenax'];

  function merge(a, b) { const un = (x, y) => { const o = { ...(x || {}) }; for (const id in y || {}) { const n = y[id], h = o[id]; if (!n || typeof n !== 'object') continue; if (!h) { o[id] = n; continue; } const w = (+n.ed || 0) > (+h.ed || 0) ? n : h, l = w === n ? h : n; o[id] = w; if (Array.isArray(l.ph) && l.ph.length) { const seen = new Set((w.ph || []).map(p => p.id)), gone = new Set((w.phx || []).concat(l.phx || []).filter(i => !(w.phk || []).includes(i))), ph = (w.ph || []).concat(l.ph.filter(p => !seen.has(p.id))).filter(p => !gone.has(p.id)); if (ph.length !== (w.ph || []).length || gone.size) o[id] = { ...w, ph, ...(gone.size ? { phx: [...gone] } : {}) }; } } return o; };
    /* done is its own word on a record: a later change to its note never opens a finished job again */
    const E = un(a.e, b.e); for (const id in E) { const x = (a.e || {})[id], y = (b.e || {})[id]; if (!x || !y) continue; const d = (+y.doneT || 0) > (+x.doneT || 0) ? y : x; if (+d.doneT && (E[id].doneT !== d.doneT)) E[id] = { ...E[id], done: d.done || 0, dby: d.dby, doneT: d.doneT }; }
    const nm = (+(b.set || {}).ed || 0) > (+(a.set || {}).ed || 0) ? b.set : a.set; return { v: 1, set: nm || {}, o: un(a.o, b.o), e: E }; }

  /* ───────── what is kept on the map: every photograph, note, sighting and named spot, by where it stands ─────────
     a tree's or a spot's own are one mark on it; a record with a place of its own stands there; one with only a paddock (or a whole creek)
     stands at that paddock's middle and says so (loose). th(id): { id, at, nm, line } of a thing; mid(pad): the middle of a paddock */
  const keeps = e => !!e && !e.x && !(e.job && !e.done) && !/^(skip|take|start)$/.test(e.k) && ((e.ph || []).length > 0 || e.k === 'note' || e.k === 'seen' || !e.job && !!e.at);
  const treeXY = id => { const m = /^E(\d+)-(\d+)$/.exec(id || ''); return m ? [m[1] / 10, m[2] / 10] : null; };
  function whereIs(e, th, mid) { const raw = treeXY(e.thing), t = raw ? { id: e.thing, at: raw, tree: 1 } : e.thing ? th(e.thing) : null; if (t && t.at && !t.line) return { key: 't:' + t.id, at: t.at, thing: t.id, nm: t.nm || '', tree: t.tree }; if (e.at) return { key: 'e:' + e.id, at: e.at }; const m = e.pad && mid(e.pad); if (m) return { key: 'p:' + e.pad, at: m, loose: 1, pad: e.pad }; return t && t.at ? { key: 't:' + t.id, at: t.at, thing: t.id, loose: 1 } : null; }
  function kept(E, th, mid, named) { const by = new Map(), get = w => by.get(w.key) || by.set(w.key, { ...w, nm: w.nm || '', E: [], ph: [], t: 0 }).get(w.key); (named || []).forEach(t => { const m = get({ key: 't:' + t.id, at: t.at, thing: t.id }); m.nm = t.nm; m.t = +t.t || 0; });
    for (const e of Object.values(E || {})) { if (!keeps(e)) continue; const w = whereIs(e, th, mid); if (w) get(w).E.push(e); } for (const m of by.values()) { m.E.sort((a, b) => b.t - a.t || (a.id < b.id ? -1 : 1)); m.ph = m.E.flatMap(e => e.ph || []).map(p => p.id); if (m.E.length) m.t = Math.max(m.t, m.E[0].t); } return [...by.values()].sort((a, b) => b.t - a.t || (a.key < b.key ? -1 : 1)); }
  /* the place on a line nearest a finger: [how far off, x, y], so a bend is named on the water itself */
  function onLine(P, x, y) { let b = [1e9, x, y]; for (let i = 1; i < P.length; i++) { const q = segD(P[i - 1], P[i], x, y); if (q[0] < b[0]) b = [q[0], q[2], q[3]]; } return b; }
  /* where a line's name is written: at the same places however the map is moved, every so far along it, each with its slope */
  function along(P, step) { let d = 0; for (let i = 1; i < P.length; i++) d += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); const n = Math.max(1, Math.floor(d / step)), o = [], w = d / n; let at = 0, k = 1; const pt = q => { while (k < P.length - 1 && at + Math.hypot(P[k][0] - P[k - 1][0], P[k][1] - P[k - 1][1]) < q) { at += Math.hypot(P[k][0] - P[k - 1][0], P[k][1] - P[k - 1][1]); k++; } const a = P[k - 1], b = P[k], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, t = Math.min(1, Math.max(0, (q - at) / l)); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; };
    const h = Math.min(step * 0.12, d / 3); for (let i = 0; i < n; i++) { const c = w * (i + 0.5), a = pt(c - h), m = pt(c), b = pt(c + h); let r = Math.atan2(b[1] - a[1], b[0] - a[0]); if (Math.abs(r) > Math.PI / 2) r -= Math.sign(r) * Math.PI; o.push([m[0], m[1], r]); } return o; }

  /* ───────── where every mark on a map stands: one pass and one list of boxes for all kinds, so none is ever over another ─────────
     Stands on its own, for any map. Everything is in px at this zoom, measured from the ground's own corner and never from the screen's, so moving the
     map changes nothing. An item: { id, r: its claim (0 first), n: its order among those, x, y, g: what it gathers with ('' never), opt: may be left
     out (a name), f: its forms, biggest first }. A form: { w, h, o: places to try from x, y, b: its boxes [dx, dy, w, h] where one is not enough,
     ok(x, y): may it stand there, ring: room kept about its first box, pic: a picture: the first `floor` of them in any view stand whatever else
     is there, and one with must on its item always }. o: { W, H the map in view, cap the part of it all marks together may cover, gap, dist: { g: how near is together, by
     level }, floor, many(g, items): the forms of several as one }. Back: { L: [{ it, L: all it stands for, f, x, y, moved }], out: names left out, cover } */
  const TRY = [[0, 0], [0, -14], [14, 0], [-14, 0], [0, 14], [0, -24], [24, 0], [-24, 0], [0, 24]];
  function place(items, o) { if (!items.length) return { L: [], out: [], cover: 0, pics: 0 }; const gap = o.gap == null ? 3 : o.gap, W = o.W, H = o.H, area0 = W * H, cap = (o.cap || 0.04) * area0, dist = o.dist || {}, LV = Math.max(1, ...Object.values(dist).map(d => d.length)), C1 = 64, A = items.slice().sort((a, b) => a.r - b.r || (a.n || 0) - (b.n || 0) || (a.id < b.id ? -1 : 1)), fixed = o.fixed || [], floor = o.floor || 0;
    const parts = f => f.b || [[0, 0, f.w, f.h]], area = f => f.a || (f.a = parts(f).reduce((q, b) => q + b[2] * b[3], 0)); let G, U, N1;
    /* how much is covered about a spot: cells an eighth of the view across and a tenth up it, nine by eleven of them, so never less than a whole view */
    const CX = W / 8, CY = H / 10, ci = x => Math.floor(x / CX), cj = y => Math.floor(y / CY), I0 = A.reduce((m, q) => Math.min(m, ci(q.x)), 1e9) - 60, J0 = A.reduce((m, q) => Math.min(m, cj(q.y)), 1e9) - 60, NI = A.reduce((m, q) => Math.max(m, ci(q.x)), -1e9) - I0 + 61, NJ = A.reduce((m, q) => Math.max(m, cj(q.y)), -1e9) - J0 + 61, lv = new Uint8Array(NI * NJ);
    const ck = (x, y) => { const i = ci(x) - I0, j = cj(y) - J0; return i < 4 || j < 5 || i > NI - 5 || j > NJ - 6 ? -1 : i * NJ + j; }, most = (M, k) => { let m = 0; for (let u = k - 4 * NJ - 5; u <= k + 4 * NJ - 5; u += NJ) for (let v = 0; v < 11; v++) if (M[u + v] > m) m = M[u + v]; return m; }, add = (M, k, a) => { for (let u = k - 4 * NJ - 5; u <= k + 4 * NJ - 5; u += NJ) for (let v = 0; v < 11; v++) M[u + v] += a; }, used = (x, y) => { const k = ck(x, y); return k < 0 ? 0 : U[k]; };
    const cells = (b, fn) => { for (let i = Math.floor((b[0] - gap) / C1); i <= Math.floor((b[2] + gap) / C1); i++) for (let j = Math.floor((b[1] - gap) / C1); j <= Math.floor((b[3] + gap) / C1); j++) if (fn(i * 1e5 + j)) return true; return false; };
    const at = (f, x, y) => parts(f).map(q => [x + q[0] - q[2] / 2, y + q[1] - q[3] / 2, x + q[0] + q[2] / 2, y + q[1] + q[3] / 2]), hits = b => cells(b, k => { const Q = G.get(k); if (Q) for (const q of Q) if (b[0] < q[2] + gap && b[2] > q[0] - gap && b[1] < q[3] + gap && b[3] > q[1] - gap) return true; return false; }), claim = L => L.forEach(b => cells(b, k => { const Q = G.get(k); if (Q) Q.push(b); else G.set(k, [b]); })), wide = (b, n) => n ? [[b[0][0] - n, b[0][1] - n, b[0][2] + n, b[0][3] + n]].concat(b.slice(1)) : b;
    const share = r => r < 3 ? 0.45 : r < 5 ? 0.7 : 0.9, level = it => { const k = ck(it.x, it.y); return k < 0 ? 0 : lv[k]; };
    const gather = () => { const S = [], NG = {}; for (const it of A) { const N = it.g && (NG[it.g] || (NG[it.g] = new Map())); const ds = it.g && dist[it.g], d = ds ? ds[Math.min(level(it), ds.length - 1)] : 0; if (!(d > 0)) { S.push({ it, L: [it] }); continue; } const Q = 48, n = Math.ceil(d / Q), i = Math.floor(it.x / Q), j = Math.floor(it.y / Q); let to = null, bd = d; for (let u = -n; u <= n; u++) for (let v = -n; v <= n; v++) { const T = N.get((i + u) * 1e5 + j + v); if (T) for (const s of T) { const q = Math.hypot(s.it.x - it.x, s.it.y - it.y); if (q < bd) { bd = q; to = s; } } } if (to) { to.L.push(it); continue; } const s = { it, L: [it] }, k = i * 1e5 + j, T = N.get(k); S.push(s); if (T) T.push(s); else N.set(k, [s]); } S.forEach(mid); return S; };
    /* several as one stand in the middle of where they are */
    const mid = s => { if (s.L.length < 2 || !s.L[0].g) return; const E = s.L.filter(q => !q.loose), L = E.length ? E : s.L; s.it = { ...s.it, loose: !E.length, x: L.reduce((a, q) => a + q.x, 0) / L.length, y: L.reduce((a, q) => a + q.y, 0) / L.length }; };
    const pass = S => { G = new Map(); U = new Float64Array(NI * NJ); N1 = new Uint16Array(NI * NJ); claim(fixed); const L = [], bad = [], out = []; for (const s of S) { const it = s.it, F = s.L.length > 1 ? s.F && s.Fn === s.L.length ? s.F : (s.Fn = s.L.length, s.F = o.many(it.g, s.L)) : it.f; let ok = null; for (let i = 0; i < F.length && !ok; i++) { const f = F[i], last = i === F.length - 1; const k0 = f.pic ? ck(it.x, it.y) : -1, free = f.pic && (it.must || k0 >= 0 && most(N1, k0) < floor); if ((!last || it.opt) && it.r && !free && used(it.x, it.y) + area(f) > cap * share(it.sh || it.r) * (1 - 0.07 * level(it))) continue; const T = (f.o || TRY).concat(last && s.far ? s.far : []); for (const d of T) { const x = it.x + d[0], y = it.y + d[1]; if (f.ok && !f.ok(x, y)) continue; const b = at(f, x, y), c = wide(b, f.ring); if (c.some(hits)) continue; claim(c); const k = ck(x, y); if (k >= 0) { if (f.pic) add(N1, k, 1); add(U, k, area(f)); } ok = { it, L: s.L, f, x, y, b, moved: Math.hypot(d[0] - (f.o || TRY)[0][0], d[1] - (f.o || TRY)[0][1]) > 1 }; break; } } if (ok) L.push(ok); else if (it.opt) out.push(it); else bad.push(s); } return { L, bad, out }; };
    /* round and round, further out each time: only when a mark of its own kind is nowhere to be found to join */
    const far = () => { const L = []; for (let r = 34; r < 420; r += 12) for (let a = 0; a < 12; a++) L.push([Math.cos(a / 6 * Math.PI) * r, Math.sin(a / 6 * Math.PI) * r]); return L; };
    let R = null; for (let t = 0; t < 40; t++) { let S = gather(); for (let k = 0; k < 14; k++) { R = pass(S); if (!R.bad.length) break; const no = new Set(R.bad); for (const s of R.bad) { if (!no.has(s)) continue; let b = null, bd = 1e9; if (s.it.g) for (const q of S) if (q !== s && q.it.g === s.it.g) { const d = Math.hypot(q.it.x - s.it.x, q.it.y - s.it.y) + (no.has(q) ? 200 : 0); if (d < bd) { bd = d; b = q; } } if (b) { b.L = b.L.concat(s.L); mid(b); no.delete(s); no.delete(b); S = S.filter(q => q !== s); } else s.far = far(); } }
      /* too much in one view: the ground about there gathers a step wider, and only there */
      let up = null, more = 0; for (const q of R.L) { if (used(q.x, q.y) <= cap) continue; if (!up) up = new Uint8Array(NI * NJ); const k = ck(q.it.x, q.it.y); if (k >= 0) for (let u = k - 4 * NJ - 5; u <= k + 4 * NJ - 5; u += NJ) up.fill(1, u, u + 11); } R.t = t; if (!up) break; for (let k = 0; k < up.length; k++) if (up[k] && lv[k] < LV - 1) { lv[k]++; more = 1; } if (!more) break; }
    /* the most of any one view that is covered, and the most pictures in one */
    U = new Float64Array(NI * NJ); N1 = new Uint16Array(NI * NJ); R.cover = R.pics = 0; for (const q of R.L) { const k = ck(q.x, q.y); if (k < 0) continue; add(U, k, area(q.f)); if (q.f.pic) add(N1, k, 1); } for (const q of R.L) { const k = ck(q.x, q.y); if (k >= 0) { R.cover = Math.max(R.cover, U[k] / area0); R.pics = Math.max(R.pics, N1[k]); } }
    return R; }

  const api = { keeps, treeXY, whereIs, kept, onLine, along, place, DAY, KINDS, BREEDS, CROPS, CROPC, GROUND, groundC, grounds, groundSet, kind, coat, crop, fits, route, EV, GROUPS, PLAIN, TITLE, CAUSE, GW, title, cause, line, YEAR, causes, live, midnight, daysBetween, suOf, fold, urgency, jobs, ahead, holder, dam, order, nextPads, season, area, inside, keepIn, segD, edgeD, middle, split, join, merge, WATER, band, painted, simple, TREES };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.FARM = api;
})(typeof window !== 'undefined' ? window : globalThis);
