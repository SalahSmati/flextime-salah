import type { IconName } from '../components/Icon'

export type CategoryTint = 'sage' | 'sky' | 'sand'

export type Category = {
  key: string
  label: string
  icon: IconName
  tint: CategoryTint
}

/**
 * Keys must match backend `ActivityCategory` values (GET /api/v1/categories/).
 * Labels/icons are presentation-only and can be friendlier than the API values.
 */
export const categories: Category[] = [
  { key: 'coffee', label: 'Coffee', icon: 'coffee', tint: 'sand' },
  { key: 'drinks', label: 'Drinks', icon: 'drinks', tint: 'sand' },
  { key: 'restaurant', label: 'A meal', icon: 'food', tint: 'sage' },
  { key: 'hiking', label: 'Outdoors', icon: 'mountain', tint: 'sage' },
  { key: 'fitness', label: 'Movement', icon: 'run', tint: 'sky' },
  { key: 'cycling', label: 'Cycling', icon: 'bike', tint: 'sage' },
  { key: 'yoga', label: 'Wellness', icon: 'heart', tint: 'sand' },
  { key: 'running', label: 'Sunshine', icon: 'sun', tint: 'sand' },
  { key: 'museum', label: 'Culture', icon: 'museum', tint: 'sky' },
  { key: 'cinema', label: 'A film', icon: 'film', tint: 'sky' },
  { key: 'language_exchange', label: 'A chat', icon: 'chat', tint: 'sage' },
  { key: 'swimming', label: 'The beach', icon: 'waves', tint: 'sky' },
  { key: 'board_games', label: 'Board games', icon: 'game', tint: 'sand' },
  { key: 'football', label: 'Sports', icon: 'ball', tint: 'sage' },
  { key: 'tennis', label: 'Tennis', icon: 'tennis', tint: 'sage' },
  { key: 'basketball', label: 'Basketball', icon: 'ball', tint: 'sage' },
  { key: 'video_games', label: 'Video games', icon: 'dice', tint: 'sky' },
  { key: 'networking', label: 'A project', icon: 'people', tint: 'sky' },
  { key: 'volunteering', label: 'Giving back', icon: 'leaf', tint: 'sage' },
  { key: 'other', label: 'Other', icon: 'spark', tint: 'sand' },
]

const categoriesByKey = new Map(categories.map((category) => [category.key, category]))

/** Unknown keys are displayed as-is instead of being mistaken for another category. */
export function getCategory(key: string): Category {
  return (
    categoriesByKey.get(key) ?? {
      key,
      label: key,
      icon: 'spark',
      tint: 'sand',
    }
  )
}
