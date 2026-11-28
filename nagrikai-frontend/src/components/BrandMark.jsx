import React from "react";

/**
 * NagrikAI geometric brand mark ("Civic Beacon N").
 * Renders cleanly at any size across Splash, Welcome, and sidebar headers.
 */
export function BrandMark({ small = false, className = "" }) {
  const uid = React.useId().replace(/:/g, "");
  const bgId = `nagrik-bg-${uid}`;
  const glowId = `nagrik-glow-${uid}`;
  const strokeId = `nagrik-stroke-${uid}`;
  const nodeId = `nagrik-node-${uid}`;

  return (
    <div
      className={`brand-mark ${small ? "small" : ""} ${className}`.trim()}
      aria-label="NagrikAI logo"
      role="img"
    >
      <svg viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <linearGradient id={bgId} x1="12" y1="8" x2="88" y2="92" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#11202B" />
            <stop offset="100%" stopColor="#070D12" />
          </linearGradient>
          <radialGradient id={glowId} cx="68%" cy="30%" r="55%">
            <stop offset="0%" stopColor="#2BD9A2" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#2BD9A2" stopOpacity="0" />
          </radialGradient>
          <linearGradient id={strokeId} x1="24" y1="74" x2="72" y2="26" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#18B988" />
            <stop offset="55%" stopColor="#2BD9A2" />
            <stop offset="100%" stopColor="#5CF3C4" />
          </linearGradient>
          <linearGradient id={nodeId} x1="62" y1="22" x2="76" y2="36" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#D8FFF2" />
            <stop offset="100%" stopColor="#2BD9A2" />
          </linearGradient>
        </defs>

        <rect x="2" y="2" width="96" height="96" rx="24" fill={`url(#${bgId})`} />
        <rect x="2" y="2" width="96" height="96" rx="24" fill={`url(#${glowId})`} />
        <rect
          x="3"
          y="3"
          width="94"
          height="94"
          rx="23"
          stroke="#2BD9A2"
          strokeOpacity="0.34"
          strokeWidth="2"
        />

        <path
          d="M27 73V29L69 73V47"
          stroke={`url(#${strokeId})`}
          strokeWidth="10.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="69" cy="29" r="6.2" fill={`url(#${nodeId})`} />
        <path
          d="M71.2 16.7A12.5 12.5 0 0 1 81.3 26.8"
          stroke="#5CF3C4"
          strokeWidth="3.4"
          strokeLinecap="round"
          strokeOpacity="0.9"
        />
      </svg>
    </div>
  );
}
