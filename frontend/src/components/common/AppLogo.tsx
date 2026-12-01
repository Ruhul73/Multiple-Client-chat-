export function AppLogo({ size = 36 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="app-logo-svg"
    >
      <rect width="40" height="40" rx="12" fill="url(#chathub-grad)" />
      <path
        d="M11.5 14.5C11.5 12.2909 13.2909 10.5 15.5 10.5H24.5C26.7091 10.5 28.5 12.2909 28.5 14.5V21.5C28.5 23.7091 26.7091 25.5 24.5 25.5H18.2L13.2 29.3C12.54 29.8 11.6 29.33 11.6 28.5V25.2C11.53 24.98 11.5 24.74 11.5 24.5V14.5Z"
        fill="#07130f"
        fillOpacity="0.88"
      />
      <circle cx="16.5" cy="18" r="1.6" fill="#4ade80" />
      <circle cx="20" cy="18" r="1.6" fill="#4ade80" />
      <circle cx="23.5" cy="18" r="1.6" fill="#4ade80" />
      <defs>
        <linearGradient id="chathub-grad" x1="4" y1="4" x2="36" y2="36" gradientUnits="userSpaceOnUse">
          <stop stopColor="#4ade80" />
          <stop offset="1" stopColor="#0d9488" />
        </linearGradient>
      </defs>
    </svg>
  );
}
