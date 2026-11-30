import { describe, expect, it } from 'vitest'
import { categories } from './categories'

// Mirrors backend `ActivityCategory` values; catches drift that makes POST /activities/ return 400.
const backendCategoryValues = [
  'tennis',
  'running',
  'hiking',
  'cycling',
  'swimming',
  'football',
  'basketball',
  'yoga',
  'fitness',
  'board_games',
  'video_games',
  'cinema',
  'museum',
  'restaurant',
  'coffee',
  'drinks',
  'language_exchange',
  'networking',
  'volunteering',
  'other',
]

describe('categories', () => {
  it('only offers keys the API accepts', () => {
    const keys = categories.map((category) => category.key)
    expect(new Set(keys).size).toBe(keys.length)
    expect(keys.every((key) => backendCategoryValues.includes(key))).toBe(true)
  })
})
