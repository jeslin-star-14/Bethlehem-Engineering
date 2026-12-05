import React from 'react';
import { Bell } from 'lucide-react';
import { BRAND_CONFIG } from '../config/brand';
import { InstitutionLogo, PortalBrandLogo } from './BrandLogo';

interface PortalSplitLayoutProps {
  children: React.ReactNode;
  onNavigate?: (path: string) => void;
}

export function PortalSplitLayout({ children, onNavigate }: PortalSplitLayoutProps) {
  return (
    <div className="split-page">
      {/* Slim Left Branded Sidebar — exact alignment, solid institutional color */}
      <aside className="split-sidebar" aria-hidden="true">
        <div className="sidebar-brand-card">
          <PortalBrandLogo size="md" />
          <span className="sidebar-motto">Arise &amp; Shine</span>
        </div>
      </aside>

      {/* Right Main Column — Header, Centered Auth, Split Footer */}
      <main className="split-main">
        <header className="split-header">
          <button
            type="button"
            className="logo-home-btn"
            onClick={() => onNavigate?.('/')}
            aria-label={`Go to ${BRAND_CONFIG.portalName} login role selection`}
          >
            <PortalBrandLogo size="sm" />
          </button>
          <InstitutionLogo />
        </header>

        <section className="split-center">{children}</section>

        <footer className="split-footer">
          <div className="footer-announcement">
            <div className="announcement-icon-box" aria-hidden="true">
              <Bell size={22} strokeWidth={1.8} />
            </div>
            <div className="announcement-card">
              <h4>Announcement for Students</h4>
              <p>New Student Portal Login URL</p>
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
            </div>
          </div>

          <div className="footer-notes">
            <div className="note-block">
              <h4>Note for Parents :</h4>
              <p>
                Login using Student Reg No &amp; Date of Birth. For Queries, Contact{' '}
                <a href={`mailto:${BRAND_CONFIG.parentSupportEmail}`}>
                  {BRAND_CONFIG.parentSupportEmail}
                </a>
              </p>
            </div>
            <div className="note-block">
              <h4>Note for Students :</h4>
              <p>
                For Password Reset and Queries, Contact{' '}
                <a href={`mailto:${BRAND_CONFIG.studentSupportEmail}`}>
                  {BRAND_CONFIG.studentSupportEmail}
                </a>
              </p>
            </div>
          </div>
        </footer>
      </main>
    </div>
  );
}
