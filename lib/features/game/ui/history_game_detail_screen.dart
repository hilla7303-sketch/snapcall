import 'package:flutter/material.dart';
import 'package:intl/intl.dart';

import '../data/game_repository.dart';

class HistoryGameDetailScreen extends StatefulWidget {
  const HistoryGameDetailScreen({
    required this.gameRepository,
    required this.game,
    super.key,
  });

  final GameRepository gameRepository;
  final HistoryGame game;

  @override
  State<HistoryGameDetailScreen> createState() => _HistoryGameDetailScreenState();
}

class _HistoryGameDetailScreenState extends State<HistoryGameDetailScreen> {
  bool _isExporting = false;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: Text(widget.game.gameCode),
      ),
      body: SafeArea(
        child: Column(
          children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(20, 12, 20, 12),
              child: Card(
                child: Padding(
                  padding: const EdgeInsets.all(16),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      Text(
                        '${widget.game.homeTeamName} vs ${widget.game.awayTeamName}',
                        style: Theme.of(context)
                            .textTheme
                            .titleLarge
                            ?.copyWith(fontWeight: FontWeight.w700),
                      ),
                      const SizedBox(height: 8),
                      Text(
                        widget.game.createdAt == null
                            ? 'Ended game'
                            : DateFormat('MMMM d, y • h:mm a')
                                .format(widget.game.createdAt!),
                        style: const TextStyle(color: Colors.white70),
                      ),
                      const SizedBox(height: 12),
                      OutlinedButton(
                        onPressed: _isExporting ? null : _exportCsv,
                        child: Text(
                          _isExporting ? 'Exporting...' : 'Export CSV',
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ),
            Expanded(
              child: StreamBuilder<List<ApprovedPlay>>(
                stream: widget.gameRepository.watchApprovedPlays(widget.game.gameId),
                builder: (context, snapshot) {
                  final plays = snapshot.data ?? const <ApprovedPlay>[];
                  if (!snapshot.hasData) {
                    return const Center(child: CircularProgressIndicator());
                  }
                  if (plays.isEmpty) {
                    return const Center(
                      child: Text(
                        'No approved plays were recorded.',
                        style: TextStyle(color: Colors.white70),
                      ),
                    );
                  }

                  return ListView.separated(
                    padding: const EdgeInsets.fromLTRB(20, 0, 20, 24),
                    itemCount: plays.length,
                    separatorBuilder: (_, __) => const SizedBox(height: 10),
                    itemBuilder: (context, index) {
                      final play = plays[index];
                      final timestamp = play.approvedAt == null
                          ? 'Pending timestamp'
                          : DateFormat('h:mm:ss a').format(play.approvedAt!);
                      return Card(
                        child: ListTile(
                          title: Text(
                            play.finalText,
                            style: TextStyle(
                              fontWeight: FontWeight.w600,
                              decoration: play.isUndone
                                  ? TextDecoration.lineThrough
                                  : TextDecoration.none,
                            ),
                          ),
                          subtitle: Text(
                            '$timestamp • ${play.playType} • ${play.yards} yards',
                            style: const TextStyle(color: Colors.white70),
                          ),
                          trailing: play.isUndone
                              ? const Icon(Icons.undo, color: Colors.white70)
                              : null,
                        ),
                      );
                    },
                  );
                },
              ),
            ),
          ],
        ),
      ),
    );
  }

  Future<void> _exportCsv() async {
    setState(() => _isExporting = true);
    try {
      final path = await widget.gameRepository.exportGameCsv(
        gameId: widget.game.gameId,
        gameCode: widget.game.gameCode,
      );
      if (!mounted) {
        return;
      }
      setState(() => _isExporting = false);
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('CSV saved to $path')),
      );
    } on Exception catch (error) {
      if (!mounted) {
        return;
      }
      setState(() => _isExporting = false);
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(error.toString())),
      );
    }
  }
}
