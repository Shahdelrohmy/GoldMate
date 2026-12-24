import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider } from './auth/AuthProvider'
import { FeedbackProvider } from './components/feedback'
import { AdminLayout } from './components/AdminLayout'
import { RequireAdmin } from './components/RequireAdmin'
import { DashboardPage } from './pages/DashboardPage'
import { GoldPricesPage } from './pages/GoldPricesPage'
import { LoginPage } from './pages/LoginPage'
import { PriceRangesPage } from './pages/PriceRangesPage'
import { SettingsPage } from './pages/SettingsPage'
import { InvoicesPage } from './pages/InvoicesPage'
import { ReviewsPage } from './pages/ReviewsPage'
import { UsersPage } from './pages/UsersPage'
import { ShopsPage } from './pages/ShopsPage'

export default function App() {
  return (
    <AuthProvider>
      <FeedbackProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route element={<RequireAdmin />}>
            <Route element={<AdminLayout />}>
              <Route path="/dashboard" element={<DashboardPage />} />
              <Route path="/settings" element={<SettingsPage />} />
              <Route path="/shops" element={<ShopsPage />} />
              <Route path="/users" element={<UsersPage />} />
              <Route path="/invoices" element={<InvoicesPage />} />
              <Route path="/reviews" element={<ReviewsPage />} />
              <Route path="/price-ranges" element={<PriceRangesPage />} />
              <Route path="/gold-prices" element={<GoldPricesPage />} />
              <Route path="*" element={<Navigate to="/dashboard" replace />} />
            </Route>
          </Route>
        </Routes>
      </BrowserRouter>
      </FeedbackProvider>
    </AuthProvider>
  )
}
