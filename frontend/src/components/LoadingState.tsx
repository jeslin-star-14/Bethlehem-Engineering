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

export function PortalConnectionStatusBadge({ disconnected = false }: { disconnected?: boolean }) {
  if (disconnected) {
    return null;
  }
  return (
    <span className="sp-active-session-badge" aria-label="Session Active">
      <span className="sp-active-dot" aria-hidden="true" />
      <span>Active</span>
    </span>
  );
}
