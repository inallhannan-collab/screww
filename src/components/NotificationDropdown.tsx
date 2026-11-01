import { Bell } from "lucide-react";
import { useNotifications } from "@/hooks/useNotifications";
import { useNavigate } from "react-router-dom";

export default function NotificationDropdown() {
  const { unreadCount } = useNotifications();
  const navigate = useNavigate();

  return (
    <button
      type="button"
      onClick={() => navigate("/notifications")}
      className="relative flex items-center justify-center h-9 w-9 rounded-full border border-gray-200 bg-white hover:bg-gray-50 text-neutral-800 hover:text-black transition-all outline-none focus:ring-2 focus:ring-black/20 shadow-2xs cursor-pointer group"
      title="Notifications"
      aria-label={`Notifications (${unreadCount} unread)`}
    >
      <Bell className="h-4 w-4 stroke-[1.5] transition-transform group-hover:scale-110" />
      {unreadCount > 0 && (
        <span className="absolute -top-1 -right-1 flex items-center justify-center min-w-[17px] h-[17px] px-1 rounded-full bg-black text-white font-bold text-[10px] leading-none border-2 border-white shadow-xs animate-in zoom-in">
          {unreadCount > 9 ? "9+" : unreadCount}
        </span>
      )}
    </button>
  );
}
