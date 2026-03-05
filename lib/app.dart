import 'package:flutter/material.dart';

import 'core/routing/app_router.dart';
import 'core/theme/app_theme.dart';
import 'features/auth/data/auth_repository.dart';

class SnapCallApp extends StatefulWidget {
  const SnapCallApp({super.key});

  @override
  State<SnapCallApp> createState() => _SnapCallAppState();
}

class _SnapCallAppState extends State<SnapCallApp> {
  late final AuthRepository _authRepository;
  late final AppRouter _appRouter;

  @override
  void initState() {
    super.initState();
    _authRepository = AuthRepository();
    _appRouter = AppRouter(authRepository: _authRepository);
  }

  @override
  void dispose() {
    _authRepository.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'SnapCall',
      debugShowCheckedModeBanner: false,
      theme: AppTheme.dark(),
      onGenerateRoute: _appRouter.onGenerateRoute,
      initialRoute: AppRouter.gateRoute,
    );
  }
}
