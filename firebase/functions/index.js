const admin = require('firebase-admin');
const { onCall, HttpsError } = require('firebase-functions/v2/https');
const logger = require('firebase-functions/logger');

admin.initializeApp();

const db = admin.firestore();
const FieldValue = admin.firestore.FieldValue;

exports.approveSubmission = onCall(async (request) => {
  const uid = request.auth?.uid;
  const gameId = request.data?.gameId;
  const submissionId = request.data?.submissionId;
  const overrides = request.data?.overrides ?? {};

  if (!uid) {
    throw new HttpsError('unauthenticated', 'Authentication required.');
  }
  if (!gameId || !submissionId) {
    throw new HttpsError('invalid-argument', 'gameId and submissionId are required.');
  }

  await assertAnnouncer({ gameId, uid });
  logger.info('approveSubmission.request', { gameId, submissionId, uid });

  const result = await db.runTransaction(async (transaction) => {
    const gameRef = db.collection('games').doc(gameId);
    const submissionRef = gameRef.collection('submissions').doc(submissionId);
    const [gameSnapshot, submissionSnapshot] = await Promise.all([
      transaction.get(gameRef),
      transaction.get(submissionRef),
    ]);

    if (!gameSnapshot.exists || !submissionSnapshot.exists) {
      throw new HttpsError('not-found', 'Game or submission not found.');
    }

    const game = gameSnapshot.data() || {};
    const submission = submissionSnapshot.data() || {};
    if (submission.status !== 'pending') {
      throw new HttpsError('failed-precondition', 'Submission is no longer pending.');
    }

    const merged = { ...submission, ...overrides };
    const playRef = gameRef.collection('plays').doc();
    const finalText = merged.finalText || buildFinalText(merged);
    const wasCorrected = Object.keys(overrides).some(
      (key) => key !== 'finalText' && submission[key] !== overrides[key],
    );

    transaction.set(playRef, {
      approvedAt: FieldValue.serverTimestamp(),
      approvedByUid: uid,
      sourceSubmissionId: submissionId,
      playType: merged.playType,
      offenseTeam: merged.offenseTeam,
      offensePlayerId: merged.offensePlayerId || null,
      offenseJersey: merged.offenseJersey || '',
      offenseName: merged.offenseName || '',
      defensePlayerId: merged.defensePlayerId || null,
      defenseJersey: merged.defenseJersey || null,
      defenseName: merged.defenseName || null,
      startYard: merged.startYard,
      endYard: merged.endYard,
      yards: merged.yards,
      turnover: !!merged.turnover,
      finalText,
      version: 1,
      isUndone: false,
    });

    transaction.update(submissionRef, {
      ...overrides,
      status: wasCorrected ? 'corrected' : 'approved',
      finalText,
    });

    const gameUpdate = {
      status: game.status === 'setup' ? 'live' : game.status,
      lastApprovedPlayId: playRef.id,
    };

    if (merged.turnover) {
      gameUpdate.possession = merged.offenseTeam === 'home' ? 'away' : 'home';
      gameUpdate.direction = game.direction === 'LTR' ? 'RTL' : 'LTR';
    }

    transaction.update(gameRef, gameUpdate);
    applyStatsUpdate({
      transaction,
      gameRef,
      play: merged,
      reverse: false,
    });

    return {
      ok: true,
      playId: playRef.id,
      finalText,
    };
  });

  logger.info('approveSubmission.success', {
    gameId,
    submissionId,
    playId: result.playId,
    uid,
  });
  return result;
});

exports.undoLastPlay = onCall(async (request) => {
  const uid = request.auth?.uid;
  const gameId = request.data?.gameId;

  if (!uid) {
    throw new HttpsError('unauthenticated', 'Authentication required.');
  }
  if (!gameId) {
    throw new HttpsError('invalid-argument', 'gameId is required.');
  }

  await assertAnnouncer({ gameId, uid });
  logger.info('undoLastPlay.request', { gameId, uid });

  const result = await db.runTransaction(async (transaction) => {
    const gameRef = db.collection('games').doc(gameId);
    const gameSnapshot = await transaction.get(gameRef);
    if (!gameSnapshot.exists) {
      throw new HttpsError('not-found', 'Game not found.');
    }

    const game = gameSnapshot.data() || {};
    if (!game.lastApprovedPlayId) {
      throw new HttpsError('failed-precondition', 'No approved play to undo.');
    }

    const playRef = gameRef.collection('plays').doc(game.lastApprovedPlayId);
    const playSnapshot = await transaction.get(playRef);
    if (!playSnapshot.exists) {
      throw new HttpsError('not-found', 'Last approved play not found.');
    }

    const play = playSnapshot.data() || {};
    if (play.isUndone) {
      throw new HttpsError('failed-precondition', 'Play already undone.');
    }

    transaction.update(playRef, {
      isUndone: true,
      undoneAt: FieldValue.serverTimestamp(),
      undoneByUid: uid,
    });

    applyStatsUpdate({
      transaction,
      gameRef,
      play,
      reverse: true,
    });

    transaction.update(gameRef, {
      lastApprovedPlayId: null,
    });

    return {
      ok: true,
      playId: game.lastApprovedPlayId,
    };
  });

  logger.info('undoLastPlay.success', { gameId, playId: result.playId, uid });
  return result;
});

exports.endGame = onCall(async (request) => {
  const uid = request.auth?.uid;
  const gameId = request.data?.gameId;

  if (!uid) {
    throw new HttpsError('unauthenticated', 'Authentication required.');
  }
  if (!gameId) {
    throw new HttpsError('invalid-argument', 'gameId is required.');
  }

  await assertAnnouncer({ gameId, uid });
  logger.info('endGame.request', { gameId, uid });

  const gameRef = db.collection('games').doc(gameId);
  const participantSnapshot = await gameRef.collection('participants').get();

  const result = await db.runTransaction(async (transaction) => {
    const gameSnapshot = await transaction.get(gameRef);
    if (!gameSnapshot.exists) {
      throw new HttpsError('not-found', 'Game not found.');
    }

    const userRef = db.collection('users').doc(uid);
    const userSnapshot = await transaction.get(userRef);

    const game = gameSnapshot.data() || {};
    const gameCode = game.gameCode || '';
    const homeTeamName = game.homeTeamName || 'Home';
    const awayTeamName = game.awayTeamName || 'Away';
    const user = userSnapshot.data() || {};
    const subscriptionStatus = user.subscriptionStatus || 'trial';
    const remaining = Number(user.trialGamesRemaining || 0);

    transaction.update(gameRef, { status: 'ended' });
    if (gameCode) {
      transaction.update(db.collection('gameCodes').doc(gameCode), {
        status: 'ended',
      });
    }
    if (subscriptionStatus !== 'active' && remaining > 0) {
      transaction.update(userRef, {
        trialGamesRemaining: remaining - 1,
      });
    }

    for (const doc of participantSnapshot.docs) {
      const participant = doc.data() || {};
      const participantUid = participant.uid || doc.id;
      const role = participant.role || 'spotter';
      const historyRef = db
        .collection('users')
        .doc(participantUid)
        .collection('gameHistory')
        .doc(gameId);
      transaction.set(
        historyRef,
        {
          gameId,
          gameCode,
          homeTeamName,
          awayTeamName,
          role,
          status: 'ended',
          endedAt: FieldValue.serverTimestamp(),
          lastUpdated: FieldValue.serverTimestamp(),
        },
        { merge: true },
      );
    }

    return { ok: true, gameId };
  });

  logger.info('endGame.success', { gameId, uid });
  return result;
});

exports.correctPlay = onCall(async (request) => {
  const uid = request.auth?.uid;
  const gameId = request.data?.gameId;
  const playId = request.data?.playId;
  const correctedFields = request.data?.correctedFields ?? {};

  if (!uid) {
    throw new HttpsError('unauthenticated', 'Authentication required.');
  }
  if (!gameId || !playId) {
    throw new HttpsError('invalid-argument', 'gameId and playId are required.');
  }

  await assertAnnouncer({ gameId, uid });
  logger.info('correctPlay.request', { gameId, playId, uid });

  const response = {
    ok: false,
    status: 'stub',
    gameId,
    playId,
    correctedFields,
    message: 'correctPlay is scaffolded for v1.1.',
  };
  logger.info('correctPlay.stub', { gameId, playId, uid });
  return response;
});

async function assertAnnouncer({ gameId, uid }) {
  const participantRef = db
    .collection('games')
    .doc(gameId)
    .collection('participants')
    .doc(uid);

  const participant = await participantRef.get();
  if (!participant.exists) {
    throw new HttpsError('permission-denied', 'Only participants can access this game.');
  }

  if (participant.get('role') !== 'announcer') {
    throw new HttpsError('permission-denied', 'Only the announcer can perform this action.');
  }
}

function buildFinalText(play) {
  const type = String(play.playType || '').toLowerCase();
  const offenseNumber = play.offenseJersey || '';
  const offenseName = play.offenseName || '';
  const defenseNumber = play.defenseJersey || offenseNumber;
  const defenseName = play.defenseName || offenseName;
  const yards = Number(play.yards || 0);

  switch (type) {
    case 'run':
      return yards < 0
        ? `Run by #${offenseNumber} ${offenseName} for a loss of ${Math.abs(yards)} yards.`
        : `Run by #${offenseNumber} ${offenseName} for a gain of ${yards} yards.`;
    case 'pass_complete':
      return `Pass complete to #${offenseNumber} ${offenseName} for ${yards} yards.`;
    case 'incomplete':
      return `Pass intended for #${offenseNumber} ${offenseName} is incomplete.`;
    case 'tackle':
      return `Tackle made by #${defenseNumber} ${defenseName}.`;
    case 'sack':
      return `Sack by #${defenseNumber} ${defenseName} for a loss of ${Math.abs(yards)} yards.`;
    case 'int':
      return `Intercepted by #${defenseNumber} ${defenseName}.`;
    case 'td':
      return `Touchdown run by #${offenseNumber} ${offenseName}.`;
    default:
      return `Play by #${offenseNumber} ${offenseName}.`;
  }
}

function applyStatsUpdate({ transaction, gameRef, play, reverse }) {
  const offenseTeam = play.offenseTeam || 'home';
  const defenseTeam = offenseTeam === 'home' ? 'away' : 'home';
  const multiplier = reverse ? -1 : 1;
  const type = String(play.playType || '').toLowerCase();
  const yards = Number(play.yards || 0);

  const updatePlayerStat = ({ side, playerId, delta }) => {
    if (!playerId) {
      return;
    }
    const ref = gameRef.collection('stats').doc(side).collection('players').doc(playerId);
    const payload = {
      lastUpdated: FieldValue.serverTimestamp(),
    };
    for (const [key, value] of Object.entries(delta)) {
      payload[key] = FieldValue.increment(value * multiplier);
    }
    transaction.set(ref, payload, { merge: true });
  };

  switch (type) {
    case 'run':
    case 'td':
      updatePlayerStat({
        side: offenseTeam,
        playerId: play.offensePlayerId,
        delta: {
          rushingAttempts: 1,
          rushingYards: yards,
          ...(type === 'td' ? { touchdowns: 1 } : {}),
        },
      });
      break;
    case 'pass_complete':
      updatePlayerStat({
        side: offenseTeam,
        playerId: play.offensePlayerId,
        delta: {
          receptions: 1,
          receivingYards: yards,
        },
      });
      break;
    case 'tackle':
      updatePlayerStat({
        side: defenseTeam,
        playerId: play.defensePlayerId,
        delta: { tackles: 1 },
      });
      break;
    case 'sack':
      updatePlayerStat({
        side: defenseTeam,
        playerId: play.defensePlayerId,
        delta: { sacks: 1 },
      });
      break;
    case 'int':
      updatePlayerStat({
        side: defenseTeam,
        playerId: play.defensePlayerId,
        delta: { interceptions: 1 },
      });
      break;
  }
}
