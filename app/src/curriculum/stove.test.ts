import { describe, expect, it } from 'vitest'
import { EQUIPMENT } from './equipment'
import { STOVE_EQUIPMENT, STOVE_SETTINGS, STOVE_STEPS } from './stove'

// The drill is read at the stove like a recipe, so it keeps a recipe's rules.
describe('know your stove', () => {
  const texts = STOVE_STEPS.map((step) => step.text)
  const all = texts.join(' ')

  it('keeps each step to one screen, and every line a sentence', () => {
    for (const { text, why } of STOVE_STEPS) {
      expect(text.length, text).toBeLessThanOrEqual(360)
      for (const line of [text, why ?? 'None.']) expect(line, line).toMatch(/^[A-Z].*\.$/)
    }
    for (const { name, looks, uses } of STOVE_SETTINGS) {
      for (const line of [looks, uses]) expect(line, name).toMatch(/^[A-Z].*\.$/)
    }
  })

  it('turns the fan on before any burner goes to high', () => {
    const fan = texts.findIndex((text) => /stove fan/.test(text))
    const high = texts.findIndex((text) => /to high\b/.test(text))
    expect(fan).toBeGreaterThanOrEqual(0)
    expect(fan).toBeLessThanOrEqual(high)
  })

  it('turns off both burners, and names an oven mitt for a hot handle', () => {
    expect(all.match(/turn off the burner/gi)?.length).toBe(2)
    expect(all).toMatch(/oven mitt/)
    expect(STOVE_EQUIPMENT).toContain('oven-mitts')
  })

  it('never heats a nonstick pan empty, and never puts water into oil', () => {
    expect(all).toMatch(/nonstick coating is never heated empty/)
    expect(all).toMatch(/no oil in it/)
    expect(all).not.toMatch(/hot tap water/i)
  })

  it('uses only kit the catalogue has, and names the five settings the recipes use', () => {
    for (const id of STOVE_EQUIPMENT) expect(EQUIPMENT[id].name.length).toBeGreaterThan(0)
    expect(STOVE_SETTINGS.map((setting) => setting.name)).toEqual(['Low', 'Medium-low', 'Medium', 'Medium-high', 'High'])
  })
})
