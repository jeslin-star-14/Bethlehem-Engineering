import { PortalSplitLayout } from '../components/PortalSplitLayout';
import {
  StaffParentRoleAvatar,
  StudentRoleAvatar,
} from '../components/BrandLogo';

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
            <StudentRoleAvatar />
            <span className="role-card-label">BET Students</span>
          </button>

          <button
            type="button"
            className="role-card"
            onClick={() => onNavigate('/staff-parent-login')}
          >
            <StaffParentRoleAvatar />
            <span className="role-card-label">Staffs &amp; Parents</span>
          </button>
        </div>
      </div>
    </PortalSplitLayout>
  );
}
