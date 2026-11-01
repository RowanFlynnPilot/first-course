import { describe, expect, it } from 'vitest'
import { appleDevice, shortcutUrl } from './apple'

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.6 Mobile/15E148 Safari/604.1'
const IPAD_AS_MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.6 Safari/605.1.15'
const OLD_IPAD = 'Mozilla/5.0 (iPad; CPU OS 12_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/12.1 Mobile/15E148 Safari/604.1'
const ANDROID = 'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Mobile Safari/537.36'

describe('the iPhone’s own timer', () => {
  it('knows an iPhone, an iPad, and an iPad that says it is a Mac', () => {
    expect(appleDevice(IPHONE, 5)).toBe('iPhone')
    expect(appleDevice(OLD_IPAD, 5)).toBe('iPad')
    expect(appleDevice(IPAD_AS_MAC, 5)).toBe('iPad')
  })

  it('leaves a real Mac and an Android phone alone', () => {
    expect(appleDevice(IPAD_AS_MAC, 0)).toBeNull()
    expect(appleDevice(ANDROID, 5)).toBeNull()
  })

  it('runs the Shortcut by name with the seconds left as its text input', () => {
    expect(shortcutUrl(900)).toBe('shortcuts://run-shortcut?name=First%20Course%20timer&input=text&text=900')
    expect(() => shortcutUrl(0)).toThrow()
  })
})
