import { Routes, Route, Navigate } from 'react-router';
import { useEffect } from 'react';
import { AdminGuard } from './components/AdminGuard';
import { DeletedNotice } from './pages/profile/DeleteAccount';
import { AuthGuard } from './components/AuthGuard';
import { AdminLayout } from './pages/admin/AdminLayout';
import { AdminDashboard } from './pages/admin/AdminDashboard';
import { AccountsPage } from './pages/admin/AccountsPage';
import { AccountDetailPage } from './pages/admin/AccountDetailPage';
import { InvitesPage } from './pages/admin/InvitesPage';
import { InviteTreePage } from './pages/admin/InviteTreePage';
import { AccessRequestsPage } from './pages/admin/AccessRequestsPage';
import { CronLogPage } from './pages/admin/CronLogPage';
import { RolesPage } from './pages/admin/RolesPage';
import { RoleAuditPage } from './pages/admin/RoleAuditPage';
import { TopicsPage } from './pages/admin/TopicsPage';
import { SeasonCompositionPage } from './pages/admin/SeasonCompositionPage';
import { ProposeRevisionPage } from './pages/admin/ProposeRevisionPage';
import { PoliticiansPage } from './pages/admin/PoliticiansPage';
import { CategoriesPage } from './pages/admin/CategoriesPage';
import { CoveragePage } from './pages/admin/CoveragePage';
import { PromotionsPage } from './pages/admin/PromotionsPage';
import { InviteOverridesPage } from './pages/admin/InviteOverridesPage';
import { ReviewQueuePage } from './pages/admin/ReviewQueuePage';
import { TopicRevisionReviewPage } from './pages/admin/TopicRevisionReviewPage';
import { StanceReviewPage } from './pages/admin/StanceReviewPage';
import { PoliticianStagingReviewPage } from './pages/admin/PoliticianStagingReviewPage';
import { ResearchReviewPage } from './pages/admin/ResearchReviewPage';
import { EvidenceReviewPage } from './pages/admin/EvidenceReviewPage';
import { ReadRankQuotesPage } from './pages/admin/ReadRankQuotesPage';
import { ReadRankCoveragePage } from './pages/admin/ReadRankCoveragePage';
import { CountyBannerReviewPage } from './pages/admin/CountyBannerReviewPage';
import { StanceBreakdownPage } from './pages/admin/StanceBreakdownPage';
import Login from './pages/Login';
import Signup from './pages/Signup';
import InformSignup from './pages/InformSignup';
import EmailConfirmed from './pages/EmailConfirmed';
import ForgotPassword from './pages/ForgotPassword';
import ResetPassword from './pages/ResetPassword';
import PrivacyPage from './pages/PrivacyPage';
import ProfilePage from './pages/ProfilePage';
import { bootstrapAuth } from './lib/session';
import { signupRedesignEnabled } from './lib/signupFlag';
import SignupRoute from './pages/signup/SignupRoute';
import InformFlow from './pages/signup/InformFlow';
import ConnectFlow from './pages/signup/ConnectFlow';
import PreviewIndex from './pages/signup/PreviewIndex';

function App() {
  // Restore the sign-in from the session cookie. The token is held in memory
  // only (security audit F6-04); see lib/session.ts. Only a 401 from the
  // session check signs the visitor out — a server or network failure does not.
  useEffect(() => {
    void bootstrapAuth();
  }, []);

  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      {/* Break-glass: classic Supabase form, always shown, unadvertised.
          Slated for removal once Supabase Auth sign-ins are disabled (0002). */}
      <Route path="/login/classic" element={<Login allowClassic />} />
      {/* Sign-up redesign (flag VITE_SIGNUP_REDESIGN, off by default): flag off = the two old pages, unchanged. */}
      <Route path="/signup" element={signupRedesignEnabled ? <SignupRoute /> : <Signup />} />
      <Route path="/signup/inform" element={signupRedesignEnabled ? <InformFlow /> : <InformSignup />} />
      {import.meta.env.DEV && signupRedesignEnabled && <Route path="/signup/preview" element={<PreviewIndex />} />}
      <Route path="/signup/connect" element={signupRedesignEnabled ? <ConnectFlow /> : <Navigate to="/login" replace />} />
      <Route path="/email-confirmed" element={<EmailConfirmed />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/reset-password" element={<ResetPassword />} />
      <Route path="/account-deleted" element={<DeletedNotice />} />
      <Route path="/privacy" element={<PrivacyPage />} />

      {/* Authenticated (any tier) */}
      <Route element={<AuthGuard />}>
        <Route path="/profile" element={<ProfilePage />} />
      </Route>

      {/* Admin only */}
      <Route element={<AdminGuard />}>
        <Route path="/admin" element={<AdminLayout />}>
          <Route index element={<AdminDashboard />} />
          <Route path="accounts" element={<AccountsPage />} />
          <Route path="accounts/:userId" element={<AccountDetailPage />} />
          <Route path="promotions" element={<PromotionsPage />} />
          <Route path="invites" element={<InvitesPage />} />
          <Route path="invites/tree" element={<InviteTreePage />} />
          <Route path="invites/tree/:userId" element={<InviteTreePage />} />
          <Route path="invite-overrides" element={<InviteOverridesPage />} />
          <Route path="access-requests" element={<AccessRequestsPage />} />
          <Route path="cron-log" element={<CronLogPage />} />
          <Route path="roles" element={<RolesPage />} />
          <Route path="role-audit" element={<RoleAuditPage />} />
          <Route path="topics" element={<TopicsPage />} />
          <Route path="topics/:topicKey/propose" element={<ProposeRevisionPage />} />
          <Route path="seasons" element={<SeasonCompositionPage />} />
          <Route path="stance-breakdown" element={<StanceBreakdownPage />} />
          <Route path="politicians" element={<PoliticiansPage />} />
          <Route path="categories" element={<CategoriesPage />} />
          <Route path="coverage" element={<CoveragePage />} />
          <Route path="coverage/map" element={<Navigate to="/admin/coverage" replace />} />
          <Route path="review" element={<ReviewQueuePage />} />
          <Route path="review/stances/:id" element={<StanceReviewPage />} />
          <Route path="review/politicians/:id" element={<PoliticianStagingReviewPage />} />
          <Route path="review/research/:id" element={<ResearchReviewPage />} />
          <Route path="review/evidence" element={<EvidenceReviewPage />} />
          <Route path="review/topics/:id" element={<TopicRevisionReviewPage />} />
          <Route path="readrank-quotes" element={<ReadRankQuotesPage />} />
          <Route path="readrank-coverage" element={<ReadRankCoveragePage />} />
          <Route path="county-banners" element={<CountyBannerReviewPage />} />
        </Route>
      </Route>

      {/* Default: send unauthenticated users to login */}
      <Route path="*" element={<Navigate to="/login" replace />} />
    </Routes>
  );
}

export default App;
