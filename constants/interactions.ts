/**
 * Drug interaction database.
 *
 * Data is sourced from TripSit's combos.json and cross-referenced with
 * published pharmacology literature. Interaction statuses follow TripSit's
 * classification system.
 *
 * Keys are the two substance IDs joined by '+', always in alphabetical order.
 * Use getInteraction() rather than indexing directly.
 */

import { SUBSTANCE_TYPES } from '@/constants/substanceDB';
import type { StopwatchType } from '@/types/models';

export type InteractionStatus =
  | 'Dangerous'
  | 'Unsafe'
  | 'Caution'
  | 'Low Risk & Decrease'
  | 'Low Risk & No Synergy'
  | 'Low Risk & Synergy';

export interface Interaction {
  status: InteractionStatus;
  note: string;
  /** Part of `note`, word for word, shown in bold on the substance page. */
  highlight?: string;
}

// Internal map: key = sorted(idA, idB).join('+')
const INTERACTIONS: Record<string, Interaction> = {

  // ─── Dangerous (serious risk of death or severe harm) ───────────────────────

  'substance-alcohol+substance-ghb': {
    status: 'Dangerous',
    note: 'Both depress the CNS. The combination dramatically increases the risk of respiratory depression, loss of consciousness, and death.',
  },
  'substance-alcohol+substance-ketamine': {
    status: 'Dangerous',
    note: 'Both are CNS depressants. Combined they significantly increase the risk of respiratory depression and unconsciousness.',
  },
  'substance-ghb+substance-ketamine': {
    status: 'Dangerous',
    note: 'Two CNS depressants with unpredictable synergy. High risk of respiratory failure and loss of consciousness.',
  },
  'substance-4mmc+substance-mdma': {
    status: 'Dangerous',
    note: 'Both raise serotonin levels sharply, risking serotonin syndrome. Also adds cardiovascular strain and neurotoxicity risk. Sourced from TripSit\'s mephedrone + MDMA data.',
  },
  'substance-3mmc+substance-mdma': {
    status: 'Dangerous',
    note: 'Serotonin syndrome risk from both substances raising serotonin sharply. Rated by analogy to 4-MMC + MDMA, since 3-MMC is pharmacologically near-identical to 4-MMC and cross-tolerant with it per PsychonautWiki.',
  },
  'substance-4mmc+substance-mda': {
    status: 'Dangerous',
    note: 'Serotonin syndrome risk, same mechanism as 4-MMC + MDMA. Rated by analogy to that pair, given MDA\'s pharmacological similarity to MDMA.',
  },
  'substance-3mmc+substance-mda': {
    status: 'Dangerous',
    note: 'Serotonin syndrome risk, same mechanism as 4-MMC + MDMA. Rated by analogy to 4-MMC + MDMA and MDA\'s similarity to MDMA.',
  },
  // ─── Unsafe (high risk of serious harm) ─────────────────────────────────────

  'substance-alcohol+substance-cocaine': {
    status: 'Unsafe',
    note: 'The liver converts ethanol and cocaine into the cardiotoxic metabolite cocaethylene, which prolongs and increases cocaine\'s effects and cardiac strain.',
  },

  // ─── Caution (notable risk, use with care) ───────────────────────────────────

  'substance-alcohol+substance-mdma': {
    status: 'Caution',
    note: 'Alcohol adds to dehydration, overheating and strain on the heart and liver. MDMA can hide how drunk you are, so it is easy to drink too much. Many people also find that alcohol dulls the MDMA high.',
    highlight: 'Many people also find that alcohol dulls the MDMA high.',
  },
  'substance-alcohol+substance-mda': {
    status: 'Caution',
    note: 'Similar to alcohol + MDMA: dehydration and liver stress. PsychonautWiki also warns that stimulants can mask alcohol\'s depressant effects, raising the risk of over-intoxication once the MDA wears off. Alcohol may also dull the high, as it can with MDMA. Rated by analogy to alcohol + MDMA, corroborated by PsychonautWiki.',
  },
  'substance-ghb+substance-mda': {
    status: 'Caution',
    note: 'GHB\'s sedation can be masked by MDA\'s stimulant effects, then hit harder as the MDA wears off, the same risk PsychonautWiki documents for MDA + alcohol. Rated by analogy to GHB + MDMA.',
  },
  'substance-cocaine+substance-mda': {
    status: 'Caution',
    note: 'Two stimulants add cardiovascular strain. PsychonautWiki notes this combination "may increase strain on the heart." Rated by analogy to cocaine + MDMA, corroborated by PsychonautWiki.',
  },
  'substance-amphetamine+substance-mda': {
    status: 'Caution',
    note: 'Two stimulants add cardiovascular strain, similar to amphetamine + MDMA. PsychonautWiki also flags a specific risk: combining with amphetamine has been linked to mania, paranoia, and hallucinations in people coming off long-term amphetamine use. Rated by analogy to amphetamine + MDMA, corroborated by PsychonautWiki.',
  },
  'substance-alcohol+substance-amphetamine': {
    status: 'Caution',
    note: 'Amphetamine can mask the sedative effects of alcohol, leading to alcohol poisoning from underestimating intoxication.',
  },
  'substance-caffeine+substance-cocaine': {
    status: 'Caution',
    note: 'Additional cardiovascular stimulation. Increased risk of anxiety, elevated heart rate, and hypertension.',
  },
  'substance-amphetamine+substance-caffeine': {
    status: 'Caution',
    note: 'May cause excessive stimulation, anxiety, elevated heart rate, and sleep disruption.',
  },
  'substance-caffeine+substance-mdma': {
    status: 'Caution',
    note: 'Compounds cardiovascular load and dehydration. Can worsen MDMA comedown.',
  },
  'substance-2cb+substance-mescaline': {
    status: 'Caution',
    note: 'Unpredictable potentiation. Very long combined duration with risk of overwhelming effects.',
  },
  'substance-ghb+substance-mdma': {
    status: 'Caution',
    note: 'Large amounts of GHB can overwhelm MDMA\'s effects as the comedown starts, adding unpredictable sedation on top of the crash.',
  },
  'substance-amphetamine+substance-cocaine': {
    status: 'Caution',
    note: 'Two stimulants increase cardiovascular strain, and cocaine mildly blocks some of amphetamine\'s effects, so the added heart strain often isn\'t worth it.',
  },
  'substance-cocaine+substance-mdma': {
    status: 'Caution',
    note: 'Cocaine blunts some of MDMA\'s desired effects while adding cardiovascular strain and heart attack risk.',
  },
  'substance-amphetamine+substance-mdma': {
    status: 'Caution',
    note: 'Two stimulants add cardiovascular strain and can increase anxiety and uncomfortable thought loops. Amphetamine may also raise MDMA\'s neurotoxicity and body temperature.',
  },
  'substance-cocaine+substance-ghb': {
    status: 'Caution',
    note: 'Stimulants can mask GHB\'s sedation, allowing a higher effective GHB dose than intended. If the cocaine wears off first, the GHB can hit harder than expected; if the GHB wears off first, a dangerous concentration of cocaine may remain.',
  },
  'substance-cannabis-smoked+substance-lsd': {
    status: 'Caution',
    note: 'Cannabis has an unexpectedly strong and somewhat unpredictable synergy with psychedelics. Start with less cannabis than usual.',
  },
  'substance-cannabis-edible+substance-lsd': {
    status: 'Caution',
    note: 'Same unpredictable synergy as smoked cannabis + LSD, plus the edible\'s delayed onset makes timing and dosing harder to judge.',
  },
  'substance-cannabis-smoked+substance-psilocybin': {
    status: 'Caution',
    note: 'Cannabis has an unexpectedly strong and somewhat unpredictable synergy with psychedelics. Start with less cannabis than usual.',
  },
  'substance-3mmc+substance-4mmc': {
    status: 'Caution',
    note: 'Same chemical class (cathinones) with overlapping mechanisms and cross-tolerance per PsychonautWiki. Stacking adds cumulative cardiovascular and serotonergic load without clear added benefit.',
  },
  'substance-4mmc+substance-caffeine': {
    status: 'Caution',
    note: 'Additional cardiovascular stimulation; may increase anxiety and physical discomfort. Sourced from TripSit\'s mephedrone + caffeine data.',
  },
  'substance-3mmc+substance-caffeine': {
    status: 'Caution',
    note: 'Additional cardiovascular stimulation and risk of anxiety. Mirrors TripSit\'s 4-MMC + caffeine rating, since 3-MMC shares the same mechanism.',
  },
  'substance-4mmc+substance-ghb': {
    status: 'Caution',
    note: 'Stimulant effects can mask GHB\'s sedation, risking a higher effective dose than intended; if the mephedrone wears off first, the GHB may hit harder than expected. Sourced from TripSit\'s mephedrone + GHB/GBL data.',
  },
  'substance-3mmc+substance-ghb': {
    status: 'Caution',
    note: 'Stimulant effects can mask GHB\'s sedation, risking a higher effective dose than intended. Mirrors TripSit\'s 4-MMC + GHB rating, since 3-MMC shares the same mechanism.',
  },
  'substance-4mmc+substance-lsd': {
    status: 'Caution',
    note: 'Stimulant effects increase anxiety and thought-loop risk during a psychedelic experience, plus added cardiovascular strain. Sourced from TripSit\'s mephedrone + LSD data.',
  },
  'substance-3mmc+substance-lsd': {
    status: 'Caution',
    note: 'Stimulant effects increase anxiety and thought-loop risk during a psychedelic experience, plus added cardiovascular strain. Mirrors TripSit\'s 4-MMC + LSD rating.',
  },
  'substance-4mmc+substance-alcohol': {
    status: 'Caution',
    note: 'Stimulant effects can mask alcohol\'s sedation, raising the risk of underestimating intoxication, similar to alcohol + amphetamine. Rated by analogy to that pair.',
  },
  'substance-3mmc+substance-alcohol': {
    status: 'Caution',
    note: 'Stimulant effects can mask alcohol\'s sedation, raising the risk of underestimating intoxication. Rated by analogy to alcohol + amphetamine.',
  },
  'substance-4mmc+substance-cocaine': {
    status: 'Caution',
    note: 'Two stimulants add cardiovascular strain. Rated by analogy to amphetamine + cocaine.',
  },
  'substance-3mmc+substance-cocaine': {
    status: 'Caution',
    note: 'Two stimulants add cardiovascular strain. Rated by analogy to amphetamine + cocaine.',
  },
  'substance-4mmc+substance-amphetamine': {
    status: 'Caution',
    note: 'Two stimulants add cardiovascular strain. PsychonautWiki notes cross-tolerance between mephedrone and other dopaminergic stimulants. Rated by analogy to amphetamine + cocaine.',
  },
  'substance-3mmc+substance-amphetamine': {
    status: 'Caution',
    note: 'Two stimulants add cardiovascular strain, with cross-tolerance between dopaminergic stimulants per PsychonautWiki. Rated by analogy to amphetamine + cocaine.',
  },
  // Added from combos.json, same ratings as TripSit.
  'substance-cocaine+substance-lsd': {
    status: 'Caution',
    note: 'Stimulants raise anxiety and the risk of getting stuck in distressing thought loops, which can turn an LSD experience difficult.',
  },
  'substance-amphetamine+substance-lsd': {
    status: 'Caution',
    note: 'Stimulants raise anxiety and the risk of getting stuck in distressing thought loops, which can turn an LSD experience difficult.',
  },
  'substance-cocaine+substance-psilocybin': {
    status: 'Caution',
    note: 'Stimulants raise anxiety and the risk of getting stuck in distressing thought loops, which can turn a psilocybin experience difficult.',
  },
  'substance-amphetamine+substance-psilocybin': {
    status: 'Caution',
    note: 'Stimulants raise anxiety and the risk of getting stuck in distressing thought loops, which can turn a psilocybin experience difficult.',
  },
  'substance-2cb+substance-cocaine': {
    status: 'Caution',
    note: 'Stimulants raise anxiety and the risk of getting stuck in distressing thought loops, which can turn a 2C-B experience difficult. Both are also stimulating, so the combination can be physically uncomfortable.',
  },
  'substance-2cb+substance-amphetamine': {
    status: 'Caution',
    note: 'Stimulants raise anxiety and the risk of getting stuck in distressing thought loops, which can turn a 2C-B experience difficult. Both are also stimulating, so the combination can be physically uncomfortable.',
  },
  'substance-cocaine+substance-mescaline': {
    status: 'Caution',
    note: 'Stimulants raise anxiety and the risk of getting stuck in distressing thought loops, which can turn a mescaline experience difficult.',
  },
  'substance-amphetamine+substance-mescaline': {
    status: 'Caution',
    note: 'Stimulants raise anxiety and the risk of getting stuck in distressing thought loops, which can turn a mescaline experience difficult.',
  },
  'substance-cocaine+substance-dmt': {
    status: 'Caution',
    note: 'Stimulants raise anxiety and the risk of getting stuck in distressing thought loops, which can turn a DMT experience difficult.',
  },
  'substance-amphetamine+substance-dmt': {
    status: 'Caution',
    note: 'Stimulants raise anxiety and the risk of getting stuck in distressing thought loops, which can turn a DMT experience difficult.',
  },
  'substance-cannabis-edible+substance-psilocybin': {
    status: 'Caution',
    note: 'Cannabis has an unexpectedly strong and somewhat unpredictable synergy with psychedelics. An edible takes effect slowly, so it is harder to judge when the two will overlap.',
  },
  'substance-2cb+substance-cannabis-smoked': {
    status: 'Caution',
    note: 'Cannabis has an unexpectedly strong and somewhat unpredictable synergy with psychedelics. Start with less cannabis than usual.',
  },
  'substance-2cb+substance-cannabis-edible': {
    status: 'Caution',
    note: 'Cannabis has an unexpectedly strong and somewhat unpredictable synergy with psychedelics. An edible takes effect slowly, so it is harder to judge when the two will overlap.',
  },
  'substance-cannabis-smoked+substance-mescaline': {
    status: 'Caution',
    note: 'Cannabis has an unexpectedly strong and somewhat unpredictable synergy with psychedelics. Start with less cannabis than usual.',
  },
  'substance-cannabis-edible+substance-mescaline': {
    status: 'Caution',
    note: 'Cannabis has an unexpectedly strong and somewhat unpredictable synergy with psychedelics. An edible takes effect slowly, so it is harder to judge when the two will overlap.',
  },
  'substance-cannabis-smoked+substance-dmt': {
    status: 'Caution',
    note: 'Cannabis has an unexpectedly strong and somewhat unpredictable synergy with psychedelics. Start with less cannabis than usual.',
  },
  'substance-cannabis-edible+substance-dmt': {
    status: 'Caution',
    note: 'Cannabis has an unexpectedly strong and somewhat unpredictable synergy with psychedelics. An edible takes effect slowly, so it is harder to judge when the two will overlap.',
  },
  'substance-cocaine+substance-ketamine': {
    status: 'Caution',
    note: 'The combination is likely to raise blood pressure. Moving around at high doses also carries a risk of physical injury.',
  },
  'substance-cannabis-smoked+substance-cocaine': {
    status: 'Caution',
    note: 'Combining a stimulant with cannabis can raise anxiety and the risk of distressing thought loops.',
  },
  'substance-cannabis-edible+substance-cocaine': {
    status: 'Caution',
    note: 'Combining a stimulant with cannabis can raise anxiety and the risk of distressing thought loops.',
  },
  'substance-amphetamine+substance-ketamine': {
    status: 'Caution',
    note: 'The combination is likely to raise blood pressure. Moving around at high doses also carries a risk of physical injury.',
  },
  'substance-amphetamine+substance-cannabis-smoked': {
    status: 'Caution',
    note: 'Combining a stimulant with cannabis can raise anxiety and the risk of distressing thought loops.',
  },
  'substance-amphetamine+substance-cannabis-edible': {
    status: 'Caution',
    note: 'Combining a stimulant with cannabis can raise anxiety and the risk of distressing thought loops.',
  },
  'substance-amphetamine+substance-ghb': {
    status: 'Caution',
    note: 'Stimulants can mask GHB\'s sedation, making it easier to take more than intended. If the amphetamine wears off first, the GHB can become overwhelming and dangerously slow or stop breathing.',
  },

  // ─── Low Risk & Synergy ──────────────────────────────────────────────────────

  'substance-lsd+substance-mdma': {
    status: 'Low Risk & Synergy',
    note: 'The "candy flip." Generally well-tolerated. MDMA is usually taken after LSD peak to extend the experience. Cardiovascular load is elevated.',
  },
  'substance-mdma+substance-psilocybin': {
    status: 'Low Risk & Synergy',
    note: 'The "hippy flip." Reported as deeply positive. Psilocybin is often taken 1-2 hours after MDMA.',
  },
  'substance-2cb+substance-mdma': {
    status: 'Low Risk & Synergy',
    note: 'The "nexus flip." 2C-B adds a visual component to MDMA\'s empathogenic effects. Generally well-tolerated at moderate doses.',
  },
  'substance-lsd+substance-psilocybin': {
    status: 'Low Risk & Synergy',
    note: 'Intense psychedelic combination. Synergistic at low doses; high doses can be overwhelming.',
  },
  'substance-lsd+substance-mescaline': {
    status: 'Low Risk & Synergy',
    note: 'Very long and intense psychedelic experience. The combination is generally predictable if both substances are used separately first.',
  },
  'substance-mescaline+substance-psilocybin': {
    status: 'Low Risk & Synergy',
    note: 'Synergistic psychedelic experience. Long duration combined (10+ hours). Best for experienced users.',
  },
  'substance-dmt+substance-mdma': {
    status: 'Low Risk & Synergy',
    note: 'Brief psychedelic breakthrough within MDMA\'s empathogenic state. Generally reported as safe and positive.',
  },
  'substance-mda+substance-psilocybin': {
    status: 'Low Risk & Synergy',
    note: 'Similar to the hippy flip (MDMA + psilocybin). MDA\'s longer duration pairs naturally with psilocybin. Rated by analogy to MDMA + psilocybin.',
  },
  'substance-lsd+substance-mda': {
    status: 'Low Risk & Synergy',
    note: 'Very long, intense experience. Both have extended peak durations; plan for 10+ hours. Rated by analogy to MDMA + LSD.',
  },
  'substance-2cb+substance-lsd': {
    status: 'Low Risk & Synergy',
    note: 'If staggered (2C-B taken near LSD peak), generally positive with enhanced visuals. Concurrent dosing can be very intense, especially at high doses.',
  },
  'substance-cannabis-smoked+substance-mdma': {
    status: 'Low Risk & Synergy',
    note: 'Large amounts of cannabis can make the MDMA experience stronger and less predictable. Best saved for later in the experience rather than combined from the start.',
  },
  'substance-cannabis-edible+substance-mdma': {
    status: 'Low Risk & Synergy',
    note: 'Same as smoked cannabis + MDMA, with the edible\'s delayed onset adding some unpredictability to timing.',
  },
  'substance-ketamine+substance-mdma': {
    status: 'Low Risk & Synergy',
    note: 'No unexpected interactions at sensible doses, though blood pressure may rise. Moving around at high combined doses raises injury risk due to ketamine\'s dissociation.',
  },
  'substance-alcohol+substance-cannabis-smoked': {
    status: 'Low Risk & Synergy',
    note: 'In excess this combination can cause nausea and vomiting ("greening out"), but at moderate doses it\'s low risk.',
  },
  'substance-alcohol+substance-cannabis-edible': {
    status: 'Low Risk & Synergy',
    note: 'Same as alcohol + smoked cannabis, though the edible\'s delayed onset makes it easier to misjudge how much alcohol you\'ve layered on top.',
  },
  'substance-4mmc+substance-dmt': {
    status: 'Low Risk & Synergy',
    note: 'Brief psychedelic breakthrough within mephedrone\'s stimulant-entactogen state. Sourced from TripSit\'s mephedrone + DMT data.',
  },
  'substance-3mmc+substance-dmt': {
    status: 'Low Risk & Synergy',
    note: 'Brief psychedelic breakthrough within a stimulant-entactogen state. Mirrors TripSit\'s 4-MMC + DMT rating.',
  },
  'substance-4mmc+substance-psilocybin': {
    status: 'Low Risk & Synergy',
    note: 'Similar to the hippy flip (MDMA + psilocybin). Sourced from TripSit\'s mephedrone + psilocybin (mushrooms) data.',
  },
  'substance-3mmc+substance-psilocybin': {
    status: 'Low Risk & Synergy',
    note: 'Similar to the hippy flip (MDMA + psilocybin). Mirrors TripSit\'s 4-MMC + psilocybin rating.',
  },
  // Added from combos.json, same ratings as TripSit.
  'substance-mdma+substance-mescaline': {
    status: 'Low Risk & Synergy',
    note: 'TripSit rates this as low risk, with MDMA and mescaline strengthening each other. Expect it to feel stronger than either one alone.',
  },
  'substance-dmt+substance-lsd': {
    status: 'Low Risk & Synergy',
    note: 'TripSit rates this as low risk, with LSD and DMT strengthening each other. Expect it to feel stronger than either one alone.',
  },
  'substance-ketamine+substance-lsd': {
    status: 'Low Risk & Synergy',
    note: 'TripSit rates this as low risk, with LSD and ketamine strengthening each other. Expect it to feel stronger than either one alone.',
  },
  'substance-2cb+substance-psilocybin': {
    status: 'Low Risk & Synergy',
    note: 'TripSit rates this as low risk, with psilocybin and 2C-B strengthening each other. Expect it to feel stronger than either one alone.',
  },
  'substance-dmt+substance-psilocybin': {
    status: 'Low Risk & Synergy',
    note: 'TripSit rates this as low risk, with psilocybin and DMT strengthening each other. Expect it to feel stronger than either one alone.',
  },
  'substance-ketamine+substance-psilocybin': {
    status: 'Low Risk & Synergy',
    note: 'TripSit rates this as low risk, with psilocybin and ketamine strengthening each other. Expect it to feel stronger than either one alone.',
  },
  'substance-2cb+substance-dmt': {
    status: 'Low Risk & Synergy',
    note: 'TripSit rates this as low risk, with 2C-B and DMT strengthening each other. Expect it to feel stronger than either one alone.',
  },
  'substance-2cb+substance-ketamine': {
    status: 'Low Risk & Synergy',
    note: 'TripSit rates this as low risk, with 2C-B and ketamine strengthening each other. Expect it to feel stronger than either one alone.',
  },
  'substance-dmt+substance-mescaline': {
    status: 'Low Risk & Synergy',
    note: 'TripSit rates this as low risk, with mescaline and DMT strengthening each other. Expect it to feel stronger than either one alone.',
  },
  'substance-ketamine+substance-mescaline': {
    status: 'Low Risk & Synergy',
    note: 'TripSit rates this as low risk, with mescaline and ketamine strengthening each other. Expect it to feel stronger than either one alone.',
  },
  'substance-dmt+substance-ketamine': {
    status: 'Low Risk & Synergy',
    note: 'TripSit rates this as low risk, with DMT and ketamine strengthening each other. Expect it to feel stronger than either one alone.',
  },
  'substance-cannabis-smoked+substance-ketamine': {
    status: 'Low Risk & Synergy',
    note: 'TripSit rates this as low risk, with ketamine and cannabis strengthening each other. Expect it to feel stronger than either one alone.',
  },
  'substance-cannabis-edible+substance-ketamine': {
    status: 'Low Risk & Synergy',
    note: 'TripSit rates this as low risk, with ketamine and cannabis strengthening each other. Expect it to feel stronger than either one alone.',
  },
  'substance-cannabis-smoked+substance-ghb': {
    status: 'Low Risk & Synergy',
    note: 'TripSit rates this as low risk, with GHB and cannabis strengthening each other. Expect it to feel stronger than either one alone.',
  },
  'substance-cannabis-edible+substance-ghb': {
    status: 'Low Risk & Synergy',
    note: 'TripSit rates this as low risk, with GHB and cannabis strengthening each other. Expect it to feel stronger than either one alone.',
  },

  // ─── Low Risk & Decrease ─────────────────────────────────────────────────────

  'substance-alcohol+substance-psilocybin': {
    status: 'Low Risk & Decrease',
    note: 'Alcohol tends to blunt and shorten the psilocybin experience. Psilocybin can also make you feel less drunk than you are, so it is easy to drink too much. May increase nausea.',
    highlight: 'Alcohol tends to blunt and shorten the psilocybin experience.',
  },
  'substance-alcohol+substance-lsd': {
    status: 'Low Risk & Decrease',
    note: 'Alcohol tends to blunt and shorten the LSD experience. LSD can also make you feel much less drunk than you are, so it is easy to drink too much.',
    highlight: 'Alcohol tends to blunt and shorten the LSD experience.',
  },
  'substance-2cb+substance-alcohol': {
    status: 'Low Risk & Decrease',
    note: 'Alcohol tends to blunt and shorten the 2C-B experience. Feeling less is not a reason to take more of either.',
    highlight: 'Alcohol tends to blunt and shorten the 2C-B experience.',
  },
  // Added from combos.json, same ratings as TripSit.
  'substance-ghb+substance-lsd': {
    status: 'Low Risk & Decrease',
    note: 'TripSit rates this as low risk, with the combination weakening the effects. Feeling less is not a reason to take more.',
  },
  'substance-ghb+substance-psilocybin': {
    status: 'Low Risk & Decrease',
    note: 'TripSit rates this as low risk, with the combination weakening the effects. Feeling less is not a reason to take more.',
  },
  'substance-2cb+substance-ghb': {
    status: 'Low Risk & Decrease',
    note: 'TripSit rates this as low risk, with the combination weakening the effects. Feeling less is not a reason to take more.',
  },
  'substance-ghb+substance-mescaline': {
    status: 'Low Risk & Decrease',
    note: 'TripSit rates this as low risk, with the combination weakening the effects. Feeling less is not a reason to take more.',
  },
  'substance-alcohol+substance-mescaline': {
    status: 'Low Risk & Decrease',
    note: 'Alcohol tends to weaken the mescaline experience. Feeling less is not a reason to take more of either.',
    highlight: 'Alcohol tends to weaken the mescaline experience.',
  },
  'substance-alcohol+substance-dmt': {
    status: 'Low Risk & Decrease',
    note: 'Alcohol tends to weaken the DMT experience. Feeling less is not a reason to take more of either.',
    highlight: 'Alcohol tends to weaken the DMT experience.',
  },
  'substance-dmt+substance-ghb': {
    status: 'Low Risk & Decrease',
    note: 'TripSit rates this as low risk, with the combination weakening the effects. Feeling less is not a reason to take more.',
  },

  // ─── Low Risk & No Synergy ────────────────────────────────────────────────────

  'substance-caffeine+substance-lsd': {
    status: 'Low Risk & No Synergy',
    note: 'Caffeine adds little to the LSD experience. May increase anxiety. Generally unnecessary.',
  },
  'substance-caffeine+substance-psilocybin': {
    status: 'Low Risk & No Synergy',
    note: 'Low added risk but no real synergy. May add to anxiety.',
  },
  'substance-caffeine+substance-cannabis-smoked': {
    status: 'Low Risk & No Synergy',
    note: 'Common combination. May slightly increase anxiety and heart rate in some individuals.',
  },
  // Added from combos.json, same ratings as TripSit.
  'substance-2cb+substance-caffeine': {
    status: 'Low Risk & No Synergy',
    note: 'High doses of caffeine can cause anxiety that is harder to manage while tripping. Both are stimulating, so the combination may be physically uncomfortable.',
  },
  'substance-caffeine+substance-mescaline': {
    status: 'Low Risk & No Synergy',
    note: 'High doses of caffeine are uncomfortable, and psychedelics can magnify that.',
  },
  'substance-caffeine+substance-ketamine': {
    status: 'Low Risk & No Synergy',
    note: 'No unexpected interactions reported by TripSit.',
  },
  'substance-caffeine+substance-dmt': {
    status: 'Low Risk & No Synergy',
    note: 'TripSit rates this as low risk with no notable synergy.',
  },
  'substance-caffeine+substance-ghb': {
    status: 'Low Risk & No Synergy',
    note: 'TripSit rates this as low risk with no notable synergy.',
  },
  'substance-alcohol+substance-caffeine': {
    status: 'Low Risk & No Synergy',
    note: 'TripSit rates this as low risk with no notable synergy. Caffeine can make you feel less drunk than you are, but it does not reduce the alcohol\'s effects on your body.',
  },
  'substance-caffeine+substance-cannabis-edible': {
    status: 'Low Risk & No Synergy',
    note: 'TripSit rates this as low risk with no notable synergy.',
  },
};

/** Bundled substances that have interaction data, so a user-added one can use it. */
export const INTERACTION_SOURCES: StopwatchType[] = SUBSTANCE_TYPES.filter(t =>
  Object.keys(INTERACTIONS).some(key => key.split('+').includes(t.id)));

/** Id whose interaction data applies to `type`: its own, or the one the user picked for it. */
function dataId(type: StopwatchType): string {
  return type.interactionsLikeId ?? type.id;
}

function bundledName(id: string): string {
  return SUBSTANCE_TYPES.find(t => t.id === id)?.name ?? id;
}

/**
 * Look up the interaction between two substances.
 * Returns undefined if no interaction data exists for the pair.
 *
 * A user-added substance can use a bundled one's data (interactionsLikeId).
 * The note then says so, on every screen that shows it, because the data was
 * never about the user's substance itself.
 */
export function getInteraction(a: StopwatchType, b: StopwatchType): Interaction | undefined {
  if (a.id === b.id) return undefined;
  const idA = dataId(a);
  const idB = dataId(b);

  // Two entries the user treats as the same substance. There is no published
  // pair to look up, but staying silent would hide that they add up.
  if (idA === idB) {
    return {
      status: 'Caution',
      note: `Both use the interactions of ${bundledName(idA)}, so DoseAngel treats them as similar. Taking both can add up like taking more of one.`,
    };
  }

  const interaction = INTERACTIONS[[idA, idB].sort().join('+')];
  if (!interaction || (!a.interactionsLikeId && !b.interactionsLikeId)) return interaction;
  return {
    ...interaction,
    note: `Based on ${bundledName(idA)} with ${bundledName(idB)}. The real risk may be different. ${interaction.note}`,
  };
}

/** Every known interaction between `type` and the substances in `others`. */
export function getInteractionsForSubstance(
  type: StopwatchType,
  others: StopwatchType[],
): { other: StopwatchType; interaction: Interaction }[] {
  return others.flatMap(other => {
    const interaction = getInteraction(type, other);
    return interaction ? [{ other, interaction }] : [];
  });
}

/**
 * Get all pairwise interactions between the given substances.
 * Useful for checking a set of active/planned stopwatches.
 */
export function getActiveInteractions(
  types: StopwatchType[],
): { idA: string; idB: string; interaction: Interaction }[] {
  const results: { idA: string; idB: string; interaction: Interaction }[] = [];
  for (let i = 0; i < types.length; i++) {
    for (let j = i + 1; j < types.length; j++) {
      const interaction = getInteraction(types[i], types[j]);
      if (interaction) {
        results.push({ idA: types[i].id, idB: types[j].id, interaction });
      }
    }
  }
  return results;
}

/** Severity rank for sorting (lower = more severe). */
export const INTERACTION_SEVERITY: Record<InteractionStatus, number> = {
  Dangerous: 0,
  Unsafe: 1,
  Caution: 2,
  'Low Risk & Synergy': 3,
  'Low Risk & Decrease': 4,
  'Low Risk & No Synergy': 5,
};

/** Colour associated with each status (for UI badges). */
export const INTERACTION_COLOR: Record<InteractionStatus, string> = {
  Dangerous: '#FF3B30',
  Unsafe: '#FF9500',
  Caution: '#FFCC00',
  'Low Risk & No Synergy': '#34C759',
  'Low Risk & Decrease': '#30D158',
  'Low Risk & Synergy': '#30D158',
};
