// "Know your stove": ten minutes with two pans and water, before the first
// cook. Every recipe names a heat, and every stove has its own idea of what
// that means; this finds the cook's. It is not a recipe: it teaches no skill,
// unlocks nothing, and nothing about it is stored (locked decisions 3 and 11).
// Its steps follow the rules for a recipe's: the fan before high heat, each
// burner turned off, an oven mitt on a handle that has been over heat.

import type { EquipmentId } from './equipment'

export interface StoveStep {
  readonly text: string
  readonly why: string | null
}

/** One mark on the dial: what it looks like on this stove, and what the recipes use it for. */
export interface StoveSetting {
  readonly name: string
  readonly looks: string
  readonly uses: string
}

export const STOVE_MINUTES = 10

export const STOVE_EQUIPMENT: readonly EquipmentId[] = ['small-saucepan', 'large-skillet', 'measuring-cups', 'small-bowl', 'oven-mitts']

export const STOVE_STEPS: readonly StoveStep[] = [
  {
    text: 'Look at the dial of a front burner. Most run from Low through numbers to High. In these recipes, low is the lowest mark, medium is the middle of the dial, and high is the highest mark; medium-low and medium-high sit halfway between. Turn on the stove fan, and fill a small bowl with cold water for later.',
    why: 'A dial is only a promise. The same mark is hotter on one stove than on another, so the recipes also say what to look for.',
  },
  {
    text: 'Measure 2 cups of cold water into the small saucepan, set it on the burner, and turn the burner to high. Watch the bottom of the pan: tiny bubbles cling to it, then threads of them rise. When bubbles break all across the surface, that is a boil. Notice how long it took.',
    why: 'Two cups boil in a few minutes. A large pot of pasta water takes about 15, which is why a recipe starts it early.',
  },
  {
    text: 'Turn the dial to its lowest setting and count the seconds until the boil dies down. On gas or induction it is at once. On an electric coil or a radiant glass top it can take half a minute or more, because the burner itself stays hot.',
    why: 'That lag is why a recipe here takes the pan off an electric burner when something has to stop cooking now, such as eggs.',
  },
  {
    text: 'Now find your simmer. If small bubbles still break the surface steadily but lazily after a minute on low, that is it. If not, nudge the dial up a little at a time, waiting a full minute after each nudge, until they do. Remember where the dial sits. Then turn off the burner and leave the saucepan where it is to cool.',
    why: 'A simmer cooks a sauce without scorching it or spitting it across the stove. It usually sits between low and medium-low.',
  },
  {
    text: 'This step and the next need a 12-inch skillet of cast iron or stainless steel. A pan with a nonstick coating is never heated empty: with one, skip to the last step. Set the dry skillet, with no oil in it, on another burner and turn that burner to medium. After 2 minutes, dip your fingers in the bowl of water and flick a few drops into the pan.',
    why: 'At medium the drops sizzle and are gone in 2 or 3 seconds: hot enough that butter foams at once and food sizzles gently. Only ever flick water into a dry pan; in hot oil it spits.',
  },
  {
    text: 'Turn the burner to medium-high, wait 2 minutes, and flick again: the drops hiss and vanish almost at once. Turn it to high for 1 more minute and flick once more. Now the drops pull into beads that skate across the pan. If they only hiss, wait 1 more minute and flick again, then stop either way.',
    why: 'Skating beads mean a pan hot enough to sear. Oil in a pan that hot smokes within a minute, which is why the recipes turn the fan on first and never walk away from a pan on high. An empty pan keeps getting hotter the longer it sits, so beads a flick early mean yours heats fast: in a recipe, trust the cue (the butter, the shimmer) over the dial. A wisp of smoke off a dry cast-iron pan is its seasoning, not a fire: go on to the last step. If the smoke alarm goes off anyway, turn the heat down; never leave the pan to deal with it.',
  },
  {
    text: 'Turn off the burner under the skillet, and check that the saucepan’s is off too. Leave the skillet where it is: cast iron stays too hot to touch for half an hour or more. If it has to move, put an oven mitt on the handle and set it on a cool burner, never on the counter. Turn off the stove fan when the pans have cooled.',
    why: 'A pan that looks cold can still burn. From here on, any handle that has been over heat gets an oven mitt.',
  },
]

export const STOVE_SETTINGS: readonly StoveSetting[] = [
  { name: 'Low', looks: 'The lowest mark on the dial.', uses: 'Steaming rice once it has boiled, and keeping food warm.' },
  { name: 'Medium-low', looks: 'Butter foams without browning.', uses: 'Scrambled eggs, grilled cheese, and garlic warming in oil.' },
  { name: 'Medium', looks: 'Drops of water sizzle away in 2 or 3 seconds.', uses: 'Most everyday cooking: onions softening, a sauce coming together.' },
  { name: 'Medium-high', looks: 'Drops vanish at once, and oil shimmers.', uses: 'Browning: fried eggs with crisp edges. The most a nonstick pan takes.' },
  { name: 'High', looks: 'Drops bead up and skate across the pan.', uses: 'Boiling water. A hard sear too, with the fan on and you at the stove.' },
]
