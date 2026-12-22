import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../context/useAuth'
import { getMyProfile } from '../utils/api'
import { useLanguage } from '../context/useLanguage'
import {
  commitmentLabel,
  copyRole,
  formatLabel,
  getInitials,
  industryLabel,
  normalizeAvatarUrl,
  roleLabel,
  urgencyLabel,
} from '../utils/ui'

const getMyProfileCacheKey = (userId) => `my_profile_state_${userId}`

const readMyProfileCache = (userId) => {
  if (!userId) return null

  try {
    const raw = sessionStorage.getItem(getMyProfileCacheKey(userId))
    if (!raw) return null

    const cached = JSON.parse(raw)
    return cached?.profile ?? null
  } catch {
    return null
  }
}

const writeMyProfileCache = (userId, profile) => {
  if (!userId) return

  try {
    sessionStorage.setItem(getMyProfileCacheKey(userId), JSON.stringify({ profile }))
  } catch {
    // ignore
  }
}

export default function MyProfilePage() {
  const { t } = useLanguage()
  const { user } = useAuth()
  const navigate = useNavigate()
  const cachedProfile = readMyProfileCache(user.id)
  const [profile, setProfile] = useState(() => cachedProfile)
  const [loading, setLoading] = useState(() => !cachedProfile)
  const [error, setError] = useState('')
  const [avatarLoadFailed, setAvatarLoadFailed] = useState(false)

  useEffect(() => {
    async function load() {
      setError('')
      try {
        const data = await getMyProfile(user.id)
        setProfile(data)
        setAvatarLoadFailed(false)
      } catch (err) {
        console.error(err)
        setError('profile.failed')
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [user.id])

  useEffect(() => {
    writeMyProfileCache(user.id, profile)
  }, [user.id, profile])

  if (loading) {
    return (
      <div className="profile-view">
        <div className="profile-view__status">{t('profile.loading')}</div>
      </div>
    )
  }

  if (!profile) {
    return (
      <div className="profile-view">
        {error && <div className="profile-view__status profile-view__status--error">{t(error)}</div>}
        {!error && <div className="profile-view__status">{t('profile.notFound')}</div>}
      </div>
    )
  }

  const avatarUrl = normalizeAvatarUrl(profile.avatar_url)
  const showAvatarImage = avatarUrl && !avatarLoadFailed
  const copy = copyRole(profile.role)

  const params = [
    profile.format && [t('profile.format'), formatLabel(t, profile.format)],
    profile.availability > 0 && [t('profile.hoursPerWeek'), profile.availability],
    profile.urgency && [t('profile.urgency'), urgencyLabel(t, profile.urgency)],
    profile.commitment && [t('profile.duration'), commitmentLabel(t, profile.commitment)],
  ].filter(Boolean)

  return (
    <div className="profile-view">
      <div className="profile-view__scroll">
        {/* Hero */}
        <section
          className="glass profile-view__hero"
          
        >
          <div className="profile-view__hero-halo" />

          <div className="profile-view__avatar">
            {showAvatarImage ? (
              <img
                src={avatarUrl}
                alt=""
                onError={() => setAvatarLoadFailed(true)}
              />
            ) : (
              <span>{getInitials(profile.name)}</span>
            )}
          </div>

          <div className="profile-view__hero-text">
            <h1 className="profile-view__name">{profile.name ?? t('common.noName')}</h1>
            <p className="profile-view__meta">
              {roleLabel(t, profile.role)}
              {profile.industry && ` · ${industryLabel(t, profile.industry)}`}
              {profile.current_level && ` · ${profile.current_level}`}
            </p>
          </div>

          <button
            type="button"
            className="glass profile-view__edit-btn"
            onClick={() => navigate('/onboarding')}
          >
            {t('profile.edit')}
          </button>
        </section>

        {error && <div className="profile-view__status profile-view__status--error">{t(error)}</div>}

        {/* Content */}
        <div className="profile-view__content">
          {profile.bio && (
            <section className="glass profile-view__section">
              <h2 className="profile-view__section-title">{t('profile.about')}</h2>
              <p className="profile-view__bio">{profile.bio}</p>
            </section>
          )}

          {profile.tags?.length > 0 && (
            <section className="glass profile-view__section">
              <h2 className="profile-view__section-title">{t('profile.skills')}</h2>
              <div className="profile-view__tags">
                {profile.tags.map((tag) => (
                  <span key={tag} className="profile-view__tag">{tag}</span>
                ))}
              </div>
            </section>
          )}

          {params.length > 0 && (
            <section className="glass profile-view__section">
              <h2 className="profile-view__section-title">{t('profile.details')}</h2>
              <div className="profile-view__rows">
                {params.map(([label, value]) => (
                  <div key={label} className="profile-view__row">
                    <span className="profile-view__row-label">{label}</span>
                    <span className="profile-view__row-value">{value}</span>
                  </div>
                ))}
              </div>
            </section>
          )}

          {(profile.goal || profile.request) && (
            <section className="glass profile-view__section">
              <h2 className="profile-view__section-title">{t('profile.goals')}</h2>
              {profile.goal && (
                <div className="profile-view__goal-block">
                  <p className="profile-view__goal-label">{t(`profile.${copy}.goal`)}</p>
                  <p className="profile-view__goal-text">{profile.goal}</p>
                </div>
              )}
              {profile.request && (
                <div className="profile-view__goal-block">
                  <p className="profile-view__goal-label">{t(`profile.${copy}.request`)}</p>
                  <p className="profile-view__goal-text">{profile.request}</p>
                </div>
              )}
            </section>
          )}
        </div>
      </div>
    </div>
  )
}
