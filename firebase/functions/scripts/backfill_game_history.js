#!/usr/bin/env node

const admin = require('firebase-admin');

admin.initializeApp();
const db = admin.firestore();
const FieldValue = admin.firestore.FieldValue;

async function main() {
  const limitArg = process.argv.find((arg) => arg.startsWith('--limit='));
  const gameLimit = limitArg ? Number(limitArg.split('=')[1]) : Number.POSITIVE_INFINITY;

  const gamesSnapshot = await db.collection('games').orderBy('createdAt', 'desc').get();
  let processedGames = 0;
  let upserts = 0;

  for (const gameDoc of gamesSnapshot.docs) {
    if (processedGames >= gameLimit) {
      break;
    }
    processedGames += 1;

    const game = gameDoc.data() || {};
    const participantsSnapshot = await gameDoc.ref.collection('participants').get();
    if (participantsSnapshot.empty) {
      continue;
    }

    const batch = db.batch();
    for (const participantDoc of participantsSnapshot.docs) {
      const participant = participantDoc.data() || {};
      const uid = participant.uid || participantDoc.id;
      const historyRef = db
        .collection('users')
        .doc(uid)
        .collection('gameHistory')
        .doc(gameDoc.id);

      batch.set(
        historyRef,
        {
          gameId: gameDoc.id,
          gameCode: game.gameCode || '',
          homeTeamName: game.homeTeamName || 'Home',
          awayTeamName: game.awayTeamName || 'Away',
          role: participant.role || 'spotter',
          status: game.status || 'setup',
          createdAt: game.createdAt || FieldValue.serverTimestamp(),
          ...(game.status === 'ended'
            ? { endedAt: FieldValue.serverTimestamp() }
            : {}),
          lastUpdated: FieldValue.serverTimestamp(),
        },
        { merge: true },
      );
      upserts += 1;
    }
    await batch.commit();
  }

  console.log(
    JSON.stringify(
      {
        ok: true,
        processedGames,
        historyUpserts: upserts,
      },
      null,
      2,
    ),
  );
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
