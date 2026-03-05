#!/usr/bin/env node

/**
 * End-to-end smoke flow:
 * 1) Seed a game + pending submission directly in Firestore.
 * 2) Call approveSubmission callable as announcer test user.
 * 3) Call endGame callable as announcer test user.
 * 4) Validate play exists, submission updated, history updated.
 * 5) Validate CSV serialization contains required footer.
 */

const crypto = require('node:crypto');
const fs = require('node:fs/promises');
const path = require('node:path');
const admin = require('firebase-admin');

const {
  SNAPCALL_PROJECT_ID,
  SNAPCALL_WEB_API_KEY,
  SNAPCALL_TEST_EMAIL,
  SNAPCALL_TEST_PASSWORD,
  SNAPCALL_REGION = 'us-central1',
} = process.env;

if (!SNAPCALL_PROJECT_ID || !SNAPCALL_WEB_API_KEY || !SNAPCALL_TEST_EMAIL || !SNAPCALL_TEST_PASSWORD) {
  console.error(
    'Missing env vars. Required: SNAPCALL_PROJECT_ID, SNAPCALL_WEB_API_KEY, SNAPCALL_TEST_EMAIL, SNAPCALL_TEST_PASSWORD',
  );
  process.exit(1);
}

admin.initializeApp({ projectId: SNAPCALL_PROJECT_ID });
const db = admin.firestore();
const FieldValue = admin.firestore.FieldValue;

async function main() {
  const auth = await signInWithPassword();
  const announcerUid = auth.localId;
  const idToken = auth.idToken;
  const suffix = crypto.randomBytes(3).toString('hex').toUpperCase();
  const gameCode = `SMK${suffix}`.slice(0, 6);
  const gameRef = db.collection('games').doc();
  const submissionRef = gameRef.collection('submissions').doc();

  await seedGame({
    gameRef,
    submissionRef,
    gameCode,
    announcerUid,
  });

  await callCallable('approveSubmission', idToken, {
    gameId: gameRef.id,
    submissionId: submissionRef.id,
    overrides: {
      playType: 'run',
      offenseTeam: 'home',
      offensePlayerId: 'offense-1',
      offenseJersey: '22',
      offenseName: 'Smoke Runner',
      defensePlayerId: 'defense-1',
      defenseJersey: '55',
      defenseName: 'Smoke Tackler',
      startYard: 30,
      endYard: 36,
      yards: 6,
      turnover: false,
      finalText: 'Run by #22 Smoke Runner for a gain of 6 yards.',
    },
  });

  await callCallable('endGame', idToken, {
    gameId: gameRef.id,
  });

  const validations = await validateOutcome({ gameRef, submissionRef, announcerUid });
  const csvPath = await writeCsv({ gameRef, code: gameCode });

  console.log(
    JSON.stringify(
      {
        ok: true,
        gameId: gameRef.id,
        gameCode,
        csvPath,
        validations,
      },
      null,
      2,
    ),
  );
}

async function signInWithPassword() {
  const url = `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${SNAPCALL_WEB_API_KEY}`;
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      email: SNAPCALL_TEST_EMAIL,
      password: SNAPCALL_TEST_PASSWORD,
      returnSecureToken: true,
    }),
  });
  const body = await response.json();
  if (!response.ok) {
    throw new Error(`signInWithPassword failed: ${JSON.stringify(body)}`);
  }
  return body;
}

async function callCallable(name, idToken, data) {
  const url = `https://${SNAPCALL_REGION}-${SNAPCALL_PROJECT_ID}.cloudfunctions.net/${name}`;
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${idToken}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify({ data }),
  });
  const body = await response.json();
  if (!response.ok || body.error) {
    throw new Error(`${name} failed: ${JSON.stringify(body)}`);
  }
  return body.data ?? body;
}

async function seedGame({ gameRef, submissionRef, gameCode, announcerUid }) {
  const batch = db.batch();

  batch.set(gameRef, {
    createdByUid: announcerUid,
    createdAt: FieldValue.serverTimestamp(),
    status: 'live',
    gameCode,
    homeTeamId: 'home-team',
    awayTeamId: 'away-team',
    homeTeamName: 'Smoke Home',
    awayTeamName: 'Smoke Away',
    possession: 'home',
    direction: 'LTR',
  });

  batch.set(db.collection('gameCodes').doc(gameCode), {
    gameId: gameRef.id,
    gameCode,
    createdByUid: announcerUid,
    createdAt: FieldValue.serverTimestamp(),
    status: 'live',
    homeTeamName: 'Smoke Home',
    awayTeamName: 'Smoke Away',
  });

  batch.set(gameRef.collection('participants').doc(announcerUid), {
    uid: announcerUid,
    role: 'announcer',
    displayName: SNAPCALL_TEST_EMAIL,
    joinedAt: FieldValue.serverTimestamp(),
    isActive: true,
  });

  batch.set(gameRef.collection('participants').doc('spotter-smoke'), {
    uid: 'spotter-smoke',
    role: 'spotter',
    displayName: 'Smoke Spotter',
    joinedAt: FieldValue.serverTimestamp(),
    isActive: true,
  });

  batch.set(submissionRef, {
    createdAt: FieldValue.serverTimestamp(),
    createdByUid: 'spotter-smoke',
    spotterDisplayName: 'Smoke Spotter',
    status: 'pending',
    playType: 'run',
    offenseTeam: 'home',
    offensePlayerId: 'offense-1',
    offenseJersey: '22',
    offenseName: 'Smoke Runner',
    defensePlayerId: 'defense-1',
    defenseJersey: '55',
    defenseName: 'Smoke Tackler',
    startYard: 30,
    endYard: 36,
    yards: 6,
    turnover: false,
    finalText: 'Run by #22 Smoke Runner for a gain of 6 yards.',
  });

  batch.set(db.collection('users').doc(announcerUid), {
    email: SNAPCALL_TEST_EMAIL,
    displayName: 'Smoke Announcer',
    createdAt: FieldValue.serverTimestamp(),
    trialGamesRemaining: 1,
    subscriptionStatus: 'trial',
  }, { merge: true });

  await batch.commit();
}

async function validateOutcome({ gameRef, submissionRef, announcerUid }) {
  const [submission, plays, game, history] = await Promise.all([
    submissionRef.get(),
    gameRef.collection('plays').limit(5).get(),
    gameRef.get(),
    db.collection('users').doc(announcerUid).collection('gameHistory').doc(gameRef.id).get(),
  ]);

  if (!submission.exists) {
    throw new Error('Submission missing after approve.');
  }
  const submissionData = submission.data() || {};
  if (!['approved', 'corrected'].includes(submissionData.status)) {
    throw new Error(`Submission status invalid: ${submissionData.status}`);
  }
  if (plays.empty) {
    throw new Error('No approved play found.');
  }
  const gameData = game.data() || {};
  if (gameData.status !== 'ended') {
    throw new Error(`Game status should be ended, got ${gameData.status}`);
  }
  if (!history.exists || (history.data() || {}).status !== 'ended') {
    throw new Error('History record missing or not ended.');
  }

  return {
    submissionStatus: submissionData.status,
    playCount: plays.size,
    gameStatus: gameData.status,
    historyStatus: (history.data() || {}).status,
  };
}

async function writeCsv({ gameRef, code }) {
  const plays = await gameRef.collection('plays').orderBy('approvedAt', 'asc').get();
  const rows = ['Play ID,Approved At,Play Type,Yards,Undone,Final Text'];
  for (const doc of plays.docs) {
    const data = doc.data() || {};
    const approvedAt = data.approvedAt?.toDate?.()?.toISOString?.() || '';
    rows.push(
      [
        doc.id,
        approvedAt,
        csvEscape(data.playType || ''),
        String(data.yards ?? 0),
        data.isUndone ? 'yes' : 'no',
        csvEscape(data.finalText || ''),
      ].join(','),
    );
  }
  rows.push('Created with SnapCall');

  const outPath = path.join(process.cwd(), `smoke_${code}.csv`);
  await fs.writeFile(outPath, rows.join('\n'), 'utf8');
  const content = await fs.readFile(outPath, 'utf8');
  if (!content.trim().endsWith('Created with SnapCall')) {
    throw new Error('CSV footer validation failed.');
  }
  return outPath;
}

function csvEscape(value) {
  return `"${String(value).replaceAll('"', '""')}"`;
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
