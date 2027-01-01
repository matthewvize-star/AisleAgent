'use strict';

const { initializeApp } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');
const { getMessaging } = require('firebase-admin/messaging');
const { onDocumentWritten } = require('firebase-functions/v2/firestore');
const logger = require('firebase-functions/logger');
const { notifyListChange } = require('./notify');

const DATABASE = 'ai-studio-shoppinghelper-b4a1c2c6-da8f-4ec9-b578-a34a337eb758';

const app = initializeApp();
const db = getFirestore(app, DATABASE);

exports.notifySharedListChange = onDocumentWritten(
  {
    document: 'spaces/{owner}/lists/{listId}',
    database: DATABASE,
    region: 'europe-west2',
    maxInstances: 10,
  },
  async (event) => {
    const change = event.data;
    if (!change || !change.after.exists) return;
    const result = await notifyListChange({
      before: change.before.exists ? change.before.data() : null,
      after: change.after.data(),
      owner: event.params.owner,
      listId: event.params.listId,
      db,
      messaging: getMessaging(app),
    });
    // Counts only: never log uids, emails, tokens or list contents.
    if (result.sent || result.failed) logger.info('Shared list push', result);
  }
);
