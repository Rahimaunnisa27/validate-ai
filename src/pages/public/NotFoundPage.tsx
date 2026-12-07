import { ArrowLeft, Compass, LayoutDashboard } from 'lucide-react';
import { Link } from 'react-router-dom';
import { PublicFooter } from '../../components/public/PublicFooter.tsx';
import { PublicNavbar } from '../../components/public/PublicNavbar.tsx';
import { useAuth } from '../../context/AuthContext.tsx';

export function NotFoundPage() {
  const { user } = useAuth();

  return (
    <div className="min-h-screen bg-surface-canvas text-ink-primary flex flex-col">
      <PublicNavbar />
      <main className="flex-1 flex items-center justify-center px-6 pt-28 pb-20">
        <div className="w-full max-w-lg rounded-2xl border border-border-hairline bg-surface-subtle p-8 sm:p-10 text-center space-y-5">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-brand-primary/10 text-brand-primary">
            <Compass className="h-6 w-6" aria-hidden="true" />
          </div>

          <div className="space-y-2">
            <p className="font-mono text-xs font-semibold uppercase tracking-widest text-brand-primary">
              Error 404
            </p>
            <h1 className="font-display text-2xl font-bold tracking-tight text-ink-primary sm:text-3xl">
              Page not found
            </h1>
            <p className="text-sm leading-relaxed text-ink-secondary">
              The page you requested does not exist or may have been moved. Use the links below to
              return to a valid page.
            </p>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:justify-center pt-2">
            <Link
              to="/"
              className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-brand-primary px-5 text-sm font-medium text-white hover:bg-brand-primary-hover transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Back to Home
            </Link>
            {user && (
              <Link
                to="/dashboard"
                className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-border-hairline bg-surface-canvas px-5 text-sm font-medium text-ink-primary hover:bg-surface-subtle transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
              >
                <LayoutDashboard className="h-4 w-4" aria-hidden="true" />
                Go to Dashboard
              </Link>
            )}
          </div>
        </div>
      </main>
      <PublicFooter />
    </div>
  );
}
