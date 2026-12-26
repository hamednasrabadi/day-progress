# Sign-in with a code by email

The app (`app/account.tsx`) asks Supabase to send an email (`signInWithOtp`) and checks the six digits (`verifyOtp`). There is no password.
Google and a code lead to the same account when the address is the same: Supabase joins them by the verified address.

## What Supabase needs first

Until this is done, Supabase's own mailer is used. It writes only to members of the Supabase organization, a few times an hour, and its text
cannot be changed on the Free plan (projects made after 3 June 2026): **the email then has a link and no code.** Opened on the phone, the link signs in too.

1. **A sender.** *Authentication > Emails > SMTP Settings > Enable custom SMTP.* With a Gmail address: host `smtp.gmail.com`, port `465`,
   username the full address, password an *app password* ([myaccount.google.com/apppasswords](https://myaccount.google.com/apppasswords); the account needs
   2-step verification for it), sender the same address, name `Dawn`. Gmail stops at about 500 emails a day. The app password belongs in Supabase only.
2. **The text.** *Authentication > Emails > Templates*: put [supabase/templates/code.html](../supabase/templates/code.html) in both **Confirm sign up** (new addresses)
   and **Magic link or OTP** (known ones). Subject: `{{ .Token }} کد ورود Dawn`. No link in it: some mail apps open links by themselves, which would use up the code.
3. **The limit.** *Authentication > Rate Limits*: emails per hour, 30 after step 1.

Code length 6 and lifetime one hour are Supabase's defaults (*Sign In / Providers > Email*); the length is `CODE_LENGTH` in the app.
