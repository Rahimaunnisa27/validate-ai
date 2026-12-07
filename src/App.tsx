import { lazy, Suspense, type ComponentType } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { Toaster } from 'sonner';
import { RequireAuth } from './components/app/AppShell.tsx';
import { ErrorBoundary } from './components/ui/ErrorBoundary.tsx';
import { AuthProvider } from './context/AuthContext.tsx';
import {
  ForgotPasswordPage,
  LoginPage,
  RegisterPage,
  ResetPasswordPage,
} from './pages/auth/AuthPages.tsx';
import { ContactPage } from './pages/public/ContactPage.tsx';
import {
  AboutPage,
  FeaturesPage,
  HowItWorksPage,
  PrivacyPage,
  TermsPage,
} from './pages/public/InfoPages.tsx';
import { LandingPage } from './pages/public/LandingPage.tsx';
import { NotFoundPage } from './pages/public/NotFoundPage.tsx';

function lazyNamed<TModule extends Record<string, unknown>>(
  loader: () => Promise<TModule>,
  exportName: keyof TModule,
) {
  return lazy(async () => {
    const mod = await loader();
    return { default: mod[exportName] as ComponentType };
  });
}

// Lazy-loaded workspace & system pages
const CompetitorsPage = lazyNamed(() => import('./pages/app/CompetitorsPage.tsx'), 'CompetitorsPage');
const DashboardPage = lazyNamed(() => import('./pages/app/DashboardPage.tsx'), 'DashboardPage');
const ExpensesPage = lazyNamed(() => import('./pages/app/ExpensesPage.tsx'), 'ExpensesPage');
const FinancePage = lazyNamed(() => import('./pages/app/FinancePage.tsx'), 'FinancePage');
const IdeaDetailPage = lazyNamed(() => import('./pages/app/IdeaDetailPage.tsx'), 'IdeaDetailPage');
const IdeasListPage = lazyNamed(() => import('./pages/app/IdeasListPage.tsx'), 'IdeasListPage');
const IdeaWizardPage = lazyNamed(() => import('./pages/app/IdeaWizardPage.tsx'), 'IdeaWizardPage');
const IntegrationStatusPage = lazyNamed(
  () => import('./pages/app/IntegrationStatusPage.tsx'),
  'IntegrationStatusPage',
);
const LeadsPage = lazyNamed(() => import('./pages/app/LeadsPage.tsx'), 'LeadsPage');
const MarketingPage = lazyNamed(() => import('./pages/app/MarketingPage.tsx'), 'MarketingPage');
const PersonasPage = lazyNamed(() => import('./pages/app/PersonasPage.tsx'), 'PersonasPage');
const ReportsListPage = lazyNamed(() => import('./pages/app/ReportsListPage.tsx'), 'ReportsListPage');
const ReportViewerPage = lazyNamed(() => import('./pages/app/ReportViewerPage.tsx'), 'ReportViewerPage');
const ResearchPage = lazyNamed(() => import('./pages/app/ResearchPage.tsx'), 'ResearchPage');
const RoadmapPage = lazyNamed(() => import('./pages/app/RoadmapPage.tsx'), 'RoadmapPage');
const SalesPage = lazyNamed(() => import('./pages/app/SalesPage.tsx'), 'SalesPage');
const SettingsPage = lazyNamed(() => import('./pages/app/SettingsPage.tsx'), 'SettingsPage');
const StartupsPage = lazyNamed(() => import('./pages/app/StartupsPage.tsx'), 'StartupsPage');
const TasksPage = lazyNamed(() => import('./pages/app/TasksPage.tsx'), 'TasksPage');

function RouteLoadingFallback() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="min-h-screen bg-surface-subtle flex items-center justify-center p-6"
    >
      <div className="w-full max-w-sm rounded-xl border border-border-hairline bg-surface-canvas p-6 space-y-3 animate-pulse">
        <div className="h-4 w-2/5 rounded bg-surface-muted" />
        <div className="h-3 w-4/5 rounded bg-surface-muted" />
        <span className="sr-only">Loading page…</span>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <BrowserRouter>
          <Toaster position="top-right" richColors closeButton />
          <Suspense fallback={<RouteLoadingFallback />}>
            <Routes>
            {/* Public Routes (Landing & core pages eagerly loaded) */}
            <Route path="/" element={<LandingPage />} />
            <Route path="/about" element={<AboutPage />} />
            <Route path="/features" element={<FeaturesPage />} />
            <Route path="/how-it-works" element={<HowItWorksPage />} />
            <Route path="/contact" element={<ContactPage />} />
            <Route path="/terms" element={<TermsPage />} />
            <Route path="/privacy" element={<PrivacyPage />} />
            <Route path="/integrations" element={<IntegrationStatusPage />} />

            {/* Auth Routes (Eagerly loaded) */}
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
            <Route path="/reset-password" element={<ResetPasswordPage />} />

            {/* Protected Workspace Routes (Lazy-loaded) */}
            <Route
              path="/dashboard"
              element={
                <RequireAuth>
                  <DashboardPage />
                </RequireAuth>
              }
            />
            <Route
              path="/startups"
              element={
                <RequireAuth>
                  <StartupsPage />
                </RequireAuth>
              }
            />
            <Route
              path="/ideas"
              element={
                <RequireAuth>
                  <IdeasListPage />
                </RequireAuth>
              }
            />
            <Route
              path="/ideas/new"
              element={
                <RequireAuth>
                  <IdeaWizardPage />
                </RequireAuth>
              }
            />
            <Route
              path="/ideas/:id/edit"
              element={
                <RequireAuth>
                  <IdeaWizardPage />
                </RequireAuth>
              }
            />
            <Route
              path="/ideas/:id"
              element={
                <RequireAuth>
                  <IdeaDetailPage />
                </RequireAuth>
              }
            />
            <Route
              path="/reports"
              element={
                <RequireAuth>
                  <ReportsListPage />
                </RequireAuth>
              }
            />
            <Route
              path="/reports/:id"
              element={
                <RequireAuth>
                  <ReportViewerPage />
                </RequireAuth>
              }
            />
            <Route
              path="/finance"
              element={
                <RequireAuth>
                  <FinancePage />
                </RequireAuth>
              }
            />
            <Route
              path="/personas"
              element={
                <RequireAuth>
                  <PersonasPage />
                </RequireAuth>
              }
            />
            <Route
              path="/research"
              element={
                <RequireAuth>
                  <ResearchPage />
                </RequireAuth>
              }
            />
            <Route
              path="/competitors"
              element={
                <RequireAuth>
                  <CompetitorsPage />
                </RequireAuth>
              }
            />
            <Route
              path="/leads"
              element={
                <RequireAuth>
                  <LeadsPage />
                </RequireAuth>
              }
            />
            <Route
              path="/marketing"
              element={
                <RequireAuth>
                  <MarketingPage />
                </RequireAuth>
              }
            />
            <Route
              path="/sales"
              element={
                <RequireAuth>
                  <SalesPage />
                </RequireAuth>
              }
            />
            <Route
              path="/roadmap"
              element={
                <RequireAuth>
                  <RoadmapPage />
                </RequireAuth>
              }
            />
            <Route
              path="/tasks"
              element={
                <RequireAuth>
                  <TasksPage />
                </RequireAuth>
              }
            />
            <Route
              path="/expenses"
              element={
                <RequireAuth>
                  <ExpensesPage />
                </RequireAuth>
              }
            />
            <Route
              path="/settings"
              element={
                <RequireAuth>
                  <SettingsPage />
                </RequireAuth>
              }
            />

              <Route path="*" element={<NotFoundPage />} />
            </Routes>
          </Suspense>
        </BrowserRouter>
      </AuthProvider>
    </ErrorBoundary>
  );
}
