import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { type ApiError, searchPlaces } from '../api/client'
import type { Place } from '../api/types'

export const MIN_SEARCH_CHARS = 3 // same as MIN_QUERY_LENGTH in backend/trips/services/geocoding.py
const TYPING_PAUSE_MS = 450

function useDebounced(value: string): string {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), TYPING_PAUSE_MS)
    return () => clearTimeout(timer)
  }, [value])
  return debounced
}

export function usePlaceSearch(text: string, enabled: boolean) {
  const query = text.trim()
  const debounced = useDebounced(query)
  const { data, error, isFetching } = useQuery<Place[], ApiError>({
    queryKey: ['places', debounced.toLowerCase()],
    queryFn: ({ signal }) => searchPlaces(debounced, signal),
    enabled: enabled && debounced.length >= MIN_SEARCH_CHARS,
    staleTime: 60 * 60 * 1000,
    retry: false, // when the search is rate limited, say so and don't ask again
  })
  // Hide old results until the debounce catches up, so Enter can't pick a stale suggestion.
  const upToDate = query === debounced
  return {
    places: upToDate ? (data ?? []) : [],
    error: upToDate ? error : null,
    isSearching: !upToDate || isFetching,
  }
}
