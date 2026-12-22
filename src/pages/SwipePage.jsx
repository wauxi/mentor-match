import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Filter, Heart, Info, Sparkles, Users, WifiOff, X } from 'lucide-react'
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
import { useLanguage } from '../context/useLanguage'
import ProfileSheet from '../sections/ProfileSheet'
import MatchPopup from '../sections/MatchPopup'
import SwipeCard from '../sections/SwipeCard'
import FeedFilters from '../sections/FeedFilters'
import { FEED_FILTER_DEFAULTS, hasActiveFilters } from '../constants/feedFilters'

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

async function requestFeed(userId, filters, algo) {
  try {
    const fetcher = algo === 'ai' ? getFeedV2 : getFeed
    const [myProfile, data] = await Promise.all([
      getMyProfile(userId),
      fetcher(30, 0, filters),
    ])
    const feed =
      algo === 'ai'
        ? [...data].sort((a, b) => (b.semantic_score ?? 0) - (a.semantic_score ?? 0))
        : rankFeed(myProfile, data)
    return { feed, loadError: null }
  } catch (err) {
    const aiUnavailable = err?.message?.includes('embedding_missing')
    if (!aiUnavailable) console.error(err)
    return { feed: [], loadError: aiUnavailable ? 'ai_unavailable' : 'failed' }
  }
}

function FeedMessage({ icon: Icon, title, hint, action, onAction }) {
  return (
    <div className="swipe__empty" role="status">
      <div className="swipe__empty-icon">
        <Icon size={32} strokeWidth={1.5} />
      </div>
      <div className="swipe__empty-text">
        <div className="swipe__empty-title">{title}</div>
        <div className="swipe__empty-hint">{hint}</div>
      </div>
      <button type="button" className="swipe__empty-btn" onClick={onAction}>
        {action}
      </button>
    </div>
  )
}

export default function SwipePage() {
  const { user, userRole, isDemo } = useAuth()
  const { lang, t } = useLanguage()
  const navigate = useNavigate()
  const [cachedSwipeState] = useState(() => readSwipeCache(user.id))
  const cachedFilters = readFiltersCache(user.id)
  const cachedAlgo = readAlgo(user.id)
  const [feed, setFeed] = useState(() => cachedSwipeState?.feed ?? [])
  const [index, setIndex] = useState(() => cachedSwipeState?.index ?? 0)
  const [cardKey, setCardKey] = useState(() => cachedSwipeState?.cardKey ?? 0)
  const [loading, setLoading] = useState(() => !cachedSwipeState)
  const [error, setError] = useState('')
  const [loadError, setLoadError] = useState(null) // null | 'ai_unavailable' | 'failed'
  const [matchPopup, setMatchPopup] = useState(false)
  const [matchedName, setMatchedName] = useState('')
  const [showSheet, setShowSheet] = useState(false)
  const [isSwiping, setIsSwiping] = useState(false)
  const [filters, setFilters] = useState(() => cachedFilters ?? { ...FEED_FILTER_DEFAULTS })
  const [showFilters, setShowFilters] = useState(false)
  const [algo, setAlgo] = useState(cachedAlgo)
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
  }, [algo, lang])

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

  const fetchFeed = useCallback(
    (nextFilters, nextAlgo) => {
      const token = ++loadFeedTokenRef.current
      return requestFeed(user.id, nextFilters, nextAlgo).then((result) => {
        // Пока ждали ответ, фильтры могли смениться: применяем только последний запрос
        if (token !== loadFeedTokenRef.current) return
        setFeed(result.feed)
        setLoadError(result.loadError)
        setIndex(0)
        setCardKey((k) => k + 1)
        setLoading(false)
      })
    },
    [user.id],
  )

  const loadFeed = useCallback(
    (nextFilters, nextAlgo) => {
      setLoading(true)
      setError('')
      setLoadError(null)
      return fetchFeed(nextFilters, nextAlgo)
    },
    [fetchFeed],
  )

  useEffect(() => {
    if (cachedSwipeState) return
    fetchFeed(filters, algo)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user.id, cachedSwipeState])

  useEffect(() => {
    // Не кэшируем пустую ленту, пока идёт загрузка или если она не удалась
    if (!loading && !loadError) writeSwipeCache(user.id, { feed, index, cardKey })
  }, [user.id, feed, index, cardKey, loading, loadError])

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
      setError('')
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
        console.error(swipeResult.reason)
        setError('feed.swipeError')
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
          <h1 className="swipe__header-title">{t('nav.feed')}</h1>
          {remaining > 0 && (
            <div className="swipe__header-count">{t('feed.count', { count: remaining })}</div>
          )}
        </div>
        <div className="swipe__header-actions">
          <div className="swipe__algo" role="tablist" aria-label={t('feed.algorithm')}>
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
              {t('feed.classic')}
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
            aria-label={t('feed.filters')}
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

      {error && <p className="swipe__error">{t(error)}</p>}

      {/* Card layer */}
      <div className="swipe__card-layer">
        {loading ? (
          <div className="swipe__loading">
            <div className="loading-spinner" />
            <p>{t('feed.loading')}</p>
          </div>
        ) : loadError === 'ai_unavailable' ? (
          <FeedMessage
            icon={Sparkles}
            title={t(isDemo ? 'feed.ai.demoTitle' : 'feed.ai.title')}
            hint={t(isDemo ? 'feed.ai.demoHint' : 'feed.ai.hint')}
            action={t('feed.ai.action')}
            onAction={() => handleAlgoChange('rule')}
          />
        ) : loadError ? (
          <FeedMessage
            icon={WifiOff}
            title={t('feed.failed.title')}
            hint={t('feed.failed.hint')}
            action={t('feed.failed.action')}
            onAction={reloadFeed}
          />
        ) : !candidate ? (
          <FeedMessage
            icon={Users}
            title={t('feed.empty.title')}
            hint={t(filtersActive ? 'feed.empty.filteredHint' : 'feed.empty.hint')}
            action={t(filtersActive ? 'feed.empty.filteredAction' : 'feed.empty.action')}
            onAction={filtersActive ? () => handleFiltersChange({ ...FEED_FILTER_DEFAULTS }) : reloadFeed}
          />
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
            aria-label={t('feed.pass')}
          >
            <X size={24} strokeWidth={2.2} />
          </button>
          <button
            type="button"
            className="swipe__action swipe__action--info"
            onClick={() => setShowSheet(true)}
            disabled={isSwiping}
            aria-label={t('feed.details')}
          >
            <Info size={18} strokeWidth={2} />
          </button>
          <button
            type="button"
            className="swipe__action swipe__action--like"
            onClick={() => handleSwipeAction('right')}
            disabled={isSwiping}
            aria-label={t('feed.like')}
          >
            <Heart size={24} fill="currentColor" strokeWidth={0} />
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
