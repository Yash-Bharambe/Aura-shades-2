import { MessageCircle } from "lucide-react";

export function WhatsAppButton({
  label,
  phoneNumber,
  storeDisplayName,
}: {
  label: string;
  phoneNumber: string;
  storeDisplayName: string;
}) {
  const digits = phoneNumber.replace(/\D/g, "");
  if (!digits) return null;

  return (
    <a
      href={`https://wa.me/${digits}?text=${encodeURIComponent(`Hi ${storeDisplayName}, I have a question.`)}`}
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
