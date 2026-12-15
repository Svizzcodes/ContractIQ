import React from 'react';

interface BrandMarkProps {
  size?: number;
  showWordmark?: boolean;
}

/**
 * Exact ContractIQ mark from Logo Inspo/fa472282-624d-4998-b31c-ce390411bf8b.png:
 * Constructed on a 4x4 grid with sleek thinner arcs, crisp 90-degree outer ends,
 * and balanced diagonal separation, paired with the ContractIQ wordmark.
 */
export const BrandMark: React.FC<BrandMarkProps> = ({
  size = 26,
  showWordmark = true,
}) => {
  return (
    <span className="ciq-brand-lockup">
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="ciq-brand-glyph"
      >
        {/* Top-left smooth quarter-ring arc (center 4,4; outer R=34, inner r=18) */}
        <path
          d="M22 4H38C38 22.7777 22.7777 38 4 38V22C13.9411 22 22 13.9411 22 4Z"
          fill="#EFEBF8"
        />
        {/* Bottom-right mirrored quarter-ring arc (center 60,60; outer R=34, inner r=18) */}
        <path
          d="M42 60H26C26 41.2223 41.2223 26 60 26V42C50.0589 42 42 50.0589 42 60Z"
          fill="#EFEBF8"
        />
      </svg>
      {showWordmark && (
        <span className="ciq-wordmark">
          <span className="wm-contract">Contract</span>
          <span className="wm-iq">IQ</span>
        </span>
      )}
    </span>
  );
};
