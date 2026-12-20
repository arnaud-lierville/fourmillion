import { describe, expect, it } from 'vitest'
import { formatNumber } from './text'

describe('formatNumber', () => {
  it('groupe les milliers par une espace insécable', () => {
    expect(formatNumber(347)).toBe('347')
    expect(formatNumber(3407)).toMatch(/^3[\u00a0\u202f]407$/)
    expect(formatNumber(10000)).toMatch(/^10[\u00a0\u202f]000$/)
  })
})
