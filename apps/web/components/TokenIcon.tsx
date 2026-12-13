/* eslint-disable @next/next/no-img-element */
export function TokenIcon({ src, name, size = 28 }: { src?: string; name: string; size?: number }) {
  return src ? (
    <img src={src} alt="" width={size} height={size} loading="lazy" className="tok-ic" />
  ) : (
    <span className="tok-ic tok-ph" style={{ width: size, height: size }} aria-hidden="true">
      {name.trim()[0]?.toUpperCase() ?? "?"}
    </span>
  );
}
