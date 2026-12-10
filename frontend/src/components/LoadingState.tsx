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
