// Builds the species/variant catalog from a theme + balance.
// Mirrors fish_type (species: rarity level) and fish_list (variants: grade 1-5,
// with 5/4/3/2/1 variants per grade) from the original game.

export const MAX_RARITY = 5;
export const MAX_GRADE = 5;

export function variantId(speciesId, grade, index) {
  return `${speciesId}_${grade}_${index}`;
}

export function parseVariantId(id) {
  const parts = id.split('_');
  const index = Number(parts.pop());
  const grade = Number(parts.pop());
  return { speciesId: parts.join('_'), grade, index };
}

export function mergeBalance(base, override) {
  if (!override) return base;
  const out = Array.isArray(base) ? [...base] : { ...base };
  for (const [k, v] of Object.entries(override)) {
    out[k] = v && typeof v === 'object' && !Array.isArray(v) && base[k] && typeof base[k] === 'object'
      ? mergeBalance(base[k], v)
      : v;
  }
  return out;
}

export function buildCatalog(theme, balance) {
  const perGrade = balance.grades.variantsPerGrade;
  const species = new Map();
  const variants = new Map();
  const byRarity = new Map();
  for (let r = 1; r <= MAX_RARITY; r++) byRarity.set(r, []);

  // Rookies get one look per world (theme.stages[i].rookie); variant index = world index.
  const looks = (theme.stages ?? []).map((st) => st.rookie ?? null);
  const basic = { ...theme.basic, rarity: 0, basic: true, large: false, looks: looks.some(Boolean) ? looks : [] };
  for (const def of [basic, ...theme.species]) {
    const s = { ...def, basic: !!def.basic, large: !!def.large, craftOnly: !!def.craftOnly, variants: [] };
    if (s.basic) {
      const n = Math.max(1, s.looks.length);
      for (let k = 0; k < n; k++) s.variants.push({ id: variantId(s.id, 0, k), speciesId: s.id, grade: 0, index: k });
    } else {
      for (let g = 1; g <= MAX_GRADE; g++) {
        for (let k = 0; k < (perGrade[g] ?? 0); k++) {
          s.variants.push({ id: variantId(s.id, g, k), speciesId: s.id, grade: g, index: k });
        }
      }
    }
    for (const v of s.variants) variants.set(v.id, v);
    species.set(s.id, s);
    if (!s.basic && !s.craftOnly) {
      if (!byRarity.has(s.rarity)) throw new Error(`Species ${s.id} has invalid rarity ${s.rarity}`);
      byRarity.get(s.rarity).push(s.id);
    }
  }

  for (let r = 1; r <= MAX_RARITY; r++) {
    if (byRarity.get(r).length === 0) {
      throw new Error(`Theme "${theme.id}" needs at least one non-craft species of rarity ${r}`);
    }
  }

  const decorations = new Map((theme.decorations ?? []).map((d, i) => [d.id, { ...d, order: i }]));

  return {
    theme,
    basicId: basic.id,
    species,
    variants,
    byRarity,
    decorations,
    recipes: theme.recipes ?? [],
    // Display name of a variant: rookies use their world's look name ("Pirate rookie").
    variantName(id) {
      const { speciesId, index } = parseVariantId(id);
      const s = species.get(speciesId);
      return (s?.basic && s.looks[index]?.name) || s?.name;
    },
    rarityName: (lvl) => theme.rarities?.find((r) => r.level === lvl)?.name ?? `R${lvl}`,
    rarityLabel: (lvl) => theme.rarities?.find((r) => r.level === lvl)?.label ?? theme.rarities?.find((r) => r.level === lvl)?.name ?? `R${lvl}`,
    rarityColor: (lvl) => theme.rarities?.find((r) => r.level === lvl)?.color ?? '#ccc',
    term: (key) => theme.terms?.[key] ?? key,
    variantsOf: (speciesId, grade) => species.get(speciesId).variants.filter((v) => v.grade === grade),
  };
}
