# Google sign-in: what has to be registered

The code is in `lib/googleSignIn.ts` and `app/account.tsx`. The button appears on Android once a build has
`EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`. Nothing below is secret except the web client's secret, which only Supabase gets.

## 1. Google Cloud Console

One project for all of it: [console.cloud.google.com](https://console.cloud.google.com).

1. **Google Auth Platform > Branding / Audience:** app name Dawn, audience *External*, then **Publish app**. While it is in *Testing*, only the listed test users can sign in. Email and profile need no review by Google.
2. **Clients > Create client > Web application**, name `Dawn Web (Supabase)`. Authorized redirect URI: `https://vfechzdkkhektcmammkh.supabase.co/auth/v1/callback`. Its client ID is the one the app and Supabase use.
3. **Clients > Create client > Android**, one per signing key. Package name for both: `com.the25thdecoy.progress`.

| Client | SHA-1 | Signs |
|---|---|---|
| `Dawn Android (EAS)` | `CB:02:D0:AF:8B:C4:AB:9D:35:00:48:20:92:50:7C:23:34:D6:CB:F6` | every EAS build so far, the APKs on Releases included |
| `Dawn Android (debug)` | `5E:8F:16:06:2E:A3:CD:2C:4A:0D:54:78:76:BA:A6:F3:8C:AB:F6:25` | `npx expo run:android` on a computer (the public React Native debug key) |

The app never uses the Android client IDs; they have to exist in the same project so Google knows the build. SHA-256 of the EAS key: `16:3E:B2:E4:FF:6F:EF:88:5C:54:70:46:9E:57:71:5A:CA:C6:2E:53:61:80:44:2A:89:3F:ED:33:2A:B0:53:23`.
If Dawn goes to Google Play, Play signs it again: add a third Android client with the SHA-1 from *Play Console > App integrity*.

## 2. Supabase

*Authentication > Sign In / Providers > Google*: turn it on. *Client IDs*: the **web** one first, then the Android ones, with commas between.
*Client Secret*: the web client's. It stays in Supabase; never put it in the app or the repo. *Skip nonce checks* stays off.

## 3. The build

Add to `build.base.env` in `eas.json`, and to `.env.local` for local runs, then make a new build:

```json
"EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID": "<web client id>.apps.googleusercontent.com"
```

## When it does not work

- **"Not set up for this version"**: Google error 10 (package name or SHA-1 has no Android client in the same project, or the ID in the build is not the web one), or Supabase does not have the provider on with this client ID. New clients can take a few minutes to start working.
- **iPhone:** no button there. It needs an iOS client ID, its `iosUrlScheme` in the plugin in `app.json`, and Sign in with Apple beside it for the App Store.
