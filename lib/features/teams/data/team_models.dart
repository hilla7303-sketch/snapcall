import 'package:cloud_firestore/cloud_firestore.dart';

class Team {
  const Team({
    required this.id,
    required this.ownerUid,
    required this.name,
    required this.createdAt,
  });

  final String id;
  final String ownerUid;
  final String name;
  final DateTime? createdAt;

  factory Team.fromFirestore(DocumentSnapshot<Map<String, dynamic>> doc) {
    final data = doc.data() ?? <String, dynamic>{};
    return Team(
      id: doc.id,
      ownerUid: data['ownerUid'] as String? ?? '',
      name: data['name'] as String? ?? '',
      createdAt: (data['createdAt'] as Timestamp?)?.toDate(),
    );
  }
}

class Player {
  const Player({
    required this.id,
    required this.jerseyNumber,
    required this.firstName,
    required this.lastName,
    this.position,
    this.pronunciation,
  });

  final String id;
  final String jerseyNumber;
  final String firstName;
  final String lastName;
  final String? position;
  final String? pronunciation;

  String get fullName => '$firstName $lastName'.trim();

  factory Player.fromFirestore(DocumentSnapshot<Map<String, dynamic>> doc) {
    final data = doc.data() ?? <String, dynamic>{};
    return Player(
      id: doc.id,
      jerseyNumber: data['jerseyNumber'] as String? ?? '',
      firstName: data['firstName'] as String? ?? '',
      lastName: data['lastName'] as String? ?? '',
      position: data['position'] as String?,
      pronunciation: data['pronunciation'] as String?,
    );
  }
}
