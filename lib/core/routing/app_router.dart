import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/material.dart';

import '../../features/auth/data/auth_repository.dart';
import '../../features/auth/ui/login_screen.dart';
import '../../features/auth/ui/signup_screen.dart';
import '../../features/billing/ui/paywall_screen.dart';
import '../../features/game/data/game_repository.dart';
import '../../features/game/ui/announcer_game_screen.dart';
import '../../features/game/ui/game_code_screen.dart';
import '../../features/home/ui/history_screen.dart';
import '../../features/game/ui/join_game_screen.dart';
import '../../features/game/ui/joined_game_screen.dart';
import '../../features/game/ui/new_game_screen.dart';
import '../../features/game/ui/spotter_game_screen.dart';
import '../../features/home/ui/home_screen.dart';
import '../../features/teams/data/teams_repository.dart';
import '../../features/teams/ui/teams_screen.dart';

class AppRouter {
  AppRouter({required AuthRepository authRepository})
      : _authRepository = authRepository,
        _teamsRepository = TeamsRepository(),
        _gameRepository = GameRepository();

  static const gateRoute = '/';
  static const loginRoute = '/login';
  static const signUpRoute = '/signup';
  static const homeRoute = '/home';
  static const teamsRoute = '/teams';
  static const historyRoute = '/history';
  static const newGameRoute = '/new-game';
  static const paywallRoute = '/paywall';
  static const joinGameRoute = '/join-game';
  static const gameCodeRoute = '/game-code';
  static const joinedGameRoute = '/joined-game';
  static const spotterGameRoute = '/spotter-game';
  static const announcerGameRoute = '/announcer-game';

  final AuthRepository _authRepository;
  final TeamsRepository _teamsRepository;
  final GameRepository _gameRepository;

  Route<dynamic> onGenerateRoute(RouteSettings settings) {
    switch (settings.name) {
      case gateRoute:
        return MaterialPageRoute<void>(
          builder: (_) => _AuthGate(authRepository: _authRepository),
          settings: settings,
        );
      case loginRoute:
        return MaterialPageRoute<void>(
          builder: (_) => LoginScreen(authRepository: _authRepository),
          settings: settings,
        );
      case signUpRoute:
        return MaterialPageRoute<void>(
          builder: (_) => SignUpScreen(authRepository: _authRepository),
          settings: settings,
        );
      case homeRoute:
        return MaterialPageRoute<void>(
          builder: (_) => HomeScreen(authRepository: _authRepository),
          settings: settings,
        );
      case teamsRoute:
        return MaterialPageRoute<void>(
          builder: (_) => TeamsScreen(repository: _teamsRepository),
          settings: settings,
        );
      case historyRoute:
        return MaterialPageRoute<void>(
          builder: (_) => HistoryScreen(gameRepository: _gameRepository),
          settings: settings,
        );
      case paywallRoute:
        return MaterialPageRoute<void>(
          builder: (_) => const PaywallScreen(),
          settings: settings,
        );
      case newGameRoute:
        return MaterialPageRoute<void>(
          builder: (_) => NewGameScreen(
            teamsRepository: _teamsRepository,
            gameRepository: _gameRepository,
          ),
          settings: settings,
        );
      case joinGameRoute:
        return MaterialPageRoute<void>(
          builder: (_) => JoinGameScreen(gameRepository: _gameRepository),
          settings: settings,
        );
      case gameCodeRoute:
        final result = settings.arguments as GameSetupResult;
        return MaterialPageRoute<void>(
          builder: (_) => GameCodeScreen(result: result),
          settings: settings,
        );
      case joinedGameRoute:
        final result = settings.arguments as JoinGameResult;
        return MaterialPageRoute<void>(
          builder: (_) => JoinedGameScreen(result: result),
          settings: settings,
        );
      case announcerGameRoute:
        final launch = settings.arguments as AnnouncerGameLaunch;
        return MaterialPageRoute<void>(
          builder: (_) => AnnouncerGameScreen(
            gameRepository: _gameRepository,
            launch: launch,
          ),
          settings: settings,
        );
      case spotterGameRoute:
        final result = settings.arguments as JoinGameResult;
        return MaterialPageRoute<void>(
          builder: (_) => SpotterGameScreen(
            gameRepository: _gameRepository,
            joinResult: result,
          ),
          settings: settings,
        );
      default:
        return MaterialPageRoute<void>(
          builder: (_) => LoginScreen(authRepository: _authRepository),
          settings: settings,
        );
    }
  }
}

class _AuthGate extends StatelessWidget {
  const _AuthGate({required this.authRepository});

  final AuthRepository authRepository;

  @override
  Widget build(BuildContext context) {
    return StreamBuilder<User?>(
      stream: authRepository.authStateChanges(),
      builder: (context, snapshot) {
        if (snapshot.connectionState == ConnectionState.waiting) {
          return const Scaffold(
            body: Center(child: CircularProgressIndicator()),
          );
        }

        if (snapshot.data == null) {
          return LoginScreen(authRepository: authRepository);
        }

        return HomeScreen(authRepository: authRepository);
      },
    );
  }
}
