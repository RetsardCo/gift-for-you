import { ErrorBoundary } from './components/ErrorBoundary';
import { BoxStudioPage } from './pages/BoxStudioPage';
import { CreatorPage } from './pages/CreatorPage';
import { InboxContributePage, InboxCreatePage, InboxManagePage } from './pages/InboxPages';
import { LandingPage } from './pages/LandingPage';
import { NotFoundPage, PrivacyPage, ReportAbusePage, TermsPage } from './pages/LegalPages';
import { ManagePage } from './pages/ManagePage';
import { RecipientPage } from './pages/RecipientPage';
import { TreeRoomPage } from './pages/TreeRoomPage';
import { RouterProvider, useRouter } from './utils/router';

function AppRoutes() {
  const { pathname } = useRouter();
  const normalized = pathname.length > 1 && pathname.endsWith('/') ? pathname.slice(0, -1) : pathname;

  if (normalized === '/') return <BoxStudioPage />;
  if (normalized === '/post-office') return <LandingPage />;
  if (normalized === '/create') return <CreatorPage />;
  if (normalized === '/manage') return <ManagePage />;
  if (normalized === '/inbox' || normalized === '/secret') return <InboxCreatePage />;
  if (normalized === '/room' || normalized === '/rooms') return <TreeRoomPage />;
  if (normalized === '/privacy') return <PrivacyPage />;
  if (normalized === '/terms') return <TermsPage />;
  if (normalized === '/report') return <ReportAbusePage />;
  if (normalized === '/not-found') return <NotFoundPage />;

  const roomMatch = /^\/room\/([a-zA-Z0-9_-]+)$/.exec(normalized);
  if (roomMatch) return <TreeRoomPage publicId={decodeURIComponent(roomMatch[1])} />;

  const giftMatch = /^\/gift\/([a-zA-Z0-9_-]+)$/.exec(normalized);
  if (giftMatch) return <RecipientPage publicId={decodeURIComponent(giftMatch[1])} />;

  const manageMatch = /^\/manage\/([a-zA-Z0-9_-]+)$/.exec(normalized);
  if (manageMatch) return <ManagePage publicIdParam={decodeURIComponent(manageMatch[1])} />;

  const inboxManageMatch = /^\/inbox\/manage\/([a-zA-Z0-9_-]+)$/.exec(normalized);
  if (inboxManageMatch) return <InboxManagePage publicId={decodeURIComponent(inboxManageMatch[1])} />;

  const inboxContribMatch = /^\/inbox\/([a-zA-Z0-9_-]+)$/.exec(normalized);
  if (inboxContribMatch) return <InboxContributePage publicId={decodeURIComponent(inboxContribMatch[1])} />;

  return <NotFoundPage />;
}

export default function App() {
  return (
    <ErrorBoundary>
      <RouterProvider>
        <AppRoutes />
      </RouterProvider>
    </ErrorBoundary>
  );
}
