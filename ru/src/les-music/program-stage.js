// Physical cabinets stay in place. The dialogue can also sound one virtual
// instrument at the centre of a different installed bank of fibres.
export function createProgramStage(site, speakers, programId, seed) {
  const score = site.score;
  const centres = score?.centres ?? [];
  const local = speakers.filter(source => source.site === site.id);
  const banks = [0, 1, 2].map(bank => local.some(source => source.bank === bank));
  let mixSources = speakers;

  if (programId === 'dialogue' && local.length === 1) {
    const source = local[0];
    const melodyBank = (seed + 1) % 3;
    // Prefer the melodic voice, then the most separated spatial answer.
    const candidates = centres.map((position, bank) => ({
      position, bank, distance: Math.hypot(position.x - source.x, position.z - source.z),
    })).filter(item => !banks[item.bank] && score.hasLedBank(item.bank) && item.distance > 1);
    candidates.sort((a, b) => Number(b.bank === melodyBank) - Number(a.bank === melodyBank)
      || b.distance - a.distance);
    const answer = candidates[0];
    if (answer) {
      banks[answer.bank] = true;
      mixSources = [...speakers, {site:site.id, bank:answer.bank, ...answer.position, virtual:true}];
    }
  }

  const active = [0, 1, 2].filter(bank => banks[bank] && centres[bank]);
  const fallback = centres.find(Boolean) ?? site.opening?.from ?? null;
  function anchor(notes, shotIndex = 0) {
    let subject = null, strongest = 0;
    for (const bank of active) {
      const lit = score.litNoteAnchor(bank, notes?.[bank]);
      if (lit && lit.brightness > strongest) {
        strongest = lit.brightness;
        subject = lit.position;
      }
    }
    if (subject) return subject;
    if (!active.length) return fallback;
    return centres[active[(shotIndex + seed) % active.length]];
  }
  return {speakers:mixSources, banks, anchor};
}
