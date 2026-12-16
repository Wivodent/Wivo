# Testing the phone app on a real phone

The phone app, against the **test copy**, on your own iPhone. It runs from this
folder on this computer: nothing is pushed or published.

## Steps

1. Put the iPhone on the same network as this computer: the same router. The
   computer may be on a cable and the phone on that router's Wi-Fi. A guest
   Wi-Fi usually does not work.
2. In the Wivo folder, run:

   ```
   npm run phone:test
   ```

   It prints a QR code and an address like `http://192.168.1.123:5174`.
3. The first time, Windows may ask whether Node.js may accept connections.
   Allow it on **private networks**.
4. Point the iPhone's camera at the QR code and tap the link. Or type the
   address into Safari.
5. Sign in with your test copy account and the code from your authenticator.
6. Change code and save: the page on the phone updates by itself.
7. Press **Ctrl+C** in the terminal when you are done.

The test copy holds real data (CLAUDE.md). What you change on the phone is
changed in the test copy.

## If it does not open

- **Safari keeps loading.** Check that the phone is on the same router and that
  mobile data is not being used instead. Turn a VPN off, on either device.
- **Still nothing.** Windows Defender Firewall → Allow an app through firewall
  → Node.js → tick Private. The network must be set to Private in Windows.
- **The computer has several addresses.** The command prints the others under
  "If that does not open".
- **The address changed.** The router can give the computer a new one: run the
  command again and scan the new code.
- **The QR code is cut off.** Make the terminal window taller and run it again.

## What this cannot test

The page is plain `http` on the local network, and iOS keeps some things for
`https`:

- the in-app camera view (choosing or taking a photo through the file button
  works);
- push notifications;
- installing to the Home Screen as the real app, and the service worker;
- copying to the clipboard.

Uploads do work: the test server fills in the two crypto functions Safari
leaves out over `http` (src/renderer/src/dev/lanCrypto.ts). No build contains
that.

## How it is made

`npm run phone:test` (scripts/phone-test.mjs) starts the same server as
`npm run mobile:test` and adds the address and the QR code. Test mode reads
`config/test-copy.env` and no other env file, refuses any other Supabase
project, and cannot be built.
