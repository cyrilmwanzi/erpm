package android.scace.io

import android.content.Intent
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.animation.AnimatedContentTransitionScope
import androidx.compose.animation.EnterTransition
import androidx.compose.animation.ExitTransition
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.navigation.NavDestination.Companion.hasRoute
import androidx.navigation.NavHostController
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.currentBackStackEntryAsState
import androidx.navigation.compose.rememberNavController
import androidx.navigation.toRoute
import android.scace.io.auth.OAuthCallbackBus
import android.scace.io.platform.NotificationDeepLinkBus
import android.scace.io.platform.NotificationHelper
import android.scace.io.telemetry.ScaceAnalytics
import android.scace.io.ui.components.ScaceBottomBar
import android.scace.io.ui.components.ScaceNavRail
import android.scace.io.ui.navigation.AccountSettingsRoute
import android.scace.io.ui.navigation.AdminHubRoute
import android.scace.io.ui.navigation.AppearanceRoute
import android.scace.io.ui.navigation.ApprovalsRoute
import android.scace.io.ui.navigation.BranchSalesRoute
import android.scace.io.ui.navigation.BranchesRoute
import android.scace.io.ui.navigation.CreateTaskRoute
import android.scace.io.ui.navigation.DefaultBranchRoute
import android.scace.io.ui.navigation.HomeRoute
import android.scace.io.ui.navigation.LanguageRegionRoute
import android.scace.io.ui.navigation.NotificationDetailRoute
import android.scace.io.ui.navigation.NotificationPreferencesRoute
import android.scace.io.ui.navigation.NotificationsRoute
import android.scace.io.ui.navigation.PasskeysRoute
import android.scace.io.ui.navigation.PreorderDetailRoute
import android.scace.io.ui.navigation.PreordersRoute
import android.scace.io.ui.navigation.ProfileRoute
import android.scace.io.ui.navigation.SaleDetailRoute
import android.scace.io.ui.navigation.ScaceRoute
import android.scace.io.ui.navigation.ScheduleRoute
import android.scace.io.ui.navigation.SettingsRoute
import android.scace.io.ui.navigation.ShiftSwapRoute
import android.scace.io.ui.navigation.ShiftsRoute
import android.scace.io.ui.navigation.SignInRoute
import android.scace.io.ui.navigation.SplashRoute
import android.scace.io.ui.navigation.TaskDetailRoute
import android.scace.io.ui.navigation.TasksRoute
import android.scace.io.ui.navigation.TeamWorkloadRoute
import android.scace.io.ui.screens.admin.AdminHubScreen
import android.scace.io.ui.screens.admin.ApprovalsScreen
import android.scace.io.ui.screens.admin.BranchSalesScreen
import android.scace.io.ui.screens.admin.BranchesScreen
import android.scace.io.ui.screens.admin.PreorderDetailScreen
import android.scace.io.ui.screens.admin.PreordersScreen
import android.scace.io.ui.screens.admin.SaleDetailScreen
import android.scace.io.ui.screens.auth.SignInScreen
import android.scace.io.ui.screens.home.HomeScreen
import android.scace.io.ui.screens.notifications.NotificationDetailScreen
import android.scace.io.ui.screens.notifications.NotificationPreferencesScreen
import android.scace.io.ui.screens.notifications.NotificationsScreen
import android.scace.io.ui.screens.profile.ProfileScreen
import android.scace.io.ui.screens.schedule.ScheduleScreen
import android.scace.io.ui.screens.schedule.ShiftSwapScreen
import android.scace.io.ui.screens.settings.AccountSettingsScreen
import android.scace.io.ui.screens.settings.AppearanceScreen
import android.scace.io.ui.screens.settings.DefaultBranchScreen
import android.scace.io.ui.screens.settings.LanguageRegionScreen
import android.scace.io.ui.screens.settings.PasskeysScreen
import android.scace.io.ui.screens.settings.SettingsScreen
import android.scace.io.ui.screens.shifts.ShiftsScreen
import android.scace.io.ui.screens.splash.SplashScreen
import android.scace.io.ui.screens.tasks.CreateTaskScreen
import android.scace.io.ui.screens.tasks.TaskDetailScreen
import android.scace.io.ui.screens.tasks.TasksScreen
import android.scace.io.ui.screens.tasks.TeamWorkloadScreen
import android.scace.io.ui.theme.ScaceTheme
import android.scace.io.viewmodel.ScaceViewModel
import io.sentry.compose.withSentryObservableEffect

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        forwardOAuthIntent(intent)
        forwardNotificationIntent(intent)
        setContent {
            val viewModel: ScaceViewModel = viewModel(
                factory = ScaceViewModel.Factory(application)
            )
            ScaceApp(viewModel = viewModel)
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        forwardOAuthIntent(intent)
        forwardNotificationIntent(intent)
    }

    private fun forwardOAuthIntent(intent: Intent?) {
        val data = intent?.data ?: return
        val isCustomScheme = data.scheme == "scace" && data.host == "oauth"
        val isAppLink = data.scheme == "https" && data.host == "auth.scace.io" &&
            (data.path?.startsWith("/android/callback") == true)
        if (isCustomScheme || isAppLink) {
            OAuthCallbackBus.emit(data)
        }
    }

    private fun forwardNotificationIntent(intent: Intent?) {
        val target = NotificationHelper.parseDeepLinkIntent(intent) ?: return
        NotificationDeepLinkBus.emit(target)
    }
}

@Composable
fun ScaceApp(viewModel: ScaceViewModel) {
    val preferences by viewModel.preferences.collectAsStateWithLifecycle()
    val authState by viewModel.authState.collectAsStateWithLifecycle()
    val shifts by viewModel.shifts.collectAsStateWithLifecycle()
    val teamMembers by viewModel.teamMembers.collectAsStateWithLifecycle()
    val tasks by viewModel.tasks.collectAsStateWithLifecycle()
    val checklistItems by viewModel.checklistItems.collectAsStateWithLifecycle()
    val branches by viewModel.branches.collectAsStateWithLifecycle()
    val sales by viewModel.sales.collectAsStateWithLifecycle()
    val saleLineItems by viewModel.saleLineItems.collectAsStateWithLifecycle()
    val approvals by viewModel.approvals.collectAsStateWithLifecycle()
    val leaveRequests by viewModel.leaveRequests.collectAsStateWithLifecycle()
    val notifications by viewModel.notifications.collectAsStateWithLifecycle()
    val sessions by viewModel.sessions.collectAsStateWithLifecycle()
    val shiftSwaps by viewModel.shiftSwaps.collectAsStateWithLifecycle()
    val passkeys by viewModel.passkeys.collectAsStateWithLifecycle()
    val geofenceStatus by viewModel.geofenceStatus.collectAsStateWithLifecycle()
    val bannerMessage by viewModel.bannerMessage.collectAsStateWithLifecycle()
    val isPasskeyBusy by viewModel.isPasskeyBusy.collectAsStateWithLifecycle()
    val canManageApprovals by viewModel.canManageApprovals.collectAsStateWithLifecycle()
    val canManageShiftPolicy by viewModel.canManageShiftPolicy.collectAsStateWithLifecycle()
    val isApprovalsSyncing by viewModel.isApprovalsSyncing.collectAsStateWithLifecycle()
    val shiftWorkspace by viewModel.shiftWorkspace.collectAsStateWithLifecycle()
    val deviceCheckIn by viewModel.deviceCheckIn.collectAsStateWithLifecycle()
    val availableDevices by viewModel.availableDevices.collectAsStateWithLifecycle()
    val clockOutDialogState by viewModel.clockOutDialogState.collectAsStateWithLifecycle()
    val salesSummary by viewModel.salesSummary.collectAsStateWithLifecycle()
    val selectedSalesPeriod by viewModel.selectedSalesPeriod.collectAsStateWithLifecycle()
    val isSalesSummaryLoading by viewModel.isSalesSummaryLoading.collectAsStateWithLifecycle()
    val attendancePolicy by viewModel.attendancePolicy.collectAsStateWithLifecycle()
    val notificationPreferences by viewModel.notificationPreferences.collectAsStateWithLifecycle()
    val isFcmRegistered by viewModel.isFcmRegistered.collectAsStateWithLifecycle()
    val shiftTemplates by viewModel.shiftTemplates.collectAsStateWithLifecycle()
    val holidays by viewModel.holidays.collectAsStateWithLifecycle()
    val timesheetPeriods by viewModel.timesheetPeriods.collectAsStateWithLifecycle()
    val attendanceExceptions by viewModel.attendanceExceptions.collectAsStateWithLifecycle()
    val workloadBoard by viewModel.workloadBoard.collectAsStateWithLifecycle()
    val taskDependencies by viewModel.taskDependencies.collectAsStateWithLifecycle()
    val taskComments by viewModel.taskComments.collectAsStateWithLifecycle()
    val preorders by viewModel.preorders.collectAsStateWithLifecycle()
    val isPreordersLoading by viewModel.isPreordersLoading.collectAsStateWithLifecycle()
    val preordersError by viewModel.preordersError.collectAsStateWithLifecycle()
    val preorderTracking by viewModel.preorderTracking.collectAsStateWithLifecycle()
    val isPreorderTrackingLoading by viewModel.isPreorderTrackingLoading.collectAsStateWithLifecycle()
    val preorderTrackingError by viewModel.preorderTrackingError.collectAsStateWithLifecycle()
    val isSessionRestored by viewModel.isSessionRestored.collectAsStateWithLifecycle()
    val pendingNotificationTarget by NotificationDeepLinkBus.pendingTarget.collectAsStateWithLifecycle()
    val lifecycleOwner = LocalLifecycleOwner.current

    DisposableEffect(lifecycleOwner) {
        val observer = LifecycleEventObserver { _, event ->
            when (event) {
                Lifecycle.Event.ON_START -> viewModel.setAppForegroundState(true)
                Lifecycle.Event.ON_RESUME -> viewModel.onAppForegrounded()
                Lifecycle.Event.ON_STOP -> viewModel.setAppForegroundState(false)
                else -> Unit
            }
        }
        lifecycleOwner.lifecycle.addObserver(observer)
        onDispose {
            viewModel.setAppForegroundState(false)
            lifecycleOwner.lifecycle.removeObserver(observer)
        }
    }

    ScaceTheme(
        themeMode = preferences.themeMode,
        textSize = preferences.textSize,
        displayDensity = preferences.displayDensity,
        highContrastBadges = preferences.highContrastBadges,
        reduceMotion = preferences.reduceMotion
    ) {
        val navController = rememberNavController().withSentryObservableEffect(
            enableNavigationBreadcrumbs = true,
            enableNavigationTracing = true
        )
        val backStackEntry by navController.currentBackStackEntryAsState()
        val destination = backStackEntry?.destination

        val currentMainTab: ScaceRoute? = when {
            destination?.hasRoute<HomeRoute>() == true -> HomeRoute
            destination?.hasRoute<ScheduleRoute>() == true -> ScheduleRoute
            destination?.hasRoute<TasksRoute>() == true -> TasksRoute
            destination?.hasRoute<SettingsRoute>() == true -> SettingsRoute
            else -> null
        }

        val currentScreenName: String? = when {
            destination?.hasRoute<SplashRoute>() == true -> "splash"
            destination?.hasRoute<SignInRoute>() == true -> "sign_in"
            destination?.hasRoute<HomeRoute>() == true -> "home"
            destination?.hasRoute<ShiftsRoute>() == true -> "shifts"
            destination?.hasRoute<ScheduleRoute>() == true -> "schedule"
            destination?.hasRoute<TasksRoute>() == true -> "tasks"
            destination?.hasRoute<SettingsRoute>() == true -> "settings"
            destination?.hasRoute<ProfileRoute>() == true -> "profile"
            destination?.hasRoute<NotificationsRoute>() == true -> "notifications"
            destination?.hasRoute<NotificationPreferencesRoute>() == true -> "notification_preferences"
            destination?.hasRoute<NotificationDetailRoute>() == true -> "notification_detail"
            destination?.hasRoute<TaskDetailRoute>() == true -> "task_detail"
            destination?.hasRoute<TeamWorkloadRoute>() == true -> "team_workload"
            destination?.hasRoute<CreateTaskRoute>() == true -> "create_task"
            destination?.hasRoute<ShiftSwapRoute>() == true -> "shift_swap"
            destination?.hasRoute<AdminHubRoute>() == true -> "admin_hub"
            destination?.hasRoute<ApprovalsRoute>() == true -> "approvals"
            destination?.hasRoute<BranchesRoute>() == true -> "branches"
            destination?.hasRoute<BranchSalesRoute>() == true -> "branch_sales"
            destination?.hasRoute<SaleDetailRoute>() == true -> "sale_detail"
            destination?.hasRoute<PreordersRoute>() == true -> "preorders"
            destination?.hasRoute<PreorderDetailRoute>() == true -> "preorder_detail"
            destination?.hasRoute<AccountSettingsRoute>() == true -> "account_settings"
            destination?.hasRoute<PasskeysRoute>() == true -> "passkeys"
            destination?.hasRoute<DefaultBranchRoute>() == true -> "default_branch"
            destination?.hasRoute<LanguageRegionRoute>() == true -> "language_region"
            destination?.hasRoute<AppearanceRoute>() == true -> "appearance"
            else -> null
        }

        LaunchedEffect(currentScreenName) {
            currentScreenName?.let { screen ->
                ScaceAnalytics.trackScreen(
                    screenName = screen,
                    properties = mapOf(
                        "role" to if (preferences.isSupervisorMode) "supervisor" else "staff",
                        "branch_code" to preferences.defaultBranchCode
                    )
                )
            }
        }

        LaunchedEffect(preferences.isLoggedIn) {
            if (destination?.hasRoute<SplashRoute>() == true) {
                return@LaunchedEffect
            }
            if (preferences.isLoggedIn && destination?.hasRoute<SignInRoute>() == true) {
                navController.navigate(HomeRoute) {
                    popUpTo<SignInRoute> { inclusive = true }
                    launchSingleTop = true
                }
            } else if (!preferences.isLoggedIn && destination != null && destination.hasRoute<SignInRoute>() != true) {
                navController.navigate(SignInRoute) {
                    popUpTo(0) { inclusive = true }
                    launchSingleTop = true
                }
            }
        }

        val navigateTab: (ScaceRoute) -> Unit = { route ->
            navController.navigate(route) {
                popUpTo<HomeRoute> { saveState = true }
                launchSingleTop = true
                restoreState = true
            }
        }

        LaunchedEffect(pendingNotificationTarget, preferences.isLoggedIn, destination) {
            val target = pendingNotificationTarget ?: return@LaunchedEffect
            if (!preferences.isLoggedIn ||
                destination == null ||
                destination.hasRoute<SplashRoute>() == true ||
                destination.hasRoute<SignInRoute>() == true
            ) {
                return@LaunchedEffect
            }
            NotificationDeepLinkBus.consume(target) ?: return@LaunchedEffect
            val notifId = target.notificationId?.takeIf { it.isNotBlank() }
            if (notifId != null) {
                viewModel.markNotificationReadById(notifId)
            }
            val refId = target.referenceId?.takeIf { it.isNotBlank() }
            when {
                notifId != null && notifications.any { it.id == notifId } -> {
                    navController.navigate(NotificationDetailRoute(notifId)) {
                        launchSingleTop = true
                    }
                }
                target.targetType == "TASK" && refId != null -> {
                    navController.navigate(TaskDetailRoute(refId)) {
                        launchSingleTop = true
                    }
                }
                target.targetType == "TASK" -> navigateTab(TasksRoute)
                target.targetType == "APPROVALS" -> {
                    navController.navigate(ApprovalsRoute) {
                        launchSingleTop = true
                    }
                }
                target.targetType == "SWAP" -> {
                    if (notifId?.startsWith("SWP-") == true || refId == null) {
                        navigateTab(ScheduleRoute)
                    } else {
                        navController.navigate(ShiftSwapRoute(refId)) {
                            launchSingleTop = true
                        }
                    }
                }
                target.targetType == "SHIFT" || target.targetType == "HANDOVER" -> {
                    navController.navigate(ShiftsRoute) {
                        launchSingleTop = true
                    }
                }
                else -> {
                    navController.navigate(NotificationsRoute) {
                        launchSingleTop = true
                    }
                }
            }
        }

        val effectivePasskeyCount = maxOf(passkeys.size, authState.serverPasskeys.size)

        BoxWithConstraints(
            modifier = Modifier
                .fillMaxSize()
                .background(MaterialTheme.colorScheme.surface)
        ) {
            val useRail = maxWidth >= 600.dp && currentMainTab != null
            val showBottomBar = !useRail && currentMainTab != null
            val animMillis = if (preferences.reduceMotion) 0 else 220

            Row(modifier = Modifier.fillMaxSize()) {
                if (useRail) {
                    ScaceNavRail(
                        currentRoute = currentMainTab,
                        onNavigateTab = navigateTab
                    )
                }

                Scaffold(
                    containerColor = MaterialTheme.colorScheme.surface,
                    contentWindowInsets = WindowInsets(0, 0, 0, 0),
                    bottomBar = {
                        if (showBottomBar) {
                            ScaceBottomBar(
                                currentRoute = currentMainTab,
                                onNavigateTab = navigateTab
                            )
                        }
                    },
                    modifier = Modifier.weight(1f)
                ) { innerPadding ->
                    NavHost(
                        navController = navController,
                        startDestination = SplashRoute,
                        modifier = Modifier
                            .fillMaxSize()
                            .padding(bottom = innerPadding.calculateBottomPadding()),
                        enterTransition = {
                            if (preferences.reduceMotion) EnterTransition.None
                            else slideIntoContainer(
                                AnimatedContentTransitionScope.SlideDirection.Start,
                                animationSpec = tween(animMillis)
                            ) + fadeIn(tween(animMillis))
                        },
                        exitTransition = {
                            if (preferences.reduceMotion) ExitTransition.None
                            else slideOutOfContainer(
                                AnimatedContentTransitionScope.SlideDirection.Start,
                                animationSpec = tween(animMillis)
                            ) + fadeOut(tween(animMillis))
                        },
                        popEnterTransition = {
                            if (preferences.reduceMotion) EnterTransition.None
                            else slideIntoContainer(
                                AnimatedContentTransitionScope.SlideDirection.End,
                                animationSpec = tween(animMillis)
                            ) + fadeIn(tween(animMillis))
                        },
                        popExitTransition = {
                            if (preferences.reduceMotion) ExitTransition.None
                            else slideOutOfContainer(
                                AnimatedContentTransitionScope.SlideDirection.End,
                                animationSpec = tween(animMillis)
                            ) + fadeOut(tween(animMillis))
                        }
                    ) {
                        composable<SplashRoute> {
                            SplashScreen(
                                isSessionRestored = isSessionRestored,
                                onSplashComplete = {
                                    if (preferences.isLoggedIn) {
                                        navController.navigate(HomeRoute) {
                                            popUpTo<SplashRoute> { inclusive = true }
                                            launchSingleTop = true
                                        }
                                    } else {
                                        navController.navigate(SignInRoute) {
                                            popUpTo<SplashRoute> { inclusive = true }
                                            launchSingleTop = true
                                        }
                                    }
                                }
                            )
                        }

                        composable<SignInRoute> {
                            SignInScreen(
                                preferences = preferences,
                                authState = authState,
                                isPasskeyBusy = isPasskeyBusy,
                                onSendEmailOtp = viewModel::sendEmailOtp,
                                onSignInEmailOtp = { email, otp ->
                                    viewModel.signInWithEmailOtp(
                                        email = email,
                                        otp = otp,
                                        onSuccess = { navController.navigateToHomeAfterSignIn() }
                                    )
                                },
                                onSignInPasskey = { activityCtx, emailHint, onError ->
                                    viewModel.signInWithPasskey(
                                        activityContext = activityCtx,
                                        emailHint = emailHint,
                                        onSuccess = { navController.navigateToHomeAfterSignIn() },
                                        onError = onError
                                    )
                                },
                                onSignInPassword = { email, password, keepSignedIn ->
                                    viewModel.signInWithEmailPassword(
                                        email = email,
                                        password = password,
                                        keepSignedIn = keepSignedIn,
                                        onSuccess = { navController.navigateToHomeAfterSignIn() }
                                    )
                                },
                                onVerifyEmailOtp = viewModel::verifyEmailOtp,
                                onResetPasswordWithOtp = viewModel::resetPasswordWithOtp,
                                onLaunchOAuthPkce = { ctx ->
                                    viewModel.launchOAuthPkce(ctx)
                                },
                                onDismissVerificationPrompt = viewModel::dismissVerificationPrompt,
                                onResetOtpPrompt = viewModel::resetOtpPrompt,
                                onClearAuthMessages = viewModel::clearAuthMessages
                            )
                        }

                        composable<HomeRoute> {
                            LaunchedEffect(canManageApprovals, preferences.isSupervisorMode) {
                                if (canManageApprovals || preferences.isSupervisorMode) {
                                    viewModel.loadSalesSummary()
                                }
                            }
                            HomeScreen(
                                preferences = preferences,
                                shifts = shifts,
                                tasks = tasks,
                                approvals = approvals,
                                notifications = notifications,
                                branches = branches,
                                teamMembers = teamMembers,
                                shiftSwaps = shiftSwaps,
                                canManageApprovals = canManageApprovals,
                                passkeyCount = effectivePasskeyCount,
                                shiftWorkspace = shiftWorkspace,
                                deviceCheckIn = deviceCheckIn,
                                geofenceStatus = geofenceStatus,
                                salesSummary = salesSummary,
                                bannerMessage = bannerMessage,
                                onClearBanner = viewModel::clearBanner,
                                onOpenShifts = {
                                    navController.navigate(ShiftsRoute) {
                                        launchSingleTop = true
                                    }
                                },
                                onOpenSchedule = { navigateTab(ScheduleRoute) },
                                onOpenTasks = { navigateTab(TasksRoute) },
                                onOpenCreateTask = { navController.navigate(CreateTaskRoute) },
                                onOpenNotifications = { navController.navigate(NotificationsRoute) },
                                onOpenNotification = { item ->
                                    viewModel.markNotificationRead(item)
                                    navController.navigate(NotificationDetailRoute(item.id))
                                },
                                onOpenProfile = { navController.navigate(ProfileRoute) },
                                onOpenDefaultBranch = { navController.navigate(DefaultBranchRoute) },
                                onOpenPasskeys = { navController.navigate(PasskeysRoute) },
                                onOpenApprovals = { navController.navigate(ApprovalsRoute) },
                                onOpenAdminHub = { navController.navigate(AdminHubRoute) },
                                onOpenBranches = { navController.navigate(BranchesRoute) },
                                onOpenBranchSales = { navController.navigate(BranchSalesRoute("ALL")) },
                                onOpenPreorders = { navController.navigate(PreordersRoute) }
                            )
                        }

                        composable<ShiftsRoute> {
                            ShiftsScreen(
                                preferences = preferences,
                                shifts = shifts,
                                teamMembers = teamMembers,
                                branches = branches,
                                openTasksCount = tasks.count { it.status != "Completed" },
                                unreadNotificationsCount = notifications.count { it.isUnread },
                                geofenceStatus = geofenceStatus,
                                bannerMessage = bannerMessage,
                                onClearBanner = viewModel::clearBanner,
                                onToggleBreak = viewModel::toggleBreak,
                                onToggleClockInOut = viewModel::toggleClockInOut,
                                onVerifyLocationGeofence = { viewModel.verifyLocationGeofence(false) },
                                onOpenNotifications = { navController.navigate(NotificationsRoute) },
                                onOpenProfile = { navController.navigate(ProfileRoute) },
                                onOpenFullRoster = { navigateTab(ScheduleRoute) },
                                shiftWorkspace = shiftWorkspace,
                                deviceCheckIn = deviceCheckIn,
                                availableDevices = availableDevices,
                                clockOutDialogState = clockOutDialogState,
                                onCheckInDevice = viewModel::checkInDevice,
                                onCheckOutDevice = viewModel::checkOutDevice,
                                onDismissClockOutDialog = viewModel::dismissClockOutDialog,
                                onSubmitClockOutWithHandover = viewModel::submitClockOutWithHandover,
                                onAcknowledgeHandover = { handoverId -> viewModel.acknowledgeHandover(handoverId) },
                                onBack = { navController.popBackStack() }
                            )
                        }

                        composable<ScheduleRoute> {
                            ScheduleScreen(
                                shifts = shifts,
                                openTasksCount = tasks.count { it.status != "Completed" },
                                onRequestSwap = { shiftId ->
                                    navController.navigate(ShiftSwapRoute(shiftId))
                                },
                                onOpenShiftTasks = { navigateTab(TasksRoute) },
                                onClaimShift = viewModel::claimOpenShift,
                                shiftSwaps = shiftSwaps,
                                currentStaffId = preferences.staffId,
                                onRespondToShiftSwap = { swapId, accept ->
                                    viewModel.respondToShiftSwap(swapId, accept)
                                },
                                canManage = canManageApprovals || canManageShiftPolicy || preferences.isSupervisorMode,
                                templates = shiftTemplates,
                                holidays = holidays,
                                timesheetPeriods = timesheetPeriods,
                                exceptions = attendanceExceptions,
                                teamMembers = teamMembers,
                                onLoadExtras = viewModel::loadSchedulingExtras,
                                onCreateShift = { title, staffId, startAtIso, endAtIso, breakMinutes, publish ->
                                    viewModel.createWorkShift(
                                        title = title,
                                        staffId = staffId,
                                        locationId = preferences.defaultBranchCode.takeIf { it.isNotBlank() },
                                        startAtIso = startAtIso,
                                        endAtIso = endAtIso,
                                        breakMinutes = breakMinutes,
                                        publish = publish
                                    )
                                },
                                onCreateTemplate = { name, startTime, endTime, breakMinutes ->
                                    viewModel.createShiftTemplate(name, startTime, endTime, breakMinutes)
                                },
                                onGenerateRoster = viewModel::generateRosterFromTemplate,
                                onPublishDrafts = { viewModel.publishDraftShifts() },
                                onReassignShift = viewModel::reassignShift,
                                onCancelShift = viewModel::cancelShift,
                                onReviewSwap = viewModel::reviewShiftSwap,
                                onCreateHoliday = viewModel::createHoliday,
                                onDeleteHoliday = viewModel::deleteHoliday,
                                onCreateTimesheetPeriod = viewModel::createTimesheetPeriod,
                                onTransitionTimesheet = { periodId, action ->
                                    viewModel.transitionTimesheetPeriod(periodId, action)
                                }
                            )
                        }

                        composable<TasksRoute> {
                            TasksScreen(
                                tasks = tasks,
                                onToggleTask = viewModel::toggleTaskCompletion,
                                onOpenTaskDetail = { taskId ->
                                    navController.navigate(TaskDetailRoute(taskId))
                                },
                                onOpenCreateTask = { navController.navigate(CreateTaskRoute) },
                                canManage = canManageApprovals || preferences.isSupervisorMode,
                                teamMembers = teamMembers,
                                onOpenWorkload = { navController.navigate(TeamWorkloadRoute) },
                                onBulkAssign = viewModel::bulkAssignTasks,
                                onBulkUpdateStatus = viewModel::bulkUpdateTaskStatus
                            )
                        }

                        composable<SettingsRoute> {
                            SettingsScreen(
                                preferences = preferences,
                                branches = branches,
                                passkeyCount = effectivePasskeyCount,
                                onOpenAccountSettings = { navController.navigate(AccountSettingsRoute) },
                                onOpenPasskeys = { navController.navigate(PasskeysRoute) },
                                onOpenDefaultBranch = { navController.navigate(DefaultBranchRoute) },
                                onOpenLanguageRegion = { navController.navigate(LanguageRegionRoute) },
                                onOpenAppearance = { navController.navigate(AppearanceRoute) },
                                onOpenProfile = { navController.navigate(ProfileRoute) },
                                onUpdateNotificationToggles = viewModel::saveNotificationToggles,
                                onToggleBiometric = viewModel::saveBiometric,
                                onSignOut = {
                                    viewModel.signOut()
                                    navController.navigateToSignIn()
                                }
                            )
                        }

                        composable<ProfileRoute> {
                            ProfileScreen(
                                preferences = preferences,
                                leaveRequests = leaveRequests,
                                organizations = authState.organizations,
                                activeOrganizationId = authState.activeOrganizationId ?: preferences.activeOrganizationId,
                                isHydratingWorkspace = authState.isHydratingWorkspace,
                                authError = authState.authError,
                                onSwitchOrganization = viewModel::switchOrganization,
                                onBack = { navController.popBackStack() },
                                onToggleSupervisorMode = viewModel::setSupervisorMode,
                                onOpenAdminHub = { navController.navigate(AdminHubRoute) },
                                onSubmitLeave = viewModel::submitLeaveRequest,
                                onSignOut = {
                                    viewModel.signOut()
                                    navController.navigateToSignIn()
                                }
                            )
                        }

                        composable<NotificationsRoute> {
                            NotificationsScreen(
                                notifications = notifications,
                                onBack = { navController.popBackStack() },
                                onMarkAllRead = viewModel::markAllNotificationsRead,
                                onOpenNotification = { item ->
                                    viewModel.markNotificationRead(item)
                                    navController.navigate(NotificationDetailRoute(item.id))
                                },
                                onOpenPreferences = { navController.navigate(NotificationPreferencesRoute) },
                                onDeleteNotification = viewModel::deleteNotification
                            )
                        }

                        composable<NotificationPreferencesRoute> {
                            NotificationPreferencesScreen(
                                preferences = notificationPreferences,
                                isFcmRegistered = isFcmRegistered,
                                onBack = { navController.popBackStack() },
                                onLoadPreferences = viewModel::loadNotificationPreferences,
                                onUpdatePreferences = viewModel::updateNotificationPreferences,
                                onRetryPushRegistration = viewModel::syncFcmPushToken
                            )
                        }

                        composable<NotificationDetailRoute> { entry ->
                            val route = entry.toRoute<NotificationDetailRoute>()
                            val notification = notifications.firstOrNull { it.id == route.notificationId }
                            NotificationDetailScreen(
                                notification = notification,
                                onBack = { navController.popBackStack() },
                                onToggleReadState = viewModel::toggleNotificationRead,
                                onOpenApprovals = { navController.navigate(ApprovalsRoute) },
                                onOpenShiftSwap = { shiftId -> navController.navigate(ShiftSwapRoute(shiftId)) },
                                onOpenTaskDetail = { taskId -> navController.navigate(TaskDetailRoute(taskId)) },
                                onAcceptInvitation = { invitationId, notificationId ->
                                    viewModel.acceptOrganizationInvitation(invitationId, notificationId)
                                    navController.popBackStack()
                                },
                                onDeclineInvitation = { invitationId, notificationId ->
                                    viewModel.declineOrganizationInvitation(invitationId, notificationId)
                                    navController.popBackStack()
                                },
                                onOpenSchedule = { navigateTab(ScheduleRoute) },
                                onOpenShifts = {
                                    navController.navigate(ShiftsRoute) {
                                        launchSingleTop = true
                                    }
                                },
                                onAcknowledgeHandover = { handoverId, notificationId ->
                                    viewModel.acknowledgeHandover(
                                        handoverId = handoverId,
                                        notificationId = notificationId
                                    )
                                    navController.popBackStack()
                                }
                            )
                        }

                        composable<TaskDetailRoute> { entry ->
                            val route = entry.toRoute<TaskDetailRoute>()
                            val task = tasks.firstOrNull { it.id == route.taskId }
                            val items = checklistItems.filter { it.taskId == route.taskId }
                            TaskDetailScreen(
                                task = task,
                                checklistItems = items,
                                onBack = { navController.popBackStack() },
                                onToggleChecklistItem = viewModel::toggleChecklistItem,
                                onAttachPhotoProof = viewModel::attachTaskProof,
                                onCompleteTask = viewModel::toggleTaskCompletion,
                                canManageApprovals = canManageApprovals,
                                onStartTimer = viewModel::startTaskTimer,
                                onStopTimer = viewModel::stopTaskTimer,
                                onSubmitForReview = viewModel::submitTaskForReview,
                                onReviewWorkItem = viewModel::reviewWorkItem,
                                allTasks = tasks,
                                teamMembers = teamMembers,
                                dependencies = taskDependencies[route.taskId].orEmpty(),
                                comments = taskComments[route.taskId].orEmpty(),
                                onLoadMeta = viewModel::loadTaskMeta,
                                onAssignTask = viewModel::assignTask,
                                onAddDependency = viewModel::addTaskDependency,
                                onRemoveDependency = viewModel::removeTaskDependency,
                                onLogManualTime = viewModel::logManualTaskTime,
                                onAddComment = viewModel::addTaskComment
                            )
                        }

                        composable<TeamWorkloadRoute> {
                            TeamWorkloadScreen(
                                workload = workloadBoard,
                                tasks = tasks,
                                onBack = { navController.popBackStack() },
                                onRefresh = viewModel::loadWorkloadBoard,
                                onAssignBalanced = viewModel::assignBalancedWorkload
                            )
                        }

                        composable<CreateTaskRoute> {
                            CreateTaskScreen(
                                onBack = { navController.popBackStack() },
                                onCreateTask = { title, priority, instructions, assignee, station, linkedShiftId, dueDate, dueTime, steps ->
                                    viewModel.createTask(
                                        title = title,
                                        priority = priority,
                                        instructions = instructions,
                                        assignee = assignee,
                                        stationArea = station,
                                        linkedShiftId = linkedShiftId,
                                        dueDate = dueDate,
                                        dueTime = dueTime,
                                        steps = steps
                                    )
                                    navController.popBackStack()
                                },
                                teamMembers = teamMembers,
                                shifts = shifts,
                                branches = branches,
                                preferences = preferences
                            )
                        }

                        composable<ShiftSwapRoute> { entry ->
                            val route = entry.toRoute<ShiftSwapRoute>()
                            val shift = shifts.firstOrNull { it.id == route.shiftId }
                            ShiftSwapScreen(
                                shift = shift,
                                teamMembers = teamMembers,
                                onBack = { navController.popBackStack() },
                                onSendSwap = viewModel::submitShiftSwap
                            )
                        }

                        composable<AdminHubRoute> {
                            LaunchedEffect(Unit) {
                                viewModel.loadSalesSummary()
                            }
                            AdminHubScreen(
                                approvals = approvals,
                                branches = branches,
                                sales = sales,
                                teamMembers = teamMembers,
                                canManageApprovals = canManageApprovals,
                                activeOrganizationName = preferences.activeOrganizationName,
                                defaultCurrency = preferences.defaultCurrency,
                                salesSummary = salesSummary,
                                selectedSalesPeriod = selectedSalesPeriod,
                                isSalesSummaryLoading = isSalesSummaryLoading,
                                onSelectSalesPeriod = { period -> viewModel.loadSalesSummary(period = period) },
                                onBack = { navController.popBackStack() },
                                onOpenCreateTask = { navController.navigate(CreateTaskRoute) },
                                onOpenApprovals = { navController.navigate(ApprovalsRoute) },
                                onOpenSchedule = { navigateTab(ScheduleRoute) },
                                onOpenBranches = { navController.navigate(BranchesRoute) },
                                onOpenBranchSales = { navController.navigate(BranchSalesRoute("ALL")) },
                                onOpenBranchSalesForBranch = { code -> navController.navigate(BranchSalesRoute(code)) },
                                onOpenPreorders = { navController.navigate(PreordersRoute) }
                            )
                        }

                        composable<ApprovalsRoute> {
                            ApprovalsScreen(
                                approvals = approvals,
                                canManageApprovals = canManageApprovals,
                                isSyncing = isApprovalsSyncing,
                                onBack = { navController.popBackStack() },
                                onRefreshApprovals = viewModel::syncApprovalsFromServer,
                                onDecideApproval = viewModel::decideApproval,
                                onBulkDecideApprovals = viewModel::decideApprovalsBulk
                            )
                        }

                        composable<BranchesRoute> {
                            BranchesScreen(
                                branches = branches,
                                onBack = { navController.popBackStack() },
                                onOpenAllSales = { navController.navigate(BranchSalesRoute("ALL")) },
                                onOpenBranchSales = { code -> navController.navigate(BranchSalesRoute(code)) },
                                onToggleBranchRegister = viewModel::toggleBranchRegister,
                                currency = sales.firstOrNull()?.currency ?: preferences.defaultCurrency,
                                geofenceEnforcementMode = attendancePolicy?.geofenceEnforcementMode
                                    ?: shiftWorkspace?.policy?.geofenceEnforcementMode
                                    ?: "OFF",
                                defaultGeofenceRadiusMeters = attendancePolicy?.defaultGeofenceRadiusMeters
                                    ?: shiftWorkspace?.policy?.defaultGeofenceRadiusMeters
                                    ?: 150,
                                canManageShiftPolicy = canManageShiftPolicy,
                                onUpdateGeofencePolicy = { mode -> viewModel.updateGeofenceEnforcementPolicy(mode) },
                                onSaveBranchGeofence = viewModel::updateBranchGeofence
                            )
                        }

                        composable<BranchSalesRoute> { entry ->
                            val route = entry.toRoute<BranchSalesRoute>()
                            LaunchedEffect(Unit) {
                                viewModel.loadSalesSummary()
                            }
                            BranchSalesScreen(
                                initialBranchFilter = route.branchFilter,
                                branches = branches,
                                sales = sales,
                                defaultCurrency = preferences.defaultCurrency,
                                salesSummary = salesSummary,
                                selectedSalesPeriod = selectedSalesPeriod,
                                isSalesSummaryLoading = isSalesSummaryLoading,
                                onSelectSalesPeriod = { period -> viewModel.loadSalesSummary(period = period) },
                                onBack = { navController.popBackStack() },
                                onOpenSaleDetail = { saleId -> navController.navigate(SaleDetailRoute(saleId)) }
                            )
                        }

                        composable<SaleDetailRoute> { entry ->
                            val route = entry.toRoute<SaleDetailRoute>()
                            LaunchedEffect(route.saleId) {
                                viewModel.loadOrderDetail(route.saleId)
                            }
                            val sale = sales.firstOrNull { it.id == route.saleId }
                            val lineItems = saleLineItems.filter { it.saleId == route.saleId }
                            SaleDetailScreen(
                                sale = sale,
                                lineItems = lineItems,
                                onBack = { navController.popBackStack() },
                                onIssueRefund = viewModel::issueRefund
                            )
                        }

                        composable<PreordersRoute> {
                            LaunchedEffect(Unit) {
                                viewModel.loadPreorders()
                            }
                            PreordersScreen(
                                preorders = preorders,
                                isLoading = isPreordersLoading,
                                errorMessage = preordersError,
                                defaultCurrency = preferences.defaultCurrency,
                                onRefresh = { viewModel.loadPreorders() },
                                onBack = { navController.popBackStack() },
                                onOpenPreorderDetail = { orderId ->
                                    navController.navigate(PreorderDetailRoute(orderId))
                                }
                            )
                        }

                        composable<PreorderDetailRoute> { entry ->
                            val route = entry.toRoute<PreorderDetailRoute>()
                            LaunchedEffect(route.orderId) {
                                viewModel.loadPreorderTracking(route.orderId)
                            }
                            PreorderDetailScreen(
                                tracking = preorderTracking?.takeIf { it.orderId == route.orderId },
                                isLoading = isPreorderTrackingLoading,
                                errorMessage = preorderTrackingError,
                                defaultCurrency = preferences.defaultCurrency,
                                onRefresh = { viewModel.loadPreorderTracking(route.orderId) },
                                onBack = { navController.popBackStack() }
                            )
                        }

                        composable<AccountSettingsRoute> {
                            AccountSettingsScreen(
                                preferences = preferences,
                                sessions = sessions,
                                passkeyCount = effectivePasskeyCount,
                                bannerMessage = bannerMessage,
                                onBack = { navController.popBackStack() },
                                onOpenPasskeys = { navController.navigate(PasskeysRoute) },
                                onSaveAccount = viewModel::saveAccountSettings,
                                onChangePassword = viewModel::changeAccountPassword,
                                onRevokeSession = viewModel::revokeSession,
                                onSignOutAllDevices = {
                                    viewModel.signOut(revokeAllDevices = true)
                                    navController.navigateToSignIn()
                                }
                            )
                        }

                        composable<PasskeysRoute> {
                            PasskeysScreen(
                                preferences = preferences,
                                passkeys = passkeys,
                                serverPasskeys = authState.serverPasskeys,
                                androidPasskeyConfig = authState.androidPasskeyConfig,
                                isBusy = isPasskeyBusy,
                                onBack = { navController.popBackStack() },
                                onRefreshServerPasskeys = viewModel::refreshServerPasskeys,
                                onCreatePasskey = { ctx, onResult ->
                                    viewModel.registerPasskey(activityContext = ctx, onResult = onResult)
                                },
                                onRenamePasskey = viewModel::renamePasskey,
                                onDeletePasskey = viewModel::deletePasskey,
                                onRenameServerPasskey = viewModel::renameServerPasskey,
                                onDeleteServerPasskey = viewModel::deleteServerPasskey
                            )
                        }

                        composable<DefaultBranchRoute> {
                            DefaultBranchScreen(
                                preferences = preferences,
                                branches = branches,
                                geofenceStatus = geofenceStatus,
                                onBack = { navController.popBackStack() },
                                onSaveBranch = viewModel::saveDefaultBranch,
                                onDetectNearestBranch = { viewModel.verifyLocationGeofence(autoSelectBranch = true) }
                            )
                        }

                        composable<LanguageRegionRoute> {
                            LanguageRegionScreen(
                                preferences = preferences,
                                onBack = { navController.popBackStack() },
                                onSaveLanguageRegion = viewModel::saveLanguageRegion
                            )
                        }

                        composable<AppearanceRoute> {
                            AppearanceScreen(
                                preferences = preferences,
                                onBack = { navController.popBackStack() },
                                onSaveAppearance = viewModel::saveAppearance
                            )
                        }
                    }
                }
            }
        }
    }
}

private fun NavHostController.navigateToHomeAfterSignIn() {
    navigate(HomeRoute) {
        popUpTo<SignInRoute> { inclusive = true }
        launchSingleTop = true
    }
}

private fun NavHostController.navigateToSignIn() {
    navigate(SignInRoute) {
        popUpTo(0) { inclusive = true }
        launchSingleTop = true
    }
}
