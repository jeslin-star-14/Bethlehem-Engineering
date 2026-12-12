import { ChevronRight, GraduationCap, Users } from 'lucide-react';
import { PortalSplitLayout } from '../components/PortalSplitLayout';
import { useAuth } from '../context/AuthContext';

interface RoleSelectPageProps {
  onNavigate: (path: string) => void;
}

export function RoleSelectPage({ onNavigate }: RoleSelectPageProps) {
  const { securityNotice, clearSecurityNotice } = useAuth();

  return (
    <PortalSplitLayout onNavigate={onNavigate}>
      <div className="role-select-box">
        <h1 className="role-select-title">
          Select the role to <span>Login</span>
        </h1>

        {securityNotice && (
          <div className="form-error" role="alert">
            {securityNotice}
          </div>
        )}

        <div className="role-card-stack">
          <button
            type="button"
            className="role-card"
            onClick={() => {
              clearSecurityNotice();
              onNavigate('/student-login');
            }}
          >
            <div className="role-card-left">
              <span className="role-icon-badge">
                <GraduationCap size={21} strokeWidth={1.75} />
              </span>
              <span className="role-card-label">Students</span>
            </div>
            <ChevronRight size={19} className="role-card-arrow" />
          </button>

          <button
            type="button"
            className="role-card"
            onClick={() => {
              clearSecurityNotice();
              onNavigate('/staff-parent-login');
            }}
          >
            <div className="role-card-left">
              <span className="role-icon-badge">
                <Users size={21} strokeWidth={1.75} />
              </span>
              <span className="role-card-label">Staffs &amp; Parents</span>
            </div>
            <ChevronRight size={19} className="role-card-arrow" />
          </button>
        </div>
      </div>
    </PortalSplitLayout>
  );
}
