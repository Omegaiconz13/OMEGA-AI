/**
 * The app mark: the omega — the last word, the end of the alphabet — in
 * pitch black on a pale plate. Omega AI.
 */
export function BrandMark({
  className = "h-6 w-6",
}: {
  className?: string;
}) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 32 32"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <rect width="32" height="32" rx="7.5" className="fill-card" />
      <text
        x="16"
        y="23.5"
        textAnchor="middle"
        fontFamily="Georgia, 'Times New Roman', serif"
        fontSize="17"
        fontWeight="700"
        className="fill-foreground"
      >
        Ω
      </text>
    </svg>
  );
}
