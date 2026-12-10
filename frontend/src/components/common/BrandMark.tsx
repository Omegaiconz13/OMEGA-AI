/**
 * The app mark: a black plate with a white opening punched through it and the
 * decision — a red square — sitting in the middle. Black outside, never white.
 */
export function BrandMark({
  className = "h-6 w-6",
}: {
  className?: string;
}) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 256 256"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      {/* plate: black, with the opening cut through it */}
      <path
        d="M44 16H212A28 28 0 0 1 240 44V212A28 28 0 0 1 212 240H44A28 28 0 0 1 16 212V44A28 28 0 0 1 44 16ZM78 78H178V178H78Z"
        fillRule="evenodd"
        fill="#000000"
      />
      {/* the opening itself, so the plate reads on any surface */}
      <rect x="78" y="78" width="100" height="100" fill="#ffffff" />
      {/* the decision */}
      <rect x="96" y="96" width="64" height="64" fill="#e50914" />
    </svg>
  );
}
