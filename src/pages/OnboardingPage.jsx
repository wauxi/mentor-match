import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Plus } from 'lucide-react'
import { useAuth } from '../context/useAuth'
import { useLanguage } from '../context/useLanguage'
import { upsertOnboardingProfile, getMyProfile, uploadAvatar } from '../utils/api'
import { copyRole, getInitials, industryLabel } from '../utils/ui'
import {
  COMMITMENT_OPTIONS,
  PROFILE_FORMAT_OPTIONS,
  normalizeProfileFormat,
} from '../constants/profileEnums'

const INDUSTRIES = ['IT', 'Fintech', 'EdTech', 'Healthcare', 'Marketing', 'Design', 'Startup', 'Другое']
const LEVELS = ['Junior', 'Middle', 'Senior', 'Lead']
const NAME_MAX = 20
const BIO_MAX = 300
const GOAL_MAX = 300
const REQUEST_MAX = 300

const BASE_SKILLS = [
  'Product', 'Agile', 'B2B', 'SaaS', 'MVP', 'Growth',
  'Strategy', 'Data', 'Design', 'Marketing', 'Leadership', 'Sales',
  'React', 'Vue', 'Angular', 'TypeScript', 'JavaScript', 'Next.js',
  'CSS', 'Testing', 'Node.js', 'Python', 'PostgreSQL', 'SQL',
  'Docker', 'AWS', 'Microservices', 'REST API', 'GraphQL', 'ML',
  'Data Science', 'Analytics', 'TensorFlow',
  'Product Strategy', 'User Research', 'Roadmapping', 'Metrics',
  'Figma', 'UI/UX', 'Design Systems', 'Accessibility', 'Prototyping',
  'Architecture', 'Code Review', 'Career Growth', 'Startup',
]

const TOTAL = 3
const STEP_TITLES = ['profile.about', 'profile.goals', 'profile.details']
const REQUIRED_ERROR = 'form.error.required'

const STEP_FIELD_ORDER = {
  1: ['role', 'name'],
  2: ['goal', 'request', 'industry', 'level'],
  3: ['format', 'availability', 'skills', 'commitment'],
}

const autoResize = (el) => {
  if (!el) return
  el.style.height = 'auto'
  el.style.height = `${el.scrollHeight}px`
}

export default function OnboardingPage() {
  const { user, profileComplete, refreshProfile } = useAuth()
  const { t } = useLanguage()
  const navigate = useNavigate()
  const fileRef = useRef(null)
  const scrollRef = useRef(null)
  const draftHydratedRef = useRef(false)
  const bioRef = useRef(null)
  const goalRef = useRef(null)
  const requestRef = useRef(null)

  const roleRef = useRef(null)
  const nameRef = useRef(null)
  const industryRef = useRef(null)
  const levelRef = useRef(null)
  const formatRef = useRef(null)
  const availabilityRef = useRef(null)
  const skillsRef = useRef(null)
  const commitmentRef = useRef(null)

  const [profileLoading, setProfileLoading] = useState(true)
  const [step, setStep] = useState(1)

  const [photoFile, setPhotoFile] = useState(null)
  const [photoPreview, setPhotoPreview] = useState(null)
  const [avatarUrl, setAvatarUrl] = useState(null)
  const [role, setRole] = useState('mentee')
  const [name, setName] = useState('')
  const [bio, setBio] = useState('')

  const [industry, setIndustry] = useState('')
  const [level, setLevel] = useState('')
  const [format, setFormat] = useState('')
  const [skills, setSkills] = useState([])
  const [extraSkills, setExtraSkills] = useState([])

  const [availability, setAvailability] = useState('')
  const [availabilityError, setAvailabilityError] = useState('')

  const [goal, setGoal] = useState('')
  const [request, setRequest] = useState('')
  const [commitment, setCommitment] = useState('')

  const [error, setError] = useState('')
  const [fieldErrors, setFieldErrors] = useState({})
  const [loading, setLoading] = useState(false)
  const storageKey = `onboarding_draft_${user.id}`

  useEffect(() => {
    async function loadExisting() {
      try {
        const existing = await getMyProfile(user.id)
        if (existing) {
          if (existing.name) setName(existing.name)
          if (existing.role) setRole(existing.role)
          if (existing.bio) setBio(existing.bio)
          if (existing.industry) setIndustry(existing.industry)
          if (existing.goal) setGoal(existing.goal)
          if (existing.format) setFormat(normalizeProfileFormat(existing.format, { fallback: '' }))
          if (existing.commitment) setCommitment(existing.commitment)
          if (existing.current_level) setLevel(existing.current_level)
          if (existing.request) setRequest(existing.request)
          if (existing.tags?.length) {
            setSkills(existing.tags)
            const extra = existing.tags.filter((t) => !BASE_SKILLS.includes(t))
            if (extra.length) setExtraSkills(extra)
          }
          if (existing.availability > 0) setAvailability(existing.availability)
          setAvatarUrl(existing.avatar_url ?? null)
          setPhotoPreview(existing.avatar_url ?? null)
        }

        const draftRaw = localStorage.getItem(storageKey)
        if (draftRaw) {
          const draft = JSON.parse(draftRaw)
          if (draft.step) setStep(Math.min(Math.max(draft.step, 1), TOTAL))
          if (typeof draft.role === 'string') setRole(draft.role)
          if (typeof draft.name === 'string') setName(draft.name)
          if (typeof draft.bio === 'string') setBio(draft.bio)
          if (typeof draft.industry === 'string') setIndustry(draft.industry)
          if (typeof draft.level === 'string') setLevel(draft.level)
          if (typeof draft.format === 'string') setFormat(normalizeProfileFormat(draft.format, { fallback: '' }))
          if (draft.availability !== undefined) {
            const digits = String(draft.availability).replace(/\D/g, '')
            if (!digits) setAvailability('')
            else setAvailability(String(Math.min(40, Number.parseInt(digits, 10))))
          }
          if (Array.isArray(draft.skills)) setSkills(draft.skills)
          if (typeof draft.goal === 'string') setGoal(draft.goal)
          if (typeof draft.request === 'string') setRequest(draft.request)
          if (typeof draft.commitment === 'string') setCommitment(draft.commitment)
        }
      } catch {
        // first-time user
      } finally {
        draftHydratedRef.current = true
        setProfileLoading(false)
      }
    }
    loadExisting()
  }, [user.id, storageKey])

  useEffect(() => {
    if (!draftHydratedRef.current) return
    const draft = {
      step, role, name, bio, industry, level, format,
      availability, skills, goal, request, commitment,
    }
    localStorage.setItem(storageKey, JSON.stringify(draft))
  }, [step, role, name, bio, industry, level, format, availability, skills, goal, request, commitment, storageKey])

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 0, behavior: 'instant' })
  }, [step])

  useEffect(() => { autoResize(bioRef.current) }, [bio])
  useEffect(() => { autoResize(goalRef.current) }, [goal])
  useEffect(() => { autoResize(requestRef.current) }, [request])

  const onPhotoChange = (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    setPhotoFile(file)
    setPhotoPreview(URL.createObjectURL(file))
    e.target.value = ''
  }

  const allSkills = [...BASE_SKILLS, ...extraSkills.filter((t) => !BASE_SKILLS.includes(t))]

  const clearError = (key) => {
    setFieldErrors((prev) => {
      if (!prev[key]) return prev
      const next = { ...prev }
      delete next[key]
      return next
    })
  }

  const toggleSkill = (skill) => {
    setSkills((prev) => {
      const next = prev.includes(skill)
        ? prev.filter((s) => s !== skill)
        : prev.length >= 8 ? prev : [...prev, skill]
      if (next.length > 0) clearError('skills')
      return next
    })
  }

  const validateStep = (stepNum) => {
    const errors = {}
    if (stepNum === 1) {
      if (!role) errors.role = REQUIRED_ERROR
      if (!name.trim()) errors.name = REQUIRED_ERROR
    } else if (stepNum === 2) {
      if (!goal.trim()) errors.goal = REQUIRED_ERROR
      if (!request.trim()) errors.request = REQUIRED_ERROR
      if (!industry) errors.industry = REQUIRED_ERROR
      if (!level) errors.level = REQUIRED_ERROR
    } else if (stepNum === 3) {
      if (!format) errors.format = REQUIRED_ERROR
      if (!String(availability).trim()) errors.availability = REQUIRED_ERROR
      if (skills.length === 0) errors.skills = REQUIRED_ERROR
      if (!commitment) errors.commitment = REQUIRED_ERROR
    }
    return errors
  }

  const scrollToFirstError = (errors, stepNum) => {
    const firstKey = STEP_FIELD_ORDER[stepNum].find((k) => errors[k])
    if (!firstKey) return
    const fieldRefs = {
      role: roleRef,
      name: nameRef,
      goal: goalRef,
      request: requestRef,
      industry: industryRef,
      level: levelRef,
      format: formatRef,
      availability: availabilityRef,
      skills: skillsRef,
      commitment: commitmentRef,
    }
    const el = fieldRefs[firstKey].current
    if (!el) return
    el.scrollIntoView({ behavior: 'smooth', block: 'center' })
    if (typeof el.focus === 'function' && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA')) {
      try { el.focus({ preventScroll: true }) } catch { el.focus() }
    }
  }

  const goNext = () => {
    const errs = validateStep(step)
    if (Object.keys(errs).length > 0) {
      setFieldErrors((prev) => ({ ...prev, ...errs }))
      requestAnimationFrame(() => scrollToFirstError(errs, step))
      return
    }
    if (step < TOTAL) {
      setStep((s) => s + 1)
    } else {
      handleSave()
    }
  }

  const goBack = () => {
    if (step > 1) setStep((s) => s - 1)
  }

  const handleSave = async () => {
    const errs = validateStep(3)
    if (Object.keys(errs).length > 0) {
      setFieldErrors((prev) => ({ ...prev, ...errs }))
      requestAnimationFrame(() => scrollToFirstError(errs, 3))
      return
    }

    setError('')
    setLoading(true)
    try {
      let nextAvatarUrl = avatarUrl
      if (photoFile) {
        nextAvatarUrl = await uploadAvatar(user.id, photoFile)
        setAvatarUrl(nextAvatarUrl)
      }

      await upsertOnboardingProfile(user.id, {
        name: name.trim(),
        role,
        bio,
        industry,
        goal: goal.trim(),
        format: format || null,
        commitment,
        tags: skills,
        current_level: level,
        availability,
        request: request.trim(),
        avatar_url: nextAvatarUrl ?? null,
      })
      localStorage.removeItem(storageKey)
      await refreshProfile()
      sessionStorage.removeItem(`swipe_state_${user.id}`)
      sessionStorage.removeItem(`matches_state_${user.id}`)
      navigate('/swipe', { replace: true })
    } catch (e) {
      console.error(e)
      setError('form.error.save')
      setLoading(false)
    }
  }

  const copy = copyRole(role)

  if (profileLoading) {
    return (
      <div className="onboarding">
        <div className="onboarding__loading">
          <div className="loading-spinner" />
        </div>
      </div>
    )
  }

  return (
    <div className="onboarding">
      {/* Progress */}
      <div className="onboarding__progress">
        <div className="onboarding__progress-bars">
          {STEP_TITLES.map((_, i) => (
            <div
              key={i}
              className={
                'onboarding__progress-bar' +
                (i < step ? ' onboarding__progress-bar--filled' : '')
              }
            />
          ))}
        </div>
        <p className="onboarding__progress-label">
          {t('form.step', { step, total: TOTAL })} · {t(STEP_TITLES[step - 1])}
        </p>
      </div>

      {/* Scroll */}
      <div className="onboarding__scroll" ref={scrollRef}>
        {step === 1 && (
          <div className="onboarding__step" key="step1">
            <h1 className="onboarding__heading">
              {t(profileComplete === true ? 'form.titleEdit' : 'form.titleNew')}
            </h1>

            {/* Avatar */}
            <div className="onboarding__avatar-wrap">
              <div className="onboarding__avatar">
                <div className="onboarding__avatar-circle">
                  {photoPreview ? (
                    <img src={photoPreview} alt="" />
                  ) : (
                    <span>{name ? getInitials(name) : '?'}</span>
                  )}
                </div>
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/*"
                  style={{ display: 'none' }}
                  onChange={onPhotoChange}
                />
                <button
                  type="button"
                  className="onboarding__avatar-btn"
                  onClick={() => fileRef.current?.click()}
                  aria-label={t('form.uploadPhoto')}
                >
                  <Plus size={14} strokeWidth={2.4} />
                </button>
              </div>
            </div>

            {/* Role */}
            <div className="onboarding__field" ref={roleRef}>
              <span className="onboarding__field-label">{t('form.role')}</span>
              <div
                className={
                  'onboarding__toggle-row' +
                  (fieldErrors.role ? ' onboarding__chips--error' : '')
                }
              >
                {[
                  { value: 'mentor', label: 'role.mentor' },
                  { value: 'mentee', label: 'role.mentee' },
                ].map((r) => (
                  <button
                    key={r.value}
                    type="button"
                    className={
                      'onboarding__chip' + (role === r.value ? ' onboarding__chip--active' : '')
                    }
                    onClick={() => {
                      setRole(r.value)
                      clearError('role')
                    }}
                  >
                    {t(r.label)}
                  </button>
                ))}
              </div>
              {fieldErrors.role && (
                <p className="onboarding__field-error">{t(fieldErrors.role)}</p>
              )}
            </div>

            {/* Name */}
            <div className="onboarding__field">
              <label htmlFor="onboarding-name" className="onboarding__field-label">{t('profile.name')}</label>
              <input
                ref={nameRef}
                id="onboarding-name"
                className={
                  'onboarding__input' + (fieldErrors.name ? ' onboarding__input--error' : '')
                }
                placeholder={t('form.namePlaceholder')}
                value={name}
                maxLength={NAME_MAX}
                autoCapitalize="words"
                autoComplete="name"
                aria-invalid={Boolean(fieldErrors.name)}
                onChange={(e) => {
                  const v = e.target.value
                  setName(v)
                  if (v.trim()) clearError('name')
                }}
              />
              <div className="onboarding__field-counter">{name.length}/{NAME_MAX}</div>
              {fieldErrors.name && (
                <p className="onboarding__field-error">{t(fieldErrors.name)}</p>
              )}
            </div>

            {/* Bio */}
            <div className="onboarding__field">
              <label htmlFor="onboarding-bio" className="onboarding__field-label">
                {t('profile.about')}{' '}
                <span className="onboarding__field-label-muted">{t('form.optional')}</span>
              </label>
              <textarea
                ref={bioRef}
                id="onboarding-bio"
                rows={3}
                className="onboarding__input onboarding__input--textarea"
                placeholder={t('form.bioPlaceholder')}
                value={bio}
                maxLength={BIO_MAX}
                onChange={(e) => setBio(e.target.value)}
              />
              <div className="onboarding__field-counter">{bio.length}/{BIO_MAX}</div>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="onboarding__step" key="step2">
            <h1 className="onboarding__heading">
              {t(role === 'mentor' ? 'form.titleWork' : 'form.titleGoals')}
            </h1>

            <div className="onboarding__field">
              <label htmlFor="onboarding-goal" className="onboarding__field-label">{t(`profile.${copy}.goal`)}</label>
              <textarea
                ref={goalRef}
                id="onboarding-goal"
                rows={4}
                className={
                  'onboarding__input onboarding__input--textarea' +
                  (fieldErrors.goal ? ' onboarding__input--error' : '')
                }
                placeholder={t(`form.${copy}.goalPlaceholder`)}
                value={goal}
                maxLength={GOAL_MAX}
                aria-invalid={Boolean(fieldErrors.goal)}
                onChange={(e) => {
                  const v = e.target.value
                  setGoal(v)
                  if (v.trim()) clearError('goal')
                }}
              />
              <div className="onboarding__field-counter">{goal.length}/{GOAL_MAX}</div>
              {fieldErrors.goal && (
                <p className="onboarding__field-error">{t(fieldErrors.goal)}</p>
              )}
            </div>

            <div className="onboarding__field">
              <label htmlFor="onboarding-request" className="onboarding__field-label">{t(`profile.${copy}.request`)}</label>
              <textarea
                ref={requestRef}
                id="onboarding-request"
                rows={4}
                className={
                  'onboarding__input onboarding__input--textarea' +
                  (fieldErrors.request ? ' onboarding__input--error' : '')
                }
                placeholder={t(`form.${copy}.requestPlaceholder`)}
                value={request}
                maxLength={REQUEST_MAX}
                aria-invalid={Boolean(fieldErrors.request)}
                onChange={(e) => {
                  const v = e.target.value
                  setRequest(v)
                  if (v.trim()) clearError('request')
                }}
              />
              <div className="onboarding__field-counter">{request.length}/{REQUEST_MAX}</div>
              {fieldErrors.request && (
                <p className="onboarding__field-error">{t(fieldErrors.request)}</p>
              )}
            </div>

            <div className="onboarding__field" ref={industryRef}>
              <span className="onboarding__field-label">{t('profile.industry')}</span>
              <div
                className={
                  'onboarding__chips' +
                  (fieldErrors.industry ? ' onboarding__chips--error' : '')
                }
              >
                {INDUSTRIES.map((ind) => (
                  <button
                    key={ind}
                    type="button"
                    className={
                      'onboarding__chip' + (industry === ind ? ' onboarding__chip--active' : '')
                    }
                    onClick={() => {
                      const next = industry === ind ? '' : ind
                      setIndustry(next)
                      if (next) clearError('industry')
                    }}
                  >
                    {industryLabel(t, ind)}
                  </button>
                ))}
              </div>
              {fieldErrors.industry && (
                <p className="onboarding__field-error">{t(fieldErrors.industry)}</p>
              )}
            </div>

            <div className="onboarding__field" ref={levelRef}>
              <span className="onboarding__field-label">{t('profile.level')}</span>
              <div
                className={
                  'onboarding__chips' +
                  (fieldErrors.level ? ' onboarding__chips--error' : '')
                }
              >
                {LEVELS.map((l) => (
                  <button
                    key={l}
                    type="button"
                    className={
                      'onboarding__chip' + (level === l ? ' onboarding__chip--active' : '')
                    }
                    onClick={() => {
                      setLevel(l)
                      clearError('level')
                    }}
                  >
                    {l}
                  </button>
                ))}
              </div>
              {fieldErrors.level && (
                <p className="onboarding__field-error">{t(fieldErrors.level)}</p>
              )}
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="onboarding__step" key="step3">
            <h1 className="onboarding__heading">{t('form.titleDetails')}</h1>

            <div className="onboarding__field" ref={formatRef}>
              <span className="onboarding__field-label">{t('profile.format')}</span>
              <div
                className={
                  'onboarding__chips' +
                  (fieldErrors.format ? ' onboarding__chips--error' : '')
                }
              >
                {PROFILE_FORMAT_OPTIONS.map((f) => (
                  <button
                    key={f.value}
                    type="button"
                    className={
                      'onboarding__chip' + (format === f.value ? ' onboarding__chip--active' : '')
                    }
                    onClick={() => {
                      setFormat(f.value)
                      clearError('format')
                    }}
                  >
                    {t(f.label)}
                  </button>
                ))}
              </div>
              {fieldErrors.format && (
                <p className="onboarding__field-error">{t(fieldErrors.format)}</p>
              )}
            </div>

            <div className="onboarding__field">
              <label htmlFor="onboarding-availability" className="onboarding__field-label">{t('profile.hoursPerWeek')}</label>
              <input
                ref={availabilityRef}
                id="onboarding-availability"
                className={
                  'onboarding__input' +
                  (availabilityError || fieldErrors.availability ? ' onboarding__input--error' : '')
                }
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                enterKeyHint="done"
                placeholder={t('form.hoursPlaceholder')}
                value={availability}
                aria-invalid={Boolean(availabilityError || fieldErrors.availability)}
                onChange={(e) => {
                  const digits = e.target.value.replace(/\D/g, '')
                  if (!digits) {
                    setAvailability('')
                    setAvailabilityError('')
                    return
                  }
                  const parsed = Number.parseInt(digits, 10)
                  if (parsed > 40) {
                    setAvailability('40')
                    setAvailabilityError('form.error.hoursMax')
                    clearError('availability')
                    return
                  }
                  setAvailability(String(parsed))
                  setAvailabilityError('')
                  clearError('availability')
                }}
                onBlur={() => {
                  if (availability === '') return
                  const parsed = Number.parseInt(String(availability), 10)
                  if (Number.isNaN(parsed)) {
                    setAvailability('')
                    setAvailabilityError('form.error.hoursNumber')
                    return
                  }
                  if (parsed > 40) {
                    setAvailability('40')
                    setAvailabilityError('form.error.hoursMax')
                    return
                  }
                  setAvailabilityError('')
                }}
              />
              {fieldErrors.availability && !availabilityError && (
                <p className="onboarding__field-error">{t(fieldErrors.availability)}</p>
              )}
              {availabilityError && (
                <p className="onboarding__field-error">{t(availabilityError)}</p>
              )}
            </div>

            <div className="onboarding__field" ref={skillsRef}>
              <span className="onboarding__field-label">
                {t('profile.skills')}
                {skills.length > 0 && (
                  <span className="onboarding__field-label-muted"> · {t('form.selected', { count: skills.length, max: 8 })}</span>
                )}
              </span>
              <div
                className={
                  'onboarding__chips' +
                  (fieldErrors.skills ? ' onboarding__chips--error' : '')
                }
              >
                {allSkills.map((s) => (
                  <button
                    key={s}
                    type="button"
                    className={
                      'onboarding__chip' + (skills.includes(s) ? ' onboarding__chip--active' : '')
                    }
                    onClick={() => toggleSkill(s)}
                  >
                    {s}
                  </button>
                ))}
              </div>
              {fieldErrors.skills && (
                <p className="onboarding__field-error">{t(fieldErrors.skills)}</p>
              )}
            </div>

            <div className="onboarding__field" ref={commitmentRef}>
              <span className="onboarding__field-label">{t('profile.duration')}</span>
              <div
                className={
                  'onboarding__chips' +
                  (fieldErrors.commitment ? ' onboarding__chips--error' : '')
                }
              >
                {COMMITMENT_OPTIONS.map((c) => (
                  <button
                    key={c.value}
                    type="button"
                    className={
                      'onboarding__chip' + (commitment === c.value ? ' onboarding__chip--active' : '')
                    }
                    onClick={() => {
                      setCommitment(c.value)
                      clearError('commitment')
                    }}
                  >
                    {t(c.label)}
                  </button>
                ))}
              </div>
              {fieldErrors.commitment && (
                <p className="onboarding__field-error">{t(fieldErrors.commitment)}</p>
              )}
            </div>

            {error && <p className="onboarding__field-error">{t(error)}</p>}
          </div>
        )}
      </div>

      {/* Footer */}
      <div className="onboarding__footer glass">
        {step > 1 && (
          <button type="button" className="onboarding__btn-ghost" onClick={goBack}>
            {t('form.back')}
          </button>
        )}
        <button
          type="button"
          className="onboarding__btn-primary"
          onClick={goNext}
          disabled={loading}
        >
          {t(step < TOTAL ? 'form.next' : loading ? 'form.saving' : 'form.save')}
        </button>
      </div>
    </div>
  )
}
