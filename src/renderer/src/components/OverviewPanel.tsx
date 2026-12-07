import type { CSSProperties } from 'react'
import type {
  AppSettings,
  LocaleCode,
  PercentageMode,
  RateLimitWindowSnapshot,
  UsageSnapshot
} from '../../../shared/capsule'
import { COPY, localizeMessage } from '../copy'
import {
  formatAbsoluteDate,
  formatRelativeDate,
  formatRelativeDuration,
  getUsageStatus,
  resolveMetricTone
} from '../usagePresentation'
import { AutomationPanel } from './AutomationPanel'
import { AlertIcon, ChevronRightIcon, ClockIcon, HistoryIcon } from './Icons'

export function OverviewPanel({
  automation,
  settings,
  snapshot,
  now,
  onRefresh
}: {
  automation: boolean
  settings: AppSettings
  snapshot: UsageSnapshot
  now: number
  onRefresh: () => Promise<void>
}): React.JSX.Element {
  const copy = COPY[settings.locale]
  const { isStale, statusLabel } = getUsageStatus(snapshot, settings, now)
  const syncTone = snapshot.isRefreshing
    ? 'active'
    : !isStale && snapshot.rateLimitSource === 'official'
      ? 'positive'
      : 'warning'
  const modeLabel = settings.percentageMode === 'used' ? copy.used : copy.remaining
  const sourceLabel =
    snapshot.rateLimitSource === 'official'
      ? copy.officialSource
      : snapshot.rateLimitSource === 'cache'
        ? copy.cacheSource
        : copy.emptySource
  const fallbackBanner =
    snapshot.rateLimitSource === 'cache' && snapshot.officialIssue
      ? { title: copy.fallbackTitle, body: copy.fallbackBody }
      : snapshot.rateLimitSource === 'none' && snapshot.issues.length > 0
        ? { title: copy.unavailableTitle, body: copy.unavailableBody }
        : undefined

  return (
    <div className="panel__body panel__body--details">
      <div className="panel__content">
        <div className="account-bar desktop-card">
          <div className="account-bar__identity">
            <h2 className="panel__account" title={snapshot.account?.label}>
              {snapshot.account?.label ?? copy.unknownAccount}
            </h2>
            {snapshot.account ? (
              <p className="panel__workspace" title={snapshot.account.workspace}>
                {copy.workspace} · {snapshot.account.workspace}
              </p>
            ) : null}
          </div>
          <span className={`sync-status sync-status--${syncTone}`} role="status">
            {statusLabel}
          </span>
        </div>

        <div className="quota-heading">
          <h3>{copy.overview}</h3>
          {snapshot.rateLimits.length > 0 ? <span>{modeLabel}</span> : null}
        </div>
        {snapshot.rateLimits.length > 0 ? (
          <div className={isStale ? 'quota-grid quota-grid--stale' : 'quota-grid'}>
            {snapshot.rateLimits.map((windowState) => (
              <QuotaCard
                key={windowState.id}
                locale={settings.locale}
                modeLabel={modeLabel}
                percentageMode={settings.percentageMode}
                windowState={windowState}
                now={now}
              />
            ))}
          </div>
        ) : (
          <div className="quota-empty" role="status">
            <ClockIcon />
            <h3>
              {snapshot.isRefreshing
                ? copy.syncing
                : snapshot.rateLimitSource === 'official'
                  ? copy.noWindow
                  : copy.unavailableTitle}
            </h3>
            <p>
              {snapshot.rateLimitSource === 'official' ? copy.noWindowBody : copy.unavailableBody}
            </p>
          </div>
        )}

        {fallbackBanner && snapshot.rateLimits.length > 0 ? (
          <div className="fallback-card">
            <div className="fallback-card__icon">
              <AlertIcon />
            </div>
            <div className="fallback-card__content">
              <p className="fallback-card__title">{fallbackBanner.title}</p>
              <p className="fallback-card__body">{fallbackBanner.body}</p>
              {snapshot.officialIssue ? (
                <p className="fallback-card__body">
                  {localizeMessage(snapshot.officialIssue, settings.locale)}
                </p>
              ) : null}
            </div>
          </div>
        ) : null}

        {automation ? <AutomationPanel view="credits" locale={settings.locale} now={now} /> : null}

        <details className="connection-details">
          <summary>
            <span>{copy.diagnostics}</span>
            <span className="connection-details__source">{sourceLabel}</span>
            <ChevronRightIcon />
          </summary>
          <dl>
            <div>
              <dt>{copy.source}</dt>
              <dd title={snapshot.sourceHost}>{snapshot.sourceHost}</dd>
            </div>
            <div>
              <dt>{copy.lastRefresh}</dt>
              <dd>{formatAbsoluteDate(snapshot.generatedAt, settings.locale)}</dd>
            </div>
            <div>
              <dt>{copy.path}</dt>
              <dd title={snapshot.authPath ?? undefined}>{snapshot.authPath ?? '--'}</dd>
            </div>
          </dl>
          {snapshot.issues.map((issue) => (
            <p className="connection-details__issue" key={issue}>
              {localizeMessage(issue, settings.locale)}
            </p>
          ))}
        </details>
      </div>

      <div className="panel__footer">
        <div className="sync-caption">
          <span>{copy.lastSuccess}</span>
          <strong title={formatAbsoluteDate(snapshot.lastSuccessAt, settings.locale)}>
            {formatRelativeDate(snapshot.lastSuccessAt, settings.locale) ?? '--'}
          </strong>
        </div>
        <button
          className="ghost-button ghost-button--accent"
          disabled={snapshot.canRefresh === false || snapshot.isRefreshing}
          onClick={() => {
            void onRefresh()
          }}
          type="button"
        >
          <HistoryIcon />
          <span>{snapshot.isRefreshing ? copy.syncing : copy.refresh}</span>
        </button>
      </div>
    </div>
  )
}

function QuotaCard({
  locale,
  modeLabel,
  percentageMode,
  windowState,
  now
}: {
  locale: LocaleCode
  modeLabel: string
  percentageMode: PercentageMode
  windowState: RateLimitWindowSnapshot
  now: number
}): React.JSX.Element {
  const displayPercent =
    percentageMode === 'used' ? windowState.usedPercent : windowState.remainingPercent
  const tone = resolveMetricTone(displayPercent, percentageMode)
  const progress =
    displayPercent === undefined || !Number.isFinite(displayPercent)
      ? 0
      : Math.min(100, Math.max(0, displayPercent))
  const seconds = windowState.resetsAt
    ? Math.max(0, (Date.parse(windowState.resetsAt) - now) / 1000)
    : undefined

  return (
    <div
      className={`quota-card desktop-card quota-card--${tone}`}
      style={{ '--metric-progress': `${progress}%` } as CSSProperties}
    >
      <div className="quota-card__head">
        <h4 className="quota-card__label">{formatWindowLabel(windowState, locale)}</h4>
        <span className="quota-card__dot" aria-hidden="true" />
      </div>
      <div className="quota-card__metric">
        <strong className="quota-card__value">
          {displayPercent === undefined ? '--' : `${Math.round(displayPercent)}%`}
        </strong>
        <span className="quota-card__mode">{modeLabel}</span>
      </div>
      <span className="quota-card__progress" aria-hidden="true">
        <span />
      </span>
      <div className="quota-card__timing">
        <ClockIcon />
        <div className="quota-card__timing-text">
          <p className="quota-card__reset">{formatQuotaResetHint(seconds, locale)}</p>
          <p className="quota-card__date">{formatAbsoluteDate(windowState.resetsAt, locale)}</p>
        </div>
      </div>
    </div>
  )
}

function formatQuotaResetHint(seconds: number | undefined, locale: LocaleCode): string {
  if (seconds === 0) return COPY[locale].pendingReset
  const duration = formatRelativeDuration(seconds, locale, locale === 'zh-CN')
  if (!duration) return '--'
  return locale === 'zh-CN' ? `${duration}重置` : `resets in ${duration}`
}

function formatWindowLabel(windowState: RateLimitWindowSnapshot, locale: LocaleCode): string {
  if (!windowState.windowMinutes) return windowState.label
  const minutes = windowState.windowMinutes
  return locale === 'en-US'
    ? windowState.label
    : minutes >= 1440
      ? `${minutes / 1440} 天`
      : minutes >= 60
        ? `${minutes / 60} 小时`
        : `${minutes} 分钟`
}
