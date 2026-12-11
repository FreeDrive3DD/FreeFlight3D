// Menu text and game-balance ratings (1-10). Ratings are tuning values for the game, not real performance data.
export const AIRCRAFT = [
  { id: 'f16', name: 'F-16 Fighting Falcon', role: 'Light multirole fighter',
    blurb: 'Small, quick and forgiving. The best all-rounder for learning the sky.',
    length: 15.0, span: 9.4, ratings: { Speed: 8, Agility: 9, Stability: 6, Stealth: 2 } },
  { id: 'f22', name: 'F-22 Raptor', role: 'Stealth air-superiority fighter',
    blurb: 'Twin engines and a big wing give it the fastest, steadiest ride.',
    length: 18.9, span: 13.6, ratings: { Speed: 10, Agility: 8, Stability: 8, Stealth: 9 } },
  { id: 'f35', name: 'F-35 Lightning II', role: 'Stealth multirole fighter',
    blurb: 'Heavy and steady, with the gentlest takeoffs and landings.',
    length: 15.7, span: 10.7, ratings: { Speed: 7, Agility: 6, Stability: 9, Stealth: 8 } },
];
