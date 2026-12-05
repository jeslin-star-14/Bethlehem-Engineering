import { ChevronRight, GraduationCap, Users } from 'lucide-react';
import { PortalSplitLayout } from '../components/PortalSplitLayout';

interface RoleSelectPageProps {
  onNavigate: (path: string) => void;
}

export function RoleSelectPage({ onNavigate }: RoleSelectPageProps) {
  return (
    <PortalSplitLayout onNavigate={onNavigate}>
      <div className="role-select-box">
        <h1 className="role-select-title">
          Select the role to <span>Login</span>
        </h1>

        <div className="role-card-stack">
          <button
            type="button"
            className="role-card"
            onClick={() => onNavigate('/student-login')}
          >
            <div className="role-card-left">
              <span className="role-icon-badge">
                <GraduationCap size={22} strokeWidth={1.8} />
              </span>
              <span className="role-card-label">BET Students</span>
            </div>
            <ChevronRight size={20} className="role-card-arrow" />
          </button>

          <button
            type="button"
            className="role-card"
            onClick={() => onNavigate('/staff-parent-login')}
          >
            <div className="role-card-left">
              <span className="role-icon-badge">
                <Users size={22} strokeWidth={1.8} />
              </span>
              <span className="role-card-label">Staffs &amp; Parents</span>
            </div>
            <ChevronRight size={20} className="role-card-arrow" />
          </button>
        </div>
      </div>
    </PortalSplitLayout>
  );
}
