import React from 'react';

const Card = ({ children, className = '', hoverEffect = false }) => {
  return (
    <div 
      className={`
        bg-surface/80 backdrop-blur-md border border-white/10 rounded-xl p-6
        ${hoverEffect ? 'transition-transform duration-300 hover:-translate-y-1 hover:border-secondary/50 hover:shadow-[0_0_22px_rgba(166,107,255,0.2)]' : ''}
        ${className}
      `}
    >
      {children}
    </div>
  );
};

export default Card;
