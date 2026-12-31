// ─────────────────────────────────────────────────────────────────────────────
// data-events-history.js — the historical events (docs/features/Implemented/historical-events.md): each people's eight moments
// of its history, tied to places, as history beats (events-beats.js), with their follow-ups and their goals'
// endings. BAKED by scripts/bake-history-events.js from the designs (docs/mockups/historical-events/): never edit
// it by hand. Pure data. Peoples so far: rome, carthage, gaul, egypt, macedon, parthia, pontic.
// ─────────────────────────────────────────────────────────────────────────────
const EVENT_HISTORY_RECORDS = [
 {
  "id": "he_rm_viriathus_goal1_done",
  "of": "he_rm_viriathus",
  "art": {
   "level": 2,
   "of": "he_rm_viriathus"
  },
  "weight": 0,
  "tone": "good",
  "factions": [
   "rome"
  ],
  "place": "in:lusitania",
  "base": {
   "eyebrow": "The praetor of Lusitania",
   "title": "The Hills Go Quiet",
   "latin": "Viriathus",
   "body": "Viriathus’s band is broken, and the shepherd himself lies dead in the rocks above {city}. The tribes have stopped calling anyone king, for now.",
   "fx": {
    "blocs": {
     "optimates": 6,
     "populares": 2
    },
    "resist": {
     "n": -30,
     "lasting": -20,
     "at": "province"
    }
   }
  }
 },
 {
  "id": "he_rm_viriathus_goal1_failed",
  "of": "he_rm_viriathus",
  "art": {
   "level": 2,
   "of": "he_rm_viriathus"
  },
  "weight": 0,
  "tone": "bad",
  "factions": [
   "rome"
  ],
  "place": "in:lusitania",
  "base": {
   "eyebrow": "The praetor of Lusitania",
   "title": "The Shepherd Wins Again",
   "latin": "Viriathus",
   "body": "Six months in the hills, and the legion has nothing to show but its dead. Viriathus’s men have gone home to their villages with your baggage, and every tribe in {province} has heard how it went.",
   "fx": {
    "we": 4,
    "blocs": {
     "optimates": -4
    },
    "resist": {
     "n": 20,
     "at": "province"
    }
   }
  }
 },
 {
  "id": "he_rm_viriathus",
  "art": {
   "level": 2
  },
  "factions": [
   "rome"
  ],
  "prio": 2,
  "weight": 0,
  "tone": "",
  "place": "in:lusitania",
  "beat": {
   "holdsProvince": "lusitania"
  },
  "history": "In 150 BC the governor Galba promised land to Lusitanian tribes who laid down their arms, then had them surrounded and killed. One who escaped was a shepherd, Viriathus. For eight years he beat army after army from the hills. In 140 BC he trapped a consul’s army and, rather than destroy it, made peace: Rome named him a friend of the Roman people. The next year the new consul, Caepio, had the Senate let him break the treaty, and bribed Audax, Ditalcus and Minurus, three of Viriathus’s companions, to kill him in his sleep. When they came for their pay they were told Rome did not reward men who killed their own commander. (Appian, The Wars in Spain 60–75)",
  "base": {
   "eyebrow": "The praetor of Lusitania",
   "title": "Viriathus",
   "latin": "The Shepherd’s War",
   "body": "For a year a shepherd from the hills above {city} has made a fool of your praetor. Viriathus falls on the supply columns, vanishes into country no Roman map shows, and comes back where no one expects him. The tribes have begun to call him their king. Last night three of his own companions, Audax, Ditalcus and Minurus, came to the praetor’s tent and asked what Rome pays for a man who does not wake up.",
   "choices": [
    {
     "label": "Make peace, and name him a friend of the Roman people",
     "tone": "",
     "blocs": {
      "optimates": -8,
      "populares": 3
     },
     "resist": {
      "lasting": -20,
      "at": "province"
     },
     "then": {
      "id": "he_rm_viriathus_treaty",
      "in": [
       4,
       8
      ]
     },
     "preview": "\"A treaty with a shepherd. The Senate calls it a disgrace. The hills go quiet.\""
    },
    {
     "label": "Pay his three companions",
     "tone": "",
     "cost": {
      "turns": 0.3
     },
     "blocs": {
      "pontifices": -6,
      "optimates": 2
     },
     "resist": {
      "n": -15,
      "at": "province"
     },
     "loyalty": -5,
     "preview": "\"He dies in his sleep. Pay them, then tell them Rome does not reward traitors.\""
    },
    {
     "label": "Hunt him through the hills",
     "tone": "bad",
     "we": 2,
     "host": {
      "who": "Viriathus’s band",
      "at": "province",
      "leader": "Viriathus",
      "each": 3,
      "min": 4,
      "max": 10
     },
     "charge": "he_rm_viriathus_goal1",
     "preview": "\"A legion into country it doesn’t know, after a man who does.\""
    }
   ]
  }
 },
 {
  "id": "he_rm_viriathus_treaty",
  "of": "he_rm_viriathus",
  "art": {
   "level": 2,
   "of": "he_rm_viriathus"
  },
  "weight": 0,
  "tone": "",
  "factions": [
   "rome"
  ],
  "place": "in:lusitania",
  "still": {
   "holdsProvince": "lusitania"
  },
  "base": {
   "eyebrow": "The Senate",
   "title": "Foedus Ruptum",
   "latin": "The Treaty Broken",
   "body": "The consul who takes over {province} this year has written to the Senate: a treaty with a bandit is no treaty, and he asks leave to break it. The Optimates have the votes. In the hills, the tribes have not forgotten what happened to the last Lusitanians who trusted a Roman promise.",
   "choices": [
    {
     "label": "Rome keeps its word",
     "tone": "",
     "blocs": {
      "optimates": -6,
      "pontifices": 4
     },
     "loyalty": 5,
     "preview": "\"A shepherd is a friend of the Roman people, because the Roman people said so.\""
    },
    {
     "label": "Let the consul break it",
     "tone": "bad",
     "we": 2,
     "blocs": {
      "optimates": 6,
      "pontifices": -4
     },
     "resist": {
      "lasting": 25,
      "at": "province"
     },
     "loyalty": -5,
     "preview": "\"The Senate votes. The hills hear of it before the consul does.\""
    }
   ]
  }
 },
 {
  "id": "he_rm_mago",
  "art": {
   "level": 2
  },
  "factions": [
   "rome"
  ],
  "prio": 2,
  "weight": 0,
  "tone": "",
  "place": "carthago",
  "beat": {
   "heldFor": {
    "town": "carthago",
    "turns": 2
   }
  },
  "history": "When Rome took and burned Carthage in 146 BC, the Senate gave the city’s libraries to the Numidian kings, Rome’s allies in Africa, with one exception: the 28 books on farming by a Carthaginian named Mago, which it ordered translated into Latin. For two hundred years afterwards Roman writers on farming called Mago the father of agriculture. Almost nothing else written in Carthage’s own language survives. (Pliny, Natural History 18.22; Columella 1.1.13)",
  "base": {
   "eyebrow": "The quaestor at Carthago",
   "title": "Libri Magonis",
   "latin": "Mago’s Books",
   "body": "The fires in {city} are out at last, and the quaestor has found its libraries: room after room of scrolls in a script no one in the army can read. The interpreters say most are temple accounts and the ledgers of the Merchant Houses. But twenty-eight, on farming, are the work of one Carthaginian, Mago: vines, olives, bees, and how to make poor land bear. The Numidian princes, Rome’s friends in Africa, ask for the whole library as their share of the spoils.",
   "choices": [
    {
     "label": "Have Mago put into Latin, the rest to the princes",
     "tone": "",
     "cost": {
      "turns": 0.25
     },
     "blocs": {
      "equites": 5,
      "optimates": -2
     },
     "timed": {
      "turns": 15,
      "mods": {
       "cityIncomeMult": 1.06
      }
     },
     "preview": "\"Twenty-eight books into Latin. Every estate in Italy will want a copy.\""
    },
    {
     "label": "Give the whole library to the princes",
     "tone": "",
     "blocs": {
      "optimates": 2
     },
     "timed": {
      "turns": 10,
      "mods": {
       "mercCostMult": 0.85
      }
     },
     "hire": {
      "band": "numidian_horse"
     },
     "preview": "\"Let the princes have their Punic books. Their riders will remember who gave them.\""
    },
    {
     "label": "Burn it with the city",
     "tone": "bad",
     "unrest": -8,
     "blocs": {
      "optimates": 6,
      "pontifices": 2,
      "equites": -4
     },
     "resist": {
      "n": 15
     },
     "preview": "\"Carthage must be destroyed. Its words too.\""
    }
   ]
  }
 },
 {
  "id": "he_rm_jugurtha",
  "art": {
   "level": 2
  },
  "factions": [
   "rome"
  ],
  "prio": 2,
  "weight": 0,
  "tone": "",
  "beat": {
   "border": "tribe_massylii"
  },
  "history": "Numidia was Rome’s ally for a century. When its king died in 118 BC he left the kingdom to his two sons and his adopted nephew Jugurtha, who had served with Rome in Spain. Jugurtha had one cousin murdered and bribed the Senate’s commissioners into giving him the better half of the kingdom. In 112 he besieged the other cousin, Adherbal, in Cirta. The Italian merchants there persuaded Adherbal to surrender on a promise of safety; Jugurtha killed him and every Italian in the town. Rome went to war, and Jugurtha bribed the consul into an easy peace. Summoned to Rome, he bribed a tribune to forbid him to speak, and had a rival murdered in the city. Leaving, he called Rome a city for sale, and soon to fall, if it found a buyer. (Sallust, The War with Jugurtha 5–35)",
  "base": {
   "eyebrow": "The Senate",
   "title": "Urbs Venalis",
   "latin": "A City for Sale",
   "body": "Jugurtha, grandson of old Masinissa, means to be the only king in Numidia. His cousin Adherbal holds Cirta under a treaty with Rome, and a whole quarter of the town is Italian merchants. For a month Jugurtha’s agents have been calling on senators after dark with bags of silver, and several have already found his case very persuasive. The Populares want to know how many.",
   "choices": [
    {
     "label": "Take his silver, and look away",
     "tone": "",
     "gold": {
      "turns": 0.8
     },
     "blocs": {
      "optimates": 5,
      "populares": -6
     },
     "then": {
      "id": "he_rm_jugurtha_cirta",
      "in": [
       2,
       4
      ]
     },
     "preview": "\"The Senate finds the prince’s case very persuasive.\""
    },
    {
     "label": "Summon him to Rome to answer",
     "tone": "",
     "unrest": -4,
     "blocs": {
      "populares": 6,
      "optimates": -4
     },
     "timed": {
      "turns": 8,
      "mods": {
       "spyDetectionMult": 1.2
      }
     },
     "preview": "\"Let him explain himself in the Forum, and see whom he pays there.\""
    },
    {
     "label": "Arm Adherbal, and guard Cirta’s Italians",
     "tone": "",
     "cost": {
      "turns": 0.3
     },
     "we": 2,
     "blocs": {
      "equites": 6,
      "populares": 2
     },
     "hire": {
      "band": "numidian_horse"
     },
     "preview": "\"The Italians of Cirta are under Rome’s protection. Rome means it.\""
    }
   ]
  }
 },
 {
  "id": "he_rm_jugurtha_cirta_goal1_done",
  "of": "he_rm_jugurtha_cirta",
  "art": {
   "level": 2,
   "of": "he_rm_jugurtha"
  },
  "weight": 0,
  "tone": "good",
  "factions": [
   "rome"
  ],
  "base": {
   "eyebrow": "The Senate",
   "title": "Cirta Avenged",
   "latin": "Urbs Venalis",
   "body": "Cirta is yours, and Jugurtha has fled to the desert kings. In the Forum they are saying Rome is not for sale after all, and some of them are saying it about particular senators.",
   "fx": {
    "unrest": -10,
    "blocs": {
     "populares": 8,
     "optimates": -4
    }
   }
  }
 },
 {
  "id": "he_rm_jugurtha_cirta_goal1_failed",
  "of": "he_rm_jugurtha_cirta",
  "art": {
   "level": 2,
   "of": "he_rm_jugurtha"
  },
  "weight": 0,
  "tone": "bad",
  "factions": [
   "rome"
  ],
  "base": {
   "eyebrow": "The Senate",
   "title": "Jugurtha Laughs",
   "latin": "Urbs Venalis",
   "body": "Cirta is still Jugurtha’s, and his agents are back in Rome with fresh silver. The Populares have a new word for the Senate, and it is not a kind one.",
   "fx": {
    "unrest": 10,
    "blocs": {
     "populares": -8
    }
   }
  }
 },
 {
  "id": "he_rm_jugurtha_cirta",
  "of": "he_rm_jugurtha",
  "art": {
   "level": 2,
   "of": "he_rm_jugurtha"
  },
  "weight": 0,
  "tone": "",
  "factions": [
   "rome"
  ],
  "still": {
   "lacks": "cirta"
  },
  "base": {
   "eyebrow": "The Forum",
   "title": "Cirta Capta",
   "latin": "Cirta Falls",
   "body": "Jugurtha has taken Cirta. The Italian merchants talked Adherbal into opening the gates on a promise of safety; Jugurtha killed him, and then every Italian in the town. The Forum is in uproar, and the senators who took his silver have stopped leaving their houses.",
   "choices": [
    {
     "label": "Avenge them: take Cirta",
     "tone": "",
     "we": 2,
     "charge": "he_rm_jugurtha_cirta_goal1",
     "preview": "\"Bribed senators or not, Rome cannot be seen to forgive this.\""
    },
    {
     "label": "Let it be buried",
     "tone": "bad",
     "unrest": 12,
     "blocs": {
      "populares": -8,
      "equites": -6
     },
     "preview": "\"Merchants die abroad every year. The Senate has other business.\""
    }
   ]
  }
 },
 {
  "id": "he_rm_philosophers",
  "art": {
   "level": 2
  },
  "factions": [
   "rome"
  ],
  "prio": 2,
  "weight": 0,
  "tone": "",
  "place": "athenae",
  "beat": {
   "heldFor": {
    "town": "athenae",
    "turns": 3
   }
  },
  "history": "In 155 BC Athens, fined 500 talents for raiding a neighbouring town, sent the heads of three schools of philosophy to Rome to plead. While they waited they lectured, and Carneades argued for justice one day and against it the next; the young men of Rome came in crowds. The elder Cato urged the Senate to settle the case at once and send them home, so that the young would listen to the laws and the magistrates again. The fine was cut to 100 talents. (Plutarch, Cato the Elder 22; Cicero, Republic 3)",
  "base": {
   "eyebrow": "The proconsul in Greece",
   "title": "Philosophi",
   "latin": "The Philosophers",
   "body": "The young men of {city} raided a neighbour’s land, and your court has fined the city five hundred talents. To plead, the city has sent its three most famous teachers: Carneades of the Academy, Critolaus of the Lyceum and Diogenes the Stoic. While they wait for an answer, they lecture. Yesterday Carneades proved that justice is the greatest good; today he proved it is foolishness. The sons of the best families are skipping the Forum to hear him.",
   "choices": [
    {
     "label": "Hear them, and cut the fine to a fifth",
     "tone": "",
     "gold": {
      "turns": 0.1
     },
     "unrest": -4,
     "blocs": {
      "optimates": -5,
      "equites": 2
     },
     "resist": {
      "n": -20
     },
     "preview": "\"The city pays a fifth. Rome’s young men stay for every lecture.\""
    },
    {
     "label": "Enforce the fine, and send them home today",
     "tone": "",
     "gold": {
      "turns": 0.5
     },
     "blocs": {
      "optimates": 6,
      "pontifices": 2
     },
     "resist": {
      "n": 10
     },
     "preview": "\"Decide it today. Let Rome’s young men listen to the laws again.\""
    },
    {
     "label": "Ask them to stay and teach",
     "tone": "",
     "cost": {
      "turns": 0.2
     },
     "blocs": {
      "pontifices": -5,
      "equites": 4
     },
     "general": "new",
     "at": "capital",
     "preview": "\"A Greek tutor in every great house by winter. The pontiffs don’t like what they teach about the gods.\""
    }
   ]
  }
 },
 {
  "id": "he_rm_treasure",
  "art": {
   "level": 2
  },
  "factions": [
   "rome"
  ],
  "prio": 2,
  "weight": 0,
  "tone": "",
  "place": "pella",
  "beat": {
   "heldFor": {
    "town": "pella",
    "turns": 2
   }
  },
  "history": "In 168 BC Aemilius Paullus beat Perseus, the last king of Macedon, at Pydna, and took the royal treasury: so much that from 167 BC Roman citizens paid no direct war tax at all, for more than a hundred years. Paullus was famous for taking nothing for himself. The one thing he kept was the king’s library, for his sons, one of whom grew up to be Scipio Aemilianus, who took Carthage. (Plutarch, Aemilius Paullus 28, 38; Pliny, Natural History 33.56)",
  "base": {
   "eyebrow": "The quaestors",
   "title": "Gaza Regia",
   "latin": "The King’s Treasure",
   "body": "The treasury of the kings of Macedon lies open in {city}: silver from Philip’s mines at Pangaion, gold from Alexander’s wars in the east, stacked to the roof in rooms sealed since the last king fled. The quaestors say it is more than Rome has ever held at once. In the next room stands the royal library, every book the kings have collected since Archelaus brought Euripides to court.",
   "choices": [
    {
     "label": "End the citizens’ war tax",
     "tone": "",
     "unrest": -15,
     "blocs": {
      "populares": 8,
      "equites": 4,
      "optimates": -3
     },
     "timed": {
      "turns": 20,
      "mods": {
       "endTurnReduceUnrestExtra": 1
      }
     },
     "preview": "\"No Roman will pay the tributum again. The Forum talks of nothing else.\""
    },
    {
     "label": "Into the treasury, under the Senate’s key",
     "tone": "",
     "gold": {
      "turns": 2
     },
     "blocs": {
      "optimates": 5
     },
     "preview": "\"Into the temple of Saturn, every coin counted.\""
    },
    {
     "label": "The treasury, and the king’s books for your sons",
     "tone": "",
     "gold": {
      "turns": 1
     },
     "blocs": {
      "pontifices": 3,
      "optimates": -2
     },
     "general": "son",
     "preview": "\"The silver goes to Rome. The books go home, and the boys grow up among them.\""
    }
   ]
  }
 },
 {
  "id": "he_rm_vespers",
  "art": {
   "level": 2
  },
  "factions": [
   "rome"
  ],
  "prio": 2,
  "weight": 0,
  "tone": "",
  "place": "in:asia",
  "beat": {
   "holdsProvince": "asia",
   "war": "pontic"
  },
  "power": "pontic",
  "history": "Rome made Pergamon’s kingdom its province of Asia in 133 BC and sold its taxes to companies of Roman businessmen, who paid in advance and took what they could; Italian moneylenders followed them into every town. In 88 BC Mithridates VI of Pontus invaded and the Greek cities welcomed him. From Ephesus he sent sealed letters to every town, to be opened on the same day: kill every Roman and Italian, men, women, children and freedmen. The towns did it; ancient writers put the dead at 80,000. Rome needed three wars and twenty-five years to finish Mithridates. (Appian, The Mithridatic Wars 22–23)",
  "base": {
   "eyebrow": "The proconsul of Asia",
   "title": "Epistulae Regis",
   "latin": "The King’s Letters",
   "body": "Pontus’s riders carry sealed letters through {province}, town to town, and the town councils take them without a word to your officials. In {city} the Italian tax-collectors and moneylenders are hated in every street: the companies that farm Asia’s taxes have taken twice what they owe Rome. Your proconsul has heard a rumour he cannot confirm, that every letter names the same day.",
   "choices": [
    {
     "label": "Cancel the worst tax contracts",
     "tone": "",
     "blocs": {
      "equites": -10,
      "populares": 4
     },
     "resist": {
      "n": -15,
      "at": "province"
     },
     "timed": {
      "turns": 10,
      "mods": {
       "cityIncomeMult": 0.95
      }
     },
     "preview": "\"The companies howl in Rome, and the towns of Asia breathe out.\""
    },
    {
     "label": "Arm the Italians and double the guard",
     "tone": "",
     "cost": {
      "turns": 0.4
     },
     "blocs": {
      "equites": 4
     },
     "resist": {
      "n": 10,
      "at": "province"
     },
     "troops": {
      "each": 8,
      "min": 1,
      "max": 4
     },
     "preview": "\"Every Italian in Asia sleeps with a sword, behind a Roman wall.\""
    },
    {
     "label": "A rumour. Greeks write a great many letters",
     "tone": "bad",
     "then": {
      "id": "he_rm_vespers_day",
      "in": [
       2,
       3
      ]
     },
     "preview": "\"If there is a day, it will come after the war is won.\""
    }
   ]
  }
 },
 {
  "id": "he_rm_vespers_day",
  "of": "he_rm_vespers",
  "art": {
   "level": 2,
   "of": "he_rm_vespers"
  },
  "weight": 0,
  "tone": "bad",
  "factions": [
   "rome"
  ],
  "place": "in:asia",
  "power": "pontic",
  "still": {
   "war": "pontic"
  },
  "base": {
   "eyebrow": "The proconsul of Asia",
   "title": "Caedes Asiatica",
   "latin": "The Day of the Letters",
   "body": "The letters were opened on the same morning in every town of {province}. By night every Italian in {city} was dead, men, women and children and their freedmen with them, dragged out even from the temples where they ran for sanctuary. The towns have shut their gates on your garrisons and sent their oaths to Pontus.",
   "fx": {
    "unrest": 12,
    "blocs": {
     "equites": -8,
     "populares": -2
    },
    "rise": {
     "at": "in:asia",
     "n": 2,
     "province": true
    }
   }
  }
 },
 {
  "id": "he_rm_honey",
  "art": {
   "level": 2
  },
  "factions": [
   "rome"
  ],
  "prio": 2,
  "weight": 0,
  "tone": "",
  "place": "in:pontus",
  "man": "field",
  "beat": {
   "holdsProvince": "pontus"
  },
  "history": "The hills behind Trapezus are covered in rhododendron, and honey made from it is a drug: a spoonful makes a man dizzy, more leaves him helpless for a day. In 401 BC Xenophon’s ten thousand ate the wild honeycombs there and lay about the camp like drunk men. In 65 BC, as Pompey’s army marched through the same hills after Mithridates, the hill tribe of the Heptacomitae left bowls of it along the road; the soldiers ate it, and the tribesmen came back and killed three maniples while they lay helpless. (Xenophon, Anabasis 4.8.20–21; Strabo 12.3.18)",
  "base": {
   "eyebrow": "The army in Pontus",
   "title": "Mel Insanum",
   "latin": "The Mad Honey",
   "body": "{general}’s scouts have found jars of honey on the road into the hills above {city}, set out in the shade of the rhododendrons as if someone meant to come back for them. The men are already passing them round. A Greek merchant in the baggage train has gone white: Xenophon’s soldiers ate this honey in these hills, he says, and lay about like the dead for a day.",
   "choices": [
    {
     "label": "Smash every jar",
     "tone": "",
     "timed": {
      "turns": 3,
      "mods": {
       "battleMoraleBonus": -2
      }
     },
     "preview": "\"Into the ditch, all of it. The men grumble the whole day’s march.\""
    },
    {
     "label": "Leave it, and wait in the rocks for whoever left it",
     "tone": "",
     "resist": {
      "n": -20
     },
     "xp": 2,
     "thin": {
      "pct": 5,
      "of": "man"
     },
     "preview": "\"A few of the men eat anyway. At dusk the tribesmen come down for them, and find the rest waiting.\""
    },
    {
     "label": "Send it to the merchants on the coast",
     "tone": "",
     "gold": {
      "turns": 0.3
     },
     "blocs": {
      "equites": 3
     },
     "resist": {
      "n": 5
     },
     "preview": "\"The physicians in Rome pay well for it. Nobody tells them where it came from.\""
    }
   ]
  }
 },
 {
  "id": "he_rm_guide",
  "art": {
   "level": 2
  },
  "factions": [
   "rome"
  ],
  "prio": 2,
  "weight": 0,
  "tone": "",
  "place": "edessa",
  "man": "field",
  "beat": {
   "holds": "edessa",
   "war": "parthia"
  },
  "power": "parthia",
  "history": "In 53 BC Marcus Crassus invaded Parthia for the glory his rivals Pompey and Caesar already had. The king of Armenia offered him thousands of horsemen if he came through the Armenian hills; his quaestor Cassius begged him to follow the Euphrates. Crassus listened instead to an Arab chief of Edessa, Abgar, who led him into the open plain toward a Parthian army he swore was running away. Near Carrhae the Parthian horse archers and armoured lancers shot the legions down for a day. About 20,000 Romans died and 10,000 were taken; the eagles hung in Parthian temples for thirty years. Abgar rode over to the Parthians before the battle. (Plutarch, Crassus 19–31; Cassius Dio 40.20)",
  "base": {
   "eyebrow": "The council of war",
   "title": "Dux Itineris",
   "latin": "The Guide",
   "body": "{general} has the army at {city}, and Parthia’s host is somewhere across the plain. Abgar, a chief of the desert Arabs, has eaten at the general’s table for a month, and swears he can lead the army straight to it in two days, before it slips away. The quaestor begs to follow the Euphrates instead: slower, but with water and the river guarding one flank. And the king of Armenia has written: come through his hills, where horse archers cannot ride, and he will send his lancers.",
   "choices": [
    {
     "label": "Follow Abgar across the plain",
     "tone": "bad",
     "timed": {
      "turns": 4,
      "mods": {
       "battleMoraleBonus": -4
      }
     },
     "ready": true,
     "thin": {
      "pct": 15,
      "of": "man"
     },
     "intel": {
      "turns": 3,
      "reveal": true
     },
     "preview": "\"Two days, he says. On the second day there is no water, and no Abgar.\""
    },
    {
     "label": "Follow the river",
     "tone": "",
     "we": 2,
     "blocs": {
      "optimates": 4
     },
     "preview": "\"Slower, and nobody in Rome will write a poem about it. Everyone comes back.\""
    },
    {
     "label": "Go by the Armenian hills, with the king’s lancers",
     "tone": "",
     "cost": {
      "turns": 0.4
     },
     "we": 3,
     "troops": {
      "each": 10,
      "min": 1,
      "max": 3,
      "unit": "cavalry"
     },
     "opinion": {
      "n": 15,
      "of": "armenia"
     },
     "preview": "\"The long way round, with Armenian horse on the flanks.\""
    }
   ]
  }
 }
];

const EVENT_HISTORY_CHARGES = [
 {
  "id": "he_rm_viriathus_goal1",
  "title": "Beat Viriathus’s band",
  "goal": {
   "type": "host_beaten"
  },
  "turns": 6,
  "done": "he_rm_viriathus_goal1_done",
  "failed": "he_rm_viriathus_goal1_failed"
 },
 {
  "id": "he_rm_jugurtha_cirta_goal1",
  "title": "Take Cirta",
  "goal": {
   "type": "control_region_city",
   "town": "cirta"
  },
  "turns": 8,
  "done": "he_rm_jugurtha_cirta_goal1_done",
  "failed": "he_rm_jugurtha_cirta_goal1_failed"
 }
];
