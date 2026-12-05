import React from 'react';
import { BRAND_CONFIG } from '../config/brand';
import {
  AnnouncementCharacterSvg,
  InstitutionLogo,
  PortalBrandLogo,
} from './BrandLogo';

interface PortalSplitLayoutProps {
  children: React.ReactNode;
  onNavigate?: (path: string) => void;
}

export function PortalSplitLayout({ children, onNavigate }: PortalSplitLayoutProps) {
  return (
    <div className="split-page">
      {/* Left decorative branded sidebar matching sample images */}
      <aside className="split-sidebar" aria-hidden="true">
        <div className="sidebar-circle circle-1" />
        <div className="sidebar-circle circle-2" />
        <div className="sidebar-circle circle-3" />

        <div className="sidebar-brand-card">
          <PortalBrandLogo size="md" />
        </div>

        <svg
          className="sidebar-clouds"
          viewBox="0 0 400 110"
          preserveAspectRatio="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <path
            d="M0,110 L0,62 Q28,36 62,56 Q96,24 136,50 Q176,18 218,48 Q260,22 298,52 Q336,30 370,54 Q388,40 400,56 L400,110 Z"
            fill="#FFFFFF"
            opacity="0.9"
          />
          <path
            d="M0,110 L0,78 Q38,56 76,74 Q118,46 162,72 Q204,50 248,74 Q292,52 336,74 Q372,58 400,72 L400,110 Z"
            fill="#FFFFFF"
          />
        </svg>
      </aside>

      {/* Right main portal column */}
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
            <AnnouncementCharacterSvg />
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
