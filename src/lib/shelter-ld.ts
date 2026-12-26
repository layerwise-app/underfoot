import { shelter } from '~/shelter.config';
import { siteUrl } from './site';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/** The shelter for search engines, from the same config the pages use. */
export const shelterLd = () => ({
  '@context': 'https://schema.org',
  '@type': 'AnimalShelter',
  '@id': siteUrl('/#shelter'),
  name: shelter.name,
  description: shelter.description,
  url: siteUrl('/'),
  image: siteUrl('/og-image.jpg'),
  telephone: shelter.contact.phone,
  email: shelter.contact.email,
  address: {
    '@type': 'PostalAddress',
    streetAddress: shelter.contact.street,
    addressLocality: shelter.contact.city,
    addressRegion: shelter.contact.state,
    postalCode: shelter.contact.zip,
    addressCountry: 'US'
  },
  openingHoursSpecification: Object.entries(shelter.hours).map(([day, hours]) => ({
    '@type': 'OpeningHoursSpecification',
    dayOfWeek: DAYS[Number(day)],
    opens: hours!.open,
    closes: hours!.close
  }))
});

export const crumbs = (...path: Array<[string, string]>) => ({
  '@context': 'https://schema.org',
  '@type': 'BreadcrumbList',
  itemListElement: path.map(([name, to], i) => ({ '@type': 'ListItem', position: i + 1, name, item: siteUrl(to) }))
});
