package android.scace.io.ui.screens.auth

import android.content.Context
import androidx.activity.compose.BackHandler
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInHorizontally
import androidx.compose.animation.slideOutHorizontally
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.automirrored.filled.ArrowForward
import androidx.compose.material.icons.filled.Badge
import androidx.compose.material.icons.filled.Email
import androidx.compose.material.icons.filled.ExpandLess
import androidx.compose.material.icons.filled.ExpandMore
import androidx.compose.material.icons.filled.Lock
import androidx.compose.material.icons.filled.MarkEmailRead
import androidx.compose.material.icons.filled.OpenInBrowser
import androidx.compose.material3.Button
import androidx.compose.material3.Checkbox
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.minimumInteractiveComponentSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import android.scace.io.R
import android.scace.io.auth.AuthUiState
import android.scace.io.auth.EmailOtpPurpose
import android.scace.io.data.preferences.UserPreferences
import android.scace.io.platform.ScacePasskeyManager
import android.scace.io.ui.theme.LocalScaceExtended

@Composable
fun SignInScreen(
    preferences: UserPreferences,
    authState: AuthUiState = AuthUiState(),
    isPasskeyBusy: Boolean = false,
    onSendEmailOtp: (email: String, purpose: EmailOtpPurpose) -> Unit = { _, _ -> },
    onSignInEmailOtp: (email: String, otp: String) -> Unit = { _, _ -> },
    onSignInPasskey: (Context, emailHint: String?, onError: (String) -> Unit) -> Unit = { _, _, _ -> },
    onSignInPassword: (email: String, password: String, keepSignedIn: Boolean) -> Unit = { _, _, _ -> },
    onVerifyEmailOtp: (email: String, otp: String) -> Unit = { _, _ -> },
    onResetPasswordWithOtp: (email: String, otp: String, newPassword: String, onSuccess: () -> Unit) -> Unit = { _, _, _, _ -> },
    onLaunchOAuthPkce: (Context) -> Unit = {},
    onDismissVerificationPrompt: () -> Unit = {},
    onResetOtpPrompt: () -> Unit = {},
    onClearAuthMessages: () -> Unit = {}
) {
    val context = LocalContext.current

    var identifier by rememberSaveable {
        mutableStateOf(preferences.workEmail)
    }
    var otpCode by rememberSaveable { mutableStateOf("") }
    var password by rememberSaveable { mutableStateOf("") }
    var keepSignedIn by rememberSaveable { mutableStateOf(true) }
    var showPasswordLogin by rememberSaveable { mutableStateOf(false) }
    var showForgotPassword by rememberSaveable { mutableStateOf(false) }
    var resetOtpCode by rememberSaveable { mutableStateOf("") }
    var newPassword by rememberSaveable { mutableStateOf("") }
    var verifyEmailOtpCode by rememberSaveable { mutableStateOf("") }
    var localError by remember { mutableStateOf<String?>(null) }

    LaunchedEffect(preferences.workEmail, preferences.activeOrganizationId) {
        if (identifier.isBlank() && preferences.workEmail.isNotBlank()) {
            identifier = preferences.workEmail
        }
    }

    val otpEmail = authState.otpSentToEmail
    val isOtpStep = otpEmail != null
    val effectiveError = localError ?: authState.authError
    val busy = isPasskeyBusy || authState.isBusy

    val invalidEmailMessage = stringResource(R.string.signin_invalid_email_error)
    val invalidOtpMessage = stringResource(R.string.signin_otp_invalid_error)

    fun submitEmailForOtp() {
        val trimmedEmail = identifier.trim()
        val atIdx = trimmedEmail.indexOf('@')
        val isValidEmail = atIdx > 0 && atIdx < trimmedEmail.lastIndex
        if (!isValidEmail) {
            localError = invalidEmailMessage
        } else {
            localError = null
            otpCode = ""
            onClearAuthMessages()
            onSendEmailOtp(trimmedEmail, EmailOtpPurpose.SIGN_IN)
        }
    }

    fun submitOtpVerification(targetEmail: String) {
        if (otpCode.length != 6) {
            localError = invalidOtpMessage
        } else {
            localError = null
            onSignInEmailOtp(targetEmail, otpCode)
        }
    }

    fun returnToEmailStep() {
        otpCode = ""
        localError = null
        onResetOtpPrompt()
    }

    BackHandler(enabled = isOtpStep) {
        returnToEmailStep()
    }

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.surface)
            .windowInsetsPadding(WindowInsets.safeDrawing),
        contentAlignment = Alignment.Center
    ) {
        Column(
            modifier = Modifier
                .widthIn(max = 460.dp)
                .fillMaxSize()
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 20.dp, vertical = 24.dp),
            verticalArrangement = Arrangement.spacedBy(20.dp, Alignment.CenterVertically),
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            // Brand Header
            Column(
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(8.dp),
                modifier = Modifier.padding(top = 8.dp)
            ) {
                Box(
                    modifier = Modifier
                        .size(56.dp)
                        .clip(RoundedCornerShape(14.dp))
                        .background(Color.Black)
                        .border(
                            BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                            shape = RoundedCornerShape(14.dp)
                        ),
                    contentAlignment = Alignment.Center
                ) {
                    if (isOtpStep) {
                        Icon(
                            imageVector = Icons.Default.MarkEmailRead,
                            contentDescription = stringResource(R.string.signin_title),
                            tint = Color(0xFF00E676),
                            modifier = Modifier.size(30.dp)
                        )
                    } else {
                        Image(
                            painter = painterResource(id = R.drawable.scace_logo),
                            contentDescription = stringResource(R.string.signin_title),
                            modifier = Modifier
                                .size(50.dp)
                                .clip(RoundedCornerShape(12.dp)),
                            contentScale = ContentScale.Fit
                        )
                    }
                }
                Text(
                    text = stringResource(R.string.signin_title),
                    style = MaterialTheme.typography.headlineLarge,
                    color = MaterialTheme.colorScheme.onSurface
                )
                Text(
                    text = if (isOtpStep) {
                        stringResource(R.string.signin_otp_subtitle, otpEmail.orEmpty())
                    } else {
                        stringResource(R.string.signin_subtitle_email)
                    },
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    textAlign = TextAlign.Center
                )
            }

            // Auth Step Content: Email Entry -> Dedicated OTP Input Screen
            AnimatedContent(
                targetState = otpEmail,
                transitionSpec = {
                    val duration = if (preferences.reduceMotion) 0 else 220
                    if (targetState != null) {
                        (slideInHorizontally(tween(duration)) { it / 3 } + fadeIn(tween(duration))) togetherWith
                            (slideOutHorizontally(tween(duration)) { -it / 3 } + fadeOut(tween(duration)))
                    } else {
                        (slideInHorizontally(tween(duration)) { -it / 3 } + fadeIn(tween(duration))) togetherWith
                            (slideOutHorizontally(tween(duration)) { it / 3 } + fadeOut(tween(duration)))
                    }
                },
                label = "signin_step_transition",
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(vertical = 18.dp)
            ) { activeOtpEmail ->
                if (activeOtpEmail == null) {
                    // Step 1: Email Input + Verify + Passkey Support
                    Surface(
                        modifier = Modifier
                            .fillMaxWidth()
                            .testTag("signin_email_step_card"),
                        shape = RoundedCornerShape(12.dp),
                        color = MaterialTheme.colorScheme.surfaceContainerLow,
                        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                        tonalElevation = 2.dp
                    ) {
                        Column(
                            modifier = Modifier.padding(20.dp),
                            verticalArrangement = Arrangement.spacedBy(14.dp)
                        ) {
                            Text(
                                text = stringResource(R.string.signin_work_email_label),
                                style = MaterialTheme.typography.labelMedium,
                                color = MaterialTheme.colorScheme.onSurface
                            )

                            OutlinedTextField(
                                value = identifier,
                                onValueChange = {
                                    identifier = it
                                    localError = null
                                    if (authState.authError != null) onClearAuthMessages()
                                },
                                singleLine = true,
                                leadingIcon = {
                                    Icon(
                                        imageVector = Icons.Default.Email,
                                        contentDescription = null,
                                        tint = MaterialTheme.colorScheme.onSurfaceVariant
                                    )
                                },
                                keyboardOptions = KeyboardOptions(
                                    keyboardType = KeyboardType.Email,
                                    imeAction = ImeAction.Done
                                ),
                                keyboardActions = KeyboardActions(
                                    onDone = { if (!busy) submitEmailForOtp() }
                                ),
                                placeholder = { Text(stringResource(R.string.signin_work_email_placeholder)) },
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .testTag("signin_identifier_input")
                            )

                            Button(
                                onClick = { submitEmailForOtp() },
                                enabled = !busy,
                                shape = RoundedCornerShape(8.dp),
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .height(48.dp)
                                    .testTag("send_otp_button")
                            ) {
                                if (authState.isBusy) {
                                    CircularProgressIndicator(
                                        modifier = Modifier.size(18.dp),
                                        strokeWidth = 2.dp,
                                        color = MaterialTheme.colorScheme.onPrimary
                                    )
                                    Text(
                                        text = "  ${stringResource(R.string.signin_sending_code)}",
                                        style = MaterialTheme.typography.labelLarge
                                    )
                                } else {
                                    Text(
                                        text = stringResource(R.string.signin_verify_button),
                                        style = MaterialTheme.typography.labelLarge
                                    )
                                    Icon(
                                        imageVector = Icons.AutoMirrored.Filled.ArrowForward,
                                        contentDescription = null,
                                        modifier = Modifier
                                            .padding(start = 8.dp)
                                            .size(18.dp)
                                    )
                                }
                            }

                            AnimatedVisibility(visible = effectiveError != null) {
                                Text(
                                    text = effectiveError.orEmpty(),
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.error,
                                    modifier = Modifier.testTag("signin_error_text")
                                )
                            }

                            AnimatedVisibility(visible = authState.authInfoMessage != null) {
                                Text(
                                    text = authState.authInfoMessage.orEmpty(),
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.primary,
                                    modifier = Modifier.testTag("signin_info_text")
                                )
                            }

                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(8.dp),
                                modifier = Modifier.padding(vertical = 2.dp)
                            ) {
                                HorizontalDivider(
                                    modifier = Modifier.weight(1f),
                                    color = MaterialTheme.colorScheme.outlineVariant
                                )
                                Text(
                                    text = "or",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                                HorizontalDivider(
                                    modifier = Modifier.weight(1f),
                                    color = MaterialTheme.colorScheme.outlineVariant
                                )
                            }

                            // Passkey / Credential Manager Sign-In
                            OutlinedButton(
                                onClick = {
                                    localError = null
                                    onClearAuthMessages()
                                    val emailHint = identifier.trim().takeIf { it.contains("@") }
                                    onSignInPasskey(context, emailHint) { message ->
                                        localError = message
                                    }
                                },
                                enabled = !busy,
                                shape = RoundedCornerShape(8.dp),
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .height(48.dp)
                                    .testTag("signin_passkey_button")
                            ) {
                                if (isPasskeyBusy) {
                                    CircularProgressIndicator(
                                        modifier = Modifier.size(18.dp),
                                        strokeWidth = 2.dp
                                    )
                                    Text(
                                        text = "  ${stringResource(R.string.signin_passkey_checking)}",
                                        style = MaterialTheme.typography.labelMedium
                                    )
                                } else {
                                    Icon(
                                        painter = painterResource(id = R.drawable.ic_passkey),
                                        contentDescription = null,
                                        modifier = Modifier.size(18.dp)
                                    )
                                    Text(
                                        text = "  Sign in with a passkey (${ScacePasskeyManager.RP_ID})",
                                        style = MaterialTheme.typography.labelMedium
                                    )
                                }
                            }

                            // Browser SSO / OAuth2 PKCE via Chrome Custom Tabs
                            OutlinedButton(
                                onClick = {
                                    localError = null
                                    onClearAuthMessages()
                                    onLaunchOAuthPkce(context)
                                },
                                enabled = !busy,
                                shape = RoundedCornerShape(8.dp),
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .height(48.dp)
                                    .testTag("signin_sso_browser_button")
                            ) {
                                Icon(
                                    imageVector = Icons.Default.OpenInBrowser,
                                    contentDescription = null,
                                    modifier = Modifier.size(18.dp)
                                )
                                Text(
                                    text = "  ${stringResource(R.string.signin_sso_browser_button)}",
                                    style = MaterialTheme.typography.labelMedium
                                )
                            }

                            // Pending Email Verification Prompt (403 from password sign-in)
                            val pendingEmail = authState.pendingVerificationEmail
                            if (pendingEmail != null) {
                                Surface(
                                    shape = RoundedCornerShape(8.dp),
                                    color = MaterialTheme.colorScheme.surfaceContainerHigh,
                                    border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .testTag("signin_email_verification_card")
                                ) {
                                    Column(
                                        modifier = Modifier.padding(12.dp),
                                        verticalArrangement = Arrangement.spacedBy(10.dp)
                                    ) {
                                        Row(
                                            modifier = Modifier.fillMaxWidth(),
                                            horizontalArrangement = Arrangement.SpaceBetween,
                                            verticalAlignment = Alignment.CenterVertically
                                        ) {
                                            Text(
                                                text = stringResource(R.string.signin_verify_email_title),
                                                style = MaterialTheme.typography.labelLarge,
                                                color = MaterialTheme.colorScheme.onSurface
                                            )
                                            TextButton(
                                                onClick = onDismissVerificationPrompt,
                                                enabled = !busy
                                            ) {
                                                Text("Dismiss", style = MaterialTheme.typography.labelSmall)
                                            }
                                        }
                                        Text(
                                            text = "Enter the 6-digit verification code sent to $pendingEmail.",
                                            style = MaterialTheme.typography.bodySmall,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant
                                        )
                                        OutlinedTextField(
                                            value = verifyEmailOtpCode,
                                            onValueChange = { raw ->
                                                verifyEmailOtpCode = raw.filter(Char::isDigit).take(6)
                                                localError = null
                                            },
                                            singleLine = true,
                                            label = { Text(stringResource(R.string.signin_otp_label)) },
                                            keyboardOptions = KeyboardOptions(
                                                keyboardType = KeyboardType.NumberPassword,
                                                imeAction = ImeAction.Done
                                            ),
                                            modifier = Modifier
                                                .fillMaxWidth()
                                                .testTag("signin_verify_email_otp_input")
                                        )
                                        Row(
                                            modifier = Modifier.fillMaxWidth(),
                                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                                        ) {
                                            OutlinedButton(
                                                onClick = {
                                                    localError = null
                                                    onSendEmailOtp(pendingEmail, EmailOtpPurpose.EMAIL_VERIFICATION)
                                                },
                                                enabled = !busy,
                                                shape = RoundedCornerShape(8.dp),
                                                modifier = Modifier
                                                    .weight(1f)
                                                    .testTag("signin_verify_email_resend_button")
                                            ) {
                                                Text(
                                                    text = stringResource(R.string.signin_verify_email_resend),
                                                    style = MaterialTheme.typography.labelSmall
                                                )
                                            }
                                            Button(
                                                onClick = {
                                                    if (verifyEmailOtpCode.length != 6) {
                                                        localError = invalidOtpMessage
                                                    } else {
                                                        localError = null
                                                        onVerifyEmailOtp(pendingEmail, verifyEmailOtpCode)
                                                    }
                                                },
                                                enabled = !busy,
                                                shape = RoundedCornerShape(8.dp),
                                                modifier = Modifier
                                                    .weight(1f)
                                                    .testTag("signin_verify_email_confirm_button")
                                            ) {
                                                Text(
                                                    text = stringResource(R.string.signin_verify_email_submit),
                                                    style = MaterialTheme.typography.labelSmall
                                                )
                                            }
                                        }
                                    }
                                }
                            }

                            // Expandable Email + Password & Forgot Password Accordion
                            TextButton(
                                onClick = {
                                    showPasswordLogin = !showPasswordLogin
                                    if (!showPasswordLogin) showForgotPassword = false
                                    localError = null
                                },
                                enabled = !busy,
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .testTag("signin_password_section_toggle")
                            ) {
                                Text(
                                    text = stringResource(
                                        if (showPasswordLogin) R.string.signin_password_hide
                                        else R.string.signin_password_toggle
                                    ),
                                    style = MaterialTheme.typography.labelMedium
                                )
                                Icon(
                                    imageVector = if (showPasswordLogin) Icons.Default.ExpandLess else Icons.Default.ExpandMore,
                                    contentDescription = null,
                                    modifier = Modifier
                                        .padding(start = 6.dp)
                                        .size(18.dp)
                                )
                            }

                            if (showPasswordLogin) {
                                Column(
                                    verticalArrangement = Arrangement.spacedBy(10.dp),
                                    modifier = Modifier.fillMaxWidth()
                                ) {
                                    if (!showForgotPassword) {
                                        OutlinedTextField(
                                            value = password,
                                            onValueChange = {
                                                password = it
                                                localError = null
                                                if (authState.authError != null) onClearAuthMessages()
                                            },
                                            singleLine = true,
                                            label = { Text(stringResource(R.string.signin_password_label)) },
                                            placeholder = { Text(stringResource(R.string.signin_password_placeholder)) },
                                            leadingIcon = {
                                                Icon(
                                                    imageVector = Icons.Default.Lock,
                                                    contentDescription = null,
                                                    tint = MaterialTheme.colorScheme.onSurfaceVariant
                                                )
                                            },
                                            visualTransformation = PasswordVisualTransformation(),
                                            keyboardOptions = KeyboardOptions(
                                                keyboardType = KeyboardType.Password,
                                                imeAction = ImeAction.Done
                                            ),
                                            modifier = Modifier
                                                .fillMaxWidth()
                                                .testTag("signin_password_input")
                                        )

                                        Row(
                                            modifier = Modifier.fillMaxWidth(),
                                            horizontalArrangement = Arrangement.SpaceBetween,
                                            verticalAlignment = Alignment.CenterVertically
                                        ) {
                                            Row(
                                                verticalAlignment = Alignment.CenterVertically
                                            ) {
                                                Checkbox(
                                                    checked = keepSignedIn,
                                                    onCheckedChange = { keepSignedIn = it },
                                                    enabled = !busy
                                                )
                                                Text(
                                                    text = stringResource(R.string.signin_keep_signed_in),
                                                    style = MaterialTheme.typography.bodySmall,
                                                    color = MaterialTheme.colorScheme.onSurface
                                                )
                                            }
                                            TextButton(
                                                onClick = {
                                                    showForgotPassword = true
                                                    localError = null
                                                    onClearAuthMessages()
                                                },
                                                enabled = !busy,
                                                modifier = Modifier.testTag("signin_forgot_password_button")
                                            ) {
                                                Text(
                                                    text = stringResource(R.string.signin_forgot_password),
                                                    style = MaterialTheme.typography.labelMedium
                                                )
                                            }
                                        }

                                        Button(
                                            onClick = {
                                                val trimmedEmail = identifier.trim()
                                                val atIdx = trimmedEmail.indexOf('@')
                                                if (atIdx <= 0 || atIdx >= trimmedEmail.lastIndex) {
                                                    localError = invalidEmailMessage
                                                } else if (password.isBlank()) {
                                                    localError = "Enter your password."
                                                } else {
                                                    localError = null
                                                    onClearAuthMessages()
                                                    onSignInPassword(trimmedEmail, password, keepSignedIn)
                                                }
                                            },
                                            enabled = !busy,
                                            shape = RoundedCornerShape(8.dp),
                                            modifier = Modifier
                                                .fillMaxWidth()
                                                .height(48.dp)
                                                .testTag("signin_password_submit_button")
                                        ) {
                                            Text(
                                                text = stringResource(R.string.signin_password_submit),
                                                style = MaterialTheme.typography.labelLarge
                                            )
                                        }
                                    } else {
                                        Text(
                                            text = "Reset password using a 6-digit code sent to your work email.",
                                            style = MaterialTheme.typography.bodySmall,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant
                                        )
                                        OutlinedButton(
                                            onClick = {
                                                val trimmedEmail = identifier.trim()
                                                val atIdx = trimmedEmail.indexOf('@')
                                                if (atIdx <= 0 || atIdx >= trimmedEmail.lastIndex) {
                                                    localError = invalidEmailMessage
                                                } else {
                                                    localError = null
                                                    onClearAuthMessages()
                                                    onSendEmailOtp(trimmedEmail, EmailOtpPurpose.FORGET_PASSWORD)
                                                }
                                            },
                                            enabled = !busy,
                                            shape = RoundedCornerShape(8.dp),
                                            modifier = Modifier
                                                .fillMaxWidth()
                                                .testTag("signin_reset_send_code_button")
                                        ) {
                                            Text(
                                                text = stringResource(R.string.signin_reset_send_code),
                                                style = MaterialTheme.typography.labelMedium
                                            )
                                        }
                                        OutlinedTextField(
                                            value = resetOtpCode,
                                            onValueChange = { raw ->
                                                resetOtpCode = raw.filter(Char::isDigit).take(6)
                                                localError = null
                                            },
                                            singleLine = true,
                                            label = { Text(stringResource(R.string.signin_otp_label)) },
                                            keyboardOptions = KeyboardOptions(
                                                keyboardType = KeyboardType.NumberPassword,
                                                imeAction = ImeAction.Next
                                            ),
                                            modifier = Modifier
                                                .fillMaxWidth()
                                                .testTag("signin_reset_otp_input")
                                        )
                                        OutlinedTextField(
                                            value = newPassword,
                                            onValueChange = {
                                                newPassword = it
                                                localError = null
                                            },
                                            singleLine = true,
                                            label = { Text(stringResource(R.string.signin_reset_new_password_label)) },
                                            visualTransformation = PasswordVisualTransformation(),
                                            keyboardOptions = KeyboardOptions(
                                                keyboardType = KeyboardType.Password,
                                                imeAction = ImeAction.Done
                                            ),
                                            modifier = Modifier
                                                .fillMaxWidth()
                                                .testTag("signin_reset_new_password_input")
                                        )
                                        Row(
                                            modifier = Modifier.fillMaxWidth(),
                                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                                        ) {
                                            TextButton(
                                                onClick = {
                                                    showForgotPassword = false
                                                    resetOtpCode = ""
                                                    newPassword = ""
                                                    localError = null
                                                },
                                                enabled = !busy
                                            ) {
                                                Text("Back to password", style = MaterialTheme.typography.labelMedium)
                                            }
                                            Button(
                                                onClick = {
                                                    val trimmedEmail = identifier.trim()
                                                    val atIdx = trimmedEmail.indexOf('@')
                                                    if (atIdx <= 0 || atIdx >= trimmedEmail.lastIndex) {
                                                        localError = invalidEmailMessage
                                                    } else if (resetOtpCode.length != 6) {
                                                        localError = invalidOtpMessage
                                                    } else if (newPassword.length < 8) {
                                                        localError = "New password must be at least 8 characters."
                                                    } else {
                                                        localError = null
                                                        onResetPasswordWithOtp(trimmedEmail, resetOtpCode, newPassword) {
                                                            showForgotPassword = false
                                                            resetOtpCode = ""
                                                            newPassword = ""
                                                        }
                                                    }
                                                },
                                                enabled = !busy,
                                                shape = RoundedCornerShape(8.dp),
                                                modifier = Modifier
                                                    .weight(1f)
                                                    .testTag("signin_reset_submit_button")
                                            ) {
                                                Text(
                                                    text = stringResource(R.string.signin_reset_submit),
                                                    style = MaterialTheme.typography.labelMedium
                                                )
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }
                } else {
                    // Step 2: Dedicated 6-Digit OTP Verification Screen
                    Surface(
                        modifier = Modifier
                            .fillMaxWidth()
                            .testTag("signin_otp_screen_card"),
                        shape = RoundedCornerShape(12.dp),
                        color = MaterialTheme.colorScheme.surfaceContainerLow,
                        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                        tonalElevation = 2.dp
                    ) {
                        Column(
                            modifier = Modifier.padding(20.dp),
                            verticalArrangement = Arrangement.spacedBy(14.dp)
                        ) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Text(
                                    text = stringResource(R.string.signin_otp_title),
                                    style = MaterialTheme.typography.titleMedium,
                                    color = MaterialTheme.colorScheme.onSurface
                                )
                                TextButton(
                                    onClick = { returnToEmailStep() },
                                    enabled = !busy,
                                    modifier = Modifier
                                        .minimumInteractiveComponentSize()
                                        .testTag("otp_change_email_button")
                                ) {
                                    Icon(
                                        imageVector = Icons.AutoMirrored.Filled.ArrowBack,
                                        contentDescription = stringResource(R.string.signin_otp_change_email),
                                        modifier = Modifier
                                            .padding(end = 4.dp)
                                            .size(16.dp)
                                    )
                                    Text(
                                        text = stringResource(R.string.signin_otp_change_email),
                                        style = MaterialTheme.typography.labelMedium
                                    )
                                }
                            }

                            Surface(
                                shape = RoundedCornerShape(8.dp),
                                color = MaterialTheme.colorScheme.surfaceContainerHigh,
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                Row(
                                    modifier = Modifier.padding(horizontal = 12.dp, vertical = 10.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                                ) {
                                    Icon(
                                        imageVector = Icons.Default.Email,
                                        contentDescription = null,
                                        tint = MaterialTheme.colorScheme.primary,
                                        modifier = Modifier.size(16.dp)
                                    )
                                    Text(
                                        text = activeOtpEmail,
                                        style = MaterialTheme.typography.bodySmall,
                                        color = MaterialTheme.colorScheme.onSurface,
                                        modifier = Modifier.testTag("otp_target_email_text")
                                    )
                                }
                            }

                            Text(
                                text = stringResource(R.string.signin_otp_label),
                                style = MaterialTheme.typography.labelMedium,
                                color = MaterialTheme.colorScheme.onSurface
                            )

                            OtpDigitBoxesField(
                                value = otpCode,
                                onValueChange = { raw ->
                                    val digits = raw.filter(Char::isDigit).take(6)
                                    otpCode = digits
                                    localError = null
                                    if (authState.authError != null) onClearAuthMessages()
                                },
                                onDone = {
                                    if (!busy && otpCode.length == 6) {
                                        submitOtpVerification(activeOtpEmail)
                                    }
                                },
                                enabled = !busy,
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .testTag("otp_code_input")
                            )

                            Button(
                                onClick = { submitOtpVerification(activeOtpEmail) },
                                enabled = !busy,
                                shape = RoundedCornerShape(8.dp),
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .height(48.dp)
                                    .testTag("signin_otp_submit_button")
                            ) {
                                if (authState.isBusy) {
                                    CircularProgressIndicator(
                                        modifier = Modifier.size(18.dp),
                                        strokeWidth = 2.dp,
                                        color = MaterialTheme.colorScheme.onPrimary
                                    )
                                    Text(
                                        text = "  ${stringResource(R.string.signin_otp_verifying)}",
                                        style = MaterialTheme.typography.labelLarge
                                    )
                                } else {
                                    Text(
                                        text = stringResource(R.string.signin_otp_verify_button),
                                        style = MaterialTheme.typography.labelLarge
                                    )
                                }
                            }

                            OutlinedButton(
                                onClick = {
                                    localError = null
                                    otpCode = ""
                                    onClearAuthMessages()
                                    onSendEmailOtp(activeOtpEmail, EmailOtpPurpose.SIGN_IN)
                                },
                                enabled = !busy,
                                shape = RoundedCornerShape(8.dp),
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .height(48.dp)
                                    .testTag("resend_otp_button")
                            ) {
                                Text(
                                    text = stringResource(R.string.signin_otp_resend_button),
                                    style = MaterialTheme.typography.labelMedium
                                )
                            }

                            AnimatedVisibility(visible = effectiveError != null) {
                                Text(
                                    text = effectiveError.orEmpty(),
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.error,
                                    modifier = Modifier.testTag("signin_error_text")
                                )
                            }

                            AnimatedVisibility(visible = authState.authInfoMessage != null) {
                                Text(
                                    text = authState.authInfoMessage.orEmpty(),
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.primary,
                                    modifier = Modifier.testTag("signin_info_text")
                                )
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun OtpDigitBoxesField(
    value: String,
    onValueChange: (String) -> Unit,
    onDone: () -> Unit,
    enabled: Boolean,
    modifier: Modifier = Modifier
) {
    val ext = LocalScaceExtended.current
    BasicTextField(
        value = value,
        onValueChange = onValueChange,
        enabled = enabled,
        singleLine = true,
        keyboardOptions = KeyboardOptions(
            keyboardType = KeyboardType.NumberPassword,
            imeAction = ImeAction.Done
        ),
        keyboardActions = KeyboardActions(
            onDone = { onDone() }
        ),
        cursorBrush = SolidColor(MaterialTheme.colorScheme.primary),
        modifier = modifier,
        decorationBox = {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                repeat(6) { index ->
                    val char = value.getOrNull(index)?.toString().orEmpty()
                    val isFocusedCell = index == value.length && value.length < 6
                    val borderColor = when {
                        isFocusedCell -> MaterialTheme.colorScheme.primary
                        char.isNotEmpty() -> MaterialTheme.colorScheme.primary.copy(alpha = 0.65f)
                        else -> MaterialTheme.colorScheme.outlineVariant
                    }
                    val containerColor = if (char.isNotEmpty()) {
                        MaterialTheme.colorScheme.surfaceContainerHighest
                    } else {
                        MaterialTheme.colorScheme.surface
                    }
                    Box(
                        modifier = Modifier
                            .weight(1f)
                            .height(54.dp)
                            .clip(RoundedCornerShape(8.dp))
                            .background(containerColor)
                            .border(
                                width = if (isFocusedCell) 2.dp else 1.dp,
                                color = borderColor,
                                shape = RoundedCornerShape(8.dp)
                            ),
                        contentAlignment = Alignment.Center
                    ) {
                        Text(
                            text = char,
                            style = MaterialTheme.typography.titleLarge.merge(ext.monoStyle).copy(
                                fontWeight = FontWeight.SemiBold
                            ),
                            color = MaterialTheme.colorScheme.onSurface,
                            textAlign = TextAlign.Center
                        )
                    }
                }
            }
        }
    )
}
