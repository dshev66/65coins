import { useEffect, useRef } from "react";
import {
  Navigate,
  Route,
  Routes,
  useLocation,
  type Location,
} from "react-router-dom";
import { UnlockGate } from "./auth/UnlockGate";
import { CloudSyncBootstrap } from "./components/CloudSyncBootstrap";
import { AppHeader } from "./components/AppHeader";
import { BottomNav } from "./components/BottomNav";
import { MonthCursorProvider } from "./hooks/MonthCursorContext";
import { AccountsPage } from "./pages/AccountsPage";
import { AddPage } from "./pages/AddPage";
import { CategoriesPage } from "./pages/CategoriesPage";
import { OverviewPage } from "./pages/OverviewPage";
import { SettingsPage } from "./pages/SettingsPage";
import { TransactionsPage } from "./pages/TransactionsPage";

function AppChrome() {
  const location = useLocation();
  const isAdd = location.pathname.startsWith("/add");
  const lastMainRef = useRef<Location>({
    pathname: "/transactions",
    search: "",
    hash: "",
    state: null,
    key: "default",
  });

  useEffect(() => {
    if (!location.pathname.startsWith("/add")) {
      lastMainRef.current = location;
    }
  }, [location]);

  const mainLocation = isAdd ? lastMainRef.current : location;

  return (
    <MonthCursorProvider>
      <div className="app-shell">
        <AppHeader />
        <main className="app-main">
          <Routes location={mainLocation}>
            <Route path="/" element={<Navigate to="/transactions" replace />} />
            <Route path="/accounts" element={<AccountsPage />} />
            <Route path="/categories" element={<CategoriesPage />} />
            <Route path="/transactions" element={<TransactionsPage />} />
            <Route path="/overview" element={<OverviewPage />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="*" element={<Navigate to="/transactions" replace />} />
          </Routes>
        </main>
        <BottomNav />
        {isAdd && (
          <Routes>
            <Route path="/add/:transactionId?" element={<AddPage />} />
          </Routes>
        )}
      </div>
    </MonthCursorProvider>
  );
}

export function App() {
  return (
    <UnlockGate>
      <CloudSyncBootstrap>
        <AppChrome />
      </CloudSyncBootstrap>
    </UnlockGate>
  );
}
