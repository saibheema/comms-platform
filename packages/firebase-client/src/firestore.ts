import { initializeApp, getApps, cert, App } from 'firebase-admin/app';
import { getFirestore, Firestore } from 'firebase-admin/firestore';

let _app: App;
let _db: Firestore;

export function getFirestoreDb(): Firestore {
  if (_db) return _db;

  if (!getApps().length) {
    // On Cloud Run, Application Default Credentials are used automatically.
    // Locally, GOOGLE_APPLICATION_CREDENTIALS env var points to a service account key,
    // or you can run `gcloud auth application-default login`.
    _app = initializeApp({
      projectId: process.env['GCP_PROJECT_ID'] ?? 'unicon-494419',
    });
  }

  _db = getFirestore(_app ?? getApps()[0]!);
  _db.settings({ ignoreUndefinedProperties: true });
  return _db;
}
