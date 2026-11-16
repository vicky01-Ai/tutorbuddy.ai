import type { CSSProperties } from 'react'

export function OwlLogo({
  className = 'w-8 h-8',
  style,
}: {
  className?: string
  style?: CSSProperties
}) {
  return (
    <svg
      className={className}
      style={style}
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-label="TutorBuddy AI Logo"
    >
      {/* Owl body */}
      <ellipse cx="24" cy="28" rx="14" ry="16" fill="currentColor" opacity="0.15" />
      {/* Head */}
      <ellipse cx="24" cy="18" rx="12" ry="11" fill="currentColor" />
      {/* Left ear tuft */}
      <polygon points="14,10 12,4 18,8" fill="currentColor" />
      {/* Right ear tuft */}
      <polygon points="34,10 36,4 30,8" fill="currentColor" />
      {/* Left eye white */}
      <circle cx="19" cy="17" r="5" fill="white" />
      {/* Right eye white */}
      <circle cx="29" cy="17" r="5" fill="white" />
      {/* Left pupil */}
      <circle cx="19" cy="17" r="2.5" fill="#2366F2" />
      {/* Right pupil */}
      <circle cx="29" cy="17" r="2.5" fill="#2366F2" />
      {/* Left eye shine */}
      <circle cx="20" cy="15.5" r="1" fill="white" />
      {/* Right eye shine */}
      <circle cx="30" cy="15.5" r="1" fill="white" />
      {/* Beak */}
      <polygon points="24,21 21,24 27,24" fill="#F59E0B" />
      {/* Body */}
      <ellipse cx="24" cy="34" rx="11" ry="12" fill="currentColor" opacity="0.9" />
      {/* Chest pattern */}
      <ellipse cx="24" cy="34" rx="7" ry="8" fill="white" opacity="0.3" />
      {/* Wings */}
      <ellipse cx="13" cy="34" rx="5" ry="8" fill="currentColor" opacity="0.7" transform="rotate(-10 13 34)" />
      <ellipse cx="35" cy="34" rx="5" ry="8" fill="currentColor" opacity="0.7" transform="rotate(10 35 34)" />
    </svg>
  )
}
