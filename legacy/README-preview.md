# Namaste Studio Bookings

Booking desk for Namaste Production Studio: admin booking form, client payment page, all-bookings views and settings.

## Files

| File | What it is |
|---|---|
| `index.html` | All screens and styles: New booking, Client page, All bookings, Settings and prices, booking details panel |
| `app.js` | All the logic (prices, slots, payments, verification, WhatsApp messages, tables, calendar, settings) |
| `logo.svg` | Full logo (elephants + "namaste production studio"), vector |
| `mark.svg` | Elephant mark only, used in the header |

The QR codes use the open-source `qrcode-generator` library (v1.4.4), loaded from `cdn.jsdelivr.net`. Fonts (Jost, Inter) load from Google Fonts. Both need an internet connection.

## How to open it

Unzip the folder and open `index.html` in Chrome, Edge or Safari. Keep all four files in the same folder.

## Important: this is the preview version

- Bookings, payments, screenshots and settings are saved in **this browser only** (localStorage). Another computer or phone won't see them, and clearing browser data deletes them.
- The client link in WhatsApp messages (`https://your-booking-site/b/...`) is a placeholder. It becomes real once the system is hosted with a backend (Google Sheets + Drive, or a website with a database).
- "Reset preview data" in Settings puts back the sample bookings and default prices.

## How app.js is organised

Sections are marked with `/* ---------- name ---------- */`:

1. **helpers**: formatting (₹, dates, times), storage
2. **settings and price list**: default prices, UPI IDs, full-payment discount, promo codes, and upgrades of older saved settings
3. **money**: `calc()` works out service amount, add-ons, editing, travel, discount, promo, GST, final total, full and half amounts. Payments are a list per booking; only *verified* payments count as received.
4. **bookings**: sample data, time-slot conflict checks (`occ`, `free`), booking IDs
5. **date picker**
6. **shared renderers**: order lines, day view, WhatsApp messages (booking link, remaining amount, confirmation with the Drive note)
7. **new booking form**: also used to edit a booking
8. **client page**: promo code, full/half payment, QR, screenshot upload, "receipt received" and "confirmed" states
9. **all bookings**: period filter, totals, table (with column chooser and grouped Received header), calendar, day schedule, booking details panel (verify, record cash or bank payment, data delivery)
10. **settings**: price tables, add/remove rows, promo codes, full-payment discount exceptions
11. **views / start**: tab switching and first load

## Payment accounts

- Without GST: `akashkathrotiya2002-2@okaxis` (Namaste Production Studio)
- With GST: `upsuremedia@aubank` (Upsure Media)

Both can be changed in Settings and prices.
