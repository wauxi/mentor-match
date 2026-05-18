const WEIGHTS = {
  category: 30,
  tags: 25,
  goal: 20,
  level: 15,
  format: 10,
}

const FORMAT_LABELS_RU = {
  online: 'онлайн',
  offline: 'офлайн',
  hybrid: 'гибрид',
  any: 'любой формат',
}

function normalizeFormat(value) {
  const v = normalizeText(value)
  if (!v) return null
  // legacy → canonical (на случай несинхронных данных)
  if (v === 'regular') return 'online'
  if (v === 'case_review') return 'offline'
  if (v === 'one_time') return 'any'
  if (['online', 'offline', 'hybrid', 'any'].includes(v)) return v
  return null
}

function formatCompatibility(a, b) {
  const x = normalizeFormat(a)
  const y = normalizeFormat(b)
  if (!x || !y) return 0.5
  if (x === 'any' || y === 'any') return 1
  if (x === 'hybrid' || y === 'hybrid') return 1
  if (x === y) return 1
  return 0
}

function normalizeText(value) {
  return String(value ?? '').trim().toLowerCase()
}

function toArray(value) {
  if (Array.isArray(value)) return value
  if (!value) return []
  return String(value)
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean)
}

function buildSet(values) {
  return new Set(values.map((item) => normalizeText(item)).filter(Boolean))
}

function jaccard(aSet, bSet) {
  if (aSet.size === 0 && bSet.size === 0) return 0
  const intersection = [...aSet].filter((value) => bSet.has(value)).length
  const union = new Set([...aSet, ...bSet]).size
  return union === 0 ? 0 : intersection / union
}

function levelToNumber(level) {
  const map = {
    junior: 1,
    beginner: 1,
    trainee: 1,
    middle: 2,
    intermediate: 2,
    senior: 3,
    lead: 4,
    principal: 5,
  }
  return map[normalizeText(level)] ?? 2
}

function getGoalText(profile) {
  const fromRequest = normalizeText(profile?.request)
  if (fromRequest) return fromRequest

  const fromGoal = normalizeText(profile?.goal)
  if (fromGoal) return fromGoal

  const goals = toArray(profile?.goals)
  return normalizeText(goals.join(' '))
}

function extractKeywords(goalText) {
  return goalText
    .split(/\s+/)
    .map((word) => word.replace(/[^a-zа-я0-9+#]/gi, ''))
    .filter((word) => word.length >= 3)
}

function getCategory(profile) {
  return normalizeText(profile?.industry)
}

export function isRelevantCategory(myProfile, candidate) {
  const myCategory = getCategory(myProfile)
  const candidateCategory = getCategory(candidate)

  if (!myCategory || !candidateCategory) return false
  return myCategory === candidateCategory
}

export function scoreCandidate(myProfile, candidate) {
  const reasons = []

  let categoryScore = 0
  if (isRelevantCategory(myProfile, candidate)) {
    categoryScore = 1
    reasons.push(`Совпадает категория: ${candidate.industry}`)
  }

  const myTags = buildSet(toArray(myProfile?.tags))
  const candidateTags = buildSet(toArray(candidate?.tags))
  const tagScore = jaccard(myTags, candidateTags)
  if (tagScore > 0) {
    const commonTags = [...myTags].filter((tag) => candidateTags.has(tag)).slice(0, 3)
    if (commonTags.length) {
      reasons.push(`Общие теги: ${commonTags.join(', ')}`)
    }
  }

  const goalKeywords = extractKeywords(getGoalText(myProfile))
  const candidateGoalBlob = normalizeText(
    `${candidate?.bio ?? ''} ${candidate?.request ?? ''} ${candidate?.goal ?? ''} ${(candidate?.tags ?? []).join(' ')}`,
  )
  const matchedKeywords = goalKeywords.filter((keyword) => candidateGoalBlob.includes(keyword))
  const goalScore = goalKeywords.length
    ? Math.min(1, matchedKeywords.length / Math.min(goalKeywords.length, 3))
    : 1
  if (goalScore > 0) {
    reasons.push('Кандидат релевантен вашей цели')
  }

  const myLevel = levelToNumber(myProfile?.current_level)
  const candidateLevel = levelToNumber(candidate?.current_level)
  const levelDelta = candidateLevel - myLevel

  let levelScore
  if (levelDelta === 1 || levelDelta === 2) levelScore = 1
  else if (levelDelta === 0) levelScore = 0.6
  else if (levelDelta === 3) levelScore = 0.5
  else if (levelDelta >= 4) levelScore = 0.25
  else levelScore = 0

  if (levelScore >= 0.9) {
    reasons.push('Идеальная разница в уровне')
  } else if (levelScore >= 0.6) {
    reasons.push('Близкий уровень взаимодействия')
  }

  const formatScore = formatCompatibility(myProfile?.format, candidate?.format)
  if (formatScore >= 1) {
    const myFmt = normalizeFormat(myProfile?.format)
    const candFmt = normalizeFormat(candidate?.format)
    if (myFmt && candFmt && myFmt === candFmt) {
      reasons.push(`Совпадает формат: ${FORMAT_LABELS_RU[myFmt]}`)
    } else if (candFmt) {
      reasons.push(`Совместимый формат: ${FORMAT_LABELS_RU[candFmt]}`)
    }
  }

  const rawScore =
    categoryScore * WEIGHTS.category +
    tagScore * WEIGHTS.tags +
    goalScore * WEIGHTS.goal +
    levelScore * WEIGHTS.level +
    formatScore * WEIGHTS.format

  return {
    score: Math.round(Math.min(100, rawScore)),
    reasons: reasons.slice(0, 3),
  }
}

export function rankFeed(myProfile, feed) {
  const enriched = (feed ?? []).map((candidate) => {
    const { score, reasons } = scoreCandidate(myProfile, candidate)
    return {
      ...candidate,
      match_score: score,
      match_reasons: reasons,
      category_relevant: isRelevantCategory(myProfile, candidate),
    }
  })

  const relevant = enriched
    .filter((item) => item.category_relevant)
    .sort((a, b) => b.match_score - a.match_score)

  const fallback = enriched
    .filter((item) => !item.category_relevant)
    .sort((a, b) => b.match_score - a.match_score)

  return [...relevant, ...fallback]
}
