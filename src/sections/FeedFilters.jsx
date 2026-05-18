import { useEffect, useState } from 'react'
import {
  FEED_FILTER_FORMAT_OPTIONS,
  FEED_FILTER_COMMITMENT_OPTIONS,
} from '../constants/profileEnums'

export const FEED_FILTER_DEFAULTS = { format: null, commitment: null }

export function hasActiveFilters(filters) {
  return Object.keys(FEED_FILTER_DEFAULTS).some(
    (k) => filters?.[k] !== FEED_FILTER_DEFAULTS[k],
  )
}

const GROUPS = [
  { key: 'format', label: 'Формат', options: FEED_FILTER_FORMAT_OPTIONS },
  { key: 'commitment', label: 'Срок сотрудничества', options: FEED_FILTER_COMMITMENT_OPTIONS },
]

export default function FeedFilters({ filters, onChange, onClose }) {
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    const id = requestAnimationFrame(() => setVisible(true))
    return () => cancelAnimationFrame(id)
  }, [])

  const close = () => {
    setVisible(false)
    setTimeout(onClose, 180)
  }

  const setValue = (key, value) => {
    onChange({ ...filters, [key]: value })
  }

  const reset = () => {
    onChange({ ...FEED_FILTER_DEFAULTS })
  }

  return (
    <div className="feed-filters" data-visible={visible}>
      <div className="feed-filters__scrim" onClick={close} />
      <div className="feed-filters__panel glass">
        {GROUPS.map(({ key, label, options }) => (
          <div key={key} className="feed-filters__group">
            <div className="feed-filters__group-label">{label}</div>
            <div className="feed-filters__chips">
              {options.map((opt) => {
                const active = (filters?.[key] ?? null) === opt.value
                return (
                  <button
                    type="button"
                    key={opt.label}
                    className={
                      'feed-filters__chip' +
                      (active ? ' feed-filters__chip--active' : '')
                    }
                    onClick={() => setValue(key, opt.value)}
                  >
                    {opt.label}
                  </button>
                )
              })}
            </div>
          </div>
        ))}
        <div className="feed-filters__footer">
          <button
            type="button"
            className="feed-filters__reset"
            onClick={reset}
            disabled={!hasActiveFilters(filters)}
          >
            Сбросить всё
          </button>
        </div>
      </div>
    </div>
  )
}
