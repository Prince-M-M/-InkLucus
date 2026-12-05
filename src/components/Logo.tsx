/* eslint-disable @next/next/no-img-element */

/**
 * InkLucus mark: a drop of ink holding a tree whose leaves are books.
 * `onDark` uses the inverted drawing (light drop, dark tree) for dark backgrounds;
 * otherwise the dark drawing is shown, switching automatically in dark mode.
 */
export function LogoMark({ className = "h-9 w-auto", onDark = false }: { className?: string; onDark?: boolean }) {
  if (onDark) return <img src="/brand/logo-mark-light.png" alt="" width={167} height={256} className={className} />;
  return (
    <>
      <img src="/brand/logo-mark.png" alt="" width={167} height={256} className={`${className} dark:hidden`} />
      <img src="/brand/logo-mark-light.png" alt="" width={167} height={256} className={`${className} hidden dark:block`} />
    </>
  );
}

export function Logo({ className = "", onDark = false }: { className?: string; onDark?: boolean }) {
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      <LogoMark onDark={onDark} />
      <span className="font-display text-xl font-semibold tracking-tight">
        Ink<span className={onDark ? "text-gold-400" : "text-gold-600 dark:text-gold-400"}>Lucus</span>
      </span>
    </span>
  );
}
