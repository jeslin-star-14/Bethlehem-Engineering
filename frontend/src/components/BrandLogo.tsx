export function EduServeLogo({ size = 'md' }: { size?: 'sm' | 'md' | 'lg' }) {
  const scale = size === 'lg' ? 1.35 : size === 'sm' ? 0.9 : 1;
  return (
    <div
      className="es-logo"
      style={{ transform: `scale(${scale})`, transformOrigin: 'center' }}
    >
      <svg
        width="44"
        height="34"
        viewBox="0 0 64 48"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <path
          d="M8 8H30V14H15V21H27V27H15V34H30V40H8V8Z"
          fill="#3E4466"
        />
        <path
          d="M54 14C54 10.7 51.3 8 48 8H36C31.6 8 28 11.6 28 16C28 20.4 31.6 24 36 24H45C46.7 24 48 25.3 48 27C48 28.7 46.7 30 45 30H29V36H45C50 36 54 32 54 27C54 22 50 18 45 18H36C34.9 18 34 17.1 34 16C34 14.9 34.9 14 36 14H54Z"
          fill="#3E4466"
        />
        <path d="M23 18.5L32 24L23 29.5V18.5Z" fill="#E53935" />
      </svg>
      <span className="es-logo-text">Edu Serve</span>
    </div>
  );
}

export function InstitutionLogo() {
  return (
    <div className="inst-logo" title="Bethlehem Engineering">
      <svg
        width="32"
        height="32"
        viewBox="0 0 40 40"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <circle cx="20" cy="20" r="18" fill="#1D3557" />
        <path d="M20 8L28 13V21C28 26.2 24.5 30.4 20 32C15.5 30.4 12 26.2 12 21V13L20 8Z" fill="#F4A261" />
        <path d="M20 11.5L25 14.8V20.5C25 24 22.8 26.8 20 28C17.2 26.8 15 24 15 20.5V14.8L20 11.5Z" fill="#FFFFFF" />
        <path d="M18.5 16H21.5V24H18.5V16Z" fill="#1D3557" />
        <path d="M16.5 18.5H23.5V21H16.5V18.5Z" fill="#1D3557" />
      </svg>
      <div className="inst-logo-words">
        <span className="inst-logo-title">Bethlehem</span>
        <span className="inst-logo-sub">ENGINEERING</span>
      </div>
    </div>
  );
}

export function StudentRoleAvatar() {
  return (
    <svg width="38" height="38" viewBox="0 0 48 48" fill="none" aria-hidden="true">
      <circle cx="24" cy="24" r="22" fill="#DCE8FA" />
      <circle cx="24" cy="22" r="8" fill="#F4C7A1" />
      <path d="M13 39C14.5 33 18.8 30 24 30C29.2 30 33.5 33 35 39" fill="#1E4B8F" />
      <path d="M20 30L24 36L28 30" fill="#F5B041" />
      <path d="M12 15L24 10L36 15L24 20L12 15Z" fill="#1B3A6B" />
      <path d="M18 17V21C18 22.5 20.7 23.8 24 23.8C27.3 23.8 30 22.5 30 21V17" fill="#254E8F" />
      <path d="M34 16V23" stroke="#F5B041" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export function StaffParentRoleAvatar() {
  return (
    <svg width="38" height="38" viewBox="0 0 48 48" fill="none" aria-hidden="true">
      <circle cx="24" cy="24" r="22" fill="#FCE4D6" />
      <circle cx="24" cy="20" r="9" fill="#2F3542" />
      <circle cx="24" cy="22" r="7" fill="#F4C7A1" />
      <path d="M16 19C17.5 15 21.5 14 24 14C27 14 30.5 15.5 31.5 19.5" fill="#2F3542" />
      <path d="M14 39C15.5 33 19.5 30 24 30C28.5 30 32.5 33 34 39" fill="#D94862" />
      <circle cx="20.5" cy="22" r="1.8" stroke="#333" strokeWidth="1" fill="none" />
      <circle cx="27.5" cy="22" r="1.8" stroke="#333" strokeWidth="1" fill="none" />
      <path d="M22.3 22H25.7" stroke="#333" strokeWidth="1" />
    </svg>
  );
}

export function AnnouncementCharacterSvg() {
  return (
    <svg width="96" height="118" viewBox="0 0 110 135" fill="none" aria-hidden="true">
      {/* Hair */}
      <path
        d="M52 12C44 10 35 16 32 23C25 22 18 27 16 34C13 43 21 51 31 50C38 49 45 42 47 34"
        fill="#2F3142"
      />
      <circle cx="54" cy="25" r="10" fill="#2F3142" />
      {/* Face */}
      <circle cx="55" cy="28" r="7.5" fill="#F3C1AC" />
      {/* Torso */}
      <path d="M44 40L63 39L68 68L41 68L44 40Z" fill="#2894E6" />
      {/* Arm pointing */}
      <path d="M62 42L82 59L78 63L59 49" fill="#2894E6" />
      <circle cx="82" cy="62" r="3" fill="#F3C1AC" />
      {/* Left arm */}
      <path d="M45 43L37 64L42 66L48 48" fill="#2894E6" />
      {/* Trousers */}
      <path d="M41 68L68 68L73 116L58 116L54 88L47 116L32 116L41 68Z" fill="#2B2E42" />
      {/* Shoes */}
      <ellipse cx="38" cy="119" rx="6" ry="3" fill="#1F2233" />
      <ellipse cx="66" cy="119" rx="6" ry="3" fill="#1F2233" />
    </svg>
  );
}
