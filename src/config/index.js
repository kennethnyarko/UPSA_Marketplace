const host = "127.0.0.1";
const projectId = "demo-upsa-marketplace";
const origins = new Set(["http://127.0.0.1:5005", "http://localhost:5005"]);
let clients;

// Importing this module alone never initializes Firebase.
export function getFirebaseClients(environment) {
  if (environment !== "local" || !origins.has(globalThis.location?.origin)) {
    throw new Error("Firebase requires explicit local mode on the Hosting emulator.");
  }
  clients ??= connectLocalClients();
  return clients;
}

async function connectLocalClients() {
  const [appSdk, authSdk, firestoreSdk, storageSdk, functionsSdk] = await Promise.all([
    import("../vendor/firebase-app.js"),
    import("../vendor/firebase-auth.js"),
    import("../vendor/firebase-firestore.js"),
    import("../vendor/firebase-storage.js"),
    import("../vendor/firebase-functions.js"),
  ]);

  const app = appSdk.initializeApp({
    projectId,
    apiKey: "demo-only",
    storageBucket: projectId + ".appspot.com",
  }, "upsa-local");

  try {
    const auth = authSdk.initializeAuth(app, { persistence: authSdk.inMemoryPersistence });
    authSdk.connectAuthEmulator(auth, "http://" + host + ":9099");

    const firestore = firestoreSdk.getFirestore(app);
    // The isolated Node integration suite uses a separate loopback port.
    const isolated = globalThis.process?.env?.FIRESTORE_EMULATOR_HOST === "127.0.0.1:18080";
    firestoreSdk.connectFirestoreEmulator(firestore, host, isolated ? 18080 : 8080);

    const storage = storageSdk.getStorage(app);
    storageSdk.connectStorageEmulator(storage, host, 9199);

    const functions = functionsSdk.getFunctions(app);
    functionsSdk.connectFunctionsEmulator(functions, host, 5001);

    return Object.freeze({ auth, firestore, storage, functions });
  } catch (error) {
    await appSdk.deleteApp(app);
    throw error;
  }
}
