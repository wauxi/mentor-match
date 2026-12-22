import { useLanguage } from '../context/useLanguage'

export default function MatchPopup({ name, onClose, onGoMatches }) {
  const { t } = useLanguage()

  return (
    <div className="match-popup-overlay" onClick={onClose}>
      <div className="match-popup sheet-card" onClick={(e) => e.stopPropagation()}>
        <div className="match-popup__emoji">🎉</div>
        <div className="match-popup__title">{t('match.title')}</div>
        {name && <div className="match-popup__name">{name}</div>}
        <p className="match-popup__text">
          {t('match.text')}
        </p>
        <button
          type="button"
          className="match-popup__btn match-popup__btn--primary"
          onClick={onGoMatches}
        >
          {t('match.goToMatches')}
        </button>
        <button
          type="button"
          className="match-popup__btn match-popup__btn--ghost tile-glass"
          onClick={onClose}
        >
          {t('match.continue')}
        </button>
      </div>
    </div>
  )
}
