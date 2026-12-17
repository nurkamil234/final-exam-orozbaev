# BazarBaa

BazarBaa is a small website where people share what they paid for meat and dairy at the bazaar.
The site counts the price per kilogram, shows the average price of every product and tells which bazaar is the cheapest.

Final exam project in programming. **Student: Adil Orozbaev.**

Built with plain HTML, CSS and JavaScript — no React, no Vite, no build step. It works as a static site on GitHub Pages.

## Files

| File | What is inside |
| --- | --- |
| `index.html` | Page structure |
| `style.css` | Pastel School design (soft purple and pink), mobile 375px and laptop |
| `logic.js` | Business logic only: calculations and checks, no HTML |
| `app.js` | Interface: form, lists, states, Supabase connection |
| `README.md` | This description |

## Features

- Form to add a price: Product, Category (Meat/Dairy), Bazaar, Weight (kg), Total price (KGS).
- Price per kilogram is calculated automatically while you type.
- List of all published prices, newest first, with a category filter and search.
- Average price per kg for every product.
- Cheapest bazaar for every product.
- Red **Too expensive** warning for prices far above the average.
- Loading, empty, error and success states.
- Demo data when the database is not connected yet (new demo prices are kept in the browser).
- Works on a 375px phone and on a laptop.

## Business rules

All rules are in `logic.js`.

1. `price_per_kg = total / weight`, rounded to 2 decimals.
2. Weight must be greater than zero. Otherwise an error is shown and nothing is saved.
3. Total price must be greater than zero. Otherwise an error is shown and nothing is saved.
4. Product and Bazaar are required (max 60 characters). Category must be `Meat` or `Dairy`.
5. Average price of a product = average of `price_per_kg` of all its prices. Product names are compared without case (`Beef` = `beef`).
6. Cheapest bazaar of a product = the bazaar with the lowest average `price_per_kg` for this product.
7. If `price_per_kg > average * 1.3` (more than 30% above the average), the price gets the red warning **Too expensive**.

## How to run

Open `index.html` in a browser. No installation is needed.

### GitHub Pages

1. Create a repository and upload the five files to its root.
2. Open **Settings → Pages**.
3. Source: **Deploy from a branch**, branch `main`, folder `/ (root)`. Save.
4. The site opens at `https://<username>.github.io/<repository>/`.

## Supabase

Without settings the site works in demo mode. To connect the real database:

1. Create a project at supabase.com.
2. Open **SQL Editor** and run the SQL below.
3. Open **Project Settings → API** and copy the **Project URL** and the **anon / publishable** key.
4. Paste them at the top of `app.js`:

```js
var SUPABASE_URL = "https://YOUR-PROJECT.supabase.co";
var SUPABASE_ANON_KEY = "YOUR-PUBLIC-ANON-KEY";
```

Use only the public anon / publishable key. **Never use the `service_role` key** — it gives full access to the database and must not be placed in a website. The app checks the key and refuses to work with a `service_role` key.

### SQL

```sql
create table public.prices (
  id uuid primary key default gen_random_uuid(),
  product text not null check (char_length(product) between 1 and 60),
  category text not null check (category in ('Meat', 'Dairy')),
  bazaar text not null check (char_length(bazaar) between 1 and 60),
  weight numeric not null check (weight > 0),
  total numeric not null check (total > 0),
  price_per_kg numeric not null check (price_per_kg > 0),
  created_at timestamptz not null default now()
);

grant select, insert on public.prices to anon, authenticated;

alter table public.prices enable row level security;

create policy "Anyone can read prices"
  on public.prices for select
  to anon, authenticated
  using (true);

create policy "Anyone can add a valid price"
  on public.prices for insert
  to anon, authenticated
  with check (
    weight > 0
    and total > 0
    and price_per_kg = round(total / weight, 2)
  );
```

The table can only be read and added to. Nobody can change or delete prices with the public key.

## AI Log

**Prompt 1.** "Create a complete responsive website BazarBaa for my final programming exam. Use plain HTML, CSS and JavaScript without React, Vite or bundlers. The project must work as a static site on GitHub Pages."

**Prompt 2.** "Put all calculations and checks into a separate file logic.js. Only functions, no HTML and no display code. Weight and total price must be greater than zero, otherwise show an error and do not save."

**Prompt 3.** "Prepare the Supabase connection with the table prices (id, product, category, bazaar, weight, total, price_per_kg, created_at). Use only the public anon/publishable key, never the service_role key. Add demo data if the database is not connected."

**AI mistake.** The AI builder first wanted to make the site as a React (TanStack Start) app, although the task said plain HTML, CSS and JavaScript without React and bundlers. I chose the plain-files option, and the AI then made `index.html`, `style.css`, `app.js` and `logic.js` without any framework.
