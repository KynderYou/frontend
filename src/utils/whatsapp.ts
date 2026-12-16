/** wa.me click-to-chat: WhatsApp opens the chat only if the number has an account (10 digits → +91). */
export function whatsappUrl(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  return `https://wa.me/${digits.length === 10 ? `91${digits}` : digits}`;
}
