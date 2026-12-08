import React from 'react';

/**
 * Yaru symbolic icon, recoloured with `currentColor` via a CSS mask
 * (exactly how GTK renders symbolic icons). Files live in /public/icons.
 */
export default function Icon({ name, size = 16, className = '', style, label }) {
  const url = `${process.env.PUBLIC_URL || ''}/icons/${name}.svg`;
  return (
    <span
      className={`icon ${className}`}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      style={{
        width: size,
        height: size,
        WebkitMaskImage: `url(${url})`,
        maskImage: `url(${url})`,
        ...style,
      }}
    />
  );
}
