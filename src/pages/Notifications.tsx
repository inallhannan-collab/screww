import { useState } from "react";
import { useNavigate } from "react-router-dom";
import Layout from "@/components/Layout";
import { 
  Bell, 
  ThumbsUp, 
  Eye, 
  FileText, 
  Trash2, 
  X, 
  MessageSquare,
  XCircle,
  Star,
  Check
} from "lucide-react";
import ScrewwIcon from "@/components/ScrewwIcon";
import { useNotifications } from "@/hooks/useNotifications";
import { AppNotification, stripEmojisAndSymbols } from "@/services/notificationService";
import { RealtimeTimeAgo, formatRealtimeTimeAgo } from "@/lib/timeUtils";

function formatNotificationTime(dateStr?: string): string {
  return formatRealtimeTimeAgo(dateStr);
}

function formatShortNotification(notif: AppNotification): { title: string; message: string } {
  const rawTitle = stripEmojisAndSymbols(notif.title || "").trim();
  const rawMessage = stripEmojisAndSymbols(notif.message || "").trim();
  const lowerTitle = rawTitle.toLowerCase();

  if (notif.type === "like" || notif.type === "post_like" || lowerTitle.includes("liked")) {
    return {
      title: "Post Liked",
      message: "Someone liked your post."
    };
  }

  if (notif.type === "post_comment" || lowerTitle.includes("comment")) {
    const preview = rawMessage.replace(/^.*?commented:\s*/i, "").slice(0, 45);
    return {
      title: "New Comment",
      message: preview ? `"${preview}${preview.length >= 45 ? "..." : ""}"` : "Comment on your post."
    };
  }

  if (notif.type === "proposal_accepted" || lowerTitle.includes("accepted")) {
    return {
      title: "Proposal Accepted",
      message: "Your proposal was accepted."
    };
  }

  if (lowerTitle.includes("declined") || lowerTitle.includes("rejected") || notif.data?.status === "declined") {
    return {
      title: "Status Updated",
      message: "Project request was declined."
    };
  }

  if (notif.type === "job_interest" || lowerTitle.includes("interest")) {
    return {
      title: "Contractor Interest",
      message: "A contractor responded."
    };
  }

  if (notif.type === "profile_view" || lowerTitle.includes("viewed")) {
    return {
      title: "Profile Viewed",
      message: "Someone viewed your profile."
    };
  }

  if (notif.type === "new_inquiry" || notif.type === "new_request" || lowerTitle.includes("inquiry")) {
    return {
      title: "New Inquiry",
      message: "You have a new project lead."
    };
  }

  if (notif.type === "review" || notif.type === "review_updated" || lowerTitle.includes("review")) {
    return {
      title: "New Review",
      message: "A client posted a review."
    };
  }

  const shortTitle = rawTitle.length > 28 ? rawTitle.slice(0, 26) + "..." : rawTitle || "Notification";
  const shortMsg = rawMessage.length > 55 ? rawMessage.slice(0, 53) + "..." : rawMessage || "You have an update.";

  return { title: shortTitle, message: shortMsg };
}

const Notifications = () => {
  const { 
    notifications, 
    unreadCount, 
    loading,
    markRead, 
    markAllRead, 
    removeNotification, 
    clearAll 
  } = useNotifications();
  const [filter, setFilter] = useState<"all" | "unread">("all");
  const navigate = useNavigate();

  const filteredNotifications = filter === "unread"
    ? notifications.filter((n) => !n.is_read)
    : notifications;

  const handleNotificationClick = async (notif: AppNotification) => {
    if (!notif.is_read) {
      await markRead(notif.id);
    }
    if (notif.link) {
      let targetLink = notif.link;
      if (targetLink.includes("tab=messages") || targetLink.includes("tab=requests")) {
        targetLink = targetLink.replace(/tab=(messages|requests)/g, "tab=overview");
      }
      navigate(targetLink);
    }
  };

  const renderIcon = (type: AppNotification["type"], notif?: AppNotification) => {
    const isDecline =
      notif?.title?.includes("Declined") ||
      notif?.title?.includes("Rejected") ||
      notif?.data?.status === "rejected" ||
      notif?.data?.status === "declined";

    if (isDecline) {
      return (
        <div className="h-9 w-9 rounded-full bg-neutral-100 border border-neutral-200 text-neutral-800 flex items-center justify-center shrink-0">
          <XCircle className="h-4.5 w-4.5 stroke-[1.5] text-neutral-800" />
        </div>
      );
    }

    switch (type) {
      case "like":
      case "post_like":
        return (
          <div className="h-9 w-9 rounded-full bg-neutral-100 border border-neutral-200 text-neutral-800 flex items-center justify-center shrink-0">
            <ThumbsUp className="h-4.5 w-4.5 stroke-[1.5] fill-none text-neutral-800" />
          </div>
        );
      case "post_comment":
        return (
          <div className="h-9 w-9 rounded-full bg-neutral-100 border border-neutral-200 text-neutral-800 flex items-center justify-center shrink-0">
            <MessageSquare className="h-4.5 w-4.5 stroke-[1.5] fill-none text-neutral-800" />
          </div>
        );
      case "proposal_accepted":
      case "project_status_update":
        return (
          <div className="h-9 w-9 rounded-full bg-neutral-100 border border-neutral-200 text-neutral-800 flex items-center justify-center shrink-0">
            <FileText className="h-4.5 w-4.5 stroke-[1.5] fill-none text-neutral-800" />
          </div>
        );
      case "job_interest":
        return (
          <div className="h-9 w-9 rounded-full bg-neutral-100 border border-neutral-200 text-neutral-800 flex items-center justify-center shrink-0 p-2">
            <ScrewwIcon className="h-4.5 w-4.5 text-neutral-800" />
          </div>
        );
      case "profile_view":
        return (
          <div className="h-9 w-9 rounded-full bg-neutral-100 border border-neutral-200 text-neutral-800 flex items-center justify-center shrink-0">
            <Eye className="h-4.5 w-4.5 stroke-[1.5] text-neutral-800" />
          </div>
        );
      case "new_inquiry":
        return (
          <div className="h-9 w-9 rounded-full bg-neutral-100 border border-neutral-200 text-neutral-800 flex items-center justify-center shrink-0">
            <MessageSquare className="h-4.5 w-4.5 stroke-[1.5] fill-none text-neutral-800" />
          </div>
        );
      case "new_request":
      case "quote_update":
      case "post_created":
        return (
          <div className="h-9 w-9 rounded-full bg-neutral-100 border border-neutral-200 text-neutral-800 flex items-center justify-center shrink-0">
            <FileText className="h-4.5 w-4.5 stroke-[1.5] fill-none text-neutral-800" />
          </div>
        );
      case "review":
      case "review_updated":
        return (
          <div className="h-9 w-9 rounded-full bg-neutral-100 border border-neutral-200 text-neutral-800 flex items-center justify-center shrink-0">
            <Star className="h-4.5 w-4.5 stroke-[1.5] fill-none text-neutral-800" />
          </div>
        );
      default:
        return (
          <div className="h-9 w-9 rounded-full bg-neutral-100 border border-neutral-200 text-neutral-800 flex items-center justify-center shrink-0">
            <Bell className="h-4.5 w-4.5 stroke-[1.5] fill-none text-neutral-800" />
          </div>
        );
    }
  };

  return (
    <Layout hideFooter={true}>
      <div className="bg-gray-50 text-gray-900 selection:bg-gray-200 flex-1 flex flex-col pb-2">
        {/* Main Content Container */}
        <div className="max-w-2xl mx-auto px-4 py-3 sm:py-4 w-full flex-1 flex flex-col gap-3">
          {/* Header Card */}
          <div className="bg-white rounded-xl border border-gray-200 p-4 sm:p-5 shadow-xs flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="h-9 w-9 rounded-xl bg-neutral-900 text-white flex items-center justify-center shadow-2xs shrink-0">
                <Bell className="h-4.5 w-4.5 stroke-[1.5] text-white" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="text-lg sm:text-xl font-bold text-gray-900 tracking-tight">
                    Notifications
                  </h1>
                  {unreadCount > 0 && (
                    <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-neutral-800 text-neutral-100 border border-neutral-700">
                      {unreadCount} new
                    </span>
                  )}
                </div>
                <p className="text-xs text-gray-500 mt-0.5">
                  Latest activity, inquiries & updates
                </p>
              </div>
            </div>

            {/* Header Action Buttons */}
            <div className="flex items-center gap-1.5">
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={markAllRead}
                  className="text-xs font-semibold text-gray-700 hover:text-black bg-white hover:bg-gray-50 border border-gray-200 px-3 py-2 min-h-[40px] rounded-lg shadow-2xs transition-colors cursor-pointer flex items-center gap-1"
                >
                  <Check className="h-3.5 w-3.5 stroke-[1.5]" />
                  <span>Mark read</span>
                </button>
              )}
              {notifications.length > 0 && (
                <button
                  type="button"
                  onClick={clearAll}
                  title="Clear all notifications"
                  aria-label="Clear all notifications"
                  className="text-xs font-semibold text-gray-500 hover:text-black p-2.5 rounded-lg hover:bg-gray-100 transition-colors cursor-pointer"
                >
                  <Trash2 className="h-4 w-4 stroke-[1.5]" />
                </button>
              )}
            </div>
          </div>

          {/* Filter Pills */}
          <div className="flex items-center justify-between px-1">
            <div className="flex items-center gap-1.5 bg-gray-200/70 p-1 rounded-xl text-xs font-semibold">
              <button
                type="button"
                onClick={() => setFilter("all")}
                className={`px-3 py-2 min-h-[36px] rounded-lg transition-all cursor-pointer ${
                  filter === "all"
                    ? "bg-white text-gray-900 shadow-2xs font-bold"
                    : "text-gray-600 hover:text-gray-900"
                }`}
              >
                All ({notifications.length})
              </button>
              <button
                type="button"
                onClick={() => setFilter("unread")}
                className={`px-3 py-2 min-h-[36px] rounded-lg transition-all cursor-pointer ${
                  filter === "unread"
                    ? "bg-white text-gray-900 shadow-2xs font-bold"
                    : "text-gray-600 hover:text-gray-900"
                }`}
              >
                Unread ({unreadCount})
              </button>
            </div>
            <span className="text-xs text-gray-500 font-semibold uppercase tracking-wider">
              Live Feed
            </span>
          </div>

          {/* Notifications List Container */}
          <div className="bg-white rounded-xl border border-gray-200 shadow-xs divide-y divide-gray-100 overflow-hidden flex-1 flex flex-col">
            {loading && notifications.length === 0 ? (
              <div className="divide-y divide-gray-100">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="p-4 flex items-start gap-3.5 animate-pulse">
                    <div className="h-9 w-9 rounded-full bg-gray-200 shrink-0" />
                    <div className="flex-1 space-y-2 py-1">
                      <div className="flex items-center justify-between">
                        <div className="h-3.5 bg-gray-200 rounded w-1/3" />
                        <div className="h-3 bg-gray-100 rounded w-10" />
                      </div>
                      <div className="h-3 bg-gray-100 rounded w-2/3" />
                    </div>
                  </div>
                ))}
              </div>
            ) : filteredNotifications.length === 0 ? (
              <div className="p-8 text-center flex-1 flex flex-col items-center justify-center">
                <div className="h-12 w-12 rounded-full bg-gray-100 border border-gray-200 flex items-center justify-center text-gray-500 mb-2.5">
                  <Bell className="h-5 w-5 stroke-[1.5]" />
                </div>
                <p className="text-sm font-bold text-gray-900">
                  {filter === "unread" ? "All caught up" : "No notifications yet"}
                </p>
                <p className="text-xs text-gray-500 mt-1">
                  Updates will appear here.
                </p>
              </div>
            ) : (
              filteredNotifications.map((notif) => {
                const { title, message } = formatShortNotification(notif);
                return (
                  <div
                    key={notif.id}
                    onClick={() => handleNotificationClick(notif)}
                    className={`p-4 flex items-start gap-3.5 transition-colors cursor-pointer group hover:bg-gray-50/80 relative ${
                      !notif.is_read ? "bg-gray-100/50" : "bg-white"
                    }`}
                  >
                    {renderIcon(notif.type, notif)}

                    <div className="flex-1 min-w-0 pr-6">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className={`text-sm truncate ${!notif.is_read ? "font-bold text-black" : "font-medium text-gray-900"}`}>
                          {title}
                        </h3>
                        <RealtimeTimeAgo date={notif.created_at} className="text-xs text-gray-400 shrink-0 font-medium" />
                      </div>
                      <p className="text-xs text-gray-600 truncate mt-1">
                        {message}
                      </p>
                    </div>

                    {/* Unread dot and Dismiss button */}
                    <div className="absolute top-4 right-3 flex items-center gap-1.5">
                      {!notif.is_read && (
                        <span className="h-2 w-2 rounded-full bg-black shrink-0" title="Unread" />
                      )}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          removeNotification(notif.id);
                        }}
                        title="Dismiss"
                        aria-label="Dismiss notification"
                        className="opacity-100 sm:opacity-0 sm:group-hover:opacity-100 focus-visible:opacity-100 text-gray-400 hover:text-black p-2 -m-1 rounded-md transition-opacity cursor-pointer"
                      >
                        <X className="h-3.5 w-3.5 stroke-[1.5]" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </Layout>
  );
};

export default Notifications;
