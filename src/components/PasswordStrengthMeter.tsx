import { useMemo } from "react";
import { AlertTriangle } from "lucide-react";

interface PasswordStrengthMeterProps {
  password: string;
}

type StrengthLevel = "empty" | "weak" | "fair" | "strong" | "very_strong";

function getStrength(pwd: string): { level: StrengthLevel; score: number; label: string; color: string; bg: string } {
  if (!pwd) return { level: "empty", score: 0, label: "", color: "", bg: "" };

  let score = 0;
  if (pwd.length >= 8) score++;
  if (pwd.length >= 12) score++;
  if (/[A-Z]/.test(pwd)) score++;
  if (/[a-z]/.test(pwd)) score++;
  if (/[0-9]/.test(pwd)) score++;
  if (/[!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]/.test(pwd)) score++;

  if (score <= 2) return { level: "weak", score: 1, label: "Weak", color: "text-red-500", bg: "bg-red-500" };
  if (score === 3) return { level: "fair", score: 2, label: "Fair", color: "text-amber-500", bg: "bg-amber-500" };
  if (score === 4 || score === 5) return { level: "strong", score: 3, label: "Strong", color: "text-emerald-500", bg: "bg-emerald-500" };
  return { level: "very_strong", score: 4, label: "Very Strong", color: "text-emerald-600", bg: "bg-emerald-600" };
}

const checks = [
  { label: "At least 8 characters", test: (p: string) => p.length >= 8 },
  { label: "Uppercase letter (A-Z)", test: (p: string) => /[A-Z]/.test(p) },
  { label: "Lowercase letter (a-z)", test: (p: string) => /[a-z]/.test(p) },
  { label: "Number or special character", test: (p: string) => /[0-9!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]/.test(p) },
];

const PasswordStrengthMeter = ({ password }: PasswordStrengthMeterProps) => {
  const strength = useMemo(() => getStrength(password), [password]);
  const allPassed = useMemo(() => checks.every((c) => c.test(password)), [password]);

  if (!password) return null;

  return (
    <div className="mt-2 space-y-2">
      {/* Bar */}
      <div className="flex items-center gap-1.5">
        {[1, 2, 3, 4].map((seg) => (
          <div
            key={seg}
            className={`h-1.5 flex-1 rounded-full transition-all duration-300 ${
              seg <= strength.score ? strength.bg : "bg-muted"
            }`}
          />
        ))}
        <span className={`text-xs font-bold ml-1 min-w-[72px] ${strength.color}`}>
          {strength.label}
        </span>
      </div>

      {/* Checklist */}
      <ul className="space-y-1">
        {checks.map((c) => {
          const passed = c.test(password);
          return (
            <li key={c.label} className={`flex items-center gap-1.5 text-xs transition-colors ${passed ? "text-emerald-600" : "text-muted-foreground"}`}>
              <span className={`w-3.5 h-3.5 rounded-full flex items-center justify-center shrink-0 text-[9px] font-black ${passed ? "bg-emerald-500 text-white" : "bg-muted"}`}>
                {passed ? "✓" : "·"}
              </span>
              {c.label}
            </li>
          );
        })}
      </ul>

      {/* Warning banner when password is not yet strong */}
      {!allPassed && (
        <div className="flex items-center gap-2 p-2 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-400 text-xs font-semibold mt-2">
          <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-500" />
          <span>Warning: Password is weak. Please fulfill all criteria above to continue safely.</span>
        </div>
      )}
    </div>
  );
};

export default PasswordStrengthMeter;
