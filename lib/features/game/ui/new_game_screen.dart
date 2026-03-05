import 'package:flutter/material.dart';

import '../../../core/routing/app_router.dart';
import '../../../core/widgets/primary_button.dart';
import '../../teams/data/team_models.dart';
import '../../teams/data/teams_repository.dart';
import '../data/game_repository.dart';

class NewGameScreen extends StatefulWidget {
  const NewGameScreen({
    required this.teamsRepository,
    required this.gameRepository,
    super.key,
  });

  final TeamsRepository teamsRepository;
  final GameRepository gameRepository;

  @override
  State<NewGameScreen> createState() => _NewGameScreenState();
}

class _NewGameScreenState extends State<NewGameScreen> {
  List<Team> _teams = const [];
  Team? _homeTeam;
  Team? _awayTeam;
  bool _isLoading = true;
  bool _isSubmitting = false;

  @override
  void initState() {
    super.initState();
    _loadTeams();
  }

  Future<void> _loadTeams() async {
    try {
      final teams = await widget.teamsRepository.fetchTeams();
      if (!mounted) {
        return;
      }
      setState(() {
        _teams = teams;
        _homeTeam = teams.isNotEmpty ? teams.first : null;
        _awayTeam = teams.length > 1 ? teams[1] : null;
        _isLoading = false;
      });
    } on Exception catch (error) {
      if (!mounted) {
        return;
      }
      setState(() => _isLoading = false);
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(error.toString())),
      );
    }
  }

  Future<void> _createGame() async {
    if (_homeTeam == null || _awayTeam == null) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Select both teams to continue.')),
      );
      return;
    }
    if (_homeTeam!.id == _awayTeam!.id) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Choose two different teams.')),
      );
      return;
    }

    setState(() => _isSubmitting = true);
    try {
      final result = await widget.gameRepository.createGame(
        homeTeam: _homeTeam!,
        awayTeam: _awayTeam!,
      );
      if (!mounted) {
        return;
      }
      Navigator.of(context).pushReplacementNamed(
        AppRouter.gameCodeRoute,
        arguments: result,
      );
    } on Exception catch (error) {
      if (!mounted) {
        return;
      }
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(error.toString())),
      );
      setState(() => _isSubmitting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('New Game'),
      ),
      body: SafeArea(
        child: _isLoading
            ? const Center(child: CircularProgressIndicator())
            : Center(
                child: ConstrainedBox(
                  constraints: const BoxConstraints(maxWidth: 560),
                  child: Padding(
                    padding: const EdgeInsets.all(24),
                    child: Card(
                      child: Padding(
                        padding: const EdgeInsets.all(24),
                        child: _teams.length < 2
                            ? _NotEnoughTeamsState(
                                teamCount: _teams.length,
                                onManageTeams: () =>
                                    Navigator.of(context).pushNamed('/teams'),
                              )
                            : Column(
                                mainAxisSize: MainAxisSize.min,
                                crossAxisAlignment: CrossAxisAlignment.stretch,
                                children: [
                                  Text(
                                    'Set the matchup',
                                    style: Theme.of(context)
                                        .textTheme
                                        .headlineSmall
                                        ?.copyWith(fontWeight: FontWeight.w700),
                                  ),
                                  const SizedBox(height: 8),
                                  Text(
                                    'Pick the two rosters to copy into this live game. You can edit game state later.',
                                    style: Theme.of(context)
                                        .textTheme
                                        .bodyLarge
                                        ?.copyWith(color: Colors.white70),
                                  ),
                                  const SizedBox(height: 24),
                                  DropdownButtonFormField<Team>(
                                    initialValue: _homeTeam,
                                    items: _teams
                                        .map(
                                          (team) => DropdownMenuItem<Team>(
                                            value: team,
                                            child: Text(team.name),
                                          ),
                                        )
                                        .toList(),
                                    onChanged: (value) =>
                                        setState(() => _homeTeam = value),
                                    decoration: const InputDecoration(
                                      labelText: 'Home Team',
                                    ),
                                  ),
                                  const SizedBox(height: 16),
                                  DropdownButtonFormField<Team>(
                                    initialValue: _awayTeam,
                                    items: _teams
                                        .map(
                                          (team) => DropdownMenuItem<Team>(
                                            value: team,
                                            child: Text(team.name),
                                          ),
                                        )
                                        .toList(),
                                    onChanged: (value) =>
                                        setState(() => _awayTeam = value),
                                    decoration: const InputDecoration(
                                      labelText: 'Away Team',
                                    ),
                                  ),
                                  const SizedBox(height: 24),
                                  PrimaryButton(
                                    label: _isSubmitting
                                        ? 'Creating Game...'
                                        : 'Create Game',
                                    onPressed:
                                        _isSubmitting ? null : _createGame,
                                  ),
                                ],
                              ),
                      ),
                    ),
                  ),
                ),
              ),
      ),
    );
  }
}

class _NotEnoughTeamsState extends StatelessWidget {
  const _NotEnoughTeamsState({
    required this.teamCount,
    required this.onManageTeams,
  });

  final int teamCount;
  final VoidCallback onManageTeams;

  @override
  Widget build(BuildContext context) {
    return Column(
      mainAxisSize: MainAxisSize.min,
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text(
          'You need two teams first',
          style: Theme.of(context)
              .textTheme
              .headlineSmall
              ?.copyWith(fontWeight: FontWeight.w700),
        ),
        const SizedBox(height: 8),
        Text(
          teamCount == 0
              ? 'Create both rosters before starting a game.'
              : 'Add one more team so you can build a matchup.',
          style: Theme.of(context)
              .textTheme
              .bodyLarge
              ?.copyWith(color: Colors.white70),
        ),
        const SizedBox(height: 20),
        PrimaryButton(
          label: 'Manage Teams',
          onPressed: onManageTeams,
        ),
      ],
    );
  }
}
