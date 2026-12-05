import { BRAND_CONFIG } from '../config/brand';

export function PortalBrandLogo({ size = 'md' }: { size?: 'sm' | 'md' | 'lg' }) {
  const crestSize = size === 'lg' ? 68 : size === 'sm' ? 32 : 84;
  const textSize = size === 'lg' ? '20px' : size === 'sm' ? '15.5px' : '18px';

  return (
    <div className={`brand-logo ${size !== 'sm' ? 'brand-logo-stacked' : ''}`}>
      <img
        src="/college-logo.png"
        alt={`${BRAND_CONFIG.institutionName} Crest`}
        style={{ width: crestSize, height: crestSize, objectFit: 'contain' }}
      />
      <span className="brand-logo-text" style={{ fontSize: textSize }}>
        {BRAND_CONFIG.portalName}
      </span>
    </div>
  );
}

export function InstitutionLogo() {
  return (
    <div
      className="inst-logo"
      title={`${BRAND_CONFIG.institutionName} ${BRAND_CONFIG.institutionSubtitle}`}
    >
      <img
        src="/college-logo.png"
        alt={`${BRAND_CONFIG.institutionName} ${BRAND_CONFIG.institutionSubtitle} Crest`}
        className="inst-logo-img"
      />
      <div className="inst-logo-words">
        <span className="inst-logo-title">{BRAND_CONFIG.institutionName}</span>
        <span className="inst-logo-sub">{BRAND_CONFIG.institutionSubtitle}</span>
      </div>
    </div>
  );
}
