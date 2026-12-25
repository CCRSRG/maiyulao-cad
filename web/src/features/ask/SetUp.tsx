import type { AiStatus } from '../../../shared/chat'
import { useI18n } from '../../i18n/useI18n'

/** There is no AI that can answer yet. */
export function SetUp({ state, checking, onRetry }: { state: Exclude<AiStatus['state'], 'ready'>; checking: boolean; onRetry: () => void }) {
  const { t } = useI18n()
  const { title, detail } = t.ask.setUp[state]
  return (
    <>
      <h2 className="font-semibold text-ink">{title}</h2>
      <p>{detail}</p>
      <code className="w-full overflow-x-auto rounded-md bg-track px-2 py-1.5 font-mono text-xs text-ink select-all">
        {state === 'missing' ? 'https://code.claude.com/docs/en/setup' : 'claude auth login'}
      </code>
      <button type="button" className="control outlined px-2.5" disabled={checking} onClick={onRetry}>{t.common.tryAgain}</button>
    </>
  )
}

/** Said before the first question, because the rest of the page sends nothing anywhere. */
export function Notice({ service, onAgree }: { service: string; onAgree: () => void }) {
  const { ask } = useI18n().t
  return (
    <>
      <h2 className="font-semibold text-ink">{ask.title}</h2>
      <p>{ask.intro}</p>
      <p className="rounded-lg bg-warn-soft p-3 text-ink">{ask.sends(service)}</p>
      <p className="text-muted">{ask.plan}</p>
      <button type="button" className="primary" onClick={onAgree}>{ask.agree}</button>
    </>
  )
}
