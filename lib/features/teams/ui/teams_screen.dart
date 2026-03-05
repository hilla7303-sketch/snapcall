import 'package:flutter/material.dart';

import '../../../core/utils/validators.dart';
import '../../../core/widgets/empty_state.dart';
import '../../../core/widgets/primary_button.dart';
import '../data/team_models.dart';
import '../data/teams_repository.dart';
import 'team_detail_screen.dart';

class TeamsScreen extends StatelessWidget {
  const TeamsScreen({
    required this.repository,
    super.key,
  });

  final TeamsRepository repository;

  Future<void> _showCreateTeamDialog(BuildContext context) async {
    final controller = TextEditingController();
    try {
      await showDialog<void>(
        context: context,
        builder: (context) {
          final formKey = GlobalKey<FormState>();
          bool isSaving = false;

          return StatefulBuilder(
            builder: (context, setState) {
              return AlertDialog(
                title: const Text('Create team'),
                content: Form(
                  key: formKey,
                  child: TextFormField(
                    controller: controller,
                    autofocus: true,
                    validator: (value) =>
                        Validators.required(value, label: 'Team name'),
                    decoration: const InputDecoration(
                      labelText: 'Team name',
                    ),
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
                              await repository.createTeam(controller.text);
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

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('Teams'),
      ),
      floatingActionButton: FloatingActionButton.extended(
        onPressed: () => _showCreateTeamDialog(context),
        label: const Text('New Team'),
        icon: const Icon(Icons.add),
      ),
      body: StreamBuilder<List<Team>>(
        stream: repository.watchTeams(),
        builder: (context, snapshot) {
          final teams = snapshot.data ?? const <Team>[];
          if (snapshot.connectionState == ConnectionState.waiting &&
              teams.isEmpty) {
            return const Center(child: CircularProgressIndicator());
          }
          if (teams.isEmpty) {
            return EmptyState(
              title: 'No teams yet',
              message: 'Create a roster once, then reuse it for live games.',
              action: SizedBox(
                width: 220,
                child: PrimaryButton(
                  label: 'Create Team',
                  onPressed: () => _showCreateTeamDialog(context),
                ),
              ),
            );
          }

          return ListView.separated(
            padding: const EdgeInsets.fromLTRB(20, 20, 20, 100),
            itemCount: teams.length,
            separatorBuilder: (_, __) => const SizedBox(height: 12),
            itemBuilder: (context, index) {
              final team = teams[index];
              return Card(
                child: ListTile(
                  title: Text(
                    team.name,
                    style: const TextStyle(fontWeight: FontWeight.w700),
                  ),
                  subtitle: Text(
                    team.createdAt == null
                        ? 'New roster'
                        : 'Created ${team.createdAt!.toLocal()}',
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(color: Colors.white70),
                  ),
                  trailing: const Icon(Icons.chevron_right),
                  onTap: () {
                    Navigator.of(context).push(
                      MaterialPageRoute<void>(
                        builder: (_) => TeamDetailScreen(
                          repository: repository,
                          team: team,
                        ),
                      ),
                    );
                  },
                ),
              );
            },
          );
        },
      ),
    );
  }
}
