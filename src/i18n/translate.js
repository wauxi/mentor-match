import en from './en'
import ru from './ru'

const DICTIONARIES = { en, ru }
const PLURAL_RULES = { en: new Intl.PluralRules('en'), ru: new Intl.PluralRules('ru') }

export function translate(lang, key, params = {}) {
  let text = DICTIONARIES[lang][key]
  if (text === undefined) return key
  if (typeof text === 'object') text = text[PLURAL_RULES[lang].select(params.count)] ?? text.other
  return text.replace(/\{(\w+)\}/g, (match, name) => params[name] ?? match)
}
