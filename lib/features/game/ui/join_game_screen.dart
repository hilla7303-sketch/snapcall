import 'package:flutter/material.dart';

import '../../../core/routing/app_router.dart';
import '../../../core/utils/validators.dart';
import '../../../core/widgets/primary_button.dart';
import '../data/game_repository.dart';

class JoinGameScreen extends StatefulWidget {
  const JoinGameScreen({
    required this.gameRepository,
    super.key,
  });

  final GameRepository gameRepository;

  @override
  State<JoinGameScreen> createState() => _JoinGameScreenState();
}

class _JoinGameScreenState extends State<JoinGameScreen> {
  final _formKey = GlobalKey<FormState>();
  final _codeController = TextEditingController();
  JoinGamePreview? _preview;
  String _selectedRole = 'spotter';
  bool _isLookingUp = false;
  bool _isJoining = false;

  @override
  void dispose() {
    _codeController.dispose();
    super.dispose();
  }

  Future<void> _lookupGame() async {
    if (!_formKey.currentState!.validate()) {
      return;
    }

    FocusScope.of(context).unfocus();
    setState(() {
      _isLookingUp = true;
      _preview = null;
    });

    try {
      final preview =
          await widget.gameRepository.findGameByCode(_codeController.text);
      if (!mounted) {
        return;
      }
      setState(() {
        _preview = preview;
        _isLookingUp = false;
      });
      if (preview == null) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Game code not found.')),
        );
      }
    } on Exception catch (error) {
      if (!mounted) {
        return;
      }
      setState(() => _isLookingUp = false);
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(error.toString())),
      );
    }
  }

  Future<void> _joinGame() async {
    if (_preview == null) {
      return;
    }

    setState(() => _isJoining = true);
    try {
      final result = await widget.gameRepository.joinGame(
        rawCode: _preview!.gameCode,
        role: _selectedRole,
      );
      if (!mounted) {
        return;
      }
      if (result.role == 'spotter') {
        Navigator.of(context).pushReplacementNamed(
          AppRouter.spotterGameRoute,
          arguments: result,
        );
        return;
      }
      Navigator.of(context).pushReplacementNamed(
        AppRouter.announcerGameRoute,
        arguments: result.announcerLaunch,
      );
    } on Exception catch (error) {
      if (!mounted) {
        return;
      }
      setState(() => _isJoining = false);
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(error.toString())),
      );
    }
  }

  String? _validateCode(String? value) {
    final requiredMessage = Validators.required(value, label: 'Game code');
    if (requiredMessage != null) {
      return requiredMessage;
    }
    if ((value ?? '').trim().length != 6) {
      return 'Use the 6-character code.';
    }
    return null;
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('Join Game'),
      ),
      body: SafeArea(
        child: Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 560),
            child: Padding(
              padding: const EdgeInsets.all(24),
              child: Card(
                child: Padding(
                  padding: const EdgeInsets.all(24),
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      Text(
                        'Enter game code',
                        style: Theme.of(context)
                            .textTheme
                            .headlineSmall
                            ?.copyWith(fontWeight: FontWeight.w700),
                      ),
                      const SizedBox(height: 8),
                      Text(
                        'Use the 6-character code from the announcer to join instantly.',
                        style: Theme.of(context)
                            .textTheme
                            .bodyLarge
                            ?.copyWith(color: Colors.white70),
                      ),
                      const SizedBox(height: 24),
                      Form(
                        key: _formKey,
                        child: TextFormField(
                          controller: _codeController,
                          autocorrect: false,
                          textCapitalization: TextCapitalization.characters,
                          maxLength: 6,
                          validator: _validateCode,
                          onChanged: (_) {
                            if (_preview != null) {
                              setState(() => _preview = null);
                            }
                          },
                          decoration: const InputDecoration(
                            labelText: 'Game Code',
                            counterText: '',
                          ),
                        ),
                      ),
                      const SizedBox(height: 16),
                      PrimaryButton(
                        label: _isLookingUp ? 'Checking Code...' : 'Find Game',
                        onPressed: _isLookingUp ? null : _lookupGame,
                      ),
                      if (_preview != null) ...[
                        const SizedBox(height: 24),
                        Container(
                          padding: const EdgeInsets.all(18),
                          decoration: BoxDecoration(
                            color: Colors.white.withValues(alpha: 0.04),
                            borderRadius: BorderRadius.circular(18),
                            border: Border.all(
                              color: Colors.white.withValues(alpha: 0.08),
                            ),
                          ),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                '${_preview!.homeTeamName} vs ${_preview!.awayTeamName}',
                                style: Theme.of(context)
                                    .textTheme
                                    .titleMedium
                                    ?.copyWith(fontWeight: FontWeight.w700),
                              ),
                              const SizedBox(height: 6),
                              Text(
                                'Status: ${_preview!.status}',
                                style: const TextStyle(color: Colors.white70),
                              ),
                            ],
                          ),
                        ),
                        const SizedBox(height: 20),
                        SegmentedButton<String>(
                          segments: const [
                            ButtonSegment<String>(
                              value: 'spotter',
                              label: Text('Spotter'),
                              icon: Icon(Icons.headset_mic_outlined),
                            ),
                            ButtonSegment<String>(
                              value: 'announcer',
                              label: Text('Announcer'),
                              icon: Icon(Icons.mic_none_outlined),
                            ),
                          ],
                          selected: <String>{_selectedRole},
                          onSelectionChanged: (selection) {
                            setState(() => _selectedRole = selection.first);
                          },
                        ),
                        const SizedBox(height: 20),
                        PrimaryButton(
                          label: _isJoining ? 'Joining...' : 'Join Game',
                          onPressed: _isJoining ? null : _joinGame,
                        ),
                      ],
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
