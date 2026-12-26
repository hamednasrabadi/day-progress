# Sign-in with a code by email

The app (`components/Account.tsx`, inside the profile sheet) asks Supabase to send an email (`signInWithOtp`) and checks the six digits (`verifyOtp`). There is no password.
Google and a code lead to the same account when the address is the same: Supabase joins them by the verified address.

## How Supabase is set up

**Done on 26 Dec 2026** in the project `vfechzdkkhektcmammkh`, and checked with real emails: a new address and a known one both get six digits and no link.

1. **The sender.** *Authentication > Emails > SMTP Settings*: custom SMTP through `contact.hamednasrabadi@gmail.com` (`smtp.gmail.com`, name `Dawn`) with an
   *app password* ([myaccount.google.com/apppasswords](https://myaccount.google.com/apppasswords)). It is kept in Supabase only. Changing that Google account's password
   cancels it, and then no code goes out until a new one is saved here.
2. **The text.** *Authentication > Emails*: [supabase/templates/code.html](../supabase/templates/code.html) in both **Confirm sign up** (new addresses)
   and **Magic link or OTP** (known ones). Subject: `{{ .Token }} کد ورود Dawn`. No link in it: some mail apps open links by themselves, which would use up the code.
   A saved change can take several minutes to show up in the emails.
3. **The code.** *Sign In / Providers > Email*: **Email OTP length 6**. It was 8 at first, which the app cannot take: `CODE_LENGTH` in `lib/emailCode.ts` has to match. It works for 3600 seconds, which is the "one hour" in the text.
4. **The limits.** *Authentication > Rate Limits*: 100 emails an hour, one a minute to the same address. Gmail itself stops at about 500 a day.

Without a custom sender Supabase writes only to members of the organization, twice an hour, and on the Free plan its text (a link, no code) cannot be changed.
