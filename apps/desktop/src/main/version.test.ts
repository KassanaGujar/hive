import { describe, expect, it } from 'vitest'
import { isNewer } from './version'

describe('Mac update check compares versions', () => {
  it('sees a newer release', () => {
    expect(isNewer('0.2.1', '0.2.0')).toBe(true)
    expect(isNewer('v0.10.0', '0.9.9')).toBe(true)
    expect(isNewer('1.0', '0.99.99')).toBe(true)
  })
  it('ignores the same or an older release', () => {
    expect(isNewer('0.2.0', '0.2.0')).toBe(false)
    expect(isNewer('v0.2.0', '0.2.0')).toBe(false)
    expect(isNewer('0.1.9', '0.2.0')).toBe(false)
  })
})
