import { useEffect, useRef, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import {
  Home,
  Compass,
  GraduationCap,
  Dumbbell,
  ArrowLeftRight,
  Gamepad2,
  TrendingUp,
  BookOpen,
  Settings,
} from "lucide-react";
import { useNavigation, type TabId } from "@/core/navigation";
import { AppLogo } from "./AppLogo";

const NAV_ITEMS: { id: TabId; labelKey: string; icon: typeof Home }[] = [
  { id: "dashboard", labelKey: "nav.dashboard", icon: Home },
  { id: "academy", labelKey: "nav.academy", icon: Compass },
  { id: "learn", labelKey: "nav.learn", icon: GraduationCap },
  { id: "practice", labelKey: "nav.practice", icon: Dumbbell },
  { id: "translator", labelKey: "nav.translator", icon: ArrowLeftRight },
  { id: "games", labelKey: "nav.games", icon: Gamepad2 },
  { id: "progress", labelKey: "nav.progress", icon: TrendingUp },
  { id: "encyclopedia", labelKey: "nav.encyclopedia", icon: BookOpen },
  { id: "settings", labelKey: "nav.settings", icon: Settings },
];

export function Shell({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const { activeTab, navigate } = useNavigation();
  const mobileTabRefs = useRef<Partial<Record<TabId, HTMLButtonElement | null>>>({});

  useEffect(() => {
    const activeBtn = mobileTabRefs.current[activeTab];
    if (activeBtn && typeof activeBtn.scrollIntoView === "function") {
      activeBtn.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
    }
  }, [activeTab]);

  return (
    <div className="min-h-screen bg-background text-on-background flex flex-col md:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:w-64 md:flex-col md:fixed md:inset-y-0 border-e border-outline-variant/50 bg-surface-container-low z-30">
        <div className="flex items-center px-5 py-5 border-b border-outline-variant/40">
          <button
            type="button"
            onClick={() => navigate("dashboard")}
            aria-label={t("nav.dashboard")}
            className="cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-lg"
          >
            <AppLogo variant="lockup" size={28} />
          </button>
        </div>

        <nav aria-label={t("common.mainNavigation")} className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigate(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  isActive
                    ? "bg-primary/15 text-primary font-semibold"
                    : "text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface"
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{t(item.labelKey)}</span>
              </button>
            );
          })}
        </nav>

        <div className="px-5 py-3.5 border-t border-outline-variant/40 text-xs text-on-surface-variant flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => navigate("settings")}
            className="hover:text-on-surface transition-colors truncate cursor-pointer"
          >
            {t("nav.freeForever")} · mh3n.com
          </button>
          <span className="font-mono text-primary shrink-0">••− •−•</span>
        </div>
      </aside>

      {/* Mobile Top Header */}
      <header className="md:hidden sticky top-0 z-30 flex items-center justify-between px-4 py-2 bg-surface-container-low/95 backdrop-blur border-b border-outline-variant/40">
        <button
          type="button"
          onClick={() => navigate("dashboard")}
          aria-label={t("nav.dashboard")}
          className="cursor-pointer py-1"
        >
          <AppLogo variant="lockup" size={22} />
        </button>
        <div className="flex items-center gap-2">
          <span className="text-xs text-on-surface-variant whitespace-nowrap shrink-0">
            {t("app.tagline")}
          </span>
          <button
            type="button"
            onClick={() => navigate("settings")}
            aria-label={t("nav.settings")}
            className={`w-9 h-9 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
              activeTab === "settings"
                ? "bg-primary/15 text-primary"
                : "text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high"
            }`}
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 md:ps-64 pb-20 md:pb-10 min-w-0">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6">{children}</div>
      </main>

      {/* Mobile Bottom Tab Bar */}
      <nav
        aria-label={t("common.primaryNavigation")}
        className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-surface-container/95 backdrop-blur border-t border-outline-variant/60 flex items-center overflow-x-auto px-2 py-1.5 gap-1 snap-x"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              ref={(el) => {
                mobileTabRefs.current[item.id] = el;
              }}
              type="button"
              onClick={() => navigate(item.id)}
              title={t(item.labelKey)}
              aria-label={t(item.labelKey)}
              className={`min-w-[68px] min-h-[44px] flex flex-col items-center justify-center gap-1 px-2 py-1 rounded-xl transition-colors shrink-0 snap-center cursor-pointer ${
                isActive ? "text-primary bg-primary/15 font-semibold" : "text-on-surface-variant"
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="text-[10px] font-medium leading-none whitespace-nowrap">
                {t(item.labelKey)}
              </span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
