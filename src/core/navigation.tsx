import { createContext, useCallback, useContext, useState, type ReactNode } from "react";

export type TabId =
  | "dashboard"
  | "academy"
  | "learn"
  | "practice"
  | "translator"
  | "games"
  | "progress"
  | "encyclopedia"
  | "coach"
  | "settings";

interface NavigationContextValue {
  activeTab: TabId;
  practiceFocusChars: string[] | null;
  practiceInitialMode: string | null;
  navigate: (tab: TabId, options?: { focusChars?: string[] | null; practiceMode?: string | null }) => void;
  clearPracticeFocus: () => void;
}

const NavigationContext = createContext<NavigationContextValue | null>(null);

export function NavigationProvider({ children }: { children: ReactNode }) {
  const [activeTab, setActiveTab] = useState<TabId>("dashboard");
  const [practiceFocusChars, setPracticeFocusChars] = useState<string[] | null>(null);
  const [practiceInitialMode, setPracticeInitialMode] = useState<string | null>(null);

  const navigate = useCallback(
    (tab: TabId, options?: { focusChars?: string[] | null; practiceMode?: string | null }) => {
      if (options?.focusChars !== undefined) {
        setPracticeFocusChars(options.focusChars);
      } else if (tab !== "practice") {
        // leave focus intact unless explicitly cleared
      }
      if (options?.practiceMode !== undefined) {
        setPracticeInitialMode(options.practiceMode);
      }
      setActiveTab(tab);
      window.scrollTo({ top: 0, behavior: "smooth" });
    },
    []
  );

  const clearPracticeFocus = useCallback(() => {
    setPracticeFocusChars(null);
  }, []);

  return (
    <NavigationContext.Provider
      value={{ activeTab, practiceFocusChars, practiceInitialMode, navigate, clearPracticeFocus }}
    >
      {children}
    </NavigationContext.Provider>
  );
}

export function useNavigation() {
  const ctx = useContext(NavigationContext);
  if (!ctx) throw new Error("useNavigation must be used within NavigationProvider");
  return ctx;
}
