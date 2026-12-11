import { describe, expect, it } from 'vite-plus/test'
import { fmt, mixWhite, parseHex, rgbOf } from '@/pdf/color'

const FALLBACK: [number, number, number] = [26, 26, 26]

describe('fmt', () => {
    it('rounds to two decimals', () => {
        expect(fmt(0.123456)).toBe('0.12')
        expect(fmt(0.125)).toBe('0.13')
    })

    it('drops trailing zeros so operands stay short', () => {
        expect(fmt(1)).toBe('1')
        expect(fmt(0.5)).toBe('0.5')
        expect(fmt(0)).toBe('0')
    })
})

describe('parseHex', () => {
    it('parses six-digit hex with and without the hash', () => {
        expect(parseHex('#0d766e')).toEqual([13, 118, 110])
        expect(parseHex('0d766e')).toEqual([13, 118, 110])
    })

    it('expands three-digit shorthand', () => {
        expect(parseHex('#f0a')).toEqual([255, 0, 170])
    })

    it('is case insensitive', () => {
        expect(parseHex('#0D766E')).toEqual(parseHex('#0d766e'))
    })

    it('falls back to near-black on malformed input', () => {
        expect(parseHex('nonsense')).toEqual(FALLBACK)
        expect(parseHex('#12345')).toEqual(FALLBACK)
        expect(parseHex('')).toEqual(FALLBACK)
    })
})

describe('rgbOf', () => {
    it('normalises to a device-RGB operand string', () => {
        expect(rgbOf('#ffffff')).toBe('1 1 1')
        expect(rgbOf('#000000')).toBe('0 0 0')
    })
})

describe('mixWhite', () => {
    it('returns the colour untouched at full amount', () => {
        expect(mixWhite('#000000', 1)).toBe('0 0 0')
    })

    it('returns pure white at zero amount', () => {
        expect(mixWhite('#0d766e', 0)).toBe('1 1 1')
    })

    it('blends toward white in between', () => {
        expect(mixWhite('#000000', 0.5)).toBe('0.5 0.5 0.5')
    })
})
