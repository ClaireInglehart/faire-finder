import type { Lead, Meta, Product } from './types'
import type { ProspectCustomer } from './prospectShops'

/** Live Faire brand catalog URL */
export const FAIRE_CATALOG_URL = 'https://hilarioushumanitarian.faire.com'

export const BRAND = {
  founderFirst: 'Deanna',
  founderTitle: 'Founder',
  brandName: 'Hilarious Humanitarian Gift Shop',
  retailerCountLabel: '400+',
}

export type OutreachEmail = {
  subject: string
  body: string
  mailtoHref: string
}

/**
 * Wholesale outreach email (Summer Market focused).
 * Personalized greeting when a store name is available.
 */
export function buildOutreachEmail(opts: {
  lead: ProspectCustomer
  market: Lead
  suggestedProducts: string[]
  products: Product[]
  meta: Meta
  nearbyClientCount: number
}): OutreachEmail {
  const storeName = opts.lead.name.trim()
  const greeting = storeName ? `Hi ${storeName} team!` : 'Hi!'

  const subject = storeName
    ? `Faire Summer Market (15% off) — a note for ${storeName}`
    : 'Faire Summer Market (15% off + free shipping) — Hilarious Humanitarian'

  const body = `${greeting}

This is probably the least traditional wholesale introduction you'll get today.

A few years ago, I was working as a Licensed Clinical Social Worker and Therapist. Then I made what many would consider a completely rational career move... I quit to start an e-commerce gift shop for the wonderfully weird people I understood best.

Turns out there are a lot of us.

Today, our customers are proudly progressive, delightfully sarcastic, LGBTQ+ inclusive, and always looking for gifts that make them laugh. We've been on Faire for less than a year and have already welcomed 400+ wholesale retailers, thanks to our high sell-through rates, fun impulse-buy products, and exceptional customer service. We also include a few freebies with every wholesale order and offer high-quality, durable tote bags that are perfect for carrying home books... and the snacks that inevitably come with them.

Next week, Faire's Summer Market runs July 21–23, and you'll receive 15% off plus free shipping. You can browse our entire catalog here:

${FAIRE_CATALOG_URL}

If it's easier, feel free to preload your cart now so it's ready to go when the sale begins.

If your customers appreciate humor with a conscience, I think we'd feel right at home on your shelves. I'd love for you to take a look!

Thanks for reading!

Deanna
Founder, Hilarious Humanitarian Gift Shop`

  const mailtoHref = `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`

  return { subject, body, mailtoHref }
}
