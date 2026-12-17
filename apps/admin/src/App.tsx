import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider } from './auth/AuthProvider'
import { AdminLayout } from './components/AdminLayout'
import { RequireAdmin } from './components/RequireAdmin'
import { GoldPricesPage } from './pages/GoldPricesPage'
import { LoginPage } from './pages/LoginPage'
import { PriceRangesPage } from './pages/PriceRangesPage'
import { SettingsPage } from './pages/SettingsPage'
import { ShopsPage } from './pages/ShopsPage'

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route element={<RequireAdmin />}>
            <Route element={<AdminLayout />}>
              <Route path="/settings" element={<SettingsPage />} />
              <Route path="/shops" element={<ShopsPage />} />
              <Route path="/price-ranges" element={<PriceRangesPage />} />
              <Route path="/gold-prices" element={<GoldPricesPage />} />
              <Route path="*" element={<Navigate to="/settings" replace />} />
            </Route>
          </Route>
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  )
}
