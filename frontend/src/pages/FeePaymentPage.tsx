import { useEffect } from 'react';
import { ArrowLeft } from 'lucide-react';
import { InstitutionLogo, PortalBrandLogo } from '../components/BrandLogo';
import { OnlineFeePaymentFlow } from '../components/OnlineFeePaymentFlow';
import { BRAND_CONFIG } from '../config/brand';
import { useAuth } from '../context/AuthContext';

export function FeePaymentPage({ onNavigate }: { onNavigate: (path: string) => void }) {
  const { session } = useAuth();

  useEffect(() => {
    const prevTitle = document.title;
    document.title = `Online Fee Payment — ${BRAND_CONFIG.institutionName} College of ${BRAND_CONFIG.institutionSubtitle}`;

    let metaDesc = document.querySelector('meta[name="description"]');
    const createdMeta = !metaDesc;
    const prevDesc = metaDesc?.getAttribute('content') || '';
    if (!metaDesc) {
      metaDesc = document.createElement('meta');
      metaDesc.setAttribute('name', 'description');
      document.head.appendChild(metaDesc);
    }
    metaDesc.setAttribute(
      'content',
      `Official online fee payment desk for ${BRAND_CONFIG.institutionName} College of ${BRAND_CONFIG.institutionSubtitle}. Verify Roll Number, Date of Birth, and Name to pay tuition and examination fees securely via Razorpay.`
    );

    return () => {
      document.title = prevTitle;
      if (createdMeta && metaDesc?.parentNode) {
        metaDesc.parentNode.removeChild(metaDesc);
      } else if (metaDesc) {
        metaDesc.setAttribute('content', prevDesc);
      }
    };
  }, []);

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
            backLabel={session ? 'Back to Portal' : 'Portal Login'}
            onBack={() => onNavigate(session ? '/portal' : '/')}
          />
        </div>
      </main>
    </div>
  );
}
