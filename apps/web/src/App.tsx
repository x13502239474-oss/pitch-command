import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useAppStore } from './stores/appStore';
import { AppLayout } from './layouts/AppLayout';
import { AuthPage } from './pages/AuthPage';
import { SavesPage } from './pages/SavesPage';
import { PortalPage } from './pages/PortalPage';
import { SquadPage } from './pages/SquadPage';
import { PlayerDetailPage } from './pages/PlayerDetailPage';
import { TacticsPage } from './pages/TacticsPage';
import { RecruitmentPage } from './pages/RecruitmentPage';
import { TrainingPage } from './pages/TrainingPage';
import { ClubPage } from './pages/ClubPage';
import { StandingsPage } from './pages/StandingsPage';
import { FixturesPage } from './pages/FixturesPage';
import { MatchPage } from './pages/MatchPage';
import { SocialPage } from './pages/SocialPage';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 15_000,
      retry: 1,
    },
  },
});

function RequireAuth({ children }: { children: React.ReactNode }) {
  const token = useAppStore((s) => s.token);
  if (!token) return <Navigate to="/auth" replace />;
  return <>{children}</>;
}

export function App() {
  const token = useAppStore((s) => s.token);
  const activeSaveId = useAppStore((s) => s.activeSaveId);

  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <Routes>
          <Route path="/auth" element={<AuthPage />} />
          <Route
            path="/saves"
            element={
              <RequireAuth>
                <SavesPage />
              </RequireAuth>
            }
          />

          {/* Full-screen Live 2D Match Page */}
          <Route
            path="/save/:saveId/match/:matchId"
            element={
              <RequireAuth>
                <MatchPage />
              </RequireAuth>
            }
          />

          {/* Main 6-module App Shell */}
          <Route
            path="/save/:saveId"
            element={
              <RequireAuth>
                <AppLayout />
              </RequireAuth>
            }
          >
            <Route index element={<Navigate to="portal" replace />} />
            <Route path="portal" element={<PortalPage />} />
            <Route path="squad" element={<SquadPage />} />
            <Route path="player/:playerId" element={<PlayerDetailPage />} />
            <Route path="tactics" element={<TacticsPage />} />
            <Route path="recruitment" element={<RecruitmentPage />} />
            <Route path="training" element={<TrainingPage />} />
            <Route path="club" element={<ClubPage />} />
            <Route path="standings" element={<StandingsPage />} />
            <Route path="fixtures" element={<FixturesPage />} />
            <Route path="social" element={<SocialPage />} />
          </Route>

          <Route
            path="*"
            element={
              token ? (
                activeSaveId ? (
                  <Navigate to={`/save/${activeSaveId}/portal`} replace />
                ) : (
                  <Navigate to="/saves" replace />
                )
              ) : (
                <Navigate to="/auth" replace />
              )
            }
          />
        </Routes>
      </BrowserRouter>
    </QueryClientProvider>
  );
}
