// Random player names, the same one in both languages ("Renard bleu" / "Blue fox"): nobody types a name,
// so nothing offensive can reach the screen. Picked from the phone's id, so a reconnect keeps the name.

const ANIMALS: Array<[fr: string, en: string, feminine: boolean]> = [
  ['Renard', 'fox', false], ['Poulpe', 'octopus', false], ['Loutre', 'otter', true], ['Hibou', 'owl', false],
  ['Baleine', 'whale', true], ['Lynx', 'lynx', false], ['Méduse', 'jellyfish', true], ['Panda', 'panda', false],
  ['Gecko', 'gecko', false], ['Tortue', 'turtle', true], ['Corbeau', 'raven', false], ['Abeille', 'bee', true],
  ['Dauphin', 'dolphin', false], ['Libellule', 'dragonfly', true], ['Yak', 'yak', false], ['Mouette', 'gull', true],
];

const COLOURS: Array<[frM: string, frF: string, en: string, hue: number]> = [
  ['rouge', 'rouge', 'Red', 0], ['orange', 'orange', 'Orange', 30], ['doré', 'dorée', 'Golden', 50],
  ['vert', 'verte', 'Green', 120], ['turquoise', 'turquoise', 'Teal', 170], ['bleu', 'bleue', 'Blue', 220],
  ['violet', 'violette', 'Purple', 275], ['rose', 'rose', 'Pink', 320],
];

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

// The dark theme (2026-12-29, Dark Paca: EBM, industrial, dark wave): machines and a narrow palette instead of animals
// and the rainbow. Same rule: nobody types a name.
const MACHINES: Array<[fr: string, en: string, feminine: boolean]> = [
  ['Piston', 'piston', false], ['Turbine', 'turbine', true], ['Relais', 'relay', false], ['Engrenage', 'gear', false],
  ['Presse', 'press', true], ['Dynamo', 'dynamo', true], ['Pylône', 'pylon', false], ['Valve', 'valve', true],
  ['Rotor', 'rotor', false], ['Enclume', 'anvil', true], ['Câble', 'cable', false], ['Forge', 'forge', true],
  ['Transistor', 'transistor', false], ['Sirène', 'siren', true], ['Moteur', 'engine', false], ['Bobine', 'coil', true],
];
const DARK_COLOURS: Array<[frM: string, frF: string, en: string, hue: number]> = [
  ['rouillé', 'rouillée', 'Rusty', 18], ['noir', 'noire', 'Black', 0], ['froid', 'froide', 'Cold', 200],
  ['acide', 'acide', 'Acid', 90], ['sanglant', 'sanglante', 'Bloody', 350], ['chromé', 'chromée', 'Chrome', 215],
  ['brûlant', 'brûlante', 'Burning', 32], ['blindé', 'blindée', 'Armoured', 0],
];
/** The dark theme's hues: a phone's own hue is kept only when it's one of them */
export const DARK_HUES = [0, 18, 32, 90, 200, 215, 350];

export function nameFor(id: string, theme: 'default' | 'dark' = 'default'): { fr: string; en: string; hue: number } {
  const h = hash(id);
  if (theme === 'dark') {
    const [frA, enA, fem] = MACHINES[h % MACHINES.length];
    const [frM, frF, enC, hue] = DARK_COLOURS[Math.floor(h / MACHINES.length) % DARK_COLOURS.length];
    return { fr: `${frA} ${fem ? frF : frM}`, en: `${enC} ${enA}`, hue };
  }
  const [frA, enA, fem] = ANIMALS[h % ANIMALS.length];
  const [frM, frF, enC, hue] = COLOURS[Math.floor(h / ANIMALS.length) % COLOURS.length];
  return { fr: `${frA} ${fem ? frF : frM}`, en: `${enC} ${enA}`, hue };
}
