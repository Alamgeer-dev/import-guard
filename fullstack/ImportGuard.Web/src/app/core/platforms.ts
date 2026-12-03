export interface PlatformMeta {
  key: string;
  name: string;
  tag: string;
  icon: string;
  blurb: string;
  heading: string;
  intro: string;
  what: string[];
  fixes: string[];
}

export const PLATFORMS: PlatformMeta[] = [
  {
    key: 'shopify',
    name: 'Shopify',
    tag: 'Products',
    icon: 'S',
    blurb: 'Products, variants, SKUs, inventory and image URLs.',
    heading: 'Shopify Product CSV Validator',
    intro: 'Check a Shopify product export against the fields Shopify actually requires before the import fails on a missing handle or a duplicate variant SKU.',
    what: [
      'Required product fields: Title, Handle, Vendor, Category, Type and Tags',
      'Variant fields: Option1 Name, Option1 Value, Variant SKU, Variant Price and Variant Inventory Qty',
      'Duplicate SKU and duplicate Handle detection across the whole file',
      'Image URLs must be absolute (https://) and prices must be non-negative numbers'
    ],
    fixes: [
      'Rows with an empty title or missing handle are listed by line number',
      'Currency symbols are stripped and prices normalised to plain decimals',
      'Inventory values that are not whole numbers are flagged',
      'Corrected CSV keeps the original Shopify column order'
    ]
  },
  {
    key: 'woocommerce',
    name: 'WooCommerce',
    tag: 'Products',
    icon: 'W',
    blurb: 'Name, SKU, regular price, stock, category and images.',
    heading: 'WooCommerce CSV Import Validator',
    intro: 'WooCommerce product imports are strict about the product name, SKU and price columns. Validate the file before the importer skips half the catalogue.',
    what: [
      'Required fields: Name, SKU, Regular price, Stock, Category and Published',
      'Duplicate SKU detection and empty required values',
      'Price and stock values checked for numeric validity',
      'Image and product URLs checked for https:// prefixes'
    ],
    fixes: [
      'Whitespace and encoding problems repaired automatically',
      'Prices normalised to decimal format without currency symbols',
      'Stock values that are not whole numbers reported',
      'Download a corrected CSV in WooCommerce column order'
    ]
  },
  {
    key: 'hubspot',
    name: 'HubSpot',
    tag: 'Contacts',
    icon: 'H',
    blurb: 'Contacts: email, first name, last name and phone normalization.',
    heading: 'HubSpot Contact CSV Checker',
    intro: 'HubSpot matches contacts on email. Find invalid emails, missing names and duplicate contacts before they become merged or rejected records.',
    what: [
      'Required contact fields: Email, First Name and Last Name',
      'Email format validation for every row',
      'Duplicate email detection inside the file',
      'Whitespace and encoding cleanup for names and companies'
    ],
    fixes: [
      'Leading and trailing spaces removed from every cell',
      'Mojibake (CafÃ© → Café) repaired automatically',
      'Invalid emails listed by row and column',
      'Corrected CSV ready for the HubSpot contact importer'
    ]
  },
  {
    key: 'salesforce',
    name: 'Salesforce',
    tag: 'CRM',
    icon: 'F',
    blurb: 'Leads & contacts: last name, company, email and required fields.',
    heading: 'Salesforce Lead & Contact CSV Validator',
    intro: 'Salesforce requires Last Name and Company on every lead or contact. Validate the file and catch the rows that would be rejected by the Data Import Wizard.',
    what: [
      'Required fields: Last Name, Company and Email',
      'Email format and duplicate email checks',
      'Empty required values reported per row',
      'Phone and name whitespace normalisation'
    ],
    fixes: [
      'Each issue carries the row number, column and offending value',
      'Encoding and mojibake repaired',
      'Corrected CSV preserves your original Salesforce columns',
      'Readiness score so you know whether to import or fix first'
    ]
  },
  {
    key: 'magento',
    name: 'Magento',
    tag: 'Products',
    icon: 'M',
    blurb: 'sku, name, price, qty, product type and attribute set.',
    heading: 'Magento Product CSV Validator',
    intro: 'Magento imports fail silently when the SKU, price or attribute set is wrong. Get a per-row diagnosis before the catalogue import runs.',
    what: [
      'Required fields: sku, name, price, qty, product_type and attribute_set_code',
      'Duplicate SKU detection and empty required values',
      'Price and quantity numeric validation',
      'Image URL validation for image_url / image_src'
    ],
    fixes: [
      'Prices cleaned of currency symbols and spaces',
      'Mojibake and BOM issues repaired',
      'Corrected CSV keeps Magento column names',
      'Diagnostics report downloadable as CSV'
    ]
  }
];

export const GENERIC_PLATFORM: PlatformMeta = {
  key: 'generic',
  name: 'Generic CSV',
  tag: 'Universal',
  icon: '+',
  blurb: 'Universal structural, type and encoding checks for any CSV.',
  heading: 'Universal CSV Import Validator',
  intro: 'Upload any CSV and get a full diagnosis: missing headers, empty required values, invalid numbers, duplicate identifiers, mixed dates and encoding problems — with a corrected file.',
  what: [
    'Structural checks: empty headers, duplicate columns, ragged rows',
    'Type checks: prices, quantities, dates and emails',
    'Duplicate identifier detection for ID, SKU and code columns',
    'Encoding and whitespace diagnostics with automatic repair'
  ],
  fixes: [
    'Every issue includes the row, column and value that caused it',
    'Dates normalised to ISO (YYYY-MM-DD)',
    'Prices cleaned to plain decimals',
    'Readiness score plus a downloadable corrected CSV'
  ]
};

export function platformByKey(key: string | null | undefined): PlatformMeta {
  return PLATFORMS.find(p => p.key === key) ?? GENERIC_PLATFORM;
}
