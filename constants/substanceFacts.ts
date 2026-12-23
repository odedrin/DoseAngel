/**
 * Reference facts about the bundled substances, used by the Substances tab.
 * Kept apart from substanceDB.ts, which holds only what the curve needs.
 */

export const SUBSTANCE_FAMILIES = [
  'Empathogens', 'Psychedelics', 'Dissociatives', 'Depressants', 'Stimulants', 'Cannabis',
] as const;

export interface SubstanceFacts {
  family: (typeof SUBSTANCE_FAMILIES)[number];
  /** What the timings assume, completing "Typical timing ...". Matches the comments in substanceDB.ts. */
  basis: string;
  /** Other names people search by. Lowercase. */
  aliases: string[];
}

export const SUBSTANCE_FACTS: Record<string, SubstanceFacts> = {
  'substance-mdma':            { family: 'Empathogens',   basis: 'when swallowed', aliases: ['ecstasy', 'molly', 'xtc'] },
  'substance-mda':             { family: 'Empathogens',   basis: 'when swallowed', aliases: ['sass'] },
  'substance-lsd':             { family: 'Psychedelics',  basis: 'when held under the tongue', aliases: ['acid', 'tabs'] },
  'substance-psilocybin':      { family: 'Psychedelics',  basis: 'when swallowed', aliases: ['mushrooms', 'shrooms', 'truffles'] },
  'substance-2cb':             { family: 'Psychedelics',  basis: 'when swallowed', aliases: ['2cb', 'nexus'] },
  'substance-mescaline':       { family: 'Psychedelics',  basis: 'when swallowed', aliases: ['peyote', 'san pedro'] },
  'substance-dmt':             { family: 'Psychedelics',  basis: 'when smoked', aliases: ['changa'] },
  'substance-ketamine':        { family: 'Dissociatives', basis: 'when snorted', aliases: ['ket', 'special k'] },
  'substance-alcohol':         { family: 'Depressants',   basis: 'for one standard drink', aliases: ['beer', 'wine', 'spirits', 'ethanol'] },
  'substance-ghb':             { family: 'Depressants',   basis: 'when swallowed', aliases: ['liquid ecstasy'] },
  'substance-cocaine':         { family: 'Stimulants',    basis: 'when snorted', aliases: ['coke', 'blow'] },
  'substance-amphetamine':     { family: 'Stimulants',    basis: 'when swallowed', aliases: ['speed'] },
  'substance-caffeine':        { family: 'Stimulants',    basis: 'when swallowed', aliases: ['coffee'] },
  'substance-nicotine':        { family: 'Stimulants',    basis: 'when smoked', aliases: ['cigarette', 'tobacco'] },
  'substance-3mmc':            { family: 'Stimulants',    basis: 'when swallowed', aliases: ['3mmc', 'metaphedrone'] },
  'substance-4mmc':            { family: 'Stimulants',    basis: 'when swallowed', aliases: ['4mmc', 'mcat', 'meow meow'] },
  'substance-cannabis-smoked': { family: 'Cannabis',      basis: 'when smoked', aliases: ['weed', 'marijuana', 'joint'] },
  'substance-cannabis-edible': { family: 'Cannabis',      basis: 'when eaten', aliases: ['weed', 'marijuana'] },
};
