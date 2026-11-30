import {
  Banknote,
  Calculator,
  Code2,
  CreditCard,
  Landmark,
  Mail,
  MessageCircle,
  MessagesSquare,
  ReceiptText,
  ShoppingBag,
  Smartphone,
  Store,
  Webhook,
} from 'lucide-react';
import type {IntegrationItem} from '@/lib/types';

export function IntegrationIcon({
  iconKey,
  className = 'w-5 h-5',
}: {
  iconKey: IntegrationItem['iconKey'];
  className?: string;
}) {
  switch (iconKey) {
    case 'payments':
      return <Banknote className={className} aria-hidden="true" />;
    case 'receipt':
      return <ReceiptText className={className} aria-hidden="true" />;
    case 'chat':
      return <MessageCircle className={className} aria-hidden="true" />;
    case 'bank':
      return <Landmark className={className} aria-hidden="true" />;
    case 'calculator':
      return <Calculator className={className} aria-hidden="true" />;
    case 'shopping':
      return <ShoppingBag className={className} aria-hidden="true" />;
    case 'smartphone':
      return <Smartphone className={className} aria-hidden="true" />;
    case 'forum':
      return <MessagesSquare className={className} aria-hidden="true" />;
    case 'webhook':
      return <Webhook className={className} aria-hidden="true" />;
    case 'creditCard':
      return <CreditCard className={className} aria-hidden="true" />;
    case 'store':
      return <Store className={className} aria-hidden="true" />;
    case 'mail':
      return <Mail className={className} aria-hidden="true" />;
    case 'code':
      return <Code2 className={className} aria-hidden="true" />;
  }
}
