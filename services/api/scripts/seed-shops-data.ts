// FAKE demo data for the Marketplace (B3). Pure data, no database: scripts/seed-shops.ts writes it.
// Money is whole piasters, or a percent when the premium type is "percent". Coordinates are around Cairo.
export type DemoPremium = { type: 'per_piece' | 'per_gram' | 'percent'; value: number }
export type DemoProduct = { name: string; piece_type: 'coin' | 'bar' | 'jewelry'; karat: 24 | 21 | 18; weight_g: number }
export type DemoShop = {
  email: string
  name: string
  address: string
  phone: string
  latitude: number
  longitude: number
  premium: DemoPremium
  products: DemoProduct[]
  /** An offer premium must be LOWER than the usual premium (same type). */
  offer?: { title: string; value: number; days: number }
}

export const DEMO_SHOP_EMAIL_PREFIX = 'demo.shop'
export const DEMO_CUSTOMER_EMAILS = ['demo.customer1@goldmate.test', 'demo.customer2@goldmate.test', 'demo.customer3@goldmate.test', 'demo.customer4@goldmate.test']
export const DEMO_LICENSE_PATH = 'demo/license-placeholder.jpg'

export const DEMO_SHOPS: DemoShop[] = [
  {
    email: 'demo.shop1@goldmate.test', name: 'Al Sagha Gold (DEMO)', address: 'El Sagha St, Khan El Khalili, Cairo', phone: '+201000000001',
    latitude: 30.0477, longitude: 31.2627, premium: { type: 'per_gram', value: 2000 },
    products: [
      { name: 'Gold bar 10 g', piece_type: 'bar', karat: 24, weight_g: 10 },
      { name: 'Gold bar 20 g', piece_type: 'bar', karat: 24, weight_g: 20 },
      { name: 'Wedding ring', piece_type: 'jewelry', karat: 21, weight_g: 6.5 },
    ],
    offer: { title: 'Weekend offer on bars', value: 1200, days: 5 },
  },
  {
    email: 'demo.shop2@goldmate.test', name: 'Nile Jewelers (DEMO)', address: 'Corniche El Nil, Maadi, Cairo', phone: '+201000000002',
    latitude: 29.9602, longitude: 31.2569, premium: { type: 'percent', value: 4 },
    products: [
      { name: 'Gold coin 8 g', piece_type: 'coin', karat: 21, weight_g: 8 },
      { name: 'Bracelet', piece_type: 'jewelry', karat: 18, weight_g: 12.4 },
      { name: 'Gold bar 5 g', piece_type: 'bar', karat: 24, weight_g: 5 },
      { name: 'Necklace', piece_type: 'jewelry', karat: 21, weight_g: 15 },
    ],
  },
  {
    email: 'demo.shop3@goldmate.test', name: 'Zamalek Gold House (DEMO)', address: '26th of July St, Zamalek, Cairo', phone: '+201000000003',
    latitude: 30.0626, longitude: 31.2197, premium: { type: 'per_piece', value: 15000 },
    products: [
      { name: 'Gold coin 4 g', piece_type: 'coin', karat: 21, weight_g: 4 },
      { name: 'Gold bar 10 g', piece_type: 'bar', karat: 24, weight_g: 10 },
      { name: 'Earrings', piece_type: 'jewelry', karat: 18, weight_g: 3.2 },
    ],
    offer: { title: 'New customer discount', value: 9000, days: 7 },
  },
  {
    email: 'demo.shop4@goldmate.test', name: 'Heliopolis Gold (DEMO)', address: 'Korba, Heliopolis, Cairo', phone: '+201000000004',
    latitude: 30.0875, longitude: 31.3225, premium: { type: 'per_gram', value: 3500 },
    products: [
      { name: 'Gold bar 31.1 g (1 oz)', piece_type: 'bar', karat: 24, weight_g: 31.1 },
      { name: 'Gold coin 8 g', piece_type: 'coin', karat: 21, weight_g: 8 },
      { name: 'Pendant', piece_type: 'jewelry', karat: 21, weight_g: 5.1 },
    ],
  },
  {
    email: 'demo.shop5@goldmate.test', name: 'Giza Gold Center (DEMO)', address: 'Faisal St, Giza', phone: '+201000000005',
    latitude: 30.0131, longitude: 31.2089, premium: { type: 'percent', value: 2.5 },
    products: [
      { name: 'Gold bar 50 g', piece_type: 'bar', karat: 24, weight_g: 50 },
      { name: 'Gold coin 4 g', piece_type: 'coin', karat: 21, weight_g: 4 },
      { name: 'Ring', piece_type: 'jewelry', karat: 18, weight_g: 4.7 },
      { name: 'Bangle', piece_type: 'jewelry', karat: 21, weight_g: 20 },
    ],
    offer: { title: 'Low premium week', value: 1.5, days: 3 },
  },
  {
    email: 'demo.shop6@goldmate.test', name: 'Alexandria Gold Gate (DEMO)', address: 'Saad Zaghloul St, Alexandria', phone: '+201000000006',
    latitude: 31.2001, longitude: 29.9187, premium: { type: 'per_piece', value: 22000 },
    products: [
      { name: 'Gold coin 8 g', piece_type: 'coin', karat: 21, weight_g: 8 },
      { name: 'Gold bar 20 g', piece_type: 'bar', karat: 24, weight_g: 20 },
    ],
  },
]

/** Reviews per shop (by shop email): [customer index, stars, comment, optional reply]. Each customer reviews a shop once. */
export const DEMO_REVIEWS: Record<string, [number, 1 | 2 | 3 | 4 | 5, string, string?][]> = {
  'demo.shop1@goldmate.test': [[0, 5, 'Fair price and a clear invoice.', 'Thank you!'], [1, 4, 'Good service.'], [2, 5, 'Honest shop.']],
  'demo.shop2@goldmate.test': [[0, 4, 'Nice jewelry.'], [1, 3, 'Price was ok, waiting time was long.', 'Sorry for the wait, we added staff.']],
  'demo.shop3@goldmate.test': [[2, 5, 'Very clean shop and fair premium.'], [3, 4, 'Quick.']],
  'demo.shop4@goldmate.test': [[0, 2, 'Premium felt high.', 'We have a new price list now.'], [3, 3, 'Average.']],
  'demo.shop5@goldmate.test': [[1, 5, 'Lowest premium I found.'], [2, 5, 'Great.'], [3, 4, 'Good bars selection.'], [0, 5, 'Will come back.']],
}
