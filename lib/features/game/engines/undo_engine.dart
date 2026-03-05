class UndoEngine {
  static bool canUndoSpotter({
    required bool isLastSubmission,
    required String status,
  }) {
    return isLastSubmission && status == 'pending';
  }

  static bool canUndoAnnouncer({
    required bool isLastApprovedPlay,
    required bool isUndone,
  }) {
    return isLastApprovedPlay && !isUndone;
  }
}
