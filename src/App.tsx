import { Component, useState, type ErrorInfo, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { ThemeProvider } from "@/theme/ThemeContext";
import { NavigationProvider, useNavigation } from "@/core/navigation";
import { ShortcutsProvider } from "@/core/ShortcutsContext";
import { Shell } from "@/components/Shell";
import { DashboardScreen } from "@/screens/DashboardScreen";
import { AcademyScreen } from "@/screens/AcademyScreen";
import { LearnScreen } from "@/screens/LearnScreen";
import { PracticeScreen } from "@/screens/PracticeScreen";
import { TranslatorScreen } from "@/screens/TranslatorScreen";
import { GamesScreen } from "@/screens/GamesScreen";
import { ProgressScreen } from "@/screens/ProgressScreen";
import { EncyclopediaScreen } from "@/screens/EncyclopediaScreen";
import { SettingsScreen } from "@/screens/SettingsScreen";
import { CoachScreen } from "@/screens/CoachScreen";

interface ErrorBoundaryState {
  hasError: boolean;
}

class AppErrorBoundary extends Component<
  { children: ReactNode; onRecover: () => void },
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("Relay render error:", error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <ErrorFallback
          onRecover={() => {
            this.setState({ hasError: false });
            this.props.onRecover();
          }}
        />
      );
    }
    return this.props.children;
  }
}

function ErrorFallback({ onRecover }: { onRecover: () => void }) {
  const { t } = useTranslation();
  return (
    <div className="min-h-screen bg-background text-on-background flex items-center justify-center p-6">
      <div className="max-w-md w-full bg-surface-container rounded-2xl border border-outline-variant/50 p-6 space-y-4 text-center">
        <h1 className="text-xl font-bold text-on-surface">{t("app.name")}</h1>
        <p className="text-sm text-on-surface-variant">{t("errorBoundary.description")}</p>
        <button
          type="button"
          onClick={onRecover}
          className="px-5 py-2.5 rounded-xl bg-primary text-on-primary text-sm font-semibold cursor-pointer"
        >
          {t("errorBoundary.goHome")}
        </button>
      </div>
    </div>
  );
}

function ActiveScreen({ onDataResetOrRestore }: { onDataResetOrRestore: () => void }) {
  const { activeTab } = useNavigation();

  switch (activeTab) {
    case "dashboard":
      return <DashboardScreen />;
    case "academy":
      return <AcademyScreen />;
    case "learn":
      return <LearnScreen />;
    case "practice":
      return <PracticeScreen />;
    case "translator":
      return <TranslatorScreen />;
    case "games":
      return <GamesScreen />;
    case "progress":
      return <ProgressScreen />;
    case "encyclopedia":
      return <EncyclopediaScreen />;
    case "coach":
      return <CoachScreen />;
    case "settings":
      return <SettingsScreen onDataResetOrRestore={onDataResetOrRestore} />;
  }
}

export function App() {
  const [restartKey, setRestartKey] = useState(0);

  const handleRestart = () => {
    setRestartKey((k) => k + 1);
  };

  return (
    <AppErrorBoundary onRecover={handleRestart}>
      <ThemeProvider key={`theme-${restartKey}`}>
        <ShortcutsProvider key={`shortcuts-${restartKey}`}>
          <NavigationProvider key={`nav-${restartKey}`}>
            <Shell>
              <ActiveScreen onDataResetOrRestore={handleRestart} />
            </Shell>
          </NavigationProvider>
        </ShortcutsProvider>
      </ThemeProvider>
    </AppErrorBoundary>
  );
}

export default App;
