import { Component, type ReactNode } from 'react'
import { useSettingsStore } from '../stores/settingsStore'
import { translations } from '../i18n'

interface Props {
  children: ReactNode
  /** When any of these changes (Object.is) while the error card shows, try drawing again. */
  resetKeys?: unknown[]
}

interface State {
  hasError: boolean
  error: Error | null
}

export class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props)
    this.state = { hasError: false, error: null }
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error }
  }

  componentDidUpdate(prevProps: Props) {
    if (!this.state.hasError) return
    const prev = prevProps.resetKeys ?? []
    const next = this.props.resetKeys ?? []
    if (prev.length !== next.length || next.some((key, i) => !Object.is(key, prev[i]))) {
      this.setState({ hasError: false, error: null })
    }
  }

  componentDidCatch(error: Error, info: { componentStack: string }) {
    console.error('[Lexicon] Render error caught by ErrorBoundary:', error, info.componentStack)
  }

  render() {
    if (this.state.hasError) {
      const lang = useSettingsStore.getState().appLanguage || 'en'
      const t = (key: string) => translations[lang]?.[key] ?? translations.en[key] ?? key

      return (
        <div className="px-6 py-10 flex flex-col items-center gap-4 text-center">
          <div className="w-12 h-12 rounded-2xl bg-rose-500/10 flex items-center justify-center text-rose-500">
            <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
            </svg>
          </div>
          <div>
            <p className="text-sm font-bold text-rose-700 dark:text-rose-300">{t('error.renderError')}</p>
            <p className="text-xs text-gray-400 dark:text-gray-500 mt-1 font-mono select-all">
              {this.state.error?.message ?? t('error.unknown')}
            </p>
          </div>
          <button
            onClick={() => this.setState({ hasError: false, error: null })}
            className="text-xs font-bold px-4 py-2 rounded-full bg-rose-500 hover:bg-rose-600 text-white transition-all cursor-pointer"
          >
            {t('error.retry')}
          </button>
        </div>
      )
    }
    return this.props.children
  }
}
