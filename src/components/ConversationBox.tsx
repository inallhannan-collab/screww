import { useState, useEffect, useRef, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import {
  Send,
  Eye,
  EyeOff,
  User,
  Lock,
  ShieldCheck,
  CheckCircle2,
  Clock,
  Sparkles,
  Phone,
  MessageCircle,
  ExternalLink,
  ChevronDown,
  X,
} from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { createNotification } from "@/services/notificationService";
import { openWhatsAppChat } from "@/lib/whatsappUtils";

export interface ChatMessage {
  id: string;
  sender: "homeowner" | "contractor";
  senderName: string;
  text: string;
  timestamp: string;
  isAnonymous?: boolean;
}

export interface ConversationBoxProps {
  projectId: string;
  projectTitle: string;
  projectCity?: string;
  tradeNeeded?: string;
  contractorId: string;
  contractorName: string;
  contractorAvatar?: string;
  contractorPhone?: string;
  contractorVerified?: boolean;
  homeownerId?: string | null;
  homeownerName?: string;
  isViewerContractor: boolean;
  initialIsAnonymous?: boolean;
  isAccepted?: boolean;
  onAccept?: () => Promise<void> | void;
  className?: string;
  height?: string;
  onClose?: () => void;
  keepOpenNotice?: boolean;
  onViewLead?: () => void;
}

export function formatChatTime(dateStr?: string): string {
  if (!dateStr) return "";
  try {
    const d = new Date(dateStr);
    return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  } catch {
    return "";
  }
}

export default function ConversationBox({
  projectId,
  projectTitle,
  projectCity,
  tradeNeeded,
  contractorId,
  contractorName,
  contractorAvatar,
  contractorPhone,
  contractorVerified,
  homeownerId,
  homeownerName = "Homeowner",
  isViewerContractor,
  initialIsAnonymous = true,
  isAccepted = false,
  onAccept,
  className = "",
  height = "560px",
  onClose,
  keepOpenNotice = true,
  onViewLead,
}: ConversationBoxProps) {
  const { user } = useAuth();
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const cleanHomeownerName =
    homeownerName ||
    user?.user_metadata?.full_name ||
    user?.email?.split("@")[0] ||
    "Homeowner";

  const cleanContractorName =
    contractorName ||
    user?.user_metadata?.business_name ||
    user?.user_metadata?.full_name ||
    "Contractor";

  // Homeowner anonymity preference
  const anonKey = projectId ? `screww_chat_anon_${projectId}` : null;
  const [isAnonymous, setIsAnonymous] = useState<boolean>(() => {
    if (anonKey) {
      const saved = localStorage.getItem(anonKey);
      if (saved !== null) return saved === "true";
    }
    return initialIsAnonymous;
  });

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputText, setInputText] = useState("");
  const [isAccepting, setIsAccepting] = useState(false);

  // Storage keys to sync messages
  const primaryStorageKey =
    projectId && contractorId
      ? `screww_chat_${projectId}_${contractorId}`
      : null;

  const altStorageKey =
    projectId && user?.id ? `screww_chat_${projectId}_${user.id}` : null;

  // Load messages from storage
  const loadMessages = useCallback(() => {
    if (!projectId) return;

    const keys = [primaryStorageKey, altStorageKey].filter(Boolean) as string[];
    for (const key of keys) {
      try {
        const raw = localStorage.getItem(key);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed) && parsed.length > 0) {
            setMessages(parsed);
            return;
          }
        }
      } catch (e) { /* ignore */ }
    }

    // Also scan all localStorage keys matching screww_chat_${projectId} to catch any contractor or homeowner ID variant
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.startsWith(`screww_chat_${projectId}`)) {
          const raw = localStorage.getItem(k);
          if (raw) {
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed) && parsed.length > 0) {
              setMessages(parsed);
              return;
            }
          }
        }
      }
    } catch (e) { /* ignore */ }

    // Default starter message if empty
    if (isViewerContractor) {
      setMessages([
        {
          id: `init_intro_${projectId}`,
          sender: "homeowner",
          senderName: isAnonymous ? "Anonymous Homeowner" : cleanHomeownerName,
          text: `Hi ${cleanContractorName}! I am interested in discussing my project "${projectTitle}".`,
          timestamp: new Date().toISOString(),
          isAnonymous,
        },
      ]);
    } else {
      setMessages([
        {
          id: `init_intro_${projectId}`,
          sender: "contractor",
          senderName: cleanContractorName,
          text: `Hi there! Thank you for considering my services for "${projectTitle}". Feel free to share your requirements, site photos, or ask for a rough estimate here.`,
          timestamp: new Date().toISOString(),
        },
      ]);
    }
  }, [
    projectId,
    primaryStorageKey,
    altStorageKey,
    isViewerContractor,
    isAnonymous,
    cleanHomeownerName,
    cleanContractorName,
    projectTitle,
  ]);

  useEffect(() => {
    loadMessages();
  }, [loadMessages]);

  // Keep synced across tabs/events
  useEffect(() => {
    const handleCustomChat = (e: any) => {
      if (e.detail?.jobId === projectId) {
        loadMessages();
      }
    };
    const handleStorageChange = (e: StorageEvent) => {
      if (
        e.key &&
        (e.key === primaryStorageKey ||
          e.key === altStorageKey ||
          e.key.includes(projectId))
      ) {
        loadMessages();
      }
    };

    window.addEventListener("screww:new_chat_message", handleCustomChat);
    window.addEventListener("storage", handleStorageChange);
    return () => {
      window.removeEventListener("screww:new_chat_message", handleCustomChat);
      window.removeEventListener("storage", handleStorageChange);
    };
  }, [projectId, primaryStorageKey, altStorageKey, loadMessages]);

  // Auto scroll to bottom
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const handleToggleAnonymity = (checked: boolean) => {
    setIsAnonymous(checked);
    if (anonKey) {
      localStorage.setItem(anonKey, String(checked));
    }
  };

  const handleSendMessage = (textToSend?: string) => {
    const text = (textToSend || inputText).trim();
    if (!text || !projectId) return;

    const senderRole: "homeowner" | "contractor" = isViewerContractor
      ? "contractor"
      : "homeowner";

    const senderDisplayName = isViewerContractor
      ? cleanContractorName
      : isAnonymous
      ? "Anonymous Homeowner"
      : cleanHomeownerName;

    const newMsg: ChatMessage = {
      id: `msg_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      sender: senderRole,
      senderName: senderDisplayName,
      text,
      timestamp: new Date().toISOString(),
      isAnonymous: !isViewerContractor ? isAnonymous : undefined,
    };

    const updated = [...messages, newMsg];
    setMessages(updated);
    setInputText("");

    // Save to all relevant storage keys
    const keysToSave = [
      primaryStorageKey,
      altStorageKey,
      `screww_chat_${projectId}_${contractorId}`,
      user?.id ? `screww_chat_${projectId}_${user.id}` : null,
    ].filter(Boolean) as string[];

    keysToSave.forEach((k) => {
      try {
        localStorage.setItem(k, JSON.stringify(updated));
      } catch (e) { /* ignore */ }
    });

    // Update contractor inquiries index
    try {
      const inquiryEntry = {
        jobId: projectId,
        projectTitle,
        projectCity: projectCity || "",
        tradeNeeded: tradeNeeded || "",
        lastMessage: text,
        lastMessageAt: new Date().toISOString(),
        senderName: !isViewerContractor
          ? isAnonymous
            ? "Anonymous Homeowner"
            : cleanHomeownerName
          : cleanContractorName,
        isAnonymous: !isViewerContractor ? isAnonymous : false,
        contractorId,
        homeownerId: homeownerId || user?.id || null,
      };

      const inqKeys = [
        `screww_contractor_inquiries_${contractorId}`,
        user?.id ? `screww_contractor_inquiries_${user.id}` : null,
      ].filter(Boolean) as string[];

      inqKeys.forEach((key) => {
        try {
          const raw = localStorage.getItem(key);
          const list = raw ? JSON.parse(raw) : [];
          const idx = list.findIndex((item: any) => item.jobId === projectId);
          if (idx >= 0) {
            list[idx] = { ...list[idx], ...inquiryEntry };
          } else {
            list.unshift(inquiryEntry);
          }
          localStorage.setItem(key, JSON.stringify(list));
        } catch (e) { /* ignore */ }
      });
    } catch (e) { /* ignore */ }

    // Dispatch in-app notification to the counterpart
    try {
      const recipientId = isViewerContractor
        ? homeownerId || "homeowner"
        : contractorId;

      if (recipientId) {
        createNotification({
          userId: recipientId,
          type: "new_inquiry",
          title: isViewerContractor
            ? `Reply from ${cleanContractorName} on "${projectTitle}"`
            : isAnonymous
            ? `New Message on "${projectTitle}" (Anonymous Client)`
            : `New Message on "${projectTitle}" from ${cleanHomeownerName}`,
          message: text.length > 120 ? `${text.slice(0, 120)}...` : text,
          link: isViewerContractor
            ? `/homeowner-dashboard`
            : `/contractor-dashboard?tab=messages&jobId=${projectId}`,
          data: {
            jobId: projectId,
            projectTitle,
            contractorId,
            homeownerId: homeownerId || user?.id,
            isAnonymous,
            messageText: text,
            senderName: senderDisplayName,
          },
        }).catch(console.warn);
      }

      // Notify window for instant reflection
      window.dispatchEvent(
        new CustomEvent("screww:new_chat_message", {
          detail: {
            jobId: projectId,
            projectTitle,
            text,
            isAnonymous,
            senderName: senderDisplayName,
          },
        })
      );
    } catch (e) { /* ignore */ }
  };

  const handleQuickPrompt = (prompt: string) => {
    handleSendMessage(prompt);
  };

  const handleAcceptClick = async () => {
    if (!onAccept) return;
    setIsAccepting(true);
    try {
      await onAccept();
    } finally {
      setIsAccepting(false);
    }
  };

  const cleanPhone = contractorPhone
    ? contractorPhone.replace(/\D/g, "").slice(-10)
    : "";

  return (
    <div
      style={{ height }}
      className={`flex flex-col bg-white border border-gray-200 rounded-2xl shadow-sm overflow-hidden text-gray-900 ${className}`}
    >
      {/* ── Top Bar / Header ── */}
      <div className="p-3 sm:p-4 px-4 sm:px-5 border-b border-gray-100 bg-neutral-50/95 shrink-0 flex flex-col gap-2">
        <div className="flex items-center justify-between gap-3">
          {/* Left: Avatar & Identity */}
          <div className="flex items-center gap-3 min-w-0">
            {isViewerContractor ? (
              <div className="h-10 w-10 rounded-full bg-neutral-100 text-neutral-800 border border-neutral-300 flex items-center justify-center font-bold text-sm shrink-0">
                {isAnonymous ? (
                  <EyeOff className="h-5 w-5 text-neutral-700" />
                ) : (
                  <User className="h-5 w-5 text-neutral-700" />
                )}
              </div>
            ) : contractorAvatar ? (
              <img
                src={contractorAvatar}
                alt={cleanContractorName}
                className="h-10 w-10 rounded-full object-cover border border-gray-200 shrink-0"
              />
            ) : (
              <div className="h-10 w-10 rounded-full bg-neutral-900 text-white flex items-center justify-center font-bold text-sm shrink-0">
                {cleanContractorName.charAt(0).toUpperCase()}
              </div>
            )}

            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <h4 className="font-bold text-sm sm:text-base text-gray-900 truncate">
                  {isViewerContractor
                    ? isAnonymous
                    : cleanContractorName}
                </h4>
                {!isViewerContractor && contractorVerified && (
                  <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-neutral-900 bg-neutral-100 border border-neutral-300 px-1.5 py-0.2 rounded-full">
                    <ShieldCheck className="h-3 w-3 text-neutral-900" />
                    Verified Pro
                  </span>
                )}
                {isViewerContractor && (
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-full flex items-center gap-1 ${
                      isAnonymous
                        ? "bg-neutral-100 text-neutral-800 border border-neutral-300"
                        : "bg-neutral-100 text-neutral-900 border border-neutral-300"
                    }`}
                  >
                    {isAnonymous ? (
                      <>
                        <EyeOff className="h-2.5 w-2.5" /> Anonymous Client
                      </>
                    ) : (
                      <>
                        <Eye className="h-2.5 w-2.5" /> Verified Name
                      </>
                    )}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2 text-xs text-gray-500 truncate">
                {tradeNeeded && <span>{tradeNeeded}</span>}
                {projectCity && <span>• {projectCity}</span>}
                <span className="text-neutral-700 font-medium hidden sm:inline">
                  • Conversation Box Active
                </span>
              </div>
            </div>
          </div>

          {/* Right: Actions (Accept button, View Lead, Call/WhatsApp, Close) */}
          <div className="flex items-center gap-2 shrink-0">
            {/* Direct Phone / WhatsApp if available */}
            {!isViewerContractor && cleanPhone && (
              <div className="hidden sm:flex items-center gap-1">
                <a
                  href={`tel:${cleanPhone}`}
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-gray-700 hover:text-black bg-white hover:bg-gray-50 border border-gray-200 px-2 py-1 rounded-md transition-colors"
                  title="Call contractor"
                >
                  <Phone className="h-3 w-3 text-neutral-800" />
                  Call
                </a>
                <button
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    openWhatsAppChat(
                      cleanPhone,
                      `Hi ${cleanContractorName}, discussing project "${projectTitle}" on Screww.`
                    );
                  }}
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-neutral-900 hover:text-black bg-neutral-100 hover:bg-neutral-200 border border-neutral-300 px-2 py-1 rounded-md transition-colors cursor-pointer"
                  title="WhatsApp"
                >
                  <MessageCircle className="h-3 w-3 text-neutral-800" />
                  WhatsApp
                </button>
              </div>
            )}

            {/* Accept Contractor Button (Homeowner side) */}
            {!isViewerContractor && onAccept && (
              <>
                {isAccepted ? (
                  <span className="text-[11px] font-bold text-neutral-900 bg-neutral-100 border border-neutral-300 px-2.5 py-1 rounded-full flex items-center gap-1">
                    <CheckCircle2 className="h-3.5 w-3.5 text-neutral-900" />
                    Accepted
                  </span>
                ) : (
                  <Button
                    size="sm"
                    onClick={handleAcceptClick}
                    disabled={isAccepting}
                    className="bg-black hover:bg-neutral-800 text-white font-bold text-xs h-8 px-3 rounded-xl gap-1 shadow-xs"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5 text-white" />
                    Accept
                  </Button>
                )}
              </>
            )}

            {/* Contractor-side View Lead shortcut */}
            {isViewerContractor && onViewLead && (
              <Button
                variant="outline"
                size="sm"
                onClick={onViewLead}
                className="text-xs font-bold h-8 px-2.5 gap-1 border-gray-300"
              >
                <ExternalLink className="h-3 w-3" />
                View Lead
              </Button>
            )}

            {/* Optional Close button */}
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                className="p-1 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition-colors"
                title="Collapse Conversation Box"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>

        {/* Subheader: Project Context Pill & Anonymity Controls */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-gray-200/70 text-xs text-gray-600">
          <div className="flex items-center gap-2 truncate">
            <span className="font-bold text-gray-900">Project:</span>
            <span className="truncate font-semibold text-gray-800">
              {projectTitle}
            </span>
            {projectCity && (
              <span className="text-gray-500 text-[11px]">{projectCity}</span>
            )}
          </div>

          {/* Anonymity Toggle (for Homeowner) */}
          {!isViewerContractor ? (
            <div className="flex items-center gap-2 text-[11px] bg-white border border-gray-200 px-2.5 py-1 rounded-full">
              <span className="font-semibold text-gray-700">
                {isAnonymous ? "Anonymous Mode" : "Real Name"}
              </span>
              <Switch
                checked={isAnonymous}
                onCheckedChange={handleToggleAnonymity}
                className="scale-75"
              />
            </div>
          ) : (
            <span className="text-[11px] text-gray-500 font-medium">
              Direct live updates & replies
            </span>
          )}
        </div>
      </div>

      {/* ── Message Stream (Scrollable) ── */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-neutral-50/50">
        <div className="text-center my-1">
          <span className="inline-flex items-center gap-1 text-[11px] text-gray-400 bg-white/90 border border-gray-200 px-3 py-1 rounded-full font-medium shadow-2xs">
            <Lock className="h-3 w-3 text-gray-400" />
            Direct Discussion • Conversation box stays active
          </span>
        </div>

        {messages.map((msg) => {
          const isMe = isViewerContractor
            ? msg.sender === "contractor"
            : msg.sender === "homeowner";

          return (
            <div
              key={msg.id}
              className={`flex flex-col ${isMe ? "items-end" : "items-start"}`}
            >
              <div className="flex items-center gap-1.5 mb-1 px-1">
                <span className="text-[11px] font-bold text-gray-500">
                  {isMe
                    ? isViewerContractor
                      ? `You (${cleanContractorName})`
                      : msg.isAnonymous
                      ? "You (Anonymous)"
                      : `You (${cleanHomeownerName})`
                    : isViewerContractor
                    ? msg.isAnonymous
                      ? "Anonymous Homeowner"
                      : msg.senderName || "Homeowner"
                    : cleanContractorName}
                </span>
                <span className="text-[10px] text-gray-400">
                  {formatChatTime(msg.timestamp)}
                </span>
              </div>

              <div
                className={`max-w-[85%] sm:max-w-[75%] rounded-2xl px-4 py-2.5 text-xs leading-relaxed shadow-2xs ${
                  isMe
                    ? "bg-black text-white rounded-br-xs"
                    : "bg-white text-gray-800 border border-gray-200 rounded-bl-xs"
                }`}
              >
                <p className="whitespace-pre-wrap">{msg.text}</p>
              </div>
            </div>
          );
        })}
        <div ref={messagesEndRef} />
      </div>

      {/* ── Quick Suggestions ── */}
      <div className="px-3 sm:px-4 py-2 bg-white border-t border-gray-100 flex items-center gap-2 overflow-x-auto no-scrollbar shrink-0">
        <span className="text-[11px] font-bold text-gray-400 shrink-0">
          Quick Suggestions:
        </span>
        {isViewerContractor ? (
          <>
            <button
              type="button"
              onClick={() =>
                handleQuickPrompt(
                  "Yes, I am available to take this project and can start right away."
                )
              }
              className="text-[11px] font-medium text-gray-700 bg-gray-100 hover:bg-gray-200 px-2.5 py-1 rounded-full shrink-0 transition-colors"
            >
              🚀 Ready to start
            </button>
            <button
              type="button"
              onClick={() =>
                handleQuickPrompt(
                  "When would be a good time this week for a quick site inspection?"
                )
              }
              className="text-[11px] font-medium text-gray-700 bg-gray-100 hover:bg-gray-200 px-2.5 py-1 rounded-full shrink-0 transition-colors"
            >
              📍 Site visit timing
            </button>
            <button
              type="button"
              onClick={() =>
                handleQuickPrompt(
                  "Could you share architectural drawings or specific dimensions?"
                )
              }
              className="text-[11px] font-medium text-gray-700 bg-gray-100 hover:bg-gray-200 px-2.5 py-1 rounded-full shrink-0 transition-colors"
            >
              📐 Need drawings/specs
            </button>
            <button
              type="button"
              onClick={() =>
                handleQuickPrompt(
                  "Based on typical requirements, my estimate starts from ₹25,000 including labour."
                )
              }
              className="text-[11px] font-medium text-gray-700 bg-gray-100 hover:bg-gray-200 px-2.5 py-1 rounded-full shrink-0 transition-colors"
            >
              💰 Send rough estimate
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={() =>
                handleQuickPrompt(
                  "What would be your rough estimate for this project?"
                )
              }
              className="text-[11px] font-medium text-gray-700 bg-gray-100 hover:bg-gray-200 px-2.5 py-1 rounded-full shrink-0 transition-colors"
            >
              💰 Rough estimate?
            </button>
            <button
              type="button"
              onClick={() =>
                handleQuickPrompt(
                  "When would you be available for a site inspection?"
                )
              }
              className="text-[11px] font-medium text-gray-700 bg-gray-100 hover:bg-gray-200 px-2.5 py-1 rounded-full shrink-0 transition-colors"
            >
              📍 Site visit timing?
            </button>
            <button
              type="button"
              onClick={() =>
                handleQuickPrompt(
                  "Does your quote include materials or only labour?"
                )
              }
              className="text-[11px] font-medium text-gray-700 bg-gray-100 hover:bg-gray-200 px-2.5 py-1 rounded-full shrink-0 transition-colors"
            >
              🧱 Materials included?
            </button>
            <button
              type="button"
              onClick={() =>
                handleQuickPrompt(
                  "Can you share photos or references of recent similar projects?"
                )
              }
              className="text-[11px] font-medium text-gray-700 bg-gray-100 hover:bg-gray-200 px-2.5 py-1 rounded-full shrink-0 transition-colors"
            >
              📸 Past work photos?
            </button>
          </>
        )}
      </div>

      {/* ── Persistent Input Bar ── */}
      <div className="p-3 bg-white border-t border-gray-200 shrink-0 space-y-2">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSendMessage();
          }}
          className="flex items-center gap-2"
        >
          <Input
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            placeholder={
              isViewerContractor
                ? "Type your response to the client (press Enter to send)..."
                : isAnonymous
                ? "Type message (sending as Anonymous Homeowner)..."
                : `Type message (sending as ${cleanHomeownerName})...`
            }
            className="text-xs h-10 rounded-xl bg-gray-50 focus:bg-white border-gray-200"
          />
          <Button
            type="submit"
            disabled={!inputText.trim()}
            className="h-10 px-4 rounded-xl bg-black hover:bg-neutral-800 text-white shrink-0 font-bold gap-1.5"
          >
            <Send className="h-3.5 w-3.5" />
            Send
          </Button>
        </form>

        {keepOpenNotice && (
          <div className="flex items-center justify-between text-[11px] text-gray-500 pt-0.5 px-1">
            <span className="flex items-center gap-1 text-gray-500">
              <span className="h-2 w-2 rounded-full bg-neutral-900" />
              Conversation box is kept open & active.
            </span>
            <span className="text-[10px] text-gray-400">
              Press Enter to send
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
