# Cheedi Daana

A phone-first, offline app for refining whole wheat bread. Data stays in IndexedDB on the device; there is no server or login.

- `npm run dev`: develop (offline mode is off here)
- `npm test`: scaling, method, comparison and unit tests
- `npm run build`: static site in `out/`, including the offline service worker
- `npm start`: serve `out/` locally

Host `out/` at the root of any HTTPS domain. `vercel.json` already configures Vercel. Data belongs to the address it was
created on, so use Settings > Download everything, then Restore, to move it if the address changes.

`lib/calc.ts` holds the baking maths, `lib/store.ts` the storage, `components/` the screens. Amounts are stored in grams,
temperatures in °C, lengths in cm and durations in minutes; units are converted only for display.
# cheedi_dana
