const stroke = {
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2.25,
  strokeLinecap: "round",
  strokeLinejoin: "round",
};

export function Icon({ children, label }) {
  return (
    <svg width="26" height="26" viewBox="0 0 24 24" aria-hidden={label ? undefined : true} role={label ? "img" : undefined}>
      {label ? <title>{label}</title> : null}
      {children}
    </svg>
  );
}

export function UndoIcon() {
  return (
    <Icon>
      <path {...stroke} d="M9 14H5V10" />
      <path {...stroke} d="M5 12a7 7 0 1 1 2 5" />
    </Icon>
  );
}

export function RedoIcon() {
  return (
    <Icon>
      <path {...stroke} d="M15 14h4V10" />
      <path {...stroke} d="M19 12a7 7 0 1 0-2 5" />
    </Icon>
  );
}

export function SearchIcon() {
  return (
    <Icon>
      <circle {...stroke} cx="11" cy="11" r="6.5" />
      <path {...stroke} d="M16 16l5 5" />
    </Icon>
  );
}

export function PdfIcon() {
  return (
    <Icon>
      <path {...stroke} d="M7 3h7l5 5v13H7z" />
      <path {...stroke} d="M14 3v5h5" />
      <path {...stroke} d="M9 14h6M9 18h4" />
    </Icon>
  );
}

export function AlignLeftIcon() {
  return (
    <Icon>
      <path {...stroke} d="M4 6h16M4 12h10M4 18h16" />
    </Icon>
  );
}

export function AlignCenterIcon() {
  return (
    <Icon>
      <path {...stroke} d="M4 6h16M7 12h10M4 18h16" />
    </Icon>
  );
}

export function BulletIcon() {
  return (
    <Icon>
      <circle cx="6" cy="7" r="1.4" fill="currentColor" />
      <circle cx="6" cy="12" r="1.4" fill="currentColor" />
      <circle cx="6" cy="17" r="1.4" fill="currentColor" />
      <path {...stroke} d="M10 7h10M10 12h10M10 17h10" />
    </Icon>
  );
}

export function NumberIcon() {
  return (
    <Icon>
      <path {...stroke} d="M10 7h10M10 12h10M10 17h10" />
      <text x="3" y="9" fontSize="6.5" fontFamily="Arial" fill="currentColor" fontWeight="700">
        1
      </text>
      <text x="3" y="14.5" fontSize="6.5" fontFamily="Arial" fill="currentColor" fontWeight="700">
        2
      </text>
      <text x="3" y="20" fontSize="6.5" fontFamily="Arial" fill="currentColor" fontWeight="700">
        3
      </text>
    </Icon>
  );
}
