import { describe, expect, it } from 'vitest'
import { formatMoney, parseAmount } from './lib'

describe('parseAmount', () => {
  it('accepts rupee paste and commas', () => {
    expect(parseAmount('₹1,200')).toBe(120000)
    expect(parseAmount('$12.50')).toBe(1250)
  })

  it('rejects scientific notation and empty values', () => {
    expect(parseAmount('1e4')).toBeNull()
    expect(parseAmount('')).toBeNull()
    expect(parseAmount('0')).toBeNull()
  })

  it('stores integer paise', () => {
    expect(parseAmount('0.10')).toBe(10)
    expect(parseAmount('0.1')).toBe(10)
  })
})

describe('formatMoney', () => {
  it('formats minor units as rupees', () => {
    expect(formatMoney(120000, 'INR')).toContain('1,200')
  })
})
