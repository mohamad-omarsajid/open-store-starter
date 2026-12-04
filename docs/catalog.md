# 5. Products and catalogue

Add and edit products, keep stock right, and organise the shop with categories, departments and
ranges. Everything is in the **Catalog** group of the admin sidebar.

**On this page:** [How the catalogue is organised](#how-the-catalogue-is-organised) · [Products list](#products-list) ·
[Adding or editing a product](#adding-or-editing-a-product) · [Bulk edit](#bulk-edit) · [CSV import and export](#csv-import-and-export) ·
[Inventory](#inventory) · [Categories, departments and ranges](#categories-departments-and-ranges)

---

## How the catalogue is organised

| Group          | What it is                                                  | Example                             | Shoppers see it as                                           |
| -------------- | ----------------------------------------------------------- | ----------------------------------- | ------------------------------------------------------------ |
| **Category**   | What kind of item it is. Each product has one               | T-Shirts, Jeans, Dresses            | A filter, and a tile on the home page                        |
| **Department** | Who or what it's for. A product can be in several           | Men, Women, Juniors                 | Big photo tiles on the home page, the header links, a filter |
| **Range**      | A collection that cuts across categories                    | New in, Essentials, Limited edition | A filter                                                     |
| **Variant**    | One version of a product, with its own price, SKU and stock | Size S, M, L                        | The size buttons on the product page                         |

---

## Products list

**Catalog → Products** lists your products with their variants, price, whether they're featured, and
stock (with **Sold out** and **Low** badges).

<p align="center">
  <img src="images/admin-products.jpg" alt="The Products list with search, filters, bulk selection and stock badges" width="820">
</p>

- **Search** by name, brand or SKU.
- **Low stock only** and **Featured only** narrow the list.
- **New product**, **Export CSV** and **Import CSV** are at the top.
- Tick rows to [edit prices or stock in bulk](#bulk-edit).

---

## Adding or editing a product

Press **New product**, or **Edit** on a row.

<p align="center">
  <img src="images/admin-product-edit.jpg" alt="The product form with Basics, Photos, Pricing and sizes, SEO and Status panels" width="820">
</p>

**Basics**

| Field             | Notes                                                             |
| ----------------- | ----------------------------------------------------------------- |
| **Name**          | The product's name. For a new product, the web address follows it |
| **Brand**         | Starts as your store name                                         |
| **Category**      | One category                                                      |
| **Short summary** | Shown on product cards, and used in search results                |
| **Description**   | The full text on the product page                                 |

**Photos**: **Main photo** (with **Alt text**, required), and an optional **Hover photo**, shown when a
shopper points at the product card on a computer.

**Pricing and variants**

- **What do the choices differ by?** For example _Size_. Leave empty if there is only one version.
- Each variant has: **SKU** (unique), **Price**, **Was** (an older, higher price, shown crossed out to
  mark a sale), **Stock**, and **Low at** (the stock level that counts as running low; 5 by default).
- **+ Add size** (or whatever you named the choice) adds a variant; **Remove** takes one away. Removed
  variants are archived, so past orders still show them.
- Prices include VAT when [tax](shipping-tax-payments.md#tax) is set to _Including tax_.

**SEO**: a **Preview in Google**, the **URL slug** (the product's web address; changing it breaks old
links), **SEO title**, **SEO description** and **SEO keywords**. Empty fields use the name and summary.

**Status**

| Status       | Meaning                                       |
| ------------ | --------------------------------------------- |
| **Draft**    | Hidden from the shop. New products start here |
| **Active**   | Shoppers can find and buy it                  |
| **Archived** | Hidden. Past orders and reports keep it       |

- **Featured**: shows the product in the home page's _Featured products_ section (when that section is
  switched on).
- **View on store** opens an Active product in the shop.
- Press **Create product** or **Save product**.

> [!NOTE]
> Departments, ranges, tags, search keywords, product details and weight are set with
> [CSV import](#csv-import-and-export). Export your products, edit those columns, and import the file back.

---

## Bulk edit

Tick products in the list. A panel opens: **Bulk edit N products**.

- **Price**: leave as is, **Set to** an amount, **Raise by %** or **Lower by %**.
- **Stock**: leave as is, **Set to** a number, or **Add or remove** units (stock never goes below 0).

It shows how many variants will change before you press **Apply**. Stock changes are recorded in the
stock history.

---

## CSV import and export

Edit many products at once in a spreadsheet (Excel, Google Sheets, Numbers).

**Export CSV** downloads `products.csv`, one row per variant.

| Column                                                                                        | Meaning                                                                                                                    |
| --------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `slug`                                                                                        | The product's web address. Rows with the same slug are one product                                                         |
| `name`, `brand`, `category`, `status`, `featured`                                             | As in the form. `category` is the category's id; `status` is `active`, `draft` or `archived`; `featured` is `yes` or empty |
| `option_name`                                                                                 | What variants differ by, for example `Size`                                                                                |
| `summary`, `description`, `details`                                                           | Texts                                                                                                                      |
| `tags`, `keywords`                                                                            | Search words, separated by `\|`                                                                                            |
| `attributes`                                                                                  | Departments and ranges, for example `audience:men\|stage:new-in`                                                           |
| `seo_title`, `seo_description`, `seo_keywords`                                                | SEO                                                                                                                        |
| `image_url`, `image_alt`                                                                      | The main photo                                                                                                             |
| `variant_label`, `sku`, `price`, `compare_at`, `stock`, `low_stock_threshold`, `weight_grams` | One variant                                                                                                                |

**Import CSV** (files up to 2 MB):

1. Choose the file. It is **checked first, without saving**: you see how many products would be
   updated and created, and any rows with errors.
2. Fix any errors and **Check again**, or press **Import now**.

How rows are matched:

- A `slug` that already exists **updates** that product; a new slug **creates** one (as a Draft unless
  `status` says otherwise).
- Variants are matched by `sku`.

> [!WARNING]
> Import replaces each product in the file completely. Variants missing from the file are archived, the
> photo is replaced by `image_url` (an empty cell removes it), and an empty `attributes` cell clears the
> product's departments and ranges. Start from a fresh export so nothing is lost.

---

## Inventory

**Catalog → Inventory** shows every variant's stock in one list, lowest first. Use it after a delivery
or a stock count.

- **Search** by product name or SKU; **Low stock only** shows what needs reordering.
- **Adjust** a variant:
  - **Add or remove** units, or **Set to a count**.
  - **Reason**: _Restock (delivery in)_, _Return to stock_, or _Adjustment (damage, recount)_. An
    adjustment needs a note.
  - It shows _"Stock goes from X to Y"_ before you press **Save stock change**.
- Change a variant's **Low-stock level** with **Save level**.
- **History** lists every stock change, newest first: sales, cancellations, restocks, adjustments, CSV
  imports and returns, with who made each change and the stock after.

Stock is also updated automatically: it goes down when an order is placed, and back up when an order
is cancelled or fully refunded with _put the items back in stock_ ticked.

---

## Categories, departments and ranges

**Catalog → Categories**, **Departments** and **Ranges** work the same way.

| Field                                      | Categories | Departments | Ranges |
| ------------------------------------------ | ---------- | ----------- | ------ |
| **Name**                                   | ✓          | ✓           | ✓      |
| **Web address** (fixed after creation)     | ✓          | ✓           | ✓      |
| **Photo** (for the home page tiles)        | ✓          | ✓           | –      |
| **Short description** and **SEO keywords** | ✓          | –           | –      |

- **Order**: move items with **↑ ↓**, then **Save order**. The home page tiles and the filters follow it.
- **Delete**: only when no product uses the item. Otherwise the admin tells you how many products use it.
- **Renaming the group**: Departments and Ranges have a field **What shoppers see this called**. For
  example, rename "Departments" to "Collections".

---

[← 4. Editing the website](editing-the-website.md) · [Documentation home](README.md) · Next: [6. Orders and customers →](orders-and-customers.md)
