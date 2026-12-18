package android.scace.io.ui.screens.splash

import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import android.scace.io.R
import android.scace.io.ui.theme.LocalScaceExtended
import kotlinx.coroutines.delay

@Composable
fun SplashScreen(
    isSessionRestored: Boolean,
    onSplashComplete: () -> Unit,
    modifier: Modifier = Modifier
) {
    val extended = LocalScaceExtended.current
    val isDark = extended.isDark
    val reduceMotion = extended.reduceMotion

    var targetProgress by remember { mutableFloatStateOf(0.15f) }

    LaunchedEffect(Unit) {
        delay(120)
        targetProgress = 0.45f
        delay(300)
        targetProgress = 0.78f
    }

    LaunchedEffect(isSessionRestored) {
        if (isSessionRestored) {
            delay(350)
            targetProgress = 1.0f
            delay(350)
            onSplashComplete()
        }
    }

    val animatedProgress by animateFloatAsState(
        targetValue = targetProgress,
        animationSpec = tween(
            durationMillis = if (reduceMotion) 0 else 380,
            easing = FastOutSlowInEasing
        ),
        label = "splashProgressAnimation"
    )

    val infiniteTransition = rememberInfiniteTransition(label = "smokyTransitions")

    // Gentle smoky ambient drifts
    val smokeDrift1 by infiniteTransition.animateFloat(
        initialValue = -35f,
        targetValue = 35f,
        animationSpec = infiniteRepeatable(
            animation = tween(durationMillis = 6200, easing = LinearEasing),
            repeatMode = RepeatMode.Reverse
        ),
        label = "smokeDrift1"
    )

    val smokeDrift2 by infiniteTransition.animateFloat(
        initialValue = 28f,
        targetValue = -28f,
        animationSpec = infiniteRepeatable(
            animation = tween(durationMillis = 5400, easing = LinearEasing),
            repeatMode = RepeatMode.Reverse
        ),
        label = "smokeDrift2"
    )

    val smokePulseAlpha by infiniteTransition.animateFloat(
        initialValue = 0.82f,
        targetValue = 1.0f,
        animationSpec = infiniteRepeatable(
            animation = tween(durationMillis = 3200, easing = FastOutSlowInEasing),
            repeatMode = RepeatMode.Reverse
        ),
        label = "smokePulseAlpha"
    )

    val shimmerOffset by infiniteTransition.animateFloat(
        initialValue = -1f,
        targetValue = 2f,
        animationSpec = infiniteRepeatable(
            animation = tween(durationMillis = 1400, easing = LinearEasing),
            repeatMode = RepeatMode.Restart
        ),
        label = "progressShimmer"
    )

    val textPulseAlpha by infiniteTransition.animateFloat(
        initialValue = 0.65f,
        targetValue = 1.0f,
        animationSpec = infiniteRepeatable(
            animation = tween(durationMillis = 1100, easing = FastOutSlowInEasing),
            repeatMode = RepeatMode.Reverse
        ),
        label = "textPulseAlpha"
    )

    val effectiveSmoke1 = if (reduceMotion) 0f else smokeDrift1
    val effectiveSmoke2 = if (reduceMotion) 0f else smokeDrift2
    val effectivePulse = if (reduceMotion) 1f else smokePulseAlpha
    val effectiveTextAlpha = if (reduceMotion) 1f else textPulseAlpha

    Box(
        modifier = modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.background)
    ) {
        // Atmospheric smoky background drawn on Canvas using theme-adaptive layered radial & linear gradients
        Canvas(modifier = Modifier.fillMaxSize()) {
            val width = size.width
            val height = size.height
            val minDim = size.minDimension
            val maxDim = size.maxDimension

            // 1. Base gradient fill aligned with current app theme
            val baseGradient = if (isDark) {
                Brush.verticalGradient(
                    colors = listOf(
                        Color(0xFF0F1115),
                        Color(0xFF161920),
                        Color(0xFF0C0E12)
                    )
                )
            } else {
                Brush.verticalGradient(
                    colors = listOf(
                        Color(0xFFF1F5F9),
                        Color(0xFFF8FAFC),
                        Color(0xFFE2E8F0)
                    )
                )
            }
            drawRect(brush = baseGradient)

            // 2. Upper-left smoky plume
            val plume1Center = Offset(
                x = width * 0.28f + effectiveSmoke1 * 1.5f,
                y = height * 0.30f + effectiveSmoke2 * 0.8f
            )
            val plume1Colors = if (isDark) {
                listOf(
                    Color(0xFF1E2430).copy(alpha = 0.60f * effectivePulse),
                    Color(0xFF161A22).copy(alpha = 0.30f * effectivePulse),
                    Color.Transparent
                )
            } else {
                listOf(
                    Color(0xFFCBD5E1).copy(alpha = 0.50f * effectivePulse),
                    Color(0xFFE2E8F0).copy(alpha = 0.25f * effectivePulse),
                    Color.Transparent
                )
            }
            drawCircle(
                brush = Brush.radialGradient(
                    colors = plume1Colors,
                    center = plume1Center,
                    radius = minDim * 0.72f
                ),
                center = plume1Center,
                radius = minDim * 0.72f
            )

            // 3. Center-right atmospheric misty plume
            val plume2Center = Offset(
                x = width * 0.74f + effectiveSmoke2 * 1.6f,
                y = height * 0.46f + effectiveSmoke1 * 0.9f
            )
            val plume2Colors = if (isDark) {
                listOf(
                    Color(0xFF222733).copy(alpha = 0.65f * effectivePulse),
                    Color(0xFF181C26).copy(alpha = 0.32f * effectivePulse),
                    Color.Transparent
                )
            } else {
                listOf(
                    Color(0xFFD3DCE6).copy(alpha = 0.52f * effectivePulse),
                    Color(0xFFE5ECF4).copy(alpha = 0.24f * effectivePulse),
                    Color.Transparent
                )
            }
            drawCircle(
                brush = Brush.radialGradient(
                    colors = plume2Colors,
                    center = plume2Center,
                    radius = minDim * 0.84f
                ),
                center = plume2Center,
                radius = minDim * 0.84f
            )

            // 4. Brand green ethereal ambient glow directly behind the center emblem
            val centerGlow = Offset(x = width * 0.50f, y = height * 0.42f)
            val glowColors = if (isDark) {
                listOf(
                    Color(0xFF00E676).copy(alpha = 0.16f * effectivePulse),
                    Color(0xFF00C853).copy(alpha = 0.06f * effectivePulse),
                    Color.Transparent
                )
            } else {
                listOf(
                    Color(0xFF00E676).copy(alpha = 0.14f * effectivePulse),
                    Color(0xFF10B981).copy(alpha = 0.05f * effectivePulse),
                    Color.Transparent
                )
            }
            drawCircle(
                brush = Brush.radialGradient(
                    colors = glowColors,
                    center = centerGlow,
                    radius = minDim * 0.58f
                ),
                center = centerGlow,
                radius = minDim * 0.58f
            )

            // 5. Lower billow smoke rolling gently
            val plume3Center = Offset(
                x = width * 0.46f + effectiveSmoke1 * 0.7f,
                y = height * 0.80f + effectiveSmoke2 * 0.5f
            )
            val plume3Colors = if (isDark) {
                listOf(
                    Color(0xFF14171E).copy(alpha = 0.72f * effectivePulse),
                    Color(0xFF0F1116).copy(alpha = 0.35f * effectivePulse),
                    Color.Transparent
                )
            } else {
                listOf(
                    Color(0xFFE2E8F0).copy(alpha = 0.58f * effectivePulse),
                    Color(0xFFF1F5F9).copy(alpha = 0.28f * effectivePulse),
                    Color.Transparent
                )
            }
            drawCircle(
                brush = Brush.radialGradient(
                    colors = plume3Colors,
                    center = plume3Center,
                    radius = minDim * 0.88f
                ),
                center = plume3Center,
                radius = minDim * 0.88f
            )

            // 6. Subtle soft vignette overlay for cinematic focus
            val vignetteBrush = Brush.radialGradient(
                colors = listOf(
                    Color.Transparent,
                    (if (isDark) Color(0xFF08090C) else Color(0xFF94A3B8)).copy(
                        alpha = if (isDark) 0.42f else 0.18f
                    )
                ),
                center = Offset(width * 0.5f, height * 0.5f),
                radius = maxDim * 0.75f
            )
            drawRect(brush = vignetteBrush)
        }

        // Center Brand Lockup & Loading Status
        Column(
            modifier = Modifier
                .fillMaxSize()
                .navigationBarsPadding()
                .padding(horizontal = 28.dp, vertical = 36.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.SpaceBetween
        ) {
            Spacer(modifier = Modifier.height(32.dp))

            // Center: Scace Logo Badge & App Identification
            Column(
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.Center
            ) {
                // Elevated Logo Box with subtle green halo
                Box(
                    modifier = Modifier
                        .size(108.dp)
                        .shadow(
                            elevation = if (isDark) 16.dp else 10.dp,
                            shape = RoundedCornerShape(26.dp),
                            ambientColor = if (isDark) Color(0xFF00E676).copy(alpha = 0.30f) else Color.Black.copy(alpha = 0.12f),
                            spotColor = if (isDark) Color(0xFF00E676).copy(alpha = 0.45f) else Color.Black.copy(alpha = 0.18f)
                        )
                        .clip(RoundedCornerShape(26.dp))
                        .background(Color.Black)
                        .border(
                            BorderStroke(
                                1.5.dp,
                                if (isDark) Color(0xFF00E676).copy(alpha = 0.40f)
                                else MaterialTheme.colorScheme.outlineVariant
                            ),
                            shape = RoundedCornerShape(26.dp)
                        ),
                    contentAlignment = Alignment.Center
                ) {
                    Image(
                        painter = painterResource(id = R.drawable.scace_logo),
                        contentDescription = "Scace Logo",
                        modifier = Modifier
                            .size(96.dp)
                            .clip(RoundedCornerShape(22.dp)),
                        contentScale = ContentScale.Fit
                    )
                }

                Spacer(modifier = Modifier.height(24.dp))

                // Brand Headline
                Text(
                    text = "SCACE",
                    style = MaterialTheme.typography.headlineLarge,
                    color = MaterialTheme.colorScheme.onSurface,
                    fontWeight = FontWeight.ExtraBold,
                    letterSpacing = 3.5.sp
                )

                Spacer(modifier = Modifier.height(6.dp))

                // Modern Pill Subtitle
                Text(
                    text = "ENTERPRISE OPERATIONS ERP",
                    style = MaterialTheme.typography.labelSmall,
                    color = if (isDark) Color(0xFF00E676).copy(alpha = 0.88f)
                    else MaterialTheme.colorScheme.primary,
                    fontWeight = FontWeight.Bold,
                    letterSpacing = 2.4.sp
                )
            }

            // Bottom: Dynamic status, neon capsule progress loader, and footer
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(bottom = 12.dp),
                horizontalAlignment = Alignment.CenterHorizontally
            ) {
                val statusText = when {
                    animatedProgress < 0.38f -> "INITIALIZING WORKSPACE..."
                    animatedProgress < 0.82f -> "CONNECTING ERP SERVICES..."
                    animatedProgress < 1.0f -> "VERIFYING CREDENTIALS..."
                    else -> "STARTING EXPERIENCE..."
                }

                // Dynamic Status Label
                Text(
                    text = statusText,
                    color = if (isDark) Color(0xFF00E676).copy(alpha = effectiveTextAlpha)
                    else MaterialTheme.colorScheme.onSurface.copy(alpha = effectiveTextAlpha),
                    fontSize = 10.5.sp,
                    fontWeight = FontWeight.Bold,
                    letterSpacing = 2.2.sp
                )

                Spacer(modifier = Modifier.height(14.dp))

                // Modern capsule progress bar
                val trackShape = RoundedCornerShape(percent = 50)
                Box(
                    modifier = Modifier
                        .width(260.dp)
                        .height(7.dp)
                        .clip(trackShape)
                        .background(
                            if (isDark) Color(0xFF141A1E)
                            else MaterialTheme.colorScheme.surfaceContainerHigh
                        )
                        .border(
                            BorderStroke(
                                1.dp,
                                if (isDark) Color(0xFF00E676).copy(alpha = 0.30f)
                                else MaterialTheme.colorScheme.outlineVariant.copy(alpha = 0.6f)
                            ),
                            shape = trackShape
                        )
                ) {
                    val filledFraction = animatedProgress.coerceIn(0.02f, 1.0f)

                    // Active fill gradient
                    Box(
                        modifier = Modifier
                            .fillMaxHeight()
                            .fillMaxWidth(fraction = filledFraction)
                            .clip(trackShape)
                            .background(
                                Brush.horizontalGradient(
                                    colors = listOf(
                                        Color(0xFF00C853),
                                        Color(0xFF00E676),
                                        Color(0xFF69F0AE)
                                    )
                                )
                            )
                    )

                    // Shimmer sweep across the progress bar (disabled if reduceMotion)
                    if (!reduceMotion) {
                        Box(
                            modifier = Modifier
                                .fillMaxHeight()
                                .fillMaxWidth(fraction = filledFraction)
                                .clip(trackShape)
                                .background(
                                    Brush.horizontalGradient(
                                        colors = listOf(
                                            Color.Transparent,
                                            Color.White.copy(alpha = 0.40f),
                                            Color.Transparent
                                        ),
                                        startX = shimmerOffset * 480f,
                                        endX = (shimmerOffset + 0.35f) * 480f
                                    )
                                )
                        )
                    }
                }

                Spacer(modifier = Modifier.height(14.dp))

                // Subtle footer
                Text(
                    text = "MULTI-BRANCH · INVENTORY · POS · MCP",
                    color = MaterialTheme.colorScheme.onSurfaceVariant.copy(alpha = 0.70f),
                    fontSize = 9.sp,
                    fontWeight = FontWeight.Medium,
                    letterSpacing = 1.8.sp
                )
            }
        }
    }
}
