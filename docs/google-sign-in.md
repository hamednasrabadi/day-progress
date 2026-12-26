# Google sign-in: what has to be registered

The code is in `lib/googleSignIn.ts` and `components/Account.tsx`. The button appears on Android once a build has
`EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`. Nothing below is secret except the web client's secret, which only Supabase gets.

**Registered on 26 Dec 2026** in the project `Dawn` (`dawn-518913`), account `contact.hamednasrabadi@gmail.com`. The app is in *Testing*: only the listed test users can sign in. Publishing waits for a home page and a public privacy policy link on the Branding page.

## 1. Google Cloud Console

One project for all of it: [console.cloud.google.com](https://console.cloud.google.com).

1. **Google Auth Platform > Branding / Audience:** app name Dawn, audience *External*; home page and privacy policy link on Branding, then **Publish app**. While it is in *Testing*, only the listed test users can sign in. Email and profile need no review by Google.
2. **Clients > Create client > Web application**, name `Dawn Web (Supabase)`. Authorized redirect URI: `https://vfechzdkkhektcmammkh.supabase.co/auth/v1/callback`. Its client ID is the one the app and Supabase use. Google shows its secret only once.
3. **Clients > Create client > Android**, one per signing key. Package name for both: `com.the25thdecoy.progress`.

Web client: `278693616065-fi5h6b5rmignj81cgeaeoc1i54kqk1to.apps.googleusercontent.com`.

| Client | SHA-1 | Signs |
|---|---|---|
| `Dawn Android (EAS)` | `CB:02:D0:AF:8B:C4:AB:9D:35:00:48:20:92:50:7C:23:34:D6:CB:F6` | every EAS build so far, the APKs on Releases included |
| `Dawn Android (debug)` | `5E:8F:16:06:2E:A3:CD:2C:4A:0D:54:78:76:BA:A6:F3:8C:AB:F6:25` | `npx expo run:android` on a computer (the public React Native debug key) |

The app never uses the Android client IDs; they have to exist in the same project so Google knows the build. SHA-256 of the EAS key: `16:3E:B2:E4:FF:6F:EF:88:5C:54:70:46:9E:57:71:5A:CA:C6:2E:53:61:80:44:2A:89:3F:ED:33:2A:B0:53:23`.
If Dawn goes to Google Play, Play signs it again: add a third Android client with the SHA-1 from *Play Console > App integrity*.

## 2. Supabase

*Authentication > Sign In / Providers > Google*: turn it on. *Client IDs*: the **web** one first, then the Android ones, with commas between.
In that order: `278693616065-fi5h6b5rmignj81cgeaeoc1i54kqk1to.apps.googleusercontent.com`, `278693616065-b08fsvumq3ie6l0gm41brpf6fflg7d6d.apps.googleusercontent.com`, `278693616065-focvlebvo2ll3e8ru7lukas9mjs7uton.apps.googleusercontent.com`.
*Client Secret*: the web client's. It stays in Supabase; never put it in the app or the repo. *Skip nonce checks* stays off.

## 3. The build

It is in `build.base.env` in `eas.json`; `.env.local` needs it too for local runs. A change needs a new build:

```json
"EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID": "278693616065-fi5h6b5rmignj81cgeaeoc1i54kqk1to.apps.googleusercontent.com"
```

## When it does not work

- **"Not set up for this version"**: Google error 10 (package name or SHA-1 has no Android client in the same project, or the ID in the build is not the web one), or Supabase does not have the provider on with this client ID. New clients can take a few minutes to start working.
- **iPhone:** no button there. It needs an iOS client ID, its `iosUrlScheme` in the plugin in `app.json`, and Sign in with Apple beside it for the App Store.
