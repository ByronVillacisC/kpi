// Teléfono con enlace de llamada (tel:) y WhatsApp (wa.me).
import { Phone, MessageCircle } from 'lucide-react'
import { phoneDigits, whatsappNumber } from '@/components/ui/format'

export default function PhoneLinks({ phone }: { phone: string | null | undefined }) {
  const tel = phoneDigits(phone)
  const wa = whatsappNumber(phone)
  if (!tel) return <span className="text-gray-400">—</span>
  return (
    <span className="inline-flex items-center gap-2 whitespace-nowrap">
      <a href={`tel:${tel}`} className="inline-flex items-center gap-1 text-brand-navy hover:underline">
        <Phone className="h-3.5 w-3.5" />
        {phone}
      </a>
      {wa && (
        <a
          href={`https://wa.me/${wa}`}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="WhatsApp"
          className="text-brand-green"
        >
          <MessageCircle className="h-4 w-4" />
        </a>
      )}
    </span>
  )
}
