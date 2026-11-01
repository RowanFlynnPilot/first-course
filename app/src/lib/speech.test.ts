// What cook mode says aloud (lib/speech.ts), and the setting that turns it on.

import { describe, expect, it } from 'vitest'
import { RECIPES } from '../curriculum/recipes'
import { memoryStorage } from './memoryStorage'
import { readAloudOn, setReadAloud, spoken, stepSpeech } from './speech'

describe('the read-aloud setting', () => {
  it('is off until the cook turns it on, per account', () => {
    const storage = memoryStorage()
    expect(readAloudOn(storage, 'rowan')).toBe(false)
    setReadAloud(storage, 'rowan', true)
    expect(readAloudOn(storage, 'rowan')).toBe(true)
    expect(readAloudOn(storage, 'someone-else')).toBe(false)
    setReadAloud(storage, 'rowan', false)
    expect(readAloudOn(storage, 'rowan')).toBe(false)
    expect(storage.length).toBe(0)
  })

  it('refuses a setting it did not write', () => {
    const storage = memoryStorage()
    storage.setItem('first-course:read-aloud:rowan', 'yes please')
    expect(() => readAloudOn(storage, 'rowan')).toThrow('The read-aloud setting saved on this phone is not on or off: yes please')
  })
})

describe('the words read aloud', () => {
  it('a step says where it is first', () => {
    expect(stepSpeech(3, 8, 'Slide the pan into the oven.')).toBe('Step 3 of 8. Slide the pan into the oven.')
  })

  it('says amounts and temperatures as a cook would', () => {
    expect(spoken('Add 1½ teaspoons of the salt.')).toBe('Add 1 and a half teaspoons of the salt.')
    expect(spoken('Add ¼ cup of water and ¾ teaspoon of pepper.')).toBe('Add a quarter cup of water and three quarters teaspoon of pepper.')
    expect(spoken('Slice into ½-inch coins.')).toBe('Slice into half-inch coins.')
    expect(spoken('Heat the oven to 425°F.')).toBe('Heat the oven to 425 degrees Fahrenheit.')
    expect(spoken('at least 165°F in the thickest part')).toBe('at least 165 degrees Fahrenheit in the thickest part')
  })

  it('leaves no fraction or degree sign in any step or timer of the menu for a voice to stumble on', () => {
    for (const recipe of RECIPES) {
      for (const step of recipe.content.steps) {
        for (const text of [step.text, step.timer?.done ?? '']) expect(spoken(text), recipe.id).not.toMatch(/[¼½¾°]/)
      }
    }
  })
})
