import React from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { type UserRole } from "@/hooks/useAuth";
import { AuthFlow } from "@/features/auth/AuthFlow";
import { resolvePostLoginPath } from "@/features/auth/postLogin";

export interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: () => void;
  title?: string;
  description?: string;
  initialMode?: "login" | "signup";
  roleHint?: UserRole;
}

/**
 * Sign-in / sign-up dialog opened from anywhere via useAuth().openAuthModal(). The flow itself lives
 * in src/features/auth/AuthFlow.tsx (shared with the /auth page).
 */
export const AuthModal: React.FC<AuthModalProps> = ({ isOpen, onClose, onSuccess, title, description, initialMode = "signup", roleHint }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const role = roleHint === "contractor" ? "contractor" : roleHint === "homeowner" ? "homeowner" : undefined;

  const handleAuthenticated = async () => {
    onClose();
    // Professionals who have not finished onboarding go there; everyone else stays on this page.
    const path = await resolvePostLoginPath(location.pathname + location.search);
    if (path === "/onboarding" || path === "/admin") {
      navigate(path);
      return;
    }
    onSuccess?.();
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[92vh] max-w-md overflow-y-auto rounded-2xl p-6">
        <DialogTitle className={title ? "text-center text-base font-bold" : "sr-only"}>{title || "Sign in to Screww"}</DialogTitle>
        <DialogDescription className={description ? "text-center text-xs" : "sr-only"}>
          {description || "Sign in or create a free account."}
        </DialogDescription>
        {isOpen && (
          <AuthFlow
            key={`${initialMode}-${role ?? ""}`}
            compact
            initialView={initialMode === "login" ? "signin" : "signup"}
            roleHint={role}
            redirect={location.pathname + location.search}
            onAuthenticated={() => void handleAuthenticated()}
          />
        )}
      </DialogContent>
    </Dialog>
  );
};

export default AuthModal;
