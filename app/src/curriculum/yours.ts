// "Make it yours": how to cook a mastered recipe without its recipe. The rule
// that makes the dish work, what to swap, and what never changes for safety.
// Shown on the recipe's page once it is mastered (three good cooks, one
// Nailed it), so it never stands between a beginner and the method. It
// teaches no skill and unlocks nothing (locked decision 3).
//
// Written for the First course so far: the first recipes anyone masters. A
// swap keeps the method and its times as they are; one that brings in a
// major allergen names it, and `never` is a food-safety rule, not taste.

export interface Yours {
  /** The dish's one idea, a sentence. */
  readonly rule: string
  /** 2 or 3 changes that leave the method alone, each an instruction. */
  readonly swaps: readonly string[]
  /** What holds however the dish changes. */
  readonly never: string
}

export const YOURS: Readonly<Record<string, Yours>> = {
  'chopped-salad': {
    rule: 'Cut everything to one bite, then add salt and acid until it tastes bright.',
    swaps: [
      'Trade the feta for a drained can of chickpeas, and add a little more salt.',
      'Trade the 2 tablespoons of lemon juice for red wine vinegar.',
      'In winter, use 2 cups of cherry tomatoes, halved. The big ones taste of little then.',
    ],
    never: 'Rinse the vegetables under cold running water before you cut them, and never cut them on a board that held raw meat.',
  },
  'soft-scrambled-eggs': {
    rule: 'Low heat, constant stirring, and off the burner while they still look wet.',
    swaps: [
      'Stir in a spoonful of cream cheese (milk) as the pan comes off the heat.',
      'Finish with sliced scallions or chopped parsley in place of the pepper.',
      'Fold in a handful of grated cheddar (milk) with the last few stirs.',
    ],
    never: 'For anyone pregnant, very young, over 65, or ill, cook the eggs until they are firm, with nothing wet left.',
  },
  'aglio-e-olio': {
    rule: 'Flavor the oil gently, then let the pasta water turn it into a sauce.',
    swaps: [
      'Use any long pasta, such as linguine or bucatini. Cook it 2 minutes less than its own box says.',
      'Melt 3 anchovy fillets (fish) into the oil with the garlic, and hold back the last pinch of salt.',
      'Add the grated zest of a lemon with the parsley.',
    ],
    never: 'Make only the garlic oil you will eat tonight. Garlic kept in oil can grow the bacteria that cause botulism, and you cannot see or smell it.',
  },
  'grilled-cheese': {
    rule: 'Low heat, so the cheese melts before the bread burns.',
    swaps: [
      'Use 2 ounces of any cheese that melts, such as Swiss, fontina, or provolone.',
      'Spread a thin layer of mustard inside, or a little jam with a sharp cheddar.',
      'Spread mayonnaise (egg) on the outside in place of the butter. It browns evenly.',
    ],
    never: 'Whatever else goes inside is thin and already cooked. The pan warms a filling through; it does not cook raw meat.',
  },
  'fried-egg-rice-bowl': {
    rule: 'Something plain, something rich, and something salty in every bite.',
    swaps: [
      'Trade the sesame oil for chili crisp, and read its label: many hold peanuts or soy.',
      'Add sliced cucumber or grated carrot for crunch.',
      'Finish with a squeeze of lime in place of half the soy sauce.',
    ],
    never: 'Rice left over goes into the fridge within an hour, and is reheated only once, until it is steaming hot.',
  },
  'sheet-pan-sausage': {
    rule: 'What cooks slowly goes in first or gets cut smaller, and nothing is piled up.',
    swaps: [
      'Trade the potatoes for sweet potatoes, cut into 1-inch chunks.',
      'Trade the broccoli for cauliflower, in florets of the same size.',
      'Toss the vegetables with a teaspoon of paprika along with the pepper.',
    ],
    never: 'Buy a sausage whose label says fully cooked. This method only heats it through; a raw one has to reach a safe temperature in the middle.',
  },
}

/** A recipe's "Make it yours", or null for one that has none yet. */
export function yoursFor(recipeId: string): Yours | null {
  return YOURS[recipeId] ?? null
}
