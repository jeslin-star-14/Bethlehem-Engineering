import React from 'react';
import {
  AnnouncementCharacterSvg,
  EduServeLogo,
  InstitutionLogo,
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
          <EduServeLogo size="md" />
        </div>

        <svg
          className="sidebar-clouds"
          viewBox="0 0 400 90"
          preserveAspectRatio="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <path
            d="M0,90 L0,58 Q25,38 55,54 Q85,28 122,48 Q160,22 202,46 Q244,24 282,48 Q322,30 356,50 Q382,36 400,52 L400,90 Z"
            fill="#FFFFFF"
            opacity="0.92"
          />
          <path
            d="M0,90 L0,68 Q36,52 70,66 Q112,44 154,65 Q196,46 238,67 Q284,48 328,66 Q366,52 400,66 L400,90 Z"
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
            aria-label="Go to Edu Serve login role selection"
          >
            <EduServeLogo size="sm" />
          </button>
          <InstitutionLogo />
        </header>

        <section className="split-center">{children}</section>

        <footer className="split-footer">
          <div className="footer-announcement">
            <AnnouncementCharacterSvg />
            <div className="announcement-card">
              <h4>Announcement for Students</h4>
              <p>New Student&apos;s Eduserve Login URL</p>
              <a
                href="/student-login"
                onClick={(e) => {
                  if (onNavigate) {
                    e.preventDefault();
                    onNavigate('/student-login');
                  }
                }}
              >
                https://studentportal.bethlehem.edu
              </a>
            </div>
          </div>

          <div className="footer-notes">
            <div className="note-block">
              <h4>Note for Parents :</h4>
              <p>
                Login using Student Reg No &amp; Date of Birth. For Queries, Contact{' '}
                <a href="mailto:parents.support@bethlehem.edu">
                  parents.support@bethlehem.edu
                </a>
              </p>
            </div>
            <div className="note-block">
              <h4>Note for Students :</h4>
              <p>
                For Password Reset and Queries, Contact{' '}
                <a href="mailto:ctcsupport@bethlehem.edu">
                  ctcsupport@bethlehem.edu
                </a>
              </p>
            </div>
          </div>
        </footer>
      </main>
    </div>
  );
}
