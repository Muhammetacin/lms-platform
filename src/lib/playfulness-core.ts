/**
 * Kademe 2.0 (v1.4.10, keuze 3 van de designtafel): speelsheid "rustig" of "feest".
 * De school kiest per klas de standaard; de leerling mag zelf wisselen. Rustig = geen viering;
 * feest = een korte viering bij een beloning (hoogstens 1,5 s, nooit met prefers-reduced-motion).
 */
export const playfulnessValues = ["CALM", "FESTIVE"] as const;
export type Playfulness = (typeof playfulnessValues)[number];

export function parsePlayfulness(value: unknown): Playfulness | null {
  return value === "CALM" || value === "FESTIVE" ? value : null;
}

/**
 * De speelsheid die een leerling ziet: de eigen keuze, anders de standaard van de klas. Zit de leerling in
 * meer klassen met een verschillende standaard, dan wint rustig (de veilige keuze).
 */
export function resolvePlayfulness(choice: Playfulness | null | undefined, classDefaults: readonly Playfulness[]): Playfulness {
  if (choice) return choice;
  if (classDefaults.length === 0) return "CALM";
  return classDefaults.every((value) => value === "FESTIVE") ? "FESTIVE" : "CALM";
}
