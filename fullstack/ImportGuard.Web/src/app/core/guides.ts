export interface GuideFaq {
  q: string;
  a: string;
}

export interface GuideSection {
  heading: string;
  body: string[];
  list?: string[];
}

export interface GuideArticle {
  slug: string;
  title: string;
  shortTitle: string;
  seoTitle: string;
  description: string;
  summary: string;
  category: string;
  icon: string;
  readTime: number;
  published: string;
  updated: string;
  intro: string;
  sections: GuideSection[];
  faqs: GuideFaq[];
  tool: { label: string; path: string };
  related: string[];
}

/**
 * Import guides are data-driven so a new article is one entry here plus a
 * sitemap URL. The route (`guides/:slug`) is prerendered from this array.
 */
export const GUIDES: GuideArticle[] = [
  {
    slug: 'shopify-invalid-variant-error',
    title: 'Why Shopify says “invalid variant” — and how to fix it',
    shortTitle: 'Shopify invalid variant',
    seoTitle: 'Shopify Invalid Variant Error: Fix the CSV',
    description: 'Shopify’s “invalid variant” error usually comes from a missing option value, a duplicated SKU or a price with a currency symbol. Here is how to find and fix it.',
    summary: 'The usual causes are an empty option value, a duplicated SKU and a price that still contains a currency symbol. Here is how to find the exact row.',
    category: 'Shopify',
    icon: 'S',
    readTime: 7,
    published: '2026-12-07',
    updated: '2026-12-07',
    intro: 'Shopify reports a single “invalid variant” row even when the real problem is elsewhere in the file. The message points at the variant columns, but the cause is often a missing parent field or a value that looks correct in Excel.',
    sections: [
      {
        heading: 'What Shopify means by “invalid variant”',
        body: [
          'A Shopify product CSV is not a flat table. One product can span several rows, and each row is a variant of the product above it. Shopify identifies a variant using the product handle, the option names and the option values together. If any of those pieces is missing or inconsistent, the importer cannot attach the variant to a product and rejects the row.',
          'That is why the error names the variant even when the broken value is the product title, the handle or an option name. The importer reads the whole block before it validates the variant.'
        ]
      },
      {
        heading: 'The four causes that account for most failures',
        body: [
          'Start with the most common problems before you rewrite the file. In practice these four issues explain nearly every “invalid variant” report:'
        ],
        list: [
          'The product has options but an empty Option1 Value (or Option2 / Option3). Every variant needs a value for each option that the product declares.',
          'Two rows use the same SKU. Shopify treats SKU as the inventory identity, so the second row collides with the first.',
          'The price contains a currency symbol, a comma or a space — “$19.99” or “19,99” instead of “19.99”.',
          'The handle is duplicated with different option names, so Shopify tries to merge two products that do not share a schema.'
        ]
      },
      {
        heading: 'Fix it in the CSV before you import',
        body: [
          'Open the export in a plain-text editor or a CSV tool rather than a spreadsheet. Spreadsheets silently reformat dates, strip leading zeroes from SKUs and turn long numbers into scientific notation, which creates a second round of import errors.',
          'Filter the Option1 Value column for blanks. For each blank, either copy the value from the row above when the product is a true variant, or remove the variant row if the product should be simple. Then sort by Handle and compare the Option1 Name values inside each group: every row in the group must use the same option names.',
          'Next, sort by Variant SKU and delete or rename duplicates. SKUs must be unique across the whole file, not just within a product. Finally, clean Variant Price and Variant Compare At Price so only digits and a decimal point remain.'
        ]
      },
      {
        heading: 'Validate the corrected file with ImportGuard',
        body: [
          'The Shopify validator checks required product fields, option consistency, duplicate handles and SKUs, numeric prices and image URLs in one pass. It reports the row, column and offending value, then produces a corrected CSV in the original Shopify column order.',
          'Run the sample file first to see how the report is structured, then upload your export. Fix every row marked as an error before importing; warnings such as a missing image URL usually do not block the import.'
        ]
      }
    ],
    faqs: [
      {
        q: 'Does Shopify require a SKU on every variant?',
        a: 'No. SKU is optional, but when it is present it must be unique. Two variants with the same SKU will collide during import and can produce an invalid variant or inventory error.'
      },
      {
        q: 'Can I import a product with no options?',
        a: 'Yes. A simple product should have a single row with Option1 Name set to Title and Option1 Value set to Default Title. Leaving both blank is a common cause of import failures.'
      },
      {
        q: 'Why did the import work in Excel but fail in Shopify?',
        a: 'Excel displays values differently from the bytes stored in the file. It may hide a trailing space, a non-breaking space or a currency symbol. Always validate the saved CSV, not the Excel preview.'
      }
    ],
    tool: { label: 'Validate a Shopify CSV', path: '/shopify-csv-validator' },
    related: ['five-csv-errors-that-break-imports', 'migrate-products-between-platforms']
  },
  {
    slug: 'five-csv-errors-that-break-imports',
    title: 'The five CSV errors that break every import',
    shortTitle: 'Five CSV errors',
    seoTitle: '5 CSV Errors That Break Every Import (and Fixes)',
    description: 'Empty required fields, ragged rows, mixed dates, duplicate identifiers and numbers stored as text cause most failed CSV imports. Here is how to spot each one.',
    summary: 'Most failed imports come down to five structural problems. Learn how each one looks in the file and the fastest way to fix it.',
    category: 'Fundamentals',
    icon: '✕',
    readTime: 6,
    published: '2026-12-07',
    updated: '2026-12-07',
    intro: 'Import tools report the symptom, not the cause. “Row 418 is invalid” rarely tells you whether the row has a missing value, an extra comma or a date the importer cannot parse. These five checks find the cause before the import runs.',
    sections: [
      {
        heading: '1. Empty required fields',
        body: [
          'Every destination marks some columns as required. Shopify needs a title and handle, HubSpot needs an email, Salesforce needs a last name and company, and Magento needs a SKU and attribute set. A blank cell in one of those columns blocks the whole row.',
          'A blank is not always an empty string. A cell that contains a single space, a non-breaking space or a zero-width character looks filled in Excel but is empty to the importer. Trim and normalise whitespace before checking for required values.'
        ]
      },
      {
        heading: '2. Ragged rows and delimiter problems',
        body: [
          'A CSV row must have the same number of fields as the header. An unquoted comma inside a product description, a stray quote or a semicolon-delimited file opened as comma-delimited all shift the remaining values one column to the right.',
          'Count the fields on every line and compare the total with the header. The first row where the count changes is usually the row that contains the unescaped quote or comma.'
        ]
      },
      {
        heading: '3. Mixed date formats',
        body: [
          'When a date column contains 2026-01-05, 05/06/2026 and 13/02/2026, the importer has to guess whether 05/06 means 5 June or 6 May. Different rows can be interpreted differently, and some values become invalid dates entirely.',
          'Pick one format — ISO 8601 (YYYY-MM-DD) is the safest — and convert the whole column before import. Do not rely on the destination to infer the format.'
        ]
      },
      {
        heading: '4. Duplicate identifiers',
        body: [
          'Most importers use one column as the identity key: SKU for products, email for contacts, external ID for records. A duplicate key either overwrites the earlier row, creates a second record or aborts the import, depending on the platform.',
          'Duplicates are easy to miss because the rows look different. Compare only the key column after trimming spaces and normalising case.'
        ]
      },
      {
        heading: '5. Numbers stored as text',
        body: [
          'Prices such as $19.99, quantities with units and IDs with leading zeroes are often stored as text. Importers that expect a number reject the value or silently store zero.',
          'Strip currency symbols, thousands separators and spaces, then confirm the column is numeric. For identifiers such as ZIP codes and SKUs, keep them as text and make sure the leading zero is preserved.'
        ]
      }
    ],
    faqs: [
      {
        q: 'What is the fastest way to find all five problems?',
        a: 'Run the file through a validator that profiles every column and lists issues by row. A structural pass finds ragged rows and empty required fields; a type pass finds mixed dates, numbers stored as text and duplicate identifiers.'
      },
      {
        q: 'Should I fix the file in Excel or in a CSV tool?',
        a: 'Use a CSV-aware tool for validation. Excel is convenient for small edits, but it changes dates, strips leading zeroes and may save the file in a different encoding. Validate the saved CSV afterwards.'
      },
      {
        q: 'Do warnings matter?',
        a: 'Errors block the import; warnings usually do not. Fix every error first, then decide whether a warning such as a missing optional image URL matters for your destination.'
      }
    ],
    tool: { label: 'Run the universal validator', path: '/validator' },
    related: ['fix-mixed-date-formats-csv', 'fix-cafe-mojibake-csv-encoding']
  },
  {
    slug: 'fix-mixed-date-formats-csv',
    title: 'How to fix mixed date formats in a CSV',
    shortTitle: 'Mixed date formats',
    seoTitle: 'Fix Mixed Date Formats in a CSV File',
    description: 'One date column with several formats makes every importer guess. Learn how to detect ambiguous dates and normalise a CSV to ISO 8601 before import.',
    summary: 'When one column contains ISO, US and European dates, importers guess differently row by row. Normalise the whole column to ISO before uploading.',
    category: 'Dates',
    icon: '◷',
    readTime: 5,
    published: '2026-12-07',
    updated: '2026-12-07',
    intro: 'A date column that looks consistent in Excel can contain three different formats underneath. The importer reads the raw text, so the display format in your spreadsheet is irrelevant — and ambiguous dates are the ones that break silently.',
    sections: [
      {
        heading: 'Why mixed dates are dangerous',
        body: [
          'Consider 05/06/2026. A US-locale importer reads it as 6 May; a European importer reads it as 5 June. Both are valid dates, so neither produces an error. The record is simply wrong.',
          'Values such as 13/02/2026 remove the ambiguity because there is no thirteenth month, but they also prove that the column is not consistently US-formatted. A file can contain a mix of both cases, which means the importer applies different interpretations to different rows.'
        ]
      },
      {
        heading: 'Detect the formats in the column',
        body: [
          'Profile the column instead of scanning the first few rows. A type checker groups values by detected pattern and shows how many rows use each one. Look for:'
        ],
        list: [
          'ISO values such as 2026-01-05',
          'Day-first values such as 13/02/2026 or 13-02-2026',
          'Month-first values such as 05/06/2026 (ambiguous on its own)',
          'Text months such as 5 Jan 2026 or January 5, 2026',
          'Timestamps with a timezone offset, which may need a separate conversion'
        ]
      },
      {
        heading: 'Normalise to one format',
        body: [
          'Choose ISO 8601 (YYYY-MM-DD) as the target because it is unambiguous and accepted by every platform in the keyword map. Convert each pattern deliberately: day-first values need day and month swapped, while ISO values only need validation.',
          'Do not use a blanket find-and-replace on the separators. That turns 05/06/2026 into 05-06-2026 without resolving whether it means May or June. Parse each pattern with its own rule, then write the result back as ISO.'
        ]
      },
      {
        heading: 'Verify before you import',
        body: [
          'After conversion, run the file through the data type checker again. The date column should report a single detected type, with no mixed patterns and no invalid values. Spot-check a few rows against the source system.',
          'If the destination expects a timestamp, add the time zone explicitly rather than letting the importer assume one. A date that is correct but shifted by a day is harder to notice than a rejected row.'
        ]
      }
    ],
    faqs: [
      {
        q: 'Which date format should I use for imports?',
        a: 'ISO 8601 (YYYY-MM-DD) is the safest default. It is unambiguous, sorts correctly and is accepted by Shopify, WooCommerce, HubSpot, Salesforce and Magento.'
      },
      {
        q: 'Can ImportGuard tell whether 05/06/2026 is May or June?',
        a: 'Not from that value alone. The tool flags the column as ambiguous and uses the other rows to infer the likely format. Always confirm the interpretation before importing.'
      },
      {
        q: 'Why did Excel change my dates?',
        a: 'Excel interprets text as a date using your system locale and then displays it in its own format. Save the file as CSV and validate the raw text to see what the importer will actually receive.'
      }
    ],
    tool: { label: 'Normalise dates with the type checker', path: '/data-type-checker' },
    related: ['five-csv-errors-that-break-imports', 'fix-cafe-mojibake-csv-encoding']
  },
  {
    slug: 'fix-cafe-mojibake-csv-encoding',
    title: 'Why “Café” became “CafÃ©” — and how to fix it',
    shortTitle: 'Fix CSV mojibake',
    seoTitle: 'Fix CSV Mojibake: Why Café Becomes CafÃ©',
    description: 'Mojibake happens when UTF-8 bytes are read as Latin-1. Learn how to recognise the pattern, repair the file and choose the right encoding for import.',
    summary: 'UTF-8 bytes read as Latin-1 produce characters like Ã© and â€™. The repair is a re-decode, not a find-and-replace over every accent.',
    category: 'Encoding',
    icon: 'Ã',
    readTime: 4,
    published: '2026-12-07',
    updated: '2026-12-07',
    intro: '“Café” becoming “CafÃ©” is the most recognisable encoding bug in CSV work. The original bytes are not corrupt; they were decoded with the wrong character set. That distinction matters because it tells you how to fix the file without losing data.',
    sections: [
      {
        heading: 'What mojibake actually is',
        body: [
          'UTF-8 stores é as two bytes: 0xC3 0xA9. If a program reads those bytes as Latin-1 (ISO-8859-1), it sees two separate characters: Ã and ©. The text is now double-encoded, and every accented character in the file shows the same pattern.',
          'The same thing produces â€™ for a curly apostrophe, â€œ and â€ for quotation marks, and Â£ for a pound sign. Once you recognise the pattern, the fix is mechanical.'
        ]
      },
      {
        heading: 'The fix is a re-decode',
        body: [
          'Read the file as UTF-8, then encode the result as Latin-1 to recover the original bytes, then decode those bytes as UTF-8 again. In practice most repair tools do this one step for you: they detect the double-encoded text and replace it with the correct character.',
          'Do not replace each broken character manually. That approach misses uncommon symbols and can corrupt text that was never broken.'
        ]
      },
      {
        heading: 'Watch for BOM and line endings',
        body: [
          'A UTF-8 byte-order mark at the start of the file appears as an invisible character before the first header name. The importer then looks for “Email” but finds “﻿Email” and reports a missing column.',
          'Windows line endings (CRLF) are usually accepted, but lone carriage returns can split a row incorrectly. Save the repaired file as UTF-8 without BOM and use consistent CRLF or LF line endings.'
        ]
      },
      {
        heading: 'Check before importing',
        body: [
          'Open the repaired file in a plain-text editor and search for the patterns Ã, Â and â€. If none remain, check the header line for a hidden BOM and confirm that accented names display correctly.',
          'Then run the encoding repair tool with the before-and-after preview enabled. It shows exactly which cells change, so you can catch a false positive before the file reaches your import.'
        ]
      }
    ],
    faqs: [
      {
        q: 'Is mojibake the same as a corrupted file?',
        a: 'Usually not. The bytes are intact; they were interpreted with the wrong character set. A re-decode recovers the original text, while a corrupted file loses bytes and cannot be repaired perfectly.'
      },
      {
        q: 'Should I save as UTF-8 or UTF-8 with BOM?',
        a: 'Use UTF-8 without BOM for CSV imports. The BOM becomes part of the first header name and can cause a missing-column error. Use UTF-8 with BOM only when a specific tool requires it.'
      },
      {
        q: 'Can I fix one bad character instead of the whole file?',
        a: 'You can, but the pattern usually affects many cells. Repairing the encoding once is faster and less error-prone than editing each occurrence by hand.'
      }
    ],
    tool: { label: 'Repair the encoding', path: '/encoding-repair' },
    related: ['five-csv-errors-that-break-imports', 'migrate-products-between-platforms']
  },
  {
    slug: 'migrate-products-between-platforms',
    title: 'Migrating products between platforms with a CSV',
    shortTitle: 'Platform migration',
    seoTitle: 'Migrate Products Between Platforms via CSV',
    description: 'Shopify, WooCommerce and Magento use different column names and required fields. Map the source export to the destination template before you import.',
    summary: 'Destination templates use different column names and required fields. Map the headers, keep the IDs, then validate the export before importing.',
    category: 'Migration',
    icon: '⇄',
    readTime: 8,
    published: '2026-12-07',
    updated: '2026-12-07',
    intro: 'A product migration is not a copy-and-paste. The same product is described with different column names, different option rules and different identity fields on every platform. Treat the move as a schema translation, not a file transfer.',
    sections: [
      {
        heading: 'Start from the destination template',
        body: [
          'Download the destination platform’s sample product CSV before you touch the source file. The template defines the column names, the required fields and the order the importer expects. Everything else is secondary.',
          'If you start by cleaning the source export, you will spend hours fixing columns that the destination does not use. Start with the target schema so the effort goes to the fields that matter.'
        ]
      },
      {
        heading: 'Map headers, not just values',
        body: [
          'Most migrations fail at the header row. “Product Name” becomes “Name” on WooCommerce or “Title” on Shopify; “SKU” stays similar; “Regular price” may be split into “Price” and “Compare At Price”. Map each source header to exactly one destination header and leave the rest out.',
          'Automatic suggestions are a useful starting point, but review every mapping manually. A column called “Category” on the source may map to a product type, a collection or a taxonomy term depending on the destination.'
        ]
      },
      {
        heading: 'Protect the identity fields',
        body: [
          'The identity field — SKU, handle or external ID — must be unique and stable across the migration. If you regenerate handles from product titles, two similar titles can collide. If you change SKUs, inventory and order history will no longer match.',
          'Keep the original identifier in the destination file even when the platform also creates its own ID. It makes the next migration and any reconciliation much easier.'
        ]
      },
      {
        heading: 'Validate the destination file',
        body: [
          'After mapping, run the destination-specific validator. It checks the required fields for that platform, duplicate identifiers, numeric prices and image URLs, and produces a corrected file in the destination column order.',
          'Do a small pilot import with five to ten products first. Confirm that variants, images and categories arrive as expected before you import the full catalogue.'
        ]
      }
    ],
    faqs: [
      {
        q: 'Can I migrate variants between platforms automatically?',
        a: 'Variants are the hardest part because each platform models options differently. Map the option names and values explicitly, and test a product with two options before importing the whole catalogue.'
      },
      {
        q: 'Should I keep the old product IDs?',
        a: 'Yes, keep them in a dedicated column even if the destination generates its own ID. They are essential for reconciliation and for the next migration.'
      },
      {
        q: 'What about product images?',
        a: 'Most platforms import images by absolute https URL. Make sure every URL is publicly reachable and does not require a login, or the importer will skip the image without failing the row.'
      }
    ],
    tool: { label: 'Map columns to a template', path: '/column-mapper' },
    related: ['shopify-invalid-variant-error', 'five-csv-errors-that-break-imports']
  },
  {
    slug: 'hubspot-contact-import-checklist',
    title: 'HubSpot contact import checklist',
    shortTitle: 'HubSpot import checklist',
    seoTitle: 'HubSpot Contact Import CSV Checklist',
    description: 'Email is the identity field in HubSpot. Validate email format, remove duplicates inside the file and clean names before the contact importer runs.',
    summary: 'Email is the identity field. Validate its format, remove duplicates inside the file and clean names before the contact importer runs.',
    category: 'CRM',
    icon: 'H',
    readTime: 5,
    published: '2026-12-07',
    updated: '2026-12-07',
    intro: 'HubSpot matches contacts on email. A single malformed or duplicated address can create a new contact, merge two records or reject the row. This checklist catches the issues that the importer reports only after the upload.',
    sections: [
      {
        heading: '1. Make email the first column you check',
        body: [
          'Every row needs a valid email. Trim whitespace, convert the address to lowercase and reject anything without an @ sign and a valid domain. Watch for trailing punctuation, spaces inside the address and addresses copied from a mail client with angle brackets.',
          'Decide how to handle rows without an email. HubSpot can import them, but without email the contact cannot be matched and may be created as a duplicate. For most migrations, remove or quarantine those rows first.'
        ]
      },
      {
        heading: '2. Remove duplicates inside the file',
        body: [
          'HubSpot deduplicates against existing records, but duplicates inside the same file are still a problem. Two rows with the same email can overwrite each other or create an ambiguous update.',
          'Normalise the email column before comparing. “Name@Example.com” and “name@example.com” are the same address to HubSpot. Keep the row with the most complete data and remove the rest.'
        ]
      },
      {
        heading: '3. Clean names, companies and phone numbers',
        body: [
          'Remove leading and trailing spaces, collapse double spaces and repair mojibake such as “JosÃ©” before the import. HubSpot stores the values as text, so a hidden space becomes part of the contact’s name.',
          'Phone numbers should include a country code when possible. Decide on one format and apply it consistently; HubSpot’s phone property does not validate the format for you.'
        ]
      },
      {
        heading: '4. Match the property names',
        body: [
          'Use the internal property names that exist in your HubSpot portal. A column called “First name” maps to the property “firstname”, not to a custom property with a similar label. Download the contact import template from HubSpot and use its headers as the source of truth.',
          'Check custom properties separately. A property that exists in one portal may not exist in another, and the importer will reject or ignore the column.'
        ]
      }
    ],
    faqs: [
      {
        q: 'Does HubSpot require an email on every contact?',
        a: 'Email is not strictly required, but it is the main deduplication key. Contacts without an email are much harder to match and are more likely to be duplicated.'
      },
      {
        q: 'Can I update existing contacts with a CSV?',
        a: 'Yes, as long as the email or another unique property matches an existing record. Test the import with “create and update” disabled first to see what would change.'
      },
      {
        q: 'Why did some names import with strange characters?',
        a: 'The file was probably saved in a different encoding from the one HubSpot expects. Save as UTF-8 without BOM and repair any mojibake before uploading.'
      }
    ],
    tool: { label: 'Validate a HubSpot CSV', path: '/hubspot-csv-validator' },
    related: ['five-csv-errors-that-break-imports', 'fix-cafe-mojibake-csv-encoding']
  }
];

export const GUIDES_FAQ: GuideFaq[] = [
  {
    q: 'Is my file uploaded to a server?',
    a: 'Yes. Single-file tools send the file text to the ImportGuard API over HTTPS for validation and return the result immediately; the request is not stored. Bulk job files are stored temporarily and deleted automatically after 24 hours. No file contents are sent to a third party.'
  },
  {
    q: 'Which platforms are supported?',
    a: 'Shopify, WooCommerce, HubSpot, Salesforce and Magento have destination profiles, plus a generic profile for any other CSV.'
  },
  {
    q: 'Does it support Excel files?',
    a: 'The validator accepts CSV, TSV and TXT text. Save an XLSX sheet as CSV first, then run it through the validator.'
  },
  {
    q: 'What does the readiness score mean?',
    a: 'It is 100% minus the share of rows with at least one error, rounded. A file with 0 errors scores 100%. Warnings do not reduce the score.'
  },
  {
    q: 'Do you store my data?',
    a: 'Single-file requests are validated in memory and are not persisted. Bulk job files are stored temporarily and removed by the cleanup process after 24 hours.'
  }
];

export function guideBySlug(slug: string | null | undefined): GuideArticle | undefined {
  return GUIDES.find(guide => guide.slug === slug);
}
