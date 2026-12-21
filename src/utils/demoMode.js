// Флаг демо-режима. Живёт в sessionStorage: закрыли вкладку — демо закончилось.
const DEMO_KEY = 'mm_demo'

export const DEMO_USER = { id: 'demo-user', email: null }

export function isDemoMode() {
  try {
    return sessionStorage.getItem(DEMO_KEY) === '1'
  } catch {
    return false
  }
}

// Страницы кэшируют состояние под ключами вида `<name>_demo-user`
function clearDemoStorage() {
  for (const storage of [sessionStorage, localStorage]) {
    Object.keys(storage)
      .filter((key) => key === DEMO_KEY || key.endsWith(`_${DEMO_USER.id}`))
      .forEach((key) => storage.removeItem(key))
  }
}

export function enterDemoMode() {
  try {
    clearDemoStorage()
    sessionStorage.setItem(DEMO_KEY, '1')
    return true
  } catch {
    return false
  }
}

export function leaveDemoMode() {
  try {
    clearDemoStorage()
  } catch {
    // ignore
  }
}
