import React from 'react';
import { BRAND_CONFIG } from '../config/brand';
import { InstitutionLogo, PortalBrandLogo } from './BrandLogo';

interface PortalSplitLayoutProps {
  children: React.ReactNode;
  onNavigate?: (path: string) => void;
}

export function PortalSplitLayout({ children, onNavigate }: PortalSplitLayoutProps) {
  return (
    <div className="split-page">
      {/* Slim Left Sidebar — Tailored Institutional Frame */}
      <aside className="split-sidebar" aria-hidden="true">
        <div className="sidebar-frame">
          <div className="sidebar-top-label">Established Campus ERP</div>

          <div className="sidebar-crest-card">
            <img
              src="/college-logo.png"
              alt="Bethlehem College of Engineering Crest"
              className="sidebar-crest-img"
            />
            <div className="sidebar-college-block">
              <span className="sidebar-college-name">Bethlehem College of Engineering</span>
              <span className="sidebar-gold-rule" />
              <span className="sidebar-motto">Arise &amp; Shine</span>
            </div>
          </div>

          <div className="sidebar-bottom-meta">
            <span>Academic Session 2026–27</span>
            <span>{BRAND_CONFIG.portalName}</span>
          </div>
        </div>
      </aside>

      {/* Right Main Workspace */}
      <main className="split-main">
        <header className="split-header">
          <button
            type="button"
            className="logo-home-btn"
            onClick={() => onNavigate?.('/')}
            aria-label={`Go to ${BRAND_CONFIG.portalName} home`}
          >
            <PortalBrandLogo size="sm" />
          </button>
          <InstitutionLogo />
        </header>

        <section className="split-center">{children}</section>

        <footer className="split-footer">
          <div className="footer-col">
            <h4 className="footer-heading">Student Portal</h4>
            <p className="footer-text">
              College Google login:{' '}
              <a
                href="/student-login"
                onClick={(e) => {
                  if (onNavigate) {
                    e.preventDefault();
                    onNavigate('/student-login');
                  }
                }}
              >
                {BRAND_CONFIG.studentPortalUrl}
              </a>
            </p>
          </div>

          <div className="footer-col footer-support-col">
            <p className="footer-text">
              <strong>Parents Support:</strong>{' '}
              <a href={`mailto:${BRAND_CONFIG.parentSupportEmail}`}>
                {BRAND_CONFIG.parentSupportEmail}
              </a>
            </p>
            <p className="footer-text">
              <strong>IT Support:</strong>{' '}
              <a href={`mailto:${BRAND_CONFIG.studentSupportEmail}`}>
                {BRAND_CONFIG.studentSupportEmail}
              </a>
            </p>
          </div>
        </footer>
      </main>
    </div>
  );
}
