export const SAMPLES: Record<string, string> = {
  generic:
    'product_id,product_name,email,price,quantity,image_url,created_on\n' +
    'P1001,Blue Widget,buyer@example.com,19.99,12,https://example.com/blue.jpg,2026-01-05\n' +
    'P1001,Red Widget,not-an-email,$24.50,five,example.com/red.jpg,05/06/2026\n' +
    'P1003, Green Widget ,another@example.com,0,,https://example.com/green.jpg,13/02/2026\n',
  shopify:
    'Title,Handle,Body HTML,Vendor,Product Category,Type,Tags,Published,Option1 Name,Option1 Value,Variant SKU,Variant Price,Variant Inventory Qty,Image Src\n' +
    'Blue Widget,blue-widget,"<p>Blue</p>",Acme,Home & Garden,Widgets,"blue, sale",TRUE,Color,Blue,SKU-001,19.99,12,https://example.com/blue.jpg\n' +
    ',red-widget,"<p>Red</p>",Acme,Home & Garden,Widgets,red,TRUE,Color,Red,SKU-001,$24.50,five,example.com/red.jpg\n' +
    'Green Widget,green-widget,,Acme,Home & Garden,,green,FALSE,Size,M,SKU-003,0,,https://example.com/green.jpg\n',
  woocommerce:
    'Name,SKU,Regular price,Stock,Category,Published,Images\n' +
    'Blue Widget,W-001,19.99,12,Widgets,1,https://example.com/blue.jpg\n' +
    'Red Widget,W-002,$24.50,five,Widgets,1,example.com/red.jpg\n' +
    ',W-003,0,,Widgets,0,https://example.com/green.jpg\n',
  hubspot:
    'Email,First Name,Last Name,Phone,Company\n' +
    'ana@example.com,Ana,Khan,+92 300 1234567,Acme\n' +
    'not-an-email,,Ali,3004567890,\n' +
    ',a@example.com, Sara ,0551234567,Acme\n',
  salesforce:
    'Last Name,Company,Email,Phone,Title\n' +
    'Khan,Acme,khan@example.com,+92 300 1234567,Manager\n' +
    ',Acme,not-an-email,3004567890,Owner\n' +
    'Ali,,ali@example.com,0551234567,\n',
  magento:
    'sku,name,price,qty,product_type,attribute_set_code,image_url\n' +
    'M-001,Blue Widget,19.99,12,simple,Default,https://example.com/blue.jpg\n' +
    'M-001,Red Widget,$24.50,five,simple,Default,example.com/red.jpg\n' +
    ',Green Widget,0,,simple,,\n'
};

export const TYPES_SAMPLE =
  'id,price,quantity,ordered_on,active,email\n' +
  '1,19.99,12,2026-01-05,true,buyer@example.com\n' +
  '2,$24.50,five,05/06/2026,false,not-an-email\n' +
  '3, 30.00 ,7,13/02/2026,yes,third@example.com\n';

export const ENCODING_SAMPLE =
  '\uFEFFproduct,name,note,price\n' +
  'P1,CafÃ© Special,"  sweet  ",4.50\n' +
  'P2,CrÃ¨me BrÃ»lÃ©e,rich,5.00\n\n' +
  'P3,NAME,FIX ME,7.25\n';
