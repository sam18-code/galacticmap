// Which powers existed when, in canon (C) and Legends (L). Plain script: sets four globals, needs nothing else.
//
// Years are integers: negative = BBY, positive = ABY, 0 = the year of the Battle of Yavin.
// Windows are [from, to], both ends INCLUSIVE, so a handover year (19 BBY, 4 ABY, 130 ABY...) belongs to both powers.
// Suggested tie-break when several non-local, non-minor powers fit a world: take the window that STARTED LATEST.
// Each `re` is tested against ONE affiliation entry as plain text. None has the g flag, so .test() is safe to reuse.
//
// Dates marked "wiki" were seen in the downloaded pages in data\raw. "Uncertain" and "placeholder" mean what they say.
// Everything else is from general knowledge of the timelines and has not been checked against a source.

window.FACTIONS = [
  // ---------- before and around the founding of the Republic ----------
  { id: 'infinite', name: 'Infinite Empire', color: '#b8860b', re: /\binfinite empire\b|^rakatans?$/i,
    // L: wiki has annexations c. 36,453 BBY and activity in 25,793 BBY; the fall is usually given as c. 25,200 BBY.
    // C: the empire is canon but undated. Placeholder: the Legends window.
    C: [[-36453, -25200]], L: [[-36453, -25200]],
    about: 'The slave-holding empire of the Rakata, whose Force-powered technology let them rule much of the galaxy before the Republic. Plague and revolt brought it down.' },
  { id: 'herglic', name: 'Herglic Trade Empire', color: '#5f9ea0', re: /\bherglic trade empire\b/i,
    L: [[-27500, -13000]], // wiki: hyperdrive c. 27,500 BBY, joined the Republic 13,000 BBY
    about: 'A merchant realm built by the whale-like Herglics along their own early hyperspace routes. It eventually joined the Republic.' },
  { id: 'tion', name: 'Tionese states', color: '#d2a679',
    re: /\bkingdom of (?:cron|cadinth|jaminere|barseg|argai)\b|\bxer['’]s empire\b|\blivien league\b|\bthanium worlds\b|\bunion of desevro\b/i,
    // Wiki: Xer's wars 25,150-25,130; Xim absorbs the region from c. 25,126; the cluster joins the Republic by 23,900 BBY.
    // Several short-lived states share this entry, so any one of them may be shown a little too early or too late.
    L: [[-25150, -25126], [-25096, -23900]],
    about: 'The feuding kingdoms and leagues of the Tion Cluster. Xim swallowed them, and after his fall they re-emerged and fought the young Republic.' },
  { id: 'xim', name: "Xim's Empire", color: '#e0c040', re: /\bxim['’]s empire\b/i,
    L: [[-25127, -25096]], // wiki gives the end as both 25,100 and 25,096 BBY
    about: 'The conquests of Xim the Despot, a pirate prince from the Tion Cluster. His war droids were finally beaten by the Hutts and their allies at Vontor.' },
  { id: 'huttempire', name: 'Hutt Empire', color: '#7a8f2a', re: /\bhutt empire\b/i, local: true,
    L: [[-25200, -15000]], // wiki: formed (or soon after) 25,200 BBY; homeworld lost 15,000 BBY. The end of the "empire" as such is uncertain.
    about: 'The Hutts at their height, for a time the strongest government in the galaxy. The loss of their homeworld Varl pushed them to Nal Hutta.' },

  // ---------- the Republic ----------
  { id: 'republic', name: 'Galactic Republic', color: '#f2705f', re: /\bgalactic republic\b(?! \(historical)|(?<!new )\bold republic\b/i,
    // Founding: 25,053 BBY in Legends; c. 25,025 BBY in canon (uncertain: older canon only says "over a thousand generations").
    C: [[-25025, -19]], L: [[-25053, -19]],
    about: 'The democratic union of worlds governed by the Senate on Coruscant and guarded by the Jedi. It lasted some 25 millennia until its last Chancellor made himself Emperor.' },
  { id: 'jedi', name: 'Jedi Order', color: '#7fd4ff', re: /(?<!new )\bjedi order\b|^jedi$/i, minor: true,
    // L start is the usual founding date after the Force Wars; the earlier Je'daii are left out. C start is a placeholder.
    C: [[-25025, -19]], L: [[-25783, -19]],
    about: 'Keepers of the peace who serve the light side of the Force. They held temples and outposts and left government to others.' },

  // ---------- the Sith and their wars ----------
  { id: 'oldsith', name: 'Old Sith Empire', color: '#b5383a', re: /\b(?:old|ancient|adas['’]s) sith empire\b/i,
    L: [[-6900, -5000]], // wiki: founded 6900 BBY. King Adas ruled far earlier (c. 28,000 BBY); his realm is folded in here only roughly.
    about: 'The hidden realm Dark Jedi exiles built among the Sith species around Korriban. It was shattered in the Great Hyperspace War.' },
  { id: 'exarkun', name: "Exar Kun's Sith Empire", color: '#c2452d', re: /\bexar kun['’]s sith empire\b|\bbrotherhood of the sith\b|^krath$/i,
    L: [[-3997, -3996]],
    about: 'The fallen Jedi Exar Kun, the warlord Ulic Qel-Droma, the Krath and their Mandalorian allies. Their war burned out in about a year.' },
  { id: 'neocrusaders', name: 'Mandalorian Neo-Crusaders', color: '#d98c4a', re: /\bmandalorian neo-crusaders\b/i,
    L: [[-3976, -3960]], // wiki
    about: 'The armies of Mandalore the Ultimate, who carved up the Outer Rim before striking the Republic itself. Revan broke them at Malachor V.' },
  { id: 'revan', name: "Revan's Sith Empire", color: '#a83279', re: /\brevan['’]s sith empire\b/i,
    L: [[-3959, -3956]], // wiki
    about: 'Republic war heroes Revan and Malak returned as Sith conquerors, supplied by the ancient Star Forge. Their fall ended the Jedi Civil War.' },
  { id: 'sith', name: 'Sith Empire', color: '#c00036',
    re: /(?<!\bold |\bancient |\badas['’]s |\brevan['’]s |\bkun['’]s |\bkrayt['’]s |\bnew )\bsith empire\b/i,
    // L: the wiki tags the pre-5000 BBY empire separately ("Old Sith Empire"), so the plain name is read as Vitiate's. That was founded in secret c. 4980 BBY
    // and only invaded in 3681 BBY. Its end is unknown: 3620 BBY is a placeholder just past the last dated Old Republic stories.
    // C: undated. Placeholder start; canon puts the last Sith defeat c. 1032 BBY.
    C: [[-5000, -1032]], L: [[-3681, -3620]],
    about: 'The empire of the Sith Lords. In Legends its survivors rebuilt in secret under an undying Emperor and returned to fight the Republic to a standstill.' },
  { id: 'eternal', name: 'Eternal Empire', color: '#ffb000', re: /\beternal (?:empire|alliance)\b/i,
    L: [[-3637, -3629]], // wiki has conquest c. 3636 and the fall as both 3631 and 3630 BBY; the Alliance outlives it a little
    about: 'Zakuul, a Wild Space power whose automated Eternal Fleet forced both the Republic and the Sith to pay tribute. An alliance of its enemies took the throne.' },
  { id: 'newsith', name: 'New Sith', color: '#b5179e', re: /\bnew sith\b/i,
    L: [[-2000, -1010]], // wiki: New Sith Wars 2000-1000 BBY
    about: 'The rival Sith factions of a thousand-year war that reduced the Republic to its core and brought on a dark age.' },
  { id: 'sithlords', name: 'Sith warlord realms', color: '#e07be0', re: /\bdaimanate\b|\bodionate\b|\bchagras hegemony\b|\bbactranate\b|\barkadianate\b|^dyarchy$/i,
    L: [[-1042, -1030]], // wiki dates the Daimanate to 1032 BBY; both ends of this window are rough
    about: 'Small states of feuding Sith Lords, many of one family, in space the Republic had abandoned near the end of the New Sith Wars.' },
  { id: 'brotherhood', name: 'Brotherhood of Darkness', color: '#8a4fff', re: /\bbrotherhood of darkness\b/i,
    L: [[-1010, -1000]], // wiki has conquests in 1003-1002 BBY; the founding year is uncertain
    about: "Lord Kaan's union of Sith who claimed to rule as equals. It destroyed itself with the thought bomb at Ruusan." },

  // ---------- regional powers: they hold their own worlds ahead of galactic governments ----------
  { id: 'hutts', name: 'Hutt Clans', color: '#a4c639', local: true,
    re: /\bhutts?\b(?! empire)|\bkajidics?\b|\b(?:desilijic|besadii|anjiliac|gardulla)\b|\bjabba['’]s criminal empire\b/i,
    // C: far older than the Republic, but undated: placeholder start. How much survived after Jabba is vague.
    // L: Hutt Space was overrun in the Yuuzhan Vong War (c. 26-29 ABY), then recovered.
    C: [[-25000, 35]], L: [[-15000, 25], [30, 138]],
    about: 'Crime families of giant, long-lived gangsters who run Hutt Space from Nal Hutta. Governments come and go and mostly leave them alone.' },
  { id: 'mandalorians', name: 'Mandalorians', color: '#1fd6c1', local: true,
    re: /\bmandalorians?\b(?! neo-crusaders)|\bhouse kryze\b|\bclan ordo\b/i,
    // C: no start date; c. 1050 BBY is roughly Tarre Vizsla's time. The Empire rules Mandalore from 19 BBY. Wiki dates the
    //    liberation to 9 ABY, though other timelines imply c. 11 ABY. The end is simply the end of the sequel era.
    // L: Mandalore settled c. 7000 BBY. Gap = Imperial garrison; its end is uncertain.
    C: [[-1050, -19], [9, 35]], L: [[-7000, -19], [5, 138]],
    about: 'A warrior culture of clans bound by creed rather than species, centred on Mandalore.' },
  { id: 'chiss', name: 'Chiss Ascendancy', color: '#4d7cff', local: true,
    re: /\bchiss (?:ascendancy|expansionary)\b|\b(?:mitth|chaf) family\b|\bhouse (?:nuruodo|sabosen|csapla)\b/i,
    // Active c. 5000 BBY (wiki). Older in both continuities, start unknown.
    C: [[-5000, 35]], L: [[-5000, 138]],
    about: 'The disciplined, secretive state of the blue-skinned Chiss in the Unknown Regions, run by its ruling families from Csilla.' },
  { id: 'centrality', name: 'Centrality', color: '#c9b458', local: true, re: /\bcentrality\b/i,
    L: [[-3350, 4]], // wiki: established 3350 BBY; the end is a placeholder
    about: 'A loose, inward-looking league of trading worlds at the edge of the Outer Rim that kept its distance from the great governments.' },
  { id: 'hapes', name: 'Hapes Consortium', color: '#ff8fc7', local: true, re: /\bhapes consortium\b|^lorell raiders$/i,
    L: [[-4050, 138]], // founding given as c. 4050 BBY; one downloaded page calls it "newly created" c. 3100 BBY, when its borders closed
    about: 'A wealthy, closed cluster of worlds ruled by a Queen Mother since its women overthrew the Lorell Raiders.' },
  { id: 'senex', name: 'Ancient Houses', color: '#b39ddb', local: true,
    re: /\bancient houses\b|\bhouse (?:vandron|viholn|garonnin|petro|picutorion|sreethyn|elegin|kassido)\b/i,
    L: [[-1000, 138]], // wiki: settled c. 1000 BBY, still ruling in 43 ABY; the end is a placeholder
    about: 'The slave-keeping noble families of the Senex and Juvex sectors, who shut the wider galaxy out of their affairs.' },
  { id: 'corporate', name: 'Corporate Sector', color: '#c77d3a', local: true, re: /\bcorporate sector\b/i,
    // L: founding c. 490 BBY; wiki has CSA activity in 405 BBY. C: wiki has a CSA by 132 BBY and still active in 21 ABY.
    C: [[-132, 35]], L: [[-490, 138]],
    about: 'A region of the Outer Rim handed over to big business, where one company-run authority is government, employer and police.' },
  { id: 'zygerria', name: 'Zygerrian Slave Empire', color: '#c98a5a', minor: true, re: /\bzygerrian slave\b/i,
    C: [[-22, -19]], L: [[-22, -19]], // the revival only; the older empire the Jedi broke up is undated
    about: 'Slavers whose old empire was dismantled by the Jedi. They tried to rebuild it under Separatist protection during the Clone Wars.' },
  { id: 'hand', name: 'Empire of the Hand', color: '#3f5fb0', local: true, re: /\bempire of the hand\b/i,
    L: [[0, 28]], // both ends uncertain; it was well established by 19 ABY
    about: 'The state Thrawn built in the Unknown Regions, garrisoned by Imperials and Chiss, to face threats beyond the known galaxy.' },

  // ---------- Clone Wars ----------
  { id: 'cis', name: 'Confederacy of Independent Systems', color: '#4a90d9', re: /\bconfederacy of independ[ea]nt systems\b|^separatists?(?: alliance)?$/i,
    C: [[-24, -19]], L: [[-24, -19]], // the movement begins in 24 BBY; the formal Confederacy and open war date from 22 BBY
    about: "Count Dooku's breakaway union of disaffected worlds and trade guilds, fighting with droid armies. Both sides were being steered by Darth Sidious." },
  { id: 'guilds', name: 'Trade guilds', color: '#78909c', minor: true,
    re: /\btrade federation\b(?! of planets)|\btechno union\b|\bcommerce guild\b|\bcorporate alliance\b|\bbanking clan\b/i,
    C: [[-350, -19]], L: [[-350, -19]], // c. 350 BBY is the Trade Federation's Legends founding, used here for all of them
    about: 'The Trade Federation, Techno Union, Banking Clan and their peers: companies with Senate seats and private armies.' },
  { id: 'holdouts', name: 'Separatist holdouts', color: '#5b7fa8', minor: true, re: /\bseparatist holdouts\b/i,
    C: [[-19, -14]], L: [[-19, 0]], // both ends are rough
    about: 'Droid garrisons and leaders who fought on after the Confederacy was shut down.' },
  { id: 'syndicates', name: 'Crime syndicates', color: '#a1887f', minor: true,
    re: /\bpyke syndicate\b|\bblack sun\b|\bcrimson dawn\b|\bshadow collective\b|\bzann consortium\b|\btenloss syndicate\b/i,
    C: [[-232, 14]], L: [[-1000, 44]], // very rough: several gangs with different lifespans
    about: 'Black Sun, the Pykes, Crimson Dawn and other gangs whose reach crosses borders, though they rarely govern.' },

  // ---------- Empire and rebellion ----------
  { id: 'empire', name: 'Galactic Empire', color: '#aeb8c4', re: /(?<!krayt['’]s )\bgalactic empire\b(?! \(rumou?red\))/i,
    // C ends with the peace signed after Jakku (5 ABY). L: central rule crumbles from 4 ABY; the Remnant takes over in 12 ABY.
    C: [[-19, 5]], L: [[-19, 12]],
    about: "Palpatine's military dictatorship, raised on the ruins of the Republic and held together by fear, stormtroopers and the promise of the Death Star." },
  { id: 'rebels', name: 'Rebel Alliance', color: '#ff6f3c', minor: true, re: /\balliance to restore the republic\b(?! \(suspected\))|\brebel alliance\b/i,
    C: [[-2, 4]], L: [[-2, 4]],
    about: 'Scattered resistance cells united to overthrow the Emperor and bring back the Republic. It ran on hidden bases rather than territory.' },
  { id: 'freeplanets', name: 'Alliance of Free Planets', color: '#ff9e6b', re: /\balliance of free planets\b/i,
    L: [[4, 4]], // wiki: 4 ABY only
    about: "The Rebel Alliance's short-lived government in the weeks after Endor, soon replaced by the New Republic." },
  { id: 'pentastar', name: 'Pentastar Alignment', color: '#6d8b74', re: /\bpentastar alignment\b/i,
    L: [[4, 12]], // wiki, though one page says 6-11 ABY
    about: "Grand Moff Ardus Kaine's orderly Imperial splinter state in the northern Outer Rim." },
  { id: 'zsinj', name: "Zsinj's Empire", color: '#e3b7b7', re: /\bzsinj['’]s empire\b/i,
    L: [[5, 8]], // start uncertain; he was the leading warlord by 7 ABY and died in 8 ABY
    about: 'The largest of the warlord realms, ruled by the jovial and ruthless Zsinj until Han Solo killed him over Dathomir.' },
  { id: 'warlords', name: 'Imperial warlords', color: '#8f6a5a',
    re: /\bgreater maldrood\b|\beriadu authority\b|\bciutric hegemony\b|\bteradoc union\b|\bunited warlord fleets\b|^sander delvardus$/i,
    // Rough umbrella: the Eriadu Authority fell in 5 ABY and the Ciutric Hegemony in 9 ABY (wiki has Maldrood at 4-8 ABY).
    L: [[4, 12]],
    about: 'Moffs and admirals who carved private realms out of the dying Empire and fought each other as much as the New Republic.' },
  { id: 'thrawn', name: "Thrawn's confederation", color: '#5fb4ff', re: /\bthrawn['’]s confederation\b/i,
    L: [[9, 10]], // wiki
    about: 'The Imperial territories that rallied to Grand Admiral Thrawn for the campaign that nearly reversed the Civil War.' },
  { id: 'darkempire', name: 'Dark Empire', color: '#7e57c2', re: /\bdark empire\b/i,
    L: [[10, 11]],
    about: 'The Empire of the reborn Palpatine, who returned in a cloned body from the Deep Core world of Byss.' },
  { id: 'reborn', name: 'Empire Reborn', color: '#ab6fd6', re: /\bempire reborn\b|\bdisciples of ragnos\b/i,
    L: [[12, 14]], // wiki; an unrelated Empire Reborn under Hethrir (14 ABY) shares the name
    about: 'Dark side movements that tried to raise an army of artificially empowered warriors and revive the Empire around them.' },
  { id: 'remnant', name: 'Imperial Remnant', color: '#4f76a3', re: /\bimperial remnant\b/i,
    // C: several unrelated splinters share the name; Adelhard's dates from 4 ABY, and wiki has one still active c. 14 ABY.
    // L: united in 12 ABY, peace in 19 ABY. When it became the Fel Empire is uncertain.
    C: [[4, 14]], L: [[12, 44]],
    about: 'What was left of the Empire. In Legends Admiral Pellaeon turned it into a stable state that made peace; in canon it was a scatter of warlords.' },
  { id: 'newrepublic', name: 'New Republic', color: '#f4a02a', re: /\bnew republic\b/i,
    // C: ends with the Hosnian system in 34 ABY. L: reorganised as the Galactic Alliance in 28 ABY.
    C: [[4, 34]], L: [[4, 28]],
    about: 'The democracy the Rebels built after Endor. Its distrust of central power and large fleets left it badly exposed.' },

  // ---------- sequel era (canon) ----------
  { id: 'firstorder', name: 'First Order', color: '#ff2d2d', re: /\bfirst order\b/i,
    C: [[29, 35]], // open secession c. 29 ABY; conquest only in 34-35. A few worlds had a hidden presence earlier.
    about: 'An Imperial revival armed in secret beyond the frontier. It destroyed the New Republic government in one strike and overran much of the galaxy.' },
  { id: 'resistance', name: 'Resistance', color: '#ffd166', minor: true, re: /^(?:the )?resistance\b/i,
    C: [[28, 35]], // founded c. 28-29 ABY
    about: "Leia Organa's private army, formed when the Senate would not take the First Order seriously." },
  { id: 'sitheternal', name: 'Sith Eternal', color: '#9148d8', local: true, re: /\bsith eternal\b/i,
    C: [[4, 35]], // cult of unknown age; the start is when Exegol becomes the refuge of the returned Palpatine
    about: 'The cult on hidden Exegol that kept Palpatine alive and built him a fleet of planet-killing warships.' },
  { id: 'nihil', name: 'Nihil', color: '#00c2d1', re: /\bnihil\b/i,
    C: [[-230, -229]], // raiders before that; they hold territory (the Occlusion Zone) only after Starlight Beacon falls
    about: 'Outer Rim marauders of the High Republic era. After wrecking Starlight Beacon they walled off a whole region behind the Stormwall.' },

  // ---------- after the Civil War (Legends) ----------
  { id: 'newjedi', name: 'New Jedi Order', color: '#a5f3fc', minor: true, re: /\bnew jedi order\b/i,
    L: [[11, 138]],
    about: "Luke Skywalker's rebuilt Jedi Order, begun with an academy on Yavin 4." },
  { id: 'vong', name: 'Yuuzhan Vong', color: '#39d353', re: /\byuuzhan vong\b|\bpraetorite vong\b/i,
    L: [[25, 29]], // wiki
    about: 'Invaders from another galaxy who use only living technology and cannot be sensed in the Force. They remade the worlds they conquered.' },
  { id: 'alliance', name: 'Galactic Alliance', color: '#ffe14d',
    re: /\bgalactic federation of free alliances\b|\bgalactic alliance\b(?! remnant| \(as memorial\))/i,
    L: [[28, 130]],
    about: 'The more tightly run successor to the New Republic, forged during the war with the Yuuzhan Vong.' },
  { id: 'confederation', name: 'Confederation', color: '#3fa7a0', re: /^(?:the )?confederation\b|\bfive worlds\b/i,
    L: [[39, 41]], // wiki: the Five Worlds bloc is named in 39, the Confederation is formed in 40 ABY
    about: 'Corellia and the worlds that joined it in leaving the Galactic Alliance, setting off the Second Galactic Civil War.' },
  { id: 'fel', name: 'Fel Empire', color: '#90a4d4', re: /\bfel empire\b/i,
    L: [[45, 130]], // start uncertain: placeholder straight after the Remnant. Firmly attested only by the 127-130 ABY war.
    about: 'The Remnant reborn as a hereditary monarchy under the Fel family, protected by its own grey-sided Imperial Knights.' },
  { id: 'krayt', name: "Darth Krayt's Empire", color: '#e6005c', re: /\bkrayt['’]s (?:galactic|sith) empire\b|\bone sith\b/i,
    L: [[130, 138]],
    about: 'The Empire after Darth Krayt and his One Sith seized the throne from Roan Fel and scattered the Jedi again.' },
  { id: 'exile', name: 'Empire-in-exile', color: '#dbe2ff', re: /\bempire-in-exile\b/i,
    L: [[130, 138]], // wiki places it by 137 ABY
    about: 'Imperials who stayed loyal to the deposed Emperor Roan Fel and fought Krayt from Bastion.' },
  { id: 'garemnant', name: 'Galactic Alliance Remnant', color: '#d9c65a', re: /\bgalactic alliance remnant\b/i,
    L: [[130, 138]], // wiki places it by 137 ABY
    about: "Admiral Gar Stazi's surviving Alliance fleet and the worlds that sheltered it." },
  { id: 'triumvirate', name: 'Galactic Federation Triumvirate', color: '#8be08b', re: /\bgalactic federation triumvirate\b/i,
    L: [[138, 140]], // wiki has it in 138 ABY; the end is a placeholder, as the stories stop there
    about: 'The shared government of Alliance, Empire and Jedi set up once Krayt was defeated.' }
];

// Rough year the Republic reached each region: Deep Core, Core Worlds, Colonies, Inner Rim, Expansion Region, Mid Rim,
// Outer Rim, Wild Space, Unknown Regions. Only the order is well founded. All but the Core are estimates to the nearest
// millennium or worse. The Deep Core is late because its crowded stars made it so hard to chart. The Republic never
// really governed Wild Space or the Unknown Regions; those two figures are placeholders for its latest scouting.
window.REPUBLIC_REACH = [-5500, -25053, -24500, -23000, -20000, -15000, -8000, -1000, -500];

window.ERAS = [
  { n: 'Infinite Empire', y: -30000, m: 'L', about: 'The Rakata rule by slavery and the dark side, long before there is a Republic.' },
  { n: 'Xim the Despot', y: -25110, m: 'L', about: 'With the Rakata gone, a warlord from the Tion Cluster and the Hutts compete for the frontier.' },
  { n: 'Early Republic', y: -24000, about: 'The Core Worlds have united and begin pushing outward along the first safe hyperspace lanes.' },
  { n: 'Great Hyperspace War', y: -5000, m: 'L', about: 'Two explorers stumble on the hidden Sith Empire, and it follows them home.' },
  { n: 'Mandalorian Wars', y: -3962, m: 'L', about: 'Mandalorian armies tear into the Republic while the Jedi Council hesitates.' },
  { n: 'Jedi Civil War', y: -3957, m: 'L', about: 'Revan and Malak come back from victory as Sith and turn on the Republic.' },
  { n: 'The Old Republic', y: -3660, m: 'L', about: 'The returned Sith Empire and the Republic fight for control of the galaxy.' },
  { n: 'Eternal Empire', y: -3634, m: 'L', about: 'Zakuul humbles both great powers and demands tribute.' },
  { n: 'New Sith Wars', y: -1002, m: 'L', about: 'A thousand years of war with the Sith nears its end at Ruusan.' },
  { n: 'High Republic', y: -230, m: 'C', about: 'A confident Republic expands into the Outer Rim and collides with the Nihil.' },
  { n: 'Fall of the Republic', y: -32, about: 'Corruption, trade disputes and a hidden Sith Lord hollow out the Senate.' },
  { n: 'Clone Wars', y: -20, about: 'Clone and droid armies fight across the galaxy for three years.' },
  { n: 'Reign of the Empire', y: -10, about: 'The Empire stands almost unchallenged as resistance slowly gathers.' },
  { n: 'Galactic Civil War', y: 2, about: 'After Yavin the Rebel Alliance is hunted from base to base.' },
  { n: 'Warlords and Thrawn', y: 9, m: 'L', about: 'The New Republic holds Coruscant while the last Grand Admiral rallies the Empire.' },
  { n: 'New Republic', y: 9, m: 'C', about: 'A thinly stretched New Republic overlooks the Imperial remnants on its frontier.' },
  { n: 'Yuuzhan Vong War', y: 27, m: 'L', about: 'Extragalactic invaders take world after world, and finally Coruscant.' },
  { n: 'First Order War', y: 34, m: 'C', about: 'The Hosnian system is destroyed and the First Order sweeps inward.' },
  { n: 'Second Civil War', y: 40, m: 'L', about: 'Corellia leads a revolt against the Galactic Alliance, and a Solo turns to the dark side.' },
  { n: 'Legacy', y: 137, m: 'L', about: "Darth Krayt holds the throne, and Fel loyalists, Alliance survivors and Jedi all want him off it." }
];

window.EVENTS = [
  // ---------- ancient history ----------
  { y: -36453, c: 'L', t: 'The Rakata expand', d: 'The Infinite Empire annexes worlds across the galaxy, and Force-users gather on Tython in the same age.' },
  { y: -30000, c: 'L', t: 'The Star Forge is built', d: 'Enslaved peoples build the Rakata a vast dark side factory that draws its power from a star.' },
  { y: -25200, c: 'L', t: 'The Infinite Empire collapses', d: 'Plague and slave revolts end Rakatan rule and leave their hyperdrive technology for others to copy.' },
  { y: -25100, c: 'L', t: 'Xim falls at Vontor', d: "The Hutts and their new allies destroy Xim the Despot's war droids in the third battle over Vontor." }, // 25,096 in some sources
  { y: -25053, c: 'L', t: 'The Galactic Republic is founded', d: 'The Core Worlds sign a constitution and form a common government on Coruscant.' },
  { y: -25025, c: 'C', t: 'The Galactic Republic is founded', d: 'Core systems unite under a Senate that will last a thousand generations.' }, // approximate
  { y: -24000, c: 'L', t: 'The Tionese War begins', d: 'War fleets from the Tion Cluster sweep down the Perlemian route against the young Republic.' },
  { y: -17018, c: 'L', t: 'First Alsakan Conflict', d: 'Alsakan challenges Coruscant for leadership of the Republic, the first of many such wars.' },
  { y: -15000, c: 'L', t: 'The Hutts lose Varl', d: 'With their homeworld ruined, the Hutts resettle on Nal Hutta.' },
  { y: -11987, c: 'L', t: 'The Pius Dea take power', d: 'A human-supremacist faith captures the Republic and begins centuries of crusades against alien peoples.' }, // sources vary by some decades
  { y: -7003, c: 'L', t: 'The Hundred-Year Darkness begins', d: 'Jedi who twist living things with the dark side break from the Order and go to war with it.' },
  { y: -6900, c: 'L', t: 'The Sith Empire is born', d: 'Exiled Dark Jedi land on Korriban and make themselves lords of the Sith species.' },
  { y: -5000, c: 'L', t: 'Great Hyperspace War', d: 'Naga Sadow invades the Republic, is beaten back, and the old Sith Empire is destroyed.' },
  { y: -3996, c: 'L', t: 'The Great Sith War ends', d: 'Exar Kun is trapped on Yavin 4 after his forces lay waste to the Jedi library world of Ossus.' },
  { y: -3976, c: 'L', t: 'The Mandalorians march', d: 'Mandalore the Ultimate starts conquering worlds just outside Republic space.' },
  { y: -3963, c: 'L', t: 'The Mandalorians invade the Republic', d: 'The Neo-Crusaders strike on several fronts at once, and Revan leads Jedi volunteers to war.' },
  { y: -3960, c: 'L', t: 'Malachor V', d: 'A superweapon crushes both fleets over Malachor and ends the Mandalorian Wars.' },
  { y: -3959, c: 'L', t: 'The Jedi Civil War begins', d: 'Revan and Malak return as Sith Lords at the head of a new empire.' },
  { y: -3956, c: 'L', t: 'The Star Forge is destroyed', d: 'A redeemed Revan kills Malak, and the Republic fleet brings down the Star Forge.' },
  { y: -3951, c: 'L', t: 'The Sith Triumvirate falls', d: 'The Jedi Exile defeats the hidden Sith who had nearly wiped out the Order.' },
  { y: -3681, c: 'L', t: 'The Sith Empire returns', d: 'After thirteen centuries in hiding, a Sith armada retakes Korriban and opens the Great Galactic War.' },
  { y: -3653, c: 'L', t: 'The Sacking of Coruscant', d: 'Sith forces ruin the Jedi Temple and make the Republic sign the Treaty of Coruscant.' },
  { y: -3636, c: 'L', t: 'The Eternal Empire conquers', d: "Zakuul's droid fleet overwhelms the Republic and the Sith within months." },
  { y: -3630, c: 'L', t: 'The Eternal Throne changes hands', d: 'An alliance of outcasts from both sides breaks the Eternal Empire.' }, // 3631 in some sources
  { y: -2000, c: 'L', t: 'The New Sith Wars begin', d: 'A fallen Jedi Master declares himself a Sith Lord and starts a thousand years of conflict.' },
  { y: -1032, c: 'C', t: 'The Sith are thought destroyed', d: 'The Jedi win their long war with the Sith, but Darth Bane survives and hides his order behind the Rule of Two.' }, // approximate
  { y: -1000, c: 'L', t: 'Ruusan', d: "Kaan's thought bomb kills the Brotherhood of Darkness, and Darth Bane starts again with a single apprentice." },
  { y: -490, c: 'L', t: 'The Corporate Sector is chartered', d: 'The Republic gives a stretch of the Outer Rim to business interests to develop as they please.' }, // approximate

  // ---------- High Republic to the Clone Wars ----------
  { y: -382, c: 'C', t: 'Battle of Jedha and the Night of Sorrow', d: 'War spills onto the holy moon of Jedha, and the Path of the Open Hand meets its end on Dalna.' },
  { y: -232, c: 'C', t: 'The Great Hyperspace Disaster', d: 'A ship breaks apart in hyperspace, showering systems with debris and bringing the Nihil to light.' },
  { y: -230, c: 'C', t: 'Starlight Beacon falls', d: "The Nihil bring down the Republic's proudest space station and seal off part of the Outer Rim." },
  { y: -229, c: 'C', t: 'The Stormwall comes down', d: 'Jedi and Republic forces break the barrier around Nihil space and end the occupation.' }, // year approximate
  { y: -132, c: 'C', t: 'Murders among the Jedi', d: 'A Sith and an acolyte kill several Jedi, and the Order hides the truth from the Senate.' },
  { y: -44, c: 'L', t: 'Stark Hyperspace War', d: 'A pirate cartel exploits a bacta shortage and ambushes the Republic force sent to talk.' },
  { y: -32, c: 'B', t: 'Battle of Naboo', d: 'A blockade by the Trade Federation ends in defeat, exposes a living Sith and lifts Palpatine to Chancellor.' },
  { y: -27, c: 'L', t: 'Outbound Flight is lost', d: 'A Jedi mission to another galaxy is destroyed at the edge of Chiss space.' },
  { y: -24, c: 'B', t: 'The Separatist Crisis', d: 'Count Dooku calls on dissatisfied systems to leave the Republic, and thousands listen.' },
  { y: -22, c: 'B', t: 'The Clone Wars begin', d: 'Clone troops see their first battle on Geonosis as the Republic and the Confederacy go to open war.' },
  { y: -22, c: 'C', t: 'Christophsis and Ryloth', d: 'The Republic breaks one Separatist blockade after another in the first months of the war.' },
  { y: -22, c: 'L', t: 'Battle of Muunilinst', d: 'Obi-Wan Kenobi leads the attack on the Banking Clan world and its bounty hunter general, Durge.' },
  { y: -21, c: 'C', t: 'Second Battle of Geonosis', d: 'The Republic returns to Geonosis to shut down its rebuilt droid foundries.' },
  { y: -21, c: 'L', t: 'Battle of Jabiim', d: 'A rain-soaked campaign costs the Republic dearly and ends in retreat.' },
  { y: -20, c: 'C', t: 'Umbara and Onderon', d: 'Clones uncover a traitorous Jedi general on Umbara, and rebels win back Onderon.' },
  { y: -20, c: 'L', t: "Operation Durge's Lance", d: 'A Separatist drive down the Corellian Trade Spine takes Duro and threatens the Core.' }, // year approximate: 20 or early 19 BBY
  { y: -19, c: 'C', t: 'Siege of Mandalore', d: "Ahsoka Tano and Bo-Katan Kryze topple Maul's regime in the last days of the war." },
  { y: -19, c: 'L', t: 'Outer Rim Sieges', d: 'The Republic spreads its Jedi across long sieges on the Rim, far from Coruscant.' },
  { y: -19, c: 'B', t: 'Battle of Coruscant', d: 'General Grievous raids the capital and seizes the Chancellor, and Count Dooku dies in the rescue.' },
  { y: -19, c: 'B', t: 'Order 66 and the Empire', d: 'The clones turn on the Jedi, and Palpatine proclaims himself Emperor.' },

  // ---------- Empire ----------
  { y: -10, c: 'C', t: 'Corellia to Kessel', d: 'Han Solo leaves the Imperial army, meets Chewbacca and makes his name on the Kessel Run.' },
  { y: -9, c: 'C', t: 'Obi-Wan leaves Tatooine', d: 'Kenobi comes out of hiding to rescue young Leia Organa and faces Darth Vader again.' },
  { y: -5, c: 'C', t: 'Sparks of rebellion', d: 'A payroll heist on Aldhani and an uprising on Ferrix show the Empire can be hurt.' },
  { y: -2, c: 'C', t: 'Ghorman and the Declaration', d: 'After the Ghorman Massacre, Mon Mothma denounces the Emperor and the rebel cells unite.' },
  { y: -2, c: 'L', t: 'The Corellian Treaty', d: 'Bail Organa, Garm Bel Iblis and Mon Mothma join their movements into the Rebel Alliance.' },
  { y: 0, c: 'C', t: 'Battle of Scarif', d: 'Rogue One dies stealing the Death Star plans as the Rebel fleet fights overhead.' }, // days before Yavin
  { y: 0, c: 'B', t: 'Battle of Yavin', d: 'Alderaan is destroyed, and Luke Skywalker answers by destroying the Death Star.' },
  { y: 3, c: 'B', t: 'Battle of Hoth', d: 'Vader overruns Echo Base, and the hunt for the Falcon ends in Cloud City.' },
  { y: 4, c: 'B', t: 'Battle of Endor', d: 'The second Death Star is destroyed, the Emperor falls and Anakin Skywalker is redeemed.' },

  // ---------- after Endor: canon ----------
  { y: 4, c: 'C', t: 'Operation Cinder', d: "Palpatine's posthumous orders turn the Imperial fleet against its own worlds." },
  { y: 5, c: 'C', t: 'Battle of Jakku', d: 'The last great Imperial fleet is beaten over a desert world, and a peace is signed.' },
  { y: 9, c: 'C', t: 'Mandalore is retaken', d: 'The scattered clans reunite and drive Moff Gideon from their homeworld.' }, // 9 ABY per the wiki; c. 11 in other reckonings
  { y: 28, c: 'C', t: "Luke's temple burns", d: 'Ben Solo turns to Snoke as Kylo Ren, and Luke Skywalker disappears.' },
  { y: 34, c: 'C', t: 'Hosnian Prime is destroyed', d: 'Starkiller Base wipes out the New Republic government in one shot, and the Resistance destroys the base.' },
  { y: 34, c: 'C', t: 'Battle of Crait', d: 'Luke Skywalker faces the First Order alone so that the last of the Resistance can escape.' },
  { y: 35, c: 'C', t: 'Battle of Exegol', d: 'A fleet of volunteers defeats the Final Order, and Rey ends the reborn Emperor.' },

  // ---------- after Endor: Legends ----------
  { y: 4, c: 'L', t: 'Truce at Bakura', d: 'Rebels and Imperials fight side by side against the invading Ssi-ruuk.' },
  { y: 6, c: 'L', t: 'The New Republic takes Coruscant', d: 'Rogue Squadron opens the way to the capital, where Isard has left behind a plague.' }, // 6 or 7 ABY
  { y: 8, c: 'L', t: 'Zsinj is killed', d: 'The strongest warlord dies over Dathomir, and his realm is picked apart.' },
  { y: 9, c: 'L', t: "Thrawn's campaign", d: 'Grand Admiral Thrawn comes close to breaking the New Republic before he is murdered at Bilbringi.' },
  { y: 10, c: 'L', t: 'The Emperor reborn', d: 'Palpatine returns in a clone body, retakes Coruscant and unleashes the World Devastators.' },
  { y: 11, c: 'L', t: 'The Jedi academy opens', d: 'Luke Skywalker begins training a new generation of Jedi on Yavin 4.' },
  { y: 12, c: 'L', t: 'The Remnant unites', d: 'Admiral Daala kills the quarrelling warlords, and Gilad Pellaeon inherits what is left.' },
  { y: 17, c: 'L', t: 'Black Fleet Crisis', d: 'The Yevetha use captured Star Destroyers to massacre their neighbours in the Koornacht Cluster.' }, // begins in 16 ABY
  { y: 18, c: 'L', t: 'Corellian insurrection', d: 'Plotters seize Centerpoint Station and use it to threaten whole star systems.' },
  { y: 19, c: 'L', t: 'The Civil War ends', d: 'Pellaeon and President Gavrisom sign a peace between the Imperial Remnant and the New Republic.' },
  { y: 25, c: 'L', t: 'The Yuuzhan Vong invade', d: 'Living warships strike from outside the galaxy, Chewbacca dies at Sernpidal and Ithor is laid waste.' },
  { y: 26, c: 'L', t: 'The fall of Duro', d: 'The invaders take the refugee haven of Duro and demand that the galaxy hand over its Jedi.' },
  { y: 27, c: 'L', t: 'Coruscant falls', d: 'After a costly Jedi raid on Myrkr, the Yuuzhan Vong take the capital and begin to reshape it.' },
  { y: 28, c: 'L', t: 'Ebaq 9 and the Galactic Alliance', d: 'A trap at Ebaq turns the war, and the New Republic is remade as the Galactic Alliance.' },
  { y: 29, c: 'L', t: 'The Yuuzhan Vong surrender', d: 'Coruscant is retaken, and the defeated invaders settle on the living world of Zonama Sekot.' },
  { y: 36, c: 'L', t: 'The Swarm War', d: 'A border quarrel between the Chiss and the Killik Colony grows into open war.' }, // 35-36 ABY
  { y: 40, c: 'L', t: 'Second Galactic Civil War', d: 'Corellia breaks with the Galactic Alliance, and Jacen Solo starts down the path to Darth Caedus.' },
  { y: 41, c: 'L', t: 'Darth Caedus dies', d: 'Jaina Solo kills her twin brother, and the war comes to an end.' },
  { y: 44, c: 'L', t: 'Abeloth is defeated', d: 'Jedi and Sith fight an ancient being of chaos that has reached Coruscant.' }, // 43-44 ABY
  { y: 127, c: 'L', t: 'The Sith-Imperial War', d: 'A sabotaged effort to heal Yuuzhan Vong worlds sets the Empire on the Galactic Alliance.' },
  { y: 130, c: 'L', t: 'Darth Krayt takes the throne', d: 'The Alliance surrenders, the Jedi are massacred on Ossus and Roan Fel loses his crown to the Sith.' },
  { y: 137, c: 'L', t: 'Cade Skywalker returns', d: "Luke's reluctant descendant is pulled back into the struggle while Fel's exiles court the Alliance fleet." },
  { y: 138, c: 'L', t: "The end of Krayt's Empire", d: 'Jedi, Alliance and Imperial exiles retake Coruscant and agree to rule together.' }
];

// Written by theme above; served in date order.
window.EVENTS.sort(function (a, b) { return a.y - b.y; });
