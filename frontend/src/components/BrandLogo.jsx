function AurelisMark({ size, className = '' }) {
  return (
    <img
      src={`${import.meta.env.BASE_URL}aurelis-mark.svg`}
      alt=""
      width={size}
      height={size}
      className={`aurelis-mark ${className}`}
    />
  );
}

export default function BrandLogo({ variant = 'lockup', size = 38, className = '' }) {
  if (variant === 'mark') {
    return <AurelisMark size={size} className={className} />;
  }

  return (
    <span className={`aurelis-lockup ${className}`}>
      <AurelisMark size={size} />
      <span className="aurelis-lockup__wordmark">Aurelis</span>
    </span>
  );
}
