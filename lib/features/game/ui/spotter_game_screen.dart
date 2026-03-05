import 'package:flutter/material.dart';

import '../../../core/widgets/primary_button.dart';
import '../data/game_repository.dart';
import '../engines/formatting_engine.dart';
import '../engines/yardage_engine.dart';
import '../../teams/data/team_models.dart';

class SpotterGameScreen extends StatefulWidget {
  const SpotterGameScreen({
    required this.gameRepository,
    required this.joinResult,
    super.key,
  });

  final GameRepository gameRepository;
  final JoinGameResult joinResult;

  @override
  State<SpotterGameScreen> createState() => _SpotterGameScreenState();
}

class _SpotterGameScreenState extends State<SpotterGameScreen> {
  static const _playTypes = <_PlayTypeOption>[
    _PlayTypeOption(id: 'run', label: 'Run'),
    _PlayTypeOption(id: 'pass_complete', label: 'Pass'),
    _PlayTypeOption(id: 'incomplete', label: 'Incomplete'),
    _PlayTypeOption(id: 'tackle', label: 'Tackle'),
    _PlayTypeOption(id: 'sack', label: 'Sack'),
    _PlayTypeOption(id: 'int', label: 'INT'),
    _PlayTypeOption(id: 'td', label: 'TD'),
  ];

  String? _offenseTeam;
  Player? _selectedOffense;
  Player? _selectedDefense;
  String? _playType;
  int? _startYard;
  int? _endYard;
  bool _isSubmitting = false;
  bool _isUndoing = false;

  @override
  Widget build(BuildContext context) {
    return StreamBuilder<GameSummary>(
      stream: widget.gameRepository.watchGame(widget.joinResult.gameId),
      builder: (context, gameSnapshot) {
        if (!gameSnapshot.hasData) {
          return const Scaffold(
            body: Center(child: CircularProgressIndicator()),
          );
        }

        final summary = gameSnapshot.data!;
        final effectiveOffenseTeam = _offenseTeam ?? summary.possession;
        final defenseTeam = effectiveOffenseTeam == 'home' ? 'away' : 'home';
        final direction = _directionForOffense(
          selectedOffense: effectiveOffenseTeam,
          summary: summary,
        );

        return StreamBuilder<List<Player>>(
          stream: widget.gameRepository.watchRoster(
            gameId: widget.joinResult.gameId,
            side: effectiveOffenseTeam,
          ),
          builder: (context, offenseSnapshot) {
            return StreamBuilder<List<Player>>(
              stream: widget.gameRepository.watchRoster(
                gameId: widget.joinResult.gameId,
                side: defenseTeam,
              ),
              builder: (context, defenseSnapshot) {
                final offensePlayers = offenseSnapshot.data ?? const <Player>[];
                final defensePlayers = defenseSnapshot.data ?? const <Player>[];
                final selectedOffense = _resolveSelection(
                  current: _selectedOffense,
                  players: offensePlayers,
                );
                final selectedDefense = _resolveSelection(
                  current: _selectedDefense,
                  players: defensePlayers,
                );
                final yards = (_startYard != null && _endYard != null)
                    ? YardageEngine.compute(
                        startYard: _startYard!,
                        endYard: _endYard!,
                        direction: direction,
                      )
                    : null;
                final preview = _buildPreview(
                  selectedOffense: selectedOffense,
                  selectedDefense: selectedDefense,
                  yards: yards,
                );

                return Scaffold(
                  appBar: AppBar(
                    title: Text(widget.joinResult.gameCode),
                    actions: [
                      Padding(
                        padding: const EdgeInsets.only(right: 16),
                        child: Center(
                          child: Text(
                            summary.status.toUpperCase(),
                            style: const TextStyle(
                              color: Colors.white70,
                              fontWeight: FontWeight.w600,
                            ),
                          ),
                        ),
                      ),
                    ],
                  ),
                  body: SafeArea(
                    child: StreamBuilder<Map<String, dynamic>?>(
                      stream: widget.gameRepository
                          .watchLatestPendingSubmissionForGame(
                        widget.joinResult.gameId,
                      ),
                      builder: (context, pendingSnapshot) {
                        final latestPending = pendingSnapshot.data;
                        return ListView(
                          padding: const EdgeInsets.fromLTRB(20, 12, 20, 24),
                          children: [
                            _SectionCard(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.stretch,
                                children: [
                                  Text(
                                    '${widget.joinResult.homeTeamName} vs ${widget.joinResult.awayTeamName}',
                                    style: Theme.of(context)
                                        .textTheme
                                        .titleLarge
                                        ?.copyWith(fontWeight: FontWeight.w700),
                                  ),
                                  const SizedBox(height: 8),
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
                                    selected: <String>{effectiveOffenseTeam},
                                    onSelectionChanged: (selection) {
                                      setState(() {
                                        _offenseTeam = selection.first;
                                        _selectedOffense = null;
                                        _selectedDefense = null;
                                      });
                                    },
                                  ),
                                  const SizedBox(height: 10),
                                  Text(
                                    'Direction: $direction',
                                    style: const TextStyle(color: Colors.white70),
                                  ),
                                ],
                              ),
                            ),
                            const SizedBox(height: 16),
                            _SectionCard(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.stretch,
                                children: [
                                  _SectionTitle(
                                    title: 'Offense',
                                    subtitle:
                                        'Tap the ball carrier or target jersey.',
                                  ),
                                  const SizedBox(height: 12),
                                  _PlayerGrid(
                                    players: offensePlayers,
                                    selectedPlayerId: selectedOffense?.id,
                                    onSelected: (player) {
                                      setState(() => _selectedOffense = player);
                                    },
                                  ),
                                  const SizedBox(height: 16),
                                  _SectionTitle(
                                    title: 'Defense (Optional)',
                                    subtitle: 'Tap a defender or leave blank.',
                                  ),
                                  const SizedBox(height: 12),
                                  Wrap(
                                    spacing: 10,
                                    runSpacing: 10,
                                    children: [
                                      OutlinedButton(
                                        onPressed: () {
                                          setState(() => _selectedDefense = null);
                                        },
                                        child: const Text('Clear'),
                                      ),
                                      ...defensePlayers.map(
                                        (player) => _JerseyButton(
                                          player: player,
                                          isSelected:
                                              selectedDefense?.id == player.id,
                                          onTap: () {
                                            setState(
                                              () => _selectedDefense = player,
                                            );
                                          },
                                        ),
                                      ),
                                    ],
                                  ),
                                ],
                              ),
                            ),
                            const SizedBox(height: 16),
                            _SectionCard(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.stretch,
                                children: [
                                  const _SectionTitle(
                                    title: 'Play Type',
                                    subtitle: 'Keep this to one tap.',
                                  ),
                                  const SizedBox(height: 12),
                                  Wrap(
                                    spacing: 10,
                                    runSpacing: 10,
                                    children: _playTypes
                                        .map(
                                          (option) => ChoiceChip(
                                            label: Text(option.label),
                                            selected: _playType == option.id,
                                            onSelected: (_) {
                                              setState(() => _playType = option.id);
                                            },
                                          ),
                                        )
                                        .toList(),
                                  ),
                                ],
                              ),
                            ),
                            const SizedBox(height: 16),
                            _SectionCard(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.stretch,
                                children: [
                                  const _SectionTitle(
                                    title: 'Field',
                                    subtitle:
                                        'Tap once for start, tap again for end. Snaps to whole yards.',
                                  ),
                                  const SizedBox(height: 14),
                                  _FieldPicker(
                                    startYard: _startYard,
                                    endYard: _endYard,
                                    onTapYard: (yard) {
                                      setState(() {
                                        if (_startYard == null || _endYard != null) {
                                          _startYard = yard;
                                          _endYard = null;
                                          return;
                                        }
                                        _endYard = yard;
                                      });
                                    },
                                  ),
                                  const SizedBox(height: 12),
                                  Row(
                                    children: [
                                      Expanded(
                                        child: Text(
                                          'Start: ${_startYard?.toString() ?? '--'}',
                                          style: const TextStyle(
                                            color: Colors.white70,
                                          ),
                                        ),
                                      ),
                                      Expanded(
                                        child: Text(
                                          'End: ${_endYard?.toString() ?? '--'}',
                                          textAlign: TextAlign.center,
                                          style: const TextStyle(
                                            color: Colors.white70,
                                          ),
                                        ),
                                      ),
                                      Expanded(
                                        child: Text(
                                          'Yards: ${yards?.toString() ?? '--'}',
                                          textAlign: TextAlign.end,
                                          style: Theme.of(context)
                                              .textTheme
                                              .titleMedium
                                              ?.copyWith(
                                                fontWeight: FontWeight.w700,
                                              ),
                                        ),
                                      ),
                                    ],
                                  ),
                                ],
                              ),
                            ),
                            const SizedBox(height: 16),
                            if (preview != null)
                              _SectionCard(
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.stretch,
                                  children: [
                                    const _SectionTitle(
                                      title: 'Preview',
                                      subtitle: 'This is what gets sent.',
                                    ),
                                    const SizedBox(height: 10),
                                    Text(
                                      preview,
                                      style: Theme.of(context)
                                          .textTheme
                                          .titleMedium
                                          ?.copyWith(fontWeight: FontWeight.w600),
                                    ),
                                  ],
                                ),
                              ),
                            if (preview != null) const SizedBox(height: 16),
                            PrimaryButton(
                              label: _isSubmitting ? 'Sending...' : 'Send',
                              onPressed: _canSubmit(
                                selectedOffense: selectedOffense,
                                yards: yards,
                              )
                                  ? () => _submit(
                                        effectiveOffenseTeam: effectiveOffenseTeam,
                                        selectedOffense: selectedOffense!,
                                        selectedDefense: selectedDefense,
                                        yards: yards!,
                                      )
                                  : null,
                            ),
                            if (latestPending != null) ...[
                              const SizedBox(height: 16),
                              _SectionCard(
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.stretch,
                                  children: [
                                    const _SectionTitle(
                                      title: 'Last Pending',
                                      subtitle:
                                          'You can undo only your latest unapproved submission.',
                                    ),
                                    const SizedBox(height: 10),
                                    Text(
                                      latestPending['finalText'] as String? ??
                                          'Pending submission',
                                      style: const TextStyle(
                                        color: Colors.white,
                                      ),
                                    ),
                                    const SizedBox(height: 14),
                                    OutlinedButton(
                                      onPressed:
                                          _isUndoing ? null : () => _undoLatest(),
                                      child: Text(
                                        _isUndoing
                                            ? 'Undoing...'
                                            : 'Undo Last Pending',
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                            ],
                          ],
                        );
                      },
                    ),
                  ),
                );
              },
            );
          },
        );
      },
    );
  }

  String _directionForOffense({
    required String selectedOffense,
    required GameSummary summary,
  }) {
    if (selectedOffense == summary.possession) {
      return summary.direction;
    }
    return summary.direction == 'LTR' ? 'RTL' : 'LTR';
  }

  Player? _resolveSelection({
    required Player? current,
    required List<Player> players,
  }) {
    if (current == null) {
      return null;
    }
    for (final player in players) {
      if (player.id == current.id) {
        return player;
      }
    }
    return null;
  }

  bool _canSubmit({
    required Player? selectedOffense,
    required int? yards,
  }) {
    return !_isSubmitting &&
        _playType != null &&
        selectedOffense != null &&
        _startYard != null &&
        _endYard != null &&
        yards != null;
  }

  String? _buildPreview({
    required Player? selectedOffense,
    required Player? selectedDefense,
    required int? yards,
  }) {
    if (_playType == null ||
        selectedOffense == null ||
        _startYard == null ||
        _endYard == null ||
        yards == null) {
      return null;
    }

    return FormattingEngine.format(
      playType: _playType!,
      offenseNumber: selectedOffense.jerseyNumber,
      offenseName: selectedOffense.fullName,
      defenseNumber: selectedDefense?.jerseyNumber,
      defenseName: selectedDefense?.fullName,
      yards: yards,
    );
  }

  Future<void> _submit({
    required String effectiveOffenseTeam,
    required Player selectedOffense,
    required Player? selectedDefense,
    required int yards,
  }) async {
    setState(() => _isSubmitting = true);
    try {
      await widget.gameRepository.submitSpotterPlay(
        gameId: widget.joinResult.gameId,
        playType: _playType!,
        offenseTeam: effectiveOffenseTeam,
        offensePlayerId: selectedOffense.id,
        offenseJersey: selectedOffense.jerseyNumber,
        offenseName: selectedOffense.fullName,
        defensePlayerId: selectedDefense?.id,
        defenseJersey: selectedDefense?.jerseyNumber,
        defenseName: selectedDefense?.fullName,
        startYard: _startYard!,
        endYard: _endYard!,
        yards: yards,
      );
      if (!mounted) {
        return;
      }
      setState(() {
        _selectedOffense = null;
        _selectedDefense = null;
        _playType = null;
        _startYard = null;
        _endYard = null;
        _isSubmitting = false;
      });
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Submission sent to the announcer.')),
      );
    } on Exception catch (error) {
      if (!mounted) {
        return;
      }
      setState(() => _isSubmitting = false);
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(error.toString())),
      );
    }
  }

  Future<void> _undoLatest() async {
    setState(() => _isUndoing = true);
    try {
      await widget.gameRepository
          .undoLastPendingSubmission(widget.joinResult.gameId);
      if (!mounted) {
        return;
      }
      setState(() => _isUndoing = false);
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Last pending submission removed.')),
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
}

class _PlayTypeOption {
  const _PlayTypeOption({
    required this.id,
    required this.label,
  });

  final String id;
  final String label;
}

class _SectionCard extends StatelessWidget {
  const _SectionCard({required this.child});

  final Widget child;

  @override
  Widget build(BuildContext context) {
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: child,
      ),
    );
  }
}

class _SectionTitle extends StatelessWidget {
  const _SectionTitle({
    required this.title,
    required this.subtitle,
  });

  final String title;
  final String subtitle;

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          title,
          style: Theme.of(context)
              .textTheme
              .titleMedium
              ?.copyWith(fontWeight: FontWeight.w700),
        ),
        const SizedBox(height: 4),
        Text(
          subtitle,
          style: const TextStyle(color: Colors.white70),
        ),
      ],
    );
  }
}

class _PlayerGrid extends StatelessWidget {
  const _PlayerGrid({
    required this.players,
    required this.selectedPlayerId,
    required this.onSelected,
  });

  final List<Player> players;
  final String? selectedPlayerId;
  final ValueChanged<Player> onSelected;

  @override
  Widget build(BuildContext context) {
    if (players.isEmpty) {
      return const Text(
        'No roster loaded for this side yet.',
        style: TextStyle(color: Colors.white70),
      );
    }

    return Wrap(
      spacing: 10,
      runSpacing: 10,
      children: players
          .map(
            (player) => _JerseyButton(
              player: player,
              isSelected: selectedPlayerId == player.id,
              onTap: () => onSelected(player),
            ),
          )
          .toList(),
    );
  }
}

class _JerseyButton extends StatelessWidget {
  const _JerseyButton({
    required this.player,
    required this.isSelected,
    required this.onTap,
  });

  final Player player;
  final bool isSelected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      width: 84,
      height: 72,
      child: FilledButton.tonal(
        style: FilledButton.styleFrom(
          backgroundColor: isSelected
              ? Theme.of(context).colorScheme.primary
              : Colors.white.withValues(alpha: 0.06),
          foregroundColor:
              isSelected ? Colors.black : Theme.of(context).colorScheme.onSurface,
          padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 8),
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(18),
          ),
        ),
        onPressed: onTap,
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Text(
              '#${player.jerseyNumber}',
              style: const TextStyle(fontWeight: FontWeight.w700),
            ),
            const SizedBox(height: 4),
            Text(
              player.lastName.isEmpty ? player.firstName : player.lastName,
              overflow: TextOverflow.ellipsis,
            ),
          ],
        ),
      ),
    );
  }
}

class _FieldPicker extends StatelessWidget {
  const _FieldPicker({
    required this.startYard,
    required this.endYard,
    required this.onTapYard,
  });

  final int? startYard;
  final int? endYard;
  final ValueChanged<int> onTapYard;

  @override
  Widget build(BuildContext context) {
    return LayoutBuilder(
      builder: (context, constraints) {
        final width = constraints.maxWidth;
        return GestureDetector(
          behavior: HitTestBehavior.opaque,
          onTapDown: (details) {
            final yard = YardageEngine.snapToYard(
              tapX: details.localPosition.dx,
              fieldWidth: width,
            );
            onTapYard(yard);
          },
          child: Container(
            height: 84,
            decoration: BoxDecoration(
              borderRadius: BorderRadius.circular(20),
              gradient: const LinearGradient(
                colors: [
                  Color(0xFF0C4A2C),
                  Color(0xFF14532D),
                ],
              ),
              border: Border.all(color: Colors.white.withValues(alpha: 0.08)),
            ),
            child: Stack(
              children: [
                Positioned.fill(
                  child: CustomPaint(
                    painter: _FieldLinesPainter(),
                  ),
                ),
                if (startYard != null)
                  _FieldMarker(
                    yard: startYard!,
                    width: width,
                    color: const Color(0xFF7DD3FC),
                    label: 'S',
                  ),
                if (endYard != null)
                  _FieldMarker(
                    yard: endYard!,
                    width: width,
                    color: const Color(0xFFFDE68A),
                    label: 'E',
                  ),
              ],
            ),
          ),
        );
      },
    );
  }
}

class _FieldMarker extends StatelessWidget {
  const _FieldMarker({
    required this.yard,
    required this.width,
    required this.color,
    required this.label,
  });

  final int yard;
  final double width;
  final Color color;
  final String label;

  @override
  Widget build(BuildContext context) {
    final x = (yard / 100) * width;
    return Positioned(
      left: x.clamp(0, width) - 14,
      top: 14,
      child: Container(
        width: 28,
        height: 28,
        decoration: BoxDecoration(
          color: color,
          shape: BoxShape.circle,
          boxShadow: [
            BoxShadow(
              color: color.withValues(alpha: 0.35),
              blurRadius: 10,
            ),
          ],
        ),
        alignment: Alignment.center,
        child: Text(
          label,
          style: const TextStyle(
            color: Colors.black,
            fontWeight: FontWeight.w800,
          ),
        ),
      ),
    );
  }
}

class _FieldLinesPainter extends CustomPainter {
  @override
  void paint(Canvas canvas, Size size) {
    final majorPaint = Paint()
      ..color = Colors.white.withValues(alpha: 0.18)
      ..strokeWidth = 1.3;
    final minorPaint = Paint()
      ..color = Colors.white.withValues(alpha: 0.08)
      ..strokeWidth = 1;

    for (var yard = 0; yard <= 100; yard += 5) {
      final x = (yard / 100) * size.width;
      final paint = yard % 10 == 0 ? majorPaint : minorPaint;
      canvas.drawLine(Offset(x, 0), Offset(x, size.height), paint);
    }

    final midPaint = Paint()
      ..color = Colors.white.withValues(alpha: 0.15)
      ..strokeWidth = 2;
    canvas.drawLine(
      Offset(0, size.height / 2),
      Offset(size.width, size.height / 2),
      midPaint,
    );
  }

  @override
  bool shouldRepaint(covariant CustomPainter oldDelegate) => false;
}
