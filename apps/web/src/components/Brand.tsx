

export function Brand() {
  return <div className="flex shrink-0 items-center gap-1.5 text-lg font-extrabold tracking-tight sm:text-2xl">
    <svg width="34" height="34" viewBox="0 0 40 40" aria-hidden="true">
      <circle cx="22" cy="18" r="16" fill="#00994e"/>
      <path d="M7 23Q26 22 27 3M12 31Q31 28 35 9" stroke="white" strokeWidth="2" fill="none"/>
      <path d="M9 27Q29 26 31 6" stroke="white" strokeWidth="2" strokeDasharray="2 2" fill="none"/>
      <path d="M1 35 14 22l4 4-14 11zm10 3 9-9 2 2-7 7z" fill="#073a29"/>
    </svg>
    <span>Krikbuzz<span className="text-pitch"> Live</span></span>
  </div>;
}

