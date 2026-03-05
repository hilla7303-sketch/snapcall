import 'package:flutter/material.dart';

import '../../../core/widgets/primary_button.dart';
import '../../auth/data/auth_repository.dart';

class HomeScreen extends StatelessWidget {
  const HomeScreen({
    required this.authRepository,
    super.key,
  });

  final AuthRepository authRepository;

  @override
  Widget build(BuildContext context) {
    final actions = [
      ('New Game', Icons.add_circle_outline),
      ('Join Game', Icons.group_add_outlined),
      ('Teams', Icons.shield_outlined),
      ('History', Icons.history_edu_outlined),
      ('Settings', Icons.tune_outlined),
    ];

    return StreamBuilder<UserAccount?>(
      stream: authRepository.watchUserAccount(),
      builder: (context, snapshot) {
        final account = snapshot.data;
        return Scaffold(
          appBar: AppBar(
            title: const Text('SnapCall'),
            actions: [
              IconButton(
                tooltip: 'Sign out',
                onPressed: () => authRepository.signOut(),
                icon: const Icon(Icons.logout),
              ),
            ],
          ),
          body: SafeArea(
            child: Center(
              child: ConstrainedBox(
                constraints: const BoxConstraints(maxWidth: 560),
                child: Padding(
                  padding: const EdgeInsets.all(24),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      Text(
                        'Ready for kickoff',
                        style: Theme.of(context).textTheme.headlineMedium?.copyWith(
                              fontWeight: FontWeight.w800,
                            ),
                      ),
                      const SizedBox(height: 8),
                      Text(
                        'Minimal, dark-first controls built for fast play entry.',
                        style: Theme.of(context)
                            .textTheme
                            .bodyLarge
                            ?.copyWith(color: Colors.white70),
                      ),
                      const SizedBox(height: 12),
                      if (account != null)
                        Text(
                          account.subscriptionStatus == 'active'
                              ? 'Subscription active'
                              : 'Trial games remaining: ${account.trialGamesRemaining}',
                          style: const TextStyle(color: Colors.white70),
                        ),
                      const SizedBox(height: 28),
                      Expanded(
                        child: ListView.separated(
                          itemCount: actions.length,
                          separatorBuilder: (_, __) => const SizedBox(height: 14),
                          itemBuilder: (context, index) {
                            final action = actions[index];
                            return PrimaryButton(
                              label: action.$1,
                              icon: action.$2,
                              onPressed: () {
                                if (action.$1 == 'Teams') {
                                  Navigator.of(context).pushNamed('/teams');
                                  return;
                                }
                                if (action.$1 == 'New Game') {
                                  if (account == null) {
                                    ScaffoldMessenger.of(context).showSnackBar(
                                      const SnackBar(
                                        content: Text('Loading account...'),
                                      ),
                                    );
                                    return;
                                  }
                                  Navigator.of(context).pushNamed(
                                    account.canCreateGame
                                        ? '/new-game'
                                        : '/paywall',
                                  );
                                  return;
                                }
                                if (action.$1 == 'Join Game') {
                                  Navigator.of(context).pushNamed('/join-game');
                                  return;
                                }
                                if (action.$1 == 'History') {
                                  Navigator.of(context).pushNamed('/history');
                                  return;
                                }
                                ScaffoldMessenger.of(context).showSnackBar(
                                  SnackBar(
                                    content:
                                        Text('${action.$1} arrives in the next step.'),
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
              ),
            ),
          ),
        );
      },
    );
  }
}
