import { MessageCircle } from "lucide-react";

export function WhatsAppButton({ label }: { label: string }) {
  return (
    <a
      href="https://wa.me/919999999999?text=Hi%20Aura%20Shades%2C%20I%20have%20a%20question."
      target="_blank"
      rel="noopener noreferrer"
      aria-label="WhatsApp Support"
      className="fixed bottom-5 right-4 z-40 inline-flex min-h-[48px] items-center gap-2 rounded-full bg-emerald-600 px-4 text-sm font-semibold text-white shadow-lg transition hover:bg-emerald-500"
    >
      <MessageCircle className="h-5 w-5" />
      <span className="hidden sm:inline">{label}</span>
    </a>
  );
}
