// ── 12. MISSIONS DATA ────────────────────────────────────────────────────────
// Data-driven mission definitions, one tree per playable faction, written as the panel shows it:
// { treeId, root, fronts: [{ id, la, en, chapters }], deeds: [{ k, g, list }] }. A front is a war on one
// of the main powers — the lands it holds or shields, then its capital (`destroy_faction`) — or, for Pontus, the
// sea it means to rule; a chapter is done whenever its land is held. Drafted and checked against each start in
// docs/mockups/campaign-ui-rework/missions-4b.js (nav-panels slice, step 4).
// Optional node fields: lore (historical flavour); src (where it comes from), pic and art (its picture, or one borrowed:
// missions-art.js of), as 218's have them. Another start date's trees take these ones' place: missions-data-218.js.

const MISSION_TREES = {
  // Rome — the nav-panels slice's refresh (docs/features/Implemented/campaign-ui-rework.md, "Slice — nav panels",
  // round 4): the guidance mission, four fronts told in chapters (a chapter is done whenever its
  // land is held; a front ends with its region's rival destroyed — no town left to them, their
  // capital yours), and deeds, each standing alone. `lore` is a chapter's history, behind its ?.
  rome: {
    treeId: 'rome_v3',
    title: 'Missions',
    root: {
      id: 'pax_romana',
      latinTitle: 'Pax Italiae',
      englishTitle: 'Settle Italy',
      lore: 'After Tarentum falls in 272 BC, Rome is the leading power in Italy, but the settlement is not finished. Greek allies, Campanian cities, Picene harbours and the Senone-held Ager Gallicus must be bound into one Italian order before the Republic can safely look overseas.',
      objective: { type: 'multi_task', mode: 'all', tasks: [
        { id: 'general', type: 'general_in_command', params: { count: 1 } },
        { id: 'recruit', type: 'recruit_units_total', params: { count: 1 } },
        { id: 'build',   type: 'capital_built',       params: { count: 1 } },
        { id: 'take',    type: 'control_region_city', params: { regionId: 'ariminum' } },
      ] },
      taskRewards: {
        general: [{ type: 'gold_flat', params: { amount: 50 } }],
        recruit: [{ type: 'gold_flat', params: { amount: 50 } }],
        build:   [{ type: 'gold_flat', params: { amount: 50 } }],
        take:    [{ type: 'gold_flat', params: { amount: 50 } }],
      },
      rewards: [
        { type: 'battle_stat_buff', params: { key: 'morale_owned', value: 0.06 } },
        { type: 'gold_flat', params: { amount: 150 } },
      ],
    },
    fronts: [
      { id: 'punicum', la: 'Bellum Punicum', en: 'the West', chapters: [
        {
          id: 'rm_sicilia', latinTitle: 'Sicilia', englishTitle: 'The First Province',
          lore: '264–241 BC. Rome answered the Mamertines of Messana and found itself at war with Carthage for Sicily. Twenty-three years and a navy built from nothing later, the island was Rome\'s first province beyond Italy.',
          objective: { type: 'hold_provinces', params: { provinceIds: ['sicilia'] } },
          rewards: [{ type: 'income_pct_buff', params: { value: 0.05 } }],
        },
        {
          id: 'rm_sardinia', latinTitle: 'Sardinia et Corsica', englishTitle: 'The Two Islands',
          lore: '238 BC. While Carthage bled in the Mercenary War, Rome took Sardinia and Corsica without a battle — and Carthage, too weak to answer, paid for the insult as well. The second of its losses at sea, and the one it never forgave.',
          objective: { type: 'hold_provinces', params: { provinceIds: ['sardinia'] } },
          rewards: [{ type: 'gold_flat', params: { amount: 150 } }],
        },
        {
          id: 'rm_hispania', latinTitle: 'Hispania', englishTitle: 'The Silver of Spain',
          lore: '218–206 BC. The Barcids built a new empire in Spain on its silver mines, and Hannibal marched out of it. The Scipios carried the war there; at Ilipa the younger Scipio drove Carthage from Spain for good, and Gades, Phoenician Gadir, opened its gates to Rome. The Spanish tribes fought on for two centuries: Numantia held out until 133 BC, and fell to hunger.',
          objective: { type: 'hold_provinces', params: { provinceIds: ['hispania'] } },
          rewards: [
            { type: 'gold_flat', params: { amount: 400 } },
            { type: 'trade_pact_income_flat', params: { value: 5 } },
          ],
        },
        {
          id: 'rm_numidia', latinTitle: 'Numidia', englishTitle: 'The Horse Kings',
          lore: '204–202 BC. Masinissa\'s Numidian horse changed sides, and with it the war: at Zama it was his cavalry that closed on Hannibal\'s rear. Numidia stayed Rome\'s friend and Carthage\'s goad for fifty years.',
          objective: { type: 'hold_provinces', params: { provinceIds: ['numidia'] } },
          rewards: [{ type: 'war_exhaustion_delta', params: { amount: -20 } }],
        },
        {
          id: 'rm_carthago', latinTitle: 'Carthago Delenda', englishTitle: 'Carthage Must Be Destroyed',
          lore: '146 BC. For years Cato ended every speech in the Senate the same way: Carthage must be destroyed. After a three-year siege Scipio Aemilianus took the city street by street; it was burned and its people sold. The Punic wars, begun over Messana a century before, were over.',
          objective: { type: 'destroy_faction', params: { factionId: 'carthage', capitalId: 'carthago' } },
          rewards: [{ type: 'unlock_mechanic', params: { id: 'naval_supremacy' } }],
        },
      ] },
      { id: 'gallicum', la: 'Bellum Gallicum', en: 'the North', chapters: [
        {
          id: 'rm_cisalpina', latinTitle: 'Gallia Cisalpina', englishTitle: 'Gaul This Side of the Alps',
          lore: '225–191 BC. The Gauls of the Po valley had sacked Rome once. Rome beat them at Telamon, planted colonies at Placentia and Cremona, and held the plain through Hannibal\'s war — the province a young Caesar would one day govern, and leave by crossing the Rubicon.',
          objective: { type: 'hold_provinces', params: { provinceIds: ['cisalpina'] } },
          // the colonies at Placentia and Cremona (Caesar no longer comes here: Rome's story is the Scipios', politics-scipio.js)
          rewards: [{ type: 'recruit_cost_pct', params: { value: -0.1 } }],
        },
        {
          id: 'rm_provincia', latinTitle: 'Provincia', englishTitle: 'The Road to Spain',
          lore: '121–118 BC. Called in by Massilia, Rome beat the Arverni and the Allobroges, laid the Via Domitia along the coast to Spain and planted a colony at Narbo. It was simply "the Province" — Provence still carries the name.',
          objective: { type: 'hold_provinces', params: { provinceIds: ['narbonensis'] } },
          rewards: [{ type: 'trade_pact_income_flat', params: { value: 5 } }],
        },
        {
          id: 'rm_belgica', latinTitle: 'Belgica', englishTitle: 'The Bravest of the Gauls',
          lore: '57 BC. "Of all these, the Belgae are the bravest," Caesar wrote. He broke their league on the Axona and the Nervii on the Sabis, where he took a shield and fought in the front rank himself.',
          objective: { type: 'hold_provinces', params: { provinceIds: ['belgica'] } },
          rewards: [{ type: 'battle_stat_buff', params: { key: 'infantry_attack', value: 0.05 } }],
        },
        {
          id: 'rm_germania', latinTitle: 'Germania', englishTitle: 'Across the Rhine',
          lore: '55 BC. Caesar bridged the Rhine in ten days to show the Germans that Rome could cross whenever it chose, then broke the bridge down again. Rome would hold the river, not the forests beyond it: in AD 9 three legions were lost in the Teutoburg.',
          objective: { type: 'hold_provinces', params: { provinceIds: ['germania'] } },
          rewards: [{ type: 'battle_stat_buff', params: { key: 'infantry_defense_owned', value: 0.05 } }, { type: 'gold_flat', params: { amount: 100 } }],
        },
        {
          id: 'rm_alesia', latinTitle: 'Alesia', englishTitle: 'The Last Stand of the Gauls',
          lore: '52 BC. Vercingetorix of the Arverni united Gaul and beat Caesar at Gergovia. Caesar shut him in Alesia behind two rings of walls, held off the army that came to relieve him, and took his surrender. Gaul did not rise again.',
          objective: { type: 'destroy_faction', params: { factionId: 'gaul', capitalId: 'gergovia' } },
          rewards: [{ type: 'unlock_mechanic', params: { id: 'imperial_barracks' } }],
        },
      ] },
      { id: 'graecae', la: 'Res Graecae', en: 'Greece', chapters: [
        {
          id: 'rm_illyricum', latinTitle: 'Illyricum', englishTitle: 'The Pirate Coast',
          lore: '229 BC. Queen Teuta\'s pirates preyed on Italian merchants and murdered a Roman envoy. Rome\'s first fleet across the Adriatic broke her power in a season and took the Greek cities of the coast under its protection — its first foothold in the Balkans.',
          objective: { type: 'hold_provinces', params: { provinceIds: ['illyria'] } },
          rewards: [{ type: 'gold_flat', params: { amount: 200 } }],
        },
        {
          id: 'rm_epirus', latinTitle: 'Epirus', englishTitle: 'The Land of Pyrrhus',
          lore: 'Pyrrhus of Epirus had beaten Rome twice in Italy, at a cost that gave such victories his name. When Epirus sided with Macedon in the Third Macedonian War, Rome repaid it: in 167 BC seventy of its towns were sacked in a single day.',
          objective: { type: 'hold_provinces', params: { provinceIds: ['epirus'] } },
          rewards: [{ type: 'battle_stat_buff', params: { key: 'morale_global', value: 0.04 } }],
        },
        {
          id: 'rm_achaea', latinTitle: 'Achaea', englishTitle: 'The Freedom of the Greeks',
          lore: '196 BC. At the Isthmian Games Flamininus proclaimed the Greeks free, and the crowd\'s roar is said to have struck birds from the sky. Freedom under Rome\'s eye lasted fifty years; in 146 Mummius sacked Corinth and Greece became a province.',
          objective: { type: 'hold_provinces', params: { provinceIds: ['greece'] } },
          rewards: [{ type: 'romanization_rate_pct', params: { value: 0.10 } }],
        },
        {
          id: 'rm_pydna', latinTitle: 'Pydna', englishTitle: 'The End of the Antigonids',
          lore: '168 BC. At Pydna the Macedonian phalanx broke on rough ground and the legions cut into its gaps. King Perseus walked in Aemilius Paullus\'s triumph; the kingdom of Philip and Alexander was split into four republics, then made a province.',
          objective: { type: 'destroy_faction', params: { factionId: 'macedon', capitalId: 'pella' } },
          rewards: [
            { type: 'income_pct_buff', params: { value: 0.05 } },
            { type: 'grant_general_perk_slot', params: {} },
          ],
        },
      ] },
      {
        id: 'oriens',
        la: 'Oriens',
        en: 'Egypt',
        chapters: [
          {
            id: 'rm_cyrenaica',
            latinTitle: 'Cyrenaica',
            englishTitle: 'The Cyrenean Bequest',
            lore: 'In 96 BC Ptolemy Apion, the last king of Cyrene, left his kingdom to the Roman people. Rome took the royal lands, left the cities free, and made it a province only in 74.',
            objective: { type: 'hold_provinces', params: { provinceIds: ['cyrenaica'] } },
            rewards: [{ type: 'income_pct_buff', params: { value: 0.05 } }],
          },
          {
            id: 'rm_crete',
            latinTitle: 'Creta',
            englishTitle: 'The Pirates\' Isle',
            lore: 'Crete\'s pirates and mercenaries harried Roman shipping until Quintus Metellus conquered the island in 69–67 BC and took the name Creticus. It was joined to Cyrene as one province.',
            objective: { type: 'hold_provinces', params: { provinceIds: ['crete'] } },
            rewards: [{ type: 'gold_flat', params: { amount: 300 } }],
          },
          {
            id: 'rm_judaea',
            latinTitle: 'Iudaea',
            englishTitle: 'Pompey in Jerusalem',
            lore: 'In 63 BC Pompey took Jerusalem after a three-month siege and walked into the Holy of Holies of the Temple. Judaea became Rome\'s client, and the road to Egypt lay open. The next year his legate Scaurus marched on Petra, and the Nabataean king bought him off with three hundred talents.',
            objective: { type: 'hold_provinces', params: { provinceIds: ['judaea'] } },
            rewards: [{ type: 'recruit_cost_pct', params: { value: -0.05 } }, { type: 'gold_flat', params: { amount: 100 } }],
          },
          {
            id: 'rm_actium',
            latinTitle: 'Actium',
            englishTitle: 'The Last of the Ptolemies',
            lore: '31–30 BC. Off Actium, Octavian\'s fleet under Agrippa beat Antony and Cleopatra; within a year both were dead in Alexandria. Egypt, the last of Alexander\'s kingdoms, became the property of the man who would be Augustus.',
            objective: { type: 'destroy_faction', params: { factionId: 'egypt', capitalId: 'alexandria' } },
            rewards: [{ type: 'unlock_mechanic', params: { id: 'senatus_consultum' } }],
          },
        ],
      },
    ],
    deeds: [
      { k: 'Urbs et Senatus', g: 'capitolium', list: [
        { id: 'forum_romanum', latinTitle: 'Forum Romanum', englishTitle: 'The Roman Forum',
          objective: { type: 'buildings_in_capital', params: { buildings: ['market', 'temple', 'granary'] } },
          rewards: [{ type: 'income_pct_buff', params: { value: 0.05 } }] },
        { id: 'rm_cursus', latinTitle: 'Cursus Honorum', englishTitle: 'The Ladder of Offices',
          objective: { type: 'office_aligned', params: {} },
          rewards: [{ type: 'bloc_influence', params: { amount: 10 } }, { type: 'grant_general_perk_slot', params: {} }] },
        { id: 'rm_urbs_aucta', latinTitle: 'Urbs Aucta', englishTitle: 'A Greater City',
          objective: { type: 'reach_tier_count', params: { tier: 4, count: 3 } },
          rewards: [{ type: 'building_cost_pct', params: { value: -0.10 } }] },
        { id: 'rm_via_appia', latinTitle: 'Via Appia', englishTitle: 'The Appian Way',
          objective: { type: 'roads_built_total', params: { count: 4 } },
          rewards: [{ type: 'gold_flat', params: { amount: 150 } }] },
        { id: 'rm_romanitas', latinTitle: 'Romanitas', englishTitle: 'Roman Ways',
          objective: { type: 'romanization_threshold_count', params: { threshold: 60, count: 6, conquered: true } },
          rewards: [{ type: 'romanization_rate_pct', params: { value: 0.10 } }] },
        { id: 'rm_concordia', latinTitle: 'Concordia', englishTitle: 'Harmony of the Orders',
          objective: { type: 'unrest_below_for_turns', params: { threshold: 20, count: 5 } },
          rewards: [{ type: 'unrest_decay_pct', params: { value: 0.15 } }] },
      ] },
      { k: 'Mare', g: 'navis', list: [
        { id: 'rm_classis', latinTitle: 'Classis', englishTitle: 'The Fleet',
          objective: { type: 'multi_task', mode: 'all', tasks: [
            { id: 'harbor', type: 'building_total_count', params: { building: 'harbor', count: 1 } },
            { id: 'admiral', type: 'admiral_in_command', params: { count: 1 } },
          ] },
          rewards: [{ type: 'gold_flat', params: { amount: 100 } }] },
        { id: 'rm_victoria_navalis', latinTitle: 'Victoria Navalis', englishTitle: 'A Victory at Sea',
          objective: { type: 'naval_battles_won', params: { count: 2 } },
          rewards: [{ type: 'battle_stat_buff', params: { key: 'morale_global', value: 0.04 } }] },
        { id: 'rm_mare_clausum', latinTitle: 'Mare Clausum', englishTitle: 'A Closed Sea',
          objective: { type: 'ports_blockaded', params: { count: 2 } },
          rewards: [{ type: 'trade_pact_income_flat', params: { value: 5 } }] },
      ] },
      { k: 'Amici et Socii', g: 'caduceus', list: [
        { id: 'rm_legatio', latinTitle: 'Legatio', englishTitle: 'The Embassy',
          objective: { type: 'envoy_at_power', params: { count: 1 } },
          rewards: [{ type: 'envoy_effect_pct', params: { value: 0.5 } }] },
        { id: 'rm_amicus', latinTitle: 'Amicus Populi', englishTitle: 'Friend of the People',
          objective: { type: 'clients_count', params: { count: 1 } },
          rewards: [{ type: 'client_loyalty', params: { amount: 10 } }] },
        { id: 'rm_foedus', latinTitle: 'Foedus', englishTitle: 'The Treaty',
          objective: { type: 'pacts_active_count', params: { count: 2 } },
          rewards: [{ type: 'trade_pact_income_flat', params: { value: 5 } }] },
        { id: 'rm_socii', latinTitle: 'Socii', englishTitle: 'The Allies',
          objective: { type: 'client_stage', params: { stage: 'socius', count: 1 } },
          rewards: [{ type: 'recruit_cost_pct', params: { value: -0.05 } }] },
        { id: 'rm_civitas', latinTitle: 'Civitas', englishTitle: 'Citizenship',
          objective: { type: 'client_stage', params: { stage: 'civitas', count: 1 } },
          rewards: [{ type: 'romanization_rate_pct', params: { value: 0.10 } }] },
      ] },
      { k: 'Exercitus', g: 'cohors', list: [
        { id: 'rm_dux', latinTitle: 'Dux', englishTitle: 'The General',
          objective: { type: 'general_skills', params: { count: 3 } },
          rewards: [{ type: 'grant_general_perk_slot', params: {} }] },
        { id: 'rm_oppugnatio', latinTitle: 'Oppugnatio', englishTitle: 'The Assault',
          objective: { type: 'walls_stormed', params: { count: 1 } },
          rewards: [{ type: 'battle_stat_buff', params: { key: 'infantry_attack', value: 0.05 } }] },
        { id: 'rm_veterani', latinTitle: 'Veterani', englishTitle: 'The Veterans',
          objective: { type: 'recruit_tier3_count', params: { count: 6 } },
          rewards: [{ type: 'upkeep_pct', params: { value: -0.10 } }] },
        { id: 'rm_imperator', latinTitle: 'Imperator', englishTitle: 'The Victor',
          objective: { type: 'named_general_battles', params: { name: 'Publius Cornelius Scipio', count: 5 } },
          rewards: [{ type: 'upgrade_named_general', params: { name: 'Publius Cornelius Scipio', addLevels: 2 } }] },
      ] },
    ],
  },

  // ════════════════════════════════════════════════════════════════════════
  //  CARTHAGE — mercantile thalassocracy
  // ════════════════════════════════════════════════════════════════════════
  carthage: {"fronts":[{"la":"Bella Punica","en":"Rome","chapters":[{"id":"ca_roma","objective":{"type":"destroy_faction"}}]},{"la":"Galli","en":"the Arverni","chapters":[{"id":"ca_gergovia","objective":{"type":"destroy_faction"}}]},{"la":"Libya Orientalis","en":"Egypt","chapters":[{"id":"ca_alexandria","objective":{"type":"destroy_faction"}}]},{"la":"Mare Ionium","en":"Macedon","chapters":[{"id":"ca_pella","objective":{"type":"destroy_faction"}}]}]},

  // ════════════════════════════════════════════════════════════════════════
  //  GAUL — tribal confederation
  // ════════════════════════════════════════════════════════════════════════
  gaul: {"fronts":[{"la":"Vae Victis","en":"Rome","chapters":[{"id":"ga_roma","objective":{"type":"destroy_faction"}}]},{"la":"Mercennarii","en":"Carthage","chapters":[{"id":"ga_carthago","objective":{"type":"destroy_faction"}}]},{"la":"Iter Delphicum","en":"Macedon","chapters":[{"id":"ga_pella","objective":{"type":"destroy_faction"}}]},{"la":"Galatia","en":"the Seleucids","chapters":[{"id":"ga_antiochia","objective":{"type":"destroy_faction"}}]}]},

  // ════════════════════════════════════════════════════════════════════════
  //  EGYPT — Hellenic dynastic
  // ════════════════════════════════════════════════════════════════════════
  egypt: {"fronts":[{"la":"Bella Syriaca","en":"the Seleucids","chapters":[{"id":"eg_antiochia","objective":{"type":"destroy_faction"}}]},{"la":"Thalassocratia","en":"Macedon","chapters":[{"id":"eg_pella","objective":{"type":"destroy_faction"}}]},{"la":"Actium","en":"Rome","chapters":[{"id":"eg_roma","objective":{"type":"destroy_faction"}}]},{"la":"Libya","en":"Carthage","chapters":[{"id":"eg_carthago","objective":{"type":"destroy_faction"}}]}]},

  // ════════════════════════════════════════════════════════════════════════
  //  MACEDON — Hellenic military
  // ════════════════════════════════════════════════════════════════════════
  macedon: {"fronts":[{"la":"Bella Romana","en":"Rome","chapters":[{"id":"ma_roma","objective":{"type":"destroy_faction"}}]},{"la":"Aegyptus","en":"the Ptolemies","chapters":[{"id":"ma_alexandria","objective":{"type":"destroy_faction"}}]},{"la":"Restitutio Alexandri","en":"the Seleucids","chapters":[{"id":"ma_antiochia","objective":{"type":"destroy_faction"}}]},{"la":"Pontus Euxinus","en":"the Black Sea","chapters":[{"id":"ma_sinope","objective":{"type":"destroy_faction"}}]}]},

  // ════════════════════════════════════════════════════════════════════════
  //  PARTHIA — steppe-Iranian
  // ════════════════════════════════════════════════════════════════════════
  parthia: {"fronts":[{"la":"Bella Seleucidica","en":"the Seleucids","chapters":[{"id":"pa_antiochia","objective":{"type":"destroy_faction"}}]},{"la":"Pontus Euxinus","en":"the Black Sea","chapters":[{"id":"pa_sinope","objective":{"type":"destroy_faction"}}]},{"la":"Carrhae","en":"Rome","chapters":[{"id":"pa_roma","objective":{"type":"destroy_faction"}}]},{"la":"Syria et Iudaea","en":"the Ptolemies","chapters":[{"id":"pa_alexandria","objective":{"type":"destroy_faction"}}]}]},

  // ════════════════════════════════════════════════════════════════════════
  //  PONTUS — Black Sea power
  // ════════════════════════════════════════════════════════════════════════
  pontic: {"fronts":[{"la":"Pontus Euxinus","en":"the Black Sea","chapters":[{"id":"po_maeotis","objective":{"type":"hold_provinces"}}]},{"la":"Bellum Mithridaticum","en":"Rome","chapters":[{"id":"po_roma","objective":{"type":"destroy_faction"}}]},{"la":"Oriens","en":"the Seleucids","chapters":[{"id":"po_antiochia","objective":{"type":"destroy_faction"}}]},{"la":"Thracia","en":"Macedon","chapters":[{"id":"po_pella","objective":{"type":"destroy_faction"}}]}]},

};

// What an `unlock_mechanic` reward does once held: income — + share of every city's income;
// tradePact — + share of every trade pact's payout; recruit, merc — − share of their cost.
// missions-engine.js missionUnlockEcon sums them (capped); an id not listed sets a flag nothing
// reads yet (docs/features/Implemented/mission-unlock-flags.md).
const MISSION_UNLOCK_EFFECTS = {
  senatus_consultum: { income: 0.08 },
  grain_hegemony:    { income: 0.06 },
  nile_dominion:     { income: 0.05 },
  kings_of_kings:    { income: 0.05 },
  hellenic_hegemony: { income: 0.05 },
  naval_supremacy:   { tradePact: 0.15 },
  silk_monopoly:     { tradePact: 0.15 },
  euxine_dominion:   { tradePact: 0.10 },
  punic_hegemony:    { tradePact: 0.10, merc: 0.10 },
  imperial_barracks: { recruit: 0.10 },
  satrapal_levy:     { recruit: 0.08 },
  gallic_levy:       { recruit: 0.08 },
};
