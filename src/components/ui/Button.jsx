import React from "react";

const Button = ({
  children,
  variant = "primary",
  size = "md",
  className = "",
  ...props
}) => {
  const baseStyles =
    "inline-flex items-center justify-center rounded-xl sm:rounded-lg font-medium transition-all duration-200 active:scale-[0.98] focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-offset-surface disabled:opacity-50 disabled:cursor-not-allowed";

  const variants = {
    primary:
      "bg-primary hover:bg-[#f0e300] text-[#171717] font-semibold shadow-[0_0_15px_rgba(255,242,26,0.35)] hover:shadow-[0_0_24px_rgba(255,242,26,0.5)] border border-transparent",
    secondary:
      "bg-surface-highlight hover:bg-[#323232] text-white border border-secondary/30 hover:border-secondary/60",
    ghost: "text-text-muted hover:text-white hover:bg-surface-highlight/60",
    danger:
      "bg-red-600 hover:bg-red-700 text-white shadow-lg shadow-red-900/20",
  };

  const sizes = {
    sm: "px-2.5 py-1.5 text-xs sm:px-3 sm:py-1.5 sm:text-sm",
    md: "px-3.5 py-2 text-xs sm:px-5 sm:py-2.5 sm:text-sm",
    lg: "px-4 py-2.5 text-sm sm:px-6 sm:py-3 sm:text-base",
  };

  return (
    <button
      className={`${baseStyles} ${variants[variant]} ${sizes[size]} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
};

export default Button;
