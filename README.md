# Manila mobile

The Manila phone app (iOS and Android), built with Ionic 8, Angular 20 and Capacitor 8. It talks to the Manila API (`https://api.yourmanila.app/api`) and signs in with the same Cognito user pool as Manila on the web (hq.yourmanila.app).

- **Bundle ID:** `com.yourmanila.app` (separate from the UpStart Back Office app, so both install side by side)
- **Screens:** Accounts, Projects (with their tasks), My tasks (tap to complete), More (profile, log out)
- **Sign-in:** email and password (with password reset), or Google on the phone through the Cognito hosted login
- **Updates:** over-the-air web bundles via `@capgo/capacitor-updater`, served by the Manila API and managed in Manila admin → Mobile app updates

Conventions (floating tab bar, scripts, versioning) come from LoveINC.Phone.

## Getting started

```bash
npm install
npm start                 # browser preview at http://localhost:4200
npm run cap:run:ios       # build, sync and run on a simulator or device
npm run cap:test:android  # same for Android (boots an emulator if needed)
```

All commands, versioning, shipping and OTA steps: [docs/LAUNCH-COMMANDS.md](docs/LAUNCH-COMMANDS.md).

## Notes

- `environment.ts` and `environment.prod.ts` both point at production. To use a local Manila.Platform API, change `apiBaseUrl` to `http://localhost:3101/api`.
- Native HTTP (`CapacitorHttp`) is on, so API calls from the phone are not subject to browser CORS.
- Icons and splash come from `assets/` (`npm run assets:generate`).
- Google sign-in redirects to `com.yourmanila.app://auth/callback`, which must stay in the Cognito app client's callback URLs.
- Keep `package-lock.json` committed: a fresh dependency resolve broke the production build once.
