export default function Mark({ size = 26 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" focusable="false">
      <rect x="2" y="25" width="10" height="3" fill="var(--forest)" />
      <rect x="2" y="16" width="17" height="3" fill="var(--forest)" />
      <rect x="2" y="7" width="24" height="3" fill="var(--forest)" />
      <rect x="14" y="6" width="16" height="5" fill="var(--cipher)" />
    </svg>
  );
}
