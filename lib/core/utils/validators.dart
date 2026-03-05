class Validators {
  static String? email(String? value) {
    final trimmed = value?.trim() ?? '';
    if (trimmed.isEmpty) {
      return 'Email is required.';
    }
    final emailPattern = RegExp(r'^[^@\s]+@[^@\s]+\.[^@\s]+$');
    if (!emailPattern.hasMatch(trimmed)) {
      return 'Enter a valid email.';
    }
    return null;
  }

  static String? password(String? value) {
    if ((value ?? '').length < 6) {
      return 'Use at least 6 characters.';
    }
    return null;
  }

  static String? required(String? value, {required String label}) {
    if ((value ?? '').trim().isEmpty) {
      return '$label is required.';
    }
    return null;
  }
}
