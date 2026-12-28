import { useEffect, useState } from 'react'
import { getNativeLanguage, resolveCustomLanguage } from '../../services/nativeLanguage'
import { useT } from '../../i18n'

interface NativeLanguageInputProps {
  value: string
  onCommit: (value: string) => void
}

/**
 * The native language for Main Dictionary → Other language. Saved on blur or Enter, not
 * per keystroke: every change discards the AI answers written in the previous language.
 */
export function NativeLanguageInput({ value, onCommit }: NativeLanguageInputProps) {
  const t = useT()
  const [draft, setDraft] = useState(value)
  useEffect(() => setDraft(value), [value])

  const code = resolveCustomLanguage(draft)
  const spec = code && getNativeLanguage(code)
  const hint = !spec
    ? t('settings.nativeLanguageEmpty')
    : t(spec.dictionaryTarget ? 'settings.nativeLanguageBuiltin' : 'settings.nativeLanguageAi').replace('{language}', spec.name)

  return (
    <div className="pl-4 space-y-1.5">
      <div className="flex items-center justify-between gap-3 min-w-0">
        <label htmlFor="native-language" className="text-xs font-medium text-foreground shrink-0">{t('settings.nativeLanguage')}</label>
        <input
          id="native-language"
          type="text"
          value={draft}
          maxLength={40}
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          placeholder={t('settings.nativeLanguagePlaceholder')}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={() => onCommit(draft)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.nativeEvent.isComposing) e.currentTarget.blur()
          }}
          className="w-[11.5rem] min-w-0 text-xs border border-border rounded-xl px-2.5 py-1 outline-none focus:border-accent bg-background text-foreground placeholder-foreground-muted/50"
        />
      </div>
      <p className="text-[11px] text-foreground-muted leading-snug">{hint}</p>
    </div>
  )
}
