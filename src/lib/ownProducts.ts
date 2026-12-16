import type { CatalogProduct } from './catalog';

/**
 * Articles we stock ourselves, next to the supplier feed (catalog.json is an
 * import and would lose them at the next sync).
 *
 * The pouch is offered beside the battery in the buy panel, for smart keys
 * only: a relay attack needs a key that answers by itself, and an ordinary
 * remote does not. It is invisible in the whole shop until it is really here:
 * fill in `costPrice`, `image` and `images` with what was bought and set
 * `inStock` to true. `marketPrice` makes it €29,99, between the leather pouches
 * elsewhere (16 December 2026: €14,99 simple, €29,95 leather, €34,95 carbon).
 */
export const KEY_POUCH = 'rfid-beschermhoes-autosleutel';

export const OWN_PRODUCTS: CatalogProduct[] = [{
  id: 'AS24-HOES',
  slug: KEY_POUCH,
  urlSlug: KEY_POUCH,
  title: 'RFID-beschermhoes voor keyless autosleutel',
  titleNl: 'RFID-beschermhoes voor keyless autosleutel',
  category: 'accessoires',
  subcategory: null,
  audience: 'public',
  makes: [],
  manufacturer: null,
  condition: 'new',
  buttons: null,
  frequency: null,
  chip: null,
  blade: null,
  costPrice: null,
  marketPrice: 30,
  image: null,
  images: [],
  fitment: [],
  excerpt: '',
  descriptionNl: '<p>Een keyless sleutel zendt ook thuis een signaal uit. Dieven kunnen dat signaal doorgeven aan de auto op de oprit. In deze hoes is het signaal afgeschermd zolang de hoes goed dicht is.</p><p>Test de hoes bij ontvangst: met de sleutel in de gesloten hoes mag de auto niet opengaan.</p>',
  directAnswer: 'Een RFID-beschermhoes schermt het signaal van een keyless autosleutel af, zodat het niet kan worden doorgegeven aan de auto.',
  metaDescriptionNl: 'RFID-beschermhoes voor keyless autosleutels: schermt het signaal af tegen diefstal met een relay-aanval.',
  inStock: false,
}];
