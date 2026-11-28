import { useCallback, useEffect, useState } from 'react'

export function useApiList<T>(load: () => Promise<T[]>) {
  const [items, setItems] = useState<T[]>([])
  const [error, setError] = useState(false)
  const [loading, setLoading] = useState(true)
  const [revision, setRevision] = useState(0)

  const reload = useCallback(() => {
    setLoading(true)
    setError(false)
    setRevision((value) => value + 1)
  }, [])

  useEffect(() => {
    let active = true
    load()
      .then((next) => {
        if (active) setItems(next)
      })
      .catch(() => {
        if (active) {
          setItems([])
          setError(true)
        }
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [load, revision])

  return { items, error, loading, reload }
}
