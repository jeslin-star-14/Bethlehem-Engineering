import { ArrowLeft } from 'lucide-react';
import { InstitutionLogo, PortalBrandLogo } from '../components/BrandLogo';
import { OnlineFeePaymentFlow } from '../components/OnlineFeePaymentFlow';
import { useAuth } from '../context/AuthContext';

export function FeePaymentPage({ onNavigate }: { onNavigate: (path: string) => void }) {
  const { session } = useAuth();

  return (
    <div className="portal-shell">
      <header className="portal-topbar">
        <div className="portal-topbar-left">
          <button
            type="button"
            className="sp-logo-drawer-trigger"
            onClick={() => onNavigate(session ? '/portal' : '/')}
            aria-label="Return to portal home"
          >
            <PortalBrandLogo size="sm" />
          </button>
          <span className="portal-pill">ONLINE FEE PAYMENT</span>
        </div>
        <div className="portal-topbar-right">
          <InstitutionLogo />
          <button
            type="button"
            className="btn-logout"
            onClick={() => onNavigate(session ? '/portal' : '/')}
          >
            <ArrowLeft size={14} />
            <span>{session ? 'Back to Portal' : 'Portal Login'}</span>
          </button>
        </div>
      </header>

      <main className="portal-content">
        <div className="sp-public-fee-wrap">
          <OnlineFeePaymentFlow
            backLabel={session ? 'Back to Portal' : 'Back to Login'}
            onBack={() => onNavigate(session ? '/portal' : '/')}
          />
        </div>
      </main>
    </div>
  );
}
