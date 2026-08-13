/**
 * Ambient background — slow-drifting radial orbs that give the paper
 * backdrop depth without any images. Pure CSS, `aria-hidden`.
 */
export function Ambience() {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 overflow-hidden">
      <span className="orb orb-clay" />
      <span className="orb orb-moss" />
      <span className="orb orb-gilt" />
    </div>
  );
}
