interface TokenIconProps {
  symbol: string;
  logoUrl?: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const sizeClasses = {
  sm: 'h-6 w-6',
  md: 'h-8 w-8',
  lg: 'h-10 w-10',
};

export function TokenIcon({ symbol, logoUrl, size = 'md', className = '' }: TokenIconProps) {
  const sizeClass = sizeClasses[size];

  if (logoUrl) {
    return <img src={logoUrl} alt={symbol} className={`${sizeClass} rounded-full ${className}`} />;
  }

  return (
    <div
      className={`${sizeClass} rounded-full bg-gray-700 flex items-center justify-center font-bold text-white ${className}`}
    >
      {symbol.slice(0, 1)}
    </div>
  );
}
