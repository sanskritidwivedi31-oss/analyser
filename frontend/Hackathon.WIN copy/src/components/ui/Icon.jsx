import React from 'react';

export default function Icon({ name, className = '', ariaHidden = true }) {
  return (
    <i
      className={`${name} ${className}`.trim()}
      aria-hidden={ariaHidden ? 'true' : undefined}
    />
  );
}
