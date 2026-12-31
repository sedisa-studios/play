// ── How to Play ──────────────────────────────────────────────────────────────
// The help's topics, in the player's words (II.flavour), and the keyboard shortcuts: the Main
// Menu's How to Play and Shortcuts pages (main-menu.js) read them. The Senate topic is shown to
// factions with the `senate` module; every other faction's council brings its own
// (RULING_CLASSES[fid].help). At the title no faction is chosen yet: the topics then speak in
// the registry's neutral words, and the council is described for every people at once.
// Rewritten 2026-11-04 against the code (docs/features/Implemented/campaign-ui-rework.md, "The Main Menu").

// The words the help speaks in: the player's, or (at the title) a key with no faction of its own,
// which reads FACTION_FLAVOUR's neutral default.
function _helpWords(neutral) {
  const fid = neutral ? '_none' : undefined;
  const t = k => II.flavour.t(k, fid);
  const bn = id => II.flavour.building(id, fid).name;
  return {
    t, bn,
    aBn: id => II.flavour.article(bn(id)),
    ABn: id => { const s = II.flavour.article(bn(id)); return s.charAt(0).toUpperCase() + s.slice(1); },
    as: t('assimilation'),
    pn: neutral ? 'your realm' : II.flavour.playerName(),
    frm: II.flavour.formations(fid).map(f => FORMATION_INFO[f].label.toLowerCase()).join(', '),
    sig: (() => { const f = II.flavour.formations(fid)[2]; return f && FORMATION_INFO[f] ? FORMATION_INFO[f].label : 'Your signature formation'; })(),
  };
}

// The 3D campaign map (PC): up, or to come at the title (bug list T9: its controls differ from the 2D map's).
const _map3d = () => !!(II.map3d && (II.map3d.active() || (II.map3d.wanted() && II.map3d.supported() && !II.map3d.failed())));

// The sea's battle (battle-sea.js): every ship a unit.
const _seaShips = () => !!(II.seaBattle && II.seaBattle.keys);
const _seaHow = () => ('Every ship is yours to command. ' + (document.body.classList.contains('is-touch-build')
    ? 'Tap ships to choose them, then tap an enemy to attack, or drag a chosen ship to send them; hold the water till the ring fills to send them there, or drag on to draw their line.'
    : 'Choose ships, then right-click the water to send them, or an enemy to attack; drag with the right button to draw their line.') + ' <b>Ram</b> drives the bow in, <b>Shear</b> runs past and breaks their oars, <b>Board</b> throws the hooks and sends the marines over; <b>Cut loose</b> gets a ship out of a boarding. A ram in the side does far more than one on the bow, and a ship held in a boarding lies still for it. The more ships fight, the larger the sea.');

function _helpTopics(neutral) {
  const { t, bn, aBn, ABn, as, pn, frm } = _helpWords(neutral);
  const sp = neutral ? null : II.armies.specialOf(II.utils.playerKey());
  const special = sp
    ? `<span class="howto-sub">Your people's special</span>Each people has a unit of its own; yours are the <b>${sp.name}</b>. Raise them from a city's or an army's Recruit shelf once a city of yours meets their gate (<b>${II.armies.specialGateWords(sp)}</b>). They cost far more than the line, an army carries only two or three, and they earn experience like the rest; in a field battle a few traits set them apart, and their stat panel lists them.`
    : `<span class="howto-sub">Specials</span>Some peoples have a unit all their own: dear, few to an army, and raised only once a city of theirs meets its gate.`;
  return [
    { title: 'The Basics',
      html: `<p><span class="howto-sub">The map</span>${_map3d() ? 'Drag to look around, right-drag to turn the map, and scroll in to pick out cities.' : 'Zoom in past 2× to pick out cities.'} Click a city of yours to open its <b>dock</b>: its buildings, garrison and recruits. Click an army of yours and the places it can go light up — gold to march, red to attack, green to land troops. A foreign city opens its own dock (its garrison, your agents, diplomacy); a foreign army shows what you know of it. The <b>Map</b> button changes what the map shows: political, diplomacy, intelligence, ${as.noun.toLowerCase()}, unrest, traits, terrain, economy.`
        + `<span class="howto-sub">What you can see</span>Foreign land is <b>uncharted</b> until an army, a fleet or an agent of yours reaches it; your neighbours are always known. A city's garrison stays hidden until you have an <b>agent</b> in it, or it belongs to a subject of yours, which hides nothing from you. Enemy armies show near your land and your armies; to learn more of one further off, <b>scout</b> it from its card.`
        + `<span class="howto-sub">The turn</span>The chips under the topbar list what the turn still wants — cities that can build, armies that haven't moved, a council sitting, a mission to claim — and each takes you there. <b>End Turn</b> asks first while something is outstanding. Then income comes in, upkeep goes out and every rival moves; the replay that follows shows what they did, and the Log keeps the record. The game saves itself every turn.`
        + `<span class="howto-sub">The topbar</span>Point at any figure — the season, the treasury, provinces, unrest, war exhaustion — to see what moves it.`
        + `<span class="howto-where">Where: the map, the docks, the topbar</span></p>` },
    { title: 'Cities & Provinces',
      html: `<p><span class="howto-sub">The city's action</span>A city has <b>one action a turn</b>: raise its fort, lay a road, found a ${t('colony').toLowerCase()}, pay for public works, or promote it. Building and recruiting don't use it, and a city that has acted can still recruit.`
        + `<span class="howto-sub">Buildings</span>Each takes gold, a slot and a few turns. ${ABn('barracks')}, ${aBn('stable')} and ${aBn('archery_range')} let a city train heavy foot, horse and archers; light foot need nothing. ${ABn('market')} raises income and can be built up twice more (about 80, 150 and 280 Au); ${aBn('granary')} spares the city winter's losses; ${aBn('temple')} cuts unrest across the realm; ${aBn('harbor')} builds warships. Farms, a trade post on a road and grander works for great cities follow. A city still resisting, or a treasury in debt, builds nothing.`
        + `<span class="howto-sub">Growth</span>Cities climb five tiers — Village, Town, City, Metropolis, Capital — and each brings income, a building slot and a larger free garrison that refills a man a turn. <b>Promotion</b> is the city's action, once it has the people and the gold; only your own capital becomes a Capital. Granaries, farms and temples grow the people; a siege, or a war-weary realm, holds them back.`
        + `<span class="howto-sub">Roads</span>A road (the city's action, 100 Au) adds a fifth to the city's land income and speeds its ${as.noun.toLowerCase()}, and a trade post needs one. Roads don't speed armies.`
        + `<span class="howto-sub">${as.noun}</span>How ${as.past} a city is, from 0 to 100. Your capital and homeland start full; everything else starts at zero and climbs a point a turn, more with a road, a temple, a market or an army in the city — a bare conquest barely moves. A ${t('colony').toLowerCase()} (it needs an army there) sets a floor it can't fall below; public works give a quick ten. The more ${as.past} your cities, the faster unrest settles across the realm, and when a city revolts the least ${as.past} go first.`
        + `<span class="howto-sub">Taking a city</span>A city you take asks how to hold it: <b>Sack</b> it (loot, but it loses a tier and half its people), <b>Occupy</b> it, <b>Integrate</b> it (gold now for a quieter city and a head start), or <b>Restore</b> it to its own people as your client. A foreign city keeps a <b>lasting resistance</b>, the more foreign its people the more, which only assimilation wears away; the taking adds <b>anger</b> on top, the most for Sacking, the least for Integrating, falling each turn. Your soldiers in it hold it down, its town guards a little. What they don't hold costs a share of its income; hold too little and it can't recruit or build, may rise against you, and stirs unrest across the realm. Soldiers kept in a still-foreign city beyond its guards cost half their upkeep.`
        + `<span class="howto-sub">Province traits</span>Some provinces carry a standing bonus: Sicilia's grain pays every turn, Epirus's oracle makes recruiting cheaper, Macedonia breeds horse. Worth knowing before you choose where to expand.`
        + `<span class="howto-sub">Winter</span>Every fourth turn. Land income falls by 30%, and each city without ${aBn('granary')} loses a heavy foot soldier and an archer.`
        + `<span class="howto-where">Where: click a city of yours — its dock</span></p>` },
    { title: 'Armies & Navies',
      html: `<p><span class="howto-sub">Raising an army</span>A garrison holds its city; it doesn't march. Appoint a <b>general</b> in a city (80 Au, with three heavy foot in the garrison), then <b>deploy</b> his army from the garrison — heavy foot, horse and archers, always leaving one heavy foot behind. Both are in the city dock's Appoint menu. An army holds up to <b>20 units</b> of ten men, and a worn unit regains a man a turn.`
        + `<span class="howto-sub">Filling the ranks</span>An army on your own land recruits from its dock: up to three units a turn, of any kind and with no building needed, always at Tier I. Every unit costs upkeep each turn, more at higher tiers; the four cheapest in each army are free.`
        + `<span class="howto-sub">Marching and attacking</span>An army has <b>one move a turn</b>: march to a neighbouring region, or attack one. For a town farther off, press <b>March to</b> in the dock and choose it${document.body.classList.contains('is-touch-build') ? '' : ', or right-click it'}: the army goes on by itself each turn, and halts if an enemy comes near. Foreign land needs passage — an ally's, a subject's, or passage you asked for — and you can only attack a power you're at war with. Win and you march in; lose and you stay where you stood. Several of your armies on one tile can strike <b>as one</b>: the attack's <b>With</b> row picks who joins.`
        + `<span class="howto-sub">Reorganizing</span>Two of your armies on one tile can trade units, merge or split in half, and a general can change armies there. <b>Consolidate</b> folds worn units of one kind into full ones; the folded unit's experience is lost.`
        + `<span class="howto-sub">Mercenaries</span>An army on your own land can hire one of the four bands on offer each turn — one band per army per turn. They join at once as units of their own, for a one-off price and no upkeep; but hired men never gain experience or heal, and if the treasury collapses they are the first to desert.`
        + `<span class="howto-sub">Ships and fleets</span>${ABn('harbor')} builds warships at its own level, up to three a turn: <b>assault ships</b> close to ram and board, <b>missile ships</b> stand off and shoot. Ships laid up in a harbour cost less, and mend there: at the end of the turn they are made whole and take on the marines they're missing, for gold. A fleet <b>puts into port</b> at one of your harbours on its sea to mend, and sails again the turn after; nothing mends at sea. Appoint an <b>admiral</b> at any harbour of yours and <b>launch</b> the ships there as a fleet. Fleets sail the sea zones, one a turn, and sailing into a fleet you're at war with brings a sea battle. An enemy fleet beside one of your ports <b>blockades</b> it: half its income, and no ships built or launched.`
        + `<span class="howto-sub">Carrying an army</span>An army on a coast boards a fleet beside it; the ships' marine slots set how many units fit, and the rest stay ashore. Land on a coast of yours beside the fleet, or attack an enemy coast straight from the sea — a battle on the beach that favours the defender. Lose it and the troops are lost; the ships stay at sea.`
        + `<span class="howto-where">Where: a city's dock (Appoint, Recruit); an army's dock (Recruit, Mercenaries, Reorganize)</span></p>` },
    { title: 'Generals & Troops',
      html: `<p><span class="howto-sub">Generals</span>A general earns experience in battle — more for a win, half when he joins another's attack — and rises to level 8. Each level is one pick on his <b>skill tree</b>: four paths of seven skills (Warrior, Commander, Tactician, Statesman; an admiral's are Navarch, Helmsman, Pilot and Quartermaster), the deeper ones needing those before. Four of them, the last of a branch and drawn square, also bring an <b>ability</b> to the field: <b>Fury</b>, <b>Hold fast</b>, <b>Manoeuvre</b> or <b>Last Stand</b>, used once a battle on the ${t('cohort')}s near him, one at a time. In battle he brings a Rally, a stratagem from his main path and his reach over the men near him (see War). If his attacking army is destroyed he may escape home, or be lost; wounded leading a charge, he heals for two turns and his army holds where it is. An enemy general has a <b>character</b> — Steady, Bold, Careful or Cunning — which shapes how he fights: scout his army and open his profile to see it.`
        + `<span class="howto-sub">Tiers and experience</span>A unit's <b>tier is its rank</b>. Units come in at Tier I and rise with the experience they earn in battle — more for a win, less for a rout — to Tier II, then III: stronger in every way, and dearer to keep. How high they can rise is your people's to open: each kind's Tier II and III open as your best general's level and your battles won grow, and the result card says when one does. Garrison troops fight at the tier you've opened; a unit sent into a garrison loses its own rank.`
        + special
        + `<span class="howto-where">Where: a general's profile (his skills); a unit's card in the army dock</span></p>` },
    { title: 'War',
      html: `<p><span class="howto-sub">Fight or resolve</span>Your attack offers <b>Fight</b>, the battle played out, or <b>Auto-resolve</b>, decided at once with no omen. When a rival marches on a town of yours without walls, or lands on one from the sea, the turn's replay stops there and the choice is yours too: your armies in the town and its garrison fight as one. At sea the same: your fleet sailing on a rival's, or a rival's falling on yours, and your fleets lying together fight as one.`
        + `<span class="howto-sub">Holding the walls</span>When a rival storms a walled town of yours, <b>Fight</b> is the storm from the walls. At <b>Stand to</b> move men between each front and the reserve in the forum. The reserve then moves only on your word: <b>Reinforce</b> a front or a street short of men, <b>Fall back</b> to save a stretch's men and give it up, <b>Sally</b> where they've broken through a street. <b>Abandon</b> (press twice) gives up the town while your armies can still march out: hold to the end and lose, and those left standing are lost with it.`
        + `<span class="howto-sub">Armies from next door</span>A battle, but for a relief, can draw on the regions bordering it. Tap an army on the card, or on the map, to call it in: gold is coming, a dotted outline could come. Yours, your clients' and allies at war with that enemy can answer, each once a round, and they stay home afterwards: only the army that attacked, and those standing with it, move in. Attacking spends their turn; defending does not. Help can't reach a town held by its garrison alone, nor get inside walls under storm, and the enemy's neighbours may come too. When a rival attacks an ally beside your armies, the replay asks you as well.`
        + `<span class="howto-sub">Before the clash</span>Your army marches out from its camp (Skip jumps to the field). Half the time the ${t('seers')} read the signs: the <b>omen</b> they find applies to your side for this battle — some strengthen your line, some sap the enemy, some cut both ways — and it is the gods' to give, not yours to refuse. Settings › Game can let the rite begin on its own.`
        + `<span class="howto-sub">The plan</span>Before the charge, tap your line's mark to stand it <b>Wide</b>, <b>Even</b> or <b>Deep</b>; drag one ${t('cohort')} onto another to swap them, and drag horse from one wing to the other; tap your general's mark to place him left, centre or right. The dock sets your <b>formation</b> (${frm}) and your stance — defensive, balanced or aggressive — before the battle or during it, though each change costs a moment of reforming. A scouted enemy shows its plan in grey. Then <b>order the charge</b>.`
        + `<span class="howto-sub">The fight</span>Marks appear on your line as the battle turns: <b>Lapped</b>, <b>Breaking</b> and <b>Gap</b> in red, <b>Overlap</b> and <b>Open flank</b> in gold. Tap one for its answers — send in a reserve, wrap a flank, loose the horse — and time slows while it is open. Your reserve and your horse wait for your word: neither goes in on its own. Up to three <b>stratagems</b> sit in the dock, each once a battle — your general's, your people's, and sometimes an omen's — beside <b>Rally</b>, which steadies the army and re-forms any ${t('cohort')} broken near your general. Once a battle he can <b>lead</b>: he rides in and the men near him strike harder, at the risk of a wound. Pause, speed up, or <b>retreat</b> (press it twice): it saves the army, but counts as a lost battle and costs war exhaustion and unrest.`
        + `<span class="howto-sub">Ground and weather</span>Woods and hills blunt cavalry and arrows and favour the defender; a river crossing punishes the attacker; the desert drains both sides; a beach landing weakens the attack. Rain and storms soak arrows and mire horse, fog blinds archers, cold and heat wear morale down, and the season sets the weather. The chips at the head of the battle say exactly what applies.`
        + `<span class="howto-sub">Against walls</span>A walled city is stormed on foot: through its ways in, street by street, to the forum — hold it, and the city is yours. Or <b>lay siege</b> with five units or more, and the army can do nothing else until it pulls out: siege works go up turn by turn, a battery breaks the walls and quiets the arrows from them as it does, and the city's food runs down until it surrenders, while the camp costs your army a unit now and then. A truce is broken only by attacking anyway, at a cost with every power you know; a pact or an alliance must end first.`
        + `<span class="howto-sub">At sea</span>${_seaHow()} A wind behind you speeds your rowers and carries your arrows. Every people builds its own ships, fast or heavy, ramming, boarding or shooting; a ship's panel shows what its people's do. Marines can take a ship, and it sails on in your fleet; arrows thin its decks. Below 40 morale a fleet wavers, and soon breaks. A ship keeps the hull and the marines it has left until it puts into port. Beside a harbour of yours a fleet can hire a squadron, its <b>Mercenaries</b>: paid once, never mended.`
        + `<span class="howto-sub">After</span>The result card counts each side's losses. Units that fought gain experience, and their general too.`
        + `<span class="howto-where">Where: an army's orders on the map; the battle itself</span></p>` },
    { title: 'Diplomacy',
      html: `<p><span class="howto-sub">Meeting the powers</span>You meet a power when your borders, fleets, armies or agents touch it. Each holds an <b>opinion</b> of ${pn}, made of what has passed between you — each part fading in its own time — and of standing things: a shared border cools it, far greater strength alarms it, a common enemy warms it. Tribute buys goodwill, once in ${DIPLOMACY_CONSTANTS.tributeCooldown} turns; a <b>non-aggression pact</b>, a <b>trade agreement</b> (gold every turn, and passage) and an <b>alliance</b> (passage, for good) each need a warmer opinion than the last. You can also ask for passage; refused, you can ask again in ${DIPLOMACY_CONSTANTS.passageRefusalTurns} turns.`
        + `<span class="howto-sub">Envoys</span>Recruit up to three and post them: at a power's court its opinion of you climbs each turn they serve; with one of your subjects, its loyalty. War sends them home.`
        + `<span class="howto-sub">War</span>You must <b>declare</b> war before you attack, and a pact or alliance must end first. A <b>claim</b> makes it cheaper — holding a city in a province where they hold two, a claim your agents forged, an attack on your ally or your client. Without one, unrest and war exhaustion rise more, every power you know thinks less of you, and some may join the war against you.`
        + `<span class="howto-sub">Peace</span>Taking towns and winning battles in this war builds <b>war score</b>; a long war and your exhaustion wear it down. Spend it on terms — a white peace, reparations, a town, a client released, or, from a beaten great power, <b>vassalage</b> — each with its price; below zero you can only wait for theirs. A war has two sides, each a leader and those who joined it: peace between the leaders ends it for all, and anyone else can only make a separate peace, leaving the rest to fight on. A truce follows, except after vassalage. A rival losing badly sues for peace; one winning dictates terms, and often sends an ultimatum before it declares war. A power that loses its last city is gone: its wars end, its clients go free, your envoys and agents come home.`
        + `<span class="howto-sub">Clients and vassals</span>A <b>client</b> is a minor people beside you: demand it with overwhelming strength, sponsor a friendly ruler with less, restore a city you took to its people, or answer one that asks for your protection. A <b>vassal</b> is a great power beaten and made one at the peace table. Each pays a share of its income, more as its rank grows, and you set the <b>tribute</b>: low steadies its loyalty, high wears it down. Under ${DIPLOMACY_CONSTANTS.subjectArmy.loyalty} loyalty it pays nothing, and the clients that low rise together when one does. Vassals join your wars while their loyalty is 40 or more. Either way they open their land and their cities to you — and <b>their provinces count as yours</b>, toward victory and toward overextension alike. You can release any of them: they go free, at peace. A <b>guarantee</b> is your word to a free minor people beside you: a great power that takes their town hands you a claim and a call.`
        + `<span class="howto-sub">Their armies</span>A subject fills its army a unit a turn and defends its own cities; a client's grows larger and better trained with its rank. From its page in Diplomacy or a city's <b>Subjects</b> tab you order it to <b>attack</b> a city you may attack, which costs some of its loyalty, or to <b>defend</b> one of yours beside the garrison. Strong enough, it takes the city, and keeps it; too weak, it waits beside it, halves its income, and joins your own attack. A ${t('subjects.amicus')} goes a province from its land, a ${t('subjects.socius')} three, a ${t('subjects.civitas')} and a vassal anywhere by land. Under ${DIPLOMACY_CONSTANTS.subjectArmy.loyalty} loyalty it takes no orders. At war, a vassal goes for your enemies by itself. <b>Exempt</b> one and it stays home and pays double.`
        + `<span class="howto-sub">Their bond</span>On its page you <b>build</b> in their cities, <b>arm</b> their army, and <b>grant</b> them a city of yours; a city taken with their help can be granted at the conquest too. At the top rank you may <b>admit</b> them to the realm: their cities join you with their army and no resistance.`
        + `<span class="howto-sub">The ladder</span>A subject kept loyal (60 or more) climbs <b>${t('subjects.amicus')} → ${t('subjects.socius')} → ${t('subjects.civitas')}</b>; below that it stops, and a stage it reached falls back if it stays under. At ${t('subjects.civitas')}, <b>${t('subjects.admit')}</b> annexes it: the land joins ${pn} <b>already ${as.past}</b>, where a conquest starts at zero. Loyalty rises in a calm realm at peace and falls when you dwarf them or tire of war; gifts placate them; let it sink below 25 and they may break free.`
        + `<span class="howto-sub">Reputation</span>Every subject taken in the last fifteen turns makes the next people ask more strength before it yields. Your council watches what you do abroad too: its topic says how.`
        + `<span class="howto-sub">Allies</span>An ally attacked calls you to its war: honour the call, or the alliance breaks. Attacked yourself, you call your allies, and one that won't fight breaks it too. In a war you lead you may also ask an ally in: its chance is on the verb, and refused, the alliance stands and they can't be asked again for ${DIPLOMACY_CONSTANTS.callRefusalTurns} turns. An ally bound by a pact to your enemy can't be called. Members of one side cross each other's land for the war.`
        + `<span class="howto-sub">Agents</span>Recruit up to two, and post one in a foreign city beside your land or an army of yours, from that city's dock. In place, it reports the city's garrison and walls every turn, and once a turn it can <b>sabotage</b> the garrison, <b>undermine</b> the walls, <b>stir revolt</b>, or over three turns <b>forge a claim</b>. Walls and garrisons catch agents, and a caught agent costs you opinion.`
        + `<span class="howto-where">Where: the Diplomacy button; a foreign city's dock (its Agents tab); any city's dock (its Subjects tab)</span></p>` },
    { title: 'The Senate', module: 'senate',
      html: `<p><span class="howto-sub">The four factions</span><b>Optimates</b>, <b>Populares</b>, <b>Equites</b> and <b>Pontifices</b> each hold influence, and each has a rival: the Optimates and the Populares, the Equites and the Pontifices. Only the faction holding the Consulship applies its effects — to morale, income, recruiting, trade, mercenaries or unrest.`
        + `<span class="howto-sub">The Consulship</span>Every five turns from turn 6, while no term runs, the Senate sits: choose a faction and two consuls for a term of five turns. It runs at full strength if a consul has one of the skills that faction wants, at half otherwise; the faction gains influence, the rest lose some, and its rival can't follow it. Let the chairs stand empty and an interregnum follows: a little unrest, every faction displeased, and less income for five turns.`
        + `<span class="howto-sub">Influence</span>Influence drifts back toward the middle. Court a faction with gold, or denounce one to please its rival. A faction riding high may offer you a general; one brought low makes trouble.`
        + `<span class="howto-sub">The Rubicon</span>Caesar joins you once Gallia Cisalpina is yours. If the Populares then hold 70 influence, the Republic can be set aside: a dictatorship, and then the Ides. Protect him and he is Dictator for life, and the Senate sits again beside him. Let it happen and five turns of civil war follow, with towns risen and his veterans marching on Roma: hold it and the Republic is restored; lose it and the Senate is scattered until Roma is yours again. It changes the game; it doesn't end it.`
        + `<span class="howto-where">Where: the Politics button, top right</span></p>` },
    { title: 'Empire & Victory',
      html: `<p><span class="howto-sub">Unrest</span>One figure for the whole realm, 0 to 100. Wars, conquests, a treasury in debt and some political choices raise it; it settles a little every turn, faster the more ${as.past} your cities are, and temples and other buildings bring it down. Past 40 bad events come more often; past 45 disorder builds toward an uprising (a crisis, below); past 70 a city may rise each turn and go back to its own people — the least ${as.past} first.`
        + `<span class="howto-sub">War exhaustion</span>Every battle you start adds to it, and so does declaring war (more without a claim), retreating, or losing your capital; it fades a little each turn, and peace takes a good part of it away. It trims your income as it grows; past 30 your cities grow slower, your subjects restless and your enemies bolder; past 40 every building takes a turn longer.`
        + `<span class="howto-sub">Crises</span>Famine, plague, mutiny and disorder build slowly, each on a meter of its own; past 40 it shows on the bar under the topbar. At 100 the crisis begins, and four turns later it grows worse. It ends when its meter falls under 40 or when you carry out the way out its first card offers; if it lasts four turns more it ends badly, most often with a town rising against you. One crisis at a time.`
        + `<span class="howto-sub">Overextension</span>Past eight provinces — your subjects' included — each further province adds unrest every turn.`
        + `<span class="howto-sub">Your capital</span>Lose it and much of your gold goes with it, and unrest and war exhaustion leap; take it back to steady the realm. It isn't the end: that comes only with your last city.`
        + `<span class="howto-sub">Missions</span>The Missions button holds your <b>conquests</b> — fronts of provinces to take, each ending with a rival's fall — and your <b>deeds</b>, each standing alone, done in any order. Claim a finished one for its reward: gold, a lasting bonus, a general, and more.`
        + `<span class="howto-sub">Difficulty</span>Chosen before the campaign: Easy, Normal or Hard. It sets your income and how hard unrest presses, how rich, bold and many the rival armies are, and how fast they answer you in battle. Normal is the game as designed.`
        + `<span class="howto-sub">Winning</span>Hold <b>${WIN_REGIONS} of the ${Object.keys(PROVINCE_GROUPS).length} provinces</b>. A province is yours when you hold its <b>capital city</b> — or when your client or vassal does. There is no time limit.`
        + `<span class="howto-where">Where: the topbar's figures (point at one for what moves it); the Missions button</span></p>` },
  ];
}

/** The player's own council, for every faction but Rome (whose Senate topic is above). */
function _councilHelpTopic() {
  if (typeof RULING_CLASSES === 'undefined' || !II.utils || !II.utils.playerKey) return null;
  const c = RULING_CLASSES[II.utils.playerKey()];
  const kingdom = c && c.kingdom && typeof G !== 'undefined' && G && G.politics && G.politics.styleOverride ? c.kingdom.help : null;
  const h = kingdom || (c && c.help);
  return h ? { title: h.title, html: h.html } : null;
}

// At the title, before a faction is chosen: the councils of every people at once.
const _COUNCILS_HELP = { title: 'The Council',
  html: `<p><span class="howto-sub">The ruling class</span>Every people you can play answers to a council of four blocs, each with its influence and its rival, and only the bloc in office applies its effects. Rome and Carthage <b>elect</b> one for a term; Parthia, Egypt and Pontus grant the king's <b>favour</b> until it moves; the Arverni and Macedon put a bloc's <b>course</b> to the vote. Each people's own council is described here once you play them.`
    + `<span class="howto-where">Where: the Politics button, top right</span></p>` };

/** What you do abroad moves the council: one rule in every council's topic, in its own blocs' names. */
function _withStances(topic, neutral) {
  const tbl = neutral ? null : politics.factionTable();
  const named = tbl ? Object.keys(STANCES).map(s => {
    const k = Object.keys(tbl).find(id => tbl[id].stance === s);
    return k ? tbl[k].label + ': ' + STANCES[s].label.toLowerCase() : '';
  }).filter(Boolean).join(' · ') : '';
  const abroad = `<span class="howto-sub">What you do abroad</span>Each takes a stance (${named || 'war, peace, trade or land'}). A war declared, a treaty, a peace, a town taken, a subject won or lost pleases some and angers others, by up to ${POLITICS_CONSTANTS.deedCapPerTurn} a turn each; the choice shows how before you make it. What others do to you moves no one.`;
  return Object.assign({}, topic, { html: topic.html.replace('<span class="howto-where">', abroad + '<span class="howto-where">') });
}

/** How to Play's topics, as the Main Menu shows them (main-menu.js): [{ title, html }]. The
 *  player's council in the Senate's place. opts.neutral — at the title, before a faction is chosen. */
function topics(opts) {
  const neutral = !!(opts && opts.neutral);
  const list = _helpTopics(neutral).filter(x => !x.module || (!neutral && II.flavour.has(x.module)))
    .map(x => x.module === 'senate' ? _withStances(x, neutral) : x);
  const council = neutral ? _COUNCILS_HELP : _councilHelpTopic();
  if (council) list.splice(Math.max(0, list.length - 1), 0, _withStances(council, neutral));   // where the Senate sits: before Empire & Victory
  return list;
}

const STORM_KEYS = 'Space speed · P pause · R pull out or abandon (twice) · B turn the battery · 1–4 go to a way';
/** The keyboard shortcuts, in columns: [{ head, rows: [[key, what it does]] }]. */
function keys() {
  const title = document.body.classList.contains('at-title-screen'), { sig } = _helpWords(title);
  const BM = II.battleMode, adv = !!BM && (title ? BM.fresh() : BM.get()) === 'advanced';   // the battles you fight (battle-mode.js)
  return [
    { head: 'Campaign', rows: [
      ['Tab / Shift+Tab', 'Next / previous city to build'], ['N / Shift+N', 'Next / previous army'], ['G', 'Centre the map on the selection'],
      _map3d() ? ['W A S D · Q E', 'Pan · turn the map'] : ['W A S D', 'Pan the map'], ['Enter', 'End turn'], ['O', 'The Realm'], ['1 / 2', 'The Realm\'s tabs, while it is open'],
      ['L', 'The Log'], ['H / ?', 'These shortcuts'], ['M', 'Mute, anywhere'], [window.iiDesktop ? 'F11 / Alt+Enter' : 'F11', 'Fullscreen'], ['Esc', 'Close the topmost panel, or deselect'],
      ['Space / → / Esc', 'The turn\'s replay: pause / next / skip']] },
    // (Advanced: the battle's own key table, battle-rts-keys.js, as F1 shows it; the camp, a storm and a sea battle are the same in both)
    ...(adv && II.rts && II.rts.keys ? II.rts.keys.list(BM.view()).map(c => ({ head: 'Advanced battle: ' + c.head.toLowerCase(), rows: c.rows })).concat([
      { head: 'Camp, sea and storm', rows: [
        ['Enter / Space', 'Step through the camp\'s rite'], ...(_seaShips() ? [] : [['At sea', 'Space speed · R retreat']]), ['In a storm', STORM_KEYS]] }])
    : [{ head: 'Simple battle', rows: [
      ['Enter / Space', 'Step through the camp\'s rite'], ['Space', 'Speed: 1× → 2× → 4×'],
      ['D / B / A', 'Defensive / balanced / aggressive'], ['1', 'Line'], ['4', 'Wedge'], ['2', sig],
      ['R', _seaShips() ? 'Retreat (press twice)' : 'Retreat (press twice; at sea, at once)'], ['In a storm', STORM_KEYS]] }]),
    ...(_seaShips() ? [{ head: 'Sea battle', rows: II.seaBattle.keys }] : []),
  ];
}

II.help = Object.assign(II.help || {}, { topics, keys });
