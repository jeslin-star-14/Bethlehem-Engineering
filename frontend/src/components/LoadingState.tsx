interface PortalLoadingCardProps {
  label?: string;
  compact?: boolean;
}

/** Animated institutional loading panel with progress bar, spinner, and shimmer skeleton rows. */
export function PortalLoadingCard({
  label = 'Loading portal records...',
  compact = false,
}: PortalLoadingCardProps) {
  return (
    <div className="sp-loader-card" role="status" aria-live="polite" aria-label={label}>
      <div className="sp-loader-track" aria-hidden="true">
        <div className="sp-loader-bar" />
      </div>

      <div className="sp-loader-head">
        <span className="sp-loader-ring" aria-hidden="true" />
        <span className="sp-loader-label">{label}</span>
      </div>

      {!compact ? (
        <div className="sp-skeleton-stack" aria-hidden="true">
          <div className="sp-skeleton-cards">
            <div className="sp-skeleton-block" />
            <div className="sp-skeleton-block" />
            <div className="sp-skeleton-block" />
          </div>
          <div className="sp-skeleton-line w-85" />
          <div className="sp-skeleton-line w-70" />
          <div className="sp-skeleton-line w-60" />
        </div>
      ) : (
        <div className="sp-skeleton-stack" aria-hidden="true">
          <div className="sp-skeleton-line w-85" />
          <div className="sp-skeleton-line w-60" />
        </div>
      )}
    </div>
  );
}

export function PortalConnectionStatusBadge({
  disconnected,
  reconnecting,
  onReconnect,
}: {
  disconnected: boolean;
  reconnecting?: boolean;
  onReconnect?: () => void;
}) {
  if (disconnected) {
    return (
      <button
        type="button"
        className="sp-api-disconnected-badge"
        onClick={onReconnect}
        disabled={reconnecting}
        aria-label="Database Disconnected — API mode, click to reconnect"
      >
        <span className="sp-api-dot" aria-hidden="true" />
        <span>{reconnecting ? 'API...' : 'API'}</span>
      </button>
    );
  }
  return (
    <span className="sp-active-session-badge" aria-label="Session Active">
      <span className="sp-active-dot" aria-hidden="true" />
      <span>Active</span>
    </span>
  );
}

export function PortalDbDisconnectedView({
  title,
  reconnecting,
  onReconnect,
}: {
  title: string;
  reconnecting: boolean;
  onReconnect: () => void;
}) {
  return (
    <div className="sp-section-stack">
      <div className="sp-section-header">
        <h1 className="sp-page-title">{title}</h1>
        <PortalConnectionStatusBadge
          disconnected
          reconnecting={reconnecting}
          onReconnect={onReconnect}
        />
      </div>

      <div className="sp-panel sp-db-paused-panel">
        <h2 className="sp-panel-title">Database Disconnected</h2>
        <p className="muted-copy">
          After a page reload, database access is paused for security so no sensitive student or
          portal data is displayed. Reconnect the API to resume loading records.
        </p>
        <div className="fp-actions-row">
          <button
            type="button"
            className="btn-admin-dark sp-btn"
            onClick={onReconnect}
            disabled={reconnecting}
          >
            {reconnecting ? 'Connecting API...' : 'Reconnect API'}
          </button>
        </div>
      </div>
    </div>
  );
}
