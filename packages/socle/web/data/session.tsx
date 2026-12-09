import { createContext, useContext, useState, type ReactNode } from "react";
import { member, type TeamMember } from "../../domaine/data/team";

// Who is looking at Speedway. The recruiter by default; the demo can switch to the
// Business Manager to show the interviewer (09b) and validator (12) views with limited rights (Q11).

interface SessionValue {
  me: TeamMember;
  isRecruiter: boolean;
  viewAs: (id: string) => void;
}

const SessionContext = createContext<SessionValue | null>(null);
const KEY = "recrutauto-poc:session";

export function SessionProvider({ children }: { children: ReactNode }) {
  const [id, setId] = useState<string>(() => {
    try {
      return localStorage.getItem(KEY) ?? "pierre";
    } catch {
      return "pierre";
    }
  });
  const viewAs = (next: string) => {
    setId(next);
    try {
      localStorage.setItem(KEY, next);
    } catch {
      // In memory only.
    }
  };
  const me = member(id);
  return <SessionContext.Provider value={{ me, isRecruiter: me.role === "recruteur", viewAs }}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionValue {
  const value = useContext(SessionContext);
  if (!value) throw new Error("useSession must be used inside SessionProvider");
  return value;
}
