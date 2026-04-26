import { getFirestoreDb } from './firestore';

// Collection name constants — single source of truth
export const COLLECTIONS = {
  COMM_REQUESTS: 'commRequests',
  REMINDERS: 'reminders',
  COMM_EVENT_HISTORY: 'commEventHistory',
  IDEMPOTENCY_KEYS: 'idempotencyKeys',
} as const;

export const SUBCOLLECTIONS = {
  DELIVERIES: 'deliveries',
  OCCURRENCES: 'occurrences',
} as const;

export function commRequestsCol() {
  return getFirestoreDb().collection(COLLECTIONS.COMM_REQUESTS);
}

export function deliveriesCol(commRequestId: string) {
  return commRequestsCol()
    .doc(commRequestId)
    .collection(SUBCOLLECTIONS.DELIVERIES);
}

export function remindersCol() {
  return getFirestoreDb().collection(COLLECTIONS.REMINDERS);
}

export function occurrencesCol(reminderDocId: string) {
  return remindersCol()
    .doc(reminderDocId)
    .collection(SUBCOLLECTIONS.OCCURRENCES);
}

export function historyCol() {
  return getFirestoreDb().collection(COLLECTIONS.COMM_EVENT_HISTORY);
}

export function idempotencyKeysCol() {
  return getFirestoreDb().collection(COLLECTIONS.IDEMPOTENCY_KEYS);
}
