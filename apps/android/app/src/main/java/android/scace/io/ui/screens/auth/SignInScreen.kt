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
import androidx.compose.material.icons.filled.MarkEmailRead
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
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
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import android.scace.io.R
import android.scace.io.auth.AuthUiState
import android.scace.io.auth.EmailOtpPurpose
import android.scace.io.data.preferences.UserPreferences
import android.scace.io.platform.ScacePasskeyManager
import android.scace.io.ui.theme.LocalScaceExtended

private const val DEFAULT_TEMPLATE_EMAIL = "elena.rostova@vektor.co.ke"

@Composable
fun SignInScreen(
    preferences: UserPreferences,
    authState: AuthUiState = AuthUiState(),
    isPasskeyBusy: Boolean = false,
    onSendEmailOtp: (email: String, purpose: EmailOtpPurpose) -> Unit = { _, _ -> },
    onSignInEmailOtp: (email: String, otp: String) -> Unit = { _, _ -> },
    onSignInPasskey: (Context, emailHint: String?, onError: (String) -> Unit) -> Unit = { _, _, _ -> },
    onToggleMockMode: (Boolean) -> Unit = {},
    onResetOtpPrompt: () -> Unit = {},
    onClearAuthMessages: () -> Unit = {}
) {
    val context = LocalContext.current

    var identifier by rememberSaveable {
        mutableStateOf(
            if (preferences.workEmail == DEFAULT_TEMPLATE_EMAIL && preferences.activeOrganizationId.isBlank()) {
                ""
            } else {
                preferences.workEmail
            }
        )
    }
    var otpCode by rememberSaveable { mutableStateOf("") }
    var localError by remember { mutableStateOf<String?>(null) }

    LaunchedEffect(preferences.workEmail, preferences.activeOrganizationId) {
        val hasSavedUserEmail = preferences.workEmail.isNotBlank() &&
            (preferences.workEmail != DEFAULT_TEMPLATE_EMAIL || preferences.activeOrganizationId.isNotBlank())
        if (identifier.isBlank() && hasSavedUserEmail) {
            identifier = preferences.workEmail
        }
    }

    val otpEmail = authState.otpSentToEmail
    val isOtpStep = otpEmail != null
    val isMockMode = authState.isMockMode || preferences.isMockMode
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
                        .size(52.dp)
                        .clip(RoundedCornerShape(12.dp))
                        .background(MaterialTheme.colorScheme.primary),
                    contentAlignment = Alignment.Center
                ) {
                    Icon(
                        imageVector = if (isOtpStep) Icons.Default.MarkEmailRead else Icons.Default.Badge,
                        contentDescription = stringResource(R.string.signin_title),
                        tint = MaterialTheme.colorScheme.onPrimary,
                        modifier = Modifier.size(28.dp)
                    )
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

                            HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)

                            // Offline Mock Testing Mode Switch
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.SpaceBetween
                            ) {
                                Column(
                                    modifier = Modifier
                                        .weight(1f)
                                        .padding(end = 12.dp),
                                    verticalArrangement = Arrangement.spacedBy(2.dp)
                                ) {
                                    Text(
                                        text = stringResource(R.string.signin_mock_mode_title),
                                        style = MaterialTheme.typography.labelMedium,
                                        color = MaterialTheme.colorScheme.onSurface
                                    )
                                    Text(
                                        text = stringResource(R.string.signin_mock_mode_subtitle),
                                        style = MaterialTheme.typography.bodySmall,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant
                                    )
                                }
                                Switch(
                                    checked = isMockMode,
                                    onCheckedChange = { enabled ->
                                        localError = null
                                        onToggleMockMode(enabled)
                                    },
                                    enabled = !busy,
                                    modifier = Modifier.testTag("signin_mock_mode_switch")
                                )
                            }

                            AnimatedVisibility(visible = isMockMode) {
                                Surface(
                                    shape = RoundedCornerShape(8.dp),
                                    color = MaterialTheme.colorScheme.secondaryContainer,
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .testTag("signin_mock_mode_banner")
                                ) {
                                    Text(
                                        text = stringResource(R.string.signin_mock_mode_active_hint),
                                        style = MaterialTheme.typography.bodySmall,
                                        color = MaterialTheme.colorScheme.onSecondaryContainer,
                                        modifier = Modifier.padding(horizontal = 12.dp, vertical = 10.dp)
                                    )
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
