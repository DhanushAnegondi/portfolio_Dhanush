// Placeholder block that holds a section's place until its ticket lands. Decorative: hidden from
// assistive tech. Pulse (opacity only) lives in app/(v3)/shell.css and is off under reduced motion.
export default function ContentSkeleton({ height = 160, className = "" }) {
  return <div aria-hidden="true" className={`content-skeleton ${className}`.trim()} style={{ height }} />;
}
