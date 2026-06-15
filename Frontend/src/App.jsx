import { BrowserRouter, Route, Routes, Navigate } from 'react-router-dom';

import Navbar from './components/Navbar';
import { ProtectedRoute, AdminRoute } from './components/RouteGuards';

// Public
import Landing from './pages/Landing';
import Login from './pages/Login';
import Signup from './pages/Signup';

// User
import MatchesList from './pages/user/MatchesList';
import MatchDetail from './pages/user/MatchDetail';
import MatchScorecard from './pages/user/MatchScorecard';
import TeamBuilder from './pages/user/TeamBuilder';
import MyContests from './pages/user/MyContests';
import ContestLeaderboard from './pages/user/ContestLeaderboard';
import Wallet from './pages/user/Wallet';
import Account from './pages/user/Account';

// Admin
import AdminLayout from './pages/admin/AdminLayout';
import AdminOverview from './pages/admin/AdminOverview';
import AdminMatches from './pages/admin/AdminMatches';
import AdminPlayers from './pages/admin/AdminPlayers';
import AdminContests from './pages/admin/AdminContests';
import AdminUsers from './pages/admin/AdminUsers';
import AdminWithdrawals from './pages/admin/AdminWithdrawals';

export default function App() {
  return (
    <BrowserRouter>
      <Navbar />
      <Routes>
        {/* Public */}
        <Route path="/" element={<Landing />} />
        <Route path="/login" element={<Login />} />
        <Route path="/signup" element={<Signup />} />

        {/* User (protected) */}
        <Route path="/matches" element={<ProtectedRoute><MatchesList /></ProtectedRoute>} />
        <Route path="/matches/:id" element={<ProtectedRoute><MatchDetail /></ProtectedRoute>} />
        {/* Cricbuzz-style scorecard — separate full-screen page */}
        <Route path="/matches/:id/scorecard" element={<ProtectedRoute><MatchScorecard /></ProtectedRoute>} />
        <Route path="/matches/:matchId/team/new" element={<ProtectedRoute><TeamBuilder /></ProtectedRoute>} />
        <Route path="/matches/:matchId/team/:teamId" element={<ProtectedRoute><TeamBuilder /></ProtectedRoute>} />
        <Route path="/contests" element={<ProtectedRoute><MyContests /></ProtectedRoute>} />
        <Route path="/contests/:contestId/leaderboard" element={<ProtectedRoute><ContestLeaderboard /></ProtectedRoute>} />
        <Route path="/wallet" element={<ProtectedRoute><Wallet /></ProtectedRoute>} />
        <Route path="/account" element={<ProtectedRoute><Account /></ProtectedRoute>} />

        {/* Admin (protected + admin role) */}
        <Route path="/admin" element={<AdminRoute><AdminLayout /></AdminRoute>}>
          <Route index element={<AdminOverview />} />
          <Route path="matches" element={<AdminMatches />} />
          <Route path="players" element={<AdminPlayers />} />
          <Route path="contests" element={<AdminContests />} />
          <Route path="users" element={<AdminUsers />} />
          <Route path="withdrawals" element={<AdminWithdrawals />} />
        </Route>

        {/* Catch-all */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}