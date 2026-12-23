import Image from 'next/image';

/** Fills its (relative) parent with one cover, or with a square of four or nine. */
export function CoverMosaic({ covers, sizes, className = '' }: { covers: string[]; sizes: string; className?: string }) {
  const side = covers.length >= 9 ? 3 : covers.length >= 4 ? 2 : 1;
  return (
    <div className="absolute inset-0 grid" style={{ gridTemplateColumns: `repeat(${side}, 1fr)`, gridTemplateRows: `repeat(${side}, 1fr)` }}>
      {covers.slice(0, side * side).map((cover, i) => (
        <div key={i} className="relative">
          <Image src={cover} alt="" fill sizes={sizes} className={`object-cover transition-all duration-700 ${className}`} />
        </div>
      ))}
    </div>
  );
}
