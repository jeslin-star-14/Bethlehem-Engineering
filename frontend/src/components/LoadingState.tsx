interface PortalLoadingCardProps {
  label?: string;
  compact?: boolean;
}

/** Unified institutional loading panel shared across all portal sections. */
export function PortalLoadingCard({
  label = 'Loading portal records...',
  compact = false,
}: PortalLoadingCardProps) {
  return (
    <div
      className={`sp-loader-card${compact ? ' compact' : ''}`}
      role="status"
      aria-live="polite"
      aria-label={label}
    >
      <div className="sp-loader-track" aria-hidden="true">
        <div className="sp-loader-bar" />
      </div>

      <div className="sp-loader-center">
        <span className="sp-loader-ring" aria-hidden="true" />
        <span className="sp-loader-label">{label}</span>
      </div>
    </div>
  );
}

export function PortalConnectionStatusBadge({ disconnected }: { disconnected: boolean }) {
  if (disconnected) {
    return (
      <span className="sp-api-disconnected-badge" aria-label="API Disconnected">
        <span className="sp-api-dot" aria-hidden="true" />
        <span>API</span>
      </span>
    );
  }
  return (
    <span className="sp-active-session-badge" aria-label="Session Active">
      <span className="sp-active-dot" aria-hidden="true" />
      <span>Active</span>
    </span>
  );
}

export function PortalDbDisconnectedView({ title }: { title: string }) {
  return (
    <div className="sp-section-stack">
      <div className="sp-section-header">
        <h1 className="sp-page-title">{title}</h1>
        <PortalConnectionStatusBadge disconnected />
      </div>

      <PortalLoadingCard label="Database connection stopped. Sign out and log in again to continue." />
    </div>
  );
}
