import { Capacitor } from "@capacitor/core";

/**
 * Safely opens a WhatsApp conversation with a given phone number and prefilled text.
 * On native Android / iOS (Capacitor), uses direct native intent URL (whatsapp://send)
 * to open the native WhatsApp app without blank WebView tabs, with system browser fallback.
 * On desktop browsers, opens WhatsApp Web in a new tab.
 */
export function openWhatsAppChat(phone: string, text = ""): void {
  const clean = phone.replace(/\D/g, "").slice(-10);
  if (!clean) return;

  const fullPhone = `91${clean}`;
  const encodedText = encodeURIComponent(text);
  const webUrl = `https://wa.me/${fullPhone}?text=${encodedText}`;
  const nativeUrl = `whatsapp://send?phone=${fullPhone}&text=${encodedText}`;

  if (typeof window !== "undefined") {
    if (Capacitor.isNativePlatform()) {
      try {
        window.location.href = nativeUrl;
      } catch {
        window.open(webUrl, "_system");
      }
    } else {
      window.open(webUrl, "_blank", "noopener,noreferrer");
    }
  }
}

