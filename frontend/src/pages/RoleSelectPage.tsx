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
                <GraduationCap size={21} strokeWidth={1.75} />
              </span>
              <div className="role-card-copy">
                <span className="role-card-label">Students</span>
                <span className="role-card-hint">Google account sign-in</span>
              </div>
            </div>
            <ChevronRight size={19} className="role-card-arrow" />
          </button>

          <button
            type="button"
            className="role-card"
            onClick={() => onNavigate('/staff-parent-login')}
          >
            <div className="role-card-left">
              <span className="role-icon-badge">
                <Users size={21} strokeWidth={1.75} />
              </span>
              <div className="role-card-copy">
                <span className="role-card-label">Staffs &amp; Parents</span>
                <span className="role-card-hint">Faculty ID or Student Reg No &amp; DOB</span>
              </div>
            </div>
            <ChevronRight size={19} className="role-card-arrow" />
          </button>
        </div>
      </div>
    </PortalSplitLayout>
  );
}
