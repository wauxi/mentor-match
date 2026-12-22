import {
  COMMITMENT_OPTIONS,
  normalizeProfileFormat,
  normalizeUrgency,
} from '../constants/profileEnums'

export function getInitials(name) {
  if (!name) return '?'
  return name.split(' ').map((w) => w[0]).join('').toUpperCase().slice(0, 2)
}

const PROFILE_COLOR_PALETTE = [
  '#c8d4ff', // soft blue
  '#ffd6e0', // pink
  '#d4f0e8', // mint
  '#fff3cd', // yellow
  '#ffe8d6', // peach
  '#e0d4ff', // lavender
]

export function getProfileColor(seed) {
  const key = String(seed ?? '')
  if (!key) return PROFILE_COLOR_PALETTE[0]
  let hash = 0
  for (let i = 0; i < key.length; i++) {
    hash = (hash * 31 + key.charCodeAt(i)) >>> 0
  }
  return PROFILE_COLOR_PALETTE[hash % PROFILE_COLOR_PALETTE.length]
}

export function normalizeAvatarUrl(avatarUrl) {
  if (!avatarUrl) return null
  if (/^(https?|blob):/.test(avatarUrl)) return avatarUrl
  return null
}

// Подписи к значениям из базы. t — функция перевода из useLanguage.

export function roleLabel(t, role) {
  return role === 'mentor' || role === 'mentee' ? t(`role.${role}`) : (role ?? '')
}

// У наставника и наставляемого разные подписи к одним и тем же полям
export function copyRole(role) {
  return role === 'mentor' ? 'mentor' : 'mentee'
}

export function formatLabel(t, value) {
  const format = normalizeProfileFormat(value, { fallback: null })
  return format ? t(`format.${format}`) : String(value ?? '—')
}

export function urgencyLabel(t, value) {
  const urgency = normalizeUrgency(value, { fallback: null })
  return urgency ? t(`urgency.${urgency}`) : String(value ?? '—')
}

export function commitmentLabel(t, value) {
  const option = COMMITMENT_OPTIONS.find((o) => o.value === value)
  return option ? t(option.label) : value
}

export function industryLabel(t, value) {
  return value === 'Другое' ? t('industry.other') : value
}

// Причина подбора: { key, params } из matching.js
export function reasonLabel(t, reason) {
  // Лента, сохранённая во вкладке до появления переводов, хранит готовый текст
  if (typeof reason === 'string') return reason
  const { key, params = {} } = reason
  if (key === 'reason.industry') return t(key, { value: industryLabel(t, params.value) })
  if (key.startsWith('reason.format')) return t(key, { value: formatLabel(t, params.value) })
  return t(key, params)
}
