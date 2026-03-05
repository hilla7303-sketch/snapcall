import 'dart:io';
import 'dart:math';

import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:cloud_functions/cloud_functions.dart';
import 'package:path_provider/path_provider.dart';

import '../engines/formatting_engine.dart';
import '../../teams/data/team_models.dart';
import '../../teams/data/teams_repository.dart';

class JoinGamePreview {
  const JoinGamePreview({
    required this.gameId,
    required this.gameCode,
    required this.homeTeamName,
    required this.awayTeamName,
    required this.status,
  });

  final String gameId;
  final String gameCode;
  final String homeTeamName;
  final String awayTeamName;
  final String status;
}

class GameSummary {
  const GameSummary({
    required this.gameId,
    required this.gameCode,
    required this.status,
    required this.possession,
    required this.direction,
    required this.homeTeamId,
    required this.awayTeamId,
  });

  final String gameId;
  final String gameCode;
  final String status;
  final String possession;
  final String direction;
  final String homeTeamId;
  final String awayTeamId;

  factory GameSummary.fromFirestore(
    DocumentSnapshot<Map<String, dynamic>> doc,
  ) {
    final data = doc.data() ?? <String, dynamic>{};
    return GameSummary(
      gameId: doc.id,
      gameCode: data['gameCode'] as String? ?? '',
      status: data['status'] as String? ?? 'setup',
      possession: data['possession'] as String? ?? 'home',
      direction: data['direction'] as String? ?? 'LTR',
      homeTeamId: data['homeTeamId'] as String? ?? '',
      awayTeamId: data['awayTeamId'] as String? ?? '',
    );
  }
}

class AnnouncerGameLaunch {
  const AnnouncerGameLaunch({
    required this.gameId,
    required this.gameCode,
    required this.homeTeamName,
    required this.awayTeamName,
  });

  final String gameId;
  final String gameCode;
  final String homeTeamName;
  final String awayTeamName;
}

class HistoryGame {
  const HistoryGame({
    required this.gameId,
    required this.gameCode,
    required this.homeTeamName,
    required this.awayTeamName,
    required this.createdAt,
    required this.status,
  });

  final String gameId;
  final String gameCode;
  final String homeTeamName;
  final String awayTeamName;
  final DateTime? createdAt;
  final String status;
}

class ApprovedPlay {
  const ApprovedPlay({
    required this.id,
    required this.finalText,
    required this.approvedAt,
    required this.isUndone,
    required this.playType,
    required this.yards,
  });

  final String id;
  final String finalText;
  final DateTime? approvedAt;
  final bool isUndone;
  final String playType;
  final int yards;

  factory ApprovedPlay.fromFirestore(
    QueryDocumentSnapshot<Map<String, dynamic>> doc,
  ) {
    final data = doc.data();
    return ApprovedPlay(
      id: doc.id,
      finalText: data['finalText'] as String? ?? '',
      approvedAt: (data['approvedAt'] as Timestamp?)?.toDate(),
      isUndone: data['isUndone'] as bool? ?? false,
      playType: data['playType'] as String? ?? '',
      yards: data['yards'] as int? ?? 0,
    );
  }
}

class JoinGameResult {
  const JoinGameResult({
    required this.gameId,
    required this.gameCode,
    required this.homeTeamName,
    required this.awayTeamName,
    required this.role,
  });

  final String gameId;
  final String gameCode;
  final String homeTeamName;
  final String awayTeamName;
  final String role;

  AnnouncerGameLaunch get announcerLaunch => AnnouncerGameLaunch(
        gameId: gameId,
        gameCode: gameCode,
        homeTeamName: homeTeamName,
        awayTeamName: awayTeamName,
      );
}

class GameSetupResult {
  const GameSetupResult({
    required this.gameId,
    required this.gameCode,
    required this.homeTeamName,
    required this.awayTeamName,
  });

  final String gameId;
  final String gameCode;
  final String homeTeamName;
  final String awayTeamName;

  AnnouncerGameLaunch get announcerLaunch => AnnouncerGameLaunch(
        gameId: gameId,
        gameCode: gameCode,
        homeTeamName: homeTeamName,
        awayTeamName: awayTeamName,
      );
}

class GameRepository {
  GameRepository({
    FirebaseFirestore? firestore,
    FirebaseAuth? auth,
    FirebaseFunctions? functions,
    TeamsRepository? teamsRepository,
  })  : _firestore = firestore ?? FirebaseFirestore.instance,
        _auth = auth ?? FirebaseAuth.instance,
        _functions = functions ?? FirebaseFunctions.instance,
        _teamsRepository = teamsRepository ?? TeamsRepository();

  final FirebaseFirestore _firestore;
  final FirebaseAuth _auth;
  final FirebaseFunctions _functions;
  final TeamsRepository _teamsRepository;
  final Random _random = Random();

  CollectionReference<Map<String, dynamic>> get _games =>
      _firestore.collection('games');
  CollectionReference<Map<String, dynamic>> get _users =>
      _firestore.collection('users');

  Future<GameSetupResult> createGame({
    required Team homeTeam,
    required Team awayTeam,
  }) async {
    if (homeTeam.id == awayTeam.id) {
      throw StateError('Home and away teams must be different.');
    }

    final user = _auth.currentUser;
    if (user == null) {
      throw StateError('User must be signed in.');
    }

    final homePlayers = await _teamsRepository.fetchPlayers(homeTeam.id);
    final awayPlayers = await _teamsRepository.fetchPlayers(awayTeam.id);
    final gameCode = await _generateUniqueGameCode();
    final gameRef = _games.doc();
    final gameCodeRef = _firestore.collection('gameCodes').doc(gameCode);

    final batch = _firestore.batch();
    batch.set(gameRef, {
      'createdByUid': user.uid,
      'createdAt': FieldValue.serverTimestamp(),
      'status': 'setup',
      'gameCode': gameCode,
      'homeTeamId': homeTeam.id,
      'awayTeamId': awayTeam.id,
      'homeTeamName': homeTeam.name,
      'awayTeamName': awayTeam.name,
      'possession': 'home',
      'direction': 'LTR',
    });
    batch.set(gameCodeRef, {
      'gameId': gameRef.id,
      'gameCode': gameCode,
      'createdByUid': user.uid,
      'createdAt': FieldValue.serverTimestamp(),
      'status': 'setup',
      'homeTeamId': homeTeam.id,
      'awayTeamId': awayTeam.id,
      'homeTeamName': homeTeam.name,
      'awayTeamName': awayTeam.name,
    });
    final participantRef = gameRef.collection('participants').doc(user.uid);
    final historyRef = _users.doc(user.uid).collection('gameHistory').doc(gameRef.id);
    batch.set(participantRef, {
      'uid': user.uid,
      'role': 'announcer',
      'displayName': user.email ?? 'Announcer',
      'joinedAt': FieldValue.serverTimestamp(),
      'isActive': true,
    });
    batch.set(historyRef, {
      'gameId': gameRef.id,
      'gameCode': gameCode,
      'homeTeamName': homeTeam.name,
      'awayTeamName': awayTeam.name,
      'role': 'announcer',
      'status': 'setup',
      'createdAt': FieldValue.serverTimestamp(),
      'lastUpdated': FieldValue.serverTimestamp(),
    });
    _copyRoster(
      batch: batch,
      gameRef: gameRef,
      side: 'home',
      players: homePlayers,
    );
    _copyRoster(
      batch: batch,
      gameRef: gameRef,
      side: 'away',
      players: awayPlayers,
    );
    await batch.commit();

    return GameSetupResult(
      gameId: gameRef.id,
      gameCode: gameCode,
      homeTeamName: homeTeam.name,
      awayTeamName: awayTeam.name,
    );
  }

  Future<String> _generateUniqueGameCode() async {
    for (var attempt = 0; attempt < 10; attempt++) {
      final code = _buildCode();
      final existing = await _firestore
          .collection('gameCodes')
          .doc(code)
          .get();
      if (!existing.exists) {
        return code;
      }
    }
    throw StateError('Unable to generate a unique game code.');
  }

  Future<JoinGamePreview?> findGameByCode(String rawCode) async {
    final code = rawCode.trim().toUpperCase();
    if (code.length != 6) {
      return null;
    }

    final snapshot = await _firestore.collection('gameCodes').doc(code).get();
    if (!snapshot.exists) {
      return null;
    }

    final data = snapshot.data() ?? <String, dynamic>{};
    return JoinGamePreview(
      gameId: data['gameId'] as String? ?? '',
      gameCode: data['gameCode'] as String? ?? code,
      homeTeamName: data['homeTeamName'] as String? ?? 'Home',
      awayTeamName: data['awayTeamName'] as String? ?? 'Away',
      status: data['status'] as String? ?? 'setup',
    );
  }

  Future<JoinGameResult> joinGame({
    required String rawCode,
    required String role,
  }) async {
    if (role != 'spotter' && role != 'announcer') {
      throw StateError('Role must be spotter or announcer.');
    }

    final user = _auth.currentUser;
    if (user == null) {
      throw StateError('User must be signed in.');
    }

    final preview = await findGameByCode(rawCode);
    if (preview == null || preview.gameId.isEmpty) {
      throw StateError('Game code not found.');
    }

    final participantRef = _firestore
        .collection('games')
        .doc(preview.gameId)
        .collection('participants')
        .doc(user.uid);
    final historyRef = _users.doc(user.uid).collection('gameHistory').doc(preview.gameId);

    final batch = _firestore.batch();
    batch.set(participantRef, {
      'uid': user.uid,
      'role': role,
      'displayName': user.email ?? role,
      'joinedAt': FieldValue.serverTimestamp(),
      'isActive': true,
    });
    batch.set(historyRef, {
      'gameId': preview.gameId,
      'gameCode': preview.gameCode,
      'homeTeamName': preview.homeTeamName,
      'awayTeamName': preview.awayTeamName,
      'role': role,
      'status': preview.status,
      'createdAt': FieldValue.serverTimestamp(),
      'lastUpdated': FieldValue.serverTimestamp(),
    }, SetOptions(merge: true));
    await batch.commit();

    return JoinGameResult(
      gameId: preview.gameId,
      gameCode: preview.gameCode,
      homeTeamName: preview.homeTeamName,
      awayTeamName: preview.awayTeamName,
      role: role,
    );
  }

  Stream<GameSummary> watchGame(String gameId) {
    return _games
        .doc(gameId)
        .snapshots()
        .map((snapshot) => GameSummary.fromFirestore(snapshot));
  }

  Stream<List<Player>> watchRoster({
    required String gameId,
    required String side,
  }) {
    return _games
        .doc(gameId)
        .collection('rosters')
        .doc(side)
        .collection('players')
        .orderBy('jerseyNumber')
        .snapshots()
        .map((snapshot) => snapshot.docs.map(Player.fromFirestore).toList());
  }

  Stream<Map<String, dynamic>?> watchLatestPendingSubmissionForGame(String gameId) {
    final user = _auth.currentUser;
    if (user == null) {
      return Stream.value(null);
    }

    return _games
        .doc(gameId)
        .collection('submissions')
        .where('createdByUid', isEqualTo: user.uid)
        .where('status', isEqualTo: 'pending')
        .orderBy('createdAt', descending: true)
        .limit(1)
        .snapshots()
        .map((snapshot) {
      if (snapshot.docs.isEmpty) {
        return null;
      }
      final doc = snapshot.docs.first;
      return {
        'id': doc.id,
        ...doc.data(),
      };
    });
  }

  Stream<List<Map<String, dynamic>>> watchPendingSubmissions(String gameId) {
    return _games
        .doc(gameId)
        .collection('submissions')
        .where('status', isEqualTo: 'pending')
        .orderBy('createdAt', descending: false)
        .snapshots()
        .map(
          (snapshot) => snapshot.docs
              .map(
                (doc) => {
                  'id': doc.id,
                  ...doc.data(),
                },
              )
              .toList(),
        );
  }

  Future<void> submitSpotterPlay({
    required String gameId,
    required String playType,
    required String offenseTeam,
    required String offensePlayerId,
    required String offenseJersey,
    required String offenseName,
    required String? defensePlayerId,
    required String? defenseJersey,
    required String? defenseName,
    required int startYard,
    required int endYard,
    required int yards,
  }) async {
    final user = _auth.currentUser;
    if (user == null) {
      throw StateError('User must be signed in.');
    }

    final finalText = FormattingEngine.format(
      playType: playType,
      offenseNumber: offenseJersey,
      offenseName: offenseName,
      defenseNumber: defenseJersey,
      defenseName: defenseName,
      yards: yards,
    );

    await _games.doc(gameId).collection('submissions').add({
      'createdAt': FieldValue.serverTimestamp(),
      'createdByUid': user.uid,
      'spotterDisplayName': user.email ?? 'Spotter',
      'status': 'pending',
      'playType': playType,
      'offenseTeam': offenseTeam,
      'offensePlayerId': offensePlayerId,
      'offenseJersey': offenseJersey,
      'offenseName': offenseName,
      'defensePlayerId': defensePlayerId,
      'defenseJersey': defenseJersey,
      'defenseName': defenseName,
      'startYard': startYard,
      'endYard': endYard,
      'yards': yards,
      'turnover': false,
      'finalText': finalText,
    });
  }

  Future<void> undoLastPendingSubmission(String gameId) async {
    final user = _auth.currentUser;
    if (user == null) {
      throw StateError('User must be signed in.');
    }

    final snapshot = await _games
        .doc(gameId)
        .collection('submissions')
        .where('createdByUid', isEqualTo: user.uid)
        .where('status', isEqualTo: 'pending')
        .orderBy('createdAt', descending: true)
        .limit(1)
        .get();

    if (snapshot.docs.isEmpty) {
      throw StateError('No pending submission to undo.');
    }

    await snapshot.docs.first.reference.delete();
  }

  Future<void> approveSubmission({
    required String gameId,
    required String submissionId,
    required Map<String, dynamic> overrides,
  }) async {
    await _functions.httpsCallable('approveSubmission').call({
      'gameId': gameId,
      'submissionId': submissionId,
      'overrides': overrides,
    });
  }

  Future<void> undoLastApprovedPlay(String gameId) async {
    await _functions.httpsCallable('undoLastPlay').call({
      'gameId': gameId,
    });
  }

  Future<void> endGame(String gameId) async {
    await _functions.httpsCallable('endGame').call({
      'gameId': gameId,
    });
  }

  Stream<List<HistoryGame>> watchEndedGames() {
    final user = _auth.currentUser;
    if (user == null) {
      return Stream.value(const []);
    }

    return _users
        .doc(user.uid)
        .collection('gameHistory')
        .where('status', isEqualTo: 'ended')
        .orderBy('createdAt', descending: true)
        .snapshots()
        .map(
          (snapshot) => snapshot.docs.map((doc) {
            final data = doc.data();
            return HistoryGame(
              gameId: data['gameId'] as String? ?? doc.id,
              gameCode: data['gameCode'] as String? ?? '',
              homeTeamName: data['homeTeamName'] as String? ?? 'Home',
              awayTeamName: data['awayTeamName'] as String? ?? 'Away',
              createdAt: (data['createdAt'] as Timestamp?)?.toDate(),
              status: data['status'] as String? ?? 'ended',
            );
          }).toList(),
        );
  }

  Stream<List<ApprovedPlay>> watchApprovedPlays(String gameId) {
    return _games
        .doc(gameId)
        .collection('plays')
        .orderBy('approvedAt', descending: false)
        .snapshots()
        .map(
          (snapshot) => snapshot.docs
              .map(ApprovedPlay.fromFirestore)
              .toList(),
        );
  }

  Future<String> exportGameCsv({
    required String gameId,
    required String gameCode,
  }) async {
    final plays = await _games
        .doc(gameId)
        .collection('plays')
        .orderBy('approvedAt', descending: false)
        .get();

    final buffer = StringBuffer();
    buffer.writeln('Play ID,Approved At,Play Type,Yards,Undone,Final Text');
    for (final doc in plays.docs) {
      final data = doc.data();
      final approvedAt = (data['approvedAt'] as Timestamp?)?.toDate();
      buffer.writeln(
        [
          doc.id,
          approvedAt?.toIso8601String() ?? '',
          _csvEscape(data['playType'] as String? ?? ''),
          data['yards']?.toString() ?? '0',
          (data['isUndone'] as bool? ?? false) ? 'yes' : 'no',
          _csvEscape(data['finalText'] as String? ?? ''),
        ].join(','),
      );
    }
    buffer.writeln('Created with SnapCall');

    final directory = await getApplicationDocumentsDirectory();
    final safeCode = gameCode.isEmpty ? gameId : gameCode;
    final file = File('${directory.path}/snapcall_$safeCode.csv');
    await file.writeAsString(buffer.toString());
    return file.path;
  }

  String _buildCode() {
    const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    return List.generate(
      6,
      (_) => alphabet[_random.nextInt(alphabet.length)],
    ).join();
  }

  void _copyRoster({
    required WriteBatch batch,
    required DocumentReference<Map<String, dynamic>> gameRef,
    required String side,
    required List<Player> players,
  }) {
    for (final player in players) {
      final playerRef =
          gameRef.collection('rosters').doc(side).collection('players').doc();
      batch.set(playerRef, {
        'jerseyNumber': player.jerseyNumber,
        'firstName': player.firstName,
        'lastName': player.lastName,
        'pronunciation': player.pronunciation,
        'position': player.position,
      });
    }
  }
  String _csvEscape(String value) {
    final escaped = value.replaceAll('"', '""');
    return '"$escaped"';
  }
}
