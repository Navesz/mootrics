/**
 * Each animal is a head and a body so the head can dip to graze on its own.
 * All of them face left; the scene mirrors half the herd.
 */
const COW = {
  head: [
    ".H...H.",
    ".HK.KH.",
    "KKWWWKK",
    "KWWWBBK",
    ".KEWEBK",
    ".KWWWWK",
    ".KPPPPK",
    ".KPKPKK",
    "..KKKK.",
  ],
  body: [
    ".................",
    ".................",
    "..KKKKKKKKKKKK...",
    ".KWWWWBBBBBWWWK..",
    "KWWWWBBBBBBBWWKKK",
    "KWWWWBBBBBBWWWK.K",
    "KBBWWWBBBBWWWWK.K",
    "KBBBWWWWWWWWBBK.K",
    "KBBBBWWWWWWBBBK.B",
    "KBBBWWWWWWWBBBK.B",
    "KWBWWWWWWUUWBWK..",
    ".KWWKKKKKUUKWWK..",
    ".KWK.KWK.KWKKWK..",
    ".KWK.KWK.KWKKWK..",
    ".KBK.KBK.KBKKBK..",
  ],
  says: "MOO!",
  colors: { W: "#f7f3ea", B: "#2c2a35", P: "#f2a0a8", U: "#f2a0a8", H: "#d9c08a", E: "#1a1822", K: "#1a1822" },
};

const SHEEP = {
  head: [
    ".......",
    "..WWW..",
    "KKDDDKK",
    "KDDDDDK",
    ".KEDEK.",
    ".KDDDK.",
    ".KDDDK.",
    "..KKK..",
    ".......",
  ],
  body: [
    ".................",
    "...KK.KKK.KKK....",
    "..KWWKWWWKWWWK...",
    ".KWWWWWWWWWWWWK..",
    "KWWWSWWWWSWWWWWK.",
    "KWWSSWWWSSWWWSWK.",
    "KWWWWWWWWWWWSSWK.",
    "KWWWWSWWWWWWWWWK.",
    "KWSWSSWWWSWWWWWK.",
    "KWSSWWWWSSWWSWWK.",
    ".KWWWWWWWWWSSWK..",
    "..KKWKKWWKKWKK...",
    "..KDK.KDKKDKKDK..",
    "..KDK.KDKKDKKDK..",
    "..KDK.KDKKDKKDK..",
  ],
  says: "BAA!",
  colors: { W: "#f6f2ea", S: "#d3cbd8", D: "#4a4150", E: "#ffffff", K: "#1a1822" },
};

const PIG = {
  head: [
    ".......",
    "K.....K",
    "KKWWWKK",
    "KPWWWPK",
    "KWEWEWK",
    "KWWWWWK",
    "KPPPPWK",
    "KPKPKWK",
    ".KKKKK.",
  ],
  body: [
    ".................",
    ".................",
    ".................",
    "..KKKKKKKKKKK....",
    ".KWWWWWWWWWWWK.K.",
    "KWWWWWWWWWWWWWKPK",
    "KWWWWWWWPPWWWWK.K",
    "KWWWWWWWPPWWWWKK.",
    "KWWWPWWWWWWWWWK..",
    "KWWWWWWWWWWWPWK..",
    "KWWWWWWWWWWWWWK..",
    ".KWWWWWWWWWWWK...",
    ".KWWKKWWKKWWWK...",
    ".KWK..KWK.KWKK...",
    ".KPK..KPK.KPKK...",
  ],
  says: "OINK!",
  colors: { W: "#f7afb9", P: "#e27f92", E: "#1a1822", K: "#1a1822" },
};

/** The orange is not optional. */
const CAPYBARA = {
  head: [
    "...GO..",
    "..OOOO.",
    "..OOOO.",
    ".KKKKKK",
    "KWWWWDK",
    "KWEWWWK",
    "KWWWWWK",
    "KDWWWWK",
    ".KKKKK.",
  ],
  body: [
    ".................",
    ".................",
    ".................",
    "..KKKKKKKKKKK....",
    ".KWWWWWWWWWWWK...",
    "KWWWWWWWWWWWWWK..",
    "KWWWWDWWWWWWWWWK.",
    "KWWWWWWWWDWWWWWK.",
    "KWDWWWWWWWWWWDWK.",
    "KWWWWWWDWWWWWWWK.",
    "KDWWWWWWWWWDWWDK.",
    ".KDDWWWWWWWWDDK..",
    ".KDDKKKKKKKKDDK..",
    ".KDK.KDK.KDKKDK..",
    ".KKK.KKK.KKKKKK..",
  ],
  says: "OK.",
  colors: { W: "#b98350", D: "#8f5f38", O: "#ffa424", G: "#4fae3a", E: "#1a1822", K: "#1a1822" },
};

export const ANIMALS = { cow: COW, sheep: SHEEP, pig: PIG, capybara: CAPYBARA };
/** Sprite box in pixels: 7px of head, the body tucked one pixel behind it. */
export const ANIMAL_BOX = { w: 23, h: 15, bodyX: 6, headY: 0 };

const center = (width, runs) =>
  runs.map((run) => {
    const side = (width - run.length) / 2;
    return ".".repeat(side) + run + ".".repeat(side);
  });

export const UFO = center(42, [
  "CCCCCCCC",
  "CCCGGGGGGCCC",
  "CCGGGGGGGGGGCC",
  "CGWGGGAAAAGGGGGC",
  "CGWGGAAAAAAGGGGC",
  "CGWGGAEAAEAGGGGC",
  "CGGGGAAAAAAGGGGC",
  "CGGGGGAAAAGGGGGC",
  "HHHHHHHHHHHHHHHHHHHHHHHH",
  "HHHHMMMMMMMMMMMMMMMMMMMMMMMMHHHH",
  "HHMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMHH",
  "HMMM11MMMM22MMMM11MMMM22MMMM11MMMMMMMMMH",
  "MMMMM11MMMM22MMMM11MM11MMMM22MMMM11MMMMM",
  "DDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDD",
  "DDDDDDDDDDDDDDDDDDDDDDDDDDDDDD",
  "KKKLLLLLLLLLLLLLLKKK",
  "LLLLLLLLLLLL",
]);
UFO[11] = `.${"HMMMM11MMMM22MMMM11MM11MMMM22MMMM11MMMMH"}.`;

export const MINI_UFO = center(16, [
  "GGGG",
  "GGAAGG",
  "GGAAGG",
  "HHHHHHHHHHHH",
  "MM1MM2MM2MM1MM",
  "DDDDDDDDDD",
  "LLLL",
]);

/** Only the game has a dog. It runs in two strides, leaps at whatever hangs low and sits down when it has won. */
export const DOG = {
  run: [
    [
      "..KK...............",
      ".KGDK...........KK.",
      "KGGGGK.........KWK.",
      "KEGGGGKKKKKKKKKGK..",
      "WWGGRGGGGGGDGGGGK..",
      "KWWWRRGGGGGDDGGGK..",
      ".KKKWWGGGGGGGGGGK..",
      "...KWWWGGGGGGGGGGK.",
      "..KGGKKKKKKKKKGGGK.",
      ".KWGK.........KGGWK",
      ".KKK...........KKKK",
    ],
    [
      "..KK...............",
      ".KGDK.........KKK..",
      "KGGGGK.......KWWK..",
      "KEGGGGKKKKKKKKGK...",
      "WWGGRGGGGGGDGGGK...",
      "KWWWRRGGGGGDDGGK...",
      ".KKKWWGGGGGGGGGK...",
      "...KWWWGGGGGGGGK...",
      "....KKGGKKKKGGK....",
      "......KGGKKGGK.....",
      "......KWWKKWWK.....",
    ],
  ],
  crouch: [
    "................KK.",
    "...............KWK.",
    "............KKKKGK.",
    "..KK......KKGGGGK..",
    ".KGDK..KKKGGDDGGK..",
    "KGGGGKKGGGGGDDGGK..",
    "KEGGRGGGGGGGGGGGGK.",
    "WWGGRRGGGGGKKGGGWK.",
    "KWWWWWGGKKKKWGGWWK.",
    ".KKKWWWWK..KKKKKK..",
    "...KKKKK...........",
  ],
  leap: [
    "KKK................",
    "KEGKK..............",
    "WGGGDK.............",
    "KWGGGGK............",
    ".WWGRRGKK..........",
    ".KKKWWGGGKK........",
    ".KWGGWWGGGGKK......",
    "..KKKKWGGGGGGKKKKK.",
    "......KKGGGGGGGWWK.",
    "........KKKGGGKKK..",
    "..........KGGK.....",
    "..........KWK......",
  ],
  sit: [
    "...KK..............",
    "..KGDK.............",
    ".KGGGGK............",
    ".KEGGGK............",
    "WWGGRRK............",
    "KWWRRGGK...........",
    ".KKKWGGGK..........",
    "...KWWGGGK..KK.....",
    "...KWGKGGGKKWK.....",
    "...KGKKGGGGGK......",
    "...KWKKWWWKK.......",
  ],
  says: "WOOF!",
  colors: { G: "#d9823b", D: "#9c5224", W: "#fff3df", R: "#e5304f", E: "#1a1822", K: "#1a1822" },
};

export const BARN = [
  "...........KK...........",
  ".........KKRRKK.........",
  ".......KKRRRRRRKK.......",
  ".....KKRRRRRRRRRRKK.....",
  "....KRRRRRWWWWRRRRRK....",
  "...KRRRRRRWYYWRRRRRRK...",
  "..KRRRRRRRWYYWRRRRRRRK..",
  "..KRRRRRRRWWWWRRRRRRRK..",
  "...RrRRrRRRRRRRRrRRrR...",
  "...RrRRrRRRRRRRRrRRrR...",
  "...RrRRrRWWWWWWRrRRrR...",
  "...RrRRrRWrrrrWRrRRrR...",
  "...RrRRrRWWrrWWRrRRrR...",
  "...RrRRrRWrWWrWRrRRrR...",
  "...RrRRrRWWrrWWRrRRrR...",
  "...RrRRrRWrrrrWRrRRrR...",
];
export const SILO = [
  "..SSSS..",
  ".SSSSSS.",
  "SSSSSSSs",
  "ssssssss",
  "SSSSSSSs",
  "SSSSSSSs",
  "SSSSSSSs",
  "ssssssss",
  "SSSSSSSs",
  "SSSSSSSs",
  "SSSSSSSs",
  "ssssssss",
  "SSSSSSSs",
  "SSSSSSSs",
  "SSSSSSSs",
  "SSSSSSSs",
  "ssssssss",
  "SSSSSSSs",
  "SSSSSSSs",
];
export const TREE = [
  "....TT....",
  "...TTTT...",
  "..TTTTtT..",
  "...TTTt...",
  "..TTTTTT..",
  ".TTTTTtTT.",
  "..TTTTtt..",
  ".TTTTTTTT.",
  "TTTTTTttTT",
  "....KK....",
  "....KK....",
];
export const MILL_TOWER = [
  "...T...", "...T...", "..T.T..", "..TTT..", "..T.T..", ".T...T.", ".TTTTT.", ".T...T.", "T.....T", "TTTTTTT", "T.....T", "T.....T",
];
export const MILL_BLADES = [
  [".....B.....", ".....B.....", ".....B.....", ".....B.....", ".....B.....", "BBBBBTBBBBB", ".....B.....", ".....B.....", ".....B.....", ".....B.....", ".....B....."],
  ["...........", ".B.......B.", "..B.....B..", "...B...B...", "....B.B....", ".....T.....", "....B.B....", "...B...B...", "..B.....B..", ".B.......B.", "..........."],
];
export const CHUTE = [
  "......RRRRRR......",
  "....RRWWRRWWRR....",
  "..RRRWWWRRWWWRRR..",
  ".RRRRWWWRRWWWRRRR.",
  "RRRRWWWWRRWWWWRRRR",
  "R..RW..WRRW..WR..R",
  ".K......KK......K.",
  "..K.....KK.....K..",
  "...K....KK....K...",
  "....K...KK...K....",
];
export const CLOUD = [
  ".......CCCC........",
  "....CCCCCCCCC......",
  "..CCCCCCCCCCCCCC...",
  ".CCCCCCCCCCCCCCCCC.",
  "ccccccccccccccccccc",
];
/** Small heads for the "taken" counter in the scoreboard. */
export const LIFE = {
  cow: ["H.....H", "KKWWBKK", ".KWWBK.", ".KEWEK.", ".KPPPK.", "..KKK.."],
  sheep: ["..KKK..", ".KWWWK.", "KKDDDKK", ".KEDEK.", ".KDDDK.", "..KKK.."],
  pig: ["K.....K", "KKWWWKK", ".KWWWK.", ".KEWEK.", ".KPPPK.", "..KKK.."],
  capybara: ["...O...", "..OOO..", ".KKKKK.", ".KEWEK.", ".KWWWK.", ".KKDKK."],
};
