const CANONICAL_FORMATS = ['online', 'offline', 'hybrid', 'any']
const CANONICAL_URGENCY = ['low', 'medium', 'high']

export const DEFAULT_PROFILE_FORMAT = 'any'
export const DEFAULT_URGENCY = 'medium'

const FORMAT_ALIASES = {
  online: 'online',
  offline: 'offline',
  hybrid: 'hybrid',
  any: 'any',
  // legacy коды из ранних онбордингов
  regular: 'online',
  case_review: 'offline',
  one_time: 'any',
  // русские лейблы (на случай, если приходят из формы)
  онлайн: 'online',
  офлайн: 'offline',
  любой: 'any',
  гибридно: 'hybrid',
  гибрид: 'hybrid',
}

const URGENCY_ALIASES = {
  low: 'low',
  medium: 'medium',
  high: 'high',
  'не горит': 'low',
  'не срочно': 'low',
  'в течение месяца': 'medium',
  срочно: 'high',
}

function normalizeKey(value) {
  return String(value ?? '').trim().toLowerCase()
}

export function formatFromAvailability(availability) {
  const hours = Number(availability ?? 0)
  if (Number.isNaN(hours) || hours <= 0) return null
  if (hours >= 8) return 'online'
  if (hours >= 3) return 'offline'
  return 'any'
}

export function normalizeProfileFormat(value, { fallback = DEFAULT_PROFILE_FORMAT } = {}) {
  const normalized = normalizeKey(value)
  if (!normalized) return fallback

  const mapped = FORMAT_ALIASES[normalized]
  if (mapped && CANONICAL_FORMATS.includes(mapped)) return mapped

  return fallback
}

export function normalizeUrgency(value, { fallback = DEFAULT_URGENCY } = {}) {
  const normalized = normalizeKey(value)
  if (!normalized) return fallback

  const mapped = URGENCY_ALIASES[normalized]
  if (mapped && CANONICAL_URGENCY.includes(mapped)) return mapped

  return fallback
}

export const PROFILE_FORMAT_OPTIONS = [
  { value: 'online', label: 'Онлайн' },
  { value: 'offline', label: 'Офлайн' },
  { value: 'hybrid', label: 'Гибридно' },
]

export const PROFILE_URGENCY_OPTIONS = [
  { value: 'high', label: 'Срочно' },
  { value: 'medium', label: 'В течение месяца' },
  { value: 'low', label: 'Не горит' },
]

export const PROFILE_FORMAT_LABELS = {
  online: 'Онлайн',
  offline: 'Офлайн',
  hybrid: 'Гибридно',
  any: 'Любой',
}

export const PROFILE_FORMAT_LABELS_SHORT = {
  online: 'Онлайн',
  offline: 'Офлайн',
  hybrid: 'Гибрид',
  any: 'Любой',
}

export const URGENCY_LABELS = {
  low: 'Не горит',
  medium: 'В течение месяца',
  high: 'Срочно',
}

export function getProfileFormatLabel(value, { short = false, fallback = '—' } = {}) {
  const normalized = normalizeProfileFormat(value, { fallback: null })
  if (!normalized) return fallback
  return (short ? PROFILE_FORMAT_LABELS_SHORT : PROFILE_FORMAT_LABELS)[normalized] ?? fallback
}

// ── Feed filters (hard-фильтры в RPC) ──────────────────────────
// "Любой"/"Любая" = value: null = не передаётся в RPC.

export const FEED_FILTER_FORMAT_OPTIONS = [
  { value: null, label: 'Все' },
  { value: 'online', label: 'Онлайн' },
  { value: 'offline', label: 'Офлайн' },
  { value: 'hybrid', label: 'Гибридно' },
]

export const FEED_FILTER_COMMITMENT_OPTIONS = [
  { value: null, label: 'Любой' },
  { value: '1 месяц', label: '1 месяц' },
  { value: '3 месяца', label: '3 месяца' },
  { value: '6 месяцев', label: '6 месяцев' },
  { value: '1 год', label: '1 год' },
  { value: 'Бессрочно', label: 'Бессрочно' },
]

export function getUrgencyLabel(value, { fallback = '—' } = {}) {
  const normalized = normalizeUrgency(value, { fallback: null })
  if (!normalized) return fallback
  return URGENCY_LABELS[normalized] ?? fallback
}
