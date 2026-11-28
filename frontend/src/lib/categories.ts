import type { IconName } from '../components/Icon'

export type CategoryTint = 'sage' | 'sky' | 'sand'

export type Category = {
  key: string
  label: string
  icon: IconName
  tint: CategoryTint
}

/** Static presentation metadata; every category uses one of three tints. */
export const categories: Category[] = [
  { key: 'coffee', label: 'Coffee', icon: 'coffee', tint: 'sand' },
  { key: 'food', label: 'A meal', icon: 'food', tint: 'sage' },
  { key: 'outdoors', label: 'Outdoors', icon: 'mountain', tint: 'sage' },
  { key: 'movement', label: 'Movement', icon: 'run', tint: 'sky' },
  { key: 'drinks', label: 'Drinks', icon: 'drinks', tint: 'sand' },
  { key: 'games', label: 'Games', icon: 'dice', tint: 'sky' },
  { key: 'cycling', label: 'Cycling', icon: 'bike', tint: 'sage' },
  { key: 'wellness', label: 'Wellness', icon: 'heart', tint: 'sand' },
  { key: 'sunshine', label: 'Sunshine', icon: 'sun', tint: 'sand' },
  { key: 'culture', label: 'Culture', icon: 'museum', tint: 'sky' },
  { key: 'cinema', label: 'A film', icon: 'film', tint: 'sky' },
  { key: 'conversation', label: 'A chat', icon: 'chat', tint: 'sage' },
  { key: 'beach', label: 'The beach', icon: 'waves', tint: 'sky' },
  { key: 'board', label: 'Board games', icon: 'game', tint: 'sand' },
  { key: 'sports', label: 'Sports', icon: 'ball', tint: 'sage' },
  { key: 'surprise', label: 'A surprise', icon: 'spark', tint: 'sand' },
  { key: 'work', label: 'A project', icon: 'archive', tint: 'sky' },
  { key: 'study', label: 'Studying', icon: 'grid', tint: 'sage' },
  { key: 'music', label: 'Music', icon: 'spark', tint: 'sky' },
  { key: 'volunteer', label: 'Giving back', icon: 'leaf', tint: 'sage' },
  {key : 'other', label: 'Other', icon: 'spark', tint: 'sand'},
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
