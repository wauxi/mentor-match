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

// Подписи — ключи переводов из src/i18n
export const PROFILE_FORMAT_OPTIONS = [
  { value: 'online', label: 'format.online' },
  { value: 'offline', label: 'format.offline' },
  { value: 'hybrid', label: 'format.hybrid' },
]

// В базе срок хранится русским текстом, поэтому value менять нельзя
export const COMMITMENT_OPTIONS = [
  { value: '1 месяц', label: 'commitment.month1' },
  { value: '3 месяца', label: 'commitment.month3' },
  { value: '6 месяцев', label: 'commitment.month6' },
  { value: '1 год', label: 'commitment.year1' },
  { value: 'Бессрочно', label: 'commitment.open' },
]

export const FEED_FILTER_FORMAT_OPTIONS = [
  { value: null, label: 'filters.all' },
  ...PROFILE_FORMAT_OPTIONS,
]

export const FEED_FILTER_COMMITMENT_OPTIONS = [
  { value: null, label: 'filters.any' },
  ...COMMITMENT_OPTIONS,
]
