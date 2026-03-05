import 'package:flutter/material.dart';
import 'package:intl/intl.dart';

import '../../game/data/game_repository.dart';
import '../../game/ui/history_game_detail_screen.dart';

class HistoryScreen extends StatelessWidget {
  const HistoryScreen({
    required this.gameRepository,
    super.key,
  });

  final GameRepository gameRepository;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('History'),
      ),
      body: SafeArea(
        child: StreamBuilder<List<HistoryGame>>(
          stream: gameRepository.watchEndedGames(),
          builder: (context, snapshot) {
            final games = snapshot.data ?? const <HistoryGame>[];
            if (!snapshot.hasData) {
              return const Center(child: CircularProgressIndicator());
            }
            if (games.isEmpty) {
              return const Center(
                child: Padding(
                  padding: EdgeInsets.all(24),
                  child: Text(
                    'Ended games will appear here once an announcer ends them.',
                    textAlign: TextAlign.center,
                    style: TextStyle(color: Colors.white70),
                  ),
                ),
              );
            }

            return ListView.separated(
              padding: const EdgeInsets.fromLTRB(20, 16, 20, 24),
              itemCount: games.length,
              separatorBuilder: (_, __) => const SizedBox(height: 12),
              itemBuilder: (context, index) {
                final game = games[index];
                final dateLabel = game.createdAt == null
                    ? 'Date unavailable'
                    : DateFormat('MMM d, y • h:mm a').format(game.createdAt!);
                return Card(
                  child: ListTile(
                    onTap: () {
                      Navigator.of(context).push(
                        MaterialPageRoute<void>(
                          builder: (_) => HistoryGameDetailScreen(
                            gameRepository: gameRepository,
                            game: game,
                          ),
                        ),
                      );
                    },
                    title: Text(
                      '${game.homeTeamName} vs ${game.awayTeamName}',
                      style: const TextStyle(fontWeight: FontWeight.w700),
                    ),
                    subtitle: Text(
                      '$dateLabel • Code ${game.gameCode}',
                      style: const TextStyle(color: Colors.white70),
                    ),
                    trailing: const Icon(Icons.chevron_right),
                  ),
                );
              },
            );
          },
        ),
      ),
    );
  }
}
