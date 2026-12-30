# Local Firebase clients

A service in `src/services/<service>/index.js` can use the following once the static build is served by the Hosting emulator.

```js
import { getFirebaseClients } from "../../config/index.js";

const { auth, firestore, storage, functions } = await getFirebaseClients("local");
```

Call this from a service when needed. Importing the configuration alone does nothing. Use the same app and locally served SDK modules for all operations. No page calls this yet.

Only explicit `local` mode at http://127.0.0.1:5005 or http://localhost:5005 is supported. Invalid settings throw before initialization. If setup fails, stop the operation and report an unavailable service. Never retry against a cloud project. Reload after fixing setup. Initialization configures addresses without proving connectivity or authorization. Auth state is in memory and resets on reload.

Use only synthetic data. The demo key is a placeholder. The build copies five Firebase 11.10.0 browser modules from the locked installation and redirects their shared app import locally. Recheck these imports and SDK-specific test assertions when upgrading Firebase.

Run `npm run build` then `node --test tests/integration/firebase-environment.test.mjs` to check the built configuration.
