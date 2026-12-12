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
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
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
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import android.scace.io.R
import kotlinx.coroutines.delay

@Composable
fun SplashScreen(
    isSessionRestored: Boolean,
    onSplashComplete: () -> Unit,
    modifier: Modifier = Modifier
) {
    var targetProgress by remember { mutableFloatStateOf(0.12f) }

    LaunchedEffect(Unit) {
        // Initial responsive pacing
        delay(150)
        targetProgress = 0.42f
        delay(350)
        targetProgress = 0.76f
    }

    LaunchedEffect(isSessionRestored) {
        if (isSessionRestored) {
            // Ensure brief visual pacing so branding displays smoothly
            delay(400)
            targetProgress = 1.0f
            delay(400)
            onSplashComplete()
        }
    }

    val animatedProgress by animateFloatAsState(
        targetValue = targetProgress,
        animationSpec = tween(
            durationMillis = 400,
            easing = FastOutSlowInEasing
        ),
        label = "splashProgressAnimation"
    )

    val infiniteTransition = rememberInfiniteTransition(label = "splashInfiniteEffects")
    
    val shimmerOffset by infiniteTransition.animateFloat(
        initialValue = -1f,
        targetValue = 2f,
        animationSpec = infiniteRepeatable(
            animation = tween(durationMillis = 1400, easing = LinearEasing),
            repeatMode = RepeatMode.Restart
        ),
        label = "progressShimmer"
    )

    val pulseAlpha by infiniteTransition.animateFloat(
        initialValue = 0.60f,
        targetValue = 1.0f,
        animationSpec = infiniteRepeatable(
            animation = tween(durationMillis = 900, easing = FastOutSlowInEasing),
            repeatMode = RepeatMode.Reverse
        ),
        label = "textPulseAlpha"
    )

    Box(
        modifier = modifier
            .fillMaxSize()
            .background(Color.Black)
    ) {
        // High-fidelity circuit motif background with centered glowing neon SCACE monogram
        Image(
            painter = painterResource(id = R.drawable.splash_background),
            contentDescription = "SCACE Launch Screen",
            modifier = Modifier.fillMaxSize(),
            contentScale = ContentScale.Crop
        )

        // Live, working neon progress loader & typography aligned with design motif
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .align(Alignment.BottomCenter)
                .navigationBarsPadding()
                .padding(bottom = 46.dp),
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            // Neon progress capsule bar
            val trackShape = RoundedCornerShape(percent = 50)
            Box(
                modifier = Modifier
                    .width(280.dp)
                    .height(9.dp)
                    .clip(trackShape)
                    .background(Color(0xFF04140A))
                    .border(
                        BorderStroke(1.dp, Color(0xFF00E676).copy(alpha = 0.32f)),
                        shape = trackShape
                    )
            ) {
                // Active fill with gradient neon glow
                val filledFraction = animatedProgress.coerceIn(0.01f, 1.0f)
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

                // Shimmer sweep across the progress bar
                Box(
                    modifier = Modifier
                        .fillMaxHeight()
                        .fillMaxWidth(fraction = filledFraction)
                        .clip(trackShape)
                        .background(
                            Brush.horizontalGradient(
                                colors = listOf(
                                    Color.Transparent,
                                    Color.White.copy(alpha = 0.35f),
                                    Color.Transparent
                                ),
                                startX = shimmerOffset * 500f,
                                endX = (shimmerOffset + 0.4f) * 500f
                            )
                        )
                )
            }

            Spacer(modifier = Modifier.height(16.dp))

            // Pulsing "LOADING..." label
            Text(
                text = "LOADING...",
                color = Color(0xFF00E676).copy(alpha = pulseAlpha),
                fontSize = 11.sp,
                fontWeight = FontWeight.Bold,
                letterSpacing = 2.5.sp
            )

            Spacer(modifier = Modifier.height(6.dp))

            // Subtitle
            Text(
                text = "POWERED BY SCACE",
                color = Color(0xFF81C784).copy(alpha = 0.65f),
                fontSize = 9.sp,
                fontWeight = FontWeight.Medium,
                letterSpacing = 1.6.sp
            )
        }
    }
}
