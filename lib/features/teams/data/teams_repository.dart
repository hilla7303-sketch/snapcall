import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:firebase_auth/firebase_auth.dart';

import 'team_models.dart';

class TeamsRepository {
  TeamsRepository({
    FirebaseFirestore? firestore,
    FirebaseAuth? auth,
  })  : _firestore = firestore ?? FirebaseFirestore.instance,
        _auth = auth ?? FirebaseAuth.instance;

  final FirebaseFirestore _firestore;
  final FirebaseAuth _auth;

  CollectionReference<Map<String, dynamic>> get _teams =>
      _firestore.collection('teams');

  Stream<List<Team>> watchTeams() {
    final uid = _auth.currentUser?.uid;
    if (uid == null) {
      return Stream.value(const []);
    }

    return _teams
        .where('ownerUid', isEqualTo: uid)
        .orderBy('createdAt', descending: true)
        .snapshots()
        .map((snapshot) => snapshot.docs.map(Team.fromFirestore).toList());
  }

  Stream<List<Player>> watchPlayers(String teamId) {
    return _teams
        .doc(teamId)
        .collection('players')
        .orderBy('jerseyNumber')
        .snapshots()
        .map((snapshot) => snapshot.docs.map(Player.fromFirestore).toList());
  }

  Future<List<Team>> fetchTeams() async {
    final uid = _auth.currentUser?.uid;
    if (uid == null) {
      return const [];
    }

    final snapshot = await _teams
        .where('ownerUid', isEqualTo: uid)
        .orderBy('createdAt', descending: true)
        .get();

    return snapshot.docs.map(Team.fromFirestore).toList();
  }

  Future<List<Player>> fetchPlayers(String teamId) async {
    final snapshot = await _teams
        .doc(teamId)
        .collection('players')
        .orderBy('jerseyNumber')
        .get();

    return snapshot.docs.map(Player.fromFirestore).toList();
  }

  Future<void> createTeam(String name) async {
    final uid = _auth.currentUser?.uid;
    if (uid == null) {
      throw StateError('User must be signed in.');
    }
    await _teams.add({
      'ownerUid': uid,
      'name': name.trim(),
      'createdAt': FieldValue.serverTimestamp(),
    });
  }

  Future<void> renameTeam({
    required String teamId,
    required String name,
  }) {
    return _teams.doc(teamId).update({
      'name': name.trim(),
    });
  }

  Future<void> deleteTeam(String teamId) async {
    final players = await _teams.doc(teamId).collection('players').get();
    final batch = _firestore.batch();
    for (final doc in players.docs) {
      batch.delete(doc.reference);
    }
    batch.delete(_teams.doc(teamId));
    await batch.commit();
  }

  Future<void> savePlayer({
    required String teamId,
    required String? playerId,
    required String jerseyNumber,
    required String firstName,
    required String lastName,
    String? position,
    String? pronunciation,
  }) async {
    final normalizedJersey = jerseyNumber.trim();
    await _assertUniqueJersey(
      teamId: teamId,
      jerseyNumber: normalizedJersey,
      excludePlayerId: playerId,
    );

    final payload = {
      'jerseyNumber': normalizedJersey,
      'firstName': firstName.trim(),
      'lastName': lastName.trim(),
      'position': _nullIfBlank(position),
      'pronunciation': _nullIfBlank(pronunciation),
    };

    final playersRef = _teams.doc(teamId).collection('players');
    if (playerId == null) {
      await playersRef.add(payload);
    } else {
      await playersRef.doc(playerId).update(payload);
    }
  }

  Future<void> deletePlayer({
    required String teamId,
    required String playerId,
  }) {
    return _teams.doc(teamId).collection('players').doc(playerId).delete();
  }

  Future<void> _assertUniqueJersey({
    required String teamId,
    required String jerseyNumber,
    required String? excludePlayerId,
  }) async {
    final existing = await _teams
        .doc(teamId)
        .collection('players')
        .where('jerseyNumber', isEqualTo: jerseyNumber)
        .get();

    final duplicate = existing.docs.any((doc) => doc.id != excludePlayerId);
    if (duplicate) {
      throw StateError('Jersey numbers must be unique within a team.');
    }
  }

  String? _nullIfBlank(String? value) {
    final trimmed = value?.trim() ?? '';
    return trimmed.isEmpty ? null : trimmed;
  }
}
