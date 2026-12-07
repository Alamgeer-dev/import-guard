export interface PlatformFaq {
  q: string;
  a: string;
}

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
  overview: string[];
  commonErrors: string[];
  faqs: PlatformFaq[];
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
    ],
    overview: [
      'Shopify product imports fail for two different reasons: the file does not match the product schema, or a value inside a valid schema cannot be parsed. The validator separates those cases so you can fix the file structure before rewriting individual cells.',
      'A product CSV is grouped by Handle. Every row with the same handle belongs to one product, and the option names inside that group must match. Most “invalid variant” and “missing variant” reports come from a group where one row uses a different option name or leaves the option value blank.'
    ],
    commonErrors: [
      'A product with options has an empty Option1 Value, so the variant has nothing to attach to.',
      'Two rows share the same Variant SKU, which collides on inventory identity during import.',
      'Variant Price still contains “$”, a comma or a space instead of a plain decimal such as 19.99.',
      'The Handle is duplicated with different Option1 Name values, so Shopify cannot merge the rows into one product.',
      'Image Src is a relative path or an http:// URL rather than a public https:// image.'
    ],
    faqs: [
      {
        q: 'Does every Shopify product need a Handle?',
        a: 'Yes. The Handle is the product identity that groups variant rows. It must be unique per product and identical on every row that belongs to that product.'
      },
      {
        q: 'Why does a simple product fail as an invalid variant?',
        a: 'A simple product should use Option1 Name “Title” and Option1 Value “Default Title”. Leaving both blank while the row contains variant columns is a common cause of the error.'
      },
      {
        q: 'Can Shopify import variants in separate rows?',
        a: 'Yes. Use one row per variant and repeat the same Handle and Option1 Name on each row. Shopify groups the rows into a single product during import.'
      }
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
    ],
    overview: [
      'WooCommerce imports use the product importer, which maps CSV columns to product fields and then to the store’s taxonomies. A file can look valid in a spreadsheet and still fail because a required column is missing, a SKU already exists or the price is not a number.',
      'The importer also has a “dry run” mindset problem: it often skips a row without stopping the job, so a catalogue can import with missing products. Validate the whole file first to see exactly which rows will be skipped.'
    ],
    commonErrors: [
      'The Name column is empty, so WooCommerce has no product title to create.',
      'A Regular price contains a currency symbol, a comma or a space instead of a decimal.',
      'The SKU is duplicated, either inside the file or against a product that already exists in the store.',
      'Stock or quantity is written as “10 pcs”, which is not a whole number the importer can parse.',
      'Category values do not match an existing product category and are silently dropped.'
    ],
    faqs: [
      {
        q: 'Which columns does WooCommerce require?',
        a: 'At minimum a product Name. In practice you should also provide SKU, Regular price, Stock and Published so the importer can create a complete, purchasable product.'
      },
      {
        q: 'Can I update existing products with a CSV?',
        a: 'Yes. If the SKU matches an existing product, WooCommerce updates that product instead of creating a duplicate. Make sure the SKU is present and unique.'
      },
      {
        q: 'Why were some categories missing after import?',
        a: 'WooCommerce maps the Category column to existing product categories. A value that does not match an existing category is skipped, so create the categories first or use the exact existing names.'
      }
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
    ],
    overview: [
      'HubSpot deduplicates contacts on email, so the email column is both the identity field and the most common source of failed or duplicated imports. A single trailing space or a mixed-case address is enough to create a second contact instead of updating the existing one.',
      'The importer maps CSV headers to internal HubSpot property names. If a header does not match a property in your portal, the column is ignored. Use the contact import template from your own portal rather than guessing the header names.'
    ],
    commonErrors: [
      'An email address is empty, malformed or wrapped in angle brackets copied from a mail client.',
      'Two rows use the same email with different capitalisation, creating an ambiguous update.',
      'First Name or Last Name contains leading or trailing spaces that become part of the stored value.',
      'A custom property column uses a display label instead of the internal property name.',
      'Names or company values contain mojibake such as “JosÃ©” from a mis-decoded file.'
    ],
    faqs: [
      {
        q: 'Does HubSpot require a first and last name?',
        a: 'No. Email is the primary field for matching. Names improve the record quality but do not block the import, so fix email problems first.'
      },
      {
        q: 'How do I update contacts instead of creating new ones?',
        a: 'Include the email address that already exists in HubSpot and enable the “update existing contacts” option. Test with a small file before importing the full list.'
      },
      {
        q: 'Why is a column ignored during import?',
        a: 'The header does not match an internal property name in your portal. Download the contact import template and copy the exact property headers.'
      }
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
    ],
    overview: [
      'Salesforce lead and contact imports enforce required fields at the object level. Leads need Last Name and Company; contacts need a Last Name and, in most orgs, an account association. The Data Import Wizard reports the failure after upload, row by row, which makes large files slow to fix.',
      'Validation rules, duplicate rules and field-level security can also reject a row that looks valid in the CSV. Check the file against the required fields first, then review the org-specific rules that apply to the object you are importing.'
    ],
    commonErrors: [
      'Last Name or Company is empty on a lead row, which blocks the record outright.',
      'An email address is malformed or duplicated across rows in the same file.',
      'A phone or picklist value contains whitespace that does not match the allowed values.',
      'Date fields use a local format that the org’s locale cannot parse.',
      'The file uses column labels instead of API field names, so fields are not mapped.'
    ],
    faqs: [
      {
        q: 'Should I import leads or contacts?',
        a: 'Use leads for unqualified records that still need to be worked. Use contacts when the person belongs to an account. The required fields differ, so choose the object before you build the CSV.'
      },
      {
        q: 'Why does Salesforce reject an email that looks valid?',
        a: 'The org may have a validation rule, a duplicate rule or a field-level restriction. Email format alone is not enough; check the org-specific rules for the object.'
      },
      {
        q: 'Do I need a 15-digit or 18-digit Salesforce ID?',
        a: 'Both work for matching, but the 18-digit ID is case-insensitive and safer. Keep external IDs in a dedicated field so updates can match reliably.'
      }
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
    ],
    overview: [
      'Magento product imports are driven by attribute sets. A column that is valid for the default attribute set may be ignored or rejected for a different set, and a missing SKU stops the row before any other field is read.',
      'The importer also depends on the correct product type. Simple, configurable and virtual products expect different columns. Validate the SKU, price, quantity, product type and attribute set as a group before importing the catalogue.'
    ],
    commonErrors: [
      'The sku column is empty or duplicated across rows, so the importer cannot identify the product.',
      'The price or qty column contains a currency symbol or a unit instead of a number.',
      'The product_type value does not match the columns in the file (for example a configurable product with no variant data).',
      'The attribute_set_code does not exist in the destination Magento installation.',
      'Image URLs are relative, require authentication or use http:// instead of https://.'
    ],
    faqs: [
      {
        q: 'Which fields does Magento require for a product import?',
        a: 'At minimum sku, name, price, qty, product_type and attribute_set_code. The exact set also depends on the attribute set and whether the product is simple, configurable or virtual.'
      },
      {
        q: 'Why is a column ignored in Magento?',
        a: 'The attribute may not belong to the selected attribute set, or the header may not match the attribute code. Check the attribute set before importing.'
      },
      {
        q: 'Can I update products with the same CSV format?',
        a: 'Yes. Magento matches on sku. An existing sku updates the product, so make sure the file contains only the fields you intend to change or the full current data.'
      }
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
  ],
  overview: [
    'Any CSV can be checked for structure, types, duplicates and encoding before it reaches a destination system. The universal profile does not assume Shopify, HubSpot or Magento rules; it reports the problems that would break any importer.',
    'Start with structure: a header row, a consistent field count and no duplicate column names. Then check the columns that carry identity, money and dates, because those are the values importers parse most strictly.'
  ],
  commonErrors: [
    'A row has more or fewer fields than the header because a comma or quote was not escaped.',
    'A required identifier such as an ID or SKU is empty or duplicated.',
    'A date column mixes ISO, day-first and month-first values.',
    'Prices or quantities contain currency symbols, spaces or thousands separators.',
    'A UTF-8 BOM or mojibake breaks the first header or accented values.'
  ],
  faqs: [
    {
      q: 'What file types are supported?',
      a: 'CSV, TSV and TXT text files. Save an Excel workbook as CSV before validating it. The validator does not read XLSX binary files.'
    },
    {
      q: 'Can I validate a file with a semicolon delimiter?',
      a: 'Yes. The validator detects common delimiters and reports the detected delimiter in the profile. If it guesses wrong, re-save the file with a comma delimiter.'
    },
    {
      q: 'Does a 100% readiness score guarantee the import will succeed?',
      a: 'No. It means no blocking errors were found by the checks that ran. Destination-specific rules, custom validation and existing records can still cause the import to skip or update a row.'
    }
  ]
};

export function platformByKey(key: string | null | undefined): PlatformMeta {
  return PLATFORMS.find(p => p.key === key) ?? GENERIC_PLATFORM;
}
