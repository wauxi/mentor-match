// Замена Supabase в демо-режиме: те же функции, что в api.js, но данные
// вымышленные и хранятся только в этой вкладке. В базу ничего не уходит.
import { DEMO_CANDIDATES, DEMO_ME } from '../constants/demoProfiles'
import { DEMO_USER } from './demoMode'

const STATE_KEY = `demo_state_${DEMO_USER.id}`
const INITIAL_STATE = {
  me: { ...DEMO_ME, id: DEMO_USER.id, onboarding_completed: true },
  swipes: {}, // id кандидата → 'like' | 'pass'
  matches: [], // { id, user1_id, user2_id, created_at }
}

function readState() {
  try {
    return JSON.parse(sessionStorage.getItem(STATE_KEY)) ?? INITIAL_STATE
  } catch {
    return INITIAL_STATE
  }
}

function writeState(state) {
  sessionStorage.setItem(STATE_KEY, JSON.stringify(state))
}

function toProfile(candidate) {
  const profile = { ...candidate }
  delete profile.likesBack
  return profile
}

export async function getFeed(limit, offset, filters = {}) {
  const state = readState()
  const pool = DEMO_CANDIDATES.filter((c) => c.role !== state.me.role)

  // Просмотрели всех — возвращаем пропущенных, чтобы демо можно было листать дальше
  let swipes = state.swipes
  if (pool.every((c) => swipes[c.id])) {
    swipes = Object.fromEntries(Object.entries(swipes).filter(([, d]) => d === 'like'))
    writeState({ ...state, swipes })
  }

  return pool
    .filter((c) => !swipes[c.id])
    .filter((c) => !filters.format || c.format === filters.format)
    .filter((c) => !filters.commitment || c.commitment === filters.commitment)
    .slice(offset, offset + limit)
    .map(toProfile)
}

export async function getFeedV2() {
  // Эмбеддинги считаются отдельным скриптом и лежат в базе. Имитировать их не будем.
  throw new Error('embedding_missing')
}

export async function submitSwipe(candidateId, direction) {
  const state = readState()
  const candidate = DEMO_CANDIDATES.find((c) => c.id === candidateId)
  const isMatch = direction === 'like' && Boolean(candidate?.likesBack)
  const match = {
    id: `demo-match-${candidateId}`,
    user1_id: DEMO_USER.id,
    user2_id: candidateId,
    created_at: new Date().toISOString(),
  }

  writeState({
    ...state,
    swipes: { ...state.swipes, [candidateId]: direction },
    matches: isMatch ? [match, ...state.matches] : state.matches,
  })
  return { is_match: isMatch, match_id: isMatch ? match.id : null }
}

export async function getProfile(profileId) {
  const candidate = DEMO_CANDIDATES.find((c) => c.id === profileId)
  return candidate ? toProfile(candidate) : null
}

export async function getMyProfile() {
  return readState().me
}

export async function saveMyProfile(payload) {
  writeState({ ...readState(), me: payload })
}

export async function getMyMatches() {
  return readState().matches
}
