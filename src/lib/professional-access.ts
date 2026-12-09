import { createContext, useContext } from "react";
export type ProfessionalAccess = {
  full_name: string;
  status: string;
  is_superadmin: boolean;
  expires_at: string | null;
};
export const ProfessionalContext = createContext<ProfessionalAccess | null>(null);
export const useProfessional = () => useContext(ProfessionalContext);
