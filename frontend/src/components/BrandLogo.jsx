import React, { useState } from 'react';

export default function BrandLogo({ className = 'h-11 w-auto object-contain' }) {
  const [imgFailed, setImgFailed] = useState(false);

  if (imgFailed) {
    return (
      <span className="text-xl font-extrabold tracking-tight bg-gradient-to-r from-blue-700 via-sky-500 to-violet-600 bg-clip-text text-transparent">
        InternMatch AI
      </span>
    );
  }

  return (
    <img
      src="/logo.png"
      alt="InternMatch AI"
      onError={() => setImgFailed(true)}
      className={className}
    />
  );
}