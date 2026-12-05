# Namaste Studio Bookings

The studio's booking desk, as a Next.js app with its own backend: admin booking
form, client payment page, all-bookings views, settings and prices, and sign-in
for the team — plus the studio's public front page.

## Three doors on one deployment

| Path | Who opens it |
|---|---|
| `/` | Anyone. The studio's one-screen front page: name, photos, address, phone, WhatsApp. |
| `/b/<link>` | One client, from the WhatsApp message we send them. Their own booking and payment page. |
| `/xyz` | The team. The booking desk. Nothing anywhere else on the site links to it. |

A client never sees `/xyz`: their link is a separate address, and the page they
open never mentions the desk. To move the desk somewhere else, rename the
`src/app/xyz` folder and set `NEXT_PUBLIC_ADMIN_PATH` to the new path.

### Client links cannot be guessed

A client's link is the booking number plus ten random characters:

```
https://www.namasteproductionstudio.com/b/NPS-251210-01-k7f3p9qx
```

The booking numbers run in order, so the token is what stops someone trying a
neighbouring number and seeing another client's name, mobile and amounts. The
token is made when the booking is saved and never changes.

---

## What runs where

| Part | Where it runs |
|---|---|
| All screens and the API | One Vercel deployment (Next.js route handlers) |
| Bookings, payments, settings, accounts | Neon Postgres |
| Payment screenshots | Cloudinary, deleted once a payment is verified |
| WhatsApp messages | `wa.me` links opened on the staff phone — no API, no cost |

## First setup

```
npm install
```

1. **Database.** Create a Neon project, copy the pooled connection string and
   put it in `.env.local` as `DATABASE_URL`.
2. **Screenshot storage.** Create a Cloudinary account and copy the cloud name,
   API key and API secret into `.env.local`.
3. **Create the tables:**
   ```
   npm run db:migrate
   ```
   Safe to run again at any time; it only creates what is missing.
4. **Create the first super admin.** Set `SEED_SUPER_ADMIN_NAME`,
   `SEED_SUPER_ADMIN_EMAIL` and `SEED_SUPER_ADMIN_PASSWORD` (at least 10
   characters) in `.env.local`, then:
   ```
   npm run db:seed
   ```
   Blank the password in `.env.local` afterwards. From then on, everyone else
   is added from inside the app, on **People with access**.
5. **Run it:**
   ```
   npm run dev
   ```
   The front page is <http://localhost:3000/> and the desk is
   <http://localhost:3000/xyz/login>.

`.env.example` lists every variable with a note on what it is for. `.env.local`
is git-ignored and is where the real keys go — never put a real key in
`.env.example`, which is committed.

## The two roles

Both roles run the booking desk: new bookings, edits, verifying payments,
recording cash, prices, add-ons, promo codes, data delivery.

| | Admin | Super admin |
|---|---|---|
| Everything on the booking desk | yes | yes |
| Change the UPI IDs and the names on the QR | **no** | yes |
| Add people, switch access off, set passwords | **no** | yes |

The UPI fields are locked in the browser *and* ignored by the server for an
admin, so the payment accounts cannot be changed by anyone but a super admin.

### Two ways in

| | How they sign in |
|---|---|
| Admin | The email and password their super admin set. |
| Super admin | Their email, then the six-digit code that lands in their inbox. **No password at all.** |

A super admin has no password sign-in. Typing the right password into the
password form gets the same refusal as the wrong one, so the screen never says
which addresses are super admin accounts. The sign-in screen offers the code by
default, with a link for staff who were given a password.

The code lasts ten minutes, dies the moment it is used, allows five wrong
guesses and can be re-sent three times. It is stored bcrypt-hashed, like a
password. Asking twice inside 45 seconds sends one email, not two.

Typing an address that cannot sign in looks exactly like typing one that can —
same reply, same screen — and no email goes out. The code simply never arrives.

If no mailbox is configured the code cannot be sent, so a super admin falls back
to their password: a missing key can never lock the studio out of its own desk.
That is also why `npm run db:seed` still asks for a password.

### Setting up the mailbox

Plain SMTP — any mailbox will do, and no DNS records are involved. For a Gmail
account: turn on 2-Step Verification, then Google Account -> Security -> App
passwords, and make one. Put the 16 characters in `SMTP_PASSWORD`.

```
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=the.studio@gmail.com
SMTP_PASSWORD=the 16-character app password
MAIL_FROM=the.studio@gmail.com
```

Most servers insist `MAIL_FROM` matches the mailbox you signed in with. Leave it
blank and it falls back to `SMTP_USER`, which is what Gmail wants.

Check it before relying on it — this sends one real message:

```
npm run mail:test                      # to SEED_SUPER_ADMIN_EMAIL
npm run mail:test -- you@example.com   # or to an address you name
```

These five go in Vercel's environment variables too. They are read when the app
runs, not when it is built, so a change takes effect on the next request — no
rebuild needed, unlike the `NEXT_PUBLIC_` ones.

### Giving someone access

On **People with access**, a super admin fills in the name, email and a first
password (**Suggest** writes a readable one), then presses **Add person**. The
sign-in details appear once, in a panel with the exact message to send and a
**Copy the message** button — the password is hashed in the database and cannot
be read again. If it is lost, **Set password** makes a new one.

There is no automatic email: the super admin sends the details themselves, over
WhatsApp or email. Adding one needs an email provider account and an API key.

## Payment screenshots

A client's screenshot is shrunk to about 520px on their phone before it is
uploaded, so each one is roughly 100 KB. Once the studio has checked the money
arrived, **Delete screenshot** on the payment removes it from Cloudinary for
good — CDN copies included — and keeps the payment record. Removing a payment
deletes its screenshot too. That is what keeps the free tier comfortable.

## Deploying to Vercel

One deployment carries the screens and the API together. There is no separate
backend to host.

1. Push this folder to GitHub and import it in Vercel.
2. Add these environment variables in the Vercel project (Production and Preview):
   `DATABASE_URL`, `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`,
   `CLOUDINARY_API_SECRET`, `CLOUDINARY_FOLDER`,
   `NEXT_PUBLIC_ADMIN_PATH=/xyz`,
   `NEXT_PUBLIC_SITE_URL=https://www.namasteproductionstudio.com`.
3. Deploy, then run `npm run db:migrate` and `npm run db:seed` once against the
   production database (from your machine, with the production `DATABASE_URL`).

`NEXT_PUBLIC_SITE_URL` is the site root, with no path — every client link in a
WhatsApp message is built from it, as `<site>/b/<link>`. Use the host the site
actually settles on: `namasteproductionstudio.com` redirects to the `www` form,
so the `www` one is the right value. Getting it wrong sends clients to a page
that does not exist.

It is read when the app is **built**, not when it runs, so changing it in Vercel
does nothing to the live site until you redeploy.

Note: Vercel's Hobby plan is for non-commercial use, so a live booking desk
belongs on a paid plan.

## The code

```
src/lib/        the logic, shared by the browser and the server
  types.ts        shapes
  format.ts       rupees, dates, times
  money.ts        calc(): service, add-ons, editing, travel, discount, promo,
                  GST, full and half; payments and what counts as received
  defaults.ts     the price list a fresh install starts with
  wa.ts           the three WhatsApp messages
  render.ts       order lines, day strips, table, calendar, day schedule
  validate.ts     checks a booking sent from a browser
  settings-validate.ts  checks the settings form, and gates the UPI fields
  public-view.ts  exactly what a client's own page is allowed to see
  repo.ts         every database read and write, and the link token
  auth.ts         sessions and the two roles
  login-code.ts   the six-digit code: making, hashing, sending
  mail.ts         one short email over SMTP, and nothing else
  cloudinary.ts   upload and delete a screenshot
  db.ts, site.ts, client.ts, api.ts

src/app/
  page.tsx            the studio's public front page
  xyz/                the booking desk, and xyz/login
  b/[link]/           the client's own booking page, opened from WhatsApp
  api/                bookings, payments, settings, admins, auth (start and
                      code for a super admin, login for an admin), and public/
                      for the client page (which only ever knows the link)

src/components/ the screens
public/photos/  the three photos on the front page
legacy/         the original single-file preview, kept for reference
db/schema.sql   the tables
scripts/        db:migrate, db:seed and mail:test
```

The pricing, slot-conflict and payment rules were ported from the preview and
checked against it over 4000 generated bookings, with no difference in any
amount, status or conflict.

## Worth knowing

- Payments are only counted as received once a staff member verifies them.
- A super admin's sign-in code goes to the address on their account, and it is
  the only way in, so that address has to be one they can always read. Change
  it and the codes follow it.
- Two staff members cannot double-book a slot: the overlap is re-checked on the
  server when the booking is saved, not only in the browser.
- The front page reads the studio name, address, phone and map link from
  **Settings and prices**, so changing them there changes the front page too.
- The front page is the only page search engines are allowed to index.
