/**
 * Kademe 2.0 (LMS-168, #207): bevroren klok voor de schermafbeeldingstests.
 * Laadt via NODE_OPTIONS=--import in de demo-seed en de server, zodat datums,
 * weekreeksen en klasboekweken bij elke run gelijk zijn. De klok start op
 * VISUAL_FROZEN_TIME en loopt daarna gewoon door (timers en sessies blijven werken).
 */
if (process.env.VISUAL_FROZEN_CLOCK !== "1") {
  throw new Error("The frozen clock is restricted to the visual screenshot tests (VISUAL_FROZEN_CLOCK=1).");
}

const RealDate = Date;
const base = RealDate.parse(process.env.VISUAL_FROZEN_TIME ?? "2026-12-19T10:00:00+01:00");
if (Number.isNaN(base)) throw new Error("VISUAL_FROZEN_TIME is not a valid date.");
const startedAt = RealDate.now();
const frozenNow = () => base + (RealDate.now() - startedAt);

class FrozenDate extends RealDate {
  constructor(...args) {
    if (args.length === 0) super(frozenNow());
    else super(...args);
  }

  static now() {
    return frozenNow();
  }

  // Datums uit de database of Intl zijn gewone Date-objecten: instanceof Date moet blijven kloppen.
  static [Symbol.hasInstance](value) {
    return value instanceof RealDate;
  }
}

// Next.js kopieert soms alleen de eigen eigenschappen van Date (bv. Date.UTC): zet ze er rechtstreeks op.
for (const key of ["UTC", "parse"]) {
  Object.defineProperty(FrozenDate, key, { value: RealDate[key], writable: true, configurable: true });
}

globalThis.Date = FrozenDate;
