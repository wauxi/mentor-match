import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Filter, Heart, Info, Users, X } from 'lucide-react'
import {
  AnimatePresence,
  motion,
  useMotionValue,
  useTransform,
  animate,
} from 'framer-motion'
import { getFeed, getFeedV2, getMyProfile, submitSwipe } from '../utils/api'
import { rankFeed } from '../utils/matching'
import { useAuth } from '../context/useAuth'
import ProfileSheet from '../sections/ProfileSheet'
import MatchPopup from '../sections/MatchPopup'
import SwipeCard from '../sections/SwipeCard'
import FeedFilters, {
  FEED_FILTER_DEFAULTS,
  hasActiveFilters,
} from '../sections/FeedFilters'

const getSwipeCacheKey = (userId) => `swipe_state_${userId}`
const getFiltersCacheKey = (userId) => `swipe_filters_${userId}`
const getAlgoCacheKey = (userId) => `swipe_algo_${userId}`

const readAlgo = (userId) => {
  if (!userId) return 'rule'
  try {
    const v = sessionStorage.getItem(getAlgoCacheKey(userId))
    return v === 'ai' ? 'ai' : 'rule'
  } catch {
    return 'rule'
  }
}

const readSwipeCache = (userId) => {
  if (!userId) return null
  try {
    const raw = sessionStorage.getItem(getSwipeCacheKey(userId))
    if (!raw) return null
    const cached = JSON.parse(raw)
    if (!Array.isArray(cached?.feed)) return null
    const nextIndex = Number.isInteger(cached.index) ? cached.index : 0
    const safeIndex = Math.max(0, Math.min(nextIndex, cached.feed.length))
    return {
      feed: cached.feed,
      index: safeIndex,
      cardKey: Number.isInteger(cached.cardKey) ? cached.cardKey : 0,
    }
  } catch {
    return null
  }
}

const writeSwipeCache = (userId, payload) => {
  if (!userId) return
  try {
    sessionStorage.setItem(getSwipeCacheKey(userId), JSON.stringify(payload))
  } catch {
    // ignore
  }
}

const readFiltersCache = (userId) => {
  if (!userId) return null
  try {
    const raw = sessionStorage.getItem(getFiltersCacheKey(userId))
    if (!raw) return null
    const parsed = JSON.parse(raw)
    return { ...FEED_FILTER_DEFAULTS, ...parsed }
  } catch {
    return null
  }
}

const writeFiltersCache = (userId, filters) => {
  if (!userId) return
  try {
    sessionStorage.setItem(getFiltersCacheKey(userId), JSON.stringify(filters))
  } catch {
    // ignore
  }
}

export default function SwipePage() {
  const { user, userRole } = useAuth()
  const navigate = useNavigate()
  const cachedSwipeState = readSwipeCache(user.id)
  const cachedFilters = readFiltersCache(user.id)
  const cachedAlgo = readAlgo(user.id)
  const [feed, setFeed] = useState(() => cachedSwipeState?.feed ?? [])
  const [index, setIndex] = useState(() => cachedSwipeState?.index ?? 0)
  const [cardKey, setCardKey] = useState(() => cachedSwipeState?.cardKey ?? 0)
  const [loading, setLoading] = useState(() => !cachedSwipeState)
  const [error, setError] = useState('')
  const [matchPopup, setMatchPopup] = useState(false)
  const [matchedName, setMatchedName] = useState('')
  const [showSheet, setShowSheet] = useState(false)
  const [isSwiping, setIsSwiping] = useState(false)
  const [filters, setFilters] = useState(() => cachedFilters ?? { ...FEED_FILTER_DEFAULTS })
  const [showFilters, setShowFilters] = useState(false)
  const [algo, setAlgo] = useState(cachedAlgo)
  const myProfileRef = useRef(null)
  const suppressSheetOpenRef = useRef(false)
  const suppressTimerRef = useRef(null)
  const loadFeedTokenRef = useRef(0)
  const ruleChipRef = useRef(null)
  const aiChipRef = useRef(null)
  const [algoThumb, setAlgoThumb] = useState({ left: 0, width: 0 })

  useLayoutEffect(() => {
    const el = algo === 'ai' ? aiChipRef.current : ruleChipRef.current
    if (!el) return
    setAlgoThumb({ left: el.offsetLeft, width: el.offsetWidth })
  }, [algo])

  const suppressSheetOpenFor = useCallback((ms) => {
    suppressSheetOpenRef.current = true
    if (suppressTimerRef.current) clearTimeout(suppressTimerRef.current)
    suppressTimerRef.current = setTimeout(() => {
      suppressSheetOpenRef.current = false
    }, ms)
  }, [])

  useEffect(() => {
    return () => {
      if (suppressTimerRef.current) clearTimeout(suppressTimerRef.current)
    }
  }, [])

  const loadFeed = useCallback(
    async (nextFilters, nextAlgo = 'rule') => {
      const token = ++loadFeedTokenRef.current
      const requestUserId = user.id
      setLoading(true)
      setError('')
      try {
        const fetcher = nextAlgo === 'ai' ? getFeedV2 : getFeed
        const [myProfile, data] = await Promise.all([
          getMyProfile(requestUserId),
          fetcher(30, 0, nextFilters),
        ])
        if (token !== loadFeedTokenRef.current) return
        myProfileRef.current = myProfile
        const ranked =
          nextAlgo === 'ai'
            ? [...data].sort((a, b) => (b.semantic_score ?? 0) - (a.semantic_score ?? 0))
            : rankFeed(myProfile, data)
        setFeed(ranked)
        setIndex(0)
        setCardKey((k) => k + 1)
      } catch (err) {
        if (token !== loadFeedTokenRef.current) return
        const msg = err?.message?.includes('embedding_missing')
          ? 'AI-ранжирование недоступно: эмбеддинг профиля не рассчитан. Запустите скрипт scripts/embeddings/compute_embeddings.py.'
          : err.message
        setError(msg)
        setFeed([])
      } finally {
        if (token === loadFeedTokenRef.current) setLoading(false)
      }
    },
    [user.id],
  )

  useEffect(() => {
    if (cachedSwipeState) {
      // myProfile нужен для повторного rankFeed при смене фильтров — подгружаем фоном
      getMyProfile(user.id)
        .then((p) => {
          myProfileRef.current = p
        })
        .catch(() => {})
      return
    }
    loadFeed(filters, algo)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user.id, cachedSwipeState])

  useEffect(() => {
    writeSwipeCache(user.id, { feed, index, cardKey })
  }, [user.id, feed, index, cardKey])

  const candidate = useMemo(() => feed[index] ?? null, [feed, index])
  const remaining = feed.length - index

  const x = useMotionValue(0)
  const rotate = useTransform(x, [-200, 0, 200], [-12, 0, 12])
  const likeOp = useTransform(x, [0, 150], [0, 0.45])
  const passOp = useTransform(x, [-150, 0], [0.45, 0])

  const handleSwipeAction = useCallback(
    async (direction) => {
      if (!candidate || isSwiping) return

      const apiAction = direction === 'right' ? 'like' : 'pass'
      const effectiveAction =
        apiAction === 'like' && userRole && userRole === candidate.role ? 'pass' : apiAction

      suppressSheetOpenFor(650)
      setIsSwiping(true)
      setShowSheet(false)
      const snap = candidate

      const [swipeResult] = await Promise.allSettled([
        submitSwipe(snap.id, effectiveAction),
        animate(x, apiAction === 'like' ? 500 : -500, { duration: 0.3, ease: 'easeIn' }),
      ])

      x.set(0)
      setCardKey((k) => k + 1)
      setIsSwiping(false)

      if (swipeResult.status === 'fulfilled') {
        setIndex((i) => i + 1)
        if (swipeResult.value?.is_match) {
          sessionStorage.removeItem(`matches_state_${user.id}`)
          setMatchedName(snap.name ?? '')
          setMatchPopup(true)
        }
      } else {
        setError(swipeResult.reason?.message ?? 'Ошибка свайпа')
      }
    },
    [candidate, isSwiping, suppressSheetOpenFor, x, userRole, user.id],
  )

  const handleDragEnd = useCallback(
    (_, { offset, velocity }) => {
      suppressSheetOpenFor(420)
      if (offset.x > 80 || velocity.x > 400) handleSwipeAction('right')
      else if (offset.x < -80 || velocity.x < -400) handleSwipeAction('left')
    },
    [handleSwipeAction, suppressSheetOpenFor],
  )

  const handleCardClick = useCallback(() => {
    if (isSwiping) return
    if (suppressSheetOpenRef.current) return
    setShowSheet(true)
  }, [isSwiping])

  const reloadFeed = () => loadFeed(filters, algo)

  const handleFiltersChange = useCallback(
    (nextFilters) => {
      setFilters(nextFilters)
      writeFiltersCache(user.id, nextFilters)
      sessionStorage.removeItem(getSwipeCacheKey(user.id))
      loadFeed(nextFilters, algo)
    },
    [user.id, loadFeed, algo],
  )

  const handleAlgoChange = useCallback(
    (nextAlgo) => {
      if (nextAlgo === algo) return
      setAlgo(nextAlgo)
      try {
        sessionStorage.setItem(getAlgoCacheKey(user.id), nextAlgo)
      } catch {
        // ignore
      }
      sessionStorage.removeItem(getSwipeCacheKey(user.id))
      loadFeed(filters, nextAlgo)
    },
    [algo, user.id, filters, loadFeed],
  )

  const filtersActive = hasActiveFilters(filters)

  return (
    <div className="swipe">
      {/* Floating glass header */}
      <div className="swipe__header glass">
        <div>
          <h1 className="swipe__header-title">Лента</h1>
          {remaining > 0 && (
            <div className="swipe__header-count">{remaining} кандидатов</div>
          )}
        </div>
        <div className="swipe__header-actions">
          <div className="swipe__algo" role="tablist" aria-label="Алгоритм">
            <span
              className="swipe__algo-thumb"
              aria-hidden="true"
              style={{ transform: `translateX(${algoThumb.left}px)`, width: algoThumb.width }}
            />
            <button
              ref={ruleChipRef}
              type="button"
              role="tab"
              aria-selected={algo === 'rule'}
              className={'swipe__algo-chip' + (algo === 'rule' ? ' swipe__algo-chip--active' : '')}
              onClick={() => handleAlgoChange('rule')}
            >
              Классический
            </button>
            <button
              ref={aiChipRef}
              type="button"
              role="tab"
              aria-selected={algo === 'ai'}
              className={'swipe__algo-chip' + (algo === 'ai' ? ' swipe__algo-chip--active' : '')}
              onClick={() => handleAlgoChange('ai')}
            >
              AI
            </button>
          </div>
          <button
            type="button"
            className={
              'swipe__filter-btn' +
              (showFilters ? ' swipe__filter-btn--active' : '')
            }
            onClick={() => setShowFilters((s) => !s)}
            aria-label="Фильтры"
          >
            <Filter size={16} strokeWidth={2} />
            {filtersActive && !showFilters && <span className="swipe__filter-dot" />}
          </button>
        </div>
      </div>

      {showFilters && (
        <FeedFilters
          filters={filters}
          onChange={handleFiltersChange}
          onClose={() => setShowFilters(false)}
        />
      )}

      {error && <p className="swipe__error">{error}</p>}

      {/* Card layer */}
      <div className="swipe__card-layer">
        {loading ? (
          <div className="swipe__loading">
            <div className="loading-spinner" />
            <p>Подбираем кандидатов…</p>
          </div>
        ) : !candidate ? (
          <div className="swipe__empty">
            <div className="swipe__empty-icon">
              <Users size={32} strokeWidth={1.5} />
            </div>
            <div className="swipe__empty-text">
              <div className="swipe__empty-title">Кандидаты закончились</div>
              <div className="swipe__empty-hint">Загляните позже — появятся новые</div>
            </div>
            <button type="button" className="swipe__empty-btn" onClick={reloadFeed}>
              Обновить ленту
            </button>
          </div>
        ) : (
          <motion.div
            key={cardKey}
            className="swipe-card"
            style={{ x, rotate }}
            drag={showSheet ? false : 'x'}
            dragMomentum={false}
            dragElastic={0.6}
            dragConstraints={{ left: 0, right: 0 }}
            onDragStart={() => suppressSheetOpenFor(420)}
            onDragEnd={handleDragEnd}
            onClick={handleCardClick}
            whileDrag={{ cursor: 'grabbing' }}
          >
            <SwipeCard candidate={candidate} />

            {/* Like/Pass overlay washes */}
            <motion.div 
              className="swipe-card__wash swipe-card__wash--like"
              style={{ opacity: likeOp }}
            />
            <motion.div 
              className="swipe-card__wash swipe-card__wash--pass"
              style={{ opacity: passOp }}
            />
          </motion.div>
        )}
      </div>

      {/* Floating action buttons */}
      {candidate && !loading && (
        <div className="swipe__actions">
          <button
            type="button"
            className="swipe__action"
            onClick={() => handleSwipeAction('left')}
            disabled={isSwiping}
            aria-label="Пропустить"
          >
            <X size={24} strokeWidth={2.2} />
          </button>
          <button
            type="button"
            className="swipe__action swipe__action--info"
            onClick={() => setShowSheet(true)}
            disabled={isSwiping}
            aria-label="Подробнее"
          >
            <Info size={18} strokeWidth={2} />
          </button>
          <button
            type="button"
            className="swipe__action swipe__action--like"
            onClick={() => handleSwipeAction('right')}
            disabled={isSwiping}
            aria-label="Нравится"
          >
            <Heart size={24} fill="#fff" strokeWidth={0} />
          </button>
        </div>
      )}

      {/* Profile Sheet */}
      {showSheet && candidate && (
        <ProfileSheet
          profile={candidate}
          onClose={() => setShowSheet(false)}
          showActions
          onLike={() => handleSwipeAction('right')}
          onPass={() => handleSwipeAction('left')}
        />
      )}

      {/* Match Popup */}
      <AnimatePresence>
        {matchPopup && (
          <motion.div
            key="match-popup"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <MatchPopup
              name={matchedName}
              onClose={() => setMatchPopup(false)}
              onGoMatches={() => { setMatchPopup(false); navigate('/matches') }}
            />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
