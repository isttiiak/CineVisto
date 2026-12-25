import type { AppRoute } from '@/lib/router';

interface Props extends Omit<React.AnchorHTMLAttributes<HTMLAnchorElement>, 'href' | 'onClick'> {
  to: AppRoute;
  onGo: () => void;
}

/**
 * A link to another page of the app. A plain click runs `onGo` (no reload); everything else is a normal link:
 * open in a new tab, followed by search engines, and working before the app has loaded.
 */
export function AppLink({ to, onGo, ...props }: Props) {
  return (
    <a
      href={to}
      onClick={(e) => {
        if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        onGo();
      }}
      {...props}
    />
  );
}
