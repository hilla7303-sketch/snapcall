import 'package:flutter/material.dart';

import '../../../core/widgets/primary_button.dart';
import '../../teams/data/team_models.dart';
import '../data/game_repository.dart';
import '../engines/formatting_engine.dart';
import '../engines/yardage_engine.dart';

class AnnouncerGameScreen extends StatefulWidget {
  const AnnouncerGameScreen({
    required this.gameRepository,
    required this.launch,
    super.key,
  });

  final GameRepository gameRepository;
  final AnnouncerGameLaunch launch;

  @override
  State<AnnouncerGameScreen> createState() => _AnnouncerGameScreenState();
}

class _AnnouncerGameScreenState extends State<AnnouncerGameScreen> {
  bool _isUndoing = false;
  bool _isEnding = false;

  @override
  Widget build(BuildContext context) {
    return StreamBuilder<GameSummary>(
      stream: widget.gameRepository.watchGame(widget.launch.gameId),
      builder: (context, gameSnapshot) {
        if (!gameSnapshot.hasData) {
          return const Scaffold(
            body: Center(child: CircularProgressIndicator()),
          );
        }

        final summary = gameSnapshot.data!;
        return StreamBuilder<List<Map<String, dynamic>>>(
          stream: widget.gameRepository.watchPendingSubmissions(
            widget.launch.gameId,
          ),
          builder: (context, pendingSnapshot) {
            final pending = pendingSnapshot.data ?? const <Map<String, dynamic>>[];
            return Scaffold(
              appBar: AppBar(
                title: Text(widget.launch.gameCode),
                actions: [
                  IconButton(
                    tooltip: 'Undo last approved play',
                    onPressed: _isUndoing ? null : _undoLastPlay,
                    icon: const Icon(Icons.undo),
                  ),
                ],
              ),
              body: SafeArea(
                child: ListView(
                  padding: const EdgeInsets.fromLTRB(20, 12, 20, 24),
                  children: [
                    Card(
                      child: Padding(
                        padding: const EdgeInsets.all(16),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              '${widget.launch.homeTeamName} vs ${widget.launch.awayTeamName}',
                              style: Theme.of(context)
                                  .textTheme
                                  .titleLarge
                                  ?.copyWith(fontWeight: FontWeight.w700),
                            ),
                            const SizedBox(height: 8),
                            Wrap(
                              spacing: 12,
                              runSpacing: 8,
                              children: [
                                _MetaChip(
                                  label: 'Status ${summary.status.toUpperCase()}',
                                ),
                                _MetaChip(
                                  label: 'Possession ${summary.possession.toUpperCase()}',
                                ),
                                _MetaChip(
                                  label: 'Direction ${summary.direction}',
                                ),
                              ],
                            ),
                            const SizedBox(height: 12),
                            OutlinedButton(
                              onPressed: _isUndoing ? null : _undoLastPlay,
                              child: Text(
                                _isUndoing
                                    ? 'Undoing...'
                                    : 'Undo Last Approved Play',
                              ),
                            ),
                            const SizedBox(height: 10),
                            OutlinedButton(
                              onPressed: summary.status == 'ended' || _isEnding
                                  ? null
                                  : _endGame,
                              child: Text(
                                _isEnding ? 'Ending...' : 'End Game',
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                    const SizedBox(height: 16),
                    if (pending.isEmpty)
                      const Card(
                        child: Padding(
                          padding: EdgeInsets.all(20),
                          child: Text(
                            'No pending submissions yet. Spotters will appear here in real time.',
                            style: TextStyle(color: Colors.white70),
                          ),
                        ),
                      )
                    else
                      ...pending.map(
                        (submission) => Padding(
                          padding: const EdgeInsets.only(bottom: 12),
                          child: _PendingSubmissionTile(
                            submission: submission,
                            onOpen: () => _openSubmission(submission),
                          ),
                        ),
                      ),
                  ],
                ),
              ),
            );
          },
        );
      },
    );
  }

  Future<void> _openSubmission(Map<String, dynamic> submission) async {
    final summary = await widget.gameRepository.watchGame(widget.launch.gameId).first;
    if (!mounted) {
      return;
    }

    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Theme.of(context).colorScheme.surface,
      builder: (context) => _SubmissionReviewSheet(
        gameRepository: widget.gameRepository,
        gameId: widget.launch.gameId,
        summary: summary,
        submission: submission,
      ),
    );
  }

  Future<void> _undoLastPlay() async {
    setState(() => _isUndoing = true);
    try {
      await widget.gameRepository.undoLastApprovedPlay(widget.launch.gameId);
      if (!mounted) {
        return;
      }
      setState(() => _isUndoing = false);
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Last approved play undone.')),
      );
    } on Exception catch (error) {
      if (!mounted) {
        return;
      }
      setState(() => _isUndoing = false);
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(error.toString())),
      );
    }
  }

  Future<void> _endGame() async {
    setState(() => _isEnding = true);
    try {
      await widget.gameRepository.endGame(widget.launch.gameId);
      if (!mounted) {
        return;
      }
      setState(() => _isEnding = false);
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Game ended. It now appears in History.')),
      );
    } on Exception catch (error) {
      if (!mounted) {
        return;
      }
      setState(() => _isEnding = false);
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(error.toString())),
      );
    }
  }
}

class _PendingSubmissionTile extends StatelessWidget {
  const _PendingSubmissionTile({
    required this.submission,
    required this.onOpen,
  });

  final Map<String, dynamic> submission;
  final VoidCallback onOpen;

  @override
  Widget build(BuildContext context) {
    return Card(
      child: ListTile(
        onTap: onOpen,
        title: Text(
          submission['finalText'] as String? ?? 'Pending play',
          style: const TextStyle(fontWeight: FontWeight.w700),
        ),
        subtitle: Text(
          [
            submission['spotterDisplayName'] as String? ?? 'Spotter',
            'Start ${submission['startYard'] ?? '--'}',
            'End ${submission['endYard'] ?? '--'}',
            'Yards ${submission['yards'] ?? '--'}',
          ].join(' • '),
          style: const TextStyle(color: Colors.white70),
        ),
        trailing: const Icon(Icons.chevron_right),
      ),
    );
  }
}

class _MetaChip extends StatelessWidget {
  const _MetaChip({required this.label});

  final String label;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
      decoration: BoxDecoration(
        color: Colors.white.withValues(alpha: 0.06),
        borderRadius: BorderRadius.circular(16),
      ),
      child: Text(
        label,
        style: const TextStyle(
          color: Colors.white70,
          fontWeight: FontWeight.w600,
        ),
      ),
    );
  }
}

class _SubmissionReviewSheet extends StatefulWidget {
  const _SubmissionReviewSheet({
    required this.gameRepository,
    required this.gameId,
    required this.summary,
    required this.submission,
  });

  final GameRepository gameRepository;
  final String gameId;
  final GameSummary summary;
  final Map<String, dynamic> submission;

  @override
  State<_SubmissionReviewSheet> createState() => _SubmissionReviewSheetState();
}

class _SubmissionReviewSheetState extends State<_SubmissionReviewSheet> {
  late String _playType;
  late String _offenseTeam;
  late bool _turnover;
  late int _startYard;
  late int _endYard;
  late int _yardsOverride;
  String? _offensePlayerId;
  String? _defensePlayerId;
  bool _isApproving = false;

  @override
  void initState() {
    super.initState();
    _playType = widget.submission['playType'] as String? ?? 'run';
    _offenseTeam = widget.submission['offenseTeam'] as String? ?? widget.summary.possession;
    _turnover = widget.submission['turnover'] as bool? ?? false;
    _startYard = widget.submission['startYard'] as int? ?? 0;
    _endYard = widget.submission['endYard'] as int? ?? 0;
    _yardsOverride = widget.submission['yards'] as int? ?? 0;
    _offensePlayerId = widget.submission['offensePlayerId'] as String?;
    _defensePlayerId = widget.submission['defensePlayerId'] as String?;
  }

  @override
  Widget build(BuildContext context) {
    final defenseTeam = _offenseTeam == 'home' ? 'away' : 'home';
    return Padding(
      padding: EdgeInsets.only(
        left: 20,
        right: 20,
        top: 20,
        bottom: MediaQuery.of(context).viewInsets.bottom + 20,
      ),
      child: StreamBuilder<List<Player>>(
        stream: widget.gameRepository.watchRoster(
          gameId: widget.gameId,
          side: _offenseTeam,
        ),
        builder: (context, offenseSnapshot) {
          return StreamBuilder<List<Player>>(
            stream: widget.gameRepository.watchRoster(
              gameId: widget.gameId,
              side: defenseTeam,
            ),
            builder: (context, defenseSnapshot) {
              final offensePlayers = offenseSnapshot.data ?? const <Player>[];
              final defensePlayers = defenseSnapshot.data ?? const <Player>[];
              final offensePlayer =
                  _pickPlayerById(_offensePlayerId, offensePlayers) ??
                      _pickPlayerByJersey(
                        widget.submission['offenseJersey'] as String?,
                        offensePlayers,
                      );
              final defensePlayer =
                  _pickPlayerById(_defensePlayerId, defensePlayers) ??
                      _pickPlayerByJersey(
                        widget.submission['defenseJersey'] as String?,
                        defensePlayers,
                      );
              final computedDirection =
                  _offenseTeam == widget.summary.possession
                      ? widget.summary.direction
                      : (widget.summary.direction == 'LTR' ? 'RTL' : 'LTR');
              final computedYards = YardageEngine.compute(
                startYard: _startYard,
                endYard: _endYard,
                direction: computedDirection,
              );
              final preview = FormattingEngine.format(
                playType: _playType,
                offenseNumber:
                    offensePlayer?.jerseyNumber ??
                    widget.submission['offenseJersey'] as String? ??
                    '',
                offenseName:
                    offensePlayer?.fullName ??
                    widget.submission['offenseName'] as String? ??
                    '',
                defenseNumber:
                    defensePlayer?.jerseyNumber ??
                    widget.submission['defenseJersey'] as String?,
                defenseName:
                    defensePlayer?.fullName ??
                    widget.submission['defenseName'] as String?,
                yards: _yardsOverride,
              );

              return SingleChildScrollView(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Text(
                      'Read Mode',
                      style: Theme.of(context)
                          .textTheme
                          .headlineSmall
                          ?.copyWith(fontWeight: FontWeight.w700),
                    ),
                    const SizedBox(height: 8),
                    Text(
                      preview,
                      style: Theme.of(context)
                          .textTheme
                          .headlineSmall
                          ?.copyWith(fontWeight: FontWeight.w600),
                    ),
                    const SizedBox(height: 8),
                    if ((offensePlayer?.pronunciation ?? '').isNotEmpty)
                      Text(
                        'Pronunciation: ${offensePlayer!.pronunciation}',
                        style: const TextStyle(color: Colors.white70),
                      ),
                    const SizedBox(height: 20),
                    const Text(
                      'Edit',
                      style: TextStyle(
                        fontSize: 18,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                    const SizedBox(height: 12),
                    SegmentedButton<String>(
                      segments: const [
                        ButtonSegment<String>(
                          value: 'home',
                          label: Text('Home Offense'),
                        ),
                        ButtonSegment<String>(
                          value: 'away',
                          label: Text('Away Offense'),
                        ),
                      ],
                      selected: <String>{_offenseTeam},
                      onSelectionChanged: (selection) {
                        setState(() {
                          _offenseTeam = selection.first;
                          _offensePlayerId = null;
                          _defensePlayerId = null;
                        });
                      },
                    ),
                    const SizedBox(height: 12),
                    DropdownButtonFormField<String>(
                      initialValue: _playType,
                      items: const [
                        DropdownMenuItem(value: 'run', child: Text('Run')),
                        DropdownMenuItem(
                          value: 'pass_complete',
                          child: Text('Pass Complete'),
                        ),
                        DropdownMenuItem(
                          value: 'incomplete',
                          child: Text('Incomplete'),
                        ),
                        DropdownMenuItem(
                          value: 'tackle',
                          child: Text('Tackle'),
                        ),
                        DropdownMenuItem(value: 'sack', child: Text('Sack')),
                        DropdownMenuItem(value: 'int', child: Text('INT')),
                        DropdownMenuItem(value: 'td', child: Text('TD')),
                      ],
                      onChanged: (value) {
                        if (value == null) {
                          return;
                        }
                        setState(() => _playType = value);
                      },
                      decoration: const InputDecoration(labelText: 'Play Type'),
                    ),
                    const SizedBox(height: 12),
                    DropdownButtonFormField<String>(
                      initialValue: offensePlayer?.id,
                      items: offensePlayers
                          .map(
                            (player) => DropdownMenuItem(
                              value: player.id,
                              child: Text(
                                '#${player.jerseyNumber} ${player.fullName}',
                              ),
                            ),
                          )
                          .toList(),
                      onChanged: (value) {
                        setState(() => _offensePlayerId = value);
                      },
                      decoration: const InputDecoration(labelText: 'Offense Player'),
                    ),
                    const SizedBox(height: 12),
                    DropdownButtonFormField<String?>(
                      initialValue: defensePlayer?.id,
                      items: [
                        const DropdownMenuItem<String?>(
                          value: null,
                          child: Text('No defender'),
                        ),
                        ...defensePlayers.map(
                          (player) => DropdownMenuItem<String?>(
                            value: player.id,
                            child: Text(
                              '#${player.jerseyNumber} ${player.fullName}',
                            ),
                          ),
                        ),
                      ],
                      onChanged: (value) {
                        setState(() => _defensePlayerId = value);
                      },
                      decoration: const InputDecoration(labelText: 'Defense Player'),
                    ),
                    const SizedBox(height: 12),
                    Row(
                      children: [
                        Expanded(
                          child: TextFormField(
                            initialValue: _startYard.toString(),
                            keyboardType: TextInputType.number,
                            decoration:
                                const InputDecoration(labelText: 'Start Yard'),
                            onChanged: (value) {
                              setState(() {
                                _startYard = _parseYard(value, _startYard);
                                if (_yardsOverride == computedYards) {
                                  _yardsOverride = YardageEngine.compute(
                                    startYard: _startYard,
                                    endYard: _endYard,
                                    direction: computedDirection,
                                  );
                                }
                              });
                            },
                          ),
                        ),
                        const SizedBox(width: 12),
                        Expanded(
                          child: TextFormField(
                            initialValue: _endYard.toString(),
                            keyboardType: TextInputType.number,
                            decoration:
                                const InputDecoration(labelText: 'End Yard'),
                            onChanged: (value) {
                              setState(() {
                                _endYard = _parseYard(value, _endYard);
                                if (_yardsOverride == computedYards) {
                                  _yardsOverride = YardageEngine.compute(
                                    startYard: _startYard,
                                    endYard: _endYard,
                                    direction: computedDirection,
                                  );
                                }
                              });
                            },
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 12),
                    TextFormField(
                      initialValue: _yardsOverride.toString(),
                      keyboardType: TextInputType.number,
                      decoration: InputDecoration(
                        labelText: 'Yards Override',
                        helperText: 'Computed: $computedYards',
                      ),
                      onChanged: (value) {
                        setState(() {
                          _yardsOverride = int.tryParse(value) ?? _yardsOverride;
                        });
                      },
                    ),
                    const SizedBox(height: 12),
                    SwitchListTile(
                      value: _turnover,
                      onChanged: (value) {
                        setState(() => _turnover = value);
                      },
                      title: const Text('Turnover'),
                      contentPadding: EdgeInsets.zero,
                    ),
                    const SizedBox(height: 16),
                    PrimaryButton(
                      label: _isApproving ? 'Approving...' : 'Approve',
                      onPressed: offensePlayer == null || _isApproving
                          ? null
                          : () => _approve(
                                offensePlayer: offensePlayer,
                                defensePlayer: defensePlayer,
                                preview: preview,
                              ),
                    ),
                  ],
                ),
              );
            },
          );
        },
      ),
    );
  }

  int _parseYard(String value, int fallback) {
    final parsed = int.tryParse(value);
    if (parsed == null) {
      return fallback;
    }
    return parsed.clamp(0, 100);
  }

  Player? _pickPlayerById(String? id, List<Player> players) {
    if (id == null) {
      return null;
    }
    for (final player in players) {
      if (player.id == id) {
        return player;
      }
    }
    return null;
  }

  Player? _pickPlayerByJersey(String? jersey, List<Player> players) {
    if (jersey == null) {
      return null;
    }
    for (final player in players) {
      if (player.jerseyNumber == jersey) {
        return player;
      }
    }
    return null;
  }

  Future<void> _approve({
    required Player offensePlayer,
    required Player? defensePlayer,
    required String preview,
  }) async {
    setState(() => _isApproving = true);
    try {
      await widget.gameRepository.approveSubmission(
        gameId: widget.gameId,
        submissionId: widget.submission['id'] as String,
        overrides: {
          'playType': _playType,
          'offenseTeam': _offenseTeam,
          'offensePlayerId': offensePlayer.id,
          'offenseJersey': offensePlayer.jerseyNumber,
          'offenseName': offensePlayer.fullName,
          'defensePlayerId': defensePlayer?.id,
          'defenseJersey': defensePlayer?.jerseyNumber,
          'defenseName': defensePlayer?.fullName,
          'startYard': _startYard,
          'endYard': _endYard,
          'yards': _yardsOverride,
          'turnover': _turnover,
          'finalText': preview,
        },
      );
      if (!mounted) {
        return;
      }
      Navigator.of(context).pop();
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Play approved.')),
      );
    } on Exception catch (error) {
      if (!mounted) {
        return;
      }
      setState(() => _isApproving = false);
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(error.toString())),
      );
    }
  }
}
