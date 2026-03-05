import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:firebase_auth/firebase_auth.dart';

class UserAccount {
  const UserAccount({
    required this.email,
    required this.displayName,
    required this.trialGamesRemaining,
    required this.subscriptionStatus,
  });

  final String email;
  final String displayName;
  final int trialGamesRemaining;
  final String subscriptionStatus;

  bool get canCreateGame =>
      subscriptionStatus == 'active' || trialGamesRemaining > 0;

  factory UserAccount.fromFirestore(DocumentSnapshot<Map<String, dynamic>> doc) {
    final data = doc.data() ?? <String, dynamic>{};
    return UserAccount(
      email: data['email'] as String? ?? '',
      displayName: data['displayName'] as String? ?? '',
      trialGamesRemaining: data['trialGamesRemaining'] as int? ?? 0,
      subscriptionStatus: data['subscriptionStatus'] as String? ?? 'trial',
    );
  }
}

class AuthRepository {
  AuthRepository({
    FirebaseAuth? auth,
    FirebaseFirestore? firestore,
  })  : _auth = auth ?? FirebaseAuth.instance,
        _firestore = firestore ?? FirebaseFirestore.instance;

  final FirebaseAuth _auth;
  final FirebaseFirestore _firestore;

  Stream<User?> authStateChanges() => _auth.authStateChanges();

  Stream<UserAccount?> watchUserAccount() {
    final user = _auth.currentUser;
    if (user == null) {
      return Stream.value(null);
    }

    return _firestore
        .collection('users')
        .doc(user.uid)
        .snapshots()
        .map((snapshot) {
      if (!snapshot.exists) {
        return null;
      }
      return UserAccount.fromFirestore(snapshot);
    });
  }

  User? get currentUser => _auth.currentUser;

  Future<void> signIn({
    required String email,
    required String password,
  }) {
    return _auth.signInWithEmailAndPassword(
      email: email.trim(),
      password: password,
    );
  }

  Future<void> signUp({
    required String email,
    required String password,
  }) async {
    final credential = await _auth.createUserWithEmailAndPassword(
      email: email.trim(),
      password: password,
    );
    await _firestore.collection('users').doc(credential.user!.uid).set({
      'email': email.trim(),
      'displayName': '',
      'createdAt': FieldValue.serverTimestamp(),
      'trialGamesRemaining': 1,
      'subscriptionStatus': 'trial',
    });
  }

  Future<void> signOut() => _auth.signOut();

  void dispose() {}
}
