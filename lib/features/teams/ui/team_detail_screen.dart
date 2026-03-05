import 'package:flutter/material.dart';

import '../../../core/utils/validators.dart';
import '../data/team_models.dart';
import '../data/teams_repository.dart';

class TeamDetailScreen extends StatelessWidget {
  const TeamDetailScreen({
    required this.repository,
    required this.team,
    super.key,
  });

  final TeamsRepository repository;
  final Team team;

  Future<void> _showTeamNameDialog(BuildContext context) async {
    final controller = TextEditingController(text: team.name);
    try {
      await showDialog<void>(
        context: context,
        builder: (context) {
          final formKey = GlobalKey<FormState>();
          bool isSaving = false;

          return StatefulBuilder(
            builder: (context, setState) {
              return AlertDialog(
                title: const Text('Edit team'),
                content: Form(
                  key: formKey,
                  child: TextFormField(
                    controller: controller,
                    validator: (value) =>
                        Validators.required(value, label: 'Team name'),
                    decoration: const InputDecoration(labelText: 'Team name'),
                  ),
                ),
                actions: [
                  TextButton(
                    onPressed: isSaving ? null : () => Navigator.of(context).pop(),
                    child: const Text('Cancel'),
                  ),
                  TextButton(
                    onPressed: isSaving
                        ? null
                        : () async {
                            if (!formKey.currentState!.validate()) {
                              return;
                            }
                            setState(() => isSaving = true);
                            try {
                              await repository.renameTeam(
                                teamId: team.id,
                                name: controller.text,
                              );
                              if (context.mounted) {
                                Navigator.of(context).pop();
                              }
                            } on Exception catch (error) {
                              if (!context.mounted) {
                                return;
                              }
                              ScaffoldMessenger.of(context).showSnackBar(
                                SnackBar(content: Text(error.toString())),
                              );
                              setState(() => isSaving = false);
                            }
                          },
                    child: Text(isSaving ? 'Saving...' : 'Save'),
                  ),
                ],
              );
            },
          );
        },
      );
    } finally {
      controller.dispose();
    }
  }

  Future<void> _confirmDeleteTeam(BuildContext context) async {
    final shouldDelete = await showDialog<bool>(
          context: context,
          builder: (context) => AlertDialog(
            title: const Text('Delete team?'),
            content: const Text('This removes the roster and all players.'),
            actions: [
              TextButton(
                onPressed: () => Navigator.of(context).pop(false),
                child: const Text('Cancel'),
              ),
              TextButton(
                onPressed: () => Navigator.of(context).pop(true),
                child: const Text('Delete'),
              ),
            ],
          ),
        ) ??
        false;

    if (!shouldDelete) {
      return;
    }

    await repository.deleteTeam(team.id);
    if (context.mounted) {
      Navigator.of(context).pop();
    }
  }

  Future<void> _showPlayerDialog(
    BuildContext context, {
    Player? player,
  }) async {
    final jerseyController = TextEditingController(text: player?.jerseyNumber);
    final firstController = TextEditingController(text: player?.firstName);
    final lastController = TextEditingController(text: player?.lastName);
    final positionController = TextEditingController(text: player?.position);
    final pronunciationController =
        TextEditingController(text: player?.pronunciation);

    try {
      await showDialog<void>(
        context: context,
        builder: (context) {
          final formKey = GlobalKey<FormState>();
          bool isSaving = false;

          return StatefulBuilder(
            builder: (context, setState) {
              return AlertDialog(
                title: Text(player == null ? 'Add player' : 'Edit player'),
                content: SingleChildScrollView(
                  child: Form(
                    key: formKey,
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        TextFormField(
                          controller: jerseyController,
                          keyboardType: TextInputType.number,
                          validator: (value) =>
                              Validators.required(value, label: 'Jersey'),
                          decoration: const InputDecoration(labelText: 'Jersey'),
                        ),
                        const SizedBox(height: 12),
                        TextFormField(
                          controller: firstController,
                          validator: (value) =>
                              Validators.required(value, label: 'First name'),
                          decoration:
                              const InputDecoration(labelText: 'First name'),
                        ),
                        const SizedBox(height: 12),
                        TextFormField(
                          controller: lastController,
                          validator: (value) =>
                              Validators.required(value, label: 'Last name'),
                          decoration:
                              const InputDecoration(labelText: 'Last name'),
                        ),
                        const SizedBox(height: 12),
                        TextFormField(
                          controller: positionController,
                          decoration:
                              const InputDecoration(labelText: 'Position'),
                        ),
                        const SizedBox(height: 12),
                        TextFormField(
                          controller: pronunciationController,
                          decoration:
                              const InputDecoration(labelText: 'Pronunciation'),
                        ),
                      ],
                    ),
                  ),
                ),
                actions: [
                  if (player != null)
                    TextButton(
                      onPressed: isSaving
                          ? null
                          : () async {
                              setState(() => isSaving = true);
                              try {
                                await repository.deletePlayer(
                                  teamId: team.id,
                                  playerId: player.id,
                                );
                                if (context.mounted) {
                                  Navigator.of(context).pop();
                                }
                              } on Exception catch (error) {
                                if (!context.mounted) {
                                  return;
                                }
                                ScaffoldMessenger.of(context).showSnackBar(
                                  SnackBar(content: Text(error.toString())),
                                );
                                setState(() => isSaving = false);
                              }
                            },
                      child: const Text('Delete'),
                    ),
                  TextButton(
                    onPressed: isSaving ? null : () => Navigator.of(context).pop(),
                    child: const Text('Cancel'),
                  ),
                  TextButton(
                    onPressed: isSaving
                        ? null
                        : () async {
                            if (!formKey.currentState!.validate()) {
                              return;
                            }
                            setState(() => isSaving = true);
                            try {
                              await repository.savePlayer(
                                teamId: team.id,
                                playerId: player?.id,
                                jerseyNumber: jerseyController.text,
                                firstName: firstController.text,
                                lastName: lastController.text,
                                position: positionController.text,
                                pronunciation: pronunciationController.text,
                              );
                              if (context.mounted) {
                                Navigator.of(context).pop();
                              }
                            } on Exception catch (error) {
                              if (!context.mounted) {
                                return;
                              }
                              ScaffoldMessenger.of(context).showSnackBar(
                                SnackBar(content: Text(error.toString())),
                              );
                              setState(() => isSaving = false);
                            }
                          },
                    child: Text(isSaving ? 'Saving...' : 'Save'),
                  ),
                ],
              );
            },
          );
        },
      );
    } finally {
      jerseyController.dispose();
      firstController.dispose();
      lastController.dispose();
      positionController.dispose();
      pronunciationController.dispose();
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: Text(team.name),
        actions: [
          IconButton(
            onPressed: () => _showTeamNameDialog(context),
            icon: const Icon(Icons.edit_outlined),
          ),
          IconButton(
            onPressed: () => _confirmDeleteTeam(context),
            icon: const Icon(Icons.delete_outline),
          ),
        ],
      ),
      floatingActionButton: FloatingActionButton.extended(
        onPressed: () => _showPlayerDialog(context),
        label: const Text('Add Player'),
        icon: const Icon(Icons.person_add_alt_1_outlined),
      ),
      body: StreamBuilder<List<Player>>(
        stream: repository.watchPlayers(team.id),
        builder: (context, snapshot) {
          final players = snapshot.data ?? const <Player>[];
          if (snapshot.connectionState == ConnectionState.waiting &&
              players.isEmpty) {
            return const Center(child: CircularProgressIndicator());
          }
          if (players.isEmpty) {
            return const Center(
              child: Padding(
                padding: EdgeInsets.all(24),
                child: Text(
                  'No players yet. Add a roster to make game setup instant.',
                  textAlign: TextAlign.center,
                  style: TextStyle(color: Colors.white70),
                ),
              ),
            );
          }

          return ListView.separated(
            padding: const EdgeInsets.fromLTRB(20, 20, 20, 100),
            itemCount: players.length,
            separatorBuilder: (_, __) => const SizedBox(height: 12),
            itemBuilder: (context, index) {
              final player = players[index];
              return Card(
                child: ListTile(
                  onTap: () => _showPlayerDialog(context, player: player),
                  leading: CircleAvatar(
                    backgroundColor: Colors.white.withValues(alpha: 0.08),
                    child: Text(player.jerseyNumber),
                  ),
                  title: Text(
                    player.fullName,
                    style: const TextStyle(fontWeight: FontWeight.w700),
                  ),
                  subtitle: Text(
                    [
                      if ((player.position ?? '').isNotEmpty) player.position!,
                      if ((player.pronunciation ?? '').isNotEmpty)
                        'Pronounced: ${player.pronunciation}',
                    ].join(' • '),
                    style: const TextStyle(color: Colors.white70),
                  ),
                  trailing: const Icon(Icons.chevron_right),
                ),
              );
            },
          );
        },
      ),
    );
  }
}
