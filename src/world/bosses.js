// World bosses: one per location, each with its own arena and signature mechanic.
// Sizes and offsets are in art pixels; `ground` = how far below the horizon (floorY) the
// sprite's bottom edge sits (negative = hovering above it).
// Sizes and offsets are in art pixels (balance.pixelsPerUnit art px = 1 world unit),
// measured from the sprite centre. The art lives in src/render/boss-art.js, the
// arenas in src/render/arenas.js, the fight rules in src/world/world.js (Rift raid).
//
// kind (signature mechanic):
//   submerge  dives under, a ripple shows where it will surface (click the ripple: AMBUSH)
//   bullets   fires projectiles at your characters; pop them or they stun whoever they hit
//   blobs     sheds pieces that crawl back to heal it; pop them first
//   barrier   raises a shield that soaks hits until you break it
//   regen     heals quickly whenever you stop hitting it
//   meteors   rains shards; each one that lands costs time
//   gold      drops gold as bait; clicking gold feeds it (heals, breaks your combo)
//   grab      hands grab your characters; click a hand to free them. Only the neck crits.
//   armor     armour plates soak damage until broken; then the nape is exposed
//   field     an AT Field reflects clicks while it is up
// attack (what its telegraphed special does if you do not interrupt it):
//   stun = every character on the floor is stunned, drain = costs time, heal = it heals

export const BOSSES = {
  thousandSunny: {
    id: 'seaKing', name: 'Sea King', title: 'Terror of the Calm Belt', anime: 'One Piece',
    kind: 'submerge', attack: 'stun', attackName: 'Tidal Crash', color: '#3ab0e8',
    arena: 'grandLineStorm', size: [150, 112], ground: 26, hit: [52, 44, 0, -8],
    weak: [[-2, -28], [12, 14]], music: 0, abilityEvery: 7,
  },
  hiddenLeaf: {
    id: 'shukaku', name: 'Shukaku', title: 'The One-Tailed Sand Spirit', anime: 'Naruto',
    kind: 'bullets', attack: 'drain', attackName: 'Drilling Air Bullet', color: '#d8b070',
    arena: 'sunaDesert', size: [136, 112], ground: 26, hit: [46, 50, 0, 0],
    weak: [[0, -30], [-14, 14]], music: 2, abilityEvery: 5,
  },
  kameHouse: {
    id: 'majinBuu', name: 'Majin Buu', title: 'Wizard Bibidi\'s Pink Terror', anime: 'Dragon Ball',
    kind: 'blobs', attack: 'stun', attackName: 'Candy Beam', color: '#ff8ac8',
    arena: 'tournamentRing', size: [112, 108], ground: 26, hit: [40, 46, 0, 2],
    weak: [[0, -46], [0, 10]], music: 5, abilityEvery: 6,
  },
  palletTown: {
    id: 'mewtwo', name: 'Mewtwo', title: 'The Genetic Pokémon', anime: 'Pokémon',
    kind: 'barrier', attack: 'stun', attackName: 'Psystrike', color: '#b48aff',
    arena: 'ceruleanCave', size: [100, 108], ground: 6, hit: [32, 50, 0, 0], float: true,
    weak: [[0, -36], [0, 14]], music: 7, abilityEvery: 9,
  },
  uaHigh: {
    id: 'nomu', name: 'Nomu', title: 'Anti-Symbol of Peace', anime: 'My Hero Academia',
    kind: 'regen', attack: 'drain', attackName: 'Shock Absorption Smash', color: '#7a6a9a',
    arena: 'kaminoWard', size: [124, 112], ground: 26, hit: [44, 52, 0, 0],
    weak: [[0, -36], [-2, -12]], music: 1, abilityEvery: 99,
  },
  miyamizuShrine: {
    id: 'tiamat', name: 'Tiamat Shard', title: 'The Comet That Split', anime: 'Your Name',
    kind: 'meteors', attack: 'drain', attackName: 'Comet Split', color: '#8ad8ff',
    arena: 'cometNight', size: [112, 100], ground: -8, hit: [34, 32, -6, 10], float: true,
    weak: [[-6, 12], [-16, 2]], music: 9, abilityEvery: 4,
  },
  aburaya: {
    id: 'noFace', name: 'No-Face', title: 'The Insatiable Spirit', anime: 'Spirited Away',
    kind: 'gold', attack: 'heal', attackName: 'Devour', color: '#ffcf3a',
    arena: 'bathhouseHall', size: [112, 112], ground: 26, hit: [42, 52, 0, 4],
    weak: [[0, -26], [0, 20]], music: 4, abilityEvery: 5,
  },
  fujikasane: {
    id: 'handDemon', name: 'Hand Demon', title: 'Survivor of Final Selection', anime: 'Demon Slayer',
    kind: 'grab', attack: 'stun', attackName: 'Crushing Grip', color: '#7ab06a',
    arena: 'finalSelection', size: [140, 110], ground: 26, hit: [50, 50, 0, 4], noCrit: true, weakMult: 3,
    weak: [[-4, -6]], music: 3, abilityEvery: 6,
  },
  shiganshina: {
    id: 'armoredTitan', name: 'Armored Titan', title: 'The Wall Breaker', anime: 'Attack on Titan',
    kind: 'armor', attack: 'drain', attackName: 'Shoulder Charge', color: '#e8d8a8',
    arena: 'brokenGate', size: [112, 116], ground: 28, hit: [40, 58, 0, 0],
    weak: [[0, -40]], music: 6, abilityEvery: 99, armor: 24,
  },
  tokyo3: {
    id: 'ramiel', name: 'Ramiel', title: 'The Fifth Angel', anime: 'Evangelion',
    kind: 'field', attack: 'stun', attackName: 'Particle Beam', color: '#4aa0ff',
    arena: 'yashimaNight', size: [108, 108], ground: 0, hit: [40, 48, 0, 0], float: true,
    weak: [[0, 0]], music: 10, abilityEvery: 5.5,
  },
};

// Custom themes with unknown worlds still get a fight.
export const RIFT_DEMON = {
  id: 'riftDemon', name: 'Rift Demon', title: 'From Between Worlds', anime: 'The Rift',
  kind: 'regen', attack: 'stun', attackName: 'Rift Howl', color: '#a05aff',
  arena: 'riftVoid', size: [100, 100], ground: 20, hit: [40, 40, 0, 0],
  weak: [[0, -8]], music: 8, abilityEvery: 99,
};

export function bossForStage(stageId) {
  return BOSSES[stageId] ?? RIFT_DEMON;
}

export function allBosses(stages = []) {
  const list = stages.map((s) => ({ stage: s, def: bossForStage(s.id) }));
  return list.filter((x) => x.def !== RIFT_DEMON);
}
