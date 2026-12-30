export function LogoMark({ className = "h-6 w-6 text-orange-500" }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-label="3D printer nozzle"
      className={className}
    >
      <path
        fillRule="evenodd"
        d="M9.2 2h5.6v4H9.2Zm-1 4h7.6L18 8.2v5l-2.2 2.2H8.2L6 13.2v-5Zm.8 9.4h6l-1.3 2.8h-3.4Zm1.3 2.8h3.4l-1 2.8h-1.4Zm1.3 2.8h.8v1h-.8Z"
      />
    </svg>
  );
}

export function Wordmark({ dark = false }: { dark?: boolean }) {
  return (
    <span className={`inline-flex items-center gap-2 font-display text-lg font-bold tracking-tight ${dark ? "text-white" : "text-ink"}`}>
      <LogoMark className="h-5 w-5 text-orange-500" />
      NOZZLE MOTION
    </span>
  );
}
