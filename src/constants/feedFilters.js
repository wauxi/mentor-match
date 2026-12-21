export const FEED_FILTER_DEFAULTS = { format: null, commitment: null }

export function hasActiveFilters(filters) {
  return Object.keys(FEED_FILTER_DEFAULTS).some(
    (k) => filters?.[k] !== FEED_FILTER_DEFAULTS[k],
  )
}
